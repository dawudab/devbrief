import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';

export const AUDIT_ACTIONS = [
  'update.published',
  'update.auto_published',
  'update.approved',
  'update.tweaks_requested',
  'update.deleted',
  'update.regenerated',
  'repo.connected',
  'repo.disconnected',
  'member.role_changed',
  'member.invited',
  'member.removed',
  'workspace.plan_changed',
  'workspace.billing_updated',
  'workspace.ai_config_updated',
];

export function resolveActorName(request, ws, userData) {
  const uid = request?.auth?.uid;
  return (
    ws?.profiles?.[uid]?.name ||
    userData?.displayName ||
    request?.auth?.token?.name ||
    request?.auth?.token?.email ||
    'Member'
  ).slice(0, 100);
}

/**
 * Appends an immutable audit entry under `workspaces/{workspaceId}/auditLogs/{logId}`.
 * Best-effort so an audit write failure never breaks the primary operation.
 */
export async function writeAuditLog(
  workspaceId,
  { action, actorUid, actorName, actorRole, targetType, targetId, summary },
) {
  if (!workspaceId || !action) return;
  try {
    await db.collection(`workspaces/${workspaceId}/auditLogs`).add({
      action: String(action),
      actorUid: String(actorUid || 'system'),
      actorName: String(actorName || 'Member').slice(0, 100),
      actorRole: String(actorRole || 'system'),
      targetType: String(targetType || 'workspace').slice(0, 40),
      targetId: String(targetId || workspaceId).slice(0, 128),
      summary: String(summary || action).slice(0, 500),
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}
