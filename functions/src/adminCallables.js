import crypto from 'node:crypto';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, db } from './admin.js';
import { SUPER_ADMIN_UID } from './adminAuth.js';
import { writeAuditLog } from './audit.js';
import { listCryptoContributions, setCryptoContributionStatus } from './contributions.js';
import { releaseRepoLock, wipeWorkspaceFeed } from './repoLock.js';
import { getMasterRepo, masterRepoFields } from './shared/master-repo.js';
import { ALL_ROLES, MAX_LEAD_DEVS, countLeadDevs } from './shared/roles.js';
import {
  ACCOUNT_STATUSES,
  PLAN_IDS,
  getMaxLeadDevs,
  getMonthlyAiQuota,
  normalizeAccountStatus,
  normalizePlan,
  resolveEffectivePlan,
} from './shared/plans.js';
import { AI_SECRETS, BYOK_ENCRYPTION_KEY } from './config.js';
import { getCouncilDefaults } from './pipeline.js';
import { VAULT_PROVIDERS } from './ai/keyVault.js';
import { pingProviderModel } from './ai/modelRouter.js';
import {
  RECOMMENDED_PAID_STAGE_MODELS,
  RECOMMENDED_STAGE_MODELS,
  deletePlatformApiKey,
  getDecryptedPlatformKeys,
  getGlobalPaidStageModels,
  getGlobalStageModels,
  getPlatformKeyMetadata,
  saveGlobalStageModels,
  savePlatformApiKey,
} from './ai/platformConfig.js';
import { currentMonthKey } from './ai/quotas.js';

/** Super Admin support tooling: the plan's Lead Dev limit, never below the legacy cap of MAX_LEAD_DEVS. */
function supportLeadDevLimit(ws) {
  return Math.max(MAX_LEAD_DEVS, getMaxLeadDevs(ws?.plan));
}

const SHORT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateAdminInviteCode() {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) out += SHORT_CODE_ALPHABET[bytes[i] % SHORT_CODE_ALPHABET.length];
  return out;
}

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const opts = { maxInstances: 10, enforceAppCheck: false };

function toMillis(v) {
  if (!v) return null;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  const parsed = Date.parse(String(v));
  return Number.isFinite(parsed) ? parsed : null;
}

export function requireSuperAdmin(request) {
  if (!request?.auth || request.auth.token?.admin !== true) {
    throw new HttpsError('permission-denied', 'Super Admin privileges required');
  }
}

async function listAllAuthUsers(maxTotal = 1000) {
  const out = [];
  let pageToken;
  try {
    do {
      const res = await adminAuth.listUsers(Math.min(1000, maxTotal - out.length), pageToken);
      out.push(...res.users);
      pageToken = res.pageToken;
    } while (pageToken && out.length < maxTotal);
  } catch {
    // Fallback if Auth listing is unavailable in local unit test
  }
  return out;
}

export const adminGetDashboard = onCall(opts, async (request) => {
  requireSuperAdmin(request);

  const [usersSnap, wsSnap, authUsers] = await Promise.all([
    db.collection('users').limit(1000).get(),
    db.collection('workspaces').limit(1000).get(),
    listAllAuthUsers(1000),
  ]);

  const firestoreUsers = new Map();
  for (const docSnap of usersSnap.docs) {
    if (docSnap.id === SUPER_ADMIN_UID) continue;
    firestoreUsers.set(docSnap.id, { id: docSnap.id, ...docSnap.data() });
  }

  const authMap = new Map();
  for (const au of authUsers) {
    if (au.uid === SUPER_ADMIN_UID) continue;
    authMap.set(au.uid, au);
  }

  const allUserIds = new Set([...firestoreUsers.keys(), ...authMap.keys()]);

  const wsDocs = wsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  for (const ws of wsDocs) {
    for (const memberUid of Object.keys(ws.members || {})) {
      if (memberUid !== SUPER_ADMIN_UID) allUserIds.add(memberUid);
    }
  }

  // Count feed updates & change requests across workspaces in parallel
  const countsByWs = await Promise.all(
    wsDocs.map(async (ws) => {
      const wsRef = db.doc(`workspaces/${ws.id}`);
      const [updatesCountSnap, ticketsCountSnap, milestonesCountSnap] = await Promise.all([
        wsRef.collection('updates').count().get(),
        wsRef.collection('tickets').count().get(),
        wsRef.collection('milestones').count().get(),
      ]);
      return {
        wsId: ws.id,
        eventCount: updatesCountSnap.data().count || 0,
        ticketCount: ticketsCountSnap.data().count || 0,
        milestoneCount: milestonesCountSnap.data().count || 0,
      };
    }),
  );
  const countMap = new Map(countsByWs.map((c) => [c.wsId, c]));

  let totalUpdates = 0;
  let totalChangeRequests = 0;
  for (const c of countsByWs) {
    totalUpdates += c.eventCount;
    totalChangeRequests += c.ticketCount;
  }

  const workspaces = wsDocs
    .map((ws) => {
      const memberEntries = Object.entries(ws.members || {});
      const ownerCount = memberEntries.filter(([, r]) => r === 'owner').length;
      const leadDevCount = memberEntries.filter(([, r]) => r === 'lead_dev').length;
      const ownerUid = ws.ownerId || memberEntries.find(([, r]) => r === 'owner')?.[0] || null;
      const ownerDoc = ownerUid ? firestoreUsers.get(ownerUid) : null;
      const ownerAuth = ownerUid ? authMap.get(ownerUid) : null;
      const ownerProfile = ownerUid ? ws.profiles?.[ownerUid] : null;
      const counts = countMap.get(ws.id) || { eventCount: 0, ticketCount: 0, milestoneCount: 0 };

      return {
        id: ws.id,
        name: ws.name || 'Untitled Workspace',
        tagline: ws.businessProfile?.tagline || '',
        plan: resolveEffectivePlan(ws.plan, ownerDoc?.plan),
        ownerId: ownerUid,
        ownerName: ownerProfile?.name || ownerDoc?.displayName || ownerAuth?.displayName || 'Unassigned',
        ownerEmail: ownerProfile?.email || ownerDoc?.email || ownerAuth?.email || null,
        ownerCount,
        leadDevCount,
        memberCount: memberEntries.length,
        members: memberEntries.map(([uid, role]) => {
          const fsUser = firestoreUsers.get(uid);
          const au = authMap.get(uid);
          return {
            uid,
            role,
            name: ws.profiles?.[uid]?.name || fsUser?.displayName || au?.displayName || uid,
            email: ws.profiles?.[uid]?.email || fsUser?.email || au?.email || null,
          };
        }),
        masterRepo: ws.masterRepoFullName || ws.github?.selectedRepo?.fullName || null,
        masterRepoId: ws.masterRepoId ?? ws.github?.selectedRepo?.id ?? null,
        githubInstallationId: ws.githubInstallationId ?? ws.github?.installationId ?? null,
        githubStatus: ws.github?.status || ws.githubStatus || (ws.masterRepoId ? 'connected' : 'disconnected'),
        isPrivateRepo: Boolean(ws.masterRepoPrivate ?? ws.github?.selectedRepo?.private),
        eventCount: counts.eventCount,
        ticketCount: counts.ticketCount,
        milestoneCount: counts.milestoneCount,
        createdAt: toMillis(ws.createdAt),
      };
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const users = [...allUserIds]
    .map((uid) => {
      const fsUser = firestoreUsers.get(uid);
      const au = authMap.get(uid);
      const userWorkspaces = wsDocs.filter((w) => w.members?.[uid]);
      const fallbackProfile = userWorkspaces[0]?.profiles?.[uid];
      const plan = normalizePlan(fsUser?.plan);
      const status = normalizeAccountStatus(fsUser?.status);
      return {
        uid,
        displayName:
          fsUser?.displayName ||
          au?.displayName ||
          fallbackProfile?.name ||
          (au?.isAnonymous ? 'Guest User' : 'User'),
        email: fsUser?.email || au?.email || fallbackProfile?.email || null,
        photoURL: fsUser?.photoURL || au?.photoURL || null,
        plan,
        status,
        githubInstallationId: fsUser?.githubInstallationId ?? null,
        githubAccountLogin: fsUser?.githubAccountLogin ?? null,
        workspaceCount: userWorkspaces.length,
        workspaces: userWorkspaces.map((w) => ({ id: w.id, name: w.name, role: w.members[uid] })),
        createdAt: toMillis(fsUser?.createdAt) || toMillis(au?.metadata?.creationTime),
        lastLoginAt: toMillis(fsUser?.lastLoginAt) || toMillis(au?.metadata?.lastSignInTime),
      };
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const planBreakdown = Object.fromEntries(PLAN_IDS.map((p) => [p, 0]));
  let activeUsers = 0;
  let suspendedUsers = 0;
  for (const u of users) {
    planBreakdown[u.plan] = (planBreakdown[u.plan] || 0) + 1;
    if (u.status === 'suspended') suspendedUsers++;
    else activeUsers++;
  }

  return {
    stats: {
      totalUsers: users.length,
      activeUsers,
      suspendedUsers,
      planBreakdown,
      totalWorkspaces: workspaces.length,
      totalUpdates,
      totalChangeRequests,
    },
    users,
    workspaces,
  };
});

export const adminSetUserPlan = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { uid, plan } = request.data || {};
  if (typeof uid !== 'string' || !ID.test(uid) || uid === SUPER_ADMIN_UID) {
    throw new HttpsError('invalid-argument', 'Invalid target user');
  }
  if (!PLAN_IDS.includes(plan)) {
    throw new HttpsError('invalid-argument', 'Invalid subscription plan');
  }

  const userRef = db.doc(`users/${uid}`);
  await userRef.set({ plan, updatedAt: FieldValue.serverTimestamp() }, { merge: true });

  // Propagate plan to workspaces owned by this user (or created by them without an owner yet)
  const ownedSnap = await db.collection('workspaces').where('ownerId', '==', uid).get();
  const batch = db.batch();
  ownedSnap.docs.forEach((d) => batch.update(d.ref, { plan }));

  const userSnap = await userRef.get();
  const wsIds = (userSnap.data()?.workspaceIds || []).slice(0, 50);
  for (const wsId of wsIds) {
    const wsRef = db.doc(`workspaces/${wsId}`);
    const s = await wsRef.get();
    if (s.exists && !s.data()?.ownerId && s.data()?.members?.[uid] === 'lead_dev') {
      batch.update(wsRef, { plan });
    }
  }
  await batch.commit();
  return { ok: true, uid, plan };
});

export const adminSetUserStatus = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { uid, status } = request.data || {};
  if (typeof uid !== 'string' || !ID.test(uid) || uid === SUPER_ADMIN_UID) {
    throw new HttpsError('invalid-argument', 'Invalid target user');
  }
  if (!ACCOUNT_STATUSES.includes(status)) {
    throw new HttpsError('invalid-argument', 'Invalid account status');
  }

  await db.doc(`users/${uid}`).set({ status, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  if (status === 'suspended') {
    await adminAuth.revokeRefreshTokens(uid).catch(() => {});
  }
  return { ok: true, uid, status };
});

export const adminDeleteUser = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { uid } = request.data || {};
  if (typeof uid !== 'string' || !ID.test(uid) || uid === SUPER_ADMIN_UID) {
    throw new HttpsError('invalid-argument', 'Invalid target user');
  }

  // Clean user membership across workspaces
  const userSnap = await db.doc(`users/${uid}`).get();
  const wsIds = new Set(userSnap.data()?.workspaceIds || []);
  const allWsSnap = await db.collection('workspaces').where(`members.${uid}`, 'in', ['owner', 'lead_dev', 'developer', 'team_member', 'investor']).get().catch(() => ({ docs: [] }));
  allWsSnap.docs.forEach((d) => wsIds.add(d.id));

  for (const wsId of wsIds) {
    const wsRef = db.doc(`workspaces/${wsId}`);
    const wsSnap = await wsRef.get();
    if (!wsSnap.exists) continue;
    const wsData = wsSnap.data();
    const remainingMembers = { ...(wsData.members || {}) };
    delete remainingMembers[uid];
    const nextOwner =
      wsData.ownerId === uid
        ? Object.entries(remainingMembers).find(([, r]) => r === 'owner')?.[0] || null
        : wsData.ownerId;

    const batch = db.batch();
    batch.update(wsRef, {
      [`members.${uid}`]: FieldValue.delete(),
      [`profiles.${uid}`]: FieldValue.delete(),
      ownerId: nextOwner,
    });
    batch.delete(wsRef.collection('members').doc(uid));
    await batch.commit().catch(() => {});
  }

  await db.doc(`users/${uid}`).delete().catch(() => {});
  await adminAuth.deleteUser(uid).catch((err) => {
    if (err?.code !== 'auth/user-not-found') throw err;
  });

  return { ok: true, uid };
});

export const adminDeleteWorkspace = onCall({ ...opts, timeoutSeconds: 120 }, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }

  const wsRef = db.doc(`workspaces/${workspaceId}`);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists) {
    throw new HttpsError('not-found', 'Workspace not found');
  }
  const ws = wsSnap.data();
  const masterRepo = getMasterRepo(ws);

  // Release master repo lock (both repoLocks and legacy repoLinks), invites, and user workspaceIds
  const cleanupBatch = db.batch();
  if (masterRepo?.id) {
    cleanupBatch.delete(db.doc(`repoLocks/${masterRepo.id}`));
    cleanupBatch.delete(db.doc(`repoLinks/${masterRepo.id}`));
  }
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

  // Recursively delete workspace document and all nested subcollections
  await db.recursiveDelete(wsRef);
  return { ok: true, workspaceId };
});

export const adminGetAuditLogs = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId = null, action = null, limitCount = 200 } = request.data || {};
  const maxLogs = Math.min(500, Math.max(10, Number(limitCount) || 200));

  let wsDocs = [];
  if (workspaceId && typeof workspaceId === 'string' && ID.test(workspaceId)) {
    const snap = await db.doc(`workspaces/${workspaceId}`).get();
    if (snap.exists) wsDocs = [{ id: snap.id, name: snap.data()?.name || snap.id }];
  } else {
    const wsSnap = await db.collection('workspaces').limit(200).get();
    wsDocs = wsSnap.docs.map((d) => ({ id: d.id, name: d.data()?.name || d.id }));
  }

  const perWsLimit = wsDocs.length === 1 ? maxLogs : 50;
  const batches = await Promise.all(
    wsDocs.map(async (ws) => {
      const snap = await db
        .collection(`workspaces/${ws.id}/auditLogs`)
        .orderBy('createdAt', 'desc')
        .limit(perWsLimit)
        .get();
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          workspaceId: ws.id,
          workspaceName: ws.name,
          action: data.action || 'unknown',
          actorUid: data.actorUid || null,
          actorName: data.actorName || 'Unknown',
          actorRole: data.actorRole || 'unknown',
          targetType: data.targetType || null,
          targetId: data.targetId || null,
          summary: data.summary || '',
          createdAt: toMillis(data.createdAt),
        };
      });
    }),
  );

  let logs = batches.flat();
  if (action && typeof action === 'string' && action !== 'all') {
    logs = logs.filter((l) => l.action === action);
  }
  logs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  return { logs: logs.slice(0, maxLogs) };
});

// ---- Super-Admin Support & Workspace Control Center Callables ---------------------------------

export const adminAddWorkspaceMember = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId, email, role } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new HttpsError('invalid-argument', 'Enter a valid user email address');
  }
  if (!ALL_ROLES.includes(role)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace role');
  }

  // Look up user in Firebase Auth first, then fallback to Firestore users collection
  let authUser = null;
  try {
    authUser = await adminAuth.getUserByEmail(cleanEmail);
  } catch (err) {
    if (err?.code !== 'auth/user-not-found') throw new HttpsError('internal', err.message || 'Auth lookup failed');
  }

  let uid = authUser?.uid || null;
  let userDocData = null;
  if (uid) {
    const uSnap = await db.doc(`users/${uid}`).get();
    if (uSnap.exists) userDocData = uSnap.data();
  } else {
    const byEmail = await db.collection('users').where('email', '==', cleanEmail).limit(1).get();
    if (!byEmail.empty) {
      uid = byEmail.docs[0].id;
      userDocData = byEmail.docs[0].data();
    }
  }

  if (!uid) {
    throw new HttpsError('not-found', `No DevBrief user found with email ${cleanEmail}. Ask them to sign in once first.`);
  }

  const displayName = (userDocData?.displayName || authUser?.displayName || cleanEmail.split('@')[0] || 'Member').slice(0, 100);
  const wsRef = db.doc(`workspaces/${workspaceId}`);

  await db.runTransaction(async (tx) => {
    const wsSnap = await tx.get(wsRef);
    if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace not found');
    const ws = wsSnap.data();
    const currentRole = ws.members?.[uid];
    if (role === 'lead_dev' && currentRole !== 'lead_dev' && countLeadDevs(ws.members) >= supportLeadDevLimit(ws)) {
      throw new HttpsError('failed-precondition', `This workspace already has the maximum of ${supportLeadDevLimit(ws)} Lead Developers.`);
    }
    const patch = {
      [`members.${uid}`]: role,
      [`profiles.${uid}`]: {
        name: ws.profiles?.[uid]?.name || displayName,
        title: ws.profiles?.[uid]?.title || '',
        whatsapp: ws.profiles?.[uid]?.whatsapp || '',
        email: cleanEmail,
      },
      memberIds: FieldValue.arrayUnion(uid),
    };
    if (role === 'owner' && !ws.ownerId) patch.ownerId = uid;
    tx.update(wsRef, patch);
    tx.set(
      wsRef.collection('members').doc(uid),
      { role, displayName, email: cleanEmail, joinedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    tx.set(
      db.doc(`users/${uid}`),
      {
        workspaceIds: FieldValue.arrayUnion(workspaceId),
        displayName,
        email: cleanEmail,
        ...(!userDocData ? { plan: 'free', status: 'active', createdAt: FieldValue.serverTimestamp() } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  await writeAuditLog(workspaceId, {
    action: 'member.role_changed',
    actorUid: request.auth.uid,
    actorName: 'Super Admin',
    actorRole: 'super_admin',
    targetType: 'member',
    targetId: uid,
    summary: `Super Admin added ${displayName} (${cleanEmail}) directly as ${role}`,
  });

  return { ok: true, uid, displayName, email: cleanEmail, role };
});

export const adminUpdateMemberRole = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId, targetUid, newRole } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }
  if (typeof targetUid !== 'string' || !ID.test(targetUid)) {
    throw new HttpsError('invalid-argument', 'Invalid target user ID');
  }
  if (!ALL_ROLES.includes(newRole)) {
    throw new HttpsError('invalid-argument', 'Invalid role');
  }

  const wsRef = db.doc(`workspaces/${workspaceId}`);
  let previousRole = null;
  let targetName = targetUid;

  await db.runTransaction(async (tx) => {
    const wsSnap = await tx.get(wsRef);
    if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace not found');
    const ws = wsSnap.data();
    previousRole = ws.members?.[targetUid] || null;
    if (!previousRole) throw new HttpsError('not-found', 'Member not found in this workspace');
    if (newRole === 'lead_dev' && previousRole !== 'lead_dev' && countLeadDevs(ws.members) >= supportLeadDevLimit(ws)) {
      throw new HttpsError('failed-precondition', `A workspace can have at most ${supportLeadDevLimit(ws)} Lead Developers.`);
    }
    targetName = ws.profiles?.[targetUid]?.name || targetUid;
    const patch = { [`members.${targetUid}`]: newRole };
    if (newRole === 'owner' && !ws.ownerId) patch.ownerId = targetUid;
    tx.update(wsRef, patch);
    tx.set(wsRef.collection('members').doc(targetUid), { role: newRole }, { merge: true });
  });

  await writeAuditLog(workspaceId, {
    action: 'member.role_changed',
    actorUid: request.auth.uid,
    actorName: 'Super Admin',
    actorRole: 'super_admin',
    targetType: 'member',
    targetId: targetUid,
    summary: `Super Admin changed ${targetName}'s role from ${previousRole} to ${newRole}`,
  });

  return { ok: true, targetUid, newRole };
});

export const adminRemoveWorkspaceMember = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId, targetUid } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }
  if (typeof targetUid !== 'string' || !ID.test(targetUid)) {
    throw new HttpsError('invalid-argument', 'Invalid target user ID');
  }

  const wsRef = db.doc(`workspaces/${workspaceId}`);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace not found');
  const ws = wsSnap.data();
  if (!ws.members?.[targetUid]) throw new HttpsError('not-found', 'Member not found in this workspace');

  const targetName = ws.profiles?.[targetUid]?.name || targetUid;
  const targetRole = ws.members[targetUid];

  const batch = db.batch();
  const wsPatch = {
    [`members.${targetUid}`]: FieldValue.delete(),
    [`profiles.${targetUid}`]: FieldValue.delete(),
    memberIds: FieldValue.arrayRemove(targetUid),
  };
  if (ws.ownerId === targetUid) {
    const nextOwner = Object.entries(ws.members || {}).find(([u, r]) => u !== targetUid && r === 'owner')?.[0] || null;
    wsPatch.ownerId = nextOwner;
  }
  batch.update(wsRef, wsPatch);
  batch.delete(wsRef.collection('members').doc(targetUid));
  batch.set(db.doc(`users/${targetUid}`), { workspaceIds: FieldValue.arrayRemove(workspaceId) }, { merge: true });
  await batch.commit();

  await writeAuditLog(workspaceId, {
    action: 'member.removed',
    actorUid: request.auth.uid,
    actorName: 'Super Admin',
    actorRole: 'super_admin',
    targetType: 'member',
    targetId: targetUid,
    summary: `Super Admin removed ${targetName} (${targetRole}) from workspace`,
  });

  return { ok: true, targetUid };
});

export const adminManageInvites = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId, action, role, inviteCode } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }

  const wsSnap = await db.doc(`workspaces/${workspaceId}`).get();
  if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace not found');
  const wsName = wsSnap.data()?.name || workspaceId;

  if (action === 'list') {
    const snap = await db.collection('invites').where('workspaceId', '==', workspaceId).get();
    const invites = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          code: d.id,
          role: data.role || 'team_member',
          createdBy: data.createdBy || null,
          usedBy: data.usedBy || null,
          createdAt: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return { invites };
  }

  if (action === 'create') {
    if (!ALL_ROLES.includes(role)) {
      throw new HttpsError('invalid-argument', 'Invalid invite role');
    }
    const code = generateAdminInviteCode();
    await db.doc(`invites/${code}`).set({
      code,
      workspaceId,
      workspaceName: wsName,
      role,
      createdBy: request.auth.uid,
      usedBy: null,
      createdAt: FieldValue.serverTimestamp(),
    });
    await writeAuditLog(workspaceId, {
      action: 'member.invited',
      actorUid: request.auth.uid,
      actorName: 'Super Admin',
      actorRole: 'super_admin',
      targetType: 'invite',
      targetId: code,
      summary: `Super Admin generated ${role} invite code (${code})`,
    });
    return { ok: true, invite: { code, role, usedBy: null, createdAt: Date.now() } };
  }

  if (action === 'revoke') {
    const cleanCode = String(inviteCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
      throw new HttpsError('invalid-argument', 'Invalid invite code');
    }
    const invRef = db.doc(`invites/${cleanCode}`);
    const invSnap = await invRef.get();
    if (!invSnap.exists || invSnap.data()?.workspaceId !== workspaceId) {
      throw new HttpsError('not-found', 'Invite code not found for this workspace');
    }
    await invRef.delete();
    await writeAuditLog(workspaceId, {
      action: 'member.invited',
      actorUid: request.auth.uid,
      actorName: 'Super Admin',
      actorRole: 'super_admin',
      targetType: 'invite',
      targetId: cleanCode,
      summary: `Super Admin revoked invite code (${cleanCode})`,
    });
    return { ok: true, code: cleanCode };
  }

  throw new HttpsError('invalid-argument', 'Unsupported invite action (use list, create, or revoke)');
});

export const adminSetWorkspacePlan = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId, plan } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }
  if (!PLAN_IDS.includes(plan)) {
    throw new HttpsError('invalid-argument', 'Invalid subscription plan');
  }

  const wsRef = db.doc(`workspaces/${workspaceId}`);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace not found');
  const prevPlan = wsSnap.data()?.plan || 'free';

  await wsRef.update({ plan, updatedAt: FieldValue.serverTimestamp() });

  await writeAuditLog(workspaceId, {
    action: 'workspace.plan_changed',
    actorUid: request.auth.uid,
    actorName: 'Super Admin',
    actorRole: 'super_admin',
    targetType: 'workspace',
    targetId: workspaceId,
    summary: `Super Admin changed workspace plan from ${prevPlan} to ${plan}`,
  });

  return { ok: true, workspaceId, plan };
});

export const adminResetWorkspaceGithub = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId, clearFeed = true } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }

  const wsRef = db.doc(`workspaces/${workspaceId}`);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace not found');
  const ws = wsSnap.data();
  const prevMaster = getMasterRepo(ws);

  if (prevMaster?.id) {
    await releaseRepoLock(prevMaster.id, workspaceId);
  }
  await wsRef.update({
    github: null,
    githubStatus: 'disconnected',
    ...masterRepoFields(null, null),
  });
  let wiped = false;
  if (clearFeed !== false) {
    await wipeWorkspaceFeed(workspaceId);
    wiped = true;
  }

  await writeAuditLog(workspaceId, {
    action: 'repo.disconnected',
    actorUid: request.auth.uid,
    actorName: 'Super Admin',
    actorRole: 'super_admin',
    targetType: 'repository',
    targetId: String(prevMaster?.id || 'none'),
    summary: `Super Admin force-disconnected ${prevMaster?.fullName || 'GitHub'} and released repo lock${wiped ? ' (feed cleared)' : ' (feed kept)'}`,
  });

  return { ok: true, workspaceId, releasedRepoId: prevMaster?.id || null, wiped };
});

export const adminLookupUser = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const needle = String(request.data?.query || '').trim().toLowerCase();
  if (!needle) return { users: [] };

  const [usersSnap, wsSnap, authUsers] = await Promise.all([
    db.collection('users').limit(1000).get(),
    db.collection('workspaces').limit(1000).get(),
    listAllAuthUsers(1000),
  ]);

  const wsDocs = wsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const fsMap = new Map(usersSnap.docs.map((d) => [d.id, d.data()]));
  const authMap = new Map(authUsers.map((u) => [u.uid, u]));
  const allUids = new Set([...fsMap.keys(), ...authMap.keys()]);

  const matches = [];
  for (const uid of allUids) {
    if (uid === SUPER_ADMIN_UID) continue;
    const fsUser = fsMap.get(uid);
    const au = authMap.get(uid);
    const userWorkspaces = wsDocs
      .filter((w) => w.members?.[uid])
      .map((w) => ({ id: w.id, name: w.name || w.id, role: w.members[uid] }));
    const displayName = fsUser?.displayName || au?.displayName || userWorkspaces[0]?.name || 'User';
    const email = fsUser?.email || au?.email || null;
    if (
      uid.toLowerCase().includes(needle) ||
      String(displayName).toLowerCase().includes(needle) ||
      String(email || '').toLowerCase().includes(needle)
    ) {
      matches.push({
        uid,
        displayName,
        email,
        plan: normalizePlan(fsUser?.plan),
        status: normalizeAccountStatus(fsUser?.status),
        githubInstallationId: fsUser?.githubInstallationId ?? null,
        githubAccountLogin: fsUser?.githubAccountLogin ?? null,
        workspaces: userWorkspaces,
      });
    }
  }

  return { users: matches.slice(0, 50) };
});

export const adminClearUserGithubInstall = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { targetUid } = request.data || {};
  if (typeof targetUid !== 'string' || !ID.test(targetUid) || targetUid === SUPER_ADMIN_UID) {
    throw new HttpsError('invalid-argument', 'Invalid target user ID');
  }

  const userRef = db.doc(`users/${targetUid}`);
  const userSnap = await userRef.get();
  const prevInstallId = userSnap.exists ? userSnap.data()?.githubInstallationId ?? null : null;
  const displayName = userSnap.exists ? userSnap.data()?.displayName || targetUid : targetUid;

  await userRef.set(
    {
      githubInstallationId: null,
      githubAccountLogin: null,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  // Best-effort audit entry in workspaces where this user is a lead_dev
  const wsIds = Array.isArray(userSnap.data()?.workspaceIds) ? userSnap.data().workspaceIds.slice(0, 10) : [];
  await Promise.all(
    wsIds.map((wsId) =>
      writeAuditLog(wsId, {
        action: 'repo.disconnected',
        actorUid: request.auth.uid,
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'member',
        targetId: targetUid,
        summary: `Super Admin cleared saved GitHub installation (${prevInstallId ?? 'none'}) for ${displayName}`,
      }),
    ),
  );

  return { ok: true, targetUid, clearedInstallationId: prevInstallId };
});

// =================================================================================================
// Super-Admin AI Control Center Callables
// =================================================================================================

function buildEnvPlatformKeysMap() {
  const d = getCouncilDefaults();
  return {
    openrouter: d.openrouterApiKey,
    opencode: d.opencodeApiKey,
    gemini: d.geminiApiKey,
    deepseek: d.deepseekApiKey,
    openai: d.openaiApiKey,
    anthropic: d.anthropicApiKey,
  };
}

/** Super Admin: returns masked platform keys (admin_vault | env_secret | not_set), live stage models, and recommended defaults. */
export const adminGetPlatformAiConfig = onCall({ ...opts, secrets: AI_SECRETS }, async (request) => {
  requireSuperAdmin(request);
  const envKeys = buildEnvPlatformKeysMap();
  const [keys, stageModels, paidStageModels] = await Promise.all([
    getPlatformKeyMetadata({ envKeys }),
    getGlobalStageModels({ bypassCache: true }),
    getGlobalPaidStageModels({ bypassCache: true }),
  ]);
  return {
    ok: true,
    keys,
    stageModels,
    paidStageModels,
    recommendedStageModels: RECOMMENDED_STAGE_MODELS,
    recommendedPaidStageModels: RECOMMENDED_PAID_STAGE_MODELS,
  };
});

/** Super Admin: encrypts (AES-256-GCM) and stores a platform-wide API key in server-only platformAiVault/keys. */
export const adminSavePlatformApiKey = onCall({ ...opts, secrets: [BYOK_ENCRYPTION_KEY] }, async (request) => {
  requireSuperAdmin(request);
  const { provider, apiKey } = request.data || {};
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
    throw new HttpsError('failed-precondition', 'Server BYOK_ENCRYPTION_KEY is not configured');
  }
  const saved = await savePlatformApiKey({ provider: cleanProvider, apiKey: cleanKey, encryptionKey });
  return { ok: true, ...saved };
});

/** Super Admin: deletes a platform-wide API key from platformAiVault/keys. */
export const adminDeletePlatformApiKey = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { provider } = request.data || {};
  const cleanProvider = String(provider || '').toLowerCase().trim();
  if (!VAULT_PROVIDERS.includes(cleanProvider)) {
    throw new HttpsError('invalid-argument', `Unsupported provider "${provider}"`);
  }
  const res = await deletePlatformApiKey({ provider: cleanProvider });
  return { ok: true, ...res };
});

/** Super Admin: executes a live minimal completion ping (max_tokens: 16, 15s timeout) against a platform provider/model. */
export const adminTestPlatformProvider = onCall(
  { ...opts, secrets: AI_SECRETS, timeoutSeconds: 30 },
  async (request) => {
    requireSuperAdmin(request);
    const { provider, model = '' } = request.data || {};
    const cleanProvider = String(provider || '').toLowerCase().trim();
    if (!VAULT_PROVIDERS.includes(cleanProvider)) {
      throw new HttpsError('invalid-argument', `Unsupported provider "${provider}"`);
    }
    const defaults = getCouncilDefaults();
    const vaultKeys = await getDecryptedPlatformKeys({
      encryptionKey: defaults.byokEncryptionKey,
      bypassCache: true,
    });
    const envKeys = buildEnvPlatformKeysMap();
    const apiKey = vaultKeys[cleanProvider] || envKeys[cleanProvider] || '';
    const testModel =
      String(model || '').trim() ||
      (cleanProvider === 'openrouter' ? 'nvidia/nemotron-3.5-lightning:free' : '');
    return pingProviderModel({
      provider: cleanProvider,
      model: testModel,
      apiKey,
      timeoutMs: 15_000,
    });
  },
);

/** Super Admin: updates live global free-model stage chains in platformConfig/aiDefaults (no redeploy needed). */
export const adminUpdateGlobalRoleModels = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { stageModels = null, paidStageModels = null } = request.data || {};
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(stageModels) && !isObj(paidStageModels)) {
    throw new HttpsError('invalid-argument', 'Provide a stageModels (free fleet) and/or paidStageModels (paid fleet) object');
  }
  await saveGlobalStageModels({
    stageModels: isObj(stageModels) ? stageModels : null,
    paidStageModels: isObj(paidStageModels) ? paidStageModels : null,
  });
  const [savedFree, savedPaid] = await Promise.all([
    getGlobalStageModels({ bypassCache: true }),
    getGlobalPaidStageModels({ bypassCache: true }),
  ]);
  return { ok: true, stageModels: savedFree, paidStageModels: savedPaid };
});

/** Super Admin: aggregates current-month AI usage, fallback failure rates, and quota overrides across all workspaces. */
export const adminGetAiUsageOverview = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const month = currentMonthKey();
  const wsSnap = await db.collection('workspaces').limit(500).get();

  const rows = await Promise.all(
    wsSnap.docs.map(async (docSnap) => {
      const ws = docSnap.data() || {};
      const plan = normalizePlan(ws.plan);
      const quotaOverride = typeof ws.aiConfig?.quotaOverride === 'number' ? ws.aiConfig.quotaOverride : null;
      const quotaLimit = quotaOverride != null ? quotaOverride : getMonthlyAiQuota(plan);
      const usageSnap = await db.doc(`workspaces/${docSnap.id}/aiUsage/${month}`).get().catch(() => null);
      const u = usageSnap?.exists ? usageSnap.data() || {} : {};
      const paidRuns = Number(u.managedRunsUsed) || 0;
      const freeRuns = Number(u.freeFallbackRunsUsed) || 0;
      const byokRuns = Number(u.byokRunsUsed) || 0;
      const fallbackFailures = Number(u.fallbackFailures) || 0;
      const totalRuns = paidRuns + freeRuns + byokRuns;
      const fallbackRate = totalRuns > 0 ? Math.round((fallbackFailures / totalRuns) * 100) : 0;

      return {
        workspaceId: docSnap.id,
        workspaceName: ws.name || docSnap.id,
        plan,
        freeRuns,
        paidRuns,
        byokRuns,
        fallbackFailures,
        fallbackRate,
        quotaLimit,
        quotaOverride,
        paidModelsEnabled: Boolean(ws.aiConfig?.paidModelsEnabled),
      };
    }),
  );

  rows.sort((a, b) => (b.freeRuns + b.paidRuns + b.byokRuns) - (a.freeRuns + a.paidRuns + a.byokRuns));
  return { ok: true, month, workspaces: rows };
});

/** Super Admin: overrides workspace monthly quota, resets current-month usage, or toggles paidModelsEnabled. */
export const adminUpdateWorkspaceAiLimits = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { workspaceId, quotaOverride, resetUsage = false, paidModelsEnabled } = request.data || {};
  if (typeof workspaceId !== 'string' || !ID.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'Invalid workspace ID');
  }

  const wsRef = db.doc(`workspaces/${workspaceId}`);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists) throw new HttpsError('not-found', 'Workspace not found');
  const ws = wsSnap.data() || {};

  const nextAiConfig = { ...(ws.aiConfig || {}) };
  if (quotaOverride === null || quotaOverride === '') {
    delete nextAiConfig.quotaOverride;
  } else if (typeof quotaOverride === 'number' && Number.isFinite(quotaOverride) && quotaOverride >= 0) {
    nextAiConfig.quotaOverride = Math.round(quotaOverride);
  }
  if (typeof paidModelsEnabled === 'boolean') {
    nextAiConfig.paidModelsEnabled = paidModelsEnabled;
  }
  nextAiConfig.updatedAt = FieldValue.serverTimestamp();
  await wsRef.update({ aiConfig: nextAiConfig });

  if (resetUsage) {
    const month = currentMonthKey();
    await db.doc(`workspaces/${workspaceId}/aiUsage/${month}`).set(
      {
        month,
        managedRunsUsed: 0,
        freeFallbackRunsUsed: 0,
        byokRunsUsed: 0,
        fallbackFailures: 0,
        updatedAt: Date.now(),
      },
      { merge: true },
    );
  }

  await writeAuditLog(workspaceId, {
    action: 'workspace.ai_config_updated',
    actorUid: request.auth.uid,
    actorName: 'Super Admin',
    actorRole: 'super_admin',
    targetType: 'workspace',
    targetId: workspaceId,
    summary: `Super Admin updated AI limits (paidModelsEnabled=${Boolean(nextAiConfig.paidModelsEnabled)}, quotaOverride=${nextAiConfig.quotaOverride ?? 'default'}, resetUsage=${Boolean(resetUsage)})`,
  });

  return {
    ok: true,
    workspaceId,
    quotaOverride: nextAiConfig.quotaOverride ?? null,
    paidModelsEnabled: Boolean(nextAiConfig.paidModelsEnabled),
    resetUsage: Boolean(resetUsage),
  };
});

/** Super Admin: lists incoming workspace requests for paid models. */
export const adminGetPaidModelRequests = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const snap = await db.collection('paidModelRequests').orderBy('createdAt', 'desc').limit(200).get();
  const requests = snap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      ...data,
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    };
  });
  return { ok: true, requests };
});

/** Super Admin: updates a paid model request status ('pending' | 'contacted' | 'approved' | 'declined'). */
export const adminUpdatePaidModelRequestStatus = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { requestId, status } = request.data || {};
  if (typeof requestId !== 'string' || !ID.test(requestId)) {
    throw new HttpsError('invalid-argument', 'Invalid request ID');
  }
  const VALID = ['pending', 'contacted', 'approved', 'declined'];
  if (!VALID.includes(status)) {
    throw new HttpsError('invalid-argument', `Status must be one of: ${VALID.join(', ')}`);
  }
  const ref = db.doc(`paidModelRequests/${requestId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Request not found');
  await ref.update({
    status,
    updatedAt: FieldValue.serverTimestamp(),
    reviewedBy: request.auth.uid,
  });
  return { ok: true, requestId, status };
});

/** Super Admin: all Crypto Contribution & Support records, newest first. */
export const adminGetCryptoContributions = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const contributions = await listCryptoContributions({ firestore: db });
  return { ok: true, contributions };
});

/**
 * Super Admin: sets a contribution's review status ('pending' | 'verified' | 'credited').
 * Crediting is bookkeeping only — apply the upgrade with adminSetWorkspacePlan / adminUpdateWorkspaceAiLimits.
 */
export const adminUpdateCryptoContributionStatus = onCall(opts, async (request) => {
  requireSuperAdmin(request);
  const { contributionId, status } = request.data || {};
  return setCryptoContributionStatus({ firestore: db, contributionId, status, reviewerUid: request.auth.uid });
});
