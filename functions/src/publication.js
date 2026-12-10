/**
 * Publication-safety invariants (DGI-2026-001). Pure: no Firebase imports, so tests can load it directly.
 *
 *   1. Deterministic fallback (providers rate-limited / timed out / unconfigured) is never auto-published and always
 *      carries overallVerdict 'needs_review', even when the workspace enabled Auto-Publish.
 *   2. "Review did not finish" never means "feed was unpublished": regenerating an already-published update must
 *      not reset its publication fields.
 */

/** True when the council result came from the offline deterministic fallback rather than a model run. */
export function isDeterministicFallbackReview(councilReview) {
  if (!councilReview || typeof councilReview !== 'object') return false;
  return (
    councilReview.usedDeterministicFallback === true ||
    councilReview.providerUsed === 'deterministic_fallback' ||
    councilReview.billingSource === 'deterministic_fallback'
  );
}

/** Forces draft + needs_review on fallback results. Returns new objects; never mutates. */
export function enforceFallbackPublicationInvariant({ councilReview, autoPublish }) {
  if (!isDeterministicFallbackReview(councilReview)) return { councilReview, autoPublish: Boolean(autoPublish) };
  return {
    councilReview: {
      ...councilReview,
      overallVerdict: 'needs_review',
      publicationHold: 'deterministic_fallback',
    },
    autoPublish: false,
  };
}

const PUBLICATION_FIELDS = ['publishStatus', 'publishedSummary', 'publishedByUid', 'publishedByName', 'publishedAt'];

/**
 * If the stored update is already published, drop the publication fields from a regenerated payload so a later
 * draft/fallback run cannot silently unpublish it.
 */
export function preservePublishedState(payload, existing) {
  if (existing?.publishStatus !== 'published') return payload;
  const next = { ...payload };
  for (const key of PUBLICATION_FIELDS) delete next[key];
  return next;
}
