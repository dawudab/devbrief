import { createSampleEvent } from '@shared/sample-events.js';
import { normalizeGithubEvent, buildUpdateDoc } from '@shared/github-events.js';
import { guardTranslations, heuristicTranslate, withSemanticCheck } from '@shared/translator-core.js';
import { buildCachedPresetSwitchPatch, snapshotActivePreset } from '@shared/presetCache.js';
import { getMasterRepo, masterRepoFields, matchesMasterRepo } from '@shared/master-repo.js';
import {
  ADMIN_ROLES,
  ALL_ROLES,
  MAX_LEAD_DEVS,
  TECH_ROLES,
  countLeadDevs,
  creatorRoleFor,
  invitableRoles,
  validateRoleAssignment,
  validateSelfRoleChange,
} from '@shared/roles.js';
import {
  PLAN_IDS,
  ACCOUNT_STATUSES,
  canAddWorkspaceMember,
  canCreateWorkspace,
  getMonthlyAiQuota,
  normalizeAccountStatus,
  normalizePlan,
  planLimitMessage,
  resolveEffectivePlan,
} from '@shared/plans.js';
import { normalizeEmail, normalizeWhatsapp } from '@/lib/contact';
import { store } from './localStore';
import { buildDemoSeed, DEMO_PERSONAS } from './demoSeed';
import { DEMO_DEV_WORKSPACE_ID } from './demoIds';
import {
  CONTRIBUTION_STATUSES,
  PILOT_PRICE_USD,
  sanitizeCryptoContribution,
  sanitizePilotWaitlist,
} from '@shared/contributions.js';
import { generateId, generateInviteCode, generateShortInviteCode } from './ids';

const PILOT_PLAN_INTERESTS = ['pilot_30_day', 'solo', 'studio', 'team', 'enterprise', 'pro', 'agency'];

const PERSONA_KEY = 'devsync:demo-persona';
const DEMO_PROFILES_KEY = 'devsync:demo-profiles';
const DEMO_AUTH_KEY = 'devsync:demo-auth-state';
const SANDBOX_KEY = 'devsync:sandbox-mode';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const byDesc = (key) => (a, b) => (b[key] || 0) - (a[key] || 0);
const byAsc = (key) => (a, b) => (a[key] || 0) - (b[key] || 0);

function readDemoProfileOverrides() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_PROFILES_KEY) || '{}');
  } catch {
    return {};
  }
}

function isSandboxSession() {
  try {
    return sessionStorage.getItem(SANDBOX_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Demo / Sandbox Mode backend: same contract as the Firestore backend, backed by localStorage.
 * Enforces the same 5-role permissions per workspace plus 3-tier subscription limits and Super Admin controls.
 */
export function createLocalBackend() {
  if (store.isEmpty()) store.reset(buildDemoSeed());

  const authListeners = new Set();

  const persona = () => {
    const base = DEMO_PERSONAS[localStorage.getItem(PERSONA_KEY) || 'owner'] || DEMO_PERSONAS.owner;
    const override = readDemoProfileOverrides()[base.uid];
    const userDoc = store.get(`users/${base.uid}`);
    return {
      ...base,
      ...(override || {}),
      plan: normalizePlan(userDoc?.plan),
      status: normalizeAccountStatus(userDoc?.status),
      isSuperAdmin: false,
      isSandbox: isSandboxSession(),
    };
  };

  const resolveAuthUser = () => {
    const authState = localStorage.getItem(DEMO_AUTH_KEY);
    if (isSandboxSession() && authState !== 'super_admin') {
      return persona();
    }
    if (authState === 'super_admin') {
      return {
        uid: 'devsync-super-admin',
        displayName: 'Super Admin',
        email: 'admin@devsync.local',
        photoURL: null,
        isAnonymous: false,
        isSuperAdmin: true,
      };
    }
    if (authState === 'user') {
      return persona();
    }
    return null;
  };

  const emitAuth = () => {
    const current = resolveAuthUser();
    authListeners.forEach((cb) => cb(current ? { ...current } : null));
  };

  const wsPath = (wsId) => `workspaces/${wsId}`;
  const memberPath = (wsId, uid) => `${wsPath(wsId)}/members/${uid}`;

  function assertSuperAdmin() {
    const u = resolveAuthUser();
    if (!u?.isSuperAdmin) {
      throw new Error('Permission denied: Super Admin privileges required');
    }
    return u;
  }

  function assertActiveAccount(uid) {
    const userDoc = store.get(`users/${uid}`);
    if (normalizeAccountStatus(userDoc?.status) === 'suspended') {
      throw new Error('Your account has been suspended');
    }
    return userDoc;
  }

  function assertMember(wsId, allowedRoles) {
    const p = persona();
    assertActiveAccount(p.uid);
    const ws = store.get(wsPath(wsId));
    const role = ws?.members?.[p.uid];
    if (!ws || !role) throw new Error('You do not have access to this workspace');
    if (allowedRoles && !allowedRoles.includes(role)) {
      throw new Error(`Permission denied: requires ${allowedRoles.join(' or ')} role`);
    }
    return { ws, role, user: p };
  }

  function effectiveWorkspacePlan(ws) {
    const ownerDoc = ws?.ownerId ? store.get(`users/${ws.ownerId}`) : null;
    return resolveEffectivePlan(ws?.plan, ownerDoc?.plan);
  }

  function log(wsId, entry) {
    const id = generateId();
    store.set(`${wsPath(wsId)}/webhookLogs/${id}`, { receivedAt: Date.now(), ...entry });
    return id;
  }

  function auditLog(wsId, { action, actorUid, actorName, actorRole, targetType, targetId, summary }) {
    const id = generateId();
    store.set(`${wsPath(wsId)}/auditLogs/${id}`, {
      action,
      actorUid: actorUid || persona().uid,
      actorName: String(actorName || persona().displayName || 'Member').slice(0, 100),
      actorRole: actorRole || 'member',
      targetType: String(targetType || 'workspace').slice(0, 40),
      targetId: String(targetId || wsId).slice(0, 128),
      summary: String(summary || action).slice(0, 500),
      createdAt: Date.now(),
    });
    return id;
  }

  function setMemberDoc(wsId, uid, patch) {
    const path = memberPath(wsId, uid);
    const current = store.get(path);
    store.set(path, { ...(current || {}), ...patch, id: undefined });
  }

  /** Wipes every feed post (with comments) and webhook log from the previous master repo. */
  function wipeFeed(wsId) {
    store.removeCollection(`${wsPath(wsId)}/updates`);
    store.removeCollection(`${wsPath(wsId)}/webhookLogs`);
  }

  function backfill(wsId, repo) {
    const now = Date.now();
    let imported = 0;
    [0, 1, 2].forEach((scenarioIdx, i) => {
      const at = new Date(now - (3 - i) * 3600_000);
      const { event, payload } = createSampleEvent(repo, scenarioIdx, at);
      const { change } = normalizeGithubEvent(event, payload);
      if (!change) return;
      change.stats.additions ??= 18 + i * 24;
      change.stats.deletions ??= 4 + i * 6;
      const deliveryId = `backfill-${repo.id}-${i}`;
      store.set(`${wsPath(wsId)}/updates/${generateId()}`, {
        ...buildUpdateDoc(change, heuristicTranslate(change), { deliveryId, observedAt: at.getTime(), publishStatus: 'draft' }),
        approvalStatus: 'pending',
        createdAt: at.getTime(),
      });
      log(wsId, {
        event,
        action: 'backfill',
        deliveryId,
        status: 'processed',
        message: `Initial sync · translated ${change.commits.length} commit(s) on ${change.branch}`,
        repo: repo.fullName,
        durationMs: 420,
      });
      imported++;
    });
    return imported;
  }

  return {
    mode: 'demo',

    enterSandboxSession(role = 'owner') {
      // Reseed when empty or when an older seed is cached in localStorage (no Developer workspace, or no shared-project
      // BYOK sample for the Lead Dev persona in Acme).
      const stale =
        !store.get(wsPath(DEMO_DEV_WORKSPACE_ID)) ||
        !store.get(`${wsPath('demo-acme')}/memberAiPrefs/${DEMO_PERSONAS.lead_dev.uid}`);
      if (store.isEmpty() || stale) store.reset(buildDemoSeed());
      localStorage.setItem(PERSONA_KEY, DEMO_PERSONAS[role] ? role : 'owner');
      localStorage.setItem(DEMO_AUTH_KEY, 'user');
      emitAuth();
    },

    setDemoPersona(role) {
      localStorage.setItem(PERSONA_KEY, DEMO_PERSONAS[role] ? role : 'owner');
      localStorage.setItem(DEMO_AUTH_KEY, 'user');
      emitAuth();
    },

    resetDemo() {
      store.reset(buildDemoSeed());
      emitAuth();
    },

    onAuthChange(cb) {
      authListeners.add(cb);
      queueMicrotask(() => {
        const current = resolveAuthUser();
        cb(current ? { ...current } : null);
      });
      return () => authListeners.delete(cb);
    },

    async signInWithGoogle() {
      await delay(200);
      localStorage.setItem(DEMO_AUTH_KEY, 'user');
      emitAuth();
    },

    async signInAsGuest(name) {
      await delay(150);
      const p = persona();
      if (name?.trim()) {
        const overrides = readDemoProfileOverrides();
        overrides[p.uid] = { displayName: name.trim() };
        localStorage.setItem(DEMO_PROFILES_KEY, JSON.stringify(overrides));
      }
      localStorage.setItem(DEMO_AUTH_KEY, 'user');
      emitAuth();
    },

    async adminLogin({ username, password }) {
      await delay(300);
      const cleanUser = String(username || '').trim();
      const cleanPass = String(password || '');
      if (!cleanUser || !cleanPass) {
        throw new Error('Enter both admin username and password');
      }
      const envUser = import.meta.env.VITE_DEV_ADMIN_USER;
      const envPass = import.meta.env.VITE_DEV_ADMIN_PASS;
      if (envUser && envPass && (cleanUser !== envUser || cleanPass !== envPass)) {
        throw new Error('Invalid admin credentials');
      }
      try {
        sessionStorage.removeItem(SANDBOX_KEY);
      } catch {
        // ignore storage errors
      }
      localStorage.setItem(DEMO_AUTH_KEY, 'super_admin');
      emitAuth();
      return { ok: true };
    },

    async signOut() {
      try {
        sessionStorage.removeItem(SANDBOX_KEY);
      } catch {
        // ignore
      }
      localStorage.setItem(DEMO_AUTH_KEY, 'signed_out');
      emitAuth();
    },

    async ensureUserAccount(user) {
      if (!user || user.isSuperAdmin) return;
      const existing = store.get(`users/${user.uid}`);
      if (!existing) {
        store.set(`users/${user.uid}`, {
          uid: user.uid,
          displayName: user.displayName || 'Member',
          email: user.email || null,
          photoURL: user.photoURL || null,
          plan: 'free',
          status: 'active',
          workspaceIds: [],
          createdAt: Date.now(),
          lastLoginAt: Date.now(),
        });
      } else {
        store.update(`users/${user.uid}`, {
          displayName: user.displayName || existing.displayName || 'Member',
          email: user.email || existing.email || null,
          lastLoginAt: Date.now(),
        });
      }
    },

    subscribeUserAccount(uid, cb) {
      return store.watch(() => {
        const doc = store.get(`users/${uid}`);
        return {
          uid,
          plan: normalizePlan(doc?.plan),
          status: normalizeAccountStatus(doc?.status),
          workspaceIds: doc?.workspaceIds || [],
          displayName: doc?.displayName || null,
          email: doc?.email || null,
          githubInstallationId: doc?.githubInstallationId ?? null,
          githubAccountLogin: doc?.githubAccountLogin ?? null,
        };
      }, cb);
    },

    async updateUserProfile(user, { displayName, title = '', whatsapp = '', email = '' }, workspaceIds = []) {
      assertActiveAccount(user.uid);
      const cleanName = (displayName || '').trim() || user.displayName || 'Member';
      const overrides = readDemoProfileOverrides();
      overrides[user.uid] = { displayName: cleanName };
      localStorage.setItem(DEMO_PROFILES_KEY, JSON.stringify(overrides));
      const profileEntry = {
        name: cleanName,
        title: (title || '').trim().slice(0, 80),
        whatsapp: normalizeWhatsapp(whatsapp),
        email: normalizeEmail(email),
      };
      if (store.get(`users/${user.uid}`)) {
        store.update(`users/${user.uid}`, {
          displayName: cleanName,
          email: normalizeEmail(email) || user.email || null,
        });
      }
      for (const wsId of workspaceIds) {
        const ws = store.get(wsPath(wsId));
        if (ws?.members?.[user.uid]) {
          store.update(wsPath(wsId), { profiles: { ...ws.profiles, [user.uid]: profileEntry } });
        }
      }
      emitAuth();
      return { displayName: cleanName };
    },

    subscribeMyWorkspaces(uid, cb) {
      return store.watch(() => {
        const userDoc = store.get(`users/${uid}`);
        if (normalizeAccountStatus(userDoc?.status) === 'suspended') return [];
        const ids = userDoc?.workspaceIds || [];
        return ids
          .map((id) => store.get(wsPath(id)))
          .filter((w) => w && w.members?.[uid])
          .map((w) => ({ id: w.id, name: w.name, role: w.members[uid] }));
      }, cb);
    },

    subscribeWorkspace(wsId, cb) {
      return store.watch(() => {
        const p = persona();
        const userDoc = store.get(`users/${p.uid}`);
        if (normalizeAccountStatus(userDoc?.status) === 'suspended') return null;
        const ws = store.get(wsPath(wsId));
        return ws && ws.members?.[p.uid] ? ws : null;
      }, cb);
    },

    async createWorkspace(user, name, creatorRole = 'owner', extras = {}) {
      const userDoc = assertActiveAccount(user.uid);
      const userPlan = normalizePlan(userDoc?.plan);
      const existingOwnedCount = store
        .list('workspaces')
        .filter((w) => w.members?.[user.uid] === 'owner' || w.members?.[user.uid] === 'lead_dev').length;
      if (!canCreateWorkspace(userPlan, existingOwnedCount)) {
        throw new Error(planLimitMessage(userPlan, 'workspaces'));
      }

      const role = creatorRoleFor(creatorRole);
      const id = `ws-${generateId().slice(0, 10)}`;
      store.set(wsPath(id), {
        name: name.trim(),
        ownerId: role === 'owner' ? user.uid : null,
        plan: userPlan,
        members: { [user.uid]: role },
        profiles: { [user.uid]: { name: user.displayName, title: '', whatsapp: '', email: '' } },
        inviteCode: generateInviteCode(),
        businessProfile: extras.businessProfile || { tagline: '', industry: '' },
        workspaceLinks: extras.workspaceLinks || { productionUrl: '', stagingUrl: '', designUrl: '' },
        deletionRequest: null,
        ticketCounter: 0,
        github: null,
        masterRepoId: null,
        masterRepoFullName: null,
        createdAt: Date.now(),
      });
      store.set(memberPath(id, user.uid), { role, displayName: user.displayName, joinedAt: Date.now(), isOnline: true, lastSeen: Date.now() });
      const ids = userDoc?.workspaceIds || [];
      store.set(`users/${user.uid}`, {
        ...(userDoc || { uid: user.uid, displayName: user.displayName, email: user.email || null, plan: 'free', status: 'active', createdAt: Date.now() }),
        workspaceIds: [...ids, id],
      });
      return id;
    },

    async updateWorkspace(wsId, patch) {
      const keys = Object.keys(patch || {});
      if (keys.every((k) => k === 'workspaceLinks')) {
        assertMember(wsId, TECH_ROLES);
      } else {
        assertMember(wsId, ['owner']);
      }
      store.update(wsPath(wsId), patch);
    },

    async getCustomAiConfig(wsId) {
      assertMember(wsId, TECH_ROLES);
      return store.get(`${wsPath(wsId)}/private/aiConfig`);
    },

    async setCustomAiConfig(wsId, config) {
      assertMember(wsId, TECH_ROLES);
      const path = `${wsPath(wsId)}/private/aiConfig`;
      if (!config) {
        store.remove(path);
        return;
      }
      store.set(path, config);
    },

    async deleteWorkspace(wsId) {
      const { ws, role } = assertMember(wsId, ['owner', 'lead_dev']);
      const hasOwner = Boolean(ws.ownerId) || Object.values(ws.members || {}).includes('owner');
      if (role === 'lead_dev' && hasOwner) {
        throw new Error('Owner approval is required to delete this project');
      }
      const prevMaster = getMasterRepo(ws);
      if (prevMaster?.id) {
        const lock = store.get(`repoLocks/${prevMaster.id}`);
        if (lock?.workspaceId === wsId) store.remove(`repoLocks/${prevMaster.id}`);
      }
      for (const uid of Object.keys(ws.members || {})) {
        const uDoc = store.get(`users/${uid}`);
        if (uDoc) {
          store.update(`users/${uid}`, { workspaceIds: (uDoc.workspaceIds || []).filter((i) => i !== wsId) });
        }
      }
      store.remove(wsPath(wsId));
    },

    async requestWorkspaceDeletion(wsId, reason, actor) {
      assertMember(wsId, TECH_ROLES);
      store.update(wsPath(wsId), {
        deletionRequest: {
          status: 'pending',
          requestedBy: { uid: actor.uid, name: actor.displayName },
          requestedAt: Date.now(),
          reason: (reason || '').trim(),
        },
      });
    },

    async resolveDeletionRequest(wsId, status) {
      assertMember(wsId, ['owner', ...TECH_ROLES]);
      store.update(wsPath(wsId), {
        deletionRequest: status === 'clear' ? null : { status, resolvedAt: Date.now() },
      });
    },

    async joinWorkspace(code) {
      const p = persona();
      const userDoc = assertActiveAccount(p.uid);
      const clean = code.trim().toUpperCase();
      const invite = store.get(`invites/${clean}`);
      if (invite) {
        const ws = store.get(wsPath(invite.workspaceId));
        if (!ws) throw new Error('Workspace no longer exists');
        if (invite.role === 'owner' && invite.usedBy && invite.usedBy !== p.uid) {
          throw new Error('This owner invite has already been claimed');
        }
        if (!ws.members?.[p.uid]) {
          const wsPlan = effectiveWorkspacePlan(ws);
          if (!canAddWorkspaceMember(wsPlan, Object.keys(ws.members || {}).length)) {
            throw new Error('This Free workspace has reached its 3-member limit (Pro — Coming Soon)');
          }
          if (invite.role === 'lead_dev' && countLeadDevs(ws.members) >= MAX_LEAD_DEVS) {
            throw new Error(`This workspace already has ${MAX_LEAD_DEVS} Lead Developers`);
          }
          store.update(wsPath(invite.workspaceId), {
            members: { ...ws.members, [p.uid]: invite.role },
            profiles: { ...ws.profiles, [p.uid]: { name: p.displayName, title: '', whatsapp: '', email: '' } },
            ...(invite.role === 'owner' && !ws.ownerId ? { ownerId: p.uid } : {}),
          });
          setMemberDoc(invite.workspaceId, p.uid, { role: invite.role, displayName: p.displayName, joinedAt: Date.now() });
          if (invite.role === 'owner') {
            store.update(`invites/${clean}`, { usedBy: p.uid });
          }
          const ids = userDoc?.workspaceIds || [];
          if (!ids.includes(invite.workspaceId)) {
            store.set(`users/${p.uid}`, {
              ...(userDoc || { uid: p.uid, displayName: p.displayName, email: p.email || null, plan: 'free', status: 'active' }),
              workspaceIds: [...ids, invite.workspaceId],
            });
          }
        }
        return invite.workspaceId;
      }

      const match = store.list('workspaces').find((w) => w.inviteCode === clean);
      if (!match) throw new Error('That invite code is not valid');
      if (!match.members?.[p.uid]) {
        const wsPlan = effectiveWorkspacePlan(match);
        if (!canAddWorkspaceMember(wsPlan, Object.keys(match.members || {}).length)) {
          throw new Error('This Free workspace has reached its 3-member limit (Pro — Coming Soon)');
        }
        store.update(wsPath(match.id), {
          members: { ...match.members, [p.uid]: 'developer' },
          profiles: { ...match.profiles, [p.uid]: { name: p.displayName, title: '', whatsapp: '', email: '' } },
        });
        setMemberDoc(match.id, p.uid, { role: 'developer', displayName: p.displayName, joinedAt: Date.now() });
        const ids = userDoc?.workspaceIds || [];
        if (!ids.includes(match.id)) {
          store.set(`users/${p.uid}`, {
            ...(userDoc || { uid: p.uid, displayName: p.displayName, email: p.email || null, plan: 'free', status: 'active' }),
            workspaceIds: [...ids, match.id],
          });
        }
      }
      return match.id;
    },

    subscribeInvites(wsId, cb) {
      return store.watch(() => {
        if (!store.get(wsPath(wsId))?.members?.[persona().uid]) return [];
        return store.list('invites').filter((inv) => inv.workspaceId === wsId).sort(byDesc('createdAt'));
      }, cb);
    },

    async createInvite(wsId, workspaceName, role, creatorUid) {
      const { ws, role: myRole, user } = assertMember(wsId, [...ADMIN_ROLES, 'developer']);
      if (!invitableRoles(myRole).includes(role)) throw new Error('You cannot create an invite for that role');
      const wsPlan = effectiveWorkspacePlan(ws);
      if (!canAddWorkspaceMember(wsPlan, Object.keys(ws.members || {}).length)) {
        throw new Error('Free plan workspaces support up to 3 members (Pro — Coming Soon)');
      }
      const code = generateShortInviteCode();
      store.set(`invites/${code}`, {
        code,
        workspaceId: wsId,
        workspaceName,
        role,
        createdBy: creatorUid,
        usedBy: null,
        createdAt: Date.now(),
      });
      auditLog(wsId, {
        action: 'member.invited',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: myRole,
        targetType: 'invite',
        targetId: code,
        summary: `Created ${role} invite code (${code})`,
      });
      return code;
    },

    async deleteInvite(code) {
      const invite = store.get(`invites/${code}`);
      if (!invite) return;
      const { role, user } = assertMember(invite.workspaceId);
      if (!ADMIN_ROLES.includes(role) && invite.createdBy !== user.uid) throw new Error('Permission denied');
      store.remove(`invites/${code}`);
    },

    async updateMemberRole(wsId, targetUid, role) {
      const { ws, role: actorRole, user } = assertMember(wsId, ADMIN_ROLES);
      const error = validateRoleAssignment({ members: ws.members, actorUid: user.uid, targetUid, newRole: role });
      if (error) throw new Error(error);
      const prevRole = ws.members?.[targetUid] || 'unknown';
      const targetName = ws.profiles?.[targetUid]?.name || targetUid;
      store.update(wsPath(wsId), { members: { ...ws.members, [targetUid]: role } });
      setMemberDoc(wsId, targetUid, { role });
      auditLog(wsId, {
        action: 'member.role_changed',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole,
        targetType: 'member',
        targetId: targetUid,
        summary: `Changed ${targetName}'s role from ${prevRole} to ${role}`,
      });
    },

    async updateMyRole(wsId, uid, newRole) {
      const { ws, role, user } = assertMember(wsId);
      if (uid !== user.uid) throw new Error('You can only change your own role here');
      const error = validateSelfRoleChange({ currentRole: role, newRole });
      if (error) throw new Error(error);
      store.update(wsPath(wsId), { members: { ...ws.members, [uid]: newRole } });
      setMemberDoc(wsId, uid, { role: newRole });
    },

    async removeMember(wsId, targetUid) {
      const { ws, role, user } = assertMember(wsId, ADMIN_ROLES);
      if (targetUid === persona().uid) throw new Error('Cannot remove yourself');
      if (role === 'lead_dev' && ws.members?.[targetUid] === 'owner') throw new Error('Only a Business Owner can remove an Owner');
      const targetName = ws.profiles?.[targetUid]?.name || targetUid;
      const targetRole = ws.members?.[targetUid] || 'member';
      const members = { ...ws.members };
      const profiles = { ...ws.profiles };
      delete members[targetUid];
      delete profiles[targetUid];
      store.update(wsPath(wsId), { members, profiles });
      store.remove(memberPath(wsId, targetUid));
      const uDoc = store.get(`users/${targetUid}`);
      if (uDoc) {
        store.update(`users/${targetUid}`, { workspaceIds: (uDoc.workspaceIds || []).filter((i) => i !== wsId) });
      }
      auditLog(wsId, {
        action: 'member.removed',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: role,
        targetType: 'member',
        targetId: targetUid,
        summary: `Removed ${targetName} (${targetRole}) from workspace`,
      });
    },

    subscribeMembers(wsId, cb) {
      return store.watch(() => (store.get(wsPath(wsId))?.members?.[persona().uid] ? store.list(`${wsPath(wsId)}/members`) : []), cb);
    },

    async updatePresence(memberships, uid, isOnline) {
      for (const { id, role } of memberships) {
        if (!store.get(wsPath(id))?.members?.[uid]) continue;
        setMemberDoc(id, uid, { role, isOnline, lastSeen: Date.now() });
      }
    },

    subscribeUpdates(wsId, cb, { includeDrafts = false } = {}) {
      return store.watch(() => {
        const ws = store.get(wsPath(wsId));
        const role = ws?.members?.[persona().uid];
        if (!role) return [];
        const canSeeDrafts = includeDrafts && TECH_ROLES.includes(role);
        const list = store.list(`${wsPath(wsId)}/updates`).sort(byDesc('createdAt'));
        return canSeeDrafts ? list : list.filter((u) => u.publishStatus === 'published');
      }, cb);
    },

    async updateDraftSummary(wsId, updateId, nextSummary, sourceUpdate) {
      assertMember(wsId, TECH_ROLES);
      const existing = store.get(`${wsPath(wsId)}/updates/${updateId}`);
      const checked = withSemanticCheck(nextSummary, sourceUpdate || existing || {});
      store.update(`${wsPath(wsId)}/updates/${updateId}`, {
        summary: checked,
        draftSummary: checked,
        hasSemanticWarning: Boolean(checked.hasSemanticWarning),
        semanticWarnings: checked.semanticWarnings || [],
        semanticVerifiedByUid: null,
        semanticVerifiedByName: null,
        semanticVerifiedAt: null,
      });
      return checked;
    },

    async publishUpdate(wsId, updateId, { summary, verifiedMismatch = false }, author, sourceUpdate) {
      assertMember(wsId, TECH_ROLES);
      const existing = store.get(`${wsPath(wsId)}/updates/${updateId}`);
      const checked = withSemanticCheck(summary, sourceUpdate || existing || {});
      if (checked.hasSemanticWarning && !verifiedMismatch) {
        throw new Error('Resolve the semantic mismatch warning or confirm you verified this matches the code before publishing.');
      }
      const now = Date.now();
      const publisherName = (author?.displayName || 'Developer').trim().slice(0, 100);
      store.update(`${wsPath(wsId)}/updates/${updateId}`, {
        summary: checked,
        draftSummary: checked,
        publishedSummary: checked,
        publishStatus: 'published',
        publishedByUid: author.uid,
        publishedByName: publisherName,
        publishedAt: now,
        hasSemanticWarning: Boolean(checked.hasSemanticWarning),
        semanticWarnings: checked.semanticWarnings || [],
        semanticVerifiedByUid: checked.hasSemanticWarning && verifiedMismatch ? author.uid : null,
        semanticVerifiedByName: checked.hasSemanticWarning && verifiedMismatch ? publisherName : null,
        semanticVerifiedAt: checked.hasSemanticWarning && verifiedMismatch ? now : null,
      });
      auditLog(wsId, {
        action: 'update.published',
        actorUid: author.uid,
        actorName: publisherName,
        actorRole: author.role || 'developer',
        targetType: 'update',
        targetId: updateId,
        summary: checked.hasSemanticWarning && verifiedMismatch
          ? `Published update "${checked.headline}" (semantic warning verified)`
          : `Published update "${checked.headline}"`,
      });
      return checked;
    },

    async toggleReaction(wsId, updateId, emoji, uid, active) {
      assertMember(wsId);
      store.update(`${wsPath(wsId)}/updates/${updateId}`, (u) => {
        const current = new Set(u.reactions?.[emoji] || []);
        if (active) current.delete(uid);
        else current.add(uid);
        return { reactions: { ...u.reactions, [emoji]: [...current] } };
      });
    },

    async setUpdateApproval(wsId, updateId, { approvalStatus, approvalNote = null }, author) {
      assertMember(wsId, ['owner']);
      store.update(`${wsPath(wsId)}/updates/${updateId}`, {
        approvalStatus,
        approvalNote: approvalNote || null,
        approvedBy: { uid: author.uid, name: author.displayName },
        approvedAt: Date.now(),
      });
      if (approvalStatus === 'approved' || approvalStatus === 'changes_requested') {
        auditLog(wsId, {
          action: approvalStatus === 'approved' ? 'update.approved' : 'update.tweaks_requested',
          actorUid: author.uid,
          actorName: author.displayName || 'Owner',
          actorRole: author.role || 'owner',
          targetType: 'update',
          targetId: updateId,
          summary: approvalStatus === 'approved'
            ? `Approved published update ${updateId}`
            : `Requested tweaks on update ${updateId}${approvalNote ? `: ${approvalNote}` : ''}`,
        });
      }
    },

    async deleteFeedEvent(wsId, eventId, author = null) {
      const { user, role } = assertMember(wsId, ['lead_dev']);
      store.remove(`${wsPath(wsId)}/updates/${eventId}`);
      auditLog(wsId, {
        action: 'update.deleted',
        actorUid: author?.uid || user.uid,
        actorName: author?.displayName || user.displayName,
        actorRole: author?.role || role,
        targetType: 'update',
        targetId: eventId,
        summary: `Deleted feed post ${eventId} and its comments`,
      });
    },

    async translatePreview(wsId, change) {
      assertMember(wsId, TECH_ROLES);
      await delay(700);
      return heuristicTranslate(change);
    },

    async retranslateUpdate(wsId, updateId) {
      const { user, role } = assertMember(wsId, TECH_ROLES);
      await delay(900);
      const existing = store.get(`${wsPath(wsId)}/updates/${updateId}`);
      store.update(`${wsPath(wsId)}/updates/${updateId}`, (u) => {
        const next = heuristicTranslate(u);
        return {
          summary: next,
          draftSummary: next,
          hasSemanticWarning: Boolean(next.hasSemanticWarning),
          semanticWarnings: next.semanticWarnings || [],
          evidenceDomains: next.evidenceDomains || [],
          semanticVerifiedByUid: null,
          semanticVerifiedByName: null,
          semanticVerifiedAt: null,
        };
      });
      auditLog(wsId, {
        action: 'update.regenerated',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: role,
        targetType: 'update',
        targetId: updateId,
        summary: `Regenerated AI summary for update ${existing?.sourceTitle || updateId}`,
      });
    },

    async retranslateAllUpdates(wsId) {
      const { user, role } = assertMember(wsId, ['lead_dev']);
      await delay(900);
      const list = store.list(`${wsPath(wsId)}/updates`);
      let updated = 0;
      let skippedPublished = 0;
      for (const u of list) {
        if (u.publishStatus === 'published') {
          skippedPublished++;
          continue;
        }
        const next = heuristicTranslate(u);
        store.update(`${wsPath(wsId)}/updates/${u.id}`, {
          summary: next,
          draftSummary: next,
          hasSemanticWarning: Boolean(next.hasSemanticWarning),
          semanticWarnings: next.semanticWarnings || [],
          evidenceDomains: next.evidenceDomains || [],
          semanticVerifiedByUid: null,
          semanticVerifiedByName: null,
          semanticVerifiedAt: null,
        });
        updated++;
      }
      auditLog(wsId, {
        action: 'update.regenerated',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: role,
        targetType: 'workspace',
        targetId: wsId,
        summary: `Regenerated ${updated} unpublished draft(s) (${skippedPublished} published update(s) preserved)`,
      });
      return { updated, skippedPublished };
    },

    async restyleUpdateWithPreset(wsId, updateId, preset = 'detailed_brief', { force = false } = {}) {
      const { user, role } = assertMember(wsId, TECH_ROLES);
      const path = `${wsPath(wsId)}/updates/${updateId}`;
      const existing = store.get(path);
      if (!existing) throw new Error('Update not found');

      // Cached audience view: 0 model calls unless the user explicitly regenerates.
      if (!force) {
        const cachedPatch = buildCachedPresetSwitchPatch(existing, preset);
        if (cachedPatch) {
          store.update(path, {
            ...cachedPatch,
            councilReview: { ...(existing.councilReview || {}), preset },
          });
          return {
            ok: true,
            cached: true,
            aiCalls: 0,
            preset,
            summary: cachedPatch.summary,
            translations: cachedPatch.translations,
            passedVerification: !cachedPatch.hasSemanticWarning,
          };
        }
      }
      await delay(550);

      const base = existing.draftSummary || existing.summary || heuristicTranslate(existing);
      const baseEn = existing.translations?.en || {
        headline: base.headline,
        bullets: base.bullets || [],
        detailedBreakdown: base.detailedBreakdown || base.bullets || [],
      };
      const baseFr = existing.translations?.fr || base.fr || baseEn;
      const baseAr = existing.translations?.ar || base.ar || heuristicTranslate(existing).ar;

      const PRESET_PREFIX = {
        detailed_brief: { en: '', fr: '', ar: '' },
        executive_brief: { en: 'Executive takeaway: ', fr: 'Synthèse exécutive : ', ar: 'ملخص تنفيذي: ' },
        client_friendly: { en: 'Customer experience update: ', fr: 'Pour vos clients : ', ar: 'تحديث لتجربة العملاء: ' },
        launch_milestone: { en: 'Milestone: ', fr: 'Jalon : ', ar: 'إنجاز جديد: ' },
        technical_stakeholder: { en: 'Architecture & delivery: ', fr: 'Architecture et livraison : ', ar: 'البنية والتسليم التقني: ' },
      };

      const stripPrefix = (text = '') =>
        String(text).replace(
          /^(Executive takeaway|Customer experience update|Milestone shipped|Milestone|Architecture & delivery|Synthèse exécutive|Pour vos clients|Jalon livré|Jalon|Architecture et livraison|ملخص تنفيذي|تحديث لتجربة العملاء|إنجاز جديد|البنية والتسليم التقني)\s*:\s*/i,
          '',
        );

      const p = PRESET_PREFIX[preset] || PRESET_PREFIX.detailed_brief;
      const formatBlock = (blk, prefix) => ({
        headline: `${prefix}${stripPrefix(blk.headline)}`,
        bullets:
          preset === 'executive_brief'
            ? (blk.bullets || []).slice(0, 3).map((b) => String(b).split('. ')[0].replace(/\.?$/, '.'))
            : (blk.bullets || []).slice(0, 3),
        detailedBreakdown:
          preset === 'executive_brief'
            ? (blk.detailedBreakdown || blk.bullets || []).slice(0, 2)
            : (blk.detailedBreakdown || blk.bullets || []),
      });

      const { translations, repairsApplied } = guardTranslations(
        {
          en: formatBlock(baseEn, p.en),
          fr: formatBlock(baseFr, p.fr),
          ar: formatBlock(baseAr, p.ar),
        },
        existing,
      );
      const presetVersions = { ...(existing.presetVersions || {}) };
      const previous = snapshotActivePreset(existing);
      if (previous && previous.preset !== preset) presetVersions[previous.preset] = previous.entry;

      const nextSummary = {
        ...base,
        ...translations.en,
        fr: translations.fr,
        ar: translations.ar,
        translations,
        preset,
        source: 'council',
        reviewed: true,
      };

      presetVersions[preset] = { summary: nextSummary, translations, generatedAt: Date.now(), source: 'restyle' };
      const patch = {
        summary: nextSummary,
        draftSummary: nextSummary,
        translations,
        preset,
        presetVersions,
        councilReview: {
          ...(existing.councilReview || {
            tier: 'standard',
            overallVerdict: 'passed',
            confidence: 95,
            revisionLoops: 0,
            factCheckerFlags: 0,
            agents: [],
          }),
          preset,
          ...(repairsApplied.length ? { repairsApplied } : {}),
          generatedAt: Date.now(),
        },
      };
      if (existing.publishStatus === 'published') {
        patch.publishedSummary = nextSummary;
      }

      store.update(path, patch);
      auditLog(wsId, {
        action: 'update.regenerated',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: role,
        targetType: 'update',
        targetId: updateId,
        summary: `Restyled update ${updateId} using "${preset}" preset`,
      });
      return { ok: true, cached: false, preset, summary: nextSummary, translations, passedVerification: true };
    },

    async runCouncilOnUpdate(wsId, updateId, { preset = null, forceFullCouncil = true } = {}) {
      const { user, role } = assertMember(wsId, TECH_ROLES);
      await delay(750);
      const path = `${wsPath(wsId)}/updates/${updateId}`;
      const existing = store.get(path);
      if (!existing) throw new Error('Update not found');

      const ws = store.get(wsPath(wsId));
      const activePreset = preset || existing.councilReview?.preset || ws?.aiConfig?.defaultPreset || 'detailed_brief';
      const base = existing.draftSummary || existing.summary || heuristicTranslate(existing);
      const rawTranslations = existing.translations || {
        en: {
          headline: base.headline,
          bullets: base.bullets || [],
          detailedBreakdown: base.detailedBreakdown || base.bullets || [],
        },
        fr: base.fr || {
          headline: base.headline,
          bullets: base.bullets || [],
          detailedBreakdown: base.detailedBreakdown || base.bullets || [],
        },
        ar: base.ar || heuristicTranslate(existing).ar,
      };
      const { translations, evidenceGuardrailsApplied, repairsApplied, evidenceBundle } = guardTranslations(
        rawTranslations,
        existing,
      );

      const hasWarning = Boolean(existing.hasSemanticWarning);
      const revisionsMade = hasWarning
        ? ['Flagged wording requiring developer confirmation before publishing to client.']
        : [
            'Replaced technical commit phrasing with crisp plain-language customer outcomes.',
            'Confirmed zero internal file paths or stack traces leaked into client text.',
          ];
      const councilReview = {
        tier: forceFullCouncil ? 'full' : 'light',
        preset: activePreset,
        overallVerdict: hasWarning ? 'needs_review' : 'passed',
        confidence: hasWarning ? 58 : 95,
        revisionLoops: hasWarning ? 1 : 0,
        factCheckerFlags: hasWarning ? 1 : 0,
        billingSource: 'free_fallback',
        providerUsed: 'openrouter',
        revisionsMade,
        evidenceGuardrailsApplied,
        repairsApplied,
        evidenceBundle,
        totalDurationMs: 740,
        generatedAt: Date.now(),
        agents: [
          {
            role: 'factChecker',
            status: hasWarning ? 'flag' : 'pass',
            confidence: hasWarning ? 45 : 97,
            note: hasWarning
              ? 'Detected claim requiring manual confirmation against commit diff.'
              : 'All claims verified against commit messages and changed files; zero fabricated features.',
            issues: hasWarning ? ['Detected claim requiring manual confirmation against diff.'] : [],
            suggestions: hasWarning ? ['Review highlighted wording before publishing.'] : [],
            provider: 'openrouter',
            model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
            providerUsed: 'openrouter',
            modelUsed: 'nvidia/nemotron-3-ultra-550b-a55b:free',
          },
          {
            role: 'clarity',
            status: 'pass',
            confidence: 95,
            note: 'Plain language reads cleanly for non-technical stakeholders with zero dev jargon.',
            issues: [],
            suggestions: [],
            provider: 'openrouter',
            model: 'google/gemma-4-26b-a4b-it:free',
            providerUsed: 'openrouter',
            modelUsed: 'google/gemma-4-26b-a4b-it:free',
          },
          {
            role: 'antiMonotony',
            status: 'pass',
            confidence: 93,
            note: 'Headline opening and structure are fresh compared to the last 8 workspace updates.',
            issues: [],
            suggestions: [],
            provider: 'openrouter',
            model: 'nvidia/nemotron-3.5-lightning:free',
            providerUsed: 'openrouter',
            modelUsed: 'nvidia/nemotron-3.5-lightning:free',
          },
          {
            role: 'businessImpact',
            status: 'pass',
            confidence: 94,
            note: 'Framed around tangible customer and operational reliability impact.',
            issues: [],
            suggestions: [],
            provider: 'openrouter',
            model: 'google/gemma-4-26b-a4b-it:free',
            providerUsed: 'openrouter',
            modelUsed: 'google/gemma-4-26b-a4b-it:free',
          },
          {
            role: 'redactor',
            status: 'pass',
            confidence: 98,
            note: 'Zero internal file paths, database names, secrets, or stack traces exposed.',
            issues: [],
            suggestions: [],
            provider: 'openrouter',
            model: 'nvidia/nemotron-3.5-lightning:free',
            providerUsed: 'openrouter',
            modelUsed: 'nvidia/nemotron-3.5-lightning:free',
          },
          {
            role: 'leadEditor',
            status: 'pass',
            confidence: 96,
            note: 'Synthesized final verified brief in EN, FR, and AR with zero Markdown tokens.',
            revisionsMade,
            issues: [],
            suggestions: revisionsMade,
            provider: 'openrouter',
            model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
            providerUsed: 'openrouter',
            modelUsed: 'nvidia/nemotron-3-ultra-550b-a55b:free',
          },
        ],
      };

      // Draft-first: matches server shouldAutoPublish (explicit opt-in only).
      const autoPublishEnabled = ws?.aiConfig?.autoPublishCleanUpdates === true;
      const shouldAutoPub = autoPublishEnabled && !hasWarning && existing.publishStatus !== 'published';
      const nextSummary = {
        ...base,
        ...translations.en,
        fr: translations.fr,
        ar: translations.ar,
        translations,
        preset: activePreset,
        source: 'council',
        reviewed: true,
      };
      const patch = {
        councilReview,
        translations,
        preset: activePreset,
        summary: nextSummary,
        draftSummary: nextSummary,
        presetVersions: {
          [activePreset]: { summary: nextSummary, translations, generatedAt: Date.now(), source: 'council' },
        },
      };
      if (shouldAutoPub) {
        patch.publishStatus = 'published';
        patch.publishedSummary = patch.summary;
        patch.publishedByUid = 'system:council';
        patch.publishedByName = 'DevBrief Council';
        patch.publishedAt = Date.now();
      }
      store.update(path, patch);
      auditLog(wsId, {
        action: shouldAutoPub ? 'update.auto_published' : 'update.regenerated',
        actorUid: shouldAutoPub ? 'system:council' : user.uid,
        actorName: shouldAutoPub ? 'DevBrief Council' : user.displayName,
        actorRole: role,
        targetType: 'update',
        targetId: updateId,
        summary: `Ran Full AI Council on update ${updateId} (${councilReview.overallVerdict})`,
      });
      return { ok: true, councilReview, autoPublished: shouldAutoPub };
    },

    async updateWorkspaceAiConfig(wsId, patch = {}) {
      const { user, role } = assertMember(wsId, TECH_ROLES);
      const onlyWebhookMode =
        role !== 'lead_dev' &&
        patch.defaultPreset === undefined &&
        patch.autoPublishCleanUpdates === undefined &&
        patch.roleModels === undefined &&
        patch.webhookKeyMode !== undefined;
      if (role !== 'lead_dev' && !onlyWebhookMode) {
        throw new Error('Only Lead Developers can modify workspace-wide AI council settings');
      }
      const ws = store.get(wsPath(wsId));
      const nextAiConfig = {
        ...(ws?.aiConfig || {}),
        ...(typeof patch.autoPublishCleanUpdates === 'boolean'
          ? { autoPublishCleanUpdates: patch.autoPublishCleanUpdates }
          : {}),
        ...(patch.defaultPreset ? { defaultPreset: patch.defaultPreset } : {}),
        ...(patch.webhookKeyMode ? { webhookKeyMode: patch.webhookKeyMode } : {}),
        ...(patch.roleModels ? { roleModels: patch.roleModels } : {}),
        updatedAt: Date.now(),
        updatedBy: user.uid,
      };
      store.update(wsPath(wsId), { aiConfig: nextAiConfig });
      auditLog(wsId, {
        action: 'workspace.ai_config_updated',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: role,
        targetType: 'workspace',
        targetId: wsId,
        summary: 'Updated AI Council & Presets workspace settings',
      });
      return { ok: true, aiConfig: nextAiConfig };
    },

    async getMyWorkspaceAiPrefs(wsId) {
      const { user } = assertMember(wsId, TECH_ROLES);
      const existing = store.get(`${wsPath(wsId)}/memberAiPrefs/${user.uid}`);
      if (existing) return existing;
      return {
        uid: user.uid,
        workspaceId: wsId,
        roleModels: {},
        configuredProviders: {},
        shareWithWorkspace: false,
        updatedAt: null,
      };
    },

    async saveMyWorkspaceAiPrefs(wsId, { roleModels, shareWithWorkspace } = {}) {
      const { user } = assertMember(wsId, TECH_ROLES);
      const path = `${wsPath(wsId)}/memberAiPrefs/${user.uid}`;
      const existing = store.get(path) || {
        uid: user.uid,
        workspaceId: wsId,
        roleModels: {},
        configuredProviders: {},
        shareWithWorkspace: false,
      };
      const next = {
        ...existing,
        uid: user.uid,
        workspaceId: wsId,
        ...(roleModels !== undefined ? { roleModels } : {}),
        ...(typeof shareWithWorkspace === 'boolean' ? { shareWithWorkspace } : {}),
        updatedAt: Date.now(),
      };
      store.set(path, next);
      return { ok: true, prefs: next };
    },

    async saveMyWorkspaceApiKey(wsId, provider, apiKey) {
      const { user } = assertMember(wsId, TECH_ROLES);
      const clean = String(apiKey || '').trim();
      if (clean.length < 8) throw new Error('API key must be at least 8 characters');
      const sep = clean.search(/[-_]/);
      const prefix = clean.slice(0, sep > 0 && sep <= 3 ? sep + 1 : 3);
      const masked = `${prefix}...${clean.slice(-4)}`;
      const now = Date.now();
      const path = `${wsPath(wsId)}/memberAiPrefs/${user.uid}`;
      const existing = store.get(path) || {
        uid: user.uid,
        workspaceId: wsId,
        roleModels: {},
        configuredProviders: {},
        shareWithWorkspace: false,
      };
      const next = {
        ...existing,
        configuredProviders: {
          ...(existing.configuredProviders || {}),
          [provider]: { masked, updatedAt: now },
        },
        updatedAt: now,
      };
      store.set(path, next);
      return { ok: true, provider, masked, updatedAt: now };
    },

    async deleteMyWorkspaceApiKey(wsId, provider) {
      const { user } = assertMember(wsId, TECH_ROLES);
      const path = `${wsPath(wsId)}/memberAiPrefs/${user.uid}`;
      const existing = store.get(path);
      if (existing?.configuredProviders?.[provider]) {
        const nextProviders = { ...existing.configuredProviders };
        delete nextProviders[provider];
        store.set(path, { ...existing, configuredProviders: nextProviders, updatedAt: Date.now() });
      }
      return { ok: true, provider, deleted: true };
    },

    async getWorkspaceAiQuota(wsId) {
      const { ws } = assertMember(wsId, TECH_ROLES);
      const plan = effectiveWorkspacePlan(ws);
      const limit = getMonthlyAiQuota(plan);
      const now = new Date();
      const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      const usage = store.get(`${wsPath(wsId)}/aiUsage/${month}`) || {
        managedRunsUsed: { free: 8, solo: 42, studio: 118, team: 310, enterprise: 640 }[plan] ?? 8,
        freeFallbackRunsUsed: 2,
        byokRunsUsed: 3,
      };
      const resetAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
      return {
        plan,
        month,
        limit: typeof ws?.aiConfig?.quotaOverride === 'number' ? ws.aiConfig.quotaOverride : limit,
        quotaOverride: typeof ws?.aiConfig?.quotaOverride === 'number' ? ws.aiConfig.quotaOverride : null,
        managedRunsUsed: usage.managedRunsUsed,
        freeFallbackRunsUsed: usage.freeFallbackRunsUsed,
        byokRunsUsed: usage.byokRunsUsed,
        fallbackFailures: usage.fallbackFailures || 0,
        remainingManagedRuns: Math.max(0, limit - usage.managedRunsUsed),
        isManagedQuotaExhausted: usage.managedRunsUsed >= limit,
        paidModelsEnabled: Boolean(ws?.aiConfig?.paidModelsEnabled),
        resetAt,
      };
    },

    async requestPaidModels(wsId, { contactInfo, notes = '' } = {}) {
      const { ws, user, role } = assertMember(wsId, TECH_ROLES);
      const cleanContact = String(contactInfo || '').trim();
      if (!cleanContact) throw new Error('Please provide contact information (email or WhatsApp)');
      const id = `pmr-${generateId().slice(0, 10)}`;
      store.set(`paidModelRequests/${id}`, {
        id,
        workspaceId: wsId,
        workspaceName: ws?.name || wsId,
        requesterUid: user.uid,
        requesterName: user.displayName || 'Developer',
        requesterRole: role,
        contactInfo: cleanContact,
        notes: String(notes || '').trim(),
        status: 'pending',
        createdAt: Date.now(),
      });
      return { ok: true, requestId: id };
    },

    subscribeComments(wsId, updateId, cb) {
      return store.watch(() => store.list(`${wsPath(wsId)}/updates/${updateId}/comments`).sort(byAsc('createdAt')), cb);
    },

    async addComment(wsId, updateId, { text, parentId = null }, author) {
      assertMember(wsId);
      store.set(`${wsPath(wsId)}/updates/${updateId}/comments/${generateId()}`, {
        text: text.trim(),
        parentId,
        authorId: author.uid,
        authorName: author.displayName,
        authorPhoto: null,
        authorRole: author.role,
        createdAt: Date.now(),
      });
      store.update(`${wsPath(wsId)}/updates/${updateId}`, (u) => ({ commentCount: (u.commentCount || 0) + 1 }));
    },

    subscribeTickets(wsId, cb) {
      return store.watch(() => store.list(`${wsPath(wsId)}/tickets`).sort(byDesc('createdAt')), cb);
    },

    async createTicket(wsId, { title, description, priority, kind = 'change_request', milestoneId = null }, author) {
      const { ws, role } = assertMember(wsId);
      if (role === 'investor') throw new Error('Investors have read-only access and cannot create requests');
      const effectiveKind = role === 'team_member' ? 'suggestion' : kind;
      const number = (ws.ticketCounter || 0) + 1;
      store.update(wsPath(wsId), { ticketCounter: number });
      const id = generateId();
      const now = Date.now();
      store.set(`${wsPath(wsId)}/tickets/${id}`, {
        number,
        title: title.trim(),
        description: description.trim(),
        priority,
        kind: effectiveKind,
        milestoneId: milestoneId || null,
        status: 'todo',
        createdBy: { uid: author.uid, name: author.displayName },
        linkedCommit: null,
        activity: [{ type: 'created', by: author.displayName, at: now }],
        createdAt: now,
        updatedAt: now,
      });
      return id;
    },

    async updateTicket(wsId, ticketId, patch, actor, activityEntry) {
      assertMember(wsId, TECH_ROLES);
      store.update(`${wsPath(wsId)}/tickets/${ticketId}`, (t) => ({
        ...patch,
        activity: activityEntry ? [...(t.activity || []), { ...activityEntry, by: actor.displayName, at: Date.now() }] : t.activity,
        updatedAt: Date.now(),
      }));
    },

    subscribeMilestones(wsId, cb) {
      return store.watch(() => store.list(`${wsPath(wsId)}/milestones`).sort(byAsc('order')), cb);
    },

    async createMilestone(wsId, { title, description = '', targetDate = null, order = 0 }, uid) {
      assertMember(wsId, ['owner']);
      const id = generateId();
      const now = Date.now();
      store.set(`${wsPath(wsId)}/milestones/${id}`, {
        title: title.trim(),
        description: description.trim(),
        targetDate: targetDate || null,
        order,
        progress: 0,
        status: 'planned',
        linkedUpdateIds: [],
        linkedTicketIds: [],
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });
      return id;
    },

    async updateMilestone(wsId, milestoneId, patch) {
      const { role } = assertMember(wsId, ['owner', ...TECH_ROLES]);
      if (TECH_ROLES.includes(role)) {
        const allowed = ['progress', 'status', 'linkedUpdateIds', 'linkedTicketIds'];
        const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
        store.update(`${wsPath(wsId)}/milestones/${milestoneId}`, { ...clean, updatedAt: Date.now() });
      } else {
        store.update(`${wsPath(wsId)}/milestones/${milestoneId}`, { ...patch, updatedAt: Date.now() });
      }
    },

    async deleteMilestone(wsId, milestoneId) {
      assertMember(wsId, ['owner']);
      store.remove(`${wsPath(wsId)}/milestones/${milestoneId}`);
    },

    subscribeWeeklyDigests(wsId, cb) {
      return store.watch(() => store.list(`${wsPath(wsId)}/weeklyDigests`).sort(byDesc('createdAt')), cb);
    },

    // ---- GitHub: Lead Dev exclusive -------------------------------------------------------------

    async startGithubInstall(wsId) {
      const { ws } = assertMember(wsId, ['lead_dev']);
      await delay(600);
      const me = persona();
      const userDoc = store.get(`users/${me.uid}`) || {};
      const login = userDoc.githubAccountLogin || ws.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'devbrief-org';
      const installationId = userDoc.githubInstallationId || Math.floor(100000 + Math.random() * 900000);
      const existingInst = store.get(`githubInstallations/${installationId}`);
      const repos = existingInst?.repos || [
        { id: 1001, fullName: `${login}/web-app`, private: true, defaultBranch: 'main', htmlUrl: `https://github.com/${login}/web-app` },
        { id: 1002, fullName: `${login}/mobile-app`, private: true, defaultBranch: 'main', htmlUrl: `https://github.com/${login}/mobile-app` },
        { id: 1003, fullName: `${login}/marketing-site`, private: false, defaultBranch: 'main', htmlUrl: `https://github.com/${login}/marketing-site` },
      ];
      store.set(`githubInstallations/${installationId}`, { id: installationId, accountLogin: login, repos });
      store.update(`users/${me.uid}`, { githubInstallationId: installationId, githubAccountLogin: login });
      log(wsId, { event: 'installation', action: 'created', deliveryId: crypto.randomUUID(), status: 'processed', message: `GitHub App connected on ${login} (${repos.length} repositories accessible)`, repo: null, durationMs: 140 });
      return { redirected: false };
    },

    async listGithubRepos(wsId) {
      assertMember(wsId, ['lead_dev']);
      const me = persona();
      const userDoc = store.get(`users/${me.uid}`) || {};
      // Strict per-user isolation: ONLY read the active Lead Dev's personal installationId.
      const installationId = userDoc.githubInstallationId || null;
      if (!installationId) {
        return { connected: false, installationId: null, accountLogin: null, manageUrl: null, repos: [] };
      }
      const inst = store.get(`githubInstallations/${installationId}`);
      const rawRepos = inst?.repos || [];
      const activeByRepoId = new Map();
      for (const w of store.list('workspaces')) {
        const m = getMasterRepo(w);
        if (m?.id) activeByRepoId.set(String(m.id), w.id);
      }
      for (const lock of store.list('repoLocks')) {
        if (lock.workspaceId && store.get(`workspaces/${lock.workspaceId}`)) {
          activeByRepoId.set(String(lock.id), lock.workspaceId);
        }
      }
      const repos = rawRepos.map((r) => {
        const lockedByWorkspaceId = activeByRepoId.get(String(r.id)) || null;
        return {
          ...r,
          lockedByWorkspaceId,
          inUseByOtherWorkspace: Boolean(lockedByWorkspaceId && lockedByWorkspaceId !== wsId),
        };
      });
      return {
        connected: true,
        installationId,
        accountLogin: inst?.accountLogin || userDoc.githubAccountLogin || null,
        manageUrl: `https://github.com/settings/installations/${installationId}`,
        repos,
      };
    },

    async selectRepository(wsId, repoId) {
      const { ws } = assertMember(wsId, ['lead_dev']);
      const me = persona();
      const userDoc = store.get(`users/${me.uid}`) || {};
      const installationId = userDoc.githubInstallationId || null;
      if (!installationId) throw new Error('Connect your GitHub account first');
      const inst = store.get(`githubInstallations/${installationId}`);
      const pool = inst?.repos || [];
      const repo = pool.find((r) => String(r.id) === String(repoId));
      if (!repo) throw new Error('Repository is not accessible under your GitHub installation');
      const lockDoc = store.get(`repoLocks/${repo.id}`);
      const takenByOther =
        (lockDoc?.workspaceId && lockDoc.workspaceId !== wsId && Boolean(store.get(`workspaces/${lockDoc.workspaceId}`))) ||
        store.list('workspaces').some((w) => w.id !== wsId && getMasterRepo(w)?.id === String(repo.id));
      if (takenByOther) {
        throw new Error('This repository is already connected to another workspace. Each repository can only be linked to one workspace at a time.');
      }
      const previous = getMasterRepo(ws);
      const switched = Boolean(previous) && previous.id !== String(repo.id);
      if (previous?.id && switched) {
        const oldLock = store.get(`repoLocks/${previous.id}`);
        if (oldLock?.workspaceId === wsId) store.remove(`repoLocks/${previous.id}`);
        wipeFeed(wsId);
      }
      store.set(`repoLocks/${repo.id}`, {
        workspaceId: wsId,
        repoFullName: repo.fullName,
        lockedByUid: me.uid,
        lockedAt: Date.now(),
        installationId,
      });
      const accountLogin = inst?.accountLogin || userDoc.githubAccountLogin || ws.github?.account?.login || 'demo-org';
      store.update(wsPath(wsId), {
        github: {
          installationId,
          account: { login: accountLogin, type: 'Organization' },
          repos: [repo],
          selectedRepo: repo,
          status: 'connected',
          connectedAt: Date.now(),
        },
        ...masterRepoFields(repo, installationId),
      });
      const hasFeed = store.list(`${wsPath(wsId)}/updates`).length > 0;
      const imported = hasFeed ? 0 : backfill(wsId, repo);
      const actor = persona();
      auditLog(wsId, {
        action: 'repo.connected',
        actorUid: actor.uid,
        actorName: actor.displayName,
        actorRole: 'lead_dev',
        targetType: 'repository',
        targetId: String(repo.id),
        summary: switched
          ? `Switched master repository to ${repo.fullName} (previous feed cleared)`
          : `Connected master repository ${repo.fullName}`,
      });
      return { ok: true, imported, wiped: switched, repo };
    },

    async syncGithubInstallation(wsId) {
      const { ws } = assertMember(wsId, ['lead_dev']);
      const me = persona();
      const userDoc = store.get(`users/${me.uid}`) || {};
      const installationId = userDoc.githubInstallationId || ws.githubInstallationId || ws.github?.installationId || null;
      if (!installationId) return { linked: false, repos: [] };
      const res = await this.listGithubRepos(wsId);
      return {
        linked: res.connected,
        installationId: res.installationId,
        accountLogin: res.accountLogin,
        manageUrl: res.manageUrl,
        status: ws.github?.selectedRepo ? 'connected' : 'pending_selection',
        selectedRepo: ws.github?.selectedRepo || null,
        repos: res.repos,
        imported: 0,
      };
    },

    async disconnectGithub(wsId) {
      const { ws, user, role } = assertMember(wsId, ['lead_dev']);
      const prevMaster = getMasterRepo(ws);
      if (prevMaster?.id) {
        const lock = store.get(`repoLocks/${prevMaster.id}`);
        if (lock?.workspaceId === wsId) store.remove(`repoLocks/${prevMaster.id}`);
      }
      wipeFeed(wsId);
      store.update(wsPath(wsId), { github: null, ...masterRepoFields(null, null) });
      auditLog(wsId, {
        action: 'repo.disconnected',
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: role,
        targetType: 'repository',
        targetId: String(prevMaster?.id || 'none'),
        summary: `Disconnected master repository ${prevMaster?.fullName || '(unknown)'} and cleared workspace feed`,
      });
      return { ok: true, wiped: true };
    },

    subscribeWebhookLogs(wsId, cb) {
      return store.watch(() => {
        const ws = store.get(wsPath(wsId));
        if (!TECH_ROLES.includes(ws?.members?.[persona().uid])) return [];
        return store.list(`${wsPath(wsId)}/webhookLogs`).sort(byDesc('receivedAt')).slice(0, 50);
      }, cb);
    },

    subscribeAuditLogs(wsId, cb) {
      return store.watch(() => {
        const ws = store.get(wsPath(wsId));
        if (ws?.members?.[persona().uid] !== 'lead_dev') return [];
        return store.list(`${wsPath(wsId)}/auditLogs`).sort(byDesc('createdAt')).slice(0, 100);
      }, cb);
    },

    async simulateEvent(wsId) {
      const { ws } = assertMember(wsId, TECH_ROLES);
      const repo = ws.github?.selectedRepo;
      if (!repo) throw new Error('Connect a GitHub repository first');
      const started = Date.now();
      const deliveryId = crypto.randomUUID();
      const { event, payload } = createSampleEvent(repo);
      const logId = log(wsId, { event, action: payload.action || null, deliveryId, status: 'processing', message: 'Signature verified · translating with AI…', repo: repo.fullName });
      if (!matchesMasterRepo(ws, payload.repository?.id, payload.repository?.full_name)) {
        store.update(`${wsPath(wsId)}/webhookLogs/${logId}`, { status: 'ignored', message: 'Delivery is not from this workspace’s master repository' });
        return;
      }
      const { change, skipReason } = normalizeGithubEvent(event, payload);
      if (!change) {
        store.update(`${wsPath(wsId)}/webhookLogs/${logId}`, { status: 'ignored', message: skipReason });
        return;
      }
      change.stats.additions ??= 10 + Math.floor(Math.random() * 200);
      change.stats.deletions ??= Math.floor(Math.random() * 60);
      await delay(1100);
      const summary = heuristicTranslate(change);
      store.set(`${wsPath(wsId)}/updates/${generateId()}`, {
        ...buildUpdateDoc(change, summary, { deliveryId, observedAt: Date.now(), publishStatus: 'draft' }),
        approvalStatus: 'pending',
        approvedBy: null,
        approvedAt: null,
        approvalNote: null,
        createdAt: Date.now(),
      });
      store.update(`${wsPath(wsId)}/webhookLogs/${logId}`, {
        status: 'processed',
        message: `Translated ${change.commits.length} commit(s) on ${change.branch}`,
        durationMs: Date.now() - started,
      });
    },

    async submitPilotRequest({ name, company, contactType = 'email', contact, planInterest = 'pilot_30_day', notes = '' }) {
      await delay(200);
      const id = generateId();
      store.set(`pilotRequests/${id}`, {
        name: String(name || '').trim().slice(0, 100),
        company: String(company || '').trim().slice(0, 120),
        contactType: contactType === 'whatsapp' ? 'whatsapp' : 'email',
        contact: String(contact || '').trim().slice(0, 140),
        planInterest: PILOT_PLAN_INTERESTS.includes(planInterest) ? planInterest : 'pilot_30_day',
        notes: String(notes || '').trim().slice(0, 1000),
        status: 'new',
        createdAt: Date.now(),
      });
      return { id };
    },

    // ---- Super Admin Panel (strictly requires Super Admin session) ------------------------------

    async adminGetPilotRequests() {
      assertSuperAdmin();
      await delay(100);
      return { requests: store.list('pilotRequests').sort(byDesc('createdAt')).slice(0, 200) };
    },

    async adminGetAuditLogs({ workspaceId = null, action = null, limitCount = 200 } = {}) {
      assertSuperAdmin();
      await delay(100);
      const rawWorkspaces = store.list('workspaces');
      const targetWorkspaces = workspaceId ? rawWorkspaces.filter((w) => w.id === workspaceId) : rawWorkspaces;
      let logs = targetWorkspaces.flatMap((ws) =>
        store.list(`workspaces/${ws.id}/auditLogs`).map((entry) => ({
          ...entry,
          workspaceId: ws.id,
          workspaceName: ws.name || ws.id,
        })),
      );
      if (action && action !== 'all') {
        logs = logs.filter((l) => l.action === action);
      }
      logs.sort(byDesc('createdAt'));
      return { logs: logs.slice(0, Math.min(500, Math.max(10, Number(limitCount) || 200))) };
    },

    async adminGetDashboard() {
      assertSuperAdmin();
      await delay(150);
      const rawUsers = store.list('users').filter((u) => u.id !== 'devsync-super-admin');
      const rawWorkspaces = store.list('workspaces');

      let totalUpdates = 0;
      let totalChangeRequests = 0;

      const workspaces = rawWorkspaces
        .map((ws) => {
          const updates = store.list(`workspaces/${ws.id}/updates`);
          const tickets = store.list(`workspaces/${ws.id}/tickets`);
          const milestones = store.list(`workspaces/${ws.id}/milestones`);
          totalUpdates += updates.length;
          totalChangeRequests += tickets.length;

          const memberEntries = Object.entries(ws.members || {});
          const ownerCount = memberEntries.filter(([, r]) => r === 'owner').length;
          const leadDevCount = memberEntries.filter(([, r]) => r === 'lead_dev').length;
          const ownerUid = ws.ownerId || memberEntries.find(([, r]) => r === 'owner')?.[0] || null;
          const ownerProfile = ownerUid ? ws.profiles?.[ownerUid] || store.get(`users/${ownerUid}`) : null;

          return {
            id: ws.id,
            name: ws.name,
            tagline: ws.businessProfile?.tagline || '',
            plan: effectiveWorkspacePlan(ws),
            ownerId: ownerUid,
            ownerName: ownerProfile?.name || ownerProfile?.displayName || 'Unassigned',
            ownerEmail: ownerProfile?.email || null,
            ownerCount,
            leadDevCount,
            memberCount: memberEntries.length,
            members: memberEntries.map(([uid, r]) => ({
              uid,
              role: r,
              name: ws.profiles?.[uid]?.name || store.get(`users/${uid}`)?.displayName || uid,
              email: ws.profiles?.[uid]?.email || store.get(`users/${uid}`)?.email || null,
            })),
            masterRepo: ws.masterRepoFullName || ws.github?.selectedRepo?.fullName || null,
            isPrivateRepo: Boolean(ws.github?.selectedRepo?.private),
            eventCount: updates.length,
            ticketCount: tickets.length,
            milestoneCount: milestones.length,
            createdAt: ws.createdAt || null,
          };
        })
        .sort(byDesc('createdAt'));

      const users = rawUsers
        .map((u) => {
          const plan = normalizePlan(u.plan);
          const status = normalizeAccountStatus(u.status);
          const wsList = rawWorkspaces.filter((w) => w.members?.[u.id]);
          return {
            uid: u.id,
            displayName: u.displayName || 'Unnamed User',
            email: u.email || null,
            photoURL: u.photoURL || null,
            plan,
            status,
            workspaceCount: wsList.length,
            workspaces: wsList.map((w) => ({ id: w.id, name: w.name, role: w.members[u.id] })),
            createdAt: u.createdAt || null,
            lastLoginAt: u.lastLoginAt || null,
          };
        })
        .sort(byDesc('createdAt'));

      const planBreakdown = { free: 0, solo: 0, studio: 0, team: 0, enterprise: 0 };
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
    },

    async adminSetUserPlan(uid, plan) {
      assertSuperAdmin();
      if (!PLAN_IDS.includes(plan)) throw new Error('Invalid plan');
      if (!store.get(`users/${uid}`)) throw new Error('User not found');
      store.update(`users/${uid}`, { plan, updatedAt: Date.now() });
      for (const ws of store.list('workspaces')) {
        if (ws.ownerId === uid || (!ws.ownerId && ws.members?.[uid] === 'lead_dev')) {
          store.update(`workspaces/${ws.id}`, { plan });
        }
      }
      return { ok: true, uid, plan };
    },

    async adminSetUserStatus(uid, status) {
      assertSuperAdmin();
      if (!ACCOUNT_STATUSES.includes(status)) throw new Error('Invalid account status');
      if (!store.get(`users/${uid}`)) throw new Error('User not found');
      store.update(`users/${uid}`, { status, updatedAt: Date.now() });
      return { ok: true, uid, status };
    },

    async adminDeleteUser(uid) {
      assertSuperAdmin();
      if (!uid || uid === 'devsync-super-admin') throw new Error('Invalid target user');
      for (const ws of store.list('workspaces')) {
        if (ws.members?.[uid]) {
          const members = { ...ws.members };
          const profiles = { ...ws.profiles };
          delete members[uid];
          delete profiles[uid];
          const nextOwner = ws.ownerId === uid ? Object.entries(members).find(([, r]) => r === 'owner')?.[0] || null : ws.ownerId;
          store.update(`workspaces/${ws.id}`, { members, profiles, ownerId: nextOwner });
          store.remove(`workspaces/${ws.id}/members/${uid}`);
        }
      }
      store.remove(`users/${uid}`);
      return { ok: true, uid };
    },

    async adminDeleteWorkspace(wsId) {
      assertSuperAdmin();
      const ws = store.get(wsPath(wsId));
      if (!ws) throw new Error('Workspace not found');
      const prevMaster = getMasterRepo(ws);
      if (prevMaster?.id) {
        const lock = store.get(`repoLocks/${prevMaster.id}`);
        if (lock?.workspaceId === wsId) store.remove(`repoLocks/${prevMaster.id}`);
      }
      for (const uid of Object.keys(ws.members || {})) {
        const uDoc = store.get(`users/${uid}`);
        if (uDoc) {
          store.update(`users/${uid}`, { workspaceIds: (uDoc.workspaceIds || []).filter((i) => i !== wsId) });
        }
      }
      for (const inv of store.list('invites')) {
        if (inv.workspaceId === wsId) store.remove(`invites/${inv.code}`);
      }
      store.remove(wsPath(wsId));
      return { ok: true, workspaceId: wsId };
    },

    async adminAddWorkspaceMember({ workspaceId, email, role }) {
      assertSuperAdmin();
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Enter a valid user email address');
      if (!ALL_ROLES.includes(role)) throw new Error('Invalid workspace role');
      const ws = store.get(wsPath(workspaceId));
      if (!ws) throw new Error('Workspace not found');
      const targetUser = store.list('users').find((u) => String(u.email || '').toLowerCase() === cleanEmail);
      if (!targetUser) throw new Error(`No DevBrief user found with email ${cleanEmail}`);
      const uid = targetUser.id;
      if (role === 'lead_dev' && ws.members?.[uid] !== 'lead_dev' && countLeadDevs(ws.members) >= MAX_LEAD_DEVS) {
        throw new Error(`This workspace already has the maximum of ${MAX_LEAD_DEVS} Lead Developers.`);
      }
      const displayName = targetUser.displayName || cleanEmail.split('@')[0];
      store.update(wsPath(workspaceId), {
        members: { ...(ws.members || {}), [uid]: role },
        profiles: {
          ...(ws.profiles || {}),
          [uid]: { name: displayName, title: '', whatsapp: '', email: cleanEmail },
        },
        ...(role === 'owner' && !ws.ownerId ? { ownerId: uid } : {}),
      });
      setMemberDoc(workspaceId, uid, { role, displayName, email: cleanEmail, joinedAt: Date.now() });
      const prevIds = targetUser.workspaceIds || [];
      if (!prevIds.includes(workspaceId)) {
        store.update(`users/${uid}`, { workspaceIds: [...prevIds, workspaceId] });
      }
      auditLog(workspaceId, {
        action: 'member.role_changed',
        actorUid: 'devsync-super-admin',
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'member',
        targetId: uid,
        summary: `Super Admin added ${displayName} (${cleanEmail}) directly as ${role}`,
      });
      return { ok: true, uid, displayName, email: cleanEmail, role };
    },

    async adminUpdateMemberRole({ workspaceId, targetUid, newRole }) {
      assertSuperAdmin();
      if (!ALL_ROLES.includes(newRole)) throw new Error('Invalid role');
      const ws = store.get(wsPath(workspaceId));
      if (!ws || !ws.members?.[targetUid]) throw new Error('Member not found');
      const prevRole = ws.members[targetUid];
      if (newRole === 'lead_dev' && prevRole !== 'lead_dev' && countLeadDevs(ws.members) >= MAX_LEAD_DEVS) {
        throw new Error(`A workspace can have at most ${MAX_LEAD_DEVS} Lead Developers.`);
      }
      store.update(wsPath(workspaceId), {
        members: { ...ws.members, [targetUid]: newRole },
        ...(newRole === 'owner' && !ws.ownerId ? { ownerId: targetUid } : {}),
      });
      setMemberDoc(workspaceId, targetUid, { role: newRole });
      auditLog(workspaceId, {
        action: 'member.role_changed',
        actorUid: 'devsync-super-admin',
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'member',
        targetId: targetUid,
        summary: `Super Admin changed ${ws.profiles?.[targetUid]?.name || targetUid}'s role from ${prevRole} to ${newRole}`,
      });
      return { ok: true, targetUid, newRole };
    },

    async adminRemoveWorkspaceMember({ workspaceId, targetUid }) {
      assertSuperAdmin();
      const ws = store.get(wsPath(workspaceId));
      if (!ws || !ws.members?.[targetUid]) throw new Error('Member not found');
      const targetName = ws.profiles?.[targetUid]?.name || targetUid;
      const targetRole = ws.members[targetUid];
      const members = { ...ws.members };
      const profiles = { ...ws.profiles };
      delete members[targetUid];
      delete profiles[targetUid];
      const nextOwner = ws.ownerId === targetUid ? Object.entries(members).find(([, r]) => r === 'owner')?.[0] || null : ws.ownerId;
      store.update(wsPath(workspaceId), { members, profiles, ownerId: nextOwner });
      store.remove(memberPath(workspaceId, targetUid));
      const uDoc = store.get(`users/${targetUid}`);
      if (uDoc) {
        store.update(`users/${targetUid}`, { workspaceIds: (uDoc.workspaceIds || []).filter((i) => i !== workspaceId) });
      }
      auditLog(workspaceId, {
        action: 'member.removed',
        actorUid: 'devsync-super-admin',
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'member',
        targetId: targetUid,
        summary: `Super Admin removed ${targetName} (${targetRole}) from workspace`,
      });
      return { ok: true, targetUid };
    },

    async adminManageInvites({ workspaceId, action, role, inviteCode }) {
      assertSuperAdmin();
      const ws = store.get(wsPath(workspaceId));
      if (!ws) throw new Error('Workspace not found');
      if (action === 'list') {
        const invites = store
          .list('invites')
          .filter((i) => i.workspaceId === workspaceId)
          .sort(byDesc('createdAt'));
        return { invites };
      }
      if (action === 'create') {
        if (!ALL_ROLES.includes(role)) throw new Error('Invalid invite role');
        const code = generateShortInviteCode();
        const inv = { code, workspaceId, workspaceName: ws.name, role, createdBy: 'devsync-super-admin', usedBy: null, createdAt: Date.now() };
        store.set(`invites/${code}`, inv);
        auditLog(workspaceId, {
          action: 'member.invited',
          actorUid: 'devsync-super-admin',
          actorName: 'Super Admin',
          actorRole: 'super_admin',
          targetType: 'invite',
          targetId: code,
          summary: `Super Admin generated ${role} invite code (${code})`,
        });
        return { ok: true, invite: inv };
      }
      if (action === 'revoke') {
        const cleanCode = String(inviteCode || '').trim().toUpperCase();
        store.remove(`invites/${cleanCode}`);
        auditLog(workspaceId, {
          action: 'member.invited',
          actorUid: 'devsync-super-admin',
          actorName: 'Super Admin',
          actorRole: 'super_admin',
          targetType: 'invite',
          targetId: cleanCode,
          summary: `Super Admin revoked invite code (${cleanCode})`,
        });
        return { ok: true, code: cleanCode };
      }
      throw new Error('Unsupported invite action');
    },

    // ---- Crypto Contribution & Support + Free 30-Day Pilot survey (Demo Mode: stored locally, no network) ----
    async submitCryptoContribution(data = {}) {
      await delay(300);
      const clean = sanitizeCryptoContribution(data);
      const id = generateId();
      const authed = resolveAuthUser();
      store.set(`cryptoContributions/${id}`, {
        ...clean,
        uid: authed?.uid || null,
        status: 'pending',
        createdAt: Date.now(),
      });
      return { ok: true, contributionId: id, status: 'pending' };
    },

    async adminGetCryptoContributions() {
      assertSuperAdmin();
      const contributions = store
        .list('cryptoContributions')
        .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
      return { ok: true, contributions };
    },

    async adminUpdateCryptoContributionStatus({ contributionId, status }) {
      assertSuperAdmin();
      if (!CONTRIBUTION_STATUSES.includes(status)) throw new Error('Status must be one of: pending, verified, credited');
      const existing = store.get(`cryptoContributions/${contributionId}`);
      if (!existing) throw new Error('Contribution not found');
      store.update(`cryptoContributions/${contributionId}`, { status, reviewedBy: 'devsync-super-admin', updatedAt: Date.now() });
      return { ok: true, contributionId, status, previousStatus: existing.status || 'pending' };
    },

    async joinPilotWaitlist(data = {}) {
      await delay(250);
      const clean = sanitizePilotWaitlist(data);
      const id = generateId();
      store.set(`pilotRequests/${id}`, {
        ...clean,
        planInterest: clean.interestedTier,
        pilotPriceUsd: PILOT_PRICE_USD,
        source: 'pilot_survey',
        status: 'new',
        createdAt: Date.now(),
      });
      return { ok: true, requestId: id, interestedTier: clean.interestedTier, pilotPriceUsd: PILOT_PRICE_USD };
    },

    async adminSetWorkspacePlan({ workspaceId, plan }) {
      assertSuperAdmin();
      if (!PLAN_IDS.includes(plan)) throw new Error('Invalid subscription plan');
      const ws = store.get(wsPath(workspaceId));
      if (!ws) throw new Error('Workspace not found');
      const prevPlan = ws.plan || 'free';
      store.update(wsPath(workspaceId), { plan, updatedAt: Date.now() });
      auditLog(workspaceId, {
        action: 'workspace.plan_changed',
        actorUid: 'devsync-super-admin',
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'workspace',
        targetId: workspaceId,
        summary: `Super Admin changed workspace plan from ${prevPlan} to ${plan}`,
      });
      return { ok: true, workspaceId, plan };
    },

    async adminResetWorkspaceGithub({ workspaceId, clearFeed = true }) {
      assertSuperAdmin();
      const ws = store.get(wsPath(workspaceId));
      if (!ws) throw new Error('Workspace not found');
      const prevMaster = getMasterRepo(ws);
      if (prevMaster?.id) {
        const lock = store.get(`repoLocks/${prevMaster.id}`);
        if (lock?.workspaceId === workspaceId) store.remove(`repoLocks/${prevMaster.id}`);
      }
      store.update(wsPath(workspaceId), { github: null, githubStatus: 'disconnected', ...masterRepoFields(null, null) });
      let wiped = false;
      if (clearFeed !== false) {
        wipeFeed(workspaceId);
        wiped = true;
      }
      auditLog(workspaceId, {
        action: 'repo.disconnected',
        actorUid: 'devsync-super-admin',
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        targetType: 'repository',
        targetId: String(prevMaster?.id || 'none'),
        summary: `Super Admin force-disconnected ${prevMaster?.fullName || 'GitHub'} and released repo lock${wiped ? ' (feed cleared)' : ' (feed kept)'}`,
      });
      return { ok: true, workspaceId, releasedRepoId: prevMaster?.id || null, wiped };
    },

    async adminLookupUser({ query: q }) {
      assertSuperAdmin();
      const needle = String(q || '').trim().toLowerCase();
      if (!needle) return { users: [] };
      const rawWorkspaces = store.list('workspaces');
      const users = store
        .list('users')
        .filter((u) => u.id !== 'devsync-super-admin')
        .filter(
          (u) =>
            u.id.toLowerCase().includes(needle) ||
            String(u.displayName || '').toLowerCase().includes(needle) ||
            String(u.email || '').toLowerCase().includes(needle),
        )
        .map((u) => ({
          uid: u.id,
          displayName: u.displayName || 'User',
          email: u.email || null,
          plan: normalizePlan(u.plan),
          status: normalizeAccountStatus(u.status),
          githubInstallationId: u.githubInstallationId ?? null,
          githubAccountLogin: u.githubAccountLogin ?? null,
          workspaces: rawWorkspaces
            .filter((w) => w.members?.[u.id])
            .map((w) => ({ id: w.id, name: w.name || w.id, role: w.members[u.id] })),
        }));
      return { users };
    },

    async adminClearUserGithubInstall({ targetUid }) {
      assertSuperAdmin();
      const u = store.get(`users/${targetUid}`);
      const prevInstallId = u?.githubInstallationId ?? null;
      store.update(`users/${targetUid}`, { githubInstallationId: null, githubAccountLogin: null, updatedAt: Date.now() });
      return { ok: true, targetUid, clearedInstallationId: prevInstallId };
    },

    async adminGetPlatformAiConfig() {
      assertSuperAdmin();
      const recommendedStageModels = {
        drafter: {
          primary: 'openrouter:nvidia/nemotron-3.5-lightning:free',
          fallbacks: [
            'openrouter:nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
            'openrouter:openrouter/free',
          ],
        },
        critics: {
          primary: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
          fallbacks: [
            'openrouter:nvidia/nemotron-3.5-super-vl:free',
            'openrouter:openrouter/free',
          ],
        },
        leadEditor: {
          primary: 'openrouter:nvidia/nemotron-3.5-super-vl:free',
          fallbacks: [
            'openrouter:nvidia/nemotron-3.5-lightning:free',
            'openrouter:openrouter/free',
          ],
        },
      };
      const savedKeys = store.get('platformAiVault/keys')?.keys || {};
      const defaultSources = {
        openrouter: { provider: 'openrouter', masked: 'sk-or-...16d3', source: 'env_secret', updatedAt: null },
        opencode: { provider: 'opencode', masked: 'oc_...wM-T', source: 'env_secret', updatedAt: null },
        gemini: { provider: 'gemini', masked: null, source: 'not_set', updatedAt: null },
        deepseek: { provider: 'deepseek', masked: null, source: 'not_set', updatedAt: null },
        openai: { provider: 'openai', masked: null, source: 'not_set', updatedAt: null },
        anthropic: { provider: 'anthropic', masked: null, source: 'not_set', updatedAt: null },
      };
      const keys = {};
      for (const p of Object.keys(defaultSources)) {
        keys[p] = savedKeys[p] ? { provider: p, ...savedKeys[p] } : defaultSources[p];
      }
      const stageModels = store.get('platformConfig/aiDefaults')?.stageModels || recommendedStageModels;
      return { ok: true, keys, stageModels, recommendedStageModels };
    },

    async adminSavePlatformApiKey({ provider, apiKey }) {
      assertSuperAdmin();
      const clean = String(apiKey || '').trim();
      if (clean.length < 8) throw new Error('API key must be at least 8 characters');
      const sep = clean.search(/[-_]/);
      const masked = `${clean.slice(0, sep > 0 && sep <= 3 ? sep + 1 : 3)}...${clean.slice(-4)}`;
      const existing = store.get('platformAiVault/keys') || { keys: {} };
      const now = Date.now();
      store.set('platformAiVault/keys', {
        keys: { ...(existing.keys || {}), [provider]: { masked, source: 'admin_vault', updatedAt: now } },
        updatedAt: now,
      });
      return { ok: true, provider, masked, source: 'admin_vault', updatedAt: now };
    },

    async adminDeletePlatformApiKey({ provider }) {
      assertSuperAdmin();
      const existing = store.get('platformAiVault/keys') || { keys: {} };
      const next = { ...(existing.keys || {}) };
      delete next[provider];
      store.set('platformAiVault/keys', { keys: next, updatedAt: Date.now() });
      return { ok: true, provider, deleted: true };
    },

    async adminTestPlatformProvider({ provider, model = '' }) {
      assertSuperAdmin();
      await delay(320);
      const cfg = await this.adminGetPlatformAiConfig();
      const meta = cfg.keys?.[provider];
      if (!meta || meta.source === 'not_set') {
        return { ok: false, status: 401, latencyMs: 120, provider, model: model || 'default', error: `No API key configured for ${provider}` };
      }
      return { ok: true, status: 200, latencyMs: 410, provider, model: model || 'openrouter/free', error: null };
    },

    async adminUpdateGlobalRoleModels({ stageModels, paidStageModels } = {}) {
      assertSuperAdmin();
      const prev = store.get('platformConfig/aiDefaults') || {};
      const next = {
        ...prev,
        ...(stageModels ? { stageModels } : {}),
        ...(paidStageModels ? { paidStageModels } : {}),
        updatedAt: Date.now(),
      };
      store.set('platformConfig/aiDefaults', next);
      return { ok: true, stageModels: next.stageModels, paidStageModels: next.paidStageModels };
    },

    async adminGetAiUsageOverview() {
      assertSuperAdmin();
      const now = new Date();
      const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      const workspaces = store.list('workspaces').map((ws, i) => {
        const plan = normalizePlan(ws.plan);
        const quotaOverride = typeof ws.aiConfig?.quotaOverride === 'number' ? ws.aiConfig.quotaOverride : null;
        const quotaLimit = quotaOverride != null ? quotaOverride : getMonthlyAiQuota(plan);
        const u = store.get(`${wsPath(ws.id)}/aiUsage/${month}`) || {
          managedRunsUsed: i === 0 ? 0 : 4,
          freeFallbackRunsUsed: i === 0 ? 11 : 6,
          byokRunsUsed: i === 0 ? 3 : 0,
          fallbackFailures: i === 0 ? 1 : 0,
        };
        const total = u.managedRunsUsed + u.freeFallbackRunsUsed + u.byokRunsUsed;
        return {
          workspaceId: ws.id,
          workspaceName: ws.name || ws.id,
          plan,
          freeRuns: u.freeFallbackRunsUsed,
          paidRuns: u.managedRunsUsed,
          byokRuns: u.byokRunsUsed,
          fallbackFailures: u.fallbackFailures || 0,
          fallbackRate: total > 0 ? Math.round(((u.fallbackFailures || 0) / total) * 100) : 0,
          quotaLimit,
          quotaOverride,
          paidModelsEnabled: Boolean(ws.aiConfig?.paidModelsEnabled),
        };
      });
      return { ok: true, month, workspaces };
    },

    async adminUpdateWorkspaceAiLimits({ workspaceId, quotaOverride, resetUsage = false, paidModelsEnabled }) {
      assertSuperAdmin();
      const ws = store.get(wsPath(workspaceId));
      if (!ws) throw new Error('Workspace not found');
      const nextAiConfig = { ...(ws.aiConfig || {}) };
      if (quotaOverride === null || quotaOverride === '') {
        delete nextAiConfig.quotaOverride;
      } else if (typeof quotaOverride === 'number' && Number.isFinite(quotaOverride) && quotaOverride >= 0) {
        nextAiConfig.quotaOverride = Math.round(quotaOverride);
      }
      if (typeof paidModelsEnabled === 'boolean') {
        nextAiConfig.paidModelsEnabled = paidModelsEnabled;
      }
      store.update(wsPath(workspaceId), { aiConfig: nextAiConfig });
      if (resetUsage) {
        const now = new Date();
        const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
        store.set(`${wsPath(workspaceId)}/aiUsage/${month}`, {
          month,
          managedRunsUsed: 0,
          freeFallbackRunsUsed: 0,
          byokRunsUsed: 0,
          fallbackFailures: 0,
          updatedAt: Date.now(),
        });
      }
      return {
        ok: true,
        workspaceId,
        quotaOverride: nextAiConfig.quotaOverride ?? null,
        paidModelsEnabled: Boolean(nextAiConfig.paidModelsEnabled),
        resetUsage: Boolean(resetUsage),
      };
    },

    async adminGetPaidModelRequests() {
      assertSuperAdmin();
      const saved = store.list('paidModelRequests').sort(byDesc('createdAt'));
      if (saved.length > 0) return { ok: true, requests: saved };
      return {
        ok: true,
        requests: [
          {
            id: 'pmr-demo-1',
            workspaceId: 'demo-acme',
            workspaceName: 'Acme Coffee Co.',
            requesterName: 'Sam Rivera',
            requesterRole: 'lead_dev',
            contactInfo: 'sam@acmecoffee.example.com',
            notes: 'Interested in enabling Claude 3.5 Sonnet for executive launch updates.',
            status: 'pending',
            createdAt: Date.now() - 3 * 3600_000,
          },
        ],
      };
    },

    async adminUpdatePaidModelRequestStatus({ requestId, status }) {
      assertSuperAdmin();
      if (store.get(`paidModelRequests/${requestId}`)) {
        store.update(`paidModelRequests/${requestId}`, { status, updatedAt: Date.now() });
      }
      return { ok: true, requestId, status };
    },
  };
}
