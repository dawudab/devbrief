import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2, Unplug, UserPlus } from 'lucide-react';
import { Github } from '@/components/ui/GithubIcon';
import { backend } from '@/lib/data';
import { ALL_ROLES, roleMeta } from '@/lib/constants';
import { PLAN_IDS } from '@/lib/plans';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Sheet } from '@/components/ui/Sheet';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';

export function WorkspaceControlDrawer({ workspace, onClose, onMutated }) {
  const { t } = useLanguage();
  const toast = useToast();

  const [plan, setPlan] = useState(workspace?.plan || 'free');
  const [savingPlan, setSavingPlan] = useState(false);

  const [addEmail, setAddEmail] = useState('');
  const [addRole, setAddRole] = useState('developer');
  const [addingMember, setAddingMember] = useState(false);
  const [roleBusyUid, setRoleBusyUid] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const [invites, setInvites] = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [newInviteRole, setNewInviteRole] = useState('developer');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState(null);

  const [clearFeedOnReset, setClearFeedOnReset] = useState(true);
  const [confirmGithubReset, setConfirmGithubReset] = useState(false);
  const [resettingGithub, setResettingGithub] = useState(false);

  const workspaceId = workspace?.id || null;
  const workspacePlan = workspace?.plan || 'free';

  useEffect(() => {
    setPlan(workspacePlan);
  }, [workspaceId, workspacePlan]);

  const loadInvites = useCallback(async () => {
    if (!workspaceId) return;
    setLoadingInvites(true);
    try {
      const res = await backend.adminManageInvites({ workspaceId, action: 'list' });
      setInvites(res?.invites || []);
    } catch (err) {
      toast.error(err);
    } finally {
      setLoadingInvites(false);
    }
  }, [workspaceId, toast]);

  useEffect(() => {
    if (workspaceId) loadInvites();
  }, [workspaceId, loadInvites]);

  if (!workspace) return null;

  const handleSavePlan = async () => {
    setSavingPlan(true);
    try {
      await backend.adminSetWorkspacePlan({ workspaceId: workspace.id, plan });
      toast.success(`Workspace plan updated to ${plan.toUpperCase()}`);
      await onMutated?.();
    } catch (err) {
      toast.error(err);
    } finally {
      setSavingPlan(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!addEmail.trim() || addingMember) return;
    setAddingMember(true);
    try {
      const res = await backend.adminAddWorkspaceMember({
        workspaceId: workspace.id,
        email: addEmail.trim(),
        role: addRole,
      });
      toast.success(`Added ${res?.displayName || addEmail.trim()} as ${addRole}`);
      setAddEmail('');
      await onMutated?.();
    } catch (err) {
      toast.error(err);
    } finally {
      setAddingMember(false);
    }
  };

  const handleRoleChange = async (targetUid, newRole) => {
    setRoleBusyUid(targetUid);
    try {
      await backend.adminUpdateMemberRole({ workspaceId: workspace.id, targetUid, newRole });
      toast.success(`Updated member role to ${newRole}`);
      await onMutated?.();
    } catch (err) {
      toast.error(err);
    } finally {
      setRoleBusyUid(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget || removing) return;
    setRemoving(true);
    try {
      await backend.adminRemoveWorkspaceMember({ workspaceId: workspace.id, targetUid: removeTarget.uid });
      toast.success(`Removed ${removeTarget.name} from workspace`);
      setRemoveTarget(null);
      await onMutated?.();
    } catch (err) {
      toast.error(err);
    } finally {
      setRemoving(false);
    }
  };

  const handleCreateInvite = async () => {
    setCreatingInvite(true);
    try {
      const res = await backend.adminManageInvites({
        workspaceId: workspace.id,
        action: 'create',
        role: newInviteRole,
      });
      toast.success(`Generated invite code ${res?.invite?.code || ''}`);
      await loadInvites();
    } catch (err) {
      toast.error(err);
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (code) => {
    try {
      await backend.adminManageInvites({
        workspaceId: workspace.id,
        action: 'revoke',
        inviteCode: code,
      });
      toast.success(`Revoked invite ${code}`);
      await loadInvites();
    } catch (err) {
      toast.error(err);
    }
  };

  const handleCopyInvite = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1500);
    } catch {
      toast.error('Unable to copy code');
    }
  };

  const handleResetGithub = async () => {
    setResettingGithub(true);
    try {
      await backend.adminResetWorkspaceGithub({
        workspaceId: workspace.id,
        clearFeed: clearFeedOnReset,
      });
      setConfirmGithubReset(false);
      toast.success('GitHub disconnected and repository lock released');
      await onMutated?.();
    } catch (err) {
      toast.error(err);
    } finally {
      setResettingGithub(false);
    }
  };

  const inputCls =
    'h-10 w-full rounded-xl border-0 bg-ink-50 px-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700';

  return (
    <>
      <Sheet
        open={Boolean(workspace)}
        onClose={onClose}
        title={workspace.name || t('admin.inspectTitle')}
        subtitle={`${workspace.id}${workspace.tagline ? ` · ${workspace.tagline}` : ''}`}
      >
        <div className="space-y-6">
          {/* Quick Metrics */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-ink-50 p-3 text-center ring-1 ring-inset ring-ink-200/70 dark:bg-slate-800/70 dark:ring-slate-800">
            <div>
              <p className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">{workspace.memberCount}</p>
              <p className="text-[11px] text-ink-500 dark:text-slate-400">{t('admin.wsMembersCount', { count: workspace.memberCount })}</p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">{workspace.eventCount}</p>
              <p className="text-[11px] text-ink-500 dark:text-slate-400">{t('admin.wsEventsCount', { count: workspace.eventCount })}</p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">{workspace.ticketCount}</p>
              <p className="text-[11px] text-ink-500 dark:text-slate-400">{t('admin.wsTicketsCount', { count: workspace.ticketCount })}</p>
            </div>
          </div>

          {/* 1. Plan Tier Switcher */}
          <section className="space-y-2 rounded-2xl bg-ink-50/70 p-3.5 ring-1 ring-inset ring-ink-200/70 dark:bg-slate-800/50 dark:ring-slate-800">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              Workspace Plan Tier
            </h4>
            <div className="flex items-center gap-2">
              <Select value={plan} onChange={(e) => setPlan(e.target.value)} className="h-10 flex-1 text-sm">
                {PLAN_IDS.map((p) => (
                  <option key={p} value={p}>
                    {t(`plan.${p}`)}
                  </option>
                ))}
              </Select>
              <Button size="sm" variant="primary" loading={savingPlan} disabled={plan === workspace.plan} onClick={handleSavePlan}>
                Save Plan
              </Button>
            </div>
          </section>

          {/* 2. Members Table */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              Members ({(workspace.members || []).length})
            </h4>
            <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl bg-ink-50/60 ring-1 ring-inset ring-ink-200/70 dark:divide-slate-800 dark:bg-slate-800/50 dark:ring-slate-800">
              {(workspace.members || []).map((m) => (
                <li key={m.uid} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink-900 dark:text-slate-100">{m.name}</p>
                    <p className="truncate font-mono text-[11px] text-ink-500 dark:text-slate-400">{m.email || m.uid}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Select
                      aria-label={`Role for ${m.name}`}
                      value={m.role}
                      disabled={roleBusyUid === m.uid}
                      onChange={(e) => handleRoleChange(m.uid, e.target.value)}
                      className="h-8 w-32 text-xs"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {t(`role.${r}Short`)}
                        </option>
                      ))}
                    </Select>
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(m)}
                      aria-label={`Remove ${m.name}`}
                      className="rounded-full p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* 3. Add User Directly Form */}
          <section className="space-y-2.5 rounded-2xl bg-ink-50/70 p-3.5 ring-1 ring-inset ring-ink-200/70 dark:bg-slate-800/50 dark:ring-slate-800">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <UserPlus className="h-3.5 w-3.5" />
              Add User Directly
            </h4>
            <form onSubmit={handleAddMember} className="space-y-2">
              <input
                type="email"
                required
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                placeholder="user@company.com"
                className={inputCls}
              />
              <div className="flex items-center gap-2">
                <Select value={addRole} onChange={(e) => setAddRole(e.target.value)} className="h-10 flex-1 text-xs">
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(`role.${r}`)}
                    </option>
                  ))}
                </Select>
                <Button type="submit" size="sm" variant="primary" icon={Plus} loading={addingMember}>
                  Add to Workspace
                </Button>
              </div>
            </form>
          </section>

          {/* 4. Invites Manager */}
          <section className="space-y-2.5 rounded-2xl bg-ink-50/70 p-3.5 ring-1 ring-inset ring-ink-200/70 dark:bg-slate-800/50 dark:ring-slate-800">
            <div className="flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <KeyRound className="h-3.5 w-3.5" />
                Active Invites ({invites.length})
              </h4>
            </div>
            <div className="flex items-center gap-2">
              <Select value={newInviteRole} onChange={(e) => setNewInviteRole(e.target.value)} className="h-9 flex-1 text-xs">
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`role.${r}`)}
                  </option>
                ))}
              </Select>
              <Button size="sm" variant="secondary" icon={Plus} loading={creatingInvite} onClick={handleCreateInvite}>
                Generate Invite
              </Button>
            </div>
            {loadingInvites ? (
              <p className="text-xs text-ink-400 dark:text-slate-400">Loading invites…</p>
            ) : invites.length === 0 ? (
              <p className="text-xs text-ink-400 dark:text-slate-400">No active invite codes.</p>
            ) : (
              <ul className="space-y-1.5">
                {invites.map((inv) => {
                  const meta = roleMeta(inv.role);
                  return (
                    <li
                      key={inv.code}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-700"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold tracking-wider text-ink-900 dark:text-slate-100">
                          {inv.code}
                        </span>
                        <Badge tone={meta.tone}>{t(`role.${meta.value}Short`)}</Badge>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(inv.code)}
                          aria-label={`Copy invite ${inv.code}`}
                          className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          {copiedCode === inv.code ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.code)}
                          aria-label={`Revoke invite ${inv.code}`}
                          className="rounded-full p-1.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 5. GitHub & Repo Lock Rescue */}
          <section className="space-y-2.5 rounded-2xl border border-rose-200/80 bg-rose-50/40 p-3.5 dark:border-rose-500/30 dark:bg-rose-500/10">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
              <Github className="h-3.5 w-3.5" />
              GitHub &amp; Repo Lock Rescue
            </h4>
            <dl className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="rounded-xl bg-white px-2.5 py-2 dark:bg-slate-900">
                <dt className="text-ink-400 dark:text-slate-400">masterRepo</dt>
                <dd className="truncate text-ink-800 dark:text-slate-100">{workspace.masterRepo || '—'}</dd>
              </div>
              <div className="rounded-xl bg-white px-2.5 py-2 dark:bg-slate-900">
                <dt className="text-ink-400 dark:text-slate-400">installationId</dt>
                <dd className="truncate text-ink-800 dark:text-slate-100">{workspace.githubInstallationId ?? '—'}</dd>
              </div>
            </dl>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={clearFeedOnReset}
                onChange={(e) => setClearFeedOnReset(e.target.checked)}
                className="h-4 w-4 rounded border-ink-300 text-brand-600"
              />
              <span>Clear existing feed posts &amp; webhook logs when resetting</span>
            </label>
            <Button
              size="sm"
              variant="danger"
              icon={Unplug}
              disabled={!workspace.masterRepo && !workspace.githubInstallationId}
              onClick={() => setConfirmGithubReset(true)}
              className="w-full"
            >
              Force Disconnect &amp; Release Repo Lock
            </Button>
          </section>
        </div>
      </Sheet>

      <ConfirmActionModal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
        title={`Remove ${removeTarget?.name || 'member'}?`}
        details={removeTarget?.email || removeTarget?.uid}
        impact="Removes this user from this workspace only. Their DevBrief account and access to other workspaces will remain intact."
        confirmLabel="Remove from Workspace"
        cancelLabel={t('feed.cancel')}
        tone="danger"
        loading={removing}
      />

      <ConfirmActionModal
        open={confirmGithubReset}
        onClose={() => setConfirmGithubReset(false)}
        onConfirm={handleResetGithub}
        title="Force Disconnect & Release Repo Lock?"
        details={workspace.masterRepo || `Installation #${workspace.githubInstallationId}`}
        impact={
          clearFeedOnReset
            ? 'Atomically releases the repository lock, resets GitHub status to disconnected, and clears existing feed posts for this workspace.'
            : 'Atomically releases the repository lock and resets GitHub status to disconnected while keeping existing feed posts.'
        }
        confirmLabel="Force Disconnect"
        cancelLabel={t('feed.cancel')}
        tone="danger"
        loading={resettingGithub}
      />
    </>
  );
}
