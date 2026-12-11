import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Inbox, Rocket, Hammer, ClipboardList, Eye, RefreshCw, Lock, ChevronDown, Sparkles } from 'lucide-react';
import { Github } from '@/components/ui/GithubIcon';
import { backend } from '@/lib/data';
import { useNow } from '@/hooks/useNow';
import { usePlan } from '@/hooks/usePlan';
import { isFromMasterRepo } from '@shared/master-repo.js';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useFeed, useTickets, useMilestones, useWeeklyDigests } from '@/hooks/useWorkspaceData';
import { FeedCard } from '@/components/feed/FeedCard';
import { DevStats } from '@/components/feed/DevStats';
import { ExecutiveDigestCard } from '@/components/feed/ExecutiveDigestCard';
import { LiveLinksBar } from '@/components/feed/LiveLinksBar';
import { DeletionRequestBanner } from '@/components/settings/DeleteProjectSheet';
import { SimulateEventButton } from '@/components/dev/SimulateEventButton';
import { CardSkeleton, EmptyState } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { PageHeader } from '@/components/layout/AppShell';
import { cn, deliveryStatus, greeting } from '@/lib/utils';
import { localizeDemoText } from '@/lib/demoL10n';
import { SyntheticBeforeAfterCard } from '@/components/landing/SyntheticBeforeAfterCard';

const FILTERS = [
  { value: 'all', key: 'feed.filter.all' },
  { value: 'feature', key: 'feed.filter.feature' },
  { value: 'fix', key: 'feed.filter.fix' },
  { value: 'improvement', key: 'feed.filter.improvement' },
  { value: 'maintenance', key: 'feed.filter.maintenance' },
];

const WEEK = 7 * 24 * 3600 * 1000;

function OwnerOverview({ updates, tickets }) {
  const { t } = useLanguage();
  const since = useNow() - WEEK;
  const recent = updates.filter((u) => u.createdAt >= since);
  const shipped = recent.filter((u) => deliveryStatus(u).label === 'Shipped').length;
  const inProgress = recent.length - shipped;
  const openRequests = tickets.filter((t) => t.status !== 'completed').length;
  const items = [
    { label: t('feed.shippedWeek'), value: shipped, icon: Rocket, color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' },
    { label: t('feed.inWorks'), value: inProgress, icon: Hammer, color: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400' },
    { label: t('feed.openRequests'), value: openRequests, icon: ClipboardList, color: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400', to: '/requests' },
  ];
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {items.map(({ label, value, icon: Icon, color, to }) => {
        const body = (
          <>
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl', color)}>
              <Icon className="h-4 w-4" />
            </span>
            <p className="mt-2 text-2xl font-bold tabular-nums text-ink-900 dark:text-slate-100">{value}</p>
            <p className="text-xs leading-tight text-ink-500 dark:text-slate-400">{label}</p>
          </>
        );
        const cls = 'rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-100 dark:bg-slate-900 dark:ring-slate-800';
        return to ? (
          <Link key={label} to={to} className={cn(cls, 'transition hover:ring-brand-200')}>
            {body}
          </Link>
        ) : (
          <div key={label} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export function FeedPage() {
  const { user, isSandbox } = useAuth();
  const { workspace, workspaceId, isDeveloper, isLeadDev } = useWorkspace();
  const { limits } = usePlan();
  const { t, lang } = useLanguage();
  const toast = useToast();
  const { updates: rawUpdates, loading } = useFeed();
  const { tickets } = useTickets();
  const { milestones } = useMilestones();
  const { digests } = useWeeklyDigests();
  const [filter, setFilter] = useState('all');
  const [publishFilter, setPublishFilter] = useState('all');
  const [ownerPreview, setOwnerPreview] = useState(false);
  const [confirmRegenerateAll, setConfirmRegenerateAll] = useState(false);
  const [retranslatingAll, setRetranslatingAll] = useState(false);
  const { hash } = useLocation();
  const highlightId = hash.startsWith('#update-') ? hash.slice(8) : null;

  useEffect(() => {
    if (!highlightId || loading) return;
    document.getElementById(`update-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [highlightId, loading]);

  const updates = useMemo(() => rawUpdates.filter((u) => isFromMasterRepo(workspace, u)), [rawUpdates, workspace]);
  const draftCount = useMemo(() => updates.filter((u) => u.publishStatus !== 'published').length, [updates]);
  const publishedCount = updates.length - draftCount;
  const filteredUpdates = useMemo(() => {
    let list = updates;
    if (isDeveloper && publishFilter === 'draft') list = list.filter((u) => u.publishStatus !== 'published');
    else if (isDeveloper && publishFilter === 'published') list = list.filter((u) => u.publishStatus === 'published');
    return filter === 'all' ? list : list.filter((u) => u.summary?.impact === filter);
  }, [updates, filter, isDeveloper, publishFilter]);
  const feedCap = limits.feedHistoryLimit;
  const visible = useMemo(
    () => (feedCap ? filteredUpdates.slice(0, feedCap) : filteredUpdates),
    [filteredUpdates, feedCap],
  );
  const hiddenUpdatesCount = feedCap ? Math.max(0, filteredUpdates.length - feedCap) : 0;
  const repo = workspace?.github?.selectedRepo;

  const handleRegenerateAll = async () => {
    if (!isLeadDev || retranslatingAll) return;
    setRetranslatingAll(true);
    try {
      const res = await backend.retranslateAllUpdates(workspaceId);
      setConfirmRegenerateAll(false);
      toast.success(t('feed.regeneratedAll', { count: res?.updated ?? draftCount }));
    } catch (e) {
      toast.error(e);
    } finally {
      setRetranslatingAll(false);
    }
  };

  return (
    <div className="min-w-0 space-y-5 pb-6 md:pb-0">
      {isDeveloper ? (
        <PageHeader
          title={t('feed.devTitle')}
          subtitle={repo ? <span className="font-mono text-xs">{repo.fullName}</span> : t('feed.noRepo')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {updates.length > 0 && (
                <Button
                  size="sm"
                  variant={ownerPreview ? 'primary' : 'secondary'}
                  icon={Eye}
                  onClick={() => setOwnerPreview((v) => !v)}
                >
                  {ownerPreview ? t('feed.techView') : t('feed.ownerViewPreview')}
                </Button>
              )}
              {isLeadDev && updates.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={RefreshCw}
                  loading={retranslatingAll}
                  onClick={() => setConfirmRegenerateAll(true)}
                >
                  {t('feed.regenerateAll')}
                </Button>
              )}
              {repo && <SimulateEventButton />}
            </div>
          }
        />
      ) : (
        <PageHeader
          title={greeting(user?.displayName, lang)}
          subtitle={localizeDemoText(workspace?.businessProfile?.tagline, lang) || t('feed.ownerSub')}
        />
      )}

      <DeletionRequestBanner />

      {(isSandbox || backend.mode === 'demo') && <SandboxSampleBanner />}

      {/* Top full-width overview / 4-column DevStats bar */}
      {isDeveloper ? (
        repo && <DevStats updates={updates} />
      ) : (
        <div className="space-y-4">
          <ExecutiveDigestCard updates={updates} milestones={milestones} digests={digests} />
          <LiveLinksBar />
          {repo && <OwnerOverview updates={updates} tickets={tickets} />}
        </div>
      )}

      {/* Full-width feed stream */}
      <div className="w-full space-y-4">
          {!repo && isLeadDev && (
            <EmptyState
              icon={Github}
              title={t('feed.connectGithubTitle')}
              action={
                <Link to="/settings">
                  <Button icon={Github}>{t('feed.connectGithubBtn')}</Button>
                </Link>
              }
            >
              {t('feed.connectGithubDesc')}
            </EmptyState>
          )}

          {!repo && !isLeadDev && (
            <EmptyState icon={Inbox} title={t('feed.waitingDevTitle')}>
              {t('feed.waitingDevDesc')}
            </EmptyState>
          )}

          {repo && isDeveloper && updates.length > 0 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
              {[
                { value: 'all', label: `${t('publish.filterAll')} (${updates.length})` },
                { value: 'draft', label: `${t('publish.filterDrafts')} (${draftCount})` },
                { value: 'published', label: `${t('publish.filterPublished')} (${publishedCount})` },
              ].map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setPublishFilter(tab.value)}
                  className={cn(
                    'h-9 shrink-0 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition',
                    publishFilter === tab.value
                      ? 'bg-ink-900 text-white ring-ink-900 dark:bg-slate-100 dark:text-slate-900 dark:ring-slate-100'
                      : 'bg-white text-ink-600 ring-ink-200 hover:bg-ink-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {repo && !isDeveloper && updates.length > 0 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    'h-9 shrink-0 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition',
                    filter === f.value ? 'bg-ink-900 text-white ring-ink-900' : 'bg-white text-ink-600 ring-ink-200 hover:bg-ink-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800',
                  )}
                >
                  {t(f.key)}
                </button>
              ))}
            </div>
          )}

          <section className="space-y-4" aria-live="polite">
            {loading && !updates.length ? (
              <>
                <CardSkeleton />
                <CardSkeleton />
              </>
            ) : repo && visible.length === 0 ? (
              <EmptyState icon={Inbox} title={updates.length ? t('feed.nothingCategory') : t('feed.waitingFirst')} action={!updates.length && isDeveloper && <SimulateEventButton />}>
                {updates.length ? t('feed.tryFilter') : t('feed.waitingFirstDesc')}
              </EmptyState>
            ) : (
              <>
                {visible.map((u, i) => (
                  <FeedCard
                    key={u.id}
                    update={u}
                    highlighted={u.id === highlightId}
                    forceOwnerView={ownerPreview}
                    style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
                  />
                ))}
                {feedCap && (hiddenUpdatesCount > 0 || visible.length >= feedCap) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-400 dark:ring-brand-500/30">
                        <Lock className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-ink-900 dark:text-slate-100">{t('plan.feedHistoryLockedTitle')}</p>
                        {hiddenUpdatesCount > 0 && (
                          <p className="mt-0.5 text-xs text-ink-500 dark:text-slate-400">
                            {t('plan.feedHistoryLockedDesc', { hidden: hiddenUpdatesCount })}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge tone="brand" icon={Lock}>
                      {t('plan.proComingSoonBadge')}
                    </Badge>
                  </div>
                )}
              </>
            )}
          </section>
      </div>

      <ConfirmActionModal
        open={confirmRegenerateAll}
        onClose={() => setConfirmRegenerateAll(false)}
        onConfirm={handleRegenerateAll}
        title={t('confirm.regenerateAllTitle')}
        details={draftCount > 0 ? `${draftCount} unpublished draft(s)` : null}
        impact={t('confirm.regenerateAllImpact')}
        confirmLabel={t('confirm.regenerateAllBtn')}
        cancelLabel={t('feed.cancel')}
        tone="amber"
        loading={retranslatingAll}
      />
    </div>
  );
}

const SAMPLE_OPEN_KEY = 'devsync:sandbox-sample-open';

/** Sandbox-only: collapsible "one change, three readers" synthetic sample at the top of the feed. */
function SandboxSampleBanner() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(SAMPLE_OPEN_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen((v) => {
      try {
        sessionStorage.setItem(SAMPLE_OPEN_KEY, v ? '0' : '1');
      } catch {
        // ignore storage errors
      }
      return !v;
    });
  };
  return (
    <div className="rounded-3xl ring-1 ring-inset ring-brand-200/70 dark:ring-brand-800/50">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="sandbox-sample"
        className="flex w-full items-center justify-between gap-3 rounded-3xl bg-brand-50/70 px-4 py-3 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-brand-950/40"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-brand-800 dark:text-brand-200">
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          {t('sandbox.sampleToggle')}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-brand-700 transition-transform dark:text-brand-300', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div id="sandbox-sample" className="p-2 sm:p-3">
          <SyntheticBeforeAfterCard />
        </div>
      )}
    </div>
  );
}
