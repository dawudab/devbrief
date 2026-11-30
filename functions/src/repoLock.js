import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { getMasterRepo } from './shared/master-repo.js';

/**
 * Checks whether a `repoLinks/{repoId}` lock is still actively held by another workspace.
 * Cleans up stale locks left behind if a workspace was deleted or switched/disconnected.
 */
async function isActivelyLockedElsewhere(snap, workspaceId) {
  if (!snap.exists) return false;
  const ownerWsId = snap.data()?.workspaceId;
  if (!ownerWsId || ownerWsId === workspaceId) return false;
  const wsSnap = await db.doc(`workspaces/${ownerWsId}`).get();
  if (!wsSnap.exists || getMasterRepo(wsSnap.data())?.id !== snap.id) {
    await snap.ref.delete().catch(() => {});
    return false;
  }
  return true;
}

/**
 * Filters a list of GitHub repositories to exclude any repo actively locked to another workspace.
 */
export async function filterAvailableRepos(repos, workspaceId) {
  if (!Array.isArray(repos) || repos.length === 0) return [];
  const refs = repos.map((r) => db.doc(`repoLinks/${r.id}`));
  const snaps = await db.getAll(...refs);
  const locked = await Promise.all(snaps.map((snap) => isActivelyLockedElsewhere(snap, workspaceId)));
  return repos.filter((_, idx) => !locked[idx]);
}

/**
 * Atomically locks `repo.id` to `workspaceId` inside a Firestore transaction,
 * releasing `previousRepoId` if the workspace is switching repositories.
 */
export async function lockRepoInTx(tx, { workspaceId, repo, previousRepoId, installationId, uid }) {
  const newRef = db.doc(`repoLinks/${repo.id}`);
  const newSnap = await tx.get(newRef);
  if (newSnap.exists && newSnap.data()?.workspaceId !== workspaceId) {
    const otherWsId = newSnap.data()?.workspaceId;
    const otherWsSnap = otherWsId ? await tx.get(db.doc(`workspaces/${otherWsId}`)) : null;
    if (otherWsSnap?.exists && getMasterRepo(otherWsSnap.data())?.id === String(repo.id)) {
      throw new HttpsError('already-exists', 'This repository is already locked to another business workspace');
    }
  }
  if (previousRepoId && String(previousRepoId) !== String(repo.id)) {
    const oldRef = db.doc(`repoLinks/${previousRepoId}`);
    const oldSnap = await tx.get(oldRef);
    if (oldSnap.exists && oldSnap.data()?.workspaceId === workspaceId) {
      tx.delete(oldRef);
    }
  }
  tx.set(newRef, {
    workspaceId,
    fullName: repo.fullName,
    installationId: installationId || null,
    linkedBy: uid,
    linkedAt: FieldValue.serverTimestamp(),
  });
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
