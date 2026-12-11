import { useState } from 'react';
import { ArrowRight, Briefcase, Code2, Columns3, GitMerge, GitPullRequest, Play, Rocket, UserRound } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { cn } from '@/lib/utils';

const VIEWS = [
  { id: 'owner', icon: Briefcase, accent: 'text-brand-600 dark:text-brand-300' },
  { id: 'client', icon: UserRound, accent: 'text-violet-600 dark:text-violet-300' },
  { id: 'technical', icon: Code2, accent: 'text-emerald-600 dark:text-emerald-300' },
];

const STATUS_PILLS = [
  { key: 'merged', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60' },
  { key: 'prodUnverified', cls: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/60' },
  { key: 'clientDraft', cls: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-800/60' },
];

function ViewPanel({ view, t, compact = false }) {
  const Icon = view.icon;
  return (
    <figure
      className={cn(
        'flex h-full flex-col rounded-2xl bg-white p-4 ring-1 ring-inset ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-700',
        !compact && 'sm:p-5',
      )}
    >
      <figcaption className={cn('flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide', view.accent)}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {t(`landing.sample.view.${view.id}`)}
      </figcaption>
      <blockquote className={cn('mt-2 font-medium leading-relaxed text-ink-900 dark:text-slate-100', compact ? 'text-sm' : 'text-base sm:text-lg')}>
        “{t(`landing.sample.text.${view.id}`)}”
      </blockquote>
      <p className="mt-auto pt-3 text-xs text-ink-500 dark:text-slate-400">{t(`landing.sample.hint.${view.id}`)}</p>
    </figure>
  );
}

/**
 * Public, no-login sample: one synthetic merged PR explained for three readers, with an independent
 * verification bar showing that "merged" is never presented as "live in production".
 * Content is static and synthetic — no repo, account, or network call involved.
 */
export function SyntheticBeforeAfterCard({ onTryChange, onJoinPilot }) {
  const { t } = useLanguage();
  const [viewId, setViewId] = useState('owner');
  const [sideBySide, setSideBySide] = useState(false);
  const active = VIEWS.find((v) => v.id === viewId) || VIEWS[0];

  return (
    <section
      aria-labelledby="sample-title"
      className="rounded-3xl bg-ink-50/80 p-4 ring-1 ring-inset ring-ink-200/80 dark:bg-slate-900/70 dark:ring-slate-800 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">{t('landing.sample.eyebrow')}</p>
          <h2 id="sample-title" className="mt-1 font-display text-xl font-bold tracking-tight text-ink-950 dark:text-white sm:text-2xl">
            {t('landing.sample.title')}
          </h2>
          <p className="mt-1 text-sm text-ink-500 dark:text-slate-400">{t('landing.sample.sub')}</p>
        </div>
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-500 ring-1 ring-inset ring-ink-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700">
          {t('landing.sample.syntheticTag')}
        </span>
      </div>

      {/* Before — raw PR input */}
      <div className="mt-5 rounded-2xl bg-slate-900 p-4 text-slate-100 ring-1 ring-slate-800 dark:bg-slate-950">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          <GitPullRequest className="h-3.5 w-3.5" aria-hidden="true" />
          {t('landing.sample.beforeLabel')}
        </p>
        <p className="mt-2 font-mono text-sm sm:text-base" dir="ltr">Refactored session continuation.</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
          <span className="font-mono" dir="ltr">PR #142</span>
          <span aria-hidden="true">·</span>
          <span>{t('landing.sample.filesChanged', { count: 2 })}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <GitMerge className="h-3 w-3" aria-hidden="true" />
            {t('landing.sample.mergedToMain')}
          </span>
        </p>
      </div>

      {/* Reader switcher */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">{t('landing.sample.afterLabel')}</p>
        <button
          type="button"
          onClick={() => setSideBySide((v) => !v)}
          aria-pressed={sideBySide}
          className={cn(
            'hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 lg:inline-flex',
            sideBySide
              ? 'bg-brand-600 text-white ring-brand-600'
              : 'bg-white text-ink-700 ring-ink-200 hover:ring-brand-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
          )}
        >
          <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
          {t('landing.sample.sideBySide')}
        </button>
      </div>

      <div className={cn('mt-2', sideBySide && 'lg:hidden')}>
        <SegmentedControl
          ariaLabel={t('landing.sample.switcherLabel')}
          value={viewId}
          onChange={setViewId}
          className="w-full"
          options={VIEWS.map((v) => ({ value: v.id, label: t(`landing.sample.view.${v.id}`), icon: v.icon }))}
        />
        <div className="mt-3" aria-live="polite">
          <ViewPanel view={active} t={t} />
        </div>
      </div>

      {sideBySide && (
        <div className="mt-2 hidden gap-3 lg:grid lg:grid-cols-3">
          {VIEWS.map((v) => (
            <ViewPanel key={v.id} view={v} t={t} compact />
          ))}
        </div>
      )}

      {/* Independent verification state — always visible */}
      <div className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-inset ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-700">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">{t('landing.sample.verificationLabel')}</p>
        <ul className="mt-2 flex flex-wrap gap-2" aria-label={t('landing.sample.verificationLabel')}>
          {STATUS_PILLS.map((p) => (
            <li key={p.key} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', p.cls)}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              {t(`landing.sample.status.${p.key}`)}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-ink-500 dark:text-slate-400">{t('landing.sample.verificationNote')}</p>
      </div>

      {(onTryChange || onJoinPilot) && (
      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <Button size="md" variant="primary" onClick={onTryChange} className="w-full sm:w-auto">
          <Play className="h-4 w-4 fill-white" aria-hidden="true" />
          {t('landing.sample.tryCta')}
        </Button>
        <Button size="md" variant="secondary" onClick={onJoinPilot} className="w-full sm:w-auto">
          <Rocket className="h-4 w-4" aria-hidden="true" />
          {t('landing.pilot.cta')}
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </Button>
      </div>
      )}
    </section>
  );
}
