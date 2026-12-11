import { useLanguage } from '@/context/LanguageContext';
import { useInView } from '@/hooks/useInView';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

/* ------------------------------ Custom pixel-style SVG icons ------------------------------ */
function PushIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="5" y="3" width="2" height="18" fill="currentColor" opacity=".45" />
      <rect x="3" y="4" width="6" height="6" fill="currentColor" />
      <rect x="3" y="15" width="6" height="6" fill="currentColor" />
      <rect x="9" y="12" width="6" height="2" fill="currentColor" opacity=".45" />
      <rect x="15" y="10" width="6" height="6" fill="#22c55e" />
      <rect x="17" y="3" width="2" height="5" fill="currentColor" />
      <rect x="15" y="5" width="2" height="2" fill="currentColor" />
      <rect x="19" y="5" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

function CouncilIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M12 2 L21 5 V12 C21 17 17 20.5 12 22 C7 20.5 3 17 3 12 V5 Z" fill="currentColor" opacity=".18" />
      <path d="M12 2 L21 5 V12 C21 17 17 20.5 12 22 C7 20.5 3 17 3 12 V5 Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="6" y="8" width="3" height="3" fill="currentColor" />
      <rect x="10.5" y="8" width="3" height="3" fill="currentColor" />
      <rect x="15" y="8" width="3" height="3" fill="currentColor" />
      <path d="M8 14.5 l2.6 2.6 L16 12" fill="none" stroke="#22c55e" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

function PhoneBriefIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" fill="currentColor" />
      <rect x="8" y="5" width="8" height="13" fill="#ffffff" />
      <rect x="9" y="7" width="6" height="1.5" fill="currentColor" opacity=".55" />
      <rect x="9" y="10" width="4" height="1.5" fill="currentColor" opacity=".35" />
      <rect x="9" y="13" width="6" height="3" fill="#22c55e" />
      <rect x="10.5" y="19.5" width="3" height="1" fill="#ffffff" />
    </svg>
  );
}

/* ------------------------------ Pillar illustrations ------------------------------ */
function IsolationArt() {
  return (
    <svg viewBox="0 0 96 56" className="h-14 w-24" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="8" y="14" width="30" height="24" fill="#cbd5e1" />
      <rect x="8" y="10" width="14" height="6" fill="#cbd5e1" />
      <rect x="58" y="14" width="30" height="24" fill="#cbd5e1" />
      <rect x="58" y="10" width="14" height="6" fill="#cbd5e1" />
      <rect x="30" y="20" width="36" height="28" fill="#3b82f6" />
      <rect x="30" y="16" width="16" height="6" fill="#3b82f6" />
      <rect x="42" y="28" width="12" height="12" fill="#ffffff" />
      <rect x="44" y="23" width="8" height="2" fill="#ffffff" />
      <rect x="44" y="23" width="2" height="6" fill="#ffffff" />
      <rect x="50" y="23" width="2" height="6" fill="#ffffff" />
      <rect x="47" y="32" width="2" height="4" fill="#3b82f6" />
    </svg>
  );
}

function CouncilArt() {
  const head = (x, c) => (
    <g key={x}>
      <rect x={x} y="12" width="16" height="16" fill={c} />
      <rect x={x + 4} y="17" width="2" height="3" fill="#0f172a" />
      <rect x={x + 10} y="17" width="2" height="3" fill="#0f172a" />
      <rect x={x - 2} y="30" width="20" height="10" fill={c} opacity=".7" />
    </g>
  );
  return (
    <svg viewBox="0 0 96 56" className="h-14 w-24" shapeRendering="crispEdges" aria-hidden="true">
      {head(8, '#a78bfa')}
      {head(40, '#34d399')}
      {head(72, '#fbbf24')}
      <rect x="34" y="44" width="28" height="10" fill="#10b981" />
      <rect x="42" y="48" width="2" height="2" fill="#fff" />
      <rect x="44" y="50" width="2" height="2" fill="#fff" />
      <rect x="46" y="48" width="2" height="2" fill="#fff" />
      <rect x="48" y="46" width="2" height="2" fill="#fff" />
      <rect x="50" y="44" width="2" height="2" fill="#fff" />
    </svg>
  );
}

function LanguagesArt() {
  return (
    <svg viewBox="0 0 96 56" className="h-14 w-24" aria-hidden="true">
      <g shapeRendering="crispEdges">
        <rect x="4" y="8" width="28" height="20" fill="#3b82f6" />
        <rect x="10" y="28" width="6" height="6" fill="#3b82f6" />
        <rect x="34" y="22" width="28" height="20" fill="#8b5cf6" />
        <rect x="40" y="42" width="6" height="6" fill="#8b5cf6" />
        <rect x="64" y="8" width="28" height="20" fill="#10b981" />
        <rect x="80" y="28" width="6" height="6" fill="#10b981" />
      </g>
      <g fill="#fff" fontSize="11" fontWeight="800" textAnchor="middle" fontFamily="ui-monospace, monospace">
        <text x="18" y="22">
          EN
        </text>
        <text x="48" y="36">
          FR
        </text>
        <text x="78" y="23" fontFamily="system-ui, sans-serif" fontSize="13">
          ع
        </text>
      </g>
    </svg>
  );
}

/* ------------------------------ Pipeline ------------------------------ */
const STEPS = [
  {
    id: 'step1',
    Icon: PushIcon,
    accent: 'text-ink-800 bg-ink-100 ring-ink-200 dark:text-slate-100 dark:bg-slate-800 dark:ring-slate-700',
  },
  {
    id: 'step2',
    Icon: CouncilIcon,
    accent: 'text-violet-700 bg-violet-50 ring-violet-200 dark:text-violet-300 dark:bg-violet-500/15 dark:ring-violet-500/30',
  },
  {
    id: 'step3',
    Icon: PhoneBriefIcon,
    accent: 'text-brand-700 bg-brand-50 ring-brand-200 dark:text-brand-300 dark:bg-brand-500/15 dark:ring-brand-500/30',
  },
];

function Connector({ delay }) {
  return (
    <>
      <div className="relative mx-auto h-10 w-1 bg-ink-200 md:hidden dark:bg-slate-700" aria-hidden="true">
        <span
          className="pipeline-pulse-y absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 bg-brand-500 shadow-[0_0_10px_2px_rgba(59,130,246,.6)]"
          style={{ animationDelay: delay }}
        />
      </div>
      <div className="relative hidden h-1 w-full self-center bg-ink-200 md:block dark:bg-slate-700" aria-hidden="true">
        <span
          className="pipeline-pulse absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 bg-brand-500 shadow-[0_0_10px_2px_rgba(59,130,246,.6)]"
          style={{ animationDelay: delay }}
        />
      </div>
    </>
  );
}

const MANUAL_HOURS = 3.5;
const DEVBRIEF_HOURS = 0.5;

/** Section 3: animated pipeline, estimated hours-saved graph + product metrics, and architecture pillars. */
export function ImpactSection() {
  const { t, lang } = useLanguage();
  const fmt = (n) => new Intl.NumberFormat(lang === 'ar' ? 'ar' : lang).format(n);
  const [pipeRef, pipeIn] = useInView({ triggerOnce: true });
  const [graphRef, graphIn] = useInView({ triggerOnce: true });
  const [pillarRef, pillarIn] = useInView({ triggerOnce: true });

  const bars = [
    {
      label: t('landing.impact.barManual'),
      hours: MANUAL_HOURS,
      color: 'bg-rose-400 dark:bg-rose-500',
    },
    {
      label: t('landing.impact.barDevBrief'),
      hours: DEVBRIEF_HOURS,
      color: 'bg-emerald-500',
    },
  ];
  const metrics = [
    { value: '0', label: t('landing.impact.metric1') },
    { value: '5', label: t('landing.impact.metric2') },
    { value: '100%', label: t('landing.impact.metric3') },
  ];
  const pillars = [
    { id: 'p1', Art: IsolationArt },
    { id: 'p2', Art: CouncilArt },
    { id: 'p3', Art: LanguagesArt },
  ];

  return (
    <section id="how-it-works" aria-labelledby="impact-title" className="scroll-mt-20 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Pipeline */}
        <div ref={pipeRef}>
          <div className="story-reveal mx-auto max-w-2xl text-center" data-inview={pipeIn}>
            <Badge tone="brand">{t('landing.impact.badge')}</Badge>
            <h2 id="impact-title" className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-4xl dark:text-white">
              {t('landing.impact.title')}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink-600 dark:text-slate-300">{t('landing.impact.sub')}</p>
          </div>
          <ol
            aria-label={t('landing.impact.pipelineLabel')}
            className="mt-10 grid grid-cols-1 md:grid-cols-[1fr_4rem_1fr_4rem_1fr] md:items-stretch"
          >
            {STEPS.map(({ id, Icon, accent }, i) => (
              <li key={id} className="contents">
                <div
                  className="story-reveal rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-800"
                  data-inview={pipeIn}
                  style={{
                    transitionDelay: pipeIn ? `${100 + i * 160}ms` : '0ms',
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset', accent)}>
                      <Icon />
                    </span>
                    <span className="font-mono text-xs font-bold text-ink-400 dark:text-slate-500">0{i + 1}</span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-ink-900 dark:text-slate-100">
                    {t(`landing.impact.${id}Title`)}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-slate-400">{t(`landing.impact.${id}Desc`)}</p>
                </div>
                {i < STEPS.length - 1 && <Connector delay={`${i * 1.1}s`} />}
              </li>
            ))}
          </ol>
        </div>

        {/* Hours graph + metrics */}
        <div ref={graphRef} className="mt-14 grid grid-cols-1 gap-4 lg:grid-cols-5">
          <figure
            className="story-reveal rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 lg:col-span-3 dark:bg-slate-900 dark:ring-slate-800"
            data-inview={graphIn}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <figcaption className="font-display text-lg font-bold text-ink-900 dark:text-slate-100">
                {t('landing.impact.graphTitle')}
              </figcaption>
              <Badge tone="amber">{t('landing.impact.graphEstimate')}</Badge>
            </div>
            <div className="mt-6 space-y-5">
              {bars.map((b) => (
                <div key={b.label}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-ink-700 dark:text-slate-300">{b.label}</span>
                    <span className="shrink-0 font-mono font-bold text-ink-900 dark:text-slate-100">
                      {t('landing.impact.hours', { h: fmt(b.hours) })}
                    </span>
                  </div>
                  <div className="mt-2 h-4 bg-ink-100 dark:bg-slate-800">
                    <div
                      className={cn('h-full', b.color, graphIn && 'bar-grow')}
                      style={{
                        width: `${(b.hours / MANUAL_HOURS) * 100}%`,
                        transform: graphIn ? undefined : 'scaleX(0)',
                        animationDelay: b.hours === DEVBRIEF_HOURS ? '250ms' : '0ms',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 inline-flex items-center gap-2 bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
              {t('landing.impact.saved', {
                h: fmt(MANUAL_HOURS - DEVBRIEF_HOURS),
              })}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-ink-500 dark:text-slate-400">{t('landing.impact.graphNote')}</p>
          </figure>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-2 lg:grid-cols-1">
            {metrics.map((m, i) => (
              <li
                key={m.label}
                className="story-reveal flex items-center gap-4 rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-800"
                data-inview={graphIn}
                style={{
                  transitionDelay: graphIn ? `${150 + i * 120}ms` : '0ms',
                }}
              >
                <span className="min-w-[4.5rem] font-display text-3xl font-bold tabular-nums text-brand-600 dark:text-brand-300" dir="ltr">
                  {m.value}
                </span>
                <span className="text-sm font-medium leading-snug text-ink-700 dark:text-slate-300">{m.label}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Architecture pillars */}
        <div id="trust" ref={pillarRef} className="mt-16 scroll-mt-24">
          <div className="story-reveal mx-auto max-w-2xl text-center" data-inview={pillarIn}>
            <Badge tone="emerald">{t('landing.trust.badge')}</Badge>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl dark:text-white">
              {t('landing.trust.title')}
            </h2>
          </div>
          <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {pillars.map(({ id, Art }, i) => (
              <li
                key={id}
                className="story-reveal rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-800"
                data-inview={pillarIn}
                style={{
                  transitionDelay: pillarIn ? `${120 + i * 120}ms` : '0ms',
                }}
              >
                <div className="flex h-20 items-center justify-center rounded-2xl bg-ink-50 dark:bg-slate-800/70">
                  <Art />
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-ink-900 dark:text-slate-100">{t(`landing.trust.${id}Title`)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-slate-400">{t(`landing.trust.${id}Desc`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
