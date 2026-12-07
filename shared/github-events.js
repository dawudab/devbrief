/**
 * Normalizes raw GitHub webhook payloads into DevBrief "changes" and feed update documents.
 * Pure module shared by the web app (Demo Mode) and Cloud Functions.
 */

export const SUPPORTED_EVENTS = ['push', 'pull_request', 'installation', 'installation_repositories', 'ping'];

const ZERO_SHA = /^0+$/;

/**
 * @returns {{ change: object|null, skipReason: string|null }}
 */
export function normalizeGithubEvent(event, payload) {
  if (event === 'push') return normalizePush(payload);
  if (event === 'pull_request') return normalizePullRequest(payload);
  return { change: null, skipReason: `Event "${event}" does not produce feed updates` };
}

function normalizePush(p) {
  if (!p?.ref?.startsWith('refs/heads/')) return skip('Tag or non-branch push');
  if (p.deleted) return skip('Branch deleted');
  const commits = (p.commits || []).filter((c) => c.distinct !== false);
  if (!commits.length) return skip('Push contained no new commits');
  const files = new Set();
  for (const c of commits) for (const f of [...(c.added || []), ...(c.removed || []), ...(c.modified || [])]) files.add(f);
  return {
    skipReason: null,
    change: {
      kind: 'push',
      repo: p.repository?.full_name,
      repoId: p.repository?.id,
      repoUrl: p.repository?.html_url,
      branch: p.ref.replace('refs/heads/', ''),
      defaultBranch: p.repository?.default_branch || 'main',
      before: ZERO_SHA.test(p.before || '') ? null : p.before,
      after: p.after,
      compareUrl: p.compare,
      forced: Boolean(p.forced),
      actor: actorOf(p),
      commits: commits.map((c) => ({
        sha: c.id,
        message: c.message,
        author: c.author?.username || c.author?.name || 'unknown',
        url: c.url,
        timestamp: c.timestamp,
      })),
      pr: null,
      stats: { additions: null, deletions: null, filesChanged: files.size, files: [...files].slice(0, 100) },
    },
  };
}

function normalizePullRequest(p) {
  const pr = p.pull_request;
  if (!pr) return skip('Missing pull_request');
  let kind = null;
  if (['opened', 'reopened', 'ready_for_review'].includes(p.action) && !pr.draft) kind = 'pull_request_opened';
  if (p.action === 'closed' && pr.merged) kind = 'pull_request_merged';
  if (!kind) return skip(`Pull request action "${p.action}" ignored`);
  return {
    skipReason: null,
    change: {
      kind,
      repo: p.repository?.full_name,
      repoId: p.repository?.id,
      repoUrl: p.repository?.html_url,
      branch: kind === 'pull_request_merged' ? pr.base?.ref : pr.head?.ref,
      defaultBranch: p.repository?.default_branch || 'main',
      before: pr.base?.sha,
      after: kind === 'pull_request_merged' ? pr.merge_commit_sha : pr.head?.sha,
      compareUrl: pr.html_url,
      actor: actorOf(p),
      commits: [
        {
          sha: kind === 'pull_request_merged' ? pr.merge_commit_sha : pr.head?.sha,
          message: pr.title,
          author: pr.user?.login || 'unknown',
          url: pr.html_url,
          timestamp: pr.merged_at || pr.updated_at || pr.created_at,
        },
      ],
      pr: {
        number: pr.number,
        title: pr.title,
        body: (pr.body || '').slice(0, 4000),
        url: pr.html_url,
        baseBranch: pr.base?.ref,
        headBranch: pr.head?.ref,
        commitsCount: pr.commits ?? null,
      },
      stats: {
        additions: pr.additions ?? null,
        deletions: pr.deletions ?? null,
        filesChanged: pr.changed_files ?? null,
        files: [],
      },
    },
  };
}

function actorOf(p) {
  return { login: p.sender?.login || 'unknown', avatarUrl: p.sender?.avatar_url || null };
}

function skip(reason) {
  return { change: null, skipReason: reason };
}

/** Extracts canonical event provenance from a normalized change. */
export function buildProvenance(change, { observedAt = null } = {}) {
  const isPr = Boolean(change?.pr || change?.kind === 'pull_request_opened' || change?.kind === 'pull_request_merged');
  const firstCommit = (change?.commits || [])[0] || null;
  const firstCommitTitle = firstCommit?.message ? String(firstCommit.message).split('\n')[0].trim() : null;
  return {
    sourceType: isPr ? 'pr' : 'push',
    sourceNumber: isPr ? (change?.pr?.number ?? null) : null,
    sourceTitle: isPr ? (change?.pr?.title || firstCommitTitle || 'Pull request') : (firstCommitTitle || 'Code push'),
    sourceUrl: isPr ? (change?.pr?.url || change?.compareUrl || null) : (change?.compareUrl || firstCommit?.url || null),
    observedAt: observedAt ?? Date.now(),
  };
}

/**
 * Shape stored at workspaces/{id}/updates/{updateId}. `createdAt` is set by the backend.
 * Every incoming GitHub event defaults to `publishStatus: 'draft'` until a developer reviews & publishes it.
 */
export function buildUpdateDoc(change, summary, { deliveryId = null, observedAt = null, publishStatus = 'draft' } = {}) {
  const { diffExcerpt: _omit, ...rest } = change;
  const provenance = buildProvenance(change, { observedAt });
  const hasSemanticWarning = Boolean(summary?.hasSemanticWarning);
  const semanticWarnings = Array.isArray(summary?.semanticWarnings) ? summary.semanticWarnings : [];
  const evidenceDomains = Array.isArray(summary?.evidenceDomains) ? summary.evidenceDomains : [];
  const isPublished = publishStatus === 'published';
  return {
    ...rest,
    ...provenance,
    summary,
    draftSummary: summary,
    publishedSummary: isPublished ? summary : null,
    publishStatus: isPublished ? 'published' : 'draft',
    publishedByUid: null,
    publishedByName: null,
    publishedAt: null,
    hasSemanticWarning,
    semanticWarnings,
    evidenceDomains,
    semanticVerifiedByUid: null,
    semanticVerifiedByName: null,
    semanticVerifiedAt: null,
    deliveryId,
    reactions: {},
    commentCount: 0,
  };
}
