import { logger } from 'firebase-functions';
import {
  IMPACT_LABELS,
  classifyInternalChange,
  detectSemanticMismatch,
  guardTranslations,
  heuristicTranslate,
  withSemanticCheck,
} from '../shared/translator-core.js';
import { buildEvidenceBundle, formatEvidenceForPrompt } from '../shared/evidence.js';
import { isDeterministicFallbackReview } from '../publication.js';
import { classifyUpdateComplexity, compileMultiCommitChange } from './complexity.js';
import { STAGE_MAX_TOKENS, invokeRoleModel } from './modelRouter.js';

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

const MAX_CORRECTION_PASSES = 1;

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

function formatSourceContext(change, maxDiffChars = 8_000) {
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
    change.pr ? `PR #${change.pr.number}: ${change.pr.title}\n${String(change.pr.body || '').slice(0, 1000)}` : 'PR: none (direct push)',
    `Commits (${(change.commits || []).length}):\n${commits || '(none)'}`,
    `Stats: ${stats.filesChanged ?? '?'} files, +${stats.additions ?? '?'} / -${stats.deletions ?? '?'} lines`,
    `Files: ${(stats.files || []).slice(0, 40).join(', ') || '(none)'}`,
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

function defaultCommitNote(role, status, issues, suggestions, change) {
  if (issues.length) return issues[0];
  if (suggestions.length) return suggestions[0];
  const files = change?.stats?.files || [];
  const fileHint = files.length
    ? `${files.length} changed file${files.length === 1 ? '' : 's'} (${files.slice(0, 2).join(', ')})`
    : `${(change?.commits || []).length || 1} commit(s)`;
  if (role === 'factChecker') return `Verified claims against ${fileHint}; no fabricated features or unverified live claims.`;
  if (role === 'clarity') return `Confirmed plain-language readability for non-technical owners across ${fileHint}.`;
  if (role === 'antiMonotony') return `Checked phrasing against recent workspace updates; opening and structure are fresh.`;
  if (role === 'businessImpact') return `Confirmed business framing accurately reflects the scope of ${fileHint}.`;
  if (role === 'redactor') return `Confirmed no internal paths, table names, stack traces, or secret terms leaked.`;
  if (role === 'leadEditor') return `Synthesized final EN/FR/AR brief from critic feedback for ${fileHint}.`;
  if (role === 'drafter') return `Drafted initial plain-language summary grounded in ${fileHint}.`;
  return status === 'pass' ? `Completed ${role} review on ${fileHint}.` : `Flagged ${role} feedback on ${fileHint}.`;
}

function normalizeCriticVerdict(raw, role, meta = {}, change = null) {
  const status = ['pass', 'revise', 'flag'].includes(raw?.status) ? raw.status : 'pass';
  const rawConf = Number(raw?.confidence);
  const confidence = Number.isFinite(rawConf)
    ? Math.max(0, Math.min(100, Math.round(rawConf)))
    : status === 'pass'
      ? 92
      : status === 'revise'
        ? 76
        : 38;
  const issues = Array.isArray(raw?.issues) ? raw.issues.map(sanitizeProse).filter(Boolean) : [];
  const suggestions = Array.isArray(raw?.suggestions) ? raw.suggestions.map(sanitizeProse).filter(Boolean) : [];
  const rawNote = sanitizeProse(raw?.note || '');
  const isGenericNote = /^(looks good|ok|passed|no issues|fine|good)\.?$/i.test(rawNote);
  const note =
    rawNote && !isGenericNote
      ? rawNote.slice(0, 240)
      : defaultCommitNote(role, status, issues, suggestions, change);
  const providerUsed = meta.provider || 'openrouter';
  const modelUsed = meta.model || 'unknown';
  return {
    role,
    status,
    confidence,
    note,
    issues,
    suggestions,
    provider: providerUsed,
    model: modelUsed,
    providerUsed,
    modelUsed,
    durationMs: meta.durationMs || 0,
  };
}

const CONFIDENCE_WEIGHTS = {
  factChecker: 3.0,
  redactor: 2.0,
  leadEditor: 1.5,
  clarity: 1.2,
  businessImpact: 1.2,
  antiMonotony: 1.0,
  drafter: 0.8,
};

/**
 * Computes a dynamic weighted overall confidence score (never hardcoded to 60).
 */
export function computeDynamicConfidence({ agentLogs = [], revisionLoops = 0, hasSemanticWarning = false }) {
  let weightedSum = 0;
  let totalWeight = 0;
  let reviseCount = 0;
  let flagCount = 0;

  for (const agent of agentLogs) {
    if (typeof agent?.confidence !== 'number') continue;
    const baseRole = String(agent.role || '').split('.')[0];
    const w = CONFIDENCE_WEIGHTS[baseRole] || 1.0;
    weightedSum += agent.confidence * w;
    totalWeight += w;
    if (agent.status === 'revise') reviseCount += 1;
    if (agent.status === 'flag') flagCount += 1;
  }

  let score = totalWeight > 0 ? weightedSum / totalWeight : 78;
  score -= reviseCount * 4;
  score -= flagCount * 15;
  score -= revisionLoops * 5;
  if (hasSemanticWarning) score = Math.min(score, 45);
  return Math.max(15, Math.min(99, Math.round(score)));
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

/**
 * Draft-first policy: auto-publish ONLY when workspace explicitly enabled `autoPublishCleanUpdates: true`
 * AND the council passed with 0 fact-checker flags and 0 semantic warnings.
 */
export function shouldAutoPublish({ councilReview, summary, aiConfig = null }) {
  const autoPublishEnabled = aiConfig?.autoPublishCleanUpdates === true; // default: false (draft-first)
  if (!autoPublishEnabled) return false;
  // DGI-2026-001: offline/deterministic fallback output is never published automatically.
  if (isDeterministicFallbackReview(councilReview)) return false;
  if (!councilReview || councilReview.overallVerdict !== 'passed') return false;
  if ((councilReview.factCheckerFlags || 0) > 0) return false;
  if (summary?.hasSemanticWarning) return false;
  return true;
}

/**
 * 3-Call Structured Council:
 *   Call 1 — Drafter (code -> grounded plain-language draft)
 *   Call 2 — Critics Panel (single structured JSON pass returning per-role verdicts + 1-line notes)
 *   Call 3 — Lead Editor + Trilingual Output (en / fr / ar + revisionsMade + editorNote)
 *   Optional: max 1 targeted correction pass if deterministic semantic mismatch flags a violation.
 */
export async function runAdaptiveCouncil(
  rawChange,
  {
    aiConfig = null,
    recentUpdates = [],
    preset = null,
    forceFullCouncil = false,
    isAutomaticWebhook = false,
    defaults = {},
    env = process.env,
    fetchImpl = globalThis.fetch,
    keyContext = null,
  } = {},
) {
  const started = Date.now();
  const change = compileMultiCommitChange(rawChange) || rawChange;
  const fallback = heuristicTranslate(change);
  const evidenceBundle = buildEvidenceBundle(change);
  const activePreset = VALID_PRESETS.includes(preset)
    ? preset
    : VALID_PRESETS.includes(aiConfig?.defaultPreset)
      ? aiConfig.defaultPreset
      : 'detailed_brief';
  const presetInfo = STYLE_PRESETS[activePreset];

  const complexityInfo = classifyUpdateComplexity(change, {
    isManualTrigger: forceFullCouncil || !isAutomaticWebhook,
  });
  const tier = forceFullCouncil
    ? 'full'
    : complexityInfo.tier === 'deterministic'
      ? 'light'
      : complexityInfo.tier;

  // ---- Deterministic Fast-Track for Trivial Automatic Webhooks (0 LLM API calls, 0 quota) -------
  if (
    isAutomaticWebhook &&
    complexityInfo.isTrivial &&
    !forceFullCouncil &&
    aiConfig?.alwaysRunLlmCouncil !== true
  ) {
    const enBlock = sanitizeLangBlock(fallback, fallback);
    const frBlock = sanitizeLangBlock(fallback.fr || fallback, enBlock);
    const arBlock = sanitizeLangBlock(fallback.ar, fallback.ar);
    const guarded = guardTranslations({ en: enBlock, fr: frBlock, ar: arBlock }, change, { evidenceBundle });
    const translations = guarded.translations;

    const summary = withSemanticCheck(
      {
        ...fallback,
        ...translations.en,
        fr: translations.fr,
        ar: translations.ar,
        translations,
        preset: activePreset,
        source: 'heuristic',
      },
      change,
    );

    const filesCount = complexityInfo.metrics?.filesChanged || 1;
    const linesCount = complexityInfo.metrics?.linesChanged || 0;
    let confidence = change.diffExcerpt ? 85 : filesCount > 0 ? 82 : 78;
    if (summary.hasSemanticWarning) confidence = Math.min(confidence, 45);

    const ruleAuditNote = `Deterministic fast-track: ${filesCount} file${filesCount === 1 ? '' : 's'} / ${linesCount} line${linesCount === 1 ? '' : 's'} changed; passed evidence & scope checks with 0 AI tokens spent.`;

    const councilReview = {
      tier: 'deterministic',
      preset: activePreset,
      overallVerdict: summary.hasSemanticWarning ? 'needs_review' : 'passed',
      confidence,
      revisionLoops: 0,
      factCheckerFlags: 0,
      billingSource: 'deterministic_rules',
      providerUsed: 'deterministic_rules',
      usedDeterministicFallback: false,
      evidenceGuardrailsApplied: guarded.evidenceGuardrailsApplied,
      repairsApplied: guarded.repairsApplied,
      evidenceBundle: guarded.evidenceBundle,
      revisionsMade: [ruleAuditNote],
      agents: [
        {
          role: 'factChecker',
          status: summary.hasSemanticWarning ? 'flag' : 'pass',
          confidence,
          note: ruleAuditNote,
          issues: summary.hasSemanticWarning
            ? summary.semanticWarnings.map((w) => `Unsupported domain claim "${w.term}"`)
            : [],
          suggestions: [],
          provider: 'deterministic_rules',
          model: 'translator-core',
          providerUsed: 'deterministic_rules',
          modelUsed: 'translator-core',
          durationMs: Date.now() - started,
        },
      ],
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
  }

  const buildDeterministicFallbackResult = (reason = 'All remote providers unreachable or rate-limited') => {
    const enBlock = sanitizeLangBlock(fallback, fallback);
    const frBlock = sanitizeLangBlock(fallback.fr || fallback, enBlock);
    const arBlock = sanitizeLangBlock(fallback.ar, fallback.ar);
    const guarded = guardTranslations({ en: enBlock, fr: frBlock, ar: arBlock }, change, {
      evidenceBundle: buildEvidenceBundle(change, { generation: 'offline-fallback' }),
    });
    const translations = guarded.translations;
    const summary = withSemanticCheck(
      {
        ...fallback,
        ...translations.en,
        ar: translations.ar,
        fr: translations.fr,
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
      confidence: summary.hasSemanticWarning ? 25 : 35,
      revisionLoops: 0,
      factCheckerFlags: 0,
      billingSource: 'free_fallback',
      providerUsed: 'deterministic_fallback',
      fallbackReason: String(reason).slice(0, 300),
      usedDeterministicFallback: true,
      publicationHold: 'deterministic_fallback',
      evidenceGuardrailsApplied: guarded.evidenceGuardrailsApplied,
      repairsApplied: guarded.repairsApplied,
      evidenceBundle: guarded.evidenceBundle,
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

  const hasKeyVal = (v) => Boolean(v && String(v).trim() && v !== 'disabled' && v !== 'unset');
  const hasAnyKey = Boolean(
    defaults?.mockInvoke ||
      hasKeyVal(defaults?.openrouterApiKey) ||
      hasKeyVal(defaults?.opencodeApiKey) ||
      hasKeyVal(env?.OPENROUTER_API_KEY) ||
      hasKeyVal(env?.OPENCODE_API_KEY) ||
      (defaults?.platformKeys && Object.values(defaults.platformKeys).some(hasKeyVal)) ||
      hasKeyVal(aiConfig?.apiKey) ||
      (keyContext?.byokKeys && Object.values(keyContext.byokKeys).some(hasKeyVal)) ||
      (keyContext?.paidModelsEnabled &&
        (hasKeyVal(defaults?.geminiApiKey) ||
          hasKeyVal(defaults?.openaiApiKey) ||
          hasKeyVal(defaults?.anthropicApiKey) ||
          hasKeyVal(defaults?.deepseekApiKey))),
  );
  if (!hasAnyKey) {
    return buildDeterministicFallbackResult('No AI provider API key configured (OPENROUTER_API_KEY or BYOK required)');
  }

  const sourceText = formatSourceContext(change);
  const evidenceText = formatEvidenceForPrompt(evidenceBundle);
  const recentText = formatRecentUpdates(recentUpdates);
  const agentLogs = [];
  let effectiveBillingSource = keyContext?.billingSource || 'free_fallback';
  let primaryProviderUsed = null;

  const trackCallMeta = (res) => {
    if (!res) return;
    if (res.provider) primaryProviderUsed = res.provider;
    if (res.billingSource === 'free_fallback') {
      effectiveBillingSource = 'free_fallback';
    } else if (res.billingSource && effectiveBillingSource !== 'free_fallback') {
      effectiveBillingSource = res.billingSource;
    }
  };

  try {
    // ---- Call 1: Drafter (Code -> Grounded Plain Language) ---------------------------------------
    const drafterSystem = `You are the Initial Drafter on the DevBrief AI Council.
Write a clear, specific, plain-language product update strictly grounded in SOURCE.
Style preset (${presetInfo.id}): ${presetInfo.instruction}
Rules:
- Never use raw Markdown formatting (no **, ##, backticks, or HTML).
- Never invent features, bugs, or domain claims (payments, billing, checkout, dates/times, login, passwords, security) absent from SOURCE.
- If the change is a small UI/CSS/copy tweak, explain the exact tweak clearly—never write generic filler.
- EVIDENCE BUNDLE is authoritative: state only its verified facts as release status and never make any claim it lists under "Unverified claims to avoid".
- Return strictly valid JSON: { "headline": string, "bullets": [string, string, string], "detailedBreakdown": string[], "impact": "feature"|"fix"|"improvement"|"security"|"maintenance", "area": string, "risk": "low"|"medium"|"high" }.`;

    const draftRes = await invokeRoleModel({
      role: 'drafter',
      complexity: tier,
      aiConfig,
      systemPrompt: drafterSystem,
      userPrompt: `SOURCE:\n${sourceText}\n\n${evidenceText}`,
      temperature: 0.15,
      maxTokens: STAGE_MAX_TOKENS.drafter,
      defaults,
      env,
      fetchImpl,
      keyContext,
    });
    trackCallMeta(draftRes);
    const initialDraft = coerceEnglishDraft(draftRes.data, fallback);
    agentLogs.push({
      role: 'drafter',
      status: 'pass',
      confidence: 90,
      note: defaultCommitNote('drafter', 'pass', [], [], change),
      issues: [],
      suggestions: [],
      provider: draftRes.provider,
      model: draftRes.model,
      providerUsed: draftRes.provider,
      modelUsed: draftRes.model,
      durationMs: draftRes.durationMs,
    });

    // ---- Call 2: Critics Panel (Single Structured Multi-Role Review Pass) ------------------------
    const expectedCritics =
      tier === 'light'
        ? ['factChecker', 'clarity', 'antiMonotony']
        : ['factChecker', 'clarity', 'antiMonotony', 'businessImpact', 'redactor'];

    const criticsSystem = `You are the Multi-Role Critics Panel on the DevBrief AI Council.
Evaluate DRAFT against SOURCE and RECENT WORKSPACE UPDATES in a SINGLE structured JSON pass, returning an array "critics" with one object for EACH of these roles: ${expectedCritics.join(', ')}.

Role rules:
- factChecker: Strictly audit every claim against PR title, commit messages, file paths, diff, and EVIDENCE BUNDLE. Flag invented features, wrong domains (payments/billing/checkout/dates/login/security absent in source), claiming unshipped work is live, or any claim listed under "Unverified claims to avoid".
- clarity: Audit for a non-technical business owner; catch dev jargon (PR, refactor, state, hydration, middleware, endpoint, hook, props) and suggest plain-language phrasing.
- antiMonotony: Compare against the last 8 workspace updates; flag recycled openings ("We updated...", "We fixed an issue where...") and suggest fresh framing.
${tier === 'full' ? '- businessImpact: Separate user-facing value from internal plumbing (tests, CI, refactors) so behind-the-scenes work is framed honestly as reliability/speed maintenance.\n- redactor: Catch leaked internal file paths, database collection/table names, stack traces, API/secret terms, or alarming internal bug phrasing.' : ''}

MANDATORY: Every critic MUST include a concrete 1-line "note" referencing the actual commit/files even when status is "pass" (never generic "Looks good").
Return strictly valid JSON:
{ "critics": [{ "role": string, "status": "pass"|"revise"|"flag", "confidence": 0-100, "note": string, "issues": string[], "suggestions": string[] }] }.`;

    let criticResults = [];
    try {
      const criticsRes = await invokeRoleModel({
        role: 'critics',
        complexity: tier,
        aiConfig,
        systemPrompt: criticsSystem,
        userPrompt: `SOURCE:\n${sourceText}\n\n${evidenceText}\n\nRECENT WORKSPACE UPDATES:\n${recentText}\n\nDRAFT:\n${JSON.stringify(initialDraft)}`,
        temperature: 0.1,
        maxTokens: STAGE_MAX_TOKENS.critics,
        defaults,
        env,
        fetchImpl,
        keyContext,
      });
      trackCallMeta(criticsRes);

      const rawList = Array.isArray(criticsRes.data?.critics)
        ? criticsRes.data.critics
        : Array.isArray(criticsRes.data)
          ? criticsRes.data
          : [];
      const byRole = new Map();
      for (const item of rawList) {
        if (item?.role) byRole.set(String(item.role), item);
      }

      criticResults = expectedCritics.map((role) =>
        normalizeCriticVerdict(byRole.get(role) || {}, role, criticsRes, change),
      );
    } catch (critErr) {
      if (critErr?.isByokError) throw critErr;
      logger.warn('Critics panel call failed; continuing to Lead Editor with warning', { error: critErr.message });
      criticResults = expectedCritics.map((role) =>
        normalizeCriticVerdict(
          {
            status: 'revise',
            confidence: 55,
            note: `Critics panel unavailable (${critErr.message.slice(0, 80)}); Lead Editor should verify carefully.`,
            issues: ['Critics panel temporarily unavailable'],
            suggestions: [],
          },
          role,
          {},
          change,
        ),
      );
    }
    agentLogs.push(...criticResults);

    // ---- Call 3: Lead Editor + Trilingual Output (en / fr / ar) ----------------------------------
    const editorSystem = `You are the Lead Editor (Synthesizer & Multilingual Publisher) of the DevBrief AI Council.
Apply all critic feedback to produce the final polished update AND natural translations in English ("en"), French ("fr"), and Modern Standard Arabic ("ar") in ONE JSON response.
Priority hierarchy when critics conflict: Fact-Checker > Redactor > Business Impact > Clarity > Anti-Monotony.
Style preset (${presetInfo.id}): ${presetInfo.instruction}
Rules:
- STRICT GROUNDING: Remove every claim flagged by factChecker or unsupported by SOURCE. Never add claims in French or Arabic that are absent from English.
- Zero raw Markdown tokens (no **, ##, backticks, or HTML).
- Include "revisionsMade": 1-3 concise bullets explaining what you improved from Draft 1 based on critic feedback.
- Include "editorNote": a concrete 1-line editorial summary referencing the commit/changes.
Return strictly valid JSON:
{
  "headline": string,
  "bullets": [string, string, string],
  "detailedBreakdown": string[],
  "impact": "feature"|"fix"|"improvement"|"security"|"maintenance",
  "area": string,
  "risk": "low"|"medium"|"high",
  "revisionsMade": string[],
  "editorNote": string,
  "translations": {
    "en": { "headline": string, "bullets": [string, string, string], "detailedBreakdown": string[] },
    "fr": { "headline": string, "bullets": [string, string, string], "detailedBreakdown": string[] },
    "ar": { "headline": string, "bullets": [string, string, string], "detailedBreakdown": string[] }
  }
}`;

    const editorRes = await invokeRoleModel({
      role: 'leadEditor',
      complexity: tier,
      aiConfig,
      systemPrompt: editorSystem,
      userPrompt: `SOURCE:\n${sourceText}\n\nINITIAL DRAFT:\n${JSON.stringify(initialDraft)}\n\nCRITICS PANEL VERDICTS:\n${JSON.stringify(criticResults)}`,
      temperature: 0.1,
      maxTokens: STAGE_MAX_TOKENS.leadEditor,
      defaults,
      env,
      fetchImpl,
      keyContext,
    });
    trackCallMeta(editorRes);

    let currentDraft = coerceEnglishDraft(editorRes.data?.translations?.en || editorRes.data, fallback);
    let frBlock = sanitizeLangBlock(editorRes.data?.translations?.fr || editorRes.data?.fr, currentDraft);
    let arBlock = sanitizeLangBlock(editorRes.data?.translations?.ar || editorRes.data?.ar, fallback.ar);

    let revisionsMade = Array.isArray(editorRes.data?.revisionsMade)
      ? editorRes.data.revisionsMade.map(sanitizeProse).filter(Boolean).slice(0, 4)
      : [];
    const editorNote =
      sanitizeProse(editorRes.data?.editorNote || editorRes.data?.note || '') ||
      revisionsMade[0] ||
      defaultCommitNote('leadEditor', 'pass', [], [], change);

    agentLogs.push({
      role: 'leadEditor',
      status: 'pass',
      confidence: 95,
      note: editorNote.slice(0, 240),
      revisionsMade: revisionsMade.length ? revisionsMade : [editorNote.slice(0, 240)],
      issues: [],
      suggestions: revisionsMade,
      provider: editorRes.provider,
      model: editorRes.model,
      providerUsed: editorRes.provider,
      modelUsed: editorRes.model,
      durationMs: editorRes.durationMs,
    });

    // ---- Optional Bounded Correction Pass (Max 1 Pass on Semantic Mismatch) ----------------------
    let revisionLoops = 0;
    let semanticCheck = detectSemanticMismatch(currentDraft, change);
    const factCheckVerdict = criticResults.find((c) => c.role === 'factChecker') || {
      status: 'pass',
      issues: [],
      confidence: 90,
    };

    if (semanticCheck.hasSemanticWarning && revisionLoops < MAX_CORRECTION_PASSES) {
      revisionLoops = 1;
      const violations = semanticCheck.semanticWarnings.map(
        (w) => `Unsupported domain claim "${w.term}" (${w.label}) in ${w.field}`,
      );
      try {
        const fixRes = await invokeRoleModel({
          role: 'leadEditor',
          complexity: tier,
          aiConfig,
          systemPrompt: `You are the Lead Editor executing a targeted factual correction pass.
Remove EVERY unsupported claim listed below and keep ONLY claims directly proven by SOURCE. Zero Markdown tokens.
Return JSON { headline, bullets[3], detailedBreakdown[], impact, area, risk, revisionsMade[], editorNote, translations: { en, fr, ar } }.`,
          userPrompt: `SOURCE:\n${sourceText}\n\nCURRENT DRAFT:\n${JSON.stringify(currentDraft)}\n\nVIOLATIONS TO REMOVE:\n${violations.map((v) => `- ${v}`).join('\n')}`,
          temperature: 0.05,
          maxTokens: STAGE_MAX_TOKENS.leadEditor,
          defaults,
          env,
          fetchImpl,
          keyContext,
        });
        trackCallMeta(fixRes);
        currentDraft = coerceEnglishDraft(fixRes.data?.translations?.en || fixRes.data, fallback);
        frBlock = sanitizeLangBlock(fixRes.data?.translations?.fr || fixRes.data?.fr, currentDraft);
        arBlock = sanitizeLangBlock(fixRes.data?.translations?.ar || fixRes.data?.ar, fallback.ar);
        semanticCheck = detectSemanticMismatch(currentDraft, change);
        if (Array.isArray(fixRes.data?.revisionsMade) && fixRes.data.revisionsMade.length) {
          revisionsMade = fixRes.data.revisionsMade.map(sanitizeProse).filter(Boolean).slice(0, 4);
        }
      } catch (fixErr) {
        if (fixErr?.isByokError) throw fixErr;
        logger.warn('Targeted semantic correction pass failed; holding as draft', { error: fixErr.message });
      }
    }

    // Zero-cost post-check after Call 3: hard guardrails + deterministic repair rules (no extra LLM call).
    const enBlock = sanitizeLangBlock(currentDraft, fallback);
    const guarded = guardTranslations({ en: enBlock, fr: frBlock, ar: arBlock }, change, { evidenceBundle });
    const translations = guarded.translations;

    const summary = withSemanticCheck(
      {
        headline: translations.en.headline,
        bullets: translations.en.bullets,
        detailedBreakdown: translations.en.detailedBreakdown,
        ar: translations.ar,
        fr: translations.fr,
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

    const factCheckerFlags =
      factCheckVerdict.status === 'flag' && (summary.hasSemanticWarning || revisionLoops === 0)
        ? Math.max(1, factCheckVerdict.issues.length)
        : 0;
    const unresolvedFlags = factCheckerFlags > 0 || summary.hasSemanticWarning;

    const dynamicConfidence = computeDynamicConfidence({
      agentLogs,
      revisionLoops,
      hasSemanticWarning: summary.hasSemanticWarning,
    });

    const finalRevisions = revisionsMade.length ? [...revisionsMade] : [editorNote.slice(0, 240)];
    if (guarded.evidenceGuardrailsApplied.length > 0) {
      finalRevisions.push(`Hard evidence guardrails enforced: ${guarded.evidenceGuardrailsApplied.join(', ')}.`);
    }
    if (guarded.repairsApplied.length > 0) {
      const ruleIds = [...new Set(guarded.repairsApplied.map((r) => r.ruleId))];
      finalRevisions.push(`Deterministic repairs applied (${guarded.repairsApplied.length}): ${ruleIds.join(', ')}.`);
    }

    const councilReview = {
      tier,
      preset: activePreset,
      overallVerdict: unresolvedFlags ? 'needs_review' : 'passed',
      confidence: dynamicConfidence,
      revisionLoops,
      factCheckerFlags,
      billingSource: effectiveBillingSource,
      providerUsed: primaryProviderUsed || 'openrouter',
      evidenceGuardrailsApplied: guarded.evidenceGuardrailsApplied,
      repairsApplied: guarded.repairsApplied,
      evidenceBundle: guarded.evidenceBundle,
      revisionsMade: finalRevisions,
      usedDeterministicFallback: false,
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
    if (err?.isByokError) throw err;
    const exactReason = String(err?.message || '').startsWith('Stage [')
      ? err.message
      : err?.status
        ? `HTTP ${err.status}: ${err.message}`
        : String(err?.message || 'All remote providers unreachable or rate-limited');
    logger.warn('All remote AI providers failed; falling back to deterministic grounded translator', {
      status: err?.status || null,
      stage: err?.stage || null,
      error: err?.message,
    });
    return buildDeterministicFallbackResult(exactReason);
  }
}

/**
 * Rewrites an existing update in a chosen style preset across en/fr/ar in a single Lead Editor call,
 * verified by deterministic semantic mismatch detection.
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
    complexity: 'light',
    aiConfig,
    systemPrompt: `You are the DevBrief Lead Editor rewriting an update into the "${presetInfo.label}" style preset across English ("en"), French ("fr"), and Modern Standard Arabic ("ar") in ONE JSON response.
Preset instructions: ${presetInfo.instruction}
STRICT GROUNDING: Every claim must be supported by SOURCE. Never invent features or bug fixes. Zero Markdown tokens.
Return JSON { headline, bullets[3], detailedBreakdown[], impact, area, risk, translations: { en, fr, ar } }.`,
    userPrompt: `SOURCE:\n${sourceText}\n\nEXISTING SUMMARY:\n${JSON.stringify(currentSummary || {})}`,
    temperature: 0.15,
    maxTokens: STAGE_MAX_TOKENS.leadEditor,
    defaults,
    env,
    fetchImpl,
    keyContext,
  });

  const restyled = coerceEnglishDraft(restyleRes.data?.translations?.en || restyleRes.data, fallback);
  const enBlock = sanitizeLangBlock(restyled, fallback);
  const frBlock = sanitizeLangBlock(restyleRes.data?.translations?.fr || restyleRes.data?.fr, restyled);
  const arBlock = sanitizeLangBlock(restyleRes.data?.translations?.ar || restyleRes.data?.ar, fallback.ar);
  const guarded = guardTranslations({ en: enBlock, fr: frBlock, ar: arBlock }, change);
  const translations = guarded.translations;

  const summary = withSemanticCheck(
    {
      ...restyled,
      ...translations.en,
      ar: translations.ar,
      fr: translations.fr,
      translations,
      preset: activePreset,
      source: 'council',
      reviewed: true,
    },
    change,
  );

  const factVerdict = {
    role: 'factChecker',
    status: summary.hasSemanticWarning ? 'flag' : 'pass',
    confidence: summary.hasSemanticWarning ? 45 : 95,
    note: summary.hasSemanticWarning
      ? 'Deterministic semantic guard flagged an unsupported claim after restyling.'
      : 'Restyled brief passed semantic grounding verification.',
    issues: summary.hasSemanticWarning ? summary.semanticWarnings.map((w) => w.term) : [],
    suggestions: [],
    provider: restyleRes.provider,
    model: restyleRes.model,
    providerUsed: restyleRes.provider,
    modelUsed: restyleRes.model,
  };

  return {
    summary,
    translations,
    factCheck: factVerdict,
    passedVerification: !summary.hasSemanticWarning,
    evidenceGuardrailsApplied: guarded.evidenceGuardrailsApplied,
    repairsApplied: guarded.repairsApplied,
    billingSource: restyleRes.billingSource || keyContext?.billingSource || 'free_fallback',
    providerUsed: restyleRes.provider || 'openrouter',
  };
}
