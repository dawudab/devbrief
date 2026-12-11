import { isFirebaseConfigured } from '@/config/firebase';
import { createFirestoreBackend } from './firestoreBackend';
import { createLocalBackend } from './localBackend';

const SANDBOX_KEY = 'devsync:sandbox-mode';
const modeListeners = new Set();

let firestoreInstance = null;
let localInstance = null;

function getFirestoreInstance() {
  if (!firestoreInstance) firestoreInstance = createFirestoreBackend();
  return firestoreInstance;
}

function getLocalInstance() {
  if (!localInstance) localInstance = createLocalBackend();
  return localInstance;
}

export function isSandboxMode() {
  try {
    return sessionStorage.getItem(SANDBOX_KEY) === '1';
  } catch {
    return false;
  }
}

export function enterSandboxMode(role = 'owner') {
  try {
    sessionStorage.setItem(SANDBOX_KEY, '1');
  } catch {
    // ignore storage errors
  }
  getLocalInstance().enterSandboxSession(role);
  modeListeners.forEach((cb) => cb(true));
}

export function exitSandboxMode() {
  try {
    sessionStorage.removeItem(SANDBOX_KEY);
  } catch {
    // ignore storage errors
  }
  modeListeners.forEach((cb) => cb(false));
}

export function subscribeSandboxMode(cb) {
  modeListeners.add(cb);
  return () => modeListeners.delete(cb);
}

function resolveActiveBackend() {
  if (isSandboxMode() || !isFirebaseConfigured) {
    return getLocalInstance();
  }
  return getFirestoreInstance();
}

/**
 * Backend contract (implemented identically by both firestoreBackend and localBackend):
 *
 * mode: 'firebase' | 'demo'
 * Roles:      'owner' | 'lead_dev' (max 3) | 'developer' | 'team_member' | 'investor'  (see shared/roles.js)
 * Plans:      'free' | 'solo' | 'studio' | 'team' | 'enterprise' (legacy 'pro'->'solo', 'agency'->'studio'), status: 'active' | 'suspended'                (see shared/plans.js)
 * Auth:       onAuthChange(cb), signInWithGoogle(), signInAsGuest(name), adminLogin({ username, password }), signOut(),
 *             ensureUserAccount(user), subscribeUserAccount(uid, cb),
 *             updateUserProfile(user, { displayName, title, whatsapp, email }, workspaceIds?)
 * Workspaces: subscribeMyWorkspaces(uid, cb), subscribeWorkspace(wsId, cb),
 *             createWorkspace(user, name, creatorRole?, extras?)  — 'developer' creators become 'lead_dev',
 *             updateWorkspace(wsId, patch), deleteWorkspace(wsId, uid?),
 *             requestWorkspaceDeletion(wsId, reason, actor), resolveDeletionRequest(wsId, status),
 *             joinWorkspace(code)
 * Invites:    subscribeInvites(wsId, cb), createInvite(wsId, workspaceName, role, creatorUid), deleteInvite(code)
 * Members:    updateMemberRole(wsId, targetUid, role)  — owner/lead_dev only, max 3 lead_dev,
 *             updateMyRole(wsId, uid, newRole, currentRole) — developer/team_member/investor only,
 *             removeMember(wsId, targetUid), subscribeMembers(wsId, cb),
 *             updatePresence([{ id: wsId, role }], uid, isOnline)  — writes { isOnline, lastSeen }
 * Feed:       subscribeUpdates(wsId, cb, { includeDrafts }?), toggleReaction(wsId, updateId, emoji, uid, currentlyActive),
 *             updateDraftSummary(wsId, updateId, summaryPatch, sourceUpdate)  — lead_dev/developer only,
 *             publishUpdate(wsId, updateId, { summary, verifiedMismatch? }, author, sourceUpdate)  — lead_dev/developer only,
 *             setUpdateApproval(wsId, updateId, { approvalStatus, approvalNote? }, author),
 *             deleteFeedEvent(wsId, eventId)  — lead_dev only,
 *             retranslateUpdate(wsId, updateId), retranslateAllUpdates(wsId), translatePreview(wsId, change),
 *             restyleUpdateWithPreset(wsId, updateId, preset, { force? }?)  — reads update.presetVersions[preset] first
 *               (returns { cached: true, aiCalls: 0 }); only an uncached preset or force: true calls a model,
 *             runCouncilOnUpdate(wsId, updateId, { preset?, forceFullCouncil? }?)  — resets presetVersions;
 *               councilReview carries evidenceBundle + repairsApplied (see /shared/evidence.js, /shared/repairRules.js),
 *             updateWorkspaceAiConfig(wsId, patch),
 *             getMyWorkspaceAiPrefs(wsId), saveMyWorkspaceAiPrefs(wsId, { roleModels?, shareWithWorkspace? }),
 *             saveMyWorkspaceApiKey(wsId, provider, apiKey), deleteMyWorkspaceApiKey(wsId, provider),
 *             getWorkspaceAiQuota(wsId), requestPaidModels(wsId, { contactInfo, notes? })
 * Comments:   subscribeComments(wsId, updateId, cb), addComment(wsId, updateId, { text, parentId }, author)
 * Tickets:    subscribeTickets(wsId, cb), createTicket(wsId, data, author), updateTicket(wsId, ticketId, patch, actor, activityEntry?)
 * Milestones: subscribeMilestones(wsId, cb), createMilestone(wsId, data, uid), updateMilestone(wsId, milestoneId, patch), deleteMilestone(wsId, milestoneId)
 * Digests:    subscribeWeeklyDigests(wsId, cb)
 * GitHub:     (lead_dev only) startGithubInstall(wsId), listGithubRepos(wsId), selectRepository(wsId, repoId),
 *             syncGithubInstallation(wsId, installationId?, code?), disconnectGithub(wsId); subscribeWebhookLogs(wsId, cb).
 * Audit:      subscribeAuditLogs(wsId, cb) — lead_dev only, adminGetAuditLogs({ workspaceId?, action? }) — Super Admin only.
 * Pilot:      submitPilotRequest(data), adminGetPilotRequests() — Super Admin only.
 * Support:    submitCryptoContribution({ network, asset?, walletAddress?, txHash?, amountNote?, emailOrContact?, workspaceId? }),
 *             joinPilotWaitlist({ name, contact, role?, interestedTier? }) — public; validation in /shared/contributions.js.
 *             adminGetCryptoContributions(), adminUpdateCryptoContributionStatus({ contributionId, status }) — Super Admin.
 * Admin:      adminGetDashboard(), adminGetAuditLogs(filters?), adminGetPilotRequests(), adminSetUserPlan(uid, plan), adminSetUserStatus(uid, status),
 *             adminDeleteUser(uid), adminDeleteWorkspace(wsId), adminAddWorkspaceMember(data), adminUpdateMemberRole(data),
 *             adminRemoveWorkspaceMember(data), adminManageInvites(data), adminSetWorkspacePlan(data),
 *             adminResetWorkspaceGithub(data), adminLookupUser(data), adminClearUserGithubInstall(data),
 *             adminGetPlatformAiConfig(), adminSavePlatformApiKey(data), adminDeletePlatformApiKey(data),
 *             adminTestPlatformProvider(data), adminUpdateGlobalRoleModels(data), adminGetAiUsageOverview(),
 *             adminUpdateWorkspaceAiLimits(data), adminGetPaidModelRequests(), adminUpdatePaidModelRequestStatus(data)
 * Testing:    simulateEvent(wsId)
 */
export const backend = new Proxy(
  {},
  {
    get(_, prop) {
      const target = resolveActiveBackend();
      const val = target[prop];
      return typeof val === 'function' ? val.bind(target) : val;
    },
  },
);
