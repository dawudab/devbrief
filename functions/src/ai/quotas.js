import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../admin.js';
import { getMonthlyAiQuota, normalizePlan, resolveEffectivePlan } from '../shared/plans.js';

export function currentMonthKey(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function nextMonthResetIso(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 0, 0, 0, 0)).toISOString();
}

/**
 * Resolves the effective subscription plan for a workspace (checking workspace.plan and owner's user doc).
 */
export async function resolveWorkspacePlan({ workspaceId, ws = null, firestore = db }) {
  const wsData = ws || (await firestore.doc(`workspaces/${workspaceId}`).get()).data() || {};
  let ownerPlan = 'free';
  if (wsData.ownerId) {
    try {
      const ownerSnap = await firestore.doc(`users/${wsData.ownerId}`).get();
      if (ownerSnap.exists) ownerPlan = ownerSnap.data()?.plan || 'free';
    } catch {
      // ignore
    }
  }
  return resolveEffectivePlan(wsData.plan, ownerPlan);
}

/**
 * Reads the workspace's monthly AI usage document (`workspaces/{workspaceId}/aiUsage/{YYYY-MM}`)
 * and returns quota limits and remaining managed runs.
 */
export async function getWorkspaceAiQuotaStatus({
  workspaceId,
  plan = 'free',
  quotaOverride = null,
  firestore = db,
  now = new Date(),
}) {
  const normalizedPlan = normalizePlan(plan);
  const baseLimit = getMonthlyAiQuota(normalizedPlan);
  const limit =
    typeof quotaOverride === 'number' && Number.isFinite(quotaOverride) && quotaOverride >= 0
      ? Math.round(quotaOverride)
      : baseLimit;
  const month = currentMonthKey(now);
  const snap = await firestore.doc(`workspaces/${workspaceId}/aiUsage/${month}`).get();
  const data = snap.exists ? snap.data() || {} : {};
  const managedRunsUsed = Number(data.managedRunsUsed) || 0;
  const freeFallbackRunsUsed = Number(data.freeFallbackRunsUsed) || 0;
  const byokRunsUsed = Number(data.byokRunsUsed) || 0;
  const fallbackFailures = Number(data.fallbackFailures) || 0;
  const remainingManagedRuns = Math.max(0, limit - managedRunsUsed);

  return {
    plan: normalizedPlan,
    month,
    limit,
    quotaOverride: typeof quotaOverride === 'number' ? Math.round(quotaOverride) : null,
    managedRunsUsed,
    freeFallbackRunsUsed,
    byokRunsUsed,
    fallbackFailures,
    remainingManagedRuns,
    isManagedQuotaExhausted: managedRunsUsed >= limit,
    resetAt: nextMonthResetIso(now),
  };
}

/**
 * Atomically records a completed council/AI run into `workspaces/{workspaceId}/aiUsage/{YYYY-MM}`.
 * BYOK runs increment `byokRunsUsed` ONLY and NEVER count against `managedRunsUsed`.
 */
export async function recordAiUsage({
  workspaceId,
  billingSource = 'free_fallback',
  usedDeterministicFallback = false,
  firestore = db,
  now = new Date(),
}) {
  if (!workspaceId || billingSource === 'deterministic_rules') return;
  const month = currentMonthKey(now);
  const ref = firestore.doc(`workspaces/${workspaceId}/aiUsage/${month}`);

  let field = 'managedRunsUsed';
  if (billingSource === 'free_fallback') {
    field = 'freeFallbackRunsUsed';
  } else if (billingSource === 'byok_personal' || billingSource === 'byok_workspace') {
    field = 'byokRunsUsed';
  }

  await ref.set(
    {
      month,
      [field]: FieldValue.increment(1),
      ...(usedDeterministicFallback ? { fallbackFailures: FieldValue.increment(1) } : {}),
      updatedAt: Date.now(),
    },
    { merge: true },
  );
}
