import { logger } from 'firebase-functions';
import {
  IMPACT_LABELS,
  classifyInternalChange,
  detectSemanticMismatch,
  heuristicTranslate,
  withSemanticCheck,
} from '../shared/translator-core.js';
import { classifyUpdateComplexity, compileMultiCommitChange } from './complexity.js';
import { invokeRoleModel } from './modelRouter.js';

export const STYLE_PRESETS = {
  detailed_brief: {
    id: 'detailed_brief',
    label: 'Detailed Brief',
    instruction:
      'High detail, simple plain-language breakdown. Explain every concrete change clearly for a non-technical owner without jargon.',
  },
  executive_brief: {
    id: 'executive_brief',
    label: 'Executive Brief',
    instruction:
      'Ultra-short, high-level business summary for busy executives. Crisp headline, 3 concise outcome bullets, and a tight 2–4 point breakdown.',
  },
  client_friendly: {
    id: 'client_friendly',
    label: 'Client-Friendly',
    instruction:
      'Warm, approachable, detailed plain language emphasizing how the update helps customers and day-to-day operations.',
  },
  launch_milestone: {
    id: 'launch_milestone',
    label: 'Launch & Milestone',
    instruction:
      'Outcome- and milestone-focused framing highlighting shipped progress, readiness, and measurable impact.',
  },
  technical_stakeholder: {
    id: 'technical_stakeholder',
    label: 'Technical Stakeholder',
    instruction:
      'Readable for technical founders or PMs: keep light architectural/reliability context while avoiding raw internal file paths or secrets.',
  },
};

export const VALID_PRESETS = Object.keys(STYLE_PRESETS);

const MAX_REVISION_LOOPS = 2;

/** Strips raw Markdown syntax, HTML tags, and unsafe URI schemes from prose. */
export function sanitizeProse(input = '') {
  if (input == null) return '';
  let text = String(input);
  text = text.replace(/\b(?:javascript|vbscript|data)\s*:/gi, '');
  text = text.replace(/!?\[([^\]]+)\]\((?:[^()\s]|\([^()]*\))*\)/g, '$1');
  text = text.replace(/```[a-z0-9_-]*\n?/gi, '');
  text = text.replace(/`([^`]*)`/g, '$1');
  text = text.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
  text = text.replace(/^[ \t]*>[ \t]?/gm, '');
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2');
  text = text.replace(/<\/?[a-z][^>]*>/gi, '');
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

function sanitizeLangBlock(block, fallback) {
  const headline = sanitizeProse(block?.headline) || sanitizeProse(fallback?.headline) || 'Product update';
  const rawBullets = Array.isArray(block?.bullets) ? block.bullets.map(sanitizeProse).filter(Boolean) : [];
  const fbBullets = Array.isArray(fallback?.bullets) ? fallback.bullets.map(sanitizeProse).filter(Boolean) : [];
  const bullets = [...rawBullets];
  while (bullets.length < 3 && fbBullets[bullets.length]) bullets.push(fbBullets[bullets.length]);
  const rawDetails = Array.isArray(block?.detailedBreakdown)
    ? block.detailedBreakdown.map(sanitizeProse).filter(Boolean)
    : [];
  const fbDetails = Array.isArray(fallback?.detailedBreakdown)
    ? fallback.detailedBreakdown.map(sanitizeProse).filter(Boolean)
    : bullets;
  return {
    headline: headline.slice(0, 220),
    bullets: bullets.slice(0, 3).map((b) => b.slice(0, 300)),
    detailedBreakdown: (rawDetails.length ? rawDetails : fbDetails).slice(0, 20).map((b) => b.slice(0, 420)),
  };
}

const DRAFT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: { type: 'STRING' },
    bullets: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 3, maxItems: 3 },
    detailedBreakdown: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 2, maxItems: 20 },
    impact: { type: 'STRING', enum: ['feature', 'fix', 'improvement', 'security', 'maintenance'] },
    area: { type: 'STRING' },
    risk: { type: 'STRING', enum: ['low', 'medium', 'high'] },
  },
  required: ['headline', 'bullets', 'detailedBreakdown', 'impact', 'area', 'risk'],
};

const CRITIC_SCHEMA = {
  type: 'OBJECT',
  properties: {
    role: { type: 'STRING' },
    status: { type: 'STRING', enum: ['pass', 'revise', 'flag'] },
    confidence: { type: 'NUMBER' },
    issues: { type: 'ARRAY', items: { type: 'STRING' } },
    suggestions: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['role', 'status', 'confidence', 'issues', 'suggestions'],
};

const TRILINGUAL_SCHEMA = {
  type: 'OBJECT',
  properties: {
    fr: {
      type: 'OBJECT',
      properties: {
        headline: { type: 'STRING' },
        bullets: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 3, maxItems: 3 },
        detailedBreakdown: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 2, maxItems: 20 },
      },
      required: ['headline', 'bullets', 'detailedBreakdown'],
    },
    ar: {
      type: 'OBJECT',
      properties: {
        headline: { type: 'STRING' },
        bullets: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 3, maxItems: 3 },
        detailedBreakdown: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 2, maxItems: 20 },
      },
      required: ['headline', 'bullets', 'detailedBreakdown'],
    },
  },
  required: ['fr', 'ar'],
};

function formatSourceContext(change, maxDiffChars = 10_000) {
  const commits = (change.commits || [])
    .slice(0, 30)
    .map((c) => `- ${c.sha ? String(c.sha).slice(0, 7) : ''} ${String(c.message || '').slice(0, 400)}`)
    .join('\n');
  const stats = change.stats || {};
  const internalKind = classifyInternalChange(change);
  const diff = change.diffExcerpt ? String(change.diffExcerpt).slice(0, maxDiffChars) : '(not available)';

  return [
    `Repository: ${change.repo || 'unknown'}`,
    `Event: ${change.kind || 'push'} | Branch: ${change.branch || change.pr?.headBranch || 'unknown'} (default: ${change.defaultBranch || 'main'})`,
    change.pr ? `PR #${change.pr.number}: ${change.pr.title}\n${String(change.pr.body || '').slice(0, 1200)}` : 'PR: none (direct push)',
    `Commits (${(change.commits || []).length}):\n${commits || '(none)'}`,
    `Stats: ${stats.filesChanged ?? '?'} files, +${stats.additions ?? '?'} / -${stats.deletions ?? '?'} lines`,
    `Files: ${(stats.files || []).slice(0, 50).join(', ') || '(none)'}`,
    `Internal pre-check: ${internalKind ? `INTERNAL-ONLY (${internalKind}) — do not oversell as a customer-facing feature or bug fix.` : 'may be customer-facing — stick strictly to source evidence.'}`,
    `Diff excerpt:\n${diff}`,
  ].join('\n');
}

function formatRecentUpdates(recentUpdates = []) {
  if (!recentUpdates.length) return '(no prior updates yet)';
  return recentUpdates
    .slice(0, 8)
    .map((u, idx) => {
      const h = u?.translations?.en?.headline || u?.publishedSummary?.headline || u?.summary?.headline || '';
      const b0 = u?.translations?.en?.bullets?.[0] || u?.publishedSummary?.bullets?.[0] || u?.summary?.bullets?.[0] || '';
      return `${idx + 1}. ${h}${b0 ? ` | Opening bullet: ${b0}` : ''}`;
    })
    .join('\n');
}

function normalizeCriticVerdict(raw, role, meta = {}) {
  const status = ['pass', 'revise', 'flag'].includes(raw?.status) ? raw.status : 'pass';
  const confidence = Math.max(0, Math.min(100, Number(raw?.confidence ?? 85) || 85));
  const issues = Array.isArray(raw?.issues) ? raw.issues.map(sanitizeProse).filter(Boolean) : [];
  const suggestions = Array.isArray(raw?.suggestions) ? raw.suggestions.map(sanitizeProse).filter(Boolean) : [];
  return {
    role,
    status,
    confidence: Math.round(confidence),
    issues,
    suggestions,
    provider: meta.provider || 'gemini',
    model: meta.model || 'unknown',
    durationMs: meta.durationMs || 0,
  };
}

function coerceEnglishDraft(raw, fallback) {
  const block = sanitizeLangBlock(raw, fallback);
  return {
    ...block,
    impact: IMPACT_LABELS[raw?.impact] ? raw.impact : fallback.impact,
    area: sanitizeProse(raw?.area).slice(0, 60) || fallback.area,
    risk: ['low', 'medium', 'high'].includes(raw?.risk) ? raw.risk : fallback.risk,
    breaking: Boolean(fallback.breaking),
  };
}

const CRITIC_PROMPTS = {
  factChecker: (sourceText, draftJson) => ({
    system:
      'You are the Fact-Checker (Diff Fidelity) critic on the DevBrief AI Council. Cross-check every claim strictly against the PR title, commit messages, file paths, and diff. Flag ANY fabricated feature, wrong domain (e.g., payments/billing/checkout/dates/login/passwords/security when absent in source), or unverified claim that unshipped work is live. Return JSON { role: "factChecker", status: "pass"|"revise"|"flag", confidence: 0-100, issues: [], suggestions: [] }.',
    user: `SOURCE:\n${sourceText}\n\nDRAFT:\n${draftJson}`,
  }),
  clarity: (sourceText, draftJson) => ({
    system:
      'You are the Clarity Editor critic on the DevBrief AI Council. Evaluate readability for a non-technical business owner. Flag unexplained technical jargon, vague filler, or walls of text. Return JSON { role: "clarity", status: "pass"|"revise"|"flag", confidence: 0-100, issues: [], suggestions: [] }.',
    user: `DRAFT:\n${draftJson}`,
  }),
  antiMonotony: (_sourceText, draftJson, recentText) => ({
    system:
      'You are the Anti-Monotony critic on the DevBrief AI Council. Compare the draft against the workspace\'s last 8 updates. Flag repetitive sentence starters, recycled templates, or robotic phrasing, and suggest fresh varied phrasing. Return JSON { role: "antiMonotony", status: "pass"|"revise"|"flag", confidence: 0-100, issues: [], suggestions: [] }.',
    user: `RECENT WORKSPACE UPDATES:\n${recentText}\n\nNEW DRAFT:\n${draftJson}`,
  }),
  businessImpact: (sourceText, draftJson) => ({
    system:
      'You are the Business Impact ("So What?") Analyst on the DevBrief AI Council. Distinguish real customer-facing value from internal refactoring, tests, or CI maintenance so internal plumbing is never oversold as a user feature. Return JSON { role: "businessImpact", status: "pass"|"revise"|"flag", confidence: 0-100, issues: [], suggestions: [] }.',
    user: `SOURCE:\n${sourceText}\n\nDRAFT:\n${draftJson}`,
  }),
  redactor: (sourceText, draftJson) => ({
    system:
      'You are the Client-Safe Redactor on the DevBrief AI Council. Flag leaked internal file paths, database collection/table names, stack traces, secrets, overly alarming internal bug phrasing, or unshipped branch work stated as already live. Return JSON { role: "redactor", status: "pass"|"revise"|"flag", confidence: 0-100, issues: [], suggestions: [] }.',
    user: `SOURCE:\n${sourceText}\n\nDRAFT:\n${draftJson}`,
  }),
};

/**
 * Determines whether a council-reviewed update qualifies for smart auto-publish.
 */
export function shouldAutoPublish({ councilReview, summary, aiConfig = null }) {
  const autoPublishEnabled = aiConfig?.autoPublishCleanUpdates !== false; // default: true
  if (!autoPublishEnabled) return false;
  if (!councilReview || councilReview.overallVerdict !== 'passed') return false;
  if ((councilReview.factCheckerFlags || 0) > 0) return false;
  if (summary?.hasSemanticWarning) return false;
  return true;
}

/**
 * Runs the Adaptive Multi-Agent Council on a normalized (or multi-commit compiled) GitHub change.
 */
export async function runAdaptiveCouncil(
  rawChange,
  {
    aiConfig = null,
    recentUpdates = [],
    preset = null,
    forceFullCouncil = false,
    defaults = {},
    env = process.env,
    fetchImpl = globalThis.fetch,
    keyContext = null,
  } = {},
) {
  const started = Date.now();
  const change = compileMultiCommitChange(rawChange) || rawChange;
  const fallback = heuristicTranslate(change);
  const activePreset = VALID_PRESETS.includes(preset)
    ? preset
    : VALID_PRESETS.includes(aiConfig?.defaultPreset)
      ? aiConfig.defaultPreset
      : 'detailed_brief';
  const presetInfo = STYLE_PRESETS[activePreset];

  const complexityInfo = classifyUpdateComplexity(change);
  const tier = forceFullCouncil ? 'complex' : complexityInfo.tier;

  const buildDeterministicFallbackResult = (reason = 'offline_fallback') => {
    const enBlock = sanitizeLangBlock(fallback, fallback);
    const arBlock = sanitizeLangBlock(fallback.ar, fallback.ar);
    const translations = { en: enBlock, fr: enBlock, ar: arBlock };
    const summary = withSemanticCheck(
      {
        ...fallback,
        ...enBlock,
        ar: arBlock,
        fr: enBlock,
        translations,
        preset: activePreset,
        source: 'heuristic',
      },
      change,
    );
    const councilReview = {
      tier,
      preset: activePreset,
      overallVerdict: 'needs_review',
      confidence: 60,
      revisionLoops: 0,
      factCheckerFlags: 0,
      billingSource: 'free_fallback',
      providerUsed: 'deterministic_fallback',
      fallbackReason: reason,
      agents: [],
      totalDurationMs: Date.now() - started,
      generatedAt: Date.now(),
    };
    return {
      change,
      complexity: complexityInfo,
      summary,
      translations,
      councilReview,
      autoPublish: false,
    };
  };

  // Offline / no-AI-key graceful fallback (never auto-publishes without council verification)
  const hasKeyVal = (v) => Boolean(v && String(v).trim() && v !== 'disabled' && v !== 'unset');
  const hasAnyKey = Boolean(
    defaults?.mockInvoke ||
      hasKeyVal(defaults?.geminiApiKey) ||
      hasKeyVal(defaults?.openrouterApiKey) ||
      hasKeyVal(defaults?.opencodeApiKey) ||
      hasKeyVal(defaults?.deepseekApiKey) ||
      hasKeyVal(defaults?.openaiApiKey) ||
      hasKeyVal(defaults?.anthropicApiKey) ||
      hasKeyVal(env?.GEMINI_API_KEY) ||
      hasKeyVal(env?.OPENROUTER_API_KEY) ||
      hasKeyVal(env?.OPENCODE_API_KEY) ||
      hasKeyVal(aiConfig?.apiKey) ||
      aiConfig?.roleModels ||
      (keyContext?.byokKeys && Object.values(keyContext.byokKeys).some(hasKeyVal)),
  );
  if (!hasAnyKey) {
    return buildDeterministicFallbackResult('no_api_keys');
  }

  const sourceText = formatSourceContext(change);
  const recentText = formatRecentUpdates(recentUpdates);
  const agentLogs = [];
  let effectiveBillingSource = keyContext?.billingSource || 'managed_pool';
  let primaryProviderUsed = null;

  const trackCallMeta = (res) => {
    if (!res) return;
    if (res.provider) primaryProviderUsed = res.provider;
    if (res.billingSource === 'free_fallback') {
      effectiveBillingSource = 'free_fallback';
    } else if (res.billingSource && !primaryProviderUsed) {
      effectiveBillingSource = res.billingSource;
    } else if (res.billingSource && effectiveBillingSource !== 'free_fallback') {
      effectiveBillingSource = res.billingSource;
    }
  };

  try {
    // ---- Step 1: Initial Drafter -----------------------------------------------------------------
    const drafterSystem = `You are the Initial Drafter for DevBrief. Write a clear, specific, plain-language update strictly grounded in the SOURCE.
Style preset (${presetInfo.id}): ${presetInfo.instruction}
Rules:
- Never use raw Markdown formatting (no **, ##, backticks, or HTML).
- Never invent features, bugs, or domain claims (payments, billing, checkout, dates/times, login, passwords, security) absent from SOURCE.
- If the change is a small UI/CSS/copy tweak, explain the exact tweak clearly—never write generic filler.
- Return JSON matching { headline, bullets[3], detailedBreakdown[], impact, area, risk }.`;

    const draftRes = await invokeRoleModel({
      role: 'drafter',
      complexity: tier,
      aiConfig,
      systemPrompt: drafterSystem,
      userPrompt: `SOURCE:\n${sourceText}`,
      temperature: 0.15,
      jsonSchema: DRAFT_SCHEMA,
      defaults,
      env,
      fetchImpl,
      keyContext,
    });
    trackCallMeta(draftRes);
    let currentDraft = coerceEnglishDraft(draftRes.data, fallback);
    agentLogs.push({
      role: 'drafter',
      status: 'pass',
      confidence: 90,
      issues: [],
      suggestions: [],
      provider: draftRes.provider,
      model: draftRes.model,
      durationMs: draftRes.durationMs,
    });

    // ---- Step 2: Adaptive Parallel Critic Council ------------------------------------------------
    let criticRoles;
    if (tier === 'simple') {
      criticRoles = ['factChecker'];
    } else if (tier === 'standard') {
      criticRoles = ['factChecker', 'clarity', 'antiMonotony'];
    } else {
      criticRoles = ['factChecker', 'clarity', 'antiMonotony', 'businessImpact', 'redactor'];
    }

    const draftJson = JSON.stringify(currentDraft);
    const criticResults = await Promise.all(
      criticRoles.map(async (role) => {
        const prompt =
          tier === 'simple' && role === 'factChecker'
            ? {
                system:
                  'You are the Fast-Pass Fact-Checker & Anti-Monotony Critic. Verify every claim matches SOURCE (zero fabricated features/domains) and ensure the wording is specific and not recycled from recent updates. Return JSON { role: "factChecker", status: "pass"|"revise"|"flag", confidence: 0-100, issues: [], suggestions: [] }.',
                user: `SOURCE:\n${sourceText}\n\nRECENT UPDATES:\n${recentText}\n\nDRAFT:\n${draftJson}`,
              }
            : CRITIC_PROMPTS[role](sourceText, draftJson, recentText);

        try {
          const res = await invokeRoleModel({
            role,
            complexity: tier,
            aiConfig,
            systemPrompt: prompt.system,
            userPrompt: prompt.user,
            temperature: 0.1,
            jsonSchema: CRITIC_SCHEMA,
            defaults,
            env,
            fetchImpl,
            keyContext,
          });
          trackCallMeta(res);
          return normalizeCriticVerdict(res.data, role, res);
        } catch (err) {
          if (err?.isByokError) throw err;
          logger.warn(`Council critic "${role}" failed; continuing`, { error: err.message });
          return normalizeCriticVerdict(
            { status: 'revise', confidence: 50, issues: [`Critic ${role} unavailable`], suggestions: [] },
            role,
          );
        }
      }),
    );
    agentLogs.push(...criticResults);

    // ---- Step 3: Lead Editor Synthesizer ---------------------------------------------------------
    const needsLeadSynthesis = tier !== 'simple' || criticResults.some((c) => c.status !== 'pass');
    if (needsLeadSynthesis) {
      const editorRes = await invokeRoleModel({
        role: 'leadEditor',
        complexity: tier,
        aiConfig,
        systemPrompt: `You are the Lead Editor (Synthesizer) of the DevBrief AI Council.
Produce the final polished, detailed, plain-language English update using the Initial Draft and all Critic Verdicts.
Priority hierarchy when critics conflict: Fact-Checker > Redactor > Business Impact > Clarity > Anti-Monotony.
Style preset (${presetInfo.id}): ${presetInfo.instruction}
Do NOT use Markdown tokens (**, ##, backticks) or raw HTML. Return JSON matching { headline, bullets[3], detailedBreakdown[], impact, area, risk }.`,
        userPrompt: `SOURCE:\n${sourceText}\n\nINITIAL DRAFT:\n${draftJson}\n\nCRITIC VERDICTS:\n${JSON.stringify(criticResults)}`,
        temperature: 0.1,
        jsonSchema: DRAFT_SCHEMA,
        defaults,
        env,
        fetchImpl,
        keyContext,
      });
      trackCallMeta(editorRes);
      currentDraft = coerceEnglishDraft(editorRes.data, fallback);
      agentLogs.push({
        role: 'leadEditor',
        status: 'pass',
        confidence: 95,
        issues: [],
        suggestions: [],
        provider: editorRes.provider,
        model: editorRes.model,
        durationMs: editorRes.durationMs,
      });
    }

    // ---- Step 4: Bounded Hallucination Revision Loop (Max 2 Loops) -------------------------------
    let revisionLoops = 0;
    let semanticCheck = detectSemanticMismatch(currentDraft, change);
    let lastFactCheck = criticResults.find((c) => c.role === 'factChecker') || { status: 'pass', issues: [], confidence: 90 };

    const shouldVerifyLoop =
      semanticCheck.hasSemanticWarning ||
      lastFactCheck.status === 'flag' ||
      (tier !== 'simple' && lastFactCheck.status === 'revise');

    if (shouldVerifyLoop) {
      while (revisionLoops < MAX_REVISION_LOOPS) {
        const violations = [
          ...semanticCheck.semanticWarnings.map((w) => `Unsupported domain claim "${w.term}" (${w.label}) in ${w.field}`),
          ...(lastFactCheck.status === 'flag' || lastFactCheck.status === 'revise' ? lastFactCheck.issues : []),
        ];
        if (!violations.length) break;

        revisionLoops++;
        const revRes = await invokeRoleModel({
          role: 'leadEditor',
          complexity: tier,
          aiConfig,
          systemPrompt: `You are the Lead Editor executing Revision Loop #${revisionLoops} to eliminate factual or semantic violations.
Remove EVERY unsupported claim listed below and keep ONLY claims directly proven by SOURCE. No Markdown tokens. Return JSON { headline, bullets[3], detailedBreakdown[], impact, area, risk }.`,
          userPrompt: `SOURCE:\n${sourceText}\n\nCURRENT DRAFT:\n${JSON.stringify(currentDraft)}\n\nVIOLATIONS TO FIX:\n${violations.map((v) => `- ${v}`).join('\n')}`,
          temperature: 0.05,
          jsonSchema: DRAFT_SCHEMA,
          defaults,
          env,
          fetchImpl,
          keyContext,
        });
        trackCallMeta(revRes);
        currentDraft = coerceEnglishDraft(revRes.data, fallback);
        semanticCheck = detectSemanticMismatch(currentDraft, change);

        // Re-run Fact-Checker verification on the revised draft
        const recheckPrompt = CRITIC_PROMPTS.factChecker(sourceText, JSON.stringify(currentDraft));
        const recheckRes = await invokeRoleModel({
          role: 'factChecker',
          complexity: tier,
          aiConfig,
          systemPrompt: recheckPrompt.system,
          userPrompt: recheckPrompt.user,
          temperature: 0.05,
          jsonSchema: CRITIC_SCHEMA,
          defaults,
          env,
          fetchImpl,
          keyContext,
        });
        trackCallMeta(recheckRes);
        lastFactCheck = normalizeCriticVerdict(recheckRes.data, 'factChecker', recheckRes);
        agentLogs.push({ ...lastFactCheck, role: `factChecker.loop${revisionLoops}` });

        if (!semanticCheck.hasSemanticWarning && lastFactCheck.status === 'pass') {
          break;
        }
      }
    }

    // ---- Step 5: Trilingual Generation (en / fr / ar) --------------------------------------------
    let frBlock = sanitizeLangBlock(currentDraft, fallback);
    let arBlock = sanitizeLangBlock(fallback.ar, fallback.ar);
    try {
      const trRes = await invokeRoleModel({
        role: 'translator',
        complexity: tier,
        aiConfig,
        systemPrompt:
          'You are a professional bilingual translator for DevBrief. Translate the verified English product update into natural French ("fr") and Modern Standard Arabic ("ar"). Preserve 100% factual accuracy—NEVER add claims, features, or bug fixes not in the English text. No Markdown tokens. Return JSON { fr: { headline, bullets[3], detailedBreakdown[] }, ar: { headline, bullets[3], detailedBreakdown[] } }.',
        userPrompt: `VERIFIED ENGLISH UPDATE:\n${JSON.stringify({
          headline: currentDraft.headline,
          bullets: currentDraft.bullets,
          detailedBreakdown: currentDraft.detailedBreakdown,
        })}`,
        temperature: 0.1,
        jsonSchema: TRILINGUAL_SCHEMA,
        defaults,
        env,
        fetchImpl,
        keyContext,
      });
      trackCallMeta(trRes);
      frBlock = sanitizeLangBlock(trRes.data?.fr, currentDraft);
      arBlock = sanitizeLangBlock(trRes.data?.ar, fallback.ar);
    } catch (trErr) {
      if (trErr?.isByokError) throw trErr;
      logger.warn('Trilingual translation failed; using English/heuristic fallback', { error: trErr.message });
    }

    const enBlock = sanitizeLangBlock(currentDraft, fallback);
    const translations = { en: enBlock, fr: frBlock, ar: arBlock };

    const summary = withSemanticCheck(
      {
        headline: enBlock.headline,
        bullets: enBlock.bullets,
        detailedBreakdown: enBlock.detailedBreakdown,
        ar: arBlock,
        fr: frBlock,
        translations,
        impact: currentDraft.impact,
        area: currentDraft.area,
        risk: currentDraft.risk,
        breaking: currentDraft.breaking,
        preset: activePreset,
        source: 'council',
        reviewed: true,
      },
      change,
    );

    // Compute final verdict & confidence
    const factCheckerFlags = lastFactCheck.status === 'flag' ? Math.max(1, lastFactCheck.issues.length) : 0;
    const unresolvedFlags =
      factCheckerFlags > 0 ||
      summary.hasSemanticWarning ||
      (lastFactCheck.status !== 'pass' && revisionLoops >= MAX_REVISION_LOOPS) ||
      criticResults.some((c) => c.role === 'redactor' && c.status === 'flag' && revisionLoops === 0 && !needsLeadSynthesis);

    const criticConfidences = criticResults.map((c) => c.confidence).filter((n) => typeof n === 'number');
    const avgConfidence = criticConfidences.length
      ? Math.round(criticConfidences.reduce((a, b) => a + b, 0) / criticConfidences.length)
      : 85;

    const councilReview = {
      tier,
      preset: activePreset,
      overallVerdict: unresolvedFlags ? 'needs_review' : 'passed',
      confidence: summary.hasSemanticWarning ? Math.min(avgConfidence, 45) : avgConfidence,
      revisionLoops,
      factCheckerFlags,
      billingSource: effectiveBillingSource,
      providerUsed: primaryProviderUsed || 'gemini',
      agents: agentLogs,
      totalDurationMs: Date.now() - started,
      generatedAt: Date.now(),
    };

    const autoPublish = shouldAutoPublish({ councilReview, summary, aiConfig });

    return {
      change,
      complexity: complexityInfo,
      summary,
      translations,
      councilReview,
      autoPublish,
    };
  } catch (err) {
    // Surface BYOK auth/quota failures cleanly to the calling developer
    if (err?.isByokError) throw err;
    logger.warn('All remote AI providers failed; falling back to deterministic grounded translator', {
      error: err.message,
    });
    return buildDeterministicFallbackResult('all_remote_providers_failed');
  }
}

/**
 * Rewrites an existing update in a chosen style preset across en/fr/ar,
 * verified by Fact-Checker + deterministic semantic mismatch check.
 */
export async function restyleWithPreset({
  change,
  currentSummary,
  preset = 'detailed_brief',
  aiConfig = null,
  defaults = {},
  env = process.env,
  fetchImpl = globalThis.fetch,
  keyContext = null,
}) {
  const activePreset = VALID_PRESETS.includes(preset) ? preset : 'detailed_brief';
  const presetInfo = STYLE_PRESETS[activePreset];
  const sourceText = formatSourceContext(change);
  const fallback = heuristicTranslate(change);

  const restyleRes = await invokeRoleModel({
    role: 'leadEditor',
    complexity: 'standard',
    aiConfig,
    systemPrompt: `You are the DevBrief Lead Editor rewriting an update into the "${presetInfo.label}" style preset.
Preset instructions: ${presetInfo.instruction}
STRICT GROUNDING: Every claim must be supported by SOURCE. Never invent features or bug fixes. No Markdown tokens.
Return JSON { headline, bullets[3], detailedBreakdown[], impact, area, risk }.`,
    userPrompt: `SOURCE:\n${sourceText}\n\nEXISTING SUMMARY:\n${JSON.stringify(currentSummary || {})}`,
    temperature: 0.15,
    jsonSchema: DRAFT_SCHEMA,
    defaults,
    env,
    fetchImpl,
    keyContext,
  });

  const restyled = coerceEnglishDraft(restyleRes.data, fallback);
  const fcPrompt = CRITIC_PROMPTS.factChecker(sourceText, JSON.stringify(restyled));
  const fcRes = await invokeRoleModel({
    role: 'factChecker',
    complexity: 'standard',
    aiConfig,
    systemPrompt: fcPrompt.system,
    userPrompt: fcPrompt.user,
    temperature: 0.05,
    jsonSchema: CRITIC_SCHEMA,
    defaults,
    env,
    fetchImpl,
    keyContext,
  });
  const factVerdict = normalizeCriticVerdict(fcRes.data, 'factChecker', fcRes);

  const trRes = await invokeRoleModel({
    role: 'translator',
    complexity: 'standard',
    aiConfig,
    systemPrompt:
      'Translate the verified English update into natural French ("fr") and Modern Standard Arabic ("ar") with 100% factual fidelity and zero Markdown tokens. Return JSON { fr: { headline, bullets[3], detailedBreakdown[] }, ar: { headline, bullets[3], detailedBreakdown[] } }.',
    userPrompt: JSON.stringify({
      headline: restyled.headline,
      bullets: restyled.bullets,
      detailedBreakdown: restyled.detailedBreakdown,
    }),
    temperature: 0.1,
    jsonSchema: TRILINGUAL_SCHEMA,
    defaults,
    env,
    fetchImpl,
    keyContext,
  });

  const enBlock = sanitizeLangBlock(restyled, fallback);
  const frBlock = sanitizeLangBlock(trRes.data?.fr, restyled);
  const arBlock = sanitizeLangBlock(trRes.data?.ar, fallback.ar);
  const translations = { en: enBlock, fr: frBlock, ar: arBlock };

  const summary = withSemanticCheck(
    {
      ...restyled,
      ...enBlock,
      ar: arBlock,
      fr: frBlock,
      translations,
      preset: activePreset,
      source: 'council',
      reviewed: true,
    },
    change,
  );

  return {
    summary,
    translations,
    factCheck: factVerdict,
    passedVerification: factVerdict.status !== 'flag' && !summary.hasSemanticWarning,
    billingSource: restyleRes.billingSource || keyContext?.billingSource || 'managed_pool',
    providerUsed: restyleRes.provider || 'gemini',
  };
}
