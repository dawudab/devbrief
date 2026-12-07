import { Check, Layers, ShieldAlert, ListChecks, GitCommitHorizontal, FileCode2, ExternalLink, Clock, CheckCircle2, AlertCircle, RotateCcw } from 'lucide-react';
import { localizedSummary } from '@shared/translator-core.js';
import { IMPACT_META, approvalMeta } from '@/lib/constants';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { Sheet } from '@/components/ui/Sheet';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { AISourceTag } from './AISummary';
import { cn, deliveryStatus, formatDateTime, sanitizeMarkdown, shortSha } from '@/lib/utils';

export function UpdateDetailSheet({ update, open, onClose }) {
  const { isDeveloper } = useWorkspace();
  const { t, lang } = useLanguage();

  if (!update) return null;

  const activeSummary = isDeveloper ? (update.draftSummary || update.summary) : (update.publishedSummary || update.summary);
  const display = localizedSummary(activeSummary, update, lang);
  const impact = IMPACT_META[display?.impact] || IMPACT_META.maintenance;
  const ImpactIcon = impact.icon;
  const impactKey = IMPACT_META[display?.impact] ? display.impact : 'maintenance';
  const status = deliveryStatus(update);
  const deliveryKey = status.label === 'In review' ? 'inReview' : status.label === 'Shipped' ? 'shipped' : 'inProgress';
  const approval = approvalMeta(update.approvalStatus);
  const breakdown = display?.detailedBreakdown || display?.bullets || [];
  const risk = display?.risk || 'low';
  const filesChanged = update.stats?.filesChanged;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('feed.breakdownTitle')}
      subtitle={formatDateTime(update.createdAt, lang)}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', impact.chip)}>
            <ImpactIcon className="h-3.5 w-3.5" />
            {t(`impact.${impactKey}`)}
          </span>
          <Badge tone={status.tone} icon={status.label === 'Shipped' ? CheckCircle2 : Clock}>
            {t(`delivery.${deliveryKey}`)}
          </Badge>
          <Badge
            tone={approval.tone}
            icon={approval.value === 'approved' ? CheckCircle2 : approval.value === 'changes_requested' ? RotateCcw : AlertCircle}
          >
            {t(`approval.${approval.value}`)}
          </Badge>
        </div>

        <section className="rounded-2xl bg-brand-50/70 p-4 ring-1 ring-inset ring-brand-100 dark:bg-brand-500/15 dark:ring-brand-500/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">{t('feed.breakdownOverview')}</p>
          <h3 className="mt-1.5 text-base font-bold leading-snug text-ink-900 dark:text-slate-100">
            {sanitizeMarkdown(display?.headline)}
          </h3>
          <ul className="mt-3 space-y-2">
            {(display?.bullets || []).map((b, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed text-ink-700 dark:text-slate-300">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                </span>
                <span>{sanitizeMarkdown(b)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2.5">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            <ListChecks className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden="true" />
            {t('feed.breakdownDetails')}
          </h4>
          <ol className="space-y-2.5">
            {breakdown.map((item, idx) => (
              <li key={idx} className="flex items-start gap-3 rounded-2xl bg-ink-50 p-3.5 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/70 dark:ring-slate-800">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-brand-700 ring-1 ring-ink-200 dark:bg-slate-900 dark:ring-slate-800 dark:text-brand-300">
                  {idx + 1}
                </span>
                <p className="text-sm leading-relaxed text-ink-800 dark:text-slate-100">{sanitizeMarkdown(item)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-2xl bg-ink-50 p-3 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/70 dark:ring-slate-800">
            <p className="flex items-center gap-1.5 text-xs font-medium text-ink-500 dark:text-slate-400">
              <Layers className="h-3.5 w-3.5" /> {t('feed.breakdownArea')}
            </p>
            <p className="mt-1 text-sm font-semibold text-ink-900 dark:text-slate-100">{sanitizeMarkdown(display?.area) || '—'}</p>
            {filesChanged != null && (
              <p className="mt-0.5 text-xs text-ink-500 dark:text-slate-400">{t('feed.breakdownFilesCount', { count: filesChanged })}</p>
            )}
          </div>
          <div className="rounded-2xl bg-ink-50 p-3 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/70 dark:ring-slate-800">
            <p className="flex items-center gap-1.5 text-xs font-medium text-ink-500 dark:text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5" /> {t('feed.breakdownRisk')}
            </p>
            <p className="mt-1 text-sm font-semibold text-ink-900 dark:text-slate-100">{t(`feed.risk.${risk}`)}</p>
          </div>
        </section>

        {isDeveloper && (update.commits?.length > 0 || update.stats?.files?.length > 0) && (
          <section className="space-y-2.5 border-t border-ink-100 pt-4 dark:border-slate-800">
            {update.commits?.length > 0 && (
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">
                  <GitCommitHorizontal className="h-3.5 w-3.5" /> Commits ({update.commits.length})
                </h4>
                <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl bg-ink-50 ring-1 ring-inset ring-ink-100 dark:divide-slate-800 dark:bg-slate-800/70 dark:ring-slate-800">
                  {update.commits.map((c) => (
                    <li key={c.sha} className="flex items-start gap-2.5 px-3 py-2">
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 shrink-0 rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-brand-700 ring-1 ring-ink-200 hover:ring-brand-300 dark:bg-slate-900 dark:ring-slate-800 dark:text-brand-300"
                      >
                        {shortSha(c.sha)}
                      </a>
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-mono text-xs text-ink-800 dark:text-slate-100">{String(c.message).split('\n')[0]}</p>
                        <p className="text-[11px] text-ink-400 dark:text-slate-400">@{c.author}</p>
                      </div>
                      {c.url && (
                        <a href={c.url} target="_blank" rel="noreferrer" className="text-ink-400 hover:text-brand-600 dark:text-slate-400" aria-label="Open commit">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {update.stats?.files?.length > 0 && (
              <div>
                <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">
                  <FileCode2 className="h-3.5 w-3.5" /> Files ({update.stats.files.length})
                </h4>
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-2xl bg-ink-50 p-3 font-mono text-[11px] text-ink-600 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/70 dark:text-slate-300 dark:ring-slate-800">
                  {update.stats.files.map((f) => (
                    <li key={f} className="truncate">{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-ink-100 pt-3 text-xs text-ink-400 dark:border-slate-800 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Avatar name={update.actor?.login} src={update.actor?.avatarUrl} size="xs" />
            <span>{t('feed.byActor', { name: update.actor?.login })}</span>
          </div>
          <AISourceTag source={display?.source} />
        </div>
      </div>
    </Sheet>
  );
}
