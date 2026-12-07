import { useMemo } from 'react';
import { backend } from '@/lib/data';
import { isFromMasterRepo } from '@shared/master-repo.js';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useSubscription } from './useSubscription';

export function useFeed() {
  const { workspaceId, workspace, isDeveloper } = useWorkspace();
  const masterRepoId = workspace?.masterRepoId ?? workspace?.github?.selectedRepo?.id ?? null;
  const { data, loading } = useSubscription(
    workspaceId && masterRepoId != null ? (cb) => backend.subscribeUpdates(workspaceId, cb, { includeDrafts: isDeveloper }) : null,
    [workspaceId, masterRepoId, isDeveloper],
  );
  const updates = useMemo(
    () => (data || []).filter((u) => isFromMasterRepo(workspace, u) && (isDeveloper || u.publishStatus === 'published')),
    [data, workspace, isDeveloper],
  );
  return { updates, loading };
}

export function useComments(updateId, enabled = true) {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(
    workspaceId && updateId && enabled ? (cb) => backend.subscribeComments(workspaceId, updateId, cb) : null,
    [workspaceId, updateId, enabled],
  );
  return { comments: data || [], loading };
}

export function useTickets() {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(workspaceId ? (cb) => backend.subscribeTickets(workspaceId, cb) : null, [workspaceId]);
  return { tickets: data || [], loading };
}

export function useMilestones() {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(workspaceId ? (cb) => backend.subscribeMilestones(workspaceId, cb) : null, [workspaceId]);
  return { milestones: data || [], loading };
}

export function useWeeklyDigests() {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(workspaceId ? (cb) => backend.subscribeWeeklyDigests(workspaceId, cb) : null, [workspaceId]);
  return { digests: data || [], loading };
}

export function useInvites(enabled = true) {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(
    workspaceId && enabled ? (cb) => backend.subscribeInvites(workspaceId, cb) : null,
    [workspaceId, enabled],
  );
  return { invites: data || [], loading };
}

export function useWebhookLogs(enabled = true) {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(
    workspaceId && enabled ? (cb) => backend.subscribeWebhookLogs(workspaceId, cb) : null,
    [workspaceId, enabled],
  );
  return { logs: data || [], loading };
}

export function useAuditLogs(enabled = true) {
  const { workspaceId } = useWorkspace();
  const { data, loading } = useSubscription(
    workspaceId && enabled ? (cb) => backend.subscribeAuditLogs(workspaceId, cb) : null,
    [workspaceId, enabled],
  );
  return { logs: data || [], loading };
}
