/**
 * Strict single-repository ("master repo") lock helpers.
 * Pure module shared by the web app and Cloud Functions. Every workspace follows exactly one
 * repository (`masterRepoId` + `masterRepoFullName`); anything else is dropped.
 */

/** Returns `{ id, fullName }` of the workspace's master repo, or null when none is connected. */
export function getMasterRepo(ws) {
  if (!ws) return null;
  if (ws.masterRepoId != null && ws.masterRepoFullName) {
    return { id: String(ws.masterRepoId), fullName: String(ws.masterRepoFullName) };
  }
  // Legacy workspaces (before masterRepo* fields existed) fall back to the selected repo.
  const selected = ws.github?.selectedRepo;
  if (selected?.id != null && selected.fullName) return { id: String(selected.id), fullName: String(selected.fullName) };
  return null;
}

const sameName = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

/**
 * True only when BOTH the repository id and full name strictly match the master repo.
 * GitHub owner/repo names are case-insensitive, so the name comparison is too.
 */
export function matchesMasterRepo(ws, repoId, fullName) {
  const master = getMasterRepo(ws);
  if (!master || repoId == null || !fullName) return false;
  return String(repoId) === master.id && sameName(fullName, master.fullName);
}

/**
 * Feed-side check for an update/change document. Documents written before `repoId` was stored
 * on every update are matched by full name only.
 */
export function isFromMasterRepo(ws, doc) {
  const master = getMasterRepo(ws);
  if (!master || !doc) return false;
  if (doc.repoId != null) return matchesMasterRepo(ws, doc.repoId, doc.repo);
  return sameName(doc.repo, master.fullName);
}

/** Workspace fields that record the master repo lock (written server-side only). */
export function masterRepoFields(repo, installationId = undefined) {
  const fields = {
    masterRepoId: repo?.id != null ? String(repo.id) : null,
    masterRepoFullName: repo?.fullName || null,
    masterRepoPrivate: repo ? Boolean(repo.private) : null,
  };
  if (installationId !== undefined) {
    fields.githubInstallationId = installationId != null ? Number(installationId) || installationId : null;
  }
  return fields;
}
