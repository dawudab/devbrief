import {
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCustomToken,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  updateProfile,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  FieldPath,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getFirebase } from '@/config/firebase';
import { creatorRoleFor, validateSelfRoleChange } from '@shared/roles.js';
import { withSemanticCheck } from '@shared/translator-core.js';
import {
  canAddWorkspaceMember,
  canCreateWorkspace,
  normalizeAccountStatus,
  normalizePlan,
  planLimitMessage,
  resolveEffectivePlan,
} from '@shared/plans.js';
import { normalizeEmail, normalizeWhatsapp } from '@/lib/contact';
import { generateInviteCode, generateShortInviteCode } from './ids';

function toPlain(snap) {
  const data = snap.data({ serverTimestamps: 'estimate' });
  const out = { id: snap.id, ...data };
  for (const key of [
    'createdAt',
    'updatedAt',
    'receivedAt',
    'connectedAt',
    'approvedAt',
    'publishedAt',
    'observedAt',
    'semanticVerifiedAt',
    'loggedAt',
    'joinedAt',
    'lastSeen',
    'lastLoginAt',
  ]) {
    if (data?.[key]?.toMillis) out[key] = data[key].toMillis();
  }
  if (data?.github?.connectedAt?.toMillis) {
    out.github = { ...data.github, connectedAt: data.github.connectedAt.toMillis() };
  }
  return out;
}

function listen(q, cb, onError) {
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map(toPlain)),
    (err) => {
      console.error('[DevBrief] Firestore listener error', err);
      onError?.(err);
      cb([]);
    },
  );
}

function shouldUseRedirectAuth() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isIpadDesktopUa = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  const isStandalone =
    (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) ||
    navigator.standalone === true;
  return isMobileUa || isIpadDesktopUa || isStandalone;
}

export function createFirestoreBackend() {
  const { auth, db, functions } = getFirebase();
  const call = async (name, data) => (await httpsCallable(functions, name)(data)).data;
  const ws = (wsId) => doc(db, 'workspaces', wsId);

  async function appendAuditLog(wsId, { action, actorUid, actorName, actorRole, targetType, targetId, summary }) {
    const uid = actorUid || auth.currentUser?.uid;
    if (!wsId || !uid || !actorRole) return;
    try {
      await setDoc(doc(collection(ws(wsId), 'auditLogs')), {
        action,
        actorUid: uid,
        actorName: String(actorName || auth.currentUser?.displayName || 'Member').slice(0, 100),
        actorRole,
        targetType: String(targetType || 'workspace').slice(0, 40),
        targetId: String(targetId || wsId).slice(0, 128),
        summary: String(summary || action).slice(0, 500),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Best-effort audit logging
    }
  }

  return {
    mode: 'firebase',

    onAuthChange(cb) {
      getRedirectResult(auth).catch((err) => {
        console.warn('[DevBrief] Google redirect sign-in failed', err);
      });
      return onAuthStateChanged(auth, async (u) => {
        if (!u) {
          cb(null);
          return;
        }
        const tokenResult = await u.getIdTokenResult().catch(() => null);
        const isSuperAdmin = Boolean(tokenResult?.claims?.admin);
        cb({
          uid: u.uid,
          displayName: u.displayName || (isSuperAdmin ? 'Super Admin' : 'Guest'),
          email: u.email || null,
          photoURL: u.photoURL || null,
          isAnonymous: u.isAnonymous,
          isSuperAdmin,
        });
      });
    },

    async signInWithGoogle() {
      const provider = new GoogleAuthProvider();
      // Mobile browsers and iOS in-app webviews often close or block popups before OAuth completes.
      if (shouldUseRedirectAuth()) {
        await signInWithRedirect(auth, provider);
        return;
      }
      try {
        await signInWithPopup(auth, provider);
      } catch (err) {
        if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, provider);
          return;
        }
        throw err;
      }
    },

    async signInAsGuest(name) {
      const cred = await signInAnonymously(auth);
      if (name) await updateProfile(cred.user, { displayName: name });
    },

    async adminLogin({ username, password }) {
      const cleanUser = String(username || '').trim();
      const cleanPass = String(password || '');
      if (!cleanUser || !cleanPass) {
        throw new Error('Enter both admin username and password');
      }
      try {
        const { token } = await call('adminLogin', { username: cleanUser, password: cleanPass });
        if (!token) throw new Error('Failed to issue Super Admin token');
        const cred = await signInWithCustomToken(auth, token);
        await cred.user.getIdToken(true);
        return { ok: true };
      } catch (err) {
        if (err?.code === 'functions/not-found') {
          throw new Error(
            'Admin login Cloud Function is not deployed yet. Run firebase deploy --only functions.',
          );
        }
        throw err;
      }
    },

    signOut: () => fbSignOut(auth),

    async ensureUserAccount(user) {
      if (!user || user.isSuperAdmin) return;
      const userRef = doc(db, 'users', user.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            workspaceIds: [],
            plan: 'free',
            status: 'active',
            displayName: user.displayName || 'Member',
            email: user.email || null,
            photoURL: user.photoURL || null,
            createdAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          });
        } else if (snap.data()?.status !== 'suspended') {
          await updateDoc(userRef, {
            displayName: user.displayName || snap.data().displayName || 'Member',
            email: user.email || snap.data().email || null,
            photoURL: user.photoURL || snap.data().photoURL || null,
            lastLoginAt: serverTimestamp(),
          }).catch(() => {});
        }
      } catch {
        // Ignore transient offline errors; snapshot listener will keep state in sync.
      }
    },

    subscribeUserAccount(uid, cb) {
      return onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          const d = snap.exists() ? toPlain(snap) : null;
          cb({
            uid,
            plan: normalizePlan(d?.plan),
            status: normalizeAccountStatus(d?.status),
            workspaceIds: d?.workspaceIds || [],
            displayName: d?.displayName || null,
            email: d?.email || null,
            githubInstallationId: d?.githubInstallationId ?? null,
            githubAccountLogin: d?.githubAccountLogin ?? null,
          });
        },
        () => cb({ uid, plan: 'free', status: 'active', workspaceIds: [], githubInstallationId: null, githubAccountLogin: null }),
      );
    },

    async updateUserProfile(user, { displayName, title = '', whatsapp = '', email = '' }, workspaceIds = []) {
      const cleanName = (displayName || '').trim() || user.displayName || 'Member';
      if (auth.currentUser && auth.currentUser.displayName !== cleanName) {
        await updateProfile(auth.currentUser, { displayName: cleanName });
      }
      const cleanMail = normalizeEmail(email);
      const profileEntry = {
        name: cleanName,
        title: (title || '').trim().slice(0, 80),
        whatsapp: normalizeWhatsapp(whatsapp),
        email: cleanMail,
      };
      await Promise.all([
        ...workspaceIds.map((wsId) => updateDoc(ws(wsId), { [`profiles.${user.uid}`]: profileEntry })),
        updateDoc(doc(db, 'users', user.uid), {
          displayName: cleanName,
          email: cleanMail || user.email || null,
          updatedAt: serverTimestamp(),
        }).catch(() => {}),
      ]);
      return { displayName: cleanName };
    },

    /** Self-service role switch between developer / team_member / investor (never owner or lead_dev). */
    async updateMyRole(wsId, uid, newRole, currentRole) {
      const error = validateSelfRoleChange({ currentRole, newRole });
      if (error) throw new Error(error);
      const batch = writeBatch(db);
      batch.update(ws(wsId), { [`members.${uid}`]: newRole });
      batch.set(doc(ws(wsId), 'members', uid), { role: newRole }, { merge: true });
      await batch.commit();
    },

    subscribeMembers(wsId, cb) {
      return listen(collection(ws(wsId), 'members'), cb);
    },

    /** Heartbeat: `memberships` is [{ id: workspaceId, role }]. */
    async updatePresence(memberships, uid, isOnline) {
      await Promise.all(
        memberships.map(({ id, role }) =>
          setDoc(doc(ws(id), 'members', uid), { role, isOnline, lastSeen: serverTimestamp() }, { merge: true }).catch(() => {}),
        ),
      );
    },

    subscribeMyWorkspaces(uid, cb) {
      let inner = [];
      let graceTimer = null;
      const stopInner = () => {
        clearTimeout(graceTimer);
        inner.forEach((u) => u());
        inner = [];
      };
      const outer = onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          stopInner();
          if (snap.data()?.status === 'suspended') return cb([]);
          const ids = (snap.data()?.workspaceIds || []).slice(0, 50);
          if (!ids.length) return cb([]);
          const results = new Map();
          const emitNow = () => cb(ids.map((id) => results.get(id)).filter(Boolean));
          const emitIfComplete = () => {
            if (results.size === ids.length) {
              clearTimeout(graceTimer);
              emitNow();
            }
          };
          graceTimer = setTimeout(emitNow, 2000);
          inner = ids.map((id) =>
            onSnapshot(
              ws(id),
              (s) => {
                const w = s.data();
                results.set(id, w?.members?.[uid] ? { id, name: w.name, role: w.members[uid] } : null);
                emitIfComplete();
              },
              () => {
                results.set(id, null);
                emitIfComplete();
              },
            ),
          );
        },
        () => cb([]),
      );
      return () => {
        stopInner();
        outer();
      };
    },

    subscribeWorkspace(wsId, cb) {
      return onSnapshot(ws(wsId), (snap) => cb(snap.exists() ? toPlain(snap) : null), () => cb(null));
    },

    async createWorkspace(user, name, creatorRole = 'owner', extras = {}) {
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      const userData = userSnap.exists() ? userSnap.data() : null;
      if (userData?.status === 'suspended') {
        throw new Error('Your account has been suspended');
      }
      const userPlan = normalizePlan(userData?.plan);
      const existingIds = (userData?.workspaceIds || []).slice(0, 50);
      if (existingIds.length > 0) {
        const wsSnaps = await Promise.all(existingIds.map((id) => getDoc(ws(id)).catch(() => null)));
        const ownedCount = wsSnaps.filter((s) => {
          const r = s?.exists?.() ? s.data()?.members?.[user.uid] : null;
          return r === 'owner' || r === 'lead_dev';
        }).length;
        if (!canCreateWorkspace(userPlan, ownedCount)) {
          throw new Error(planLimitMessage(userPlan, 'workspaces'));
        }
      }

      // Developers who create a workspace become its Lead Dev so they immediately control the master repo.
      const role = creatorRoleFor(creatorRole);
      const displayName = user.displayName || (role === 'owner' ? 'Owner' : 'Lead Developer');
      const ref = doc(collection(db, 'workspaces'));
      const batch = writeBatch(db);
      batch.set(ref, {
        name: name.trim(),
        ownerId: role === 'owner' ? user.uid : null,
        members: { [user.uid]: role },
        profiles: { [user.uid]: { name: displayName, title: '', whatsapp: '', email: '' } },
        inviteCode: generateInviteCode(),
        ticketCounter: 0,
        github: null,
        githubInstallationId: null,
        masterRepoId: null,
        masterRepoFullName: null,
        masterRepoPrivate: null,
        businessProfile: extras.businessProfile || { tagline: '', industry: '' },
        workspaceLinks: extras.workspaceLinks || { productionUrl: '', stagingUrl: '', designUrl: '' },
        deletionRequest: null,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(ws(ref.id), 'members', user.uid), {
        role,
        displayName,
        joinedAt: serverTimestamp(),
      });
      if (userSnap.exists()) {
        batch.update(userRef, { workspaceIds: arrayUnion(ref.id) });
      } else {
        batch.set(userRef, {
          workspaceIds: [ref.id],
          plan: 'free',
          status: 'active',
          displayName,
          email: user.email || null,
          photoURL: user.photoURL || null,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return ref.id;
    },

    async updateWorkspace(wsId, patch) {
      await updateDoc(ws(wsId), patch);
    },

    async deleteWorkspace(wsId) {
      await call('deleteWorkspace', { workspaceId: wsId });
    },

    async requestWorkspaceDeletion(wsId, reason, actor) {
      await updateDoc(ws(wsId), {
        deletionRequest: {
          status: 'pending',
          requestedBy: { uid: actor.uid, name: actor.displayName },
          requestedAt: Date.now(),
          reason: (reason || '').trim(),
        },
      });
    },

    async resolveDeletionRequest(wsId, status) {
      await updateDoc(ws(wsId), {
        deletionRequest: status === 'clear' ? null : { status, resolvedAt: Date.now() },
      });
    },

    async joinWorkspace(code) {
      const { workspaceId } = await call('joinWorkspace', { inviteCode: code.trim().toUpperCase() });
      return workspaceId;
    },

    subscribeInvites(wsId, cb) {
      return listen(query(collection(db, 'invites'), where('workspaceId', '==', wsId)), (list) =>
        cb([...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))),
      );
    },

    async createInvite(wsId, workspaceName, role, creatorUid) {
      const [wsSnap, userSnap] = await Promise.all([
        getDoc(ws(wsId)),
        getDoc(doc(db, 'users', creatorUid)).catch(() => null),
      ]);
      if (wsSnap.exists()) {
        const wsData = wsSnap.data();
        const wsPlan = resolveEffectivePlan(wsData?.plan, userSnap?.data?.()?.plan);
        if (!canAddWorkspaceMember(wsPlan, Object.keys(wsData?.members || {}).length)) {
          throw new Error('Free plan workspaces support up to 3 members (Pro — Coming Soon)');
        }
      }
      const code = generateShortInviteCode();
      await setDoc(doc(db, 'invites', code), {
        code,
        workspaceId: wsId,
        workspaceName,
        role,
        createdBy: creatorUid,
        usedBy: null,
        createdAt: serverTimestamp(),
      });
      const creatorRole = wsSnap.exists() ? wsSnap.data()?.members?.[creatorUid] : null;
      const creatorName = (wsSnap.exists() ? wsSnap.data()?.profiles?.[creatorUid]?.name : null) || auth.currentUser?.displayName || 'Member';
      await appendAuditLog(wsId, {
        action: 'member.invited',
        actorUid: creatorUid,
        actorName: creatorName,
        actorRole: creatorRole,
        targetType: 'invite',
        targetId: code,
        summary: `Created ${role} invite code (${code})`,
      });
      return code;
    },

    async deleteInvite(code) {
      await deleteDoc(doc(db, 'invites', code));
    },

    updateMemberRole: (wsId, targetUid, role) => call('updateMemberRole', { workspaceId: wsId, targetUid, role }),
    removeMember: (wsId, targetUid) => call('removeMember', { workspaceId: wsId, targetUid }),

    subscribeUpdates(wsId, cb, { includeDrafts = false } = {}) {
      const col = collection(ws(wsId), 'updates');
      const q = includeDrafts
        ? query(col, orderBy('createdAt', 'desc'), limit(100))
        : query(col, where('publishStatus', '==', 'published'), orderBy('createdAt', 'desc'), limit(100));
      return listen(q, cb);
    },

    async updateDraftSummary(wsId, updateId, nextSummary, sourceUpdate) {
      const checked = withSemanticCheck(nextSummary, sourceUpdate || {});
      await updateDoc(doc(ws(wsId), 'updates', updateId), {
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
      const checked = withSemanticCheck(summary, sourceUpdate || {});
      if (checked.hasSemanticWarning && !verifiedMismatch) {
        throw new Error('Resolve the semantic mismatch warning or confirm you verified this matches the code before publishing.');
      }
      const publisherName = (author?.displayName || 'Developer').trim().slice(0, 100);
      await updateDoc(doc(ws(wsId), 'updates', updateId), {
        summary: checked,
        draftSummary: checked,
        publishedSummary: checked,
        publishStatus: 'published',
        publishedByUid: author.uid,
        publishedByName: publisherName,
        publishedAt: serverTimestamp(),
        hasSemanticWarning: Boolean(checked.hasSemanticWarning),
        semanticWarnings: checked.semanticWarnings || [],
        semanticVerifiedByUid: checked.hasSemanticWarning && verifiedMismatch ? author.uid : null,
        semanticVerifiedByName: checked.hasSemanticWarning && verifiedMismatch ? publisherName : null,
        semanticVerifiedAt: checked.hasSemanticWarning && verifiedMismatch ? serverTimestamp() : null,
      });
      await appendAuditLog(wsId, {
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
      await updateDoc(doc(ws(wsId), 'updates', updateId), new FieldPath('reactions', emoji), active ? arrayRemove(uid) : arrayUnion(uid));
    },

    async setUpdateApproval(wsId, updateId, { approvalStatus, approvalNote = null }, author) {
      await updateDoc(doc(ws(wsId), 'updates', updateId), {
        approvalStatus,
        approvalNote: approvalNote || null,
        approvedBy: { uid: author.uid, name: author.displayName },
        approvedAt: serverTimestamp(),
      });
      if (approvalStatus === 'approved' || approvalStatus === 'changes_requested') {
        await appendAuditLog(wsId, {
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

    /** Lead Dev only (enforced by rules): removes a feed post and its comment thread. */
    async deleteFeedEvent(wsId, eventId, author = null) {
      const updateRef = doc(ws(wsId), 'updates', eventId);
      const comments = await getDocs(collection(updateRef, 'comments'));
      const batch = writeBatch(db);
      comments.docs.slice(0, 450).forEach((c) => batch.delete(c.ref));
      batch.delete(updateRef);
      await batch.commit();
      await appendAuditLog(wsId, {
        action: 'update.deleted',
        actorUid: author?.uid || auth.currentUser?.uid,
        actorName: author?.displayName || auth.currentUser?.displayName || 'Lead Developer',
        actorRole: author?.role || 'lead_dev',
        targetType: 'update',
        targetId: eventId,
        summary: `Deleted feed post ${eventId} and its comments`,
      });
    },

    retranslateUpdate: (wsId, updateId) => call('retranslateUpdate', { workspaceId: wsId, updateId }),
    retranslateAllUpdates: (wsId) => call('retranslateAllUpdates', { workspaceId: wsId }),
    translatePreview: (wsId, change) => call('translatePreview', { workspaceId: wsId, change }),
    restyleUpdateWithPreset: (wsId, updateId, preset, { force = false } = {}) =>
      call('restyleUpdateWithPreset', { workspaceId: wsId, updateId, preset, force: force === true }),
    runCouncilOnUpdate: (wsId, updateId, opts = {}) =>
      call('runCouncilOnUpdate', { workspaceId: wsId, updateId, ...opts }),
    updateWorkspaceAiConfig: (wsId, patch) =>
      call('updateWorkspaceAiConfig', { workspaceId: wsId, ...patch }),
    getMyWorkspaceAiPrefs: (wsId) => call('getMyWorkspaceAiPrefs', { workspaceId: wsId }),
    saveMyWorkspaceAiPrefs: (wsId, patch) =>
      call('saveMyWorkspaceAiPrefs', { workspaceId: wsId, ...patch }),
    saveMyWorkspaceApiKey: (wsId, provider, apiKey) =>
      call('saveMyWorkspaceApiKey', { workspaceId: wsId, provider, apiKey }),
    deleteMyWorkspaceApiKey: (wsId, provider) =>
      call('deleteMyWorkspaceApiKey', { workspaceId: wsId, provider }),
    getWorkspaceAiQuota: (wsId) => call('getWorkspaceAiQuota', { workspaceId: wsId }),
    requestPaidModels: (wsId, { contactInfo, notes = '' }) =>
      call('requestPaidModels', { workspaceId: wsId, contactInfo, notes }),

    async getCustomAiConfig(wsId) {
      const snap = await getDoc(doc(ws(wsId), 'private', 'aiConfig'));
      return snap.exists() ? snap.data() : null;
    },

    async setCustomAiConfig(wsId, config) {
      const ref = doc(ws(wsId), 'private', 'aiConfig');
      if (!config) {
        await deleteDoc(ref).catch(() => {});
        return;
      }
      await setDoc(ref, config);
    },

    subscribeComments(wsId, updateId, cb) {
      return listen(query(collection(ws(wsId), 'updates', updateId, 'comments'), orderBy('createdAt', 'asc')), cb);
    },

    async addComment(wsId, updateId, { text, parentId = null }, author) {
      const updateRef = doc(ws(wsId), 'updates', updateId);
      const batch = writeBatch(db);
      batch.set(doc(collection(updateRef, 'comments')), {
        text: text.trim(),
        parentId,
        authorId: author.uid,
        authorName: author.displayName,
        authorPhoto: author.photoURL || null,
        authorRole: author.role,
        createdAt: serverTimestamp(),
      });
      batch.update(updateRef, { commentCount: increment(1) });
      await batch.commit();
    },

    subscribeTickets(wsId, cb) {
      return listen(query(collection(ws(wsId), 'tickets'), orderBy('createdAt', 'desc')), cb);
    },

    async createTicket(wsId, { title, description, priority, kind = 'change_request', milestoneId = null }, author) {
      return runTransaction(db, async (tx) => {
        const wsSnap = await tx.get(ws(wsId));
        const number = (wsSnap.data()?.ticketCounter || 0) + 1;
        const ref = doc(collection(ws(wsId), 'tickets'));
        tx.update(ws(wsId), { ticketCounter: number });
        tx.set(ref, {
          number,
          title: title.trim(),
          description: description.trim(),
          priority,
          kind,
          milestoneId: milestoneId || null,
          status: 'todo',
          createdBy: { uid: author.uid, name: author.displayName },
          linkedCommit: null,
          activity: [{ type: 'created', by: author.displayName, at: Date.now() }],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return ref.id;
      });
    },

    async updateTicket(wsId, ticketId, patch, actor, activityEntry) {
      await updateDoc(doc(ws(wsId), 'tickets', ticketId), {
        ...patch,
        ...(activityEntry ? { activity: arrayUnion({ ...activityEntry, by: actor.displayName, at: Date.now() }) } : {}),
        updatedAt: serverTimestamp(),
      });
    },

    subscribeMilestones(wsId, cb) {
      return listen(query(collection(ws(wsId), 'milestones'), orderBy('order', 'asc')), cb);
    },

    async createMilestone(wsId, { title, description = '', targetDate = null, order = 0 }, uid) {
      const ref = doc(collection(ws(wsId), 'milestones'));
      await setDoc(ref, {
        title: title.trim(),
        description: description.trim(),
        targetDate: targetDate || null,
        order,
        progress: 0,
        status: 'planned',
        linkedUpdateIds: [],
        linkedTicketIds: [],
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },

    async updateMilestone(wsId, milestoneId, patch) {
      await updateDoc(doc(ws(wsId), 'milestones', milestoneId), { ...patch, updatedAt: serverTimestamp() });
    },

    async deleteMilestone(wsId, milestoneId) {
      await deleteDoc(doc(ws(wsId), 'milestones', milestoneId));
    },

    subscribeWeeklyDigests(wsId, cb) {
      return listen(query(collection(ws(wsId), 'weeklyDigests'), orderBy('createdAt', 'desc'), limit(10)), cb);
    },

    async startGithubInstall(wsId) {
      try {
        localStorage.setItem('pendingGithubWorkspaceId', wsId);
      } catch {
        // ignore storage errors
      }
      const { url } = await call('createInstallUrl', { workspaceId: wsId, returnUrl: window.location.origin });
      window.location.assign(url);
      return { redirected: true };
    },
    listGithubRepos: (wsId) => call('listGithubRepos', { workspaceId: wsId }),
    selectRepository: (wsId, repoId) => call('selectRepository', { workspaceId: wsId, repoId }),
    syncGithubInstallation: (wsId, installationId, code) => call('syncGithubInstallation', { workspaceId: wsId, installationId, code }),
    disconnectGithub: (wsId) => call('disconnectGithub', { workspaceId: wsId }),

    subscribeWebhookLogs(wsId, cb) {
      return listen(query(collection(ws(wsId), 'webhookLogs'), orderBy('receivedAt', 'desc'), limit(50)), cb);
    },

    subscribeAuditLogs(wsId, cb) {
      return listen(query(collection(ws(wsId), 'auditLogs'), orderBy('createdAt', 'desc'), limit(100)), cb);
    },

    simulateEvent: (wsId) => call('simulateEvent', { workspaceId: wsId }),

    async submitPilotRequest({ name, company, contactType = 'email', contact, planInterest = 'pilot_30_day', notes = '' }) {
      const ref = doc(collection(db, 'pilotRequests'));
      await setDoc(ref, {
        name: String(name || '').trim().slice(0, 100),
        company: String(company || '').trim().slice(0, 120),
        contactType: contactType === 'whatsapp' ? 'whatsapp' : 'email',
        contact: String(contact || '').trim().slice(0, 140),
        planInterest: ['pilot_30_day', 'solo', 'studio', 'team', 'enterprise', 'pro', 'agency'].includes(planInterest)
          ? planInterest
          : 'pilot_30_day',
        notes: String(notes || '').trim().slice(0, 1000),
        status: 'new',
        createdAt: serverTimestamp(),
      });
      return { id: ref.id };
    },

    // ---- Super Admin Callables (require request.auth.token.admin === true) ----------------------
    adminGetDashboard: () => call('adminGetDashboard', {}),
    adminGetAuditLogs: (filters = {}) => call('adminGetAuditLogs', filters),
    async adminGetPilotRequests() {
      const snap = await getDocs(query(collection(db, 'pilotRequests'), orderBy('createdAt', 'desc'), limit(200)));
      return { requests: snap.docs.map(toPlain) };
    },
    adminSetUserPlan: (uid, plan) => call('adminSetUserPlan', { uid, plan }),
    adminSetUserStatus: (uid, status) => call('adminSetUserStatus', { uid, status }),
    adminDeleteUser: (uid) => call('adminDeleteUser', { uid }),
    adminDeleteWorkspace: (wsId) => call('adminDeleteWorkspace', { workspaceId: wsId }),
    adminAddWorkspaceMember: ({ workspaceId, email, role }) => call('adminAddWorkspaceMember', { workspaceId, email, role }),
    adminUpdateMemberRole: ({ workspaceId, targetUid, newRole }) => call('adminUpdateMemberRole', { workspaceId, targetUid, newRole }),
    adminRemoveWorkspaceMember: ({ workspaceId, targetUid }) => call('adminRemoveWorkspaceMember', { workspaceId, targetUid }),
    adminManageInvites: ({ workspaceId, action, role, inviteCode }) => call('adminManageInvites', { workspaceId, action, role, inviteCode }),
    adminSetWorkspacePlan: ({ workspaceId, plan }) => call('adminSetWorkspacePlan', { workspaceId, plan }),
    // Crypto Contribution & Support (public) + Super Admin review. Plans are upgraded manually after review.
    submitCryptoContribution: ({ network, asset = '', walletAddress = '', txHash = '', amountNote = '', emailOrContact = '', workspaceId = null }) =>
      call('submitCryptoContribution', { network, asset, walletAddress, txHash, amountNote, emailOrContact, workspaceId }),
    adminGetCryptoContributions: () => call('adminGetCryptoContributions', {}),
    adminUpdateCryptoContributionStatus: ({ contributionId, status }) =>
      call('adminUpdateCryptoContributionStatus', { contributionId, status }),
    // Free 30-Day Pilot survey ($0 while testing).
    joinPilotWaitlist: ({ name, contact, role = '', interestedTier = 'solo' }) =>
      call('joinPilotWaitlist', { name, contact, role, interestedTier }),
    adminResetWorkspaceGithub: ({ workspaceId, clearFeed = true }) => call('adminResetWorkspaceGithub', { workspaceId, clearFeed }),
    adminLookupUser: ({ query: q }) => call('adminLookupUser', { query: q }),
    adminClearUserGithubInstall: ({ targetUid }) => call('adminClearUserGithubInstall', { targetUid }),
    adminGetPlatformAiConfig: () => call('adminGetPlatformAiConfig', {}),
    adminSavePlatformApiKey: ({ provider, apiKey }) => call('adminSavePlatformApiKey', { provider, apiKey }),
    adminDeletePlatformApiKey: ({ provider }) => call('adminDeletePlatformApiKey', { provider }),
    adminTestPlatformProvider: ({ provider, model = '' }) => call('adminTestPlatformProvider', { provider, model }),
    adminUpdateGlobalRoleModels: ({ stageModels, paidStageModels } = {}) =>
      call('adminUpdateGlobalRoleModels', { stageModels, paidStageModels }),
    adminGetAiUsageOverview: () => call('adminGetAiUsageOverview', {}),
    adminUpdateWorkspaceAiLimits: ({ workspaceId, quotaOverride, resetUsage = false, paidModelsEnabled }) =>
      call('adminUpdateWorkspaceAiLimits', { workspaceId, quotaOverride, resetUsage, paidModelsEnabled }),
    adminGetPaidModelRequests: () => call('adminGetPaidModelRequests', {}),
    adminUpdatePaidModelRequestStatus: ({ requestId, status }) =>
      call('adminUpdatePaidModelRequestStatus', { requestId, status }),
  };
}
