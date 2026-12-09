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
import { applyEvidenceGuardrails, localizedSummary } from '../src/shared/translator-core.js';

// ---- 1. 2-Tier Adaptive Complexity Classifier ----------------------------------------------------

test('classifyUpdateComplexity: trivial CSS/copy single-commit push -> deterministic (or light on manual trigger)', () => {
  const payload = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [{ sha: 'aaa1111', message: 'Fix button padding and header typo', author: 'dev' }],
    stats: { additions: 6, deletions: 4, filesChanged: 1, files: ['src/styles/header.css'] },
  };
  const result = classifyUpdateComplexity(payload);
  assert.equal(result.tier, 'deterministic');
  assert.equal(result.complexity, 'trivial');
  assert.equal(result.isTrivial, true);

  const manual = classifyUpdateComplexity(payload, { isManualTrigger: true });
  assert.equal(manual.tier, 'light');
});

test('classifyUpdateComplexity: feature push and merged PR -> full', () => {
  const payload = {
    kind: 'pull_request_merged',
    repo: 'acme/web',
    branch: 'main',
    pr: { number: 412, title: 'Overhaul client onboarding and workspace permissions' },
    commits: [
      { sha: 'ccc1111', message: 'Add workspace role matrix', author: 'dev' },
      { sha: 'ccc2222', message: 'Migrate onboarding wizard state', author: 'dev' },
    ],
    stats: {
      additions: 220,
      deletions: 55,
      filesChanged: 6,
      files: ['src/pages/OnboardingPage.jsx', 'src/pages/SettingsPage.jsx', 'firestore.rules'],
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
      { sha: '222bbbb', message: 'Tune drawer keyboard escape handling', author: 'ada' },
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
});

// ---- 3. Zero-Gemini Default Pool & Role Override Fallback ----------------------------------------

test('resolveRoleModel: never defaults to Gemini; uses OpenRouter free stage models by default', () => {
  const defaults = {
    geminiApiKey: 'gem-key-ignored-by-default',
    openrouterApiKey: 'or-free-key',
  };

  const drafter = resolveRoleModel({ role: 'drafter', defaults });
  assert.equal(drafter.provider, 'openrouter');
  assert.equal(drafter.model, 'nvidia/nemotron-3.5-lightning:free');
  assert.notEqual(drafter.provider, 'gemini');

  const critics = resolveRoleModel({ role: 'critics', defaults });
  assert.equal(critics.provider, 'openrouter');
  assert.equal(critics.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');

  const editor = resolveRoleModel({ role: 'leadEditor', defaults });
  assert.equal(editor.provider, 'openrouter');
  assert.equal(editor.model, 'nvidia/nemotron-3.5-super-vl:free');

  // Missing override key falls back to free fleet cleanly
  const missingKey = resolveRoleModel({
    role: 'leadEditor',
    aiConfig: { roleModels: { leadEditor: { provider: 'deepseek', model: 'deepseek-reasoner' } } },
    defaults,
    env: {},
  });
  assert.equal(missingKey.provider, 'openrouter');
  assert.equal(missingKey.fallbackUsed, true);
});

// ---- 4. 3-Call Structured Council & Max-1 Semantic Correction Pass -------------------------------

const PR_309_NAV_CHANGE = {
  kind: 'pull_request_merged',
  repo: 'acme/web',
  branch: 'main',
  pr: { number: 309, title: 'Refine mobile navigation drawer and header spacing' },
  commits: [
    { sha: '309a111', message: 'Simplify mobile header layout', author: 'dev' },
    { sha: '309b222', message: 'Add dropdown menu for mobile links', author: 'dev' },
  ],
  stats: {
    additions: 140,
    deletions: 40,
    filesChanged: 3,
    files: ['src/pages/LandingPage.jsx', 'src/components/Header.jsx', 'src/components/NavDrawer.jsx'],
  },
};

test('runAdaptiveCouncil: 3-call council runs Drafter -> Critics -> Lead Editor+Translations and fixes semantic mismatch in 1 pass', async () => {
  const rolesCalled = [];
  let editorCalls = 0;

  const mockInvoke = async ({ role }) => {
    rolesCalled.push(role);

    if (role === 'drafter') {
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
        area: 'Navigation',
        risk: 'low',
      };
    }

    if (role === 'critics') {
      return {
        critics: [
          {
            role: 'factChecker',
            status: 'flag',
            confidence: 35,
            note: 'Flagged fabricated Stripe/payment claim not present in PR #309 navigation files.',
            issues: ['Fabricated Stripe/payment claim not present in PR #309 source changes.'],
            suggestions: ['Remove all payment/checkout claims and describe only mobile navigation changes.'],
          },
          {
            role: 'clarity',
            status: 'pass',
            confidence: 92,
            note: 'Confirmed plain-language readability for mobile header and dropdown changes.',
            issues: [],
            suggestions: [],
          },
          {
            role: 'antiMonotony',
            status: 'pass',
            confidence: 91,
            note: 'Opening phrasing is distinct from the last 8 workspace updates.',
            issues: [],
            suggestions: [],
          },
          {
            role: 'businessImpact',
            status: 'pass',
            confidence: 93,
            note: 'Mobile navigation cleanup directly improves visitor browsing on phones.',
            issues: [],
            suggestions: [],
          },
          {
            role: 'redactor',
            status: 'pass',
            confidence: 98,
            note: 'Verified no internal paths (LandingPage.jsx, Header.jsx) leaked into prose.',
            issues: [],
            suggestions: [],
          },
        ],
      };
    }

    if (role === 'leadEditor') {
      editorCalls += 1;
      if (editorCalls === 1) {
        // Call 3 accidentally keeps a payment word -> triggers 1 targeted semantic correction pass
        return {
          headline: 'Improved mobile menu and checkout payment reliability',
          bullets: [
            'Fixed checkout payment hiccups during mobile browsing.',
            'Added a compact dropdown menu for mobile screens.',
            'Improved header spacing across phones.',
          ],
          detailedBreakdown: ['Updated checkout payment handling alongside mobile navigation.'],
          impact: 'improvement',
          area: 'Navigation',
          risk: 'low',
          revisionsMade: ['Shortened mobile menu bullets for owners.'],
          editorNote: 'Synthesized initial mobile navigation update.',
          translations: {
            en: {
              headline: 'Improved mobile menu and checkout payment reliability',
              bullets: [
                'Fixed checkout payment hiccups during mobile browsing.',
                'Added a compact dropdown menu for mobile screens.',
                'Improved header spacing across phones.',
              ],
              detailedBreakdown: ['Updated checkout payment handling alongside mobile navigation.'],
            },
            fr: {
              headline: 'Menu mobile amélioré',
              bullets: ['Point 1', 'Point 2', 'Point 3'],
              detailedBreakdown: ['Détail 1', 'Détail 2'],
            },
            ar: {
              headline: 'تحسين قائمة الجوال',
              bullets: ['نقطة ١', 'نقطة ٢', 'نقطة ٣'],
              detailedBreakdown: ['تفصيل ١', 'تفصيل ٢'],
            },
          },
        };
      }
      // Targeted correction pass removes the hallucinated payment claim
      return {
        headline: 'Cleaner mobile navigation header and dropdown menu',
        bullets: [
          'Simplified the mobile top header to keep navigation uncluttered on small screens.',
          'Added a collapsible dropdown menu grouping page links and quick settings.',
          'Refined header spacing so mobile layouts align cleanly.',
        ],
        detailedBreakdown: [
          'Streamlined the mobile header bar for faster access on phones.',
          'Grouped navigation links and preferences into a responsive dropdown menu.',
        ],
        impact: 'improvement',
        area: 'Navigation',
        risk: 'low',
        revisionsMade: ['Removed unsupported payment claim flagged by semantic check.'],
        editorNote: 'Removed unsupported payment claim and verified mobile navigation scope.',
        translations: {
          en: {
            headline: 'Cleaner mobile navigation header and dropdown menu',
            bullets: [
              'Simplified the mobile top header to keep navigation uncluttered on small screens.',
              'Added a collapsible dropdown menu grouping page links and quick settings.',
              'Refined header spacing so mobile layouts align cleanly.',
            ],
            detailedBreakdown: [
              'Streamlined the mobile header bar for faster access on phones.',
              'Grouped navigation links and preferences into a responsive dropdown menu.',
            ],
          },
          fr: {
            headline: 'En-tête mobile épuré et nouveau menu déroulant',
            bullets: [
              'En-tête mobile simplifié sur petit écran.',
              'Menu déroulant regroupant les liens et réglages.',
              'Espacement ajusté pour une lecture claire.',
            ],
            detailedBreakdown: [
              'Barre supérieure mobile allégée.',
              'Regroupement des liens dans un menu réactif.',
            ],
          },
          ar: {
            headline: 'تحديث شريط التنقل للهواتف مع قائمة منسدلة أوضح',
            bullets: [
              'تبسيط الشريط العلوي على الهواتف.',
              'إضافة قائمة منسدلة تجمع روابط الصفحات.',
              'تحسين التباعد على الشاشات الصغيرة.',
            ],
            detailedBreakdown: ['تبسيط الشريط العلوي للهواتف.', 'تجميع الروابط في قائمة منسدلة متجاوبة.'],
          },
        },
      };
    }

    throw new Error(`Unexpected role: ${role}`);
  };

  const result = await runAdaptiveCouncil(PR_309_NAV_CHANGE, {
    aiConfig: { autoPublishCleanUpdates: true },
    defaults: { mockInvoke, openrouterApiKey: 'or-key' },
  });

  // Exactly 3 base stages + 1 targeted correction pass = 4 calls
  assert.deepEqual(rolesCalled, ['drafter', 'critics', 'leadEditor', 'leadEditor']);
  assert.equal(result.complexity.tier, 'full');
  assert.equal(result.councilReview.revisionLoops, 1);
  assert.equal(result.summary.hasSemanticWarning, false);
  assert.equal(result.councilReview.overallVerdict, 'passed');
  assert.equal(result.autoPublish, true);
  assert.notEqual(result.councilReview.confidence, 60);
  assert.ok(!/stripe|payment|checkout/i.test(result.summary.headline));
  assert.ok(result.councilReview.revisionsMade.length >= 1);
  for (const agent of result.councilReview.agents) {
    assert.ok(agent.note && agent.note.length > 10, `Missing concrete note on ${agent.role}`);
    assert.ok(agent.modelUsed, `Missing modelUsed on ${agent.role}`);
  }
});

// ---- 5. Draft-First Default Auto-Publish Gate ----------------------------------------------------

test('shouldAutoPublish: defaults to FALSE (draft-first) unless explicitly enabled', () => {
  const cleanReview = { overallVerdict: 'passed', factCheckerFlags: 0 };
  const cleanSummary = { hasSemanticWarning: false };

  // Default (unset) -> FALSE (draft-first)
  assert.equal(
    shouldAutoPublish({ councilReview: cleanReview, summary: cleanSummary, aiConfig: {} }),
    false,
  );
  // Explicitly true + clean -> TRUE
  assert.equal(
    shouldAutoPublish({
      councilReview: cleanReview,
      summary: cleanSummary,
      aiConfig: { autoPublishCleanUpdates: true },
    }),
    true,
  );
  // Explicitly true + warning -> FALSE
  assert.equal(
    shouldAutoPublish({
      councilReview: cleanReview,
      summary: { hasSemanticWarning: true },
      aiConfig: { autoPublishCleanUpdates: true },
    }),
    false,
  );
});

// ---- 6. Light Council Trilingual Output, Sanitization & Preset Restyling -------------------------

test('runAdaptiveCouncil (light) & restyleWithPreset: produce sanitized trilingual en/fr/ar output in 3 calls', async () => {
  const simpleChange = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    commits: [{ sha: 'abc1234', message: 'Update hero button label and contrast', author: 'dev' }],
    stats: { additions: 8, deletions: 4, filesChanged: 1, files: ['src/styles/hero.css'] },
  };

  const rolesCalled = [];
  const mockInvoke = async ({ role }) => {
    rolesCalled.push(role);
    if (role === 'drafter') {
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
    if (role === 'critics') {
      return {
        critics: [
          { role: 'factChecker', status: 'pass', confidence: 96, note: 'Verified contrast tweak in hero.css matches commit.', issues: [], suggestions: [] },
          { role: 'clarity', status: 'pass', confidence: 94, note: 'Plain language is clear for non-technical owners.', issues: [], suggestions: [] },
          { role: 'antiMonotony', status: 'pass', confidence: 92, note: 'Headline opening is distinct from recent posts.', issues: [], suggestions: [] },
        ],
      };
    }
    if (role === 'leadEditor') {
      return {
        headline: '**Clearer** `hero` button contrast on [homepage](https://example.com)',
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
        revisionsMade: ['Stripped technical CSS phrasing for non-technical clarity.'],
        editorNote: 'Polished hero button contrast update across EN, FR, and AR.',
        translations: {
          en: {
            headline: '**Clearer** `hero` button contrast on [homepage](https://example.com)',
            bullets: [
              '**Improved** button readability on light and dark backgrounds.',
              'Updated `hero` call-to-action label for clarity.',
              'Kept existing layout spacing intact across screen sizes.',
            ],
            detailedBreakdown: [
              '> Adjusted **contrast** on the primary hero button.',
              'Refined button wording so visitors immediately know what happens next.',
            ],
          },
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
        },
      };
    }
    throw new Error(`Unexpected role: ${role}`);
  };

  const res = await runAdaptiveCouncil(simpleChange, {
    preset: 'detailed_brief',
    defaults: { mockInvoke, openrouterApiKey: 'or-key' },
  });

  assert.deepEqual(rolesCalled, ['drafter', 'critics', 'leadEditor']);
  assert.equal(res.complexity.tier, 'light');
  assert.equal(res.autoPublish, false); // draft-first default!
  assert.notEqual(res.councilReview.confidence, 60);
  assert.ok(STYLE_PRESETS.executive_brief);

  const mdTokenRe = /(\*\*|__|`|#{1,6}\s|\[[^\]]+\]\([^)]+\)|<script)/;
  for (const lang of ['en', 'fr', 'ar']) {
    const block = res.translations[lang];
    assert.ok(block && block.headline.length > 0);
    assert.equal(block.bullets.length, 3);
    assert.equal(mdTokenRe.test(block.headline), false);
    for (const b of [...block.bullets, ...block.detailedBreakdown]) {
      assert.equal(mdTokenRe.test(b), false);
    }
  }

  assert.equal(localizedSummary(res.summary, simpleChange, 'fr').headline, res.translations.fr.headline);
  assert.equal(localizedSummary(res.summary, simpleChange, 'ar').headline, res.translations.ar.headline);
  assert.equal(sanitizeProse('[Click](javascript:alert(1)) <b>Bold</b>'), 'Click Bold');

  const restyled = await restyleWithPreset({
    change: simpleChange,
    currentSummary: res.summary,
    preset: 'executive_brief',
    defaults: { mockInvoke, openrouterApiKey: 'or-key' },
  });
  assert.equal(restyled.passedVerification, true);
  assert.equal(restyled.summary.preset, 'executive_brief');
  assert.ok(restyled.translations.fr.headline.length > 0);
  assert.ok(restyled.translations.ar.headline.length > 0);
});

// ---- 7. Fast Failover & Quota Error Detection ----------------------------------------------------

test('invokeRoleModel: collapses OpenRouter stage free models into 1 request with models + route=fallback', async () => {
  const requests = [];
  const fakeFetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : {};
    requests.push(body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        model: 'openrouter/free',
        choices: [{ message: { content: JSON.stringify({ ok: true, model: 'openrouter/free' }) } }],
      }),
    };
  };

  const res = await invokeRoleModel({
    role: 'drafter',
    defaults: { openrouterApiKey: 'or-test' },
    fetchImpl: fakeFetch,
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].route, 'fallback');
  assert.deepEqual(requests[0].models, [
    'nvidia/nemotron-3.5-lightning:free',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    'openrouter/free',
  ]);
  assert.equal(res.model, 'openrouter/free');
  assert.equal(res.fallbackUsed, true);

  assert.equal(isQuotaOrBillingError({ status: 429 }), true);
  assert.equal(isQuotaOrBillingError({ status: 402 }), true);
});

// ---- 8. Deterministic Fast-Track for Trivial Webhooks & Hard Evidence Guardrails ----------------

test('runAdaptiveCouncil: trivial automatic webhook runs deterministically with 0 LLM calls; forceFullCouncil invokes 3-call council', async () => {
  const trivialPush = {
    kind: 'push',
    repo: 'acme/web',
    branch: 'main',
    defaultBranch: 'main',
    commits: [{ sha: 't111111', message: 'style: adjust footer padding', author: 'dev' }],
    stats: { additions: 5, deletions: 3, filesChanged: 1, files: ['src/styles/footer.css'] },
  };

  let llmCalls = 0;
  const mockInvoke = async ({ role }) => {
    llmCalls += 1;
    if (role === 'drafter') {
      return {
        headline: 'Adjusted footer padding',
        bullets: ['Updated footer spacing.', 'Kept layout consistent.', 'No breaking changes.'],
        detailedBreakdown: ['Adjusted footer padding in stylesheet.'],
        impact: 'improvement',
        area: 'Design',
        risk: 'low',
      };
    }
    if (role === 'critics') {
      return { critics: [{ role: 'factChecker', status: 'pass', confidence: 95, note: 'Verified footer.css.', issues: [], suggestions: [] }] };
    }
    return {
      headline: 'Adjusted footer padding',
      bullets: ['Updated footer spacing.', 'Kept layout consistent.', 'Merged to codebase; production deployment unverified.'],
      detailedBreakdown: ['Adjusted footer padding.'],
      impact: 'improvement',
      area: 'Design',
      risk: 'low',
      revisionsMade: ['Polished footer note.'],
      editorNote: 'Finalized footer update.',
      translations: {
        en: { headline: 'Adjusted footer padding', bullets: ['Updated footer spacing.', 'Kept layout consistent.', 'Merged to codebase; production deployment unverified.'], detailedBreakdown: ['Adjusted footer padding.'] },
        fr: { headline: 'Espacement du pied de page ajusté', bullets: ['Espacement mis à jour.', 'Mise en page cohérente.', 'Fusionné dans le code source ; déploiement en production non vérifié.'], detailedBreakdown: ['Espacement ajusté.'] },
        ar: { headline: 'تعديل تباعد التذييل', bullets: ['تحديث التباعد.', 'الحفاظ على التناسق.', 'تم الدمج في قاعدة الشيفرة؛ النشر في بيئة الإنتاج غير مؤكد.'], detailedBreakdown: ['تعديل التباعد.'] },
      },
    };
  };

  // Automatic webhook -> 0 LLM calls, deterministic_rules
  const autoRes = await runAdaptiveCouncil(trivialPush, {
    isAutomaticWebhook: true,
    defaults: { mockInvoke, openrouterApiKey: 'or-key' },
  });
  assert.equal(llmCalls, 0);
  assert.equal(autoRes.councilReview.tier, 'deterministic');
  assert.equal(autoRes.councilReview.billingSource, 'deterministic_rules');
  assert.equal(autoRes.autoPublish, false);
  assert.ok(autoRes.councilReview.confidence >= 75);
  assert.ok(autoRes.translations.en.headline.length > 0);
  assert.ok(autoRes.translations.fr.headline.length > 0);
  assert.ok(autoRes.translations.ar.headline.length > 0);

  // Manual "Run Full Council" (forceFullCouncil: true) -> invokes 3-Call LLM Council
  const manualRes = await runAdaptiveCouncil(trivialPush, {
    isAutomaticWebhook: false,
    forceFullCouncil: true,
    defaults: { mockInvoke, openrouterApiKey: 'or-key' },
  });
  assert.equal(llmCalls, 3);
  assert.equal(manualRes.councilReview.tier, 'full');
});

test('applyEvidenceGuardrails & runAdaptiveCouncil: blocks unverified "now live" claims on merge-only PRs and flags migration files', async () => {
  const migrationMergePr = {
    kind: 'pull_request_merged',
    repo: 'acme/web',
    branch: 'main',
    defaultBranch: 'main',
    pr: { number: 510, title: 'Add user preferences migration and rules' },
    commits: [{ sha: 'm510111', message: 'feat: add preferences SQL migration', author: 'dev' }],
    stats: {
      additions: 45,
      deletions: 2,
      filesChanged: 2,
      files: ['migrations/004_user_prefs.sql', 'firestore.rules'],
    },
  };

  const mockInvoke = async ({ role }) => {
    if (role === 'drafter') {
      return {
        headline: 'User preferences update is now live on the live site',
        bullets: ['Database has been migrated for user preferences.', 'Access rules updated.', 'Available to users now.'],
        detailedBreakdown: ['Schema updated in production.'],
        impact: 'feature',
        area: 'Accounts',
        risk: 'medium',
      };
    }
    if (role === 'critics') {
      return {
        critics: [
          { role: 'factChecker', status: 'pass', confidence: 90, note: 'Checked migration files.', issues: [], suggestions: [] },
        ],
      };
    }
    return {
      headline: 'User preferences update is now live on the live site',
      bullets: [
        'Database has been migrated for user preferences.',
        'Preferences are now available on the live site.',
        'Security rules updated.',
      ],
      detailedBreakdown: ['Schema updated in production.'],
      impact: 'feature',
      area: 'Accounts',
      risk: 'medium',
      revisionsMade: ['Drafted release notes.'],
      editorNote: 'Finalized migration notes.',
      translations: {
        en: {
          headline: 'User preferences update is now live on the live site',
          bullets: [
            'Database has been migrated for user preferences.',
            'Preferences are now available on the live site.',
            'Security rules updated.',
          ],
          detailedBreakdown: ['Schema updated in production.'],
        },
        fr: {
          headline: 'La mise à jour est maintenant en ligne',
          bullets: ['Base de données migrée.', 'Disponible en production.', 'Règles mises à jour.'],
          detailedBreakdown: ['Schéma mis à jour en production.'],
        },
        ar: {
          headline: 'التحديث متاح الآن في الإنتاج',
          bullets: ['تم ترحيل قاعدة البيانات.', 'متاح الآن على التطبيق الرئيسي.', 'تم تحديث القواعد.'],
          detailedBreakdown: ['تم تحديث المخطط في الإنتاج.'],
        },
      },
    };
  };

  const res = await runAdaptiveCouncil(migrationMergePr, {
    isAutomaticWebhook: true,
    defaults: { mockInvoke, openrouterApiKey: 'or-key' },
  });

  assert.ok(res.councilReview.evidenceGuardrailsApplied.includes('merged_not_live'));
  assert.ok(res.councilReview.evidenceGuardrailsApplied.includes('migration_not_executed'));
  assert.equal(/now live/i.test(res.translations.en.headline), false);
  assert.ok(/production deployment unverified/i.test(res.translations.en.headline));
  assert.ok(/Database migration file added; production execution unverified/i.test(res.translations.en.bullets[0]));

  // Direct unit check on applyEvidenceGuardrails with deploymentVerified: true
  const verified = applyEvidenceGuardrails(
    {
      en: { headline: 'Feature is now live', bullets: ['Live now', 'B2', 'B3'], detailedBreakdown: ['D1'] },
      fr: { headline: 'En ligne', bullets: ['A', 'B', 'C'], detailedBreakdown: ['D'] },
      ar: { headline: 'متاح الآن', bullets: ['أ', 'ب', 'ج'], detailedBreakdown: ['د'] },
    },
    { kind: 'pull_request_merged', deploymentVerified: true, stats: { files: ['src/App.jsx'] } },
  );
  assert.deepEqual(verified.evidenceGuardrailsApplied, []);
});
