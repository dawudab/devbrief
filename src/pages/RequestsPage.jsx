import { useMemo, useState } from 'react';
import { Plus, ClipboardList } from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useFeed, useTickets } from '@/hooks/useWorkspaceData';
import { TICKET_STATUSES, STATUS_ICONS } from '@/lib/constants';
import { PageHeader } from '@/components/layout/AppShell';
import { TicketCard } from '@/components/tickets/TicketCard';
import { NewTicketSheet } from '@/components/tickets/NewTicketSheet';
import { TicketDetailSheet } from '@/components/tickets/TicketDetailSheet';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Button } from '@/components/ui/Button';
import { CardSkeleton, EmptyState } from '@/components/ui/Feedback';

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

export function RequestsPage() {
  const { isDeveloper, isTeamMember, isInvestor } = useWorkspace();
  const { t } = useLanguage();
  const { tickets, loading } = useTickets();
  const { updates, loading: feedLoading } = useFeed();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState('open');

  const updatesById = useMemo(() => new Map(updates.map((u) => [u.id, u])), [updates]);
  const isLinkedUpdateDraft = (ticket) => {
    const linked = ticket?.linkedCommit;
    if (!linked) return false;
    if (linked.updateId && updatesById.has(linked.updateId)) {
      return updatesById.get(linked.updateId).publishStatus !== 'published';
    }
    if (linked.updatePublishStatus === 'draft') return true;
    // Non-developers only receive published updates from useFeed(); if updateId isn't in the published list, it's still a draft.
    if (!isDeveloper && !feedLoading && linked.updateId) return true;
    return false;
  };

  const openTicket = tickets.find((t) => t.id === openId) || null;
  const counts = useMemo(
    () => ({ open: tickets.filter((t) => t.status !== 'completed').length, done: tickets.filter((t) => t.status === 'completed').length }),
    [tickets],
  );

  const ownerList = useMemo(() => {
    if (tab === 'open') return tickets.filter((t) => t.status !== 'completed');
    if (tab === 'done') return tickets.filter((t) => t.status === 'completed');
    return tickets;
  }, [tickets, tab]);

  const devGroups = useMemo(
    () =>
      TICKET_STATUSES.map((s) => ({
        ...s,
        items: tickets.filter((t) => t.status === s.value).sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.createdAt - a.createdAt),
      })),
    [tickets],
  );

  const open = (t) => setOpenId(t.id);

  return (
    <div className="min-w-0 space-y-5 pb-12 md:pb-0">
      <PageHeader
        title={isDeveloper ? t('requests.board') : t('requests.title')}
        subtitle={
          isDeveloper
            ? t('requests.devSub')
            : isInvestor
              ? t('requests.investorSub')
              : isTeamMember
                ? t('requests.teamSub')
                : t('requests.ownerSub')
        }
        action={
          !isInvestor && (
            <Button size="sm" icon={Plus} onClick={() => setCreating(true)} className="hidden sm:inline-flex">
              {isTeamMember ? t('requests.newSuggestion') : t('requests.newRequest')}
            </Button>
          )
        }
      />

      {loading && !tickets.length ? (
        <div className="space-y-3">
          <CardSkeleton />
        </div>
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={t('requests.emptyTitle')}
          action={
            !isInvestor && (
              <Button icon={Plus} onClick={() => setCreating(true)}>
                {isTeamMember ? t('requests.shareFirst') : t('requests.createFirst')}
              </Button>
            )
          }
        >
          {t('requests.emptyDesc')}
        </EmptyState>
      ) : isDeveloper ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-start">
          {devGroups.map((g) => {
            const Icon = STATUS_ICONS[g.value];
            return (
              <section key={g.value} className="rounded-3xl bg-ink-50/70 p-3 ring-1 ring-inset ring-ink-100 lg:p-3.5 dark:bg-slate-800/70 dark:ring-slate-800">
                <h2 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-ink-700 dark:text-slate-300">
                  <Icon className="h-4 w-4 text-ink-400 dark:text-slate-400" />
                  {t(`status.${g.value}`)}
                  <span className="rounded-full bg-ink-200/70 px-2 text-xs text-ink-600 dark:text-slate-300">{g.items.length}</span>
                </h2>
                <div className="space-y-2.5">
                  {g.items.length ? g.items.map((tItem) => <TicketCard key={tItem.id} ticket={tItem} onOpen={open} technical linkedDraft={isLinkedUpdateDraft(tItem)} />) : <p className="rounded-2xl border border-dashed border-ink-200 py-6 text-center text-xs text-ink-400 dark:border-slate-800 dark:text-slate-400">{t('requests.emptyCol')}</p>}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          <SegmentedControl
            ariaLabel="Filter requests"
            className="w-full"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'open', label: t('requests.tabOpen'), count: counts.open },
              { value: 'done', label: t('requests.tabDone'), count: counts.done },
              { value: 'all', label: t('requests.tabAll') },
            ]}
          />
          <div className="space-y-2.5">
            {ownerList.length ? ownerList.map((tItem) => <TicketCard key={tItem.id} ticket={tItem} onOpen={open} linkedDraft={isLinkedUpdateDraft(tItem)} />) : <p className="py-8 text-center text-sm text-ink-400 dark:text-slate-400">{t('requests.nothingHere')}</p>}
          </div>
        </>
      )}

      {!isInvestor && (
        <button
          onClick={() => setCreating(true)}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] end-4 z-20 flex h-14 items-center gap-2 rounded-full bg-brand-600 pe-5 ps-4 font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700 active:scale-95 sm:hidden"
          aria-label={t('requests.newRequest')}
        >
          <Plus className="h-5 w-5" /> {t('requests.new')}
        </button>
      )}

      <NewTicketSheet open={creating} onClose={() => setCreating(false)} />
      <TicketDetailSheet key={openId} ticket={openTicket} linkedDraft={isLinkedUpdateDraft(openTicket)} onClose={() => setOpenId(null)} />
    </div>
  );
}
