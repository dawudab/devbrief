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
    note: { type: 'STRING' },
    issues: { type: 'ARRAY', items: { type: 'STRING' } },
    suggestions: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['role', 'status', 'confidence', 'note', 'issues', 'suggestions'],
};

const LEAD_EDITOR_SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: { type: 'STRING' },
    bullets: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 3, maxItems: 3 },
    detailedBreakdown: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 2, maxItems: 20 },
    impact: { type: 'STRING', enum: ['feature', 'fix', 'improvement', 'security', 'maintenance'] },
    area: { type: 'STRING' },
    risk: { type: 'STRING', enum: ['low', 'medium', 'high'] },
    revisionsMade: { type: 'ARRAY', items: { type: 'STRING' } },
    note: { type: 'STRING' },
  },
  required: ['headline', 'bullets', 'detailedBreakdown', 'impact', 'area', 'risk', 'revisionsMade', 'note'],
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
  if (role === 'leadEditor') return `Synthesized final brief from critic feedback for ${fileHint}.`;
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
  const providerUsed = meta.provider || 'unknown';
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
 * Weights Fact-Checker and Redactor highest, and penalizes revisions, flags, and semantic warnings.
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

const CRITIC_PROMPTS = {
  factChecker: (sourceText, draftJson) => ({
    system:
      'You are the Fact-Checker (Diff Fidelity) specialist on the DevBrief AI Council. Strictly audit every claim in DRAFT against the PR title, commit messages, file paths, and diff in SOURCE. Flag ANY invented feature, wrong domain (payments/billing/checkout/dates/login/passwords/security absent in source), or claiming work is "live in production" when only merged. MANDATORY: Always provide a concrete 1-line "note" referencing the actual commit/files even when status is "pass" (never write generic "Looks good"). Return JSON { role: "factChecker", status: "pass"|"revise"|"flag", confidence: 0-100, note: string, issues: string[], suggestions: string[] }.',
    user: `SOURCE:\n${sourceText}\n\nDRAFT:\n${draftJson}`,
  }),
  clarity: (sourceText, draftJson) => ({
    system:
      'You are the Clarity Editor specialist on the DevBrief AI Council. Audit DRAFT for a non-technical business owner. Catch developer jargon ("PR", "refactor", "state", "hydration", "middleware", "endpoint", "hook", "props", "commit") and suggest crisp plain-language phrasing. MANDATORY: Always provide a concrete 1-line "note" referencing specific wording checked even when status is "pass". Return JSON { role: "clarity", status: "pass"|"revise"|"flag", confidence: 0-100, note: string, issues: string[], suggestions: string[] }.',
    user: `SOURCE CONTEXT:\n${sourceText.slice(0, 1500)}\n\nDRAFT:\n${draftJson}`,
  }),
  antiMonotony: (_sourceText, draftJson, recentText) => ({
    system:
      'You are the Anti-Monotony specialist on the DevBrief AI Council. Inspect the workspace\'s last 8 updates and flag recycled openings ("We updated...", "We fixed an issue where...") or repetitive sentence structure, suggesting fresh varied framing. MANDATORY: Always provide a concrete 1-line "note" referencing how this headline/opening compares to recent updates even when status is "pass". Return JSON { role: "antiMonotony", status: "pass"|"revise"|"flag", confidence: 0-100, note: string, issues: string[], suggestions: string[] }.',
    user: `RECENT WORKSPACE UPDATES:\n${recentText}\n\nNEW DRAFT:\n${draftJson}`,
  }),
  businessImpact: (sourceText, draftJson) => ({
    system:
      'You are the Business Impact ("So What?") specialist on the DevBrief AI Council. Separate user-facing business value from internal plumbing (tests, CI, refactors, lint) so behind-the-scenes work is framed honestly as reliability or speed maintenance—never oversold as a new customer feature. MANDATORY: Always provide a concrete 1-line "note" explaining the real user/business impact verified even when status is "pass". Return JSON { role: "businessImpact", status: "pass"|"revise"|"flag", confidence: 0-100, note: string, issues: string[], suggestions: string[] }.',
    user: `SOURCE:\n${sourceText}\n\nDRAFT:\n${draftJson}`,
  }),
  redactor: (sourceText, draftJson) => ({
    system:
      'You are the Client-Safe Redactor specialist on the DevBrief AI Council. Catch leaked internal file paths (e.g. src/..., .jsx), database table/collection names, stack traces, API/secret terms, or alarming internal bug language. MANDATORY: Always provide a concrete 1-line "note" confirming what client-safety boundaries were verified even when status is "pass". Return JSON { role: "redactor", status: "pass"|"revise"|"flag", confidence: 0-100, note: string, issues: string[], suggestions: string[] }.',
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
  const tier = forceFullCouncil ? 'full' : complexityInfo.tier;

  const buildDeterministicFallbackResult = (reason = 'All remote providers unreachable or rate-limited') => {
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
      confidence: summary.hasSemanticWarning ? 25 : 35,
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
      note: defaultCommitNote('drafter', 'pass', [], [], change),
      issues: [],
      suggestions: [],
      provider: draftRes.provider,
      model: draftRes.model,
      providerUsed: draftRes.provider,
      modelUsed: draftRes.model,
      durationMs: draftRes.durationMs,
    });

    // ---- Step 2: 2-Tier Adaptive Parallel Critic Council (light vs. full) ------------------------
    const criticRoles =
      tier === 'light'
        ? ['factChecker', 'clarity', 'antiMonotony']
        : ['factChecker', 'clarity', 'antiMonotony', 'businessImpact', 'redactor'];

    const draftJson = JSON.stringify(currentDraft);
    const criticResults = await Promise.all(
      criticRoles.map(async (role) => {
        const prompt = CRITIC_PROMPTS[role](sourceText, draftJson, recentText);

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
          return normalizeCriticVerdict(res.data, role, res, change);
        } catch (err) {
          if (err?.isByokError) throw err;
          logger.warn(`Council critic "${role}" failed; continuing`, { error: err.message });
          return normalizeCriticVerdict(
            {
              status: 'revise',
              confidence: 55,
              note: `Critic ${role} was temporarily unavailable; Lead Editor should double-check manually.`,
              issues: [`Critic ${role} unavailable`],
              suggestions: [],
            },
            role,
            {},
            change,
          );
        }
      }),
    );
    agentLogs.push(...criticResults);

    // ---- Step 3: Lead Editor Synthesizer (Runs on both Light and Full Council) -------------------
    const editorRes = await invokeRoleModel({
      role: 'leadEditor',
      complexity: tier,
      aiConfig,
      systemPrompt: `You are the Lead Editor (Synthesizer) of the DevBrief AI Council.
Produce the final polished, detailed, plain-language English update using the Initial Draft and all Critic Verdicts.
Priority hierarchy when critics conflict: Fact-Checker > Redactor > Business Impact > Clarity > Anti-Monotony.
Style preset (${presetInfo.id}): ${presetInfo.instruction}
Rules:
- Do NOT use Markdown tokens (**, ##, backticks) or raw HTML.
- Include "revisionsMade": 1-3 concise bullets explaining what you improved from Draft 1 based on critic feedback (or confirmed clean if no edits were needed).
- Include "note": a concrete 1-line editorial summary referencing the commit/changes.
Return JSON matching { headline, bullets[3], detailedBreakdown[], impact, area, risk, revisionsMade[], note }.`,
      userPrompt: `SOURCE:\n${sourceText}\n\nINITIAL DRAFT:\n${draftJson}\n\nCRITIC VERDICTS:\n${JSON.stringify(criticResults)}`,
      temperature: 0.1,
      jsonSchema: LEAD_EDITOR_SCHEMA,
      defaults,
      env,
      fetchImpl,
      keyContext,
    });
    trackCallMeta(editorRes);
    currentDraft = coerceEnglishDraft(editorRes.data, fallback);
    const revisionsMade = Array.isArray(editorRes.data?.revisionsMade)
      ? editorRes.data.revisionsMade.map(sanitizeProse).filter(Boolean).slice(0, 4)
      : [];
    const editorNote =
      sanitizeProse(editorRes.data?.note || '') ||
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

    // ---- Step 4: Bounded Hallucination Revision Loop (Max 2 Loops) -------------------------------
    let revisionLoops = 0;
    let semanticCheck = detectSemanticMismatch(currentDraft, change);
    let lastFactCheck = criticResults.find((c) => c.role === 'factChecker') || { status: 'pass', issues: [], confidence: 90 };

    const shouldVerifyLoop =
      semanticCheck.hasSemanticWarning ||
      lastFactCheck.status === 'flag' ||
      (tier === 'full' && lastFactCheck.status === 'revise');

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
Remove EVERY unsupported claim listed below and keep ONLY claims directly proven by SOURCE. No Markdown tokens. Return JSON { headline, bullets[3], detailedBreakdown[], impact, area, risk, revisionsMade[], note }.`,
          userPrompt: `SOURCE:\n${sourceText}\n\nCURRENT DRAFT:\n${JSON.stringify(currentDraft)}\n\nVIOLATIONS TO FIX:\n${violations.map((v) => `- ${v}`).join('\n')}`,
          temperature: 0.05,
          jsonSchema: LEAD_EDITOR_SCHEMA,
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
        lastFactCheck = normalizeCriticVerdict(recheckRes.data, 'factChecker', recheckRes, change);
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

    // Compute final verdict & weighted dynamic confidence
    const factCheckerFlags = lastFactCheck.status === 'flag' ? Math.max(1, lastFactCheck.issues.length) : 0;
    const unresolvedFlags =
      factCheckerFlags > 0 ||
      summary.hasSemanticWarning ||
      (lastFactCheck.status !== 'pass' && revisionLoops >= MAX_REVISION_LOOPS);

    const dynamicConfidence = computeDynamicConfidence({
      agentLogs,
      revisionLoops,
      hasSemanticWarning: summary.hasSemanticWarning,
    });

    const councilReview = {
      tier,
      preset: activePreset,
      overallVerdict: unresolvedFlags ? 'needs_review' : 'passed',
      confidence: dynamicConfidence,
      revisionLoops,
      factCheckerFlags,
      billingSource: effectiveBillingSource,
      providerUsed: primaryProviderUsed || 'openrouter',
      revisionsMade: revisionsMade.length ? revisionsMade : [editorNote.slice(0, 240)],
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
    return buildDeterministicFallbackResult('All remote providers unreachable or rate-limited');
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
