import { useId, useState } from 'react';
import { PLANS } from '@/lib/plans';
import { useLanguage } from '@/context/LanguageContext';
import { useInView } from '@/hooks/useInView';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

// Illustrative pre-pilot assumptions (per active project, per week) — same figures as the original static graph.
const MANUAL_PER_PROJECT = 3.5;
const DEVBRIEF_PER_PROJECT = 0.5;
const MAX_PROJECTS = 15;
const TIERS = ['free', 'solo', 'studio', 'team'];

/** Smallest self-serve tier whose workspace limit covers `projects` (one workspace per client project). */
function tierFor(projects) {
  return TIERS.find((id) => PLANS[id].maxWorkspaces >= projects) || 'team';
}

/** Widget 3: slide active projects → weekly hours (manual vs DevBrief drafts) and the matching pricing tier. */
export function HoursSavedCalculator() {
  const { t, lang } = useLanguage();
  const sliderId = useId();
  const [ref, inView] = useInView({ threshold: 0.15, triggerOnce: true });
  const [projects, setProjects] = useState(3);
  const fmt = (n) => new Intl.NumberFormat(lang === 'ar' ? 'ar' : lang, { maximumFractionDigits: 1 }).format(n);

  const manual = projects * MANUAL_PER_PROJECT;
  const auto = projects * DEVBRIEF_PER_PROJECT;
  const scaleMax = MAX_PROJECTS * MANUAL_PER_PROJECT;
  const tier = tierFor(projects);
  const bars = [
    { key: 'landing.impact.barManual', hours: manual, fill: '#fb7185' },
    { key: 'landing.impact.barDevBrief', hours: auto, fill: '#10b981' },
  ];

  return (
    <figure
      ref={ref}
      className="story-reveal card-lift rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 lg:col-span-3 dark:bg-slate-900 dark:ring-slate-800"
      data-inview={inView}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <figcaption className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">{t('landing.calc.title')}</figcaption>
        <Badge tone="amber">{t('landing.impact.graphEstimate')}</Badge>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={sliderId} className="text-sm font-semibold text-ink-700 dark:text-slate-300">
            {t('landing.calc.projects')}
          </label>
          <output htmlFor={sliderId} className="font-display text-2xl font-bold tabular-nums text-brand-600 dark:text-brand-300">
            {fmt(projects)}
          </output>
        </div>
        <input
          id={sliderId}
          type="range"
          min={1}
          max={MAX_PROJECTS}
          step={1}
          value={projects}
          onChange={(e) => setProjects(Number(e.target.value))}
          className="calc-range mt-2 w-full"
          style={{ '--fill': `${((projects - 1) / (MAX_PROJECTS - 1)) * 100}%` }}
          aria-valuetext={t('landing.calc.projectsValue', { n: fmt(projects) })}
        />
      </div>

      <div className="mt-5 space-y-4">
        {bars.map((b) => (
          <div key={b.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-ink-700 dark:text-slate-300">{t(b.key)}</span>
              <span className="shrink-0 font-mono font-bold text-ink-900 dark:text-slate-100">{t('landing.impact.hours', { h: fmt(b.hours) })}</span>
            </div>
            <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="mt-2 block h-4 w-full overflow-hidden rounded-full rtl:-scale-x-100" aria-hidden="true">
              <rect width="100" height="4" className="fill-ink-100 dark:fill-slate-800" />
              <rect
                height="4"
                fill={b.fill}
                className="calc-bar"
                width={Math.max(0.8, (b.hours / scaleMax) * 100)}
                style={{ transform: inView ? undefined : 'scaleX(0)' }}
              />
            </svg>
          </div>
        ))}
      </div>

      <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300" aria-live="polite">
        {t('landing.calc.reclaimed', { h: fmt(manual - auto) })}
      </p>

      <div className="mt-5">
        <p className="text-xs font-bold uppercase tracking-wider text-ink-500 dark:text-slate-400">{t('landing.calc.tierLabel')}</p>
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIERS.map((id) => {
            const active = id === tier;
            return (
              <li
                key={id}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'rounded-xl px-3 py-2 text-center ring-1 ring-inset transition',
                  active
                    ? 'bg-brand-600 text-white shadow-glow ring-brand-600'
                    : 'bg-ink-50 text-ink-600 ring-ink-200 dark:bg-slate-800/70 dark:text-slate-400 dark:ring-slate-700',
                )}
              >
                <p className="text-sm font-bold">{PLANS[id].name}</p>
                <p className="font-mono text-xs" dir="ltr">
                  ${PLANS[id].priceMonthly}
                  {PLANS[id].priceMonthly ? '/mo' : ''}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">{t('landing.calc.tierNote', { name: PLANS[tier].name, n: fmt(PLANS[tier].maxWorkspaces) })}</p>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-ink-500 dark:text-slate-400">{t('landing.calc.note')}</p>
    </figure>
  );
}
