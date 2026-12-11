import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { resolveActorName, writeAuditLog } from './audit.js';
import { createGitHubApp, exchangeOAuthCode, signState, userCanAccessInstallation } from './github.js';
import {
  backfillRepositoryActivity,
  getMergedAiConfig,
  getResolvedCouncilDefaults,
  runCouncilForWorkspace,
} from './pipeline.js';
import { VALID_PRESETS, restyleWithPreset } from './ai/council.js';
import { VALID_WEBHOOK_KEY_MODES, resolveManualKeyContext } from './ai/keyResolver.js';
import {
  VAULT_PROVIDERS,
  deleteMemberApiKey,
  getMemberAiPrefs,
  saveMemberAiPrefs,
  saveMemberApiKey,
} from './ai/keyVault.js';
import { COUNCIL_ROLES, isAuthError, isQuotaOrBillingError } from './ai/modelRouter.js';
import { getWorkspaceAiQuotaStatus, recordAiUsage, resolveWorkspacePlan } from './ai/quotas.js';
import { annotateReposWithLocks, lockRepoInTx, releaseRepoLock, wipeWorkspaceFeed } from './repoLock.js';
import { enforceFallbackPublicationInvariant } from './publication.js';
import { recordCryptoContribution, recordPilotWaitlist } from './contributions.js';
import { buildCachedPresetSwitchPatch, snapshotActivePreset } from './shared/presetCache.js';
import { normalizeGithubEvent } from './shared/github-events.js';
import { getMasterRepo, masterRepoFields } from './shared/master-repo.js';
import { ADMIN_ROLES, ALL_ROLES, TECH_ROLES, countLeadDevs, validateRoleAssignment } from './shared/roles.js';
import {
  canAddLeadDev,
  canAddWorkspaceMember,
  getMaxLeadDevs,
  normalizeAccountStatus,
  planLimitMessage,
  resolveEffectivePlan,
} from './shared/plans.js';
import { createSampleEvent } from './shared/sample-events.js';
import {
  AI_SECRETS,
  assertSimulationAllowed,
  BYOK_ENCRYPTION_KEY,
  GITHUB_APP_ID,
  GITHUB_APP_SLUG,
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  GITHUB_PRIVATE_KEY,
  STATE_SECRET,
} from './config.js';

const ID = /^[A-Za-z0-9_-]{1,128}$/;

async function assertCallerActive(uid) {
  const userSnap = await db.doc(`users/${uid}`).get();
  if (userSnap.exists && normalizeAccountStatus(userSnap.data()?.status) === 'suspended') {
    throw new HttpsError('permission-denied', 'Your account has been suspended');
  }
  return userSnap;
}

async function requireMember(request, workspaceId, roles) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first');
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) throw new HttpsError('invalid-argument', 'Invalid workspace');
  const userSnap = await assertCallerActive(request.auth.uid);
  const ref = db.doc(`workspaces/${workspaceId}`);
  const snap = await ref.get();
  const role = snap.data()?.members?.[request.auth.uid];
  if (!role || (roles && !roles.includes(role))) throw new HttpsError('permission-denied', 'You do not have access to this workspace');
  return { ref, ws: snap.data(), role, userData: userSnap.exists ? userSnap.data() : {} };
}

const opts = { maxInstances: 10, enforceAppCheck: false };

export const createInstallUrl = onCall({ ...opts, secrets: [STATE_SECRET] }, async (request) => {
  const { workspaceId, returnUrl } = request.data || {};
  await requireMember(request, workspaceId, ['lead_dev']);
  const payload = { ws: workspaceId, uid: request.auth.uid };
  if (typeof returnUrl === 'string' && returnUrl) payload.returnUrl = returnUrl;
  const state = signState(payload, STATE_SECRET.value());
  return { url: `https://github.com/apps/${GITHUB_APP_SLUG.value()}/installations/new?state=${encodeURIComponent(state)}` };
});

export const listGithubRepos = onCall({ ...opts, secrets: [GITHUB_PRIVATE_KEY] }, async (request) => {
  const { workspaceId } = request.data || {};
  const { userData } = await requireMember(request, workspaceId, ['lead_dev']);
  // Strict per-user isolation: ONLY read the active Lead Dev's personal githubInstallationId.
  // Never inherit or copy an installationId from another Lead Dev or another workspace.
  const installationId = Number(userData?.githubInstallationId || 0);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    return { connected: false, installationId: null, accountLogin: null, manageUrl: null, repos: [] };
  }

  const github = createGitHubApp({ appId: GITHUB_APP_ID.value(), privateKey: GITHUB_PRIVATE_KEY.value() });
  const installation = await github.getInstallation(installationId).catch((err) => {
    if (err?.status === 404) return null;
    throw err;
  });

  if (!installation || installation.suspended_at) {
    if (!installation) {
      await db.doc(`users/${request.auth.uid}`).set(
        { githubInstallationId: null, githubAccountLogin: null, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
    }
    return { connected: false, installationId: null, accountLogin: null, manageUrl: null, repos: [] };
  }

  const accountLogin = installation.account?.login || userData?.githubAccountLogin || null;
  if (userData?.githubAccountLogin !== accountLogin) {
    await db.doc(`users/${request.auth.uid}`).set(
      { githubAccountLogin: accountLogin, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }

  const allRepos = await github.listInstallationRepos(installationId);
  const repos = await annotateReposWithLocks(allRepos, workspaceId);
  return {
    connected: true,
    installationId,
    accountLogin,
    manageUrl: installation.html_url || `https://github.com/settings/installations/${installationId}`,
    repos,
  };
});

export const selectRepository = onCall({ ...opts, secrets: [GITHUB_PRIVATE_KEY] }, async (request) => {
  const { workspaceId, repoId } = request.data || {};
  const { ref, ws, role, userData } = await requireMember(request, workspaceId, ['lead_dev']);
  // Strict per-user isolation: only allow selecting from this Lead Dev's own verified GitHub installation.
  const installationId = Number(userData?.githubInstallationId || 0);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new HttpsError('failed-precondition', 'Connect your GitHub account first');
  }

  const github = createGitHubApp({ appId: GITHUB_APP_ID.value(), privateKey: GITHUB_PRIVATE_KEY.value() });
  const [installation, allRepos] = await Promise.all([
    github.getInstallation(installationId).catch(() => null),
    github.listInstallationRepos(installationId),
  ]);
  if (!installation) {
    throw new HttpsError('failed-precondition', 'GitHub App installation is no longer active. Please reconnect GitHub.');
  }

  const repo = allRepos.find((r) => String(r.id) === String(repoId));
  if (!repo) throw new HttpsError('not-found', 'Repository is not accessible under your GitHub installation');

  const accountLogin = installation.account?.login || userData?.githubAccountLogin || null;
  const accountType = installation.account?.type || null;

  let switched = false;
  await db.runTransaction(async (tx) => {
    const freshSnap = await tx.get(ref);
    const freshWs = freshSnap.data();
    const prevMaster = getMasterRepo(freshWs);
    switched = Boolean(prevMaster) && String(prevMaster.id) !== String(repo.id);
    await lockRepoInTx(tx, {
      workspaceId,
      repo,
      previousRepoId: prevMaster?.id,
      installationId,
      uid: request.auth.uid,
    });
    tx.update(ref, {
      github: {
        installationId,
        account: { login: accountLogin, type: accountType },
        repos: [repo],
        selectedRepo: repo,
        status: 'connected',
        connectedAt: FieldValue.serverTimestamp(),
      },
      ...masterRepoFields(repo, installationId),
    });
  });

  if (switched) {
    await wipeWorkspaceFeed(workspaceId);
  }
  const { imported } = await backfillRepositoryActivity(workspaceId, installationId, repo);
  await writeAuditLog(workspaceId, {
    action: 'repo.connected',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'repository',
    targetId: String(repo.id),
    summary: switched
      ? `Switched master repository to ${repo.fullName} (previous feed cleared)`
      : `Connected master repository ${repo.fullName}`,
  });
  return { ok: true, imported, wiped: switched, repo };
});

export const syncGithubInstallation = onCall({ ...opts, secrets: [GITHUB_PRIVATE_KEY, GITHUB_CLIENT_SECRET] }, async (request) => {
  const { workspaceId, installationId: requestedInstId, code } = request.data || {};
  const { ws, userData } = await requireMember(request, workspaceId, ['lead_dev']);
  try {
    const github = createGitHubApp({ appId: GITHUB_APP_ID.value(), privateKey: GITHUB_PRIVATE_KEY.value() });

    // Path A: Explicit callback from GitHub OAuth / installation flow — verify and save ONLY to this user's profile.
    if (requestedInstId) {
      const installationId = Number(requestedInstId);
      if (!Number.isSafeInteger(installationId) || installationId <= 0) {
        return { linked: false, repos: [] };
      }
      if (typeof code === 'string' && code) {
        try {
          const userToken = await exchangeOAuthCode({
            clientId: GITHUB_CLIENT_ID.value(),
            clientSecret: GITHUB_CLIENT_SECRET.value(),
            code,
          });
          if (!(await userCanAccessInstallation(userToken, installationId))) {
            throw new HttpsError('permission-denied', 'Your GitHub account does not have access to this installation');
          }
        } catch (oauthErr) {
          if (oauthErr instanceof HttpsError) throw oauthErr;
        }
      }

      const installation = await github.getInstallation(installationId).catch(() => null);
      if (!installation || installation.suspended_at) {
        return { linked: false, repos: [] };
      }

      const accountLogin = installation.account?.login || null;
      await db.doc(`users/${request.auth.uid}`).set(
        {
          githubInstallationId: installationId,
          githubAccountLogin: accountLogin,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      const allRepos = await github.listInstallationRepos(installationId);
      const repos = await annotateReposWithLocks(allRepos, workspaceId);
      return {
        linked: true,
        installationId,
        accountLogin,
        manageUrl: installation.html_url || `https://github.com/settings/installations/${installationId}`,
        status: 'pending_selection',
        selectedRepo: null,
        repos,
        repoCount: repos.length,
        imported: 0,
        wiped: false,
      };
    }

    // Path B: Manual "Sync commits" on an already-connected workspace — NEVER copy workspace installationId onto users/{uid}.
    const prevMaster = getMasterRepo(ws);
    const wsInstallationId = Number(ws.githubInstallationId || ws.github?.installationId || userData?.githubInstallationId || 0);
    if (!prevMaster || !Number.isSafeInteger(wsInstallationId) || wsInstallationId <= 0) {
      return { linked: false, repos: [], reason: 'Connect a master repository first' };
    }

    const allRepos = await github.listInstallationRepos(wsInstallationId);
    const selectedRepo = allRepos.find((r) => String(r.id) === String(prevMaster.id)) || null;
    if (!selectedRepo) {
      return { linked: false, repos: [], reason: 'Master repository is no longer accessible under this GitHub installation' };
    }

    const res = await backfillRepositoryActivity(workspaceId, wsInstallationId, selectedRepo);
    return {
      linked: true,
      installationId: wsInstallationId,
      status: 'connected',
      selectedRepo,
      imported: res.imported,
      wiped: false,
    };
  } catch (err) {
    if (err instanceof HttpsError) throw err;
    return { linked: false, reason: err.message, repos: [] };
  }
});

export const disconnectGithub = onCall(opts, async (request) => {
  const { workspaceId } = request.data || {};
  const { ref, ws, role, userData } = await requireMember(request, workspaceId, ['lead_dev']);
  const prevMaster = getMasterRepo(ws);
  if (prevMaster?.id) {
    await releaseRepoLock(prevMaster.id, workspaceId);
  }
  await ref.update({ github: null, ...masterRepoFields(null, null) });
  await wipeWorkspaceFeed(workspaceId);
  await writeAuditLog(workspaceId, {
    action: 'repo.disconnected',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'repository',
    targetId: String(prevMaster?.id || 'none'),
    summary: `Disconnected master repository ${prevMaster?.fullName || '(unknown)'} and cleared workspace feed`,
  });
  return { ok: true, wiped: true };
});

export const deleteWorkspace = onCall({ ...opts, timeoutSeconds: 120 }, async (request) => {
  const { workspaceId } = request.data || {};
  const { ref, ws, role } = await requireMember(request, workspaceId);
  const canDelete = role === 'owner' || (TECH_ROLES.includes(role) && !ws.ownerId);
  if (!canDelete) {
    throw new HttpsError('permission-denied', 'Only the Business Owner can delete this workspace');
  }

  const prevMaster = getMasterRepo(ws);
  if (prevMaster?.id) {
    await releaseRepoLock(prevMaster.id, workspaceId);
  }

  const cleanupBatch = db.batch();
  const invitesSnap = await db.collection('invites').where('workspaceId', '==', workspaceId).get();
  invitesSnap.docs.forEach((d) => cleanupBatch.delete(d.ref));
  for (const memberUid of Object.keys(ws.members || {})) {
    cleanupBatch.set(
      db.doc(`users/${memberUid}`),
      { workspaceIds: FieldValue.arrayRemove(workspaceId) },
      { merge: true },
    );
  }
  await cleanupBatch.commit();
  await db.recursiveDelete(ref);
  return { ok: true, workspaceId };
});

export const joinWorkspace = onCall(opts, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first');
  const code = String(request.data?.inviteCode || '').trim().toUpperCase();
  const isShort = /^[A-Z0-9]{6}$/.test(code);
  const isLegacy = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
  if (!isShort && !isLegacy) throw new HttpsError('invalid-argument', 'That invite code is not valid');

  const { uid, token } = request.auth;
  const callerSnap = await assertCallerActive(uid);

  if (isShort) {
    const inviteRef = db.doc(`invites/${code}`);
    const inviteSnap = await inviteRef.get();
    if (!inviteSnap.exists) throw new HttpsError('not-found', 'That invite code is not valid');
    const invite = inviteSnap.data();
    const assignedRole = ALL_ROLES.includes(invite.role) ? invite.role : 'team_member';
    if (assignedRole === 'owner' && invite.usedBy && invite.usedBy !== uid) {
      throw new HttpsError('already-exists', 'This owner invite has already been claimed');
    }
    const wsRef = db.doc(`workspaces/${invite.workspaceId}`);
    await db.runTransaction(async (tx) => {
      const wsSnap = await tx.get(wsRef);
      if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace no longer exists');
      const ws = wsSnap.data();
      if (!ws.members?.[uid]) {
        const ownerSnap = ws.ownerId ? await tx.get(db.doc(`users/${ws.ownerId}`)) : null;
        const wsPlan = resolveEffectivePlan(ws.plan, ownerSnap?.data()?.plan);
        if (!canAddWorkspaceMember(wsPlan, Object.keys(ws.members || {}).length)) {
          throw new HttpsError('failed-precondition', planLimitMessage(wsPlan, 'members'));
        }
        if (assignedRole === 'lead_dev' && !canAddLeadDev(wsPlan, countLeadDevs(ws.members))) {
          throw new HttpsError('failed-precondition', planLimitMessage(wsPlan, 'leadDevs'));
        }
        const patch = {
          [`members.${uid}`]: assignedRole,
          [`profiles.${uid}`]: { name: token.name || 'Member', title: '', whatsapp: '', email: token.email || '' },
        };
        if (assignedRole === 'owner' && !ws.ownerId) patch.ownerId = uid;
        tx.update(wsRef, patch);
        tx.set(wsRef.collection('members').doc(uid), {
          role: assignedRole,
          displayName: token.name || 'Member',
          joinedAt: FieldValue.serverTimestamp(),
        });
      }
      if (assignedRole === 'owner') {
        tx.update(inviteRef, { usedBy: uid });
      }
      tx.set(
        db.doc(`users/${uid}`),
        {
          workspaceIds: FieldValue.arrayUnion(wsRef.id),
          ...(!callerSnap.exists ? { plan: 'free', status: 'active', createdAt: FieldValue.serverTimestamp() } : {}),
        },
        { merge: true },
      );
    });
    return { workspaceId: wsRef.id, role: assignedRole };
  }

  const match = await db.collection('workspaces').where('inviteCode', '==', code).limit(1).get();
  if (match.empty) throw new HttpsError('not-found', 'That invite code is not valid');
  const wsRef = match.docs[0].ref;
  await db.runTransaction(async (tx) => {
    const ws = (await tx.get(wsRef)).data();
    if (!ws.members?.[uid]) {
      const ownerSnap = ws.ownerId ? await tx.get(db.doc(`users/${ws.ownerId}`)) : null;
      const wsPlan = resolveEffectivePlan(ws.plan, ownerSnap?.data()?.plan);
      if (!canAddWorkspaceMember(wsPlan, Object.keys(ws.members || {}).length)) {
        throw new HttpsError('failed-precondition', planLimitMessage(wsPlan, 'members'));
      }
      tx.update(wsRef, {
        [`members.${uid}`]: 'developer',
        [`profiles.${uid}`]: { name: token.name || 'Developer', title: '', whatsapp: '', email: token.email || '' },
      });
      tx.set(wsRef.collection('members').doc(uid), {
        role: 'developer',
        displayName: token.name || 'Developer',
        joinedAt: FieldValue.serverTimestamp(),
      });
    }
    tx.set(
      db.doc(`users/${uid}`),
      {
        workspaceIds: FieldValue.arrayUnion(wsRef.id),
        ...(!callerSnap.exists ? { plan: 'free', status: 'active', createdAt: FieldValue.serverTimestamp() } : {}),
      },
      { merge: true },
    );
  });
  return { workspaceId: wsRef.id, role: 'developer' };
});

export const updateMemberRole = onCall(opts, async (request) => {
  const { workspaceId, targetUid, role } = request.data || {};
  const { ref, ws, role: actorRole, userData } = await requireMember(request, workspaceId, ADMIN_ROLES);
  if (typeof targetUid !== 'string' || !ID.test(targetUid)) throw new HttpsError('invalid-argument', 'Invalid target member');
  let previousRole = null;
  await db.runTransaction(async (tx) => {
    const wsSnap = await tx.get(ref);
    const freshWs = wsSnap.data();
    previousRole = freshWs?.members?.[targetUid] || null;
    const ownerSnap = freshWs?.ownerId ? await tx.get(db.doc(`users/${freshWs.ownerId}`)) : null;
    const wsPlan = resolveEffectivePlan(freshWs?.plan, ownerSnap?.data()?.plan);
    const error = validateRoleAssignment({
      members: freshWs?.members,
      actorUid: request.auth.uid,
      targetUid,
      newRole: role,
      maxLeadDevs: getMaxLeadDevs(wsPlan),
    });
    if (error) throw new HttpsError('failed-precondition', error);
    tx.update(ref, { [`members.${targetUid}`]: role });
    tx.set(ref.collection('members').doc(targetUid), { role }, { merge: true });
  });
  const targetName = ws?.profiles?.[targetUid]?.name || targetUid;
  await writeAuditLog(workspaceId, {
    action: 'member.role_changed',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole,
    targetType: 'member',
    targetId: targetUid,
    summary: `Changed ${targetName}'s role from ${previousRole || 'unknown'} to ${role}`,
  });
  return { ok: true };
});

export const removeMember = onCall(opts, async (request) => {
  const { workspaceId, targetUid } = request.data || {};
  const { ref, ws, role, userData } = await requireMember(request, workspaceId, ADMIN_ROLES);
  if (!ID.test(targetUid) || targetUid === request.auth.uid) throw new HttpsError('invalid-argument', 'Cannot remove yourself');
  if (!ws.members?.[targetUid]) throw new HttpsError('not-found', 'Member not found');
  if (role === 'lead_dev' && ws.members[targetUid] === 'owner') {
    throw new HttpsError('permission-denied', 'Only a Business Owner can remove an Owner');
  }
  const targetName = ws.profiles?.[targetUid]?.name || targetUid;
  const targetRole = ws.members[targetUid];
  const batch = db.batch();
  batch.update(ref, {
    [`members.${targetUid}`]: FieldValue.delete(),
    [`profiles.${targetUid}`]: FieldValue.delete(),
  });
  batch.delete(ref.collection('members').doc(targetUid));
  batch.update(db.doc(`users/${targetUid}`), { workspaceIds: FieldValue.arrayRemove(workspaceId) });
  await batch.commit();
  await writeAuditLog(workspaceId, {
    action: 'member.removed',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'member',
    targetId: targetUid,
    summary: `Removed ${targetName} (${targetRole}) from workspace`,
  });
  return { ok: true };
});

export const retranslateUpdate = onCall({ ...opts, secrets: AI_SECRETS, timeoutSeconds: 180 }, async (request) => {
  const { workspaceId, updateId } = request.data || {};
  const { ws, role, userData } = await requireMember(request, workspaceId, TECH_ROLES);
  if (typeof updateId !== 'string' || !ID.test(updateId)) throw new HttpsError('invalid-argument', 'Invalid update');
  const ref = db.doc(`workspaces/${workspaceId}/updates/${updateId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Update not found');
  let councilResult;
  try {
    councilResult = await runCouncilForWorkspace(workspaceId, snap.data(), {
      ws,
      actorUid: request.auth.uid,
    });
  } catch (err) {
    throw mapAiCallableError(err);
  }
  const { summary, translations, councilReview } = councilResult;
  const patch = {
    summary,
    draftSummary: summary,
    translations,
    councilReview,
    preset: councilReview.preset,
    hasSemanticWarning: Boolean(summary?.hasSemanticWarning),
    semanticWarnings: Array.isArray(summary?.semanticWarnings) ? summary.semanticWarnings : [],
    evidenceDomains: Array.isArray(summary?.evidenceDomains) ? summary.evidenceDomains : [],
    semanticVerifiedByUid: null,
    semanticVerifiedByName: null,
    semanticVerifiedAt: null,
  };
  await ref.update(patch);
  await writeAuditLog(workspaceId, {
    action: 'update.regenerated',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'update',
    targetId: updateId,
    summary: `Regenerated AI Council summary (${councilReview.tier}) for update ${snap.data()?.sourceTitle || updateId}`,
  });
  return summary;
});

/** Lead Dev only: re-generates AI drafts for unpublished updates only (never overwrites published client updates). */
export const retranslateAllUpdates = onCall({ ...opts, secrets: AI_SECRETS, timeoutSeconds: 300 }, async (request) => {
  const { workspaceId } = request.data || {};
  const { ws, role, userData } = await requireMember(request, workspaceId, ['lead_dev']);
  const snap = await db.collection(`workspaces/${workspaceId}/updates`).orderBy('createdAt', 'desc').limit(30).get();
  let updated = 0;
  let skippedPublished = 0;
  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    if (data?.publishStatus === 'published') {
      skippedPublished++;
      continue;
    }
    const { summary, translations, councilReview } = await runCouncilForWorkspace(workspaceId, data, {
      ws,
      actorUid: request.auth.uid,
    });
    await docSnap.ref.update({
      summary,
      draftSummary: summary,
      translations,
      councilReview,
      preset: councilReview.preset,
      hasSemanticWarning: Boolean(summary?.hasSemanticWarning),
      semanticWarnings: Array.isArray(summary?.semanticWarnings) ? summary.semanticWarnings : [],
      evidenceDomains: Array.isArray(summary?.evidenceDomains) ? summary.evidenceDomains : [],
      semanticVerifiedByUid: null,
      semanticVerifiedByName: null,
      semanticVerifiedAt: null,
    });
    updated++;
  }
  await writeAuditLog(workspaceId, {
    action: 'update.regenerated',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'workspace',
    targetId: workspaceId,
    summary: `Regenerated ${updated} unpublished draft(s) (${skippedPublished} published update(s) preserved)`,
  });
  return { updated, skippedPublished };
});

function sanitizePreview(change) {
  const str = (v, max) => String(v ?? '').slice(0, max);
  return {
    kind: 'push',
    repo: str(change?.repo, 140),
    branch: str(change?.branch, 120),
    defaultBranch: str(change?.defaultBranch, 120),
    commits: (Array.isArray(change?.commits) ? change.commits : []).slice(0, 20).map((c) => ({ sha: str(c.sha, 40), message: str(c.message, 2000), author: str(c.author, 80) })),
    pr: null,
    stats: {
      additions: Number(change?.stats?.additions) || 0,
      deletions: Number(change?.stats?.deletions) || 0,
      filesChanged: Number(change?.stats?.filesChanged) || 0,
      files: (change?.stats?.files || []).slice(0, 50).map((f) => str(f, 200)),
    },
    diffExcerpt: change?.diffExcerpt ? str(change.diffExcerpt, 12_000) : undefined,
  };
}

export const translatePreview = onCall({ ...opts, secrets: AI_SECRETS, timeoutSeconds: 180 }, async (request) => {
  const { workspaceId, change } = request.data || {};
  const { ws } = await requireMember(request, workspaceId, TECH_ROLES);
  const clean = sanitizePreview(change);
  if (!clean.commits.length) throw new HttpsError('invalid-argument', 'Provide at least one commit message');
  try {
    const { summary } = await runCouncilForWorkspace(workspaceId, clean, {
      ws,
      actorUid: request.auth.uid,
    });
    return summary;
  } catch (err) {
    throw mapAiCallableError(err);
  }
});

/** Testing aid: queues a realistic fake GitHub delivery through the real translation pipeline. */
export const simulateEvent = onCall(opts, async (request) => {
  try {
    assertSimulationAllowed();
  } catch (err) {
    throw new HttpsError('failed-precondition', err.message);
  }
  const { workspaceId } = request.data || {};
  const { ws } = await requireMember(request, workspaceId, TECH_ROLES);
  const repo = ws.github?.selectedRepo;
  if (!repo) throw new HttpsError('failed-precondition', 'Connect a GitHub repository first');
  const { event, payload } = createSampleEvent(repo);
  const { change } = normalizeGithubEvent(event, payload);
  change.stats.additions ??= 10 + Math.floor(Math.random() * 200);
  change.stats.deletions ??= Math.floor(Math.random() * 60);
  const deliveryId = `sim-${crypto.randomUUID()}`;
  await db.doc(`workspaces/${workspaceId}/webhookLogs/${deliveryId}`).create({
    event,
    action: payload.action || null,
    deliveryId,
    repo: repo.fullName,
    status: 'queued',
    message: 'Simulated delivery · queued for AI translation',
    installationId: null,
    change,
    receivedAt: FieldValue.serverTimestamp(),
  });
  return { deliveryId };
});

function mapAiCallableError(err) {
  if (err?.isByokError && isAuthError(err)) {
    return new HttpsError(
      'failed-precondition',
      'Your BYOK API key was rejected by the provider (401/403). Please verify or update your key in AI Settings.',
    );
  }
  if (err?.isByokError && isQuotaOrBillingError(err)) {
    return new HttpsError(
      'resource-exhausted',
      'Your BYOK provider credits are depleted or rate-limited (402/429). Top up your provider account or remove the key to use DevBrief managed/free fallback.',
    );
  }
  if (isQuotaOrBillingError(err)) {
    return new HttpsError(
      'resource-exhausted',
      'AI provider credits are depleted or rate-limited. Top up billing or configure a fallback provider.',
    );
  }
  return err;
}

/**
 * Switches an update to a style preset across en/fr/ar. Reads the per-preset cache first (0 model calls); only an
 * uncached preset or an explicit `force: true` (Regenerate) runs the Lead Editor restyle with Fact-Checker verification.
 */
export const restyleUpdateWithPreset = onCall({ ...opts, secrets: AI_SECRETS, timeoutSeconds: 180 }, async (request) => {
  const { workspaceId, updateId, preset, force = false } = request.data || {};
  const { ws, role, userData } = await requireMember(request, workspaceId, TECH_ROLES);
  if (typeof updateId !== 'string' || !ID.test(updateId)) {
    throw new HttpsError('invalid-argument', 'Invalid update ID');
  }
  if (!VALID_PRESETS.includes(preset)) {
    throw new HttpsError('invalid-argument', `Unsupported preset. Use one of: ${VALID_PRESETS.join(', ')}`);
  }

  const ref = db.doc(`workspaces/${workspaceId}/updates/${updateId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Update not found');
  const existing = snap.data();

  if (force !== true) {
    const cachedPatch = buildCachedPresetSwitchPatch(existing, preset);
    if (cachedPatch) {
      await ref.update({ ...cachedPatch, 'councilReview.preset': preset });
      return {
        ok: true,
        cached: true,
        aiCalls: 0,
        summary: cachedPatch.summary,
        translations: cachedPatch.translations,
        passedVerification: !cachedPatch.hasSemanticWarning,
      };
    }
  }

  const defaults = await getResolvedCouncilDefaults();
  const [aiConfig, keyContext] = await Promise.all([
    getMergedAiConfig(workspaceId, ws),
    resolveManualKeyContext({
      workspaceId,
      actorUid: request.auth.uid,
      ws,
      encryptionKey: defaults.byokEncryptionKey,
    }),
  ]);
  let restyleResult;
  try {
    restyleResult = await restyleWithPreset({
      change: existing,
      currentSummary: existing.draftSummary || existing.summary,
      preset,
      aiConfig,
      defaults,
      keyContext,
    });
  } catch (err) {
    throw mapAiCallableError(err);
  }
  const { summary, translations, factCheck, passedVerification, billingSource } = restyleResult;
  await recordAiUsage({ workspaceId, billingSource }).catch(() => {});

  const presetVersions = { ...(existing.presetVersions || {}) };
  const previous = snapshotActivePreset(existing);
  if (previous && previous.preset !== preset) presetVersions[previous.preset] = previous.entry;
  presetVersions[preset] = { summary, translations, generatedAt: Date.now(), source: 'restyle' };

  const patch = {
    summary,
    draftSummary: summary,
    translations,
    preset,
    presetVersions,
    'councilReview.preset': preset,
    hasSemanticWarning: Boolean(summary.hasSemanticWarning),
    semanticWarnings: summary.semanticWarnings || [],
    evidenceDomains: summary.evidenceDomains || [],
    semanticVerifiedByUid: null,
    semanticVerifiedByName: null,
    semanticVerifiedAt: null,
    ...(existing.publishStatus === 'published' && passedVerification ? { publishedSummary: summary } : {}),
  };
  await ref.update(patch);

  await writeAuditLog(workspaceId, {
    action: 'update.regenerated',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'update',
    targetId: updateId,
    summary: `Restyled update ${existing.sourceTitle || updateId} with preset "${preset}" (Fact-Checker: ${factCheck.status})`,
  });

  return { ok: true, cached: false, summary, translations, factCheck, passedVerification };
});

/** Runs the Full 6-Agent Council on demand for any existing update. */
export const runCouncilOnUpdate = onCall({ ...opts, secrets: AI_SECRETS, timeoutSeconds: 180 }, async (request) => {
  const { workspaceId, updateId, preset = null } = request.data || {};
  const { ws, role, userData } = await requireMember(request, workspaceId, TECH_ROLES);
  if (typeof updateId !== 'string' || !ID.test(updateId)) {
    throw new HttpsError('invalid-argument', 'Invalid update ID');
  }
  if (preset != null && !VALID_PRESETS.includes(preset)) {
    throw new HttpsError('invalid-argument', `Unsupported preset. Use one of: ${VALID_PRESETS.join(', ')}`);
  }

  const ref = db.doc(`workspaces/${workspaceId}/updates/${updateId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Update not found');
  const existing = snap.data();

  let councilResult;
  try {
    councilResult = await runCouncilForWorkspace(workspaceId, existing, {
      ws,
      preset,
      forceFullCouncil: true,
      actorUid: request.auth.uid,
    });
  } catch (err) {
    throw mapAiCallableError(err);
  }
  const { summary, translations } = councilResult;
  const { councilReview } = enforceFallbackPublicationInvariant(councilResult);

  await ref.update({
    summary,
    draftSummary: summary,
    translations,
    councilReview,
    preset: councilReview.preset,
    // Fresh council output invalidates every cached audience view (new evidence / wording).
    presetVersions: {
      [councilReview.preset]: { summary, translations, generatedAt: Date.now(), source: 'council' },
    },
    hasSemanticWarning: Boolean(summary.hasSemanticWarning),
    semanticWarnings: summary.semanticWarnings || [],
    evidenceDomains: summary.evidenceDomains || [],
    semanticVerifiedByUid: null,
    semanticVerifiedByName: null,
    semanticVerifiedAt: null,
  });

  await writeAuditLog(workspaceId, {
    action: 'update.regenerated',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'update',
    targetId: updateId,
    summary: `Ran Full 6-Agent Council on ${existing.sourceTitle || updateId} (verdict: ${councilReview.overallVerdict}, ${councilReview.confidence}% confidence)`,
  });

  return { ok: true, summary, translations, councilReview };
});

/** Configures workspace defaultPreset, autoPublishCleanUpdates, webhookKeyMode, and optional roleModels. */
export const updateWorkspaceAiConfig = onCall(opts, async (request) => {
  const data = request.data || {};
  const { workspaceId } = data;
  const aiConfig =
    data.aiConfig && typeof data.aiConfig === 'object'
      ? data.aiConfig
      : {
          defaultPreset: data.defaultPreset,
          autoPublishCleanUpdates: data.autoPublishCleanUpdates,
          roleModels: data.roleModels,
          webhookKeyMode: data.webhookKeyMode,
        };
  const { ref, ws, role, userData } = await requireMember(request, workspaceId, TECH_ROLES);
  if (!aiConfig || typeof aiConfig !== 'object') {
    throw new HttpsError('invalid-argument', 'Provide an aiConfig object');
  }

  // Developers (non-lead_dev) may update webhookKeyMode; lead_dev controls full workspace config
  const onlyWebhookMode =
    role !== 'lead_dev' &&
    aiConfig.defaultPreset === undefined &&
    aiConfig.autoPublishCleanUpdates === undefined &&
    aiConfig.roleModels === undefined &&
    aiConfig.webhookKeyMode !== undefined;
  if (role !== 'lead_dev' && !onlyWebhookMode) {
    throw new HttpsError('permission-denied', 'Only Lead Developers can modify workspace-wide AI council settings');
  }

  const defaultPreset = VALID_PRESETS.includes(aiConfig.defaultPreset)
    ? aiConfig.defaultPreset
    : VALID_PRESETS.includes(ws?.aiConfig?.defaultPreset)
      ? ws.aiConfig.defaultPreset
      : 'detailed_brief';
  const autoPublishCleanUpdates =
    typeof aiConfig.autoPublishCleanUpdates === 'boolean'
      ? aiConfig.autoPublishCleanUpdates
      : ws?.aiConfig?.autoPublishCleanUpdates === true;
  const webhookKeyMode = VALID_WEBHOOK_KEY_MODES.includes(aiConfig.webhookKeyMode)
    ? aiConfig.webhookKeyMode
    : VALID_WEBHOOK_KEY_MODES.includes(ws?.aiConfig?.webhookKeyMode)
      ? ws.aiConfig.webhookKeyMode
      : 'managed_pool';

  const cleanRoleModels = role === 'lead_dev' ? {} : (ws?.aiConfig?.roleModels || {});
  if (role === 'lead_dev' && aiConfig.roleModels && typeof aiConfig.roleModels === 'object') {
    for (const r of COUNCIL_ROLES) {
      const entry = aiConfig.roleModels[r];
      if (!entry) continue;
      if (typeof entry === 'string' && entry.trim()) {
        cleanRoleModels[r] = entry.trim().slice(0, 120);
      } else if (typeof entry === 'object' && entry.provider) {
        cleanRoleModels[r] = {
          provider: String(entry.provider).toLowerCase().slice(0, 32),
          model: entry.model ? String(entry.model).trim().slice(0, 100) : '',
        };
      }
    }
  }

  const nextAiConfig = {
    defaultPreset,
    autoPublishCleanUpdates,
    webhookKeyMode,
    roleModels: cleanRoleModels,
    updatedAt: FieldValue.serverTimestamp(),
  };

  await ref.update({ aiConfig: nextAiConfig });

  await writeAuditLog(workspaceId, {
    action: 'workspace.ai_config_updated',
    actorUid: request.auth.uid,
    actorName: resolveActorName(request, ws, userData),
    actorRole: role,
    targetType: 'workspace',
    targetId: workspaceId,
    summary: `Updated AI council config (preset=${defaultPreset}, autoPublish=${autoPublishCleanUpdates}, webhookKeyMode=${webhookKeyMode})`,
  });

  return {
    ok: true,
    aiConfig: { defaultPreset, autoPublishCleanUpdates, webhookKeyMode, roleModels: cleanRoleModels },
  };
});

/** Any dev (lead_dev or developer): fetches their workspace-scoped non-sensitive AI prefs & masked key list. */
export const getMyWorkspaceAiPrefs = onCall(opts, async (request) => {
  const { workspaceId } = request.data || {};
  await requireMember(request, workspaceId, TECH_ROLES);
  return getMemberAiPrefs({ workspaceId, uid: request.auth.uid });
});

/** Any dev (lead_dev or developer): saves workspace-scoped roleModels and shareWithWorkspace flag. */
export const saveMyWorkspaceAiPrefs = onCall(opts, async (request) => {
  const { workspaceId, roleModels, shareWithWorkspace } = request.data || {};
  await requireMember(request, workspaceId, TECH_ROLES);
  const prefs = await saveMemberAiPrefs({
    workspaceId,
    uid: request.auth.uid,
    roleModels,
    shareWithWorkspace,
  });
  return { ok: true, prefs };
});

/** Any dev (lead_dev or developer): encrypts (AES-256-GCM) and stores a workspace-scoped BYOK API key in server-only aiKeyVault. */
export const saveMyWorkspaceApiKey = onCall({ ...opts, secrets: [BYOK_ENCRYPTION_KEY] }, async (request) => {
  const { workspaceId, provider, apiKey } = request.data || {};
  await requireMember(request, workspaceId, TECH_ROLES);
  const cleanProvider = String(provider || '').toLowerCase().trim();
  if (!VAULT_PROVIDERS.includes(cleanProvider)) {
    throw new HttpsError('invalid-argument', `Unsupported provider "${provider}"`);
  }
  const cleanKey = String(apiKey || '').trim();
  if (cleanKey.length < 8 || cleanKey.length > 512) {
    throw new HttpsError('invalid-argument', 'API key length must be between 8 and 512 characters');
  }
  const encryptionKey = BYOK_ENCRYPTION_KEY.value();
  if (!encryptionKey || encryptionKey === 'unset' || encryptionKey === 'disabled') {
    throw new HttpsError('failed-precondition', 'Server BYOK encryption key is not configured');
  }
  const result = await saveMemberApiKey({
    workspaceId,
    uid: request.auth.uid,
    provider: cleanProvider,
    apiKey: cleanKey,
    encryptionKey,
  });
  return { ok: true, ...result };
});

/** Any dev (lead_dev or developer): deletes a workspace-scoped BYOK API key from aiKeyVault and memberAiPrefs. */
export const deleteMyWorkspaceApiKey = onCall(opts, async (request) => {
  const { workspaceId, provider } = request.data || {};
  await requireMember(request, workspaceId, TECH_ROLES);
  const cleanProvider = String(provider || '').toLowerCase().trim();
  if (!VAULT_PROVIDERS.includes(cleanProvider)) {
    throw new HttpsError('invalid-argument', `Unsupported provider "${provider}"`);
  }
  const result = await deleteMemberApiKey({
    workspaceId,
    uid: request.auth.uid,
    provider: cleanProvider,
  });
  return { ok: true, ...result };
});

/** Any dev (lead_dev or developer): returns monthly managed AI quota usage and reset timestamp for the workspace. */
export const getWorkspaceAiQuota = onCall(opts, async (request) => {
  const { workspaceId } = request.data || {};
  const { ws } = await requireMember(request, workspaceId, TECH_ROLES);
  const plan = await resolveWorkspacePlan({ workspaceId, ws });
  const quotaOverride = typeof ws?.aiConfig?.quotaOverride === 'number' ? ws.aiConfig.quotaOverride : null;
  const status = await getWorkspaceAiQuotaStatus({ workspaceId, plan, quotaOverride });
  return {
    ...status,
    paidModelsEnabled: Boolean(ws?.aiConfig?.paidModelsEnabled),
  };
});

/** Any dev (lead_dev or developer): submits a paid-model access request to Super Admin. */
export const requestPaidModels = onCall(opts, async (request) => {
  const { workspaceId, contactInfo = '', notes = '' } = request.data || {};
  const { ws, role, userData } = await requireMember(request, workspaceId, TECH_ROLES);
  const cleanContact = String(contactInfo || '').trim().slice(0, 160);
  const cleanNotes = String(notes || '').trim().slice(0, 1000);
  if (!cleanContact) {
    throw new HttpsError('invalid-argument', 'Please provide contact information (email or WhatsApp)');
  }
  const actorName = resolveActorName(request, ws, userData);
  const docRef = await db.collection('paidModelRequests').add({
    workspaceId,
    workspaceName: ws?.name || workspaceId,
    requesterUid: request.auth.uid,
    requesterName: actorName,
    requesterRole: role,
    contactInfo: cleanContact,
    notes: cleanNotes,
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, requestId: docRef.id };
});

/**
 * Public (signed-in or anonymous) Crypto Contribution & Support log. Stores a `pending` record for Super Admin review;
 * it never changes a plan by itself. Throttled per uid / hashed IP.
 */
export const submitCryptoContribution = onCall(opts, (request) => recordCryptoContribution({ request, firestore: db }));

/** Free 30-Day Pilot survey ($0 while testing). Captures the applicant's `interestedTier` (default 'solo'). */
export const joinPilotWaitlist = onCall(opts, (request) => recordPilotWaitlist({ request, firestore: db }));
