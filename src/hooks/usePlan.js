import { useMemo } from 'react';
import { backend } from '@/lib/data';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import {
  canAddWorkspaceMember,
  canCreateWorkspace,
  countOwnedWorkspaces,
  getPlanEntitlements,
  normalizePlan,
  resolveEffectivePlan,
} from '@/lib/plans';

/**
 * Reactive subscription & entitlement hook for the current user and active workspace.
 *
 * Demo / Sandbox Mode unlocks every paid feature (`limits`) so visitors can try everything; `realLimits` keeps the
 * workspace's actual entitlements so the UI can mark unlocked paid features with a "Premium Feature" pill
 * (`isPremiumPreview(key)`). Workspace / seat caps are never lifted.
 */
export function usePlan() {
  const { user, account, isSandbox } = useAuth();
  const isDemo = Boolean(isSandbox || backend.mode === 'demo');
  const { workspaces, workspace } = useWorkspace();

  return useMemo(() => {
    const userPlan = normalizePlan(account?.plan ?? user?.plan);
    const workspacePlan = normalizePlan(workspace?.plan);
    const effectivePlan = resolveEffectivePlan(userPlan, workspacePlan);
    const realLimits = getPlanEntitlements(effectivePlan);
    const limits = isDemo
      ? { ...realLimits, feedHistoryLimit: null, unlimitedHistory: true, roadmapUnlocked: true, executiveDigestUnlocked: true }
      : realLimits;
    const userLimits = getPlanEntitlements(userPlan);

    const ownedCount = countOwnedWorkspaces(workspaces || []);
    const memberCount = Object.keys(workspace?.members || {}).length;

    return {
      userPlan,
      workspacePlan,
      effectivePlan,
      isFree: effectivePlan === 'free',
      isPro: effectivePlan === 'pro',
      isAgency: effectivePlan === 'agency',
      limits,
      realLimits,
      isDemo,
      /** True when `featureKey` is a paid entitlement that is only unlocked because this is Demo Mode. */
      isPremiumPreview: (featureKey) => isDemo && !realLimits[featureKey],
      userLimits,
      ownedWorkspaceCount: ownedCount,
      canCreateMoreWorkspaces: canCreateWorkspace(userPlan, ownedCount),
      memberCount,
      canInviteMoreMembers: canAddWorkspaceMember(effectivePlan, memberCount),
    };
  }, [account?.plan, user?.plan, workspace?.plan, workspace?.members, workspaces, isDemo]);
}
