import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Users,
  Building2,
  Newspaper,
  ClipboardList,
  ShieldCheck,
  Search,
  RefreshCw,
  LogOut,
  Ban,
  CheckCircle2,
  Trash2,
  Eye,
  Layers,
  AlertTriangle,
  Lock,
  Mail,
  MessageCircle,
  Rocket,
  Unplug,
} from 'lucide-react';
import { Github } from '@/components/ui/GithubIcon';
import { backend } from '@/lib/data';
import { PLAN_IDS } from '@/lib/plans';
import { AUDIT_ACTION_META } from '@/lib/constants';
import { mailtoLink, whatsappLink } from '@/lib/contact';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { AuditLogList } from '@/components/settings/AuditLogList';
import { AdminAiControlPanel } from '@/components/admin/AdminAiControlPanel';
import { WorkspaceControlDrawer } from '@/components/admin/WorkspaceControlDrawer';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { CardSkeleton } from '@/components/ui/Feedback';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { cn } from '@/lib/utils';

const PLAN_TONE = {
  free: 'ink',
  solo: 'brand',
  studio: 'violet',
  team: 'sky',
  enterprise: 'emerald',
};

/** Pilot / waitlist plan interest labels (legacy 'pro' / 'agency' requests map to Solo / Studio). */
const PILOT_INTEREST_LABEL = {
  pilot_30_day: '30-Day Pilot',
  free: 'Free / Sample ($0)',
  solo: 'Solo ($24/mo after pilot)',
  pro: 'Solo ($24/mo after pilot)',
  studio: 'Studio ($89/mo after pilot)',
  agency: 'Studio ($89/mo after pilot)',
  team: 'Team ($249/mo after pilot)',
  enterprise: 'Enterprise (custom)',
};

function formatDate(ms, lang) {
  if (!ms) return '—';
  try {
    const locale = lang === 'ar' ? 'ar' : lang === 'fr' ? 'fr-FR' : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

export function AdminPage() {
  const { signOut } = useAuth();
  const { t, lang } = useLanguage();
  const toast = useToast();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState(null);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'workspaces' | 'audit' | 'pilot'
  const [userQuery, setUserQuery] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [wsQuery, setWsQuery] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditWsFilter, setAuditWsFilter] = useState('all');
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [pilotRequests, setPilotRequests] = useState([]);
  const [pilotLoading, setPilotLoading] = useState(false);

  // Modals
  const [statusTarget, setStatusTarget] = useState(null); // { user, nextStatus }
  const [deleteUserTarget, setDeleteUserTarget] = useState(null);
  const [deleteUserConfirmText, setDeleteUserConfirmText] = useState('');
  const [inspectWsId, setInspectWsId] = useState(null);
  const [deleteWsTarget, setDeleteWsTarget] = useState(null);
  const [clearGhTarget, setClearGhTarget] = useState(null);
  const [clearingGh, setClearingGh] = useState(false);

  const inspectWs = useMemo(
    () => (dashboard?.workspaces || []).find((w) => w.id === inspectWsId) || null,
    [dashboard, inspectWsId],
  );

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await backend.adminGetDashboard();
        setDashboard(res);
      } catch (err) {
        toast.error(err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast],
  );

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await backend.adminGetAuditLogs({
        workspaceId: auditWsFilter === 'all' ? null : auditWsFilter,
        action: auditActionFilter === 'all' ? null : auditActionFilter,
      });
      setAuditLogs(res?.logs || []);
    } catch (err) {
      toast.error(err);
    } finally {
      setAuditLoading(false);
    }
  }, [auditWsFilter, auditActionFilter, toast]);

  const loadPilotRequests = useCallback(async () => {
    setPilotLoading(true);
    try {
      const res = await backend.adminGetPilotRequests();
      setPilotRequests(res?.requests || []);
    } catch (err) {
      toast.error(err);
    } finally {
      setPilotLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  useEffect(() => {
    if (activeTab === 'audit') loadAuditLogs();
    if (activeTab === 'pilot') loadPilotRequests();
  }, [activeTab, loadAuditLogs, loadPilotRequests]);

  const stats = dashboard?.stats || {
    totalUsers: 0,
    activeUsers: 0,
    suspendedUsers: 0,
    planBreakdown: { free: 0, solo: 0, studio: 0, team: 0, enterprise: 0 },
    totalWorkspaces: 0,
    totalUpdates: 0,
    totalChangeRequests: 0,
  };

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return (dashboard?.users || []).filter((u) => {
      if (planFilter !== 'all' && u.plan !== planFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.uid || '').toLowerCase().includes(q)
      );
    });
  }, [dashboard?.users, userQuery, planFilter, statusFilter]);

  const filteredWorkspaces = useMemo(() => {
    const q = wsQuery.trim().toLowerCase();
    return (dashboard?.workspaces || []).filter((ws) => {
      if (!q) return true;
      return (
        (ws.name || '').toLowerCase().includes(q) ||
        (ws.ownerName || '').toLowerCase().includes(q) ||
        (ws.masterRepo || '').toLowerCase().includes(q)
      );
    });
  }, [dashboard?.workspaces, wsQuery]);

  const handlePlanChange = async (u, nextPlan) => {
    if (!nextPlan || nextPlan === u.plan) return;
    setBusyKey(`plan-${u.uid}`);
    try {
      await backend.adminSetUserPlan(u.uid, nextPlan);
      toast.success(t('admin.planUpdated', { name: u.displayName, plan: t(`plan.${nextPlan}`) }));
      await loadDashboard(true);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const confirmStatusChange = async () => {
    if (!statusTarget) return;
    const { user: targetUser, nextStatus } = statusTarget;
    setBusyKey(`status-${targetUser.uid}`);
    try {
      await backend.adminSetUserStatus(targetUser.uid, nextStatus);
      toast.success(
        t('admin.statusUpdated', {
          status: nextStatus === 'suspended' ? t('admin.statusSuspended') : t('admin.statusActive'),
        }),
      );
      setStatusTarget(null);
      await loadDashboard(true);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDeleteUser = async (e) => {
    e.preventDefault();
    if (!deleteUserTarget || deleteUserConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setBusyKey(`del-user-${deleteUserTarget.uid}`);
    try {
      await backend.adminDeleteUser(deleteUserTarget.uid);
      toast.success(t('admin.userDeleted'));
      setDeleteUserTarget(null);
      setDeleteUserConfirmText('');
      await loadDashboard(true);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDeleteWorkspace = async () => {
    if (!deleteWsTarget) return;
    setBusyKey(`del-ws-${deleteWsTarget.id}`);
    try {
      await backend.adminDeleteWorkspace(deleteWsTarget.id);
      toast.success(t('admin.wsDeleted'));
      setDeleteWsTarget(null);
      if (inspectWs?.id === deleteWsTarget.id) setInspectWsId(null);
      await loadDashboard(true);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const statCards = [
    {
      label: t('admin.statTotalUsers'),
      value: stats.totalUsers,
      sub: t('admin.statActiveLabel', { active: stats.activeUsers, suspended: stats.suspendedUsers }),
      icon: Users,
      tone: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
    },
    {
      label: t('admin.statActiveUsers'),
      value: `${stats.activeUsers} / ${stats.suspendedUsers}`,
      sub: `${t('admin.statusActive')} · ${t('admin.statusSuspended')}`,
      icon: ShieldCheck,
      tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    {
      label: t('admin.statPlanBreakdown'),
      value: PLAN_IDS.map((p) => stats.planBreakdown?.[p] || 0).join(' · '),
      sub: t('admin.statPlanSummary', Object.fromEntries(PLAN_IDS.map((p) => [p, stats.planBreakdown?.[p] || 0]))),
      icon: Layers,
      tone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
    },
    {
      label: t('admin.statWorkspaces'),
      value: stats.totalWorkspaces,
      sub: t('workspace.isolated'),
      icon: Building2,
      tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
    },
    {
      label: t('admin.statFeedUpdates'),
      value: stats.totalUpdates,
      sub: t('nav.feed'),
      icon: Newspaper,
      tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
    },
    {
      label: t('admin.statChangeRequests'),
      value: stats.totalChangeRequests,
      sub: t('nav.requests'),
      icon: ClipboardList,
      tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
    },
  ];

  return (
    <div className="min-h-dvh bg-ink-50 pb-16 dark:bg-slate-950">
      {/* Admin Top Bar (NO global announcement banner) */}
      <header className="sticky top-0 z-30 border-b border-ink-200/80 bg-white/90 backdrop-blur-lg dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo size="md" showWordmark />
            <Badge tone="brand" icon={ShieldCheck}>
              {t('admin.badge')}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle className="h-9 w-9" />
            <LanguageSwitcher compact />

            <Button
              size="sm"
              variant="secondary"
              icon={RefreshCw}
              loading={refreshing}
              onClick={() => loadDashboard(true)}
            >
              <span className="hidden sm:inline">{t('admin.refresh')}</span>
            </Button>

            <Button size="sm" variant="ghost" icon={LogOut} onClick={signOut}>
              <span className="hidden sm:inline">{t('admin.signOut')}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 pt-6 sm:px-6 sm:pt-8">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl dark:text-slate-100">
            {t('admin.panelTitle')}
          </h1>
          <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">{t('admin.panelSub')}</p>
        </div>

        {/* 1. Platform Overview Stats */}
        <section aria-label="Platform stats">
          {loading && !dashboard ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {statCards.map(({ label, value, sub, icon: Icon, tone }) => (
                <div
                  key={label}
                  className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-800"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-500 dark:text-slate-400">{label}</span>
                    <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', tone)}>
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-2xl font-bold tabular-nums text-ink-950 dark:text-slate-100">{value}</p>
                  <p className="mt-1 truncate text-xs text-ink-500 dark:text-slate-400">{sub}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section Tabs */}
        <SegmentedControl
          ariaLabel="Admin sections"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'users', label: t('admin.tabUsers', { count: filteredUsers.length }), icon: Users },
            { value: 'workspaces', label: t('admin.tabWorkspaces', { count: filteredWorkspaces.length }), icon: Building2 },
            { value: 'ai', label: t('adminAi.tabLabel'), icon: Bot },
            { value: 'audit', label: t('audit.adminTab'), icon: ShieldCheck },
            { value: 'pilot', label: t('admin.tabPilot'), icon: Rocket },
          ]}
        />

        {activeTab === 'ai' && <AdminAiControlPanel />}

        {/* 2. Users Management */}
        {activeTab === 'users' && (
        <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">
              {t('admin.tabUsers', { count: filteredUsers.length })}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 sm:w-64">
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 dark:text-slate-400" />
                <input
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder={t('admin.searchUsers')}
                  className="h-10 w-full rounded-xl border-0 bg-ink-50 pe-3 ps-9 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800/70 dark:text-slate-100 dark:ring-slate-800 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
                />
              </div>

              <Select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
                aria-label="Filter by plan"
                wrapperClassName="w-auto min-w-[130px]"
                className="h-10 py-0 text-xs font-semibold"
              >
                <option value="all" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">{t('admin.allPlans')}</option>
                {PLAN_IDS.map((p) => (
                  <option key={p} value={p} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                    {t(`plan.${p}`)}
                  </option>
                ))}
              </Select>

              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                wrapperClassName="w-auto min-w-[135px]"
                className="h-10 py-0 text-xs font-semibold"
              >
                <option value="all" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">{t('admin.allStatuses')}</option>
                <option value="active" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">{t('admin.statusActive')}</option>
                <option value="suspended" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">{t('admin.statusSuspended')}</option>
              </Select>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {filteredUsers.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-400 dark:text-slate-400">{t('admin.noUsersFound')}</p>
            ) : (
              filteredUsers.map((u) => {
                const suspended = u.status === 'suspended';
                return (
                  <div
                    key={u.uid}
                    className={cn(
                      'flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-inset transition lg:flex-row lg:items-center lg:justify-between',
                      suspended ? 'bg-rose-50/40 ring-rose-200 dark:bg-rose-500/15 dark:ring-rose-500/30' : 'bg-ink-50/50 ring-ink-200/70 hover:bg-white dark:bg-slate-800/70 dark:ring-slate-800',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={u.displayName} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-ink-900 dark:text-slate-100">{u.displayName}</p>
                          <Badge tone={suspended ? 'rose' : 'emerald'} dot>
                            {suspended ? t('admin.statusSuspended') : t('admin.statusActive')}
                          </Badge>
                          <Badge tone={PLAN_TONE[u.plan] || 'ink'}>{t(`plan.${u.plan}`)}</Badge>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500 dark:text-slate-400">
                          {u.email && <span className="truncate">{u.email}</span>}
                          <span>· {t('admin.workspacesCount', { count: u.workspaceCount })}</span>
                          {u.githubInstallationId && (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-brand-700 dark:text-brand-300">
                              <Github className="h-3 w-3" /> #{u.githubInstallationId}
                              {u.githubAccountLogin ? ` (@${u.githubAccountLogin})` : ''}
                            </span>
                          )}
                          {u.createdAt && <span>· {formatDate(u.createdAt, lang)}</span>}
                        </div>
                        {u.workspaces?.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {u.workspaces.map((uw) => (
                              <button
                                key={uw.id}
                                type="button"
                                onClick={() => setInspectWsId(uw.id)}
                                className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-ink-700 ring-1 ring-inset ring-ink-200 transition hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                              >
                                <span className="max-w-[140px] truncate">{uw.name}</span>
                                <span className="text-ink-400 dark:text-slate-500">· {t(`role.${uw.role}Short`)}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Plan Control Dropdown */}
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600 dark:text-slate-300">
                        <span className="sr-only">{t('admin.planLabel')}</span>
                        <Select
                          value={u.plan}
                          disabled={busyKey === `plan-${u.uid}`}
                          onChange={(e) => handlePlanChange(u, e.target.value)}
                          aria-label={`Plan for ${u.displayName}`}
                          wrapperClassName="w-auto min-w-[115px]"
                          className="h-9 bg-white py-0 text-xs font-semibold dark:bg-slate-900"
                        >
                          {PLAN_IDS.map((p) => (
                            <option key={p} value={p} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                              {t(`plan.${p}`)}
                            </option>
                          ))}
                        </Select>
                      </label>

                      {/* Reset User's GitHub Link */}
                      {u.githubInstallationId && (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Unplug}
                          onClick={() => setClearGhTarget(u)}
                        >
                          Reset GitHub Link
                        </Button>
                      )}

                      {/* Suspend / Reactivate */}
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={suspended ? CheckCircle2 : Ban}
                        onClick={() =>
                          setStatusTarget({
                            user: u,
                            nextStatus: suspended ? 'active' : 'suspended',
                          })
                        }
                      >
                        {suspended ? t('admin.reactivateBtn') : t('admin.suspendBtn')}
                      </Button>

                      {/* Permanently Delete Account */}
                      <Button
                        size="sm"
                        variant="danger"
                        icon={Trash2}
                        onClick={() => {
                          setDeleteUserTarget(u);
                          setDeleteUserConfirmText('');
                        }}
                      >
                        {t('admin.deleteUserBtn')}
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
        )}

        {/* 3. Workspaces Management */}
        {activeTab === 'workspaces' && (
        <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">
              {t('admin.tabWorkspaces', { count: filteredWorkspaces.length })}
            </h2>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 dark:text-slate-400" />
              <input
                value={wsQuery}
                onChange={(e) => setWsQuery(e.target.value)}
                placeholder={t('admin.searchWorkspaces')}
                className="h-10 w-full rounded-xl border-0 bg-ink-50 pe-3 ps-9 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800/70 dark:text-slate-100 dark:ring-slate-800 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {filteredWorkspaces.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-400 dark:text-slate-400">{t('admin.noWorkspacesFound')}</p>
            ) : (
              filteredWorkspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="flex flex-col gap-3 rounded-2xl bg-ink-50/50 p-4 ring-1 ring-inset ring-ink-200/70 transition hover:bg-white lg:flex-row lg:items-center lg:justify-between dark:bg-slate-800/70 dark:ring-slate-800"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-xs font-bold text-white">
                        {(ws.name || 'W').charAt(0)}
                      </span>
                      <h3 className="truncate text-sm font-bold text-ink-900 dark:text-slate-100">{ws.name}</h3>
                      <Badge tone={PLAN_TONE[ws.plan] || 'ink'}>{t(`plan.${ws.plan || 'free'}`)}</Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500 dark:text-slate-400">
                      <span>{t('admin.wsOwnerLeads', { owners: ws.ownerCount, leads: ws.leadDevCount })}</span>
                      <span>· {t('admin.wsMembersCount', { count: ws.memberCount })}</span>
                      <span>· {t('admin.wsEventsCount', { count: ws.eventCount })}</span>
                      <span>· {t('admin.wsTicketsCount', { count: ws.ticketCount })}</span>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5 text-xs">
                      <Github className="h-3.5 w-3.5 text-ink-400 dark:text-slate-400" />
                      {ws.masterRepo ? (
                        <span className="inline-flex items-center gap-1 font-mono text-ink-700 dark:text-slate-300">
                          {ws.masterRepo}
                          {ws.isPrivateRepo && <Lock className="h-3 w-3 text-ink-400 dark:text-slate-400" />}
                        </span>
                      ) : (
                        <span className="text-ink-400 dark:text-slate-400">{t('admin.noRepo')}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Eye}
                      onClick={() => setInspectWsId(ws.id)}
                    >
                      {t('admin.inspectBtn')}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      icon={Trash2}
                      onClick={() => setDeleteWsTarget(ws)}
                    >
                      {t('admin.deleteWsBtn')}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
        )}

        {/* 4. Global Audit Logs */}
        {activeTab === 'audit' && (
          <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">
                {t('audit.adminTab')} ({auditLogs.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={auditWsFilter}
                  onChange={(e) => setAuditWsFilter(e.target.value)}
                  className="h-10 w-48 text-xs"
                >
                  <option value="all">{t('audit.filterWorkspace')}</option>
                  {(dashboard?.workspaces || []).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </Select>
                <Select
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                  className="h-10 w-48 text-xs"
                >
                  <option value="all">{t('audit.filterAction')}</option>
                  {Object.entries(AUDIT_ACTION_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </Select>
                <Button size="sm" variant="secondary" icon={RefreshCw} loading={auditLoading} onClick={loadAuditLogs}>
                  Refresh
                </Button>
              </div>
            </div>
            <div className="mt-5">
              {auditLoading && !auditLogs.length ? (
                <CardSkeleton />
              ) : (
                <AuditLogList logs={auditLogs} showWorkspace />
              )}
            </div>
          </section>
        )}

        {/* 5. Pilot & Waitlist Leads */}
        {activeTab === 'pilot' && (
          <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">
                {t('admin.tabPilot')} ({pilotRequests.length})
              </h2>
              <Button size="sm" variant="secondary" icon={RefreshCw} loading={pilotLoading} onClick={loadPilotRequests}>
                Refresh
              </Button>
            </div>
            <div className="mt-5 space-y-3">
              {pilotLoading && !pilotRequests.length ? (
                <CardSkeleton />
              ) : pilotRequests.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-400 dark:text-slate-400">
                  No pilot or waitlist submissions yet.
                </p>
              ) : (
                pilotRequests.map((req) => {
                  const isWa = req.contactType === 'whatsapp';
                  const contactHref = isWa
                    ? whatsappLink(req.contact, `Hi ${req.name}, reaching out from DevBrief regarding your ${req.planInterest} request!`)
                    : mailtoLink(req.contact, {
                        subject: `DevBrief ${PILOT_INTEREST_LABEL[req.planInterest] || '30-Day Pilot'} Access`,
                        body: `Hi ${req.name},\n\nThanks for requesting access to DevBrief for ${req.company || 'your team'}.`,
                      });
                  const planLabel = PILOT_INTEREST_LABEL[req.planInterest] || PILOT_INTEREST_LABEL.pilot_30_day;
                  return (
                    <div
                      key={req.id}
                      className="flex flex-col gap-3 rounded-2xl bg-ink-50/50 p-4 ring-1 ring-inset ring-ink-200/70 sm:flex-row sm:items-center sm:justify-between dark:bg-slate-800/70 dark:ring-slate-800"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-ink-900 dark:text-slate-100">{req.name}</h3>
                          <span className="text-xs font-medium text-ink-500 dark:text-slate-400">· {req.company || req.role || '—'}</span>
                          <Badge tone={PLAN_TONE[{ pro: 'solo', agency: 'studio' }[req.planInterest] || req.planInterest] || 'brand'}>{planLabel}</Badge>
                        </div>
                        <p className="font-mono text-xs text-ink-600 dark:text-slate-300">
                          {req.contact} · {formatDate(req.createdAt, lang)}
                        </p>
                        {req.notes && (
                          <p className="text-xs leading-relaxed text-ink-600 dark:text-slate-400">{req.notes}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {contactHref && (
                          <a href={contactHref} target={isWa ? '_blank' : undefined} rel={isWa ? 'noreferrer' : undefined}>
                            <Button size="sm" variant="primary" icon={isWa ? MessageCircle : Mail}>
                              {isWa ? 'WhatsApp' : 'Email'}
                            </Button>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}
      </main>

      {/* Suspend / Reactivate Confirmation Modal */}
      <Sheet
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={
          statusTarget?.nextStatus === 'suspended'
            ? t('admin.suspendConfirmTitle', { name: statusTarget?.user?.displayName || '' })
            : t('admin.reactivateConfirmTitle', { name: statusTarget?.user?.displayName || '' })
        }
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setStatusTarget(null)}>
              {t('feed.cancel')}
            </Button>
            <Button
              variant={statusTarget?.nextStatus === 'suspended' ? 'danger' : 'primary'}
              size="lg"
              className="flex-1"
              loading={Boolean(busyKey?.startsWith('status-'))}
              onClick={confirmStatusChange}
            >
              {statusTarget?.nextStatus === 'suspended' ? t('admin.suspendBtn') : t('admin.reactivateBtn')}
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-600 dark:text-slate-300">
          {statusTarget?.nextStatus === 'suspended'
            ? t('admin.suspendConfirmDesc')
            : t('admin.reactivateConfirmDesc')}
        </p>
      </Sheet>

      {/* Permanently Delete User Modal (Requires typing DELETE) */}
      <Sheet
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        title={t('admin.deleteUserTitle', { name: deleteUserTarget?.displayName || '' })}
        footer={
          <Button
            type="submit"
            form="confirm-delete-user-form"
            variant="danger"
            size="lg"
            icon={Trash2}
            className="w-full"
            loading={Boolean(busyKey?.startsWith('del-user-'))}
            disabled={deleteUserConfirmText.trim().toUpperCase() !== 'DELETE'}
          >
            {t('admin.confirmPermanentDelete')}
          </Button>
        }
      >
        <form id="confirm-delete-user-form" onSubmit={confirmDeleteUser} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 p-3.5 text-xs leading-relaxed text-rose-800 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
            <span>{t('admin.deleteUserDesc')}</span>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-ink-700 dark:text-slate-300">{t('admin.typeDeleteLabel')}</span>
            <input
              autoFocus
              value={deleteUserConfirmText}
              onChange={(e) => setDeleteUserConfirmText(e.target.value)}
              placeholder="DELETE"
              className="h-11 w-full rounded-xl border-0 bg-ink-50 px-3.5 font-mono text-sm uppercase tracking-widest text-ink-900 ring-1 ring-inset ring-ink-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-800/70 dark:text-slate-100 dark:ring-slate-800 dark:focus:bg-slate-800"
            />
          </label>
        </form>
      </Sheet>

      {/* Workspace Support & Control Drawer */}
      <WorkspaceControlDrawer
        workspace={inspectWs}
        onClose={() => setInspectWsId(null)}
        onMutated={() => loadDashboard(true)}
      />

      {/* Reset User GitHub Link Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(clearGhTarget)}
        onClose={() => setClearGhTarget(null)}
        onConfirm={async () => {
          if (!clearGhTarget || clearingGh) return;
          setClearingGh(true);
          try {
            await backend.adminClearUserGithubInstall({ targetUid: clearGhTarget.uid });
            toast.success(`Cleared GitHub installation link for ${clearGhTarget.displayName}`);
            setClearGhTarget(null);
            await loadDashboard(true);
          } catch (err) {
            toast.error(err);
          } finally {
            setClearingGh(false);
          }
        }}
        title={`Reset GitHub link for ${clearGhTarget?.displayName || 'user'}?`}
        details={
          clearGhTarget?.githubInstallationId
            ? `Installation #${clearGhTarget.githubInstallationId}${clearGhTarget.githubAccountLogin ? ` (@${clearGhTarget.githubAccountLogin})` : ''}`
            : null
        }
        impact="Clears this user's saved githubInstallationId so they can cleanly reconnect their own GitHub account without affecting other workspaces."
        confirmLabel="Reset GitHub Link"
        cancelLabel={t('feed.cancel')}
        tone="amber"
        loading={clearingGh}
      />

      {/* Delete Workspace Confirmation Modal */}
      <Sheet
        open={Boolean(deleteWsTarget)}
        onClose={() => setDeleteWsTarget(null)}
        title={t('admin.deleteWsTitle', { name: deleteWsTarget?.name || '' })}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setDeleteWsTarget(null)}>
              {t('feed.cancel')}
            </Button>
            <Button
              variant="danger"
              size="lg"
              icon={Trash2}
              className="flex-1"
              loading={Boolean(busyKey?.startsWith('del-ws-'))}
              onClick={confirmDeleteWorkspace}
            >
              {t('admin.confirmDeleteWs')}
            </Button>
          </div>
        }
      >
        <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 p-3.5 text-xs leading-relaxed text-rose-800 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
          <span>{t('admin.deleteWsDesc')}</span>
        </div>
      </Sheet>
    </div>
  );
}
