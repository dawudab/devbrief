import { isFirebaseConfigured } from '@/config/firebase';
import { createFirestoreBackend } from './firestoreBackend';
import { createLocalBackend } from './localBackend';

/**
 * Backend contract (implemented by both firestoreBackend and localBackend):
 *
 * mode: 'firebase' | 'demo'
 * Roles:      'owner' | 'lead_dev' (max 3) | 'developer' | 'team_member' | 'investor'  (see shared/roles.js)
 * Auth:       onAuthChange(cb), signInWithGoogle(), signInAsGuest(name), signOut(),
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
 * Feed:       subscribeUpdates(wsId, cb), toggleReaction(wsId, updateId, emoji, uid, currentlyActive),
 *             setUpdateApproval(wsId, updateId, { approvalStatus, approvalNote? }, author),
 *             deleteFeedEvent(wsId, eventId)  — lead_dev only,
 *             retranslateUpdate(wsId, updateId), translatePreview(wsId, change)
 * Comments:   subscribeComments(wsId, updateId, cb), addComment(wsId, updateId, { text, parentId }, author)
 * Tickets:    subscribeTickets(wsId, cb), createTicket(wsId, data, author), updateTicket(wsId, ticketId, patch, actor, activityEntry?)
 * Milestones: subscribeMilestones(wsId, cb), createMilestone(wsId, data, uid), updateMilestone(wsId, milestoneId, patch), deleteMilestone(wsId, milestoneId)
 * Digests:    subscribeWeeklyDigests(wsId, cb)
 * GitHub:     (lead_dev only) startGithubInstall(wsId), selectRepository(wsId, repoId), syncGithubInstallation(wsId, installationId?),
 *             disconnectGithub(wsId); subscribeWebhookLogs(wsId, cb).
 *             Switching or disconnecting the master repo wipes the workspace feed + webhook logs.
 * Testing:    simulateEvent(wsId)
 *
 * All subscribe* functions return an unsubscribe function and deliver plain objects with
 * `createdAt`/`updatedAt`/`lastSeen` as epoch milliseconds.
 */
export const backend = isFirebaseConfigured ? createFirestoreBackend() : createLocalBackend();
