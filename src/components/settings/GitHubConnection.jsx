import { useCallback, useEffect, useState } from 'react';
import { Github } from '@/components/ui/GithubIcon';
import { Lock, Globe, ShieldCheck, Eye, GitPullRequest, Unplug, RefreshCw, ExternalLink } from 'lucide-react';
import { backend } from '@/lib/data';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { formatDateTime } from '@/lib/utils';

const PERMISSIONS = [
  {
    icon: Eye,
    title: 'What GitHub data is read',
    text: 'Read-only commits, pull requests, and diff metadata for the 1 master repository you choose. DevBrief can never write or modify code.',
  },
  {
    icon: GitPullRequest,
    title: 'What is shared with clients',
    text: 'Only reviewed, published plain-English summaries — never raw source code, diffs, or unreviewed drafts.',
  },
  {
    icon: ShieldCheck,
    title: 'Disconnect & revoke anytime',
    text: 'Disconnect in Settings to release the repo lock and clear feed posts, or revoke the GitHub App installation directly on GitHub.',
  },
];

export function GitHubConnection() {
  const { account } = useAuth();
  const { workspaceId, workspace, isDeveloper, isLeadDev } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();

  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // null | { kind: 'disconnect' } | { kind: 'switch', repoId, targetName }
  const [changing, setChanging] = useState(false);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [catalog, setCatalog] = useState(null); // { connected, installationId, accountLogin, manageUrl, repos }
  const [selectedRepoId, setSelectedRepoId] = useState('');

  const gh = workspace?.github;
  const canManage = isLeadDev;
  const activeMasterRepoId = workspace?.masterRepoId ?? gh?.selectedRepo?.id ?? null;
  // Strict per-user isolation: ONLY use the active Lead Dev's own personal githubInstallationId.
  const userInstallationId = account?.githubInstallationId ?? null;

  // Reset all component state completely whenever activeWorkspaceId changes (zero cross-workspace bleed)
  useEffect(() => {
    setConnecting(false);
    setSyncing(false);
    setSelecting(false);
    setChanging(false);
    setLoadingRepos(false);
    setCatalog(null);
    setSelectedRepoId('');
  }, [workspaceId]);

  const fetchRepos = useCallback(async () => {
    if (!workspaceId || !canManage) return;
    setLoadingRepos(true);
    try {
      const res = await backend.listGithubRepos(workspaceId);
      setCatalog(res || { connected: false, installationId: null, accountLogin: null, manageUrl: null, repos: [] });
      const firstAvailable = (res?.repos || []).find((r) => !r.inUseByOtherWorkspace && String(r.id) !== String(activeMasterRepoId));
      setSelectedRepoId((prev) => {
        const stillValid = (res?.repos || []).some((r) => String(r.id) === String(prev) && !r.inUseByOtherWorkspace);
        if (stillValid) return prev;
        return firstAvailable ? String(firstAvailable.id) : '';
      });
    } catch (e) {
      toast.error(e);
    } finally {
      setLoadingRepos(false);
    }
  }, [workspaceId, canManage, activeMasterRepoId, toast]);

  // Returning Lead Dev: automatically load repository dropdown ONLY when they have their own personal githubInstallationId
  // and this workspace either has no master repo yet or is switching repos.
  useEffect(() => {
    if (!workspaceId || !canManage) return;
    if (!userInstallationId) return;
    if (activeMasterRepoId && !changing) return;
    fetchRepos();
  }, [workspaceId, canManage, userInstallationId, activeMasterRepoId, changing, fetchRepos]);

  // Owner, Team Member, and Investor see zero GitHub controls.
  if (!isDeveloper) return null;

  const rememberPendingWorkspace = () => {
    try {
      if (workspaceId) localStorage.setItem('pendingGithubWorkspaceId', workspaceId);
    } catch {
      // ignore storage errors
    }
  };

  const connect = async () => {
    if (!canManage) return;
    setConnecting(true);
    try {
      rememberPendingWorkspace();
      const { redirected } = await backend.startGithubInstall(workspaceId);
      if (!redirected) {
        toast.success('GitHub connected — choose your repository below');
        await fetchRepos();
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setConnecting(false);
    }
  };

  const syncCommits = async () => {
    if (!canManage) return;
    setSyncing(true);
    try {
      const res = await backend.syncGithubInstallation(workspaceId);
      if (res?.linked) {
        toast.success(
          res.imported > 0
            ? `Synced GitHub (${res.imported} recent commits imported into feed)`
            : 'GitHub commits are up to date',
        );
      } else {
        toast.error(res?.reason || 'No GitHub App installation found — click Connect GitHub first.');
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setSyncing(false);
    }
  };

  const executeSelectRepo = async (repoIdToSelect) => {
    if (!canManage || !repoIdToSelect) return;
    setSelecting(true);
    try {
      const res = await backend.selectRepository(workspaceId, repoIdToSelect);
      setChanging(false);
      setConfirmAction(null);
      toast.success(
        res?.wiped
          ? `Switched master repository · cleared previous feed and imported ${res.imported || 0} recent commits`
          : res?.imported > 0
            ? `Repository connected · imported ${res.imported} recent commits`
            : 'Repository connected',
      );
    } catch (err) {
      toast.error(err);
      await fetchRepos();
    } finally {
      setSelecting(false);
    }
  };

  const handleSelectRepo = async (e) => {
    e?.preventDefault?.();
    if (!canManage || !selectedRepoId) return;
    const repos = catalog?.repos || [];
    const targetRepo = repos.find((r) => String(r.id) === String(selectedRepoId));
    if (targetRepo?.inUseByOtherWorkspace) {
      toast.error('This repository is already connected to another workspace. Each repository can only be linked to one workspace at a time.');
      return;
    }

    const isSwitching = Boolean(activeMasterRepoId) && String(activeMasterRepoId) !== String(selectedRepoId);
    if (isSwitching) {
      setConfirmAction({
        kind: 'switch',
        repoId: selectedRepoId,
        targetName: targetRepo?.fullName || selectedRepoId,
      });
      return;
    }
    await executeSelectRepo(selectedRepoId);
  };

  const executeDisconnect = async () => {
    if (!canManage || disconnecting) return;
    setDisconnecting(true);
    try {
      await backend.disconnectGithub(workspaceId);
      setChanging(false);
      setConfirmAction(null);
      toast.success('Master repository disconnected and lock released');
      if (userInstallationId) {
        await fetchRepos();
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setDisconnecting(false);
    }
  };

  const disconnect = () => {
    if (!canManage) return;
    setConfirmAction({ kind: 'disconnect' });
  };

  const confirmModal = (
    <ConfirmActionModal
      open={Boolean(confirmAction)}
      onClose={() => setConfirmAction(null)}
      onConfirm={() => {
        if (confirmAction?.kind === 'switch') executeSelectRepo(confirmAction.repoId);
        else if (confirmAction?.kind === 'disconnect') executeDisconnect();
      }}
      title={confirmAction?.kind === 'switch' ? t('confirm.switchRepoTitle') : t('confirm.disconnectRepoTitle')}
      details={
        confirmAction?.kind === 'switch'
          ? `${workspace?.masterRepoFullName || gh?.selectedRepo?.fullName} → ${confirmAction.targetName}`
          : workspace?.masterRepoFullName || gh?.selectedRepo?.fullName || null
      }
      impact={t('confirm.repoImpact')}
      confirmLabel={confirmAction?.kind === 'switch' ? t('confirm.switchRepoBtn') : t('confirm.disconnectRepoBtn')}
      cancelLabel={t('feed.cancel')}
      tone="danger"
      loading={selecting || disconnecting}
    />
  );

  // State 1: Connected workspace (has a locked master repository and not currently switching)
  if (activeMasterRepoId && gh?.selectedRepo && !changing) {
    const isPrivate = Boolean(workspace?.masterRepoPrivate ?? gh.selectedRepo.private);
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50/70 p-3 ring-1 ring-inset ring-emerald-100 dark:bg-emerald-950/40 dark:ring-emerald-800/60">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-ink-900 ring-1 ring-ink-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700">
            <Github className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-sm font-semibold text-ink-900 dark:text-slate-100">
              {workspace?.masterRepoFullName || gh.selectedRepo.fullName}
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              Master repository locked (1 repo = 1 workspace) {gh.connectedAt ? `· ${formatDateTime(gh.connectedAt)}` : ''}
            </p>
          </div>
          <Badge tone={gh.status === 'suspended' ? 'amber' : 'emerald'} dot>
            {gh.status === 'suspended' ? 'Suspended' : 'Live'}
          </Badge>
        </div>

        <dl className="grid grid-cols-2 gap-2 font-mono text-[11.5px]">
          {[
            ['master_repo_id', activeMasterRepoId],
            ['account', gh.account?.login || account?.githubAccountLogin],
            ['default_branch', gh.selectedRepo.defaultBranch],
            ['visibility', isPrivate ? 'private' : 'public'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-ink-50 px-3 py-2">
              <dt className="text-ink-400">{k}</dt>
              <dd className="truncate text-ink-800">{String(v ?? '—')}</dd>
            </div>
          ))}
        </dl>

        {!canManage && (
          <p className="rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-500 ring-1 ring-inset ring-ink-200">
            Read-only status · Only a Lead Developer can switch or disconnect the master repository.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {backend.mode === 'firebase' && canManage && (
            <Button variant="secondary" size="sm" icon={RefreshCw} loading={syncing} onClick={syncCommits}>
              Sync commits
            </Button>
          )}
          {canManage && (
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => setChanging(true)}>
              Switch master repo
            </Button>
          )}
          {gh.selectedRepo.htmlUrl && (
            <a href={gh.selectedRepo.htmlUrl} target="_blank" rel="noreferrer">
              <Button variant="ghost" size="sm" icon={ExternalLink}>
                Open on GitHub
              </Button>
            </a>
          )}
          {canManage && (
            <Button variant="danger" size="sm" icon={Unplug} onClick={disconnect} className="ms-auto">
              Disconnect
            </Button>
          )}
        </div>
        {confirmModal}
      </div>
    );
  }

  // State 2: Returning Lead Dev (already has a personal GitHub installation linked to their user profile)
  // Show the in-app Repository Dropdown directly — no reconnecting required!
  if (canManage && userInstallationId && (catalog === null || catalog.connected)) {
    const repos = catalog?.repos || [];
    const availableCount = repos.filter((r) => !r.inUseByOtherWorkspace).length;
    const manageUrl = catalog?.manageUrl || `https://github.com/settings/installations/${userInstallationId}`;
    const accountLogin = catalog?.accountLogin || account?.githubAccountLogin;

    return (
      <form onSubmit={handleSelectRepo} className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold text-ink-900">
              {changing ? 'Switch master repository' : 'Select master repository'}
            </h3>
            <p className="text-sm text-ink-500">
              Connected as <span className="font-medium text-ink-700">{accountLogin || 'GitHub'}</span>. Pick the 1 public or private repository this workspace will sync.
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" icon={RefreshCw} loading={loadingRepos} onClick={fetchRepos}>
            Refresh
          </Button>
        </div>

        {changing && activeMasterRepoId && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
            Switching the master repository will clear all existing feed posts from{' '}
            <span className="font-mono font-semibold">{workspace?.masterRepoFullName || gh?.selectedRepo?.fullName}</span> before importing the newly selected repository.
          </p>
        )}

        {loadingRepos && !catalog ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-ink-50 p-4 text-sm text-ink-500 ring-1 ring-inset ring-ink-200">
            <RefreshCw className="h-4 w-4 animate-spin text-brand-600 dark:text-brand-300" />
            <span>Loading your GitHub repositories…</span>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
                Repository ({repos.length} total · {availableCount} available)
              </span>
              <Select
                value={selectedRepoId}
                onChange={(e) => setSelectedRepoId(e.target.value)}
                disabled={selecting || loadingRepos || availableCount === 0}
                className="h-11 font-mono text-sm"
              >
                <option value="" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                  {availableCount === 0
                    ? 'All repositories are already in use by other workspaces'
                    : 'Choose a repository…'}
                </option>
                {repos.map((r) => (
                  <option
                    key={r.id}
                    value={String(r.id)}
                    disabled={r.inUseByOtherWorkspace}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {r.fullName} ({r.private ? 'Private' : 'Public'})
                    {r.inUseByOtherWorkspace ? ' — In use by another workspace' : ''}
                  </option>
                ))}
              </Select>
            </label>

            {selectedRepoId && (() => {
              const chosen = repos.find((r) => String(r.id) === String(selectedRepoId));
              if (!chosen) return null;
              return (
                <div className="flex items-center gap-2 rounded-xl bg-brand-50/70 px-3 py-2 text-xs text-brand-900 ring-1 ring-inset ring-brand-200/70 dark:bg-brand-950/50 dark:text-brand-200 dark:ring-brand-800/60">
                  {chosen.private ? <Lock className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-300" /> : <Globe className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-300" />}
                  <span className="min-w-0 flex-1 truncate font-mono">{chosen.fullName}</span>
                  <Badge tone={chosen.private ? 'ink' : 'sky'}>{chosen.private ? 'Private' : 'Public'}</Badge>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                variant="dark"
                size="md"
                icon={Github}
                loading={selecting}
                disabled={!selectedRepoId || selecting}
              >
                {changing ? 'Switch Repository' : 'Connect Repository'}
              </Button>
              <Button type="button" variant="secondary" size="sm" icon={Github} loading={connecting} onClick={connect}>
                Connect / Switch GitHub Account
              </Button>
              {changing && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setChanging(false)}>
                  Cancel
                </Button>
              )}
              {changing && activeMasterRepoId && (
                <Button type="button" variant="danger" size="sm" icon={Unplug} onClick={disconnect} className="ms-auto">
                  Disconnect
                </Button>
              )}
            </div>

            <div className="pt-1">
              <a
                href={manageUrl}
                onClick={rememberPendingWorkspace}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 underline-offset-4 transition hover:text-brand-600 hover:underline"
              >
                Missing a private repo? Manage GitHub Access →
              </a>
            </div>
          </div>
        )}
        {confirmModal}
      </form>
    );
  }

  // State 3: First-Time Lead Dev (no githubInstallationId on user profile) or non-Lead Dev read-only view
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ink-900 text-white">
          <Github className="h-6 w-6" />
        </span>
        <div>
          <h3 className="font-semibold text-ink-900">Connect your master repository</h3>
          <p className="text-sm text-ink-500">
            {canManage
              ? 'Connect GitHub once — you can select "All repositories" or specific repos on GitHub, and DevBrief will only sync the 1 repository you choose per workspace.'
              : 'No master repository is connected yet. Only a Lead Developer can connect GitHub.'}
          </p>
        </div>
      </div>
      <ul className="space-y-2.5 rounded-2xl bg-ink-50 p-3.5 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/60 dark:ring-slate-800">
        {PERMISSIONS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-700 dark:text-slate-300">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="font-semibold text-ink-900 dark:text-slate-100">{title}</p>
              <p className="text-ink-600 dark:text-slate-400">{text}</p>
            </div>
          </li>
        ))}
      </ul>
      {canManage ? (
        <Button variant="dark" size="lg" icon={Github} loading={connecting} onClick={connect} className="w-full">
          Connect GitHub
        </Button>
      ) : (
        <p className="rounded-xl bg-ink-50 px-3 py-2 text-center text-xs font-medium text-ink-500 ring-1 ring-inset ring-ink-200">
          Read-only view · Only a Lead Developer can connect or modify the master repository.
        </p>
      )}
    </div>
  );
}
