import { logger } from 'firebase-functions';
import { onRequest } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { normalizeGithubEvent } from './shared/github-events.js';
import { getMasterRepo, masterRepoFields, matchesMasterRepo } from './shared/master-repo.js';
import { verifyWebhookSignature } from './github.js';
import { releaseRepoLock, wipeWorkspaceFeed } from './repoLock.js';
import { GITHUB_WEBHOOK_SECRET } from './config.js';

async function handleInstallationLifecycle(event, payload, installationId) {
  // Find all workspaces currently bound to this installationId (either top-level or nested under github)
  const [byTopLevel, byNested] = await Promise.all([
    db.collection('workspaces').where('githubInstallationId', '==', installationId).get(),
    db.collection('workspaces').where('github.installationId', '==', installationId).get(),
  ]);
  const wsMap = new Map();
  for (const d of [...byTopLevel.docs, ...byNested.docs]) {
    wsMap.set(d.id, d);
  }

  if (event === 'installation' && payload.action === 'deleted') {
    // Clear user-level installation references
    const usersSnap = await db.collection('users').where('githubInstallationId', '==', installationId).get();
    if (!usersSnap.empty) {
      const userBatch = db.batch();
      for (const u of usersSnap.docs) {
        userBatch.update(u.ref, {
          githubInstallationId: null,
          githubAccountLogin: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      await userBatch.commit();
    }

    for (const [wsId, wsDoc] of wsMap.entries()) {
      const prevMaster = getMasterRepo(wsDoc.data());
      if (prevMaster?.id) {
        await releaseRepoLock(prevMaster.id, wsId);
      }
      await wsDoc.ref.update({
        github: null,
        ...masterRepoFields(null, null),
      });
      await wipeWorkspaceFeed(wsId);
      await wsDoc.ref.collection('webhookLogs').add({
        event,
        action: payload.action,
        deliveryId: `install-deleted-${installationId}`,
        repo: prevMaster?.fullName || null,
        receivedAt: FieldValue.serverTimestamp(),
        status: 'processed',
        message: 'GitHub App installation removed — workspace disconnected and lock released',
      });
    }
    return wsMap.size;
  }

  if (event === 'installation' && (payload.action === 'suspend' || payload.action === 'unsuspend')) {
    const status = payload.action === 'suspend' ? 'suspended' : 'connected';
    for (const wsDoc of wsMap.values()) {
      await wsDoc.ref.update({ 'github.status': status });
      await wsDoc.ref.collection('webhookLogs').add({
        event,
        action: payload.action,
        deliveryId: `install-${payload.action}-${installationId}`,
        repo: getMasterRepo(wsDoc.data())?.fullName || null,
        receivedAt: FieldValue.serverTimestamp(),
        status: 'processed',
        message: `Installation ${payload.action}ed`,
      });
    }
    return wsMap.size;
  }

  if (event === 'installation_repositories') {
    const removedIds = new Set((payload.repositories_removed || []).map((r) => String(r.id)));
    if (removedIds.size > 0) {
      for (const [wsId, wsDoc] of wsMap.entries()) {
        const prevMaster = getMasterRepo(wsDoc.data());
        if (prevMaster?.id && removedIds.has(String(prevMaster.id))) {
          await releaseRepoLock(prevMaster.id, wsId);
          await wsDoc.ref.update({
            'github.selectedRepo': null,
            'github.status': 'pending_selection',
            ...masterRepoFields(null, installationId),
          });
          await wsDoc.ref.collection('webhookLogs').add({
            event,
            action: payload.action || 'removed',
            deliveryId: `install-repo-removed-${prevMaster.id}`,
            repo: prevMaster.fullName,
            receivedAt: FieldValue.serverTimestamp(),
            status: 'processed',
            message: `Repository access for ${prevMaster.fullName} was removed on GitHub — lock released`,
          });
        }
      }
    }
    return wsMap.size;
  }

  return 0;
}

/**
 * POST /api/github/webhook
 * Verifies the HMAC signature against the raw body, routes repository events STRICTLY via `repoLocks/{repoId}`
 * (1 repo = 1 business workspace), and queues push / pull_request deliveries for AI translation.
 * Any webhook for a repo without an active lock in `repoLocks/{repoId}` is immediately ignored.
 */
export const githubWebhook = onRequest(
  { secrets: [GITHUB_WEBHOOK_SECRET], maxInstances: 20, timeoutSeconds: 30 },
  async (req, res) => {
    if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');

    const event = req.get('x-github-event');
    const deliveryId = req.get('x-github-delivery');
    if (!verifyWebhookSignature(req.rawBody, req.get('x-hub-signature-256'), GITHUB_WEBHOOK_SECRET.value())) {
      logger.warn('Rejected webhook with invalid signature', { event, deliveryId });
      return res.status(401).send('Invalid signature');
    }
    if (!event || !/^[\w-]{8,64}$/.test(deliveryId || '')) return res.status(400).send('Missing GitHub headers');
    if (event === 'ping') return res.status(200).json({ ok: true });

    const payload = req.body || {};
    const installationId = payload.installation?.id;
    if (!installationId) return res.status(202).json({ ignored: 'No installation on payload' });

    try {
      if (event === 'installation' || event === 'installation_repositories') {
        await handleInstallationLifecycle(event, payload, installationId);
        return res.status(200).json({ ok: true });
      }

      // Strict routing: ONLY look up `repoLocks/{payload.repository.id}`. Never fall back to installationId.
      const repoId = payload.repository?.id;
      const repoFullName = payload.repository?.full_name || null;
      if (repoId == null) {
        return res.status(202).json({ ignored: 'Missing repository id on payload' });
      }

      const lockSnap = await db.doc(`repoLocks/${repoId}`).get();
      if (!lockSnap.exists) {
        return res.status(202).json({ ignored: 'Repository does not have an active workspace lock' });
      }

      const workspaceId = lockSnap.data()?.workspaceId || null;
      if (!workspaceId) {
        return res.status(202).json({ ignored: 'Repository lock is missing workspaceId' });
      }

      const wsSnap = await db.doc(`workspaces/${workspaceId}`).get();
      if (!wsSnap.exists) {
        await lockSnap.ref.delete().catch(() => {});
        return res.status(202).json({ ignored: 'Owning workspace no longer exists' });
      }

      const ws = wsSnap.data();
      // Strict single master repo verification: BOTH repository.id and repository.full_name must match.
      if (!matchesMasterRepo(ws, repoId, repoFullName)) {
        return res.status(202).json({ ignored: 'Repository does not match workspace master repo' });
      }

      const logs = db.collection(`workspaces/${workspaceId}/webhookLogs`);
      const base = { event, action: payload.action || null, deliveryId, repo: repoFullName, repoId, receivedAt: FieldValue.serverTimestamp() };

      const { change, skipReason } = normalizeGithubEvent(event, payload);
      if (!change) {
        await logs.add({ ...base, status: 'ignored', message: skipReason });
        return res.status(202).json({ ignored: skipReason });
      }

      await logs.doc(deliveryId).create({ ...base, status: 'queued', message: 'Signature verified · queued for AI translation', installationId, change });
      return res.status(202).json({ queued: true });
    } catch (err) {
      if (err.code === 6) return res.status(200).json({ duplicate: true });
      logger.error('Webhook handling failed', { event, deliveryId, error: err.message });
      return res.status(500).send('Internal error');
    }
  },
);
