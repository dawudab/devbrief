import { useState } from 'react';
import { Map as MapIcon, Plus, Calendar, ArrowUp, ArrowDown, Trash2, Link2, CheckCircle2, Lock } from 'lucide-react';
import { backend } from '@/lib/data';
import { MILESTONE_STATUSES } from '@/lib/constants';
import { localizedSummary } from '@shared/translator-core.js';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { usePlan } from '@/hooks/usePlan';
import { useMilestones, useTickets, useFeed } from '@/hooks/useWorkspaceData';
import { PageHeader } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Sheet } from '@/components/ui/Sheet';
import { CardSkeleton, EmptyState } from '@/components/ui/Feedback';
import { cn, sanitizeMarkdown } from '@/lib/utils';
import { localizeDemoText } from '@/lib/demoL10n';
import { PremiumFeaturePill } from '@/components/billing/PremiumFeaturePill';

const STATUS_TONE = Object.fromEntries(MILESTONE_STATUSES.map((s) => [s.value, s]));

export function RoadmapPage() {
  const { user } = useAuth();
  const { workspaceId, isOwner, isDeveloper } = useWorkspace();
  const { limits, isPremiumPreview } = usePlan();
  const { t, lang } = useLanguage();
  const toast = useToast();
  const { milestones, loading } = useMilestones();
  const { tickets } = useTickets();
  const { updates } = useFeed();

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', targetDate: '' });
  const [saving, setSaving] = useState(false);
  const [linkingId, setLinkingId] = useState(null);

  const create = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await backend.createMilestone(workspaceId, { ...form, order: milestones.length }, user.uid);
      toast.success('Milestone added to roadmap');
      setForm({ title: '', description: '', targetDate: '' });
      setCreating(false);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const move = async (idx, dir) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= milestones.length) return;
    const a = milestones[idx];
    const b = milestones[swapIdx];
    try {
      await Promise.all([
        backend.updateMilestone(workspaceId, a.id, { order: b.order ?? swapIdx }),
        backend.updateMilestone(workspaceId, b.id, { order: a.order ?? idx }),
      ]);
    } catch (err) {
      toast.error(err);
    }
  };

  const setProgress = async (m, progress) => {
    const num = Math.max(0, Math.min(100, Number(progress) || 0));
    const status = num >= 100 ? 'completed' : num > 0 ? 'in_progress' : 'planned';
    try {
      await backend.updateMilestone(workspaceId, m.id, { progress: num, status });
    } catch (err) {
      toast.error(err);
    }
  };

  const toggleLinkUpdate = async (m, updateId) => {
    const current = new Set(m.linkedUpdateIds || []);
    if (current.has(updateId)) current.delete(updateId);
    else current.add(updateId);
    try {
      await backend.updateMilestone(workspaceId, m.id, { linkedUpdateIds: [...current] });
    } catch (err) {
      toast.error(err);
    }
  };

  const toggleLinkTicket = async (m, ticketId) => {
    const current = new Set(m.linkedTicketIds || []);
    if (current.has(ticketId)) current.delete(ticketId);
    else current.add(ticketId);
    try {
      await backend.updateMilestone(workspaceId, m.id, { linkedTicketIds: [...current] });
    } catch (err) {
      toast.error(err);
    }
  };

  const linkingMilestone = milestones.find((m) => m.id === linkingId) || null;
  const roadmapLocked = !limits.roadmapUnlocked;

  if (roadmapLocked) {
    const sampleCards = [
      { title: 'Phase 1: Core Storefront & Payments', progress: 100, tone: 'emerald', status: 'completed' },
      { title: 'Phase 2: Mobile Express Wallet & Loyalty', progress: 65, tone: 'sky', status: 'in_progress' },
    ];
    return (
      <div className="space-y-5">
        <PageHeader
          title={t('roadmap.title')}
          subtitle={t('roadmap.subtitle')}
          action={
            <Badge tone="brand" icon={Lock}>
              {t('plan.proComingSoonBadge')}
            </Badge>
          }
        />

        <div className="relative flex min-h-[340px] items-center justify-center rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-200/70 sm:p-8 dark:bg-slate-900 dark:ring-slate-800">
          {/* Blurred sample sits behind the card; only this decorative layer is clipped, never the card or its CTA. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid select-none grid-cols-1 content-start gap-4 overflow-hidden rounded-3xl p-6 opacity-40 blur-[5px] sm:p-8 md:grid-cols-2"
          >
            {sampleCards.map((s) => (
              <div key={s.title} className="rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-200 dark:bg-slate-800/70 dark:ring-slate-800">
                <Badge tone={s.tone} dot>
                  {t(`milestone.${s.status}`)}
                </Badge>
                <h3 className="mt-2 font-semibold text-ink-900 dark:text-slate-100">{s.title}</h3>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-ink-200">
                  <div className="h-full rounded-full bg-brand-600" style={{ width: `${s.progress}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="relative z-10 flex w-full justify-center text-center">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-elevated ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30">
                <Lock className="h-5 w-5" />
              </span>
              <h2 className="mt-3 font-display text-lg font-bold text-ink-900 dark:text-slate-100">{t('plan.proFeatureTitle')}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500 dark:text-slate-400">{t('plan.roadmapLockedDesc')}</p>
              <button
                type="button"
                disabled
                className="mt-5 inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-2xl bg-ink-100 px-4 py-2.5 text-xs font-semibold leading-snug text-ink-500 ring-1 ring-inset ring-ink-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-800"
              >
                <Lock className="h-3.5 w-3.5 text-ink-400 dark:text-slate-400" />
                <span>{t('plan.upgradeDisabledBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('roadmap.title')}
        subtitle={t('roadmap.subtitle')}
        action={
          (isOwner || isPremiumPreview('roadmapUnlocked')) && (
            <div className="flex flex-wrap items-center gap-2">
              {isPremiumPreview('roadmapUnlocked') && <PremiumFeaturePill />}
              {isOwner && (
                <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
                  {t('roadmap.newMilestone')}
                </Button>
              )}
            </div>
          )
        }
      />

      {loading && !milestones.length ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : milestones.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title={t('roadmap.emptyTitle')}
          action={isOwner && <Button icon={Plus} onClick={() => setCreating(true)}>{t('roadmap.createFirst')}</Button>}
        >
          {isOwner ? t('roadmap.emptyOwner') : t('roadmap.emptyMember')}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {milestones.map((m, idx) => {
            const st = STATUS_TONE[m.status] || MILESTONE_STATUSES[0];
            const linkedUpdates = updates.filter((u) => m.linkedUpdateIds?.includes(u.id));
            const linkedTickets = tickets.filter((tItem) => m.linkedTicketIds?.includes(tItem.id) || tItem.milestoneId === m.id);

            return (
              <article key={m.id} className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 dark:bg-slate-900 dark:ring-slate-800">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={st.tone} dot>{t(`milestone.${st.value}`)}</Badge>
                      {m.targetDate && (
                        <span className="inline-flex items-center gap-1 text-xs text-ink-400 dark:text-slate-400">
                          <Calendar className="h-3.5 w-3.5" /> {t('roadmap.target', { date: m.targetDate })}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-ink-900 dark:text-slate-100">
                      {sanitizeMarkdown(localizeDemoText(m.title, lang))}
                    </h2>
                    {m.description && (
                      <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">
                        {sanitizeMarkdown(localizeDemoText(m.description, lang))}
                      </p>
                    )}
                  </div>

                  {isOwner && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => move(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move up"
                        className="rounded-full p-1.5 text-ink-400 hover:bg-ink-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => move(idx, 1)}
                        disabled={idx === milestones.length - 1}
                        aria-label="Move down"
                        className="rounded-full p-1.5 text-ink-400 hover:bg-ink-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => backend.deleteMilestone(workspaceId, m.id).catch(toast.error)}
                        aria-label="Delete milestone"
                        className="rounded-full p-1.5 text-ink-300 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-ink-500 dark:text-slate-400">{t('roadmap.completion')}</span>
                    <span className="tabular-nums text-ink-800 dark:text-slate-100">{m.progress || 0}%</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-slate-800">
                    <div
                      className={cn('h-full rounded-full transition-all', m.progress >= 100 ? 'bg-emerald-500' : 'bg-brand-600')}
                      style={{ width: `${m.progress || 0}%` }}
                    />
                  </div>

                  {isDeveloper && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={m.progress || 0}
                        onChange={(e) => setProgress(m, e.target.value)}
                        className="h-2 flex-1 accent-brand-600"
                        aria-label="Milestone progress"
                      />
                      <Button size="sm" variant="secondary" icon={Link2} onClick={() => setLinkingId(m.id)}>
                        {t('roadmap.linkWork')}
                      </Button>
                    </div>
                  )}
                </div>

                {(linkedUpdates.length > 0 || linkedTickets.length > 0) && (
                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-ink-100 pt-3 dark:border-slate-800">
                    {linkedUpdates.map((u) => (
                      <span key={u.id} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> {localizedSummary(u.summary, u, lang)?.headline || 'Update'}
                      </span>
                    ))}
                    {linkedTickets.map((tItem) => (
                      <span key={tItem.id} className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-[11px] font-medium text-ink-700 dark:bg-slate-800 dark:text-slate-300">
                        #{tItem.number} {tItem.title}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        title={t('roadmap.modalTitle')}
        subtitle={t('roadmap.modalSub')}
        footer={
          <Button type="submit" form="new-milestone" size="lg" className="w-full" loading={saving} disabled={!form.title.trim()}>
            {t('roadmap.addMilestone')}
          </Button>
        }
      >
        <form id="new-milestone" onSubmit={create} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-700 dark:text-slate-300">{t('roadmap.phaseTitle')}</span>
            <input
              autoFocus
              required
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder={t('roadmap.phasePlaceholder')}
              className="h-12 w-full rounded-xl border-0 bg-ink-50 px-4 text-[15px] text-ink-900 ring-1 ring-inset ring-ink-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800/70 dark:text-slate-100 dark:ring-slate-800 dark:focus:bg-slate-800"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-700 dark:text-slate-300">{t('roadmap.scope')}</span>
            <textarea
              rows={3}
              maxLength={1000}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder={t('roadmap.scopePlaceholder')}
              className="w-full resize-none rounded-xl border-0 bg-ink-50 px-4 py-3 text-[15px] text-ink-900 ring-1 ring-inset ring-ink-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800/70 dark:text-slate-100 dark:ring-slate-800 dark:focus:bg-slate-800"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-700 dark:text-slate-300">{t('roadmap.targetDate')}</span>
            <input
              type="date"
              value={form.targetDate}
              onChange={(e) => setForm((f) => ({ ...f, targetDate: e.target.value }))}
              className="h-12 w-full rounded-xl border-0 bg-ink-50 px-4 text-[15px] text-ink-900 ring-1 ring-inset ring-ink-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800/70 dark:text-slate-100 dark:ring-slate-800 dark:focus:bg-slate-800"
            />
          </label>
        </form>
      </Sheet>

      <Sheet open={Boolean(linkingMilestone)} onClose={() => setLinkingId(null)} title={t('roadmap.linkModalTitle')} subtitle={linkingMilestone?.title}>
        {linkingMilestone && (
          <div className="space-y-5">
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">{t('roadmap.shippedUpdates')}</h4>
              <ul className="space-y-1.5">
                {updates.slice(0, 10).map((u) => {
                  const linked = linkingMilestone.linkedUpdateIds?.includes(u.id);
                  return (
                    <li key={u.id}>
                      <button
                        onClick={() => toggleLinkUpdate(linkingMilestone, u.id)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm ring-1 ring-inset transition',
                          linked ? 'bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' : 'bg-white text-ink-700 ring-ink-200 hover:bg-ink-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800',
                        )}
                      >
                        <span className="truncate">{localizedSummary(u.summary, u, lang)?.headline || u.repo}</span>
                        {linked && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />}
                      </button>
                    </li>
                  );
                })}
                {!updates.length && <li className="text-xs text-ink-400 dark:text-slate-400">{t('roadmap.noUpdates')}</li>}
              </ul>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">{t('roadmap.requests')}</h4>
              <ul className="space-y-1.5">
                {tickets.slice(0, 10).map((tItem) => {
                  const linked = linkingMilestone.linkedTicketIds?.includes(tItem.id);
                  return (
                    <li key={tItem.id}>
                      <button
                        onClick={() => toggleLinkTicket(linkingMilestone, tItem.id)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm ring-1 ring-inset transition',
                          linked ? 'bg-brand-50 text-brand-900 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30' : 'bg-white text-ink-700 ring-ink-200 hover:bg-ink-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800',
                        )}
                      >
                        <span className="truncate">#{tItem.number} {tItem.title}</span>
                        {linked && <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" />}
                      </button>
                    </li>
                  );
                })}
                {!tickets.length && <li className="text-xs text-ink-400 dark:text-slate-400">{t('roadmap.noRequests')}</li>}
              </ul>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
