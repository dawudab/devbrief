/**
 * Per-preset version cache on update docs (`presetVersions: { [presetId]: { summary, translations, generatedAt, source } }`).
 * Switching audience views reads this cache and spends 0 model calls; only an explicit regenerate (force) restyles.
 * Languages need no cache entry: every version already carries en/fr/ar.
 * Pure: no Firebase imports.
 */

export function activePresetOf(update) {
  return update?.preset || update?.councilReview?.preset || update?.draftSummary?.preset || update?.summary?.preset || null;
}

/** Snapshot of the update's current live draft (including manual edits) under its active preset. */
export function snapshotActivePreset(update, now = Date.now()) {
  const preset = activePresetOf(update);
  const summary = update?.draftSummary || update?.summary || null;
  if (!preset || !summary || !update?.translations) return null;
  return { preset, entry: { summary, translations: update.translations, generatedAt: now, source: 'snapshot' } };
}

/** Cached entry for `preset`, or null when a model call is required. */
export function cachedPresetVersion(update, preset) {
  const entry = update?.presetVersions?.[preset];
  return entry?.summary && entry?.translations ? entry : null;
}

/**
 * Builds the Firestore patch for switching to a cached preset. Before swapping, the current draft is written back
 * under its own preset so manual edits are never lost when switching away and back.
 */
export function buildCachedPresetSwitchPatch(update, preset, now = Date.now()) {
  const entry = cachedPresetVersion(update, preset);
  if (!entry) return null;
  const snap = snapshotActivePreset(update, now);
  const presetVersions = { ...(update?.presetVersions || {}) };
  if (snap && snap.preset !== preset) presetVersions[snap.preset] = snap.entry;
  const summary = { ...entry.summary, preset };
  const hasSemanticWarning = Boolean(summary.hasSemanticWarning);
  return {
    summary,
    draftSummary: summary,
    translations: entry.translations,
    preset,
    presetVersions,
    hasSemanticWarning,
    semanticWarnings: summary.semanticWarnings || [],
    evidenceDomains: summary.evidenceDomains || [],
    semanticVerifiedByUid: null,
    semanticVerifiedByName: null,
    semanticVerifiedAt: null,
    ...(update?.publishStatus === 'published' && !hasSemanticWarning ? { publishedSummary: summary } : {}),
  };
}
