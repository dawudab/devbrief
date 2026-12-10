/**
 * Evidence envelope for DevBrief explanations.
 * Pure module shared by the web app (Demo Mode) and Cloud Functions (synced via `npm --prefix functions run sync-shared`).
 *
 * Ported from xinblack/devsync-registry-public (examples/pr-explanation-evidence.mjs, DGI-2026-001):
 *   - Commit/PR prose is a retrieval hint, never a receipt. Release gates (merge, deployment, migration) are only
 *     "verified" by a matching receipt for the exact revision being explained.
 *   - Feed publication, Council review and deployment are three independent facts; none implies another.
 *
 * Must not import translator-core.js (translator-core imports this module).
 */

const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const SCOPES = new Set(['pull-request', 'child-commit']);

// ---- Receipt-ladder projector (port of projectPrEvidence) ---------------------------------------------------------

/**
 * Projects authenticated evidence receipts into independent release-gate states.
 * Only receipts for the requested PR and exact release revision count; child-commit diffs count only when listed in
 * `includedRevisions`. Returns null when the input cannot be scoped safely.
 */
export function projectPrEvidence(input) {
  if (
    !SCOPES.has(input?.scope) ||
    !nonempty(input.prId) ||
    !nonempty(input.revision) ||
    !nonempty(input.releaseRevision) ||
    !Array.isArray(input.evidence)
  ) {
    return null;
  }
  if (input.scope === 'pull-request' && input.revision !== input.releaseRevision) return null;
  const evidence = input.evidence.filter((entry) => entry?.prId === input.prId && nonempty(entry.revision));
  const children = new Set(Array.isArray(input.includedRevisions) ? input.includedRevisions.filter(nonempty) : []);
  const matchesDiff = (item) => {
    if (item.kind !== 'diff' || !nonempty(item.locator) || !nonempty(item.effect)) return false;
    if (input.scope === 'child-commit') return item.scope === 'child-commit' && item.revision === input.revision;
    return (
      (item.scope === 'pull-request' && item.revision === input.revision) ||
      (item.scope === 'child-commit' && children.has(item.revision))
    );
  };
  const effects = [...new Set(evidence.filter(matchesDiff).map(({ effect }) => effect))];
  const receipts = evidence.filter(({ revision }) => revision === input.releaseRevision);
  const merged = receipts.some(({ kind, state }) => kind === 'merge' && state === 'merged');
  const deploys = receipts.filter(({ kind, state }) => kind === 'deployment' && state === 'succeeded');
  const deployment = deploys.some(({ environment }) => environment === 'production')
    ? 'production-verified'
    : deploys.some(({ environment }) => environment === 'preview')
      ? 'preview-verified'
      : 'unverified';
  const targets = [
    ...new Set(Array.isArray(input.expectedMigrationIds) ? input.expectedMigrationIds.filter(nonempty) : []),
  ];
  const migrationRuns = receipts.filter(
    ({ kind, state, environment }) =>
      kind === 'migration-execution' && state === 'succeeded' && environment === 'production',
  );
  const stagingGuard = receipts.some(({ kind, locator }) => kind === 'staging-guard' && nonempty(locator));
  const migration =
    targets.length && targets.every((id) => migrationRuns.some(({ migrationId }) => migrationId === id))
      ? 'production-verified'
      : stagingGuard
        ? 'staging-guard-only'
        : 'not-indicated';
  return {
    effects,
    pr: merged ? 'merged' : 'unverified',
    deployment,
    migration,
    feed: input.feed === 'draft' ? 'draft' : 'unverified',
    review: input.review === 'held-as-draft' ? 'held-as-draft' : 'unverified',
    generation: input.generation === 'offline-fallback' ? 'offline-fallback' : 'unverified',
    authority: 'preview-only',
  };
}

// ---- DevBrief change -> receipts ----------------------------------------------------------------------------------

const MIGRATION_FILE_RE = /(^|\/)(migrations?\/|firestore\.rules$|firestore\.indexes\.json$|schema\.[^/]+$)|\.sql$/i;
const STAGING_PATH_RE = /(^|\/)(staging|docs?)\//i;
const TEST_ONLY_FILE_RE =
  /(^|\/)(__tests__|__mocks__|tests?|specs?|e2e|cypress|playwright|fixtures|testdata)(\/|$)|\.(test|spec|e2e)\.[cm]?[jt]sx?$|_test\.(go|py|rb|exs?)$|(^|\/)test_[^/]+\.py$|\.snap$|(^|\/)\.github\/workflows\//i;
const PROD_ENVS = new Set(['production', 'prod', 'live']);
const PREVIEW_ENVS = new Set(['preview', 'staging', 'stage', 'qa', 'development', 'dev']);
const SUCCESS_STATES = new Set(['success', 'succeeded', 'successful']);

function filesOf(change) {
  return Array.isArray(change?.stats?.files) ? change.stats.files.filter(nonempty) : [];
}

function deploymentRecordOf(change) {
  const ds = change?.deployment_status || change?.deploymentStatus || change?.deployment || null;
  return ds && typeof ds === 'object' ? ds : null;
}

/**
 * Deployment state for the change's own revision. A receipt that names a different revision never verifies this one
 * (DGI-2026-001 "deployment-evidence-for-another-revision").
 */
export function deploymentStateOf(change = {}) {
  if (!change || typeof change !== 'object') return 'unverified';
  if (change.deploymentVerified === true) return 'production-verified';
  const ds = deploymentRecordOf(change);
  if (!ds) return 'unverified';
  const state = String(ds.state || ds.status || '').toLowerCase();
  if (!SUCCESS_STATES.has(state)) return 'unverified';
  const receiptRev = ds.sha || ds.revision || ds.commitSha || null;
  if (nonempty(receiptRev) && nonempty(change.after) && receiptRev !== change.after) return 'unverified';
  const env = String(ds.environment || ds.environment_name || '').toLowerCase();
  if (!env || PROD_ENVS.has(env)) return 'production-verified';
  if (PREVIEW_ENVS.has(env)) return 'preview-verified';
  return 'unverified';
}

export function hasVerifiedProductionDeploy(change = {}) {
  return deploymentStateOf(change) === 'production-verified';
}

export function migrationFilesOf(change = {}) {
  return filesOf(change).filter((f) => MIGRATION_FILE_RE.test(f));
}

/** True only for an explicit production execution receipt (never inferred from a migration file or staging run). */
export function hasMigrationExecutionReceipt(change = {}) {
  if (change?.migrationExecuted === true) return true;
  const run = change?.migrationExecution;
  if (!run || typeof run !== 'object') return false;
  const state = String(run.state || run.status || '').toLowerCase();
  const env = String(run.environment || '').toLowerCase();
  const rev = run.sha || run.revision || null;
  if (nonempty(rev) && nonempty(change.after) && rev !== change.after) return false;
  return SUCCESS_STATES.has(state) && PROD_ENVS.has(env);
}

function codeStateOf(change = {}) {
  if (change.kind === 'pull_request_merged') return 'merged';
  if (change.kind === 'pull_request_opened') return 'open-pr';
  const branch = change.branch || null;
  const def = change.defaultBranch || 'main';
  if (change.kind === 'push' && branch && branch !== def) return 'branch-push';
  return 'default-branch-push';
}

function firstLine(text = '') {
  return String(text || '').split('\n')[0].trim();
}

// ---- Canonical evidence bundle ------------------------------------------------------------------------------------

export const EVIDENCE_BUNDLE_SCHEMA = 'devbrief.evidence/1';

/**
 * Builds the canonical, bounded evidence bundle for a normalized GitHub change.
 * Everything here comes from structured webhook/GitHub API fields; commit and PR prose is only quoted as a hint.
 *
 * @param {object} change normalized change (see github-events.js)
 * @param {{ generation?: 'offline-fallback'|'council'|'deterministic' }} [opts]
 */
export function buildEvidenceBundle(change = {}, { generation = null } = {}) {
  const c = change && typeof change === 'object' ? change : {};
  const files = filesOf(c);
  const commitsRaw = Array.isArray(c.commits) ? c.commits : [];
  const eventType = c.kind || 'push';
  const codeState = codeStateOf(c);
  const revision = nonempty(c.after) ? c.after : null;
  const deployment = deploymentStateOf(c);
  const hasProductionDeployEvidence = deployment === 'production-verified';
  const migrationFiles = files.filter((f) => MIGRATION_FILE_RE.test(f));
  const hasMigrationFiles = migrationFiles.length > 0;
  const hasMigrationExecutionEvidence = hasMigrationExecutionReceipt(c);
  const stagingGuardOnly = hasMigrationFiles && migrationFiles.every((f) => STAGING_PATH_RE.test(f));
  const migration = hasMigrationExecutionEvidence
    ? 'production-verified'
    : stagingGuardOnly
      ? 'staging-guard-only'
      : hasMigrationFiles
        ? 'files-only'
        : 'not-indicated';
  const testOnlyChange = files.length > 0 && files.every((f) => TEST_ONLY_FILE_RE.test(f));
  const filesChangedCount = Number.isFinite(c.stats?.filesChanged) ? c.stats.filesChanged : files.length;
  const prNumber = c.pr?.number ?? null;

  const missingEvidenceMarkers = [];
  if (!hasProductionDeployEvidence) missingEvidenceMarkers.push('deployment_receipt');
  if (hasMigrationFiles && !hasMigrationExecutionEvidence) missingEvidenceMarkers.push('migration_execution_receipt');
  if (codeState === 'open-pr' || codeState === 'branch-push') missingEvidenceMarkers.push('merge_receipt');
  if (!files.length) missingEvidenceMarkers.push('file_list');
  if (!nonempty(c.diffExcerpt)) missingEvidenceMarkers.push('diff_excerpt');
  if (!revision) missingEvidenceMarkers.push('revision');

  const verifiedFacts = [];
  const shortRev = revision ? revision.slice(0, 7) : null;
  if (codeState === 'merged') {
    verifiedFacts.push(`Pull request #${prNumber ?? '?'} was merged into ${c.branch || c.defaultBranch || 'the default branch'}.`);
  } else if (codeState === 'open-pr') {
    verifiedFacts.push(`Pull request #${prNumber ?? '?'} is open for review (not merged).`);
  } else if (codeState === 'branch-push') {
    verifiedFacts.push(`${commitsRaw.length || 1} commit(s) pushed to working branch "${c.branch}" (not the default branch).`);
  } else {
    verifiedFacts.push(`${commitsRaw.length || 1} commit(s) pushed to the default branch${c.branch ? ` "${c.branch}"` : ''}.`);
  }
  if (filesChangedCount) verifiedFacts.push(`${filesChangedCount} file(s) changed${shortRev ? ` at revision ${shortRev}` : ''}.`);
  if (hasMigrationFiles) verifiedFacts.push(`Migration/schema files changed: ${migrationFiles.slice(0, 5).join(', ')}.`);
  if (testOnlyChange) verifiedFacts.push('Only automated test / CI files changed.');
  if (deployment === 'production-verified') verifiedFacts.push(`Production deployment succeeded for this exact revision.`);
  if (deployment === 'preview-verified') verifiedFacts.push('Preview deployment succeeded for this revision (production not verified).');
  if (hasMigrationExecutionEvidence) verifiedFacts.push('Production migration execution receipt present.');

  const unverifiedClaimsToAvoid = [];
  if (!hasProductionDeployEvidence) {
    unverifiedClaimsToAvoid.push(
      'Do not say the change is live, shipped, released, rolled out, or deployed to production/customers: no production deployment receipt exists for this revision.',
    );
  }
  if (!hasMigrationExecutionEvidence) {
    unverifiedClaimsToAvoid.push(
      hasMigrationFiles
        ? 'Do not say a database migration was run/applied or the production schema changed: only migration files changed.'
        : 'Do not claim any database migration or schema change.',
    );
  }
  if (codeState === 'open-pr') unverifiedClaimsToAvoid.push('Do not say the change was merged: the pull request is still open.');
  if (codeState === 'branch-push') {
    unverifiedClaimsToAvoid.push('Do not say the change reached the main codebase: it was pushed to a working branch.');
  }
  if (testOnlyChange) {
    unverifiedClaimsToAvoid.push(
      'Do not claim customer-facing, performance, revenue, or conversion impact: only tests/CI changed.',
    );
  }
  if (generation === 'offline-fallback') {
    unverifiedClaimsToAvoid.push('Do not say the Council reviewed or verified this update: AI review did not run.');
  }

  return {
    schema: EVIDENCE_BUNDLE_SCHEMA,
    eventType,
    codeState,
    prState: codeState === 'merged' ? 'merged' : codeState === 'open-pr' ? 'open' : 'none',
    prNumber,
    revision,
    commits: commitsRaw.slice(0, 10).map((cm) => ({
      sha: nonempty(cm?.sha) ? cm.sha.slice(0, 7) : null,
      subject: firstLine(cm?.message).slice(0, 120),
    })),
    commitCount: commitsRaw.length,
    changedFiles: files.slice(0, 20),
    filesChangedCount,
    deployment,
    hasProductionDeployEvidence,
    hasMigrationFiles,
    hasMigrationExecutionEvidence,
    migration,
    testOnlyChange,
    generation: generation || null,
    missingEvidenceMarkers,
    verifiedFacts,
    unverifiedClaimsToAvoid,
  };
}

/** Compact prompt block. Appended to SOURCE so LLM stages see explicit facts instead of guessing from prose. */
export function formatEvidenceForPrompt(bundle) {
  if (!bundle) return '';
  const facts = (bundle.verifiedFacts || []).map((f) => `- ${f}`).join('\n') || '- (none)';
  const avoid = (bundle.unverifiedClaimsToAvoid || []).map((f) => `- ${f}`).join('\n') || '- (none)';
  const missing = (bundle.missingEvidenceMarkers || []).join(', ') || 'none';
  return `EVIDENCE BUNDLE (authoritative; overrides commit/PR wording):
Verified facts:
${facts}
Unverified claims to avoid:
${avoid}
Missing evidence: ${missing}`;
}

// ---- Independent status projection (DGI-2026-001) -----------------------------------------------------------------

/**
 * Feed publication, Council review and deployment are independent. Formatting a status never publishes
 * (`publishAction` is always false) and a paused review never unpublishes a feed update.
 */
export function projectPublicationStatus({ feedState, reviewState, revision = null, deploymentEvidence = null } = {}) {
  const d = deploymentEvidence;
  const deployVerified =
    d?.state === 'succeeded' && d.environment === 'production' && nonempty(revision) && d.revision === revision;
  const feedKey = feedState === 'published' ? 'published' : 'draft';
  const reviewKey = reviewState === 'completed' ? 'completed' : 'fallback-held';
  return {
    feedKey,
    reviewKey,
    deploymentKey: deployVerified ? 'production-verified' : 'unverified',
    feedLabel: feedKey === 'published' ? 'Published' : 'Draft',
    reviewLabel: reviewKey === 'completed' ? 'Council review completed' : 'Draft saved · AI review paused',
    deploymentLabel: deployVerified ? 'Production deployment verified' : 'Deployment unverified',
    publishAction: false,
  };
}

/**
 * Adapter: receipt-ladder projection (projectPrEvidence) -> the bundle fields repairRules.js reads.
 * Lets registry fixtures and any future receipt-based intake drive the same deterministic repairs.
 */
export function evidenceBundleFromProjection(state, { codeState = null } = {}) {
  if (!state) return null;
  return {
    schema: EVIDENCE_BUNDLE_SCHEMA,
    codeState: codeState || (state.pr === 'merged' ? 'merged' : 'open-pr'),
    deployment: state.deployment,
    hasProductionDeployEvidence: state.deployment === 'production-verified',
    hasMigrationExecutionEvidence: state.migration === 'production-verified',
    migration: state.migration,
    generation: state.generation === 'offline-fallback' ? 'offline-fallback' : null,
    missingEvidenceMarkers: [],
    verifiedFacts: [],
    unverifiedClaimsToAvoid: [],
  };
}
