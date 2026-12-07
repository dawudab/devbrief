import { runAdaptiveCouncil } from './ai/council.js';

/**
 * Compatibility wrapper around the unified DevBrief AI Council (`runAdaptiveCouncil`).
 * All incoming commits, manual regenerations, and previews route through the AI Council
 * (Role-Matched Free Fleet by default, or workspace/personal BYOK when configured).
 */
export async function translateChange(change, { apiKey = '', model = '', customAi = null, defaults = {}, keyContext = null } = {}) {
  const mergedDefaults = {
    ...(defaults || {}),
    ...(apiKey && apiKey !== 'disabled' ? { geminiApiKey: apiKey } : {}),
    ...(model ? { fastModel: model, strongModel: model } : {}),
  };
  const { summary, councilReview, translations } = await runAdaptiveCouncil(change, {
    aiConfig: customAi,
    defaults: mergedDefaults,
    keyContext,
  });
  return {
    ...summary,
    translations,
    councilReview,
  };
}
