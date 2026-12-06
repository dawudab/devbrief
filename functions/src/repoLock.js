import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { getMasterRepo } from './shared/master-repo.js';

export const REPO_LOCK_CONFLICT_MSG =
  'This repository is already connected to another workspace. Each repository can only be linked to one workspace at a time.';

/**
 * Resolves the active owner workspaceId of a `repoLocks/{repoId}` doc.
 * Automatically cleans up stale locks if the owning workspace was deleted or no longer holds this repo.
 */
async function resolveActiveLockOwner(snap) {
  if (!snap?.exists) return null;
  const ownerWsId = snap.data()?.workspaceId;
  if (!ownerWsId) {
    await snap.ref.delete().catch(() => {});
    return null;
  }
  const wsSnap = await db.doc(`workspaces/${ownerWsId}`).get();
  if (!wsSnap.exists || getMasterRepo(wsSnap.data())?.id !== snap.id) {
    await snap.ref.delete().catch(() => {});
    return null;
  }
  return ownerWsId;
}

/**
 * Annotates a list of GitHub repositories with their global lock state from `repoLocks/{repoId}`.
 * Returns `{ ...repo, lockedByWorkspaceId, inUseByOtherWorkspace }` for each repo so the UI
 * can render a complete dropdown while disabling repos already claimed by another workspace.
 */
export async function annotateReposWithLocks(repos, workspaceId) {
  if (!Array.isArray(repos) || repos.length === 0) return [];
  const refs = repos.map((r) => db.doc(`repoLocks/${r.id}`));
  const snaps = await db.getAll(...refs);
  const owners = await Promise.all(snaps.map((snap) => resolveActiveLockOwner(snap)));
  return repos.map((repo, idx) => {
    const lockedByWorkspaceId = owners[idx];
    const inUseByOtherWorkspace = Boolean(lockedByWorkspaceId && lockedByWorkspaceId !== workspaceId);
    return {
      ...repo,
      lockedByWorkspaceId,
      inUseByOtherWorkspace,
    };
  });
}

/**
 * Filters a list of GitHub repositories to exclude any repo actively locked to another workspace.
 */
export async function filterAvailableRepos(repos, workspaceId) {
  const annotated = await annotateReposWithLocks(repos, workspaceId);
  return annotated.filter((r) => !r.inUseByOtherWorkspace);
}

/**
 * Atomically locks `repo.id` to `workspaceId` in `repoLocks/{repoId}` inside a Firestore transaction,
 * releasing `previousRepoId` if the workspace is switching repositories.
 */
export async function lockRepoInTx(tx, { workspaceId, repo, previousRepoId, installationId, uid }) {
  const repoIdStr = String(repo.id);
  const newRef = db.doc(`repoLocks/${repoIdStr}`);
  const newSnap = await tx.get(newRef);
  if (newSnap.exists && newSnap.data()?.workspaceId !== workspaceId) {
    const otherWsId = newSnap.data()?.workspaceId;
    const otherWsSnap = otherWsId ? await tx.get(db.doc(`workspaces/${otherWsId}`)) : null;
    if (otherWsSnap?.exists && getMasterRepo(otherWsSnap.data())?.id === repoIdStr) {
      throw new HttpsError('already-exists', REPO_LOCK_CONFLICT_MSG);
    }
  }
  if (previousRepoId && String(previousRepoId) !== repoIdStr) {
    const prevIdStr = String(previousRepoId);
    const oldRef = db.doc(`repoLocks/${prevIdStr}`);
    const oldSnap = await tx.get(oldRef);
    if (oldSnap.exists && oldSnap.data()?.workspaceId === workspaceId) {
      tx.delete(oldRef);
    }
    // Clean up any legacy repoLinks doc if present
    tx.delete(db.doc(`repoLinks/${prevIdStr}`));
  }
  tx.set(newRef, {
    workspaceId,
    repoFullName: repo.fullName,
    lockedByUid: uid,
    lockedAt: FieldValue.serverTimestamp(),
    installationId: installationId || null,
  });
}

/**
 * Releases `repoLocks/{repoId}` (and any legacy `repoLinks/{repoId}`) when a workspace
 * disconnects its master repository or is deleted.
 */
export async function releaseRepoLock(repoId, workspaceId = null) {
  if (repoId == null) return;
  const repoIdStr = String(repoId);
  const lockRef = db.doc(`repoLocks/${repoIdStr}`);
  const legacyRef = db.doc(`repoLinks/${repoIdStr}`);
  const snap = await lockRef.get();
  const batch = db.batch();
  if (snap.exists && (!workspaceId || snap.data()?.workspaceId === workspaceId)) {
    batch.delete(lockRef);
  }
  batch.delete(legacyRef);
  await batch.commit();
}

/**
 * Deletes every existing feed post (plus its comments) and webhook log in `workspaceId`.
 * Called whenever a Lead Dev disconnects or switches the workspace's master repository so
 * commits from the previous repository never pollute the new repository's feed.
 */
export async function wipeWorkspaceFeed(workspaceId) {
  const wsRef = db.doc(`workspaces/${workspaceId}`);
  const [updatesSnap, logsSnap] = await Promise.all([
    wsRef.collection('updates').get(),
    wsRef.collection('webhookLogs').get(),
  ]);
  const refs = [];
  for (const u of updatesSnap.docs) {
    const commentsSnap = await u.ref.collection('comments').get();
    for (const c of commentsSnap.docs) refs.push(c.ref);
    refs.push(u.ref);
  }
  for (const l of logsSnap.docs) refs.push(l.ref);

  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    for (const ref of refs.slice(i, i + 400)) batch.delete(ref);
    await batch.commit();
  }
  return { deletedUpdates: updatesSnap.size, deletedLogs: logsSnap.size };
}
