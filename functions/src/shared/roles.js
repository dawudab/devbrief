/**
 * DevBrief 5-role RBAC. Pure module shared by the web app and Cloud Functions.
 *
 * owner       Business Admin   — business settings, approvals, team & roles
 * lead_dev    Technical Admin  — GitHub master repo, feed moderation, team & roles (max 3 per workspace)
 * developer   Technical member — tickets, technical feed, webhook logs
 * team_member Read + suggestions
 * investor    Read + suggestions
 */

export const ALL_ROLES = ['owner', 'lead_dev', 'developer', 'team_member', 'investor'];
export const SELF_ASSIGNABLE_ROLES = ['developer', 'team_member', 'investor'];
export const ADMIN_ROLES = ['owner', 'lead_dev'];
export const TECH_ROLES = ['lead_dev', 'developer'];
export const MAX_LEAD_DEVS = 3;

export const countLeadDevs = (members = {}) => Object.values(members || {}).filter((r) => r === 'lead_dev').length;

/** Role given to the creator of a new workspace. Developers become Lead Dev so they control the repo. */
export const creatorRoleFor = (requested) => (requested === 'developer' || requested === 'lead_dev' ? 'lead_dev' : 'owner');

/** Roles `actorRole` may put on an invite. Only Lead Devs can invite Business Owners. */
export function invitableRoles(actorRole) {
  if (actorRole === 'lead_dev') return ALL_ROLES;
  if (actorRole === 'owner') return ['lead_dev', 'developer', 'team_member', 'investor'];
  if (actorRole === 'developer') return SELF_ASSIGNABLE_ROLES;
  return [];
}

/**
 * Validates an admin assigning `newRole` to another member. Returns an error message or null.
 * Rules: only owner/lead_dev; never yourself; lead_dev cannot touch owners or grant owner;
 * at most MAX_LEAD_DEVS lead developers.
 */
export function validateRoleAssignment({ members, actorUid, targetUid, newRole }) {
  const actorRole = members?.[actorUid];
  const currentRole = members?.[targetUid];
  if (!ADMIN_ROLES.includes(actorRole)) return 'Only an Owner or Lead Developer can change roles';
  if (!ALL_ROLES.includes(newRole)) return 'Invalid role';
  if (!currentRole) return 'Member not found';
  if (targetUid === actorUid) return 'Use the role selector in your profile to change your own role';
  if (actorRole === 'lead_dev' && (currentRole === 'owner' || newRole === 'owner')) {
    return 'Only a Business Owner can grant or change the Owner role';
  }
  if (newRole === 'lead_dev' && currentRole !== 'lead_dev' && countLeadDevs(members) >= MAX_LEAD_DEVS) {
    return `A workspace can have at most ${MAX_LEAD_DEVS} Lead Developers`;
  }
  return null;
}

/** Validates a member switching their own role. Returns an error message or null. */
export function validateSelfRoleChange({ currentRole, newRole }) {
  if (!SELF_ASSIGNABLE_ROLES.includes(newRole)) return 'You cannot assign yourself the Owner or Lead Developer role';
  if (!SELF_ASSIGNABLE_ROLES.includes(currentRole)) return 'Admins cannot switch their own role — ask another admin';
  return null;
}
