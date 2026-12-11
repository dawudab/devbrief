import { db } from '../admin.js';
import {
  findCommitterByok,
  findWorkspaceSharedByok,
  getDecryptedMemberKeys,
  getMemberAiPrefs,
} from './keyVault.js';
import { getWorkspaceAiQuotaStatus, resolveWorkspacePlan } from './quotas.js';
import { isPaidPlan } from '../shared/plans.js';

/**
 * Managed (non-BYOK) routing for a workspace:
 *   - paid tier (solo / studio / team / enterprise) or paid models enabled, quota remaining -> paid OpenRouter fleet
 *   - Free tier, or a paid tier at 100% of its monthly quota -> optimized `:free` fleet (updates never stop)
 * `paidModelsEnabled` (Super Admin approval) additionally unlocks the legacy direct-provider pool.
 */
export function resolveManagedRouting({ plan, quota, ws = null, aiConfig = null }) {
  const adminPaidModels = Boolean(ws?.aiConfig?.paidModelsEnabled || aiConfig?.paidModelsEnabled);
  const paidTier = isPaidPlan(plan) || ws?.paidModelsEnabled === true || adminPaidModels;
  if (paidTier && !quota?.isManagedQuotaExhausted) {
    return {
      billingSource: 'managed_pool',
      byokKeys: {},
      roleModels: {},
      paidFleet: true,
      paidModelsEnabled: adminPaidModels,
      forceFreeFallback: false,
      plan,
      quota,
    };
  }
  return {
    billingSource: 'free_fallback',
    byokKeys: {},
    roleModels: {},
    paidFleet: false,
    paidModelsEnabled: false,
    forceFreeFallback: true,
    quotaExhausted: Boolean(paidTier && quota?.isManagedQuotaExhausted),
    plan,
    quota,
  };
}

export const VALID_WEBHOOK_KEY_MODES = ['managed_pool', 'workspace_shared_byok', 'committer_byok'];

/**
 * Resolves the active key/billing context for a MANUAL developer action
 * (`runCouncilOnUpdate`, `restyleUpdateWithPreset`, `retranslateUpdate`):
 *   1. Calling developer's personal BYOK/model config for this workspaceId
 *   2. Workspace shared BYOK (if enabled by a dev in this workspace)
 *   3. DevBrief Managed Pool (if managedRunsUsed < tierLimit)
 *   4. Automatic Free-Model Fallback (openrouter/free -> OpenCode Zen free)
 */
export async function resolveManualKeyContext({
  workspaceId,
  actorUid,
  ws = null,
  encryptionKey = '',
  firestore = db,
  now = new Date(),
}) {
  // 1. Personal BYOK for (workspaceId, actorUid)
  if (actorUid && encryptionKey) {
    const [personalKeys, personalPrefs] = await Promise.all([
      getDecryptedMemberKeys({ workspaceId, uid: actorUid, encryptionKey, firestore }),
      getMemberAiPrefs({ workspaceId, uid: actorUid, firestore }),
    ]);
    if (Object.keys(personalKeys).length > 0) {
      return {
        billingSource: 'byok_personal',
        byokKeys: personalKeys,
        roleModels: personalPrefs.roleModels || {},
        forceFreeFallback: false,
        resolvedUid: actorUid,
      };
    }
  }

  // 2. Workspace shared BYOK
  if (encryptionKey) {
    const shared = await findWorkspaceSharedByok({ workspaceId, encryptionKey, firestore });
    if (shared && Object.keys(shared.keys).length > 0) {
      return {
        billingSource: 'byok_workspace',
        byokKeys: shared.keys,
        roleModels: shared.roleModels || {},
        forceFreeFallback: false,
        resolvedUid: shared.uid,
      };
    }
  }

  // 3. Admin-approved Paid Managed Pool (only if paidModelsEnabled) -> 4. Optimized Free Council
  const plan = await resolveWorkspacePlan({ workspaceId, ws, firestore });
  const quotaOverride = typeof ws?.aiConfig?.quotaOverride === 'number' ? ws.aiConfig.quotaOverride : null;
  const quota = await getWorkspaceAiQuotaStatus({ workspaceId, plan, quotaOverride, firestore, now });
  return resolveManagedRouting({ plan, quota, ws });
}

/**
 * Resolves the active key/billing context for AUTOMATIC GitHub webhooks (`processWebhookLog`),
 * governed by `aiConfig.webhookKeyMode` (default: `'managed_pool'`):
 *   - `'managed_pool'` (default): Managed Pool (up to monthly tier quota) -> Free-Model Fallback
 *   - `'workspace_shared_byok'`: Workspace shared BYOK -> Managed Pool -> Free-Model Fallback
 *   - `'committer_byok'`: Match commit/PR author to a workspace dev's personal BYOK -> Managed Pool -> Free-Model Fallback
 */
export async function resolveWebhookKeyContext({
  workspaceId,
  ws = {},
  aiConfig = {},
  change = {},
  encryptionKey = '',
  firestore = db,
  now = new Date(),
}) {
  const mode = VALID_WEBHOOK_KEY_MODES.includes(aiConfig?.webhookKeyMode)
    ? aiConfig.webhookKeyMode
    : 'managed_pool';

  if (mode === 'workspace_shared_byok' && encryptionKey) {
    const shared = await findWorkspaceSharedByok({ workspaceId, encryptionKey, firestore });
    if (shared && Object.keys(shared.keys).length > 0) {
      return {
        billingSource: 'byok_workspace',
        byokKeys: shared.keys,
        roleModels: shared.roleModels || {},
        forceFreeFallback: false,
        webhookKeyMode: mode,
        resolvedUid: shared.uid,
      };
    }
  }

  if (mode === 'committer_byok' && encryptionKey) {
    const committer = await findCommitterByok({ workspaceId, ws, change, encryptionKey, firestore });
    if (committer && Object.keys(committer.keys).length > 0) {
      return {
        billingSource: 'byok_personal',
        byokKeys: committer.keys,
        roleModels: committer.roleModels || {},
        forceFreeFallback: false,
        webhookKeyMode: mode,
        resolvedUid: committer.uid,
      };
    }
  }

  const plan = await resolveWorkspacePlan({ workspaceId, ws, firestore });
  const quotaOverride = typeof ws?.aiConfig?.quotaOverride === 'number' ? ws.aiConfig.quotaOverride : null;
  const quota = await getWorkspaceAiQuotaStatus({ workspaceId, plan, quotaOverride, firestore, now });
  return { ...resolveManagedRouting({ plan, quota, ws, aiConfig }), webhookKeyMode: mode };
}
