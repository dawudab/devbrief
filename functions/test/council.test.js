import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyUpdateComplexity, compileMultiCommitChange } from '../src/ai/complexity.js';
import { invokeRoleModel, isQuotaOrBillingError, resolveRoleModel } from '../src/ai/modelRouter.js';
import {
  STYLE_PRESETS,
  restyleWithPreset,
  runAdaptiveCouncil,
  sanitizeProse,
  shouldAutoPublish,
} from '../src/ai/council.js';
import { localizedSummary } from '../src/shared/translator-core.js';

// ---- 1. Adaptive Complexity Classifier -----------------------------------------------------------

test('classifyUpdateComplexity: trivial CSS/copy single-commit push -> light', () => {
  const payload = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [{ sha: 'aaa1111', message: 'Fix button padding and header typo', author: 'dev' }],
    stats: { additions: 6, deletions: 4, filesChanged: 1, files: ['src/styles/header.css'] },
  };
  const result = classifyUpdateComplexity(payload);
  assert.equal(result.tier, 'light');
});

test('classifyUpdateComplexity: feature push and merged PR -> full', () => {
  const payload = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [
      { sha: 'bbb1111', message: 'Add customer invoice filter dropdown', author: 'dev' },
      { sha: 'bbb2222', message: 'Wire filter state to invoice list query', author: 'dev' },
    ],
    stats: {
      additions: 55,
      deletions: 12,
      filesChanged: 3,
      files: ['src/pages/Invoices.jsx', 'src/components/FilterBar.jsx', 'src/components/InvoiceRow.jsx'],
    },
  };
  const result = classifyUpdateComplexity(payload);
  assert.equal(result.tier, 'full');
});

test('classifyUpdateComplexity: multi-commit merged PR across modules -> full', () => {
  const payload = {
    kind: 'pull_request_merged',
    repo: 'acme/web',
    branch: 'main',
    pr: { number: 412, title: 'Overhaul client onboarding and workspace permissions' },
    commits: [
      { sha: 'ccc1111', message: 'Add workspace role matrix', author: 'dev' },
      { sha: 'ccc2222', message: 'Migrate onboarding wizard state', author: 'dev' },
      { sha: 'ccc3333', message: 'Add audit trail hooks and tests', author: 'dev' },
      { sha: 'ccc4444', message: 'Update Firestore rules for role checks', author: 'dev' },
    ],
    stats: {
      additions: 420,
      deletions: 115,
      filesChanged: 11,
      files: [
        'src/pages/OnboardingPage.jsx',
        'src/pages/SettingsPage.jsx',
        'src/lib/permissions.js',
        'functions/src/callables.js',
        'functions/src/audit.js',
        'firestore.rules',
      ],
    },
  };
  const result = classifyUpdateComplexity(payload);
  assert.equal(result.tier, 'full');
});

// ---- 2. Multi-Commit Compiler --------------------------------------------------------------------

test('compileMultiCommitChange: merges multi-commit burst into one cohesive payload', () => {
  const pushA = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [
      { sha: '111aaaa', message: 'Add mobile navigation drawer', author: 'ada' },
      { sha: '222bbbb', message: 'Tune drawer keyboard escape handling', author: 'ada' },
    ],
    stats: { additions: 80, deletions: 10, filesChanged: 2, files: ['src/Header.jsx', 'src/Drawer.jsx'] },
    diffExcerpt: 'diff --git a/src/Header.jsx b/src/Header.jsx',
  };
  const pushB = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [
      { sha: '222bbbb', message: 'Tune drawer keyboard escape handling', author: 'ada' }, // duplicate
      { sha: '333cccc', message: 'Add RTL spacing for mobile drawer', author: 'ada' },
    ],
    stats: { additions: 25, deletions: 5, filesChanged: 2, files: ['src/Drawer.jsx', 'src/styles/rtl.css'] },
    diffExcerpt: 'diff --git a/src/styles/rtl.css b/src/styles/rtl.css',
  };

  const compiled = compileMultiCommitChange([pushA, pushB]);
  assert.equal(compiled.isCompiledMultiCommit, true);
  assert.equal(compiled.compiledCommitCount, 3);
  assert.equal(compiled.commits.length, 3);
  assert.equal(compiled.stats.additions, 105);
  assert.equal(compiled.stats.deletions, 15);
  assert.equal(compiled.stats.filesChanged, 3);
  assert.deepEqual(compiled.stats.files, ['src/Header.jsx', 'src/Drawer.jsx', 'src/styles/rtl.css']);
  assert.ok(compiled.diffExcerpt.includes('Header.jsx'));
  assert.ok(compiled.diffExcerpt.includes('rtl.css'));
});

// ---- 3. Model Router Override & Graceful Fallback ------------------------------------------------

test('resolveRoleModel: uses configured override and falls back to Gemini when key is missing', () => {
  const configured = resolveRoleModel({
    role: 'leadEditor',
    complexity: 'complex',
    aiConfig: { roleModels: { leadEditor: { provider: 'openrouter', model: 'anthropic/claude-3.5-sonnet' } } },
    defaults: { geminiApiKey: 'gem-key', fastModel: 'gemini-2.5-flash', strongModel: 'gemini-2.5-pro' },
    env: { OPENROUTER_API_KEY: 'or-secret-key' },
  });
  assert.equal(configured.provider, 'openrouter');
  assert.equal(configured.model, 'anthropic/claude-3.5-sonnet');
  assert.equal(configured.fallbackUsed, false);

  const missingKey = resolveRoleModel({
    role: 'leadEditor',
    complexity: 'complex',
    aiConfig: { roleModels: { leadEditor: { provider: 'deepseek', model: 'deepseek-reasoner' } } },
    defaults: { geminiApiKey: 'gem-key', fastModel: 'gemini-2.5-flash', strongModel: 'gemini-2.5-pro' },
    env: {},
  });
  assert.equal(missingKey.provider, 'gemini');
  assert.equal(missingKey.model, 'gemini-2.5-pro');
  assert.equal(missingKey.fallbackUsed, true);
});

// ---- 4. Hallucination Revision Loop (Resolves & Caps at Max 2 Loops) -----------------------------

const PR_309_NAV_CHANGE = {
  kind: 'pull_request_merged',
  repo: 'acme/web',
  branch: 'main',
  pr: { number: 309, title: 'Refine mobile navigation drawer and header spacing' },
  commits: [
    { sha: '309a111', message: 'Simplify mobile header layout', author: 'dev' },
    { sha: '309b222', message: 'Add dropdown menu for mobile links', author: 'dev' },
    { sha: '309c333', message: 'Improve RTL spacing on navigation bar', author: 'dev' },
  ],
  stats: {
    additions: 190,
    deletions: 60,
    filesChanged: 5,
    files: [
      'src/pages/LandingPage.jsx',
      'src/components/Header.jsx',
      'src/components/NavDrawer.jsx',
      'src/styles/nav.css',
      'src/i18n/nav.js',
    ],
  },
};

test('runAdaptiveCouncil: revision loop fixes hallucinated payment claim on PR #309 and passes', async () => {
  let leadEditorCalls = 0;

  const mockInvoke = async ({ role, userPrompt }) => {
    if (role === 'drafter') {
      // Initial draft hallucinates a payment/checkout fix
      return {
        headline: 'Resolved Stripe checkout payment failure and updated mobile menu',
        bullets: [
          'Fixed Stripe payment processing timeout on checkout.',
          'Updated mobile navigation drawer layout.',
          'Adjusted header spacing on small screens.',
        ],
        detailedBreakdown: [
          'Resolved Stripe checkout failures for credit card billing.',
          'Simplified the mobile header and added a collapsible navigation menu.',
        ],
        impact: 'fix',
        area: 'Checkout & Navigation',
        risk: 'low',
      };
    }

    if (role === 'factChecker') {
      const mentionsPayment = /stripe|payment|checkout|billing/i.test(userPrompt);
      return mentionsPayment
        ? {
            role: 'factChecker',
            status: 'flag',
            confidence: 25,
            issues: ['Fabricated Stripe/payment claim not present in PR #309 source changes.'],
            suggestions: ['Remove all payment/checkout claims and describe only the mobile navigation changes.'],
          }
        : {
            role: 'factChecker',
            status: 'pass',
            confidence: 96,
            issues: [],
            suggestions: [],
          };
    }

    if (['clarity', 'antiMonotony', 'businessImpact', 'redactor'].includes(role)) {
      return { role, status: 'pass', confidence: 92, issues: [], suggestions: [] };
    }

    if (role === 'leadEditor') {
      leadEditorCalls += 1;
      // First Lead Editor synthesis still slips a payment claim; revision loop 1 fixes it cleanly
      if (leadEditorCalls === 1) {
        return {
          headline: 'Improved mobile menu and checkout payment reliability',
          bullets: [
            'Fixed checkout payment hiccups during mobile browsing.',
            'Added a compact dropdown menu for mobile screens.',
            'Improved right-to-left spacing across the top navigation bar.',
          ],
          detailedBreakdown: [
            'Updated checkout payment handling alongside mobile navigation.',
            'Added a full-width mobile dropdown menu for quicker navigation.',
          ],
          impact: 'improvement',
          area: 'Navigation',
          risk: 'low',
        };
      }
      return {
        headline: 'Cleaner mobile navigation header and dropdown menu',
        bullets: [
          'Simplified the mobile top header to keep navigation uncluttered on small screens.',
          'Added a collapsible dropdown menu grouping page links and quick settings.',
          'Refined right-to-left spacing so Arabic and English layouts align cleanly.',
        ],
        detailedBreakdown: [
          'Streamlined the mobile header bar for faster access on phones.',
          'Grouped navigation links and preferences into a responsive dropdown menu.',
          'Adjusted RTL spacing across the navigation bar for consistent alignment.',
        ],
        impact: 'improvement',
        area: 'Navigation',
        risk: 'low',
      };
    }

    if (role === 'translator') {
      return {
        fr: {
          headline: 'En-tête mobile épuré et nouveau menu déroulant',
          bullets: [
            'En-tête mobile simplifié pour une lecture plus claire sur petit écran.',
            'Ajout d’un menu déroulant regroupant les liens et réglages rapides.',
            'Espacement droite-à-gauche ajusté pour une présentation cohérente.',
          ],
          detailedBreakdown: [
            'Barre supérieure mobile allégée pour un accès plus direct sur téléphone.',
            'Regroupement des liens et préférences dans un menu déroulant réactif.',
          ],
        },
        ar: {
          headline: 'تحديث شريط التنقل للهواتف مع قائمة منسدلة أوضح',
          bullets: [
            'تبسيط الشريط العلوي على الهواتف لتجربة تصفح أكثر وضوحاً.',
            'إضافة قائمة منسدلة تجمع روابط الصفحات والإعدادات السريعة.',
            'تحسين التباعد في وضع القراءة من اليمين إلى اليسار.',
          ],
          detailedBreakdown: [
            'تبسيط الشريط العلوي للهواتف لتسهيل الوصول السريع.',
            'تجميع الروابط والتفضيلات في قائمة منسدلة متجاوبة.',
          ],
        },
      };
    }

    throw new Error(`Unexpected role: ${role}`);
  };

  const result = await runAdaptiveCouncil(PR_309_NAV_CHANGE, {
    aiConfig: { autoPublishCleanUpdates: true },
    defaults: { mockInvoke },
  });

  assert.equal(result.complexity.tier, 'full');
  assert.equal(result.councilReview.revisionLoops, 1);
  assert.equal(result.councilReview.factCheckerFlags, 0);
  assert.equal(result.councilReview.overallVerdict, 'passed');
  assert.equal(result.summary.hasSemanticWarning, false);
  assert.equal(result.autoPublish, true);
  assert.ok(!/stripe|payment|checkout/i.test(result.summary.headline));
  assert.notEqual(result.councilReview.confidence, 60);
  assert.ok(Array.isArray(result.councilReview.revisionsMade) && result.councilReview.revisionsMade.length >= 1);
  for (const agent of result.councilReview.agents) {
    assert.ok(agent.note && agent.note.length > 10, `Missing concrete note on ${agent.role}`);
    assert.ok(agent.modelUsed, `Missing modelUsed on ${agent.role}`);
    assert.ok(agent.providerUsed, `Missing providerUsed on ${agent.role}`);
  }
});

test('runAdaptiveCouncil: caps hallucination revision loop strictly at 2 and holds as draft', async () => {
  let factCheckerCalls = 0;

  const mockInvoke = async ({ role }) => {
    if (role === 'drafter' || role === 'leadEditor') {
      return {
        headline: 'Fixed Stripe billing and payment gateway errors',
        bullets: [
          'Resolved credit card payment declines.',
          'Updated Stripe billing retries.',
          'Refreshed navigation header.',
        ],
        detailedBreakdown: ['Fixed Stripe payment billing errors across checkout.'],
        impact: 'fix',
        area: 'Billing',
        risk: 'low',
      };
    }
    if (role === 'factChecker') {
      factCheckerCalls += 1;
      return {
        role: 'factChecker',
        status: 'flag',
        confidence: 20,
        issues: ['Persistent fabricated payment/billing claim on a navigation-only PR.'],
        suggestions: ['Remove all payment claims.'],
      };
    }
    if (['clarity', 'antiMonotony', 'businessImpact', 'redactor'].includes(role)) {
      return { role, status: 'pass', confidence: 90, issues: [], suggestions: [] };
    }
    if (role === 'translator') {
      return {
        fr: {
          headline: 'Correction de la facturation',
          bullets: ['Point 1', 'Point 2', 'Point 3'],
          detailedBreakdown: ['Détail 1', 'Détail 2'],
        },
        ar: {
          headline: 'إصلاح الفوترة',
          bullets: ['نقطة ١', 'نقطة ٢', 'نقطة ٣'],
          detailedBreakdown: ['تفصيل ١', 'تفصيل ٢'],
        },
      };
    }
    throw new Error(`Unexpected role: ${role}`);
  };

  const result = await runAdaptiveCouncil(PR_309_NAV_CHANGE, {
    aiConfig: { autoPublishCleanUpdates: true },
    defaults: { mockInvoke },
  });

  assert.equal(result.councilReview.revisionLoops, 2);
  assert.equal(factCheckerCalls, 3); // 1 initial parallel critic + 2 revision re-checks
  assert.equal(result.councilReview.overallVerdict, 'needs_review');
  assert.ok(result.councilReview.factCheckerFlags >= 1);
  assert.equal(result.autoPublish, false);
});

// ---- 5. Smart Auto-Publish Gate ------------------------------------------------------------------

test('shouldAutoPublish: enforces verdict, flags, semantic warning, and workspace toggle', () => {
  const cleanReview = { overallVerdict: 'passed', factCheckerFlags: 0 };
  const cleanSummary = { hasSemanticWarning: false };

  assert.equal(
    shouldAutoPublish({ councilReview: cleanReview, summary: cleanSummary, aiConfig: {} }),
    true,
  );
  assert.equal(
    shouldAutoPublish({
      councilReview: cleanReview,
      summary: cleanSummary,
      aiConfig: { autoPublishCleanUpdates: false },
    }),
    false,
  );
  assert.equal(
    shouldAutoPublish({
      councilReview: { overallVerdict: 'needs_review', factCheckerFlags: 0 },
      summary: cleanSummary,
      aiConfig: { autoPublishCleanUpdates: true },
    }),
    false,
  );
  assert.equal(
    shouldAutoPublish({
      councilReview: { overallVerdict: 'passed', factCheckerFlags: 1 },
      summary: cleanSummary,
      aiConfig: { autoPublishCleanUpdates: true },
    }),
    false,
  );
  assert.equal(
    shouldAutoPublish({
      councilReview: cleanReview,
      summary: { hasSemanticWarning: true },
      aiConfig: { autoPublishCleanUpdates: true },
    }),
    false,
  );
});

// ---- 6. Trilingual Output, Markdown Sanitization, & Preset Restyling -----------------------------

test('runAdaptiveCouncil & restyleWithPreset: produce sanitized trilingual en/fr/ar output', async () => {
  const simpleChange = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [{ sha: 'abc1234', message: 'Update hero button label and contrast', author: 'dev' }],
    stats: { additions: 8, deletions: 4, filesChanged: 1, files: ['src/styles/hero.css'] },
  };

  const mockInvoke = async ({ role }) => {
    if (role === 'drafter' || role === 'leadEditor') {
      return {
        headline: '## **Clearer** `hero` button contrast on [homepage](https://example.com)',
        bullets: [
          '**Improved** button readability on light and dark backgrounds.',
          'Updated `hero` call-to-action label for clarity.',
          'Kept existing layout spacing intact across screen sizes.',
        ],
        detailedBreakdown: [
          '> Adjusted **contrast** on the primary hero button.',
          'Refined button wording so visitors immediately know what happens next.',
        ],
        impact: 'improvement',
        area: 'Homepage',
        risk: 'low',
      };
    }
    if (['factChecker', 'antiMonotony', 'clarity', 'businessImpact', 'redactor'].includes(role)) {
      return { role, status: 'pass', confidence: 95, issues: [], suggestions: [] };
    }
    if (role === 'translator') {
      return {
        fr: {
          headline: '**Contraste** amélioré pour le bouton principal',
          bullets: [
            'Lisibilité renforcée du bouton en mode clair et sombre.',
            'Libellé du bouton clarifié pour les visiteurs.',
            'Mise en page inchangée sur tous les écrans.',
          ],
          detailedBreakdown: [
            'Contraste ajusté sur le bouton principal de la page d’accueil.',
            'Texte du bouton précisé pour une action plus évidente.',
          ],
        },
        ar: {
          headline: '**تحسين** تباين زر الصفحة الرئيسية',
          bullets: [
            'تحسين وضوح الزر في الوضع الفاتح والداكن.',
            'توضيح نص الزر لتسهيل التفاعل.',
            'الحفاظ على تناسق التصميم على جميع الشاشات.',
          ],
          detailedBreakdown: [
            'تعديل تباين الألوان للزر الرئيسي في الصفحة.',
            'تحسين صياغة الزر لتوضيح الخطوة التالية للزوار.',
          ],
        },
      };
    }
    throw new Error(`Unexpected role: ${role}`);
  };

  const res = await runAdaptiveCouncil(simpleChange, {
    preset: 'detailed_brief',
    defaults: { mockInvoke },
  });

  assert.equal(res.complexity.tier, 'light');
  assert.equal(res.autoPublish, true);
  assert.notEqual(res.councilReview.confidence, 60);
  assert.ok(res.councilReview.agents.some((a) => a.role === 'leadEditor'));
  for (const agent of res.councilReview.agents) {
    assert.ok(agent.note && agent.note.length > 10, `Expected non-empty note on light council ${agent.role}`);
  }
  assert.ok(STYLE_PRESETS.executive_brief);

  // Verify trilingual structure and zero raw Markdown tokens
  const mdTokenRe = /(\*\*|__|`|#{1,6}\s|\[[^\]]+\]\([^)]+\)|<script)/;
  for (const lang of ['en', 'fr', 'ar']) {
    const block = res.translations[lang];
    assert.ok(block, `Missing translations.${lang}`);
    assert.ok(block.headline.length > 0);
    assert.equal(block.bullets.length, 3);
    assert.ok(block.detailedBreakdown.length >= 2);
    assert.equal(mdTokenRe.test(block.headline), false, `Raw markdown found in ${lang}.headline: ${block.headline}`);
    for (const b of [...block.bullets, ...block.detailedBreakdown]) {
      assert.equal(mdTokenRe.test(b), false, `Raw markdown found in ${lang}: ${b}`);
    }
  }

  // Verify shared localizedSummary helper reads en/fr/ar cleanly
  assert.equal(localizedSummary(res.summary, simpleChange, 'en').headline, res.translations.en.headline);
  assert.equal(localizedSummary(res.summary, simpleChange, 'fr').headline, res.translations.fr.headline);
  assert.equal(localizedSummary(res.summary, simpleChange, 'ar').headline, res.translations.ar.headline);

  // Verify sanitizeProse strips javascript: links and tags
  assert.equal(sanitizeProse('[Click](javascript:alert(1)) <b>Bold</b>'), 'Click Bold');

  // Verify restyleWithPreset works with executive_brief
  const restyled = await restyleWithPreset({
    change: simpleChange,
    currentSummary: res.summary,
    preset: 'executive_brief',
    defaults: { mockInvoke },
  });
  assert.equal(restyled.passedVerification, true);
  assert.equal(restyled.summary.preset, 'executive_brief');
  assert.ok(restyled.translations.fr.headline.length > 0);
  assert.ok(restyled.translations.ar.headline.length > 0);
});

// ---- 7. Automatic 402/429 Provider Failover ------------------------------------------------------

test('invokeRoleModel: automatically fails over from Gemini 429/402 to OpenRouter or DeepSeek', async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.includes('generativelanguage.googleapis.com')) {
      return {
        ok: false,
        status: 429,
        text: async () => '{"error":{"status":"RESOURCE_EXHAUSTED"}}',
      };
    }
    if (url.includes('openrouter.ai')) {
      return {
        ok: false,
        status: 402,
        text: async () => '{"error":"Insufficient credits"}',
      };
    }
    if (url.includes('api.deepseek.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ ok: true, from: 'deepseek' }) } }],
        }),
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  // Gemini 429 -> OpenRouter 402 -> DeepSeek 200
  const res = await invokeRoleModel({
    role: 'drafter',
    complexity: 'simple',
    systemPrompt: 'Test',
    userPrompt: 'Hello',
    defaults: { geminiApiKey: 'gem-test', fastModel: 'gemini-2.5-flash' },
    env: { OPENROUTER_API_KEY: 'or-test', DEEPSEEK_API_KEY: 'ds-test' },
    fetchImpl: fakeFetch,
  });

  assert.equal(res.provider, 'deepseek');
  assert.equal(res.fallbackUsed, true);
  assert.deepEqual(res.data, { ok: true, from: 'deepseek' });
  assert.equal(calls.length, 3);

  // When no fallback keys are configured, rethrows a detectable quota/billing error
  await assert.rejects(
    () =>
      invokeRoleModel({
        role: 'drafter',
        complexity: 'simple',
        systemPrompt: 'Test',
        userPrompt: 'Hello',
        defaults: { geminiApiKey: 'gem-test', fastModel: 'gemini-2.5-flash' },
        env: {},
        fetchImpl: fakeFetch,
      }),
    (err) => isQuotaOrBillingError(err) && err.status === 429,
  );
});
