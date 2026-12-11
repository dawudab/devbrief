import { useLanguage } from '@/context/LanguageContext';
import { useInView } from '@/hooks/useInView';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import { HoursSavedCalculator } from '@/components/landing/HoursSavedCalculator';

/* ------------------------------ Smooth line icons ------------------------------ */
function PushIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M6 8.5v7" opacity=".55" />
      <path d="M8.5 6h4a4 4 0 0 1 4 4v1.5" opacity=".55" />
      <circle cx="16.5" cy="16" r="3.5" fill="#22c55e" stroke="#22c55e" />
      <path d="M15 16l1.1 1.1L18.2 15" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

function CouncilIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" fill="currentColor" fillOpacity=".14" />
      <circle cx="8" cy="9.5" r="1.2" fill="currentColor" />
      <circle cx="12" cy="9.5" r="1.2" fill="currentColor" />
      <circle cx="16" cy="9.5" r="1.2" fill="currentColor" />
      <path d="M8.5 14.2l2.3 2.3 4.7-4.7" stroke="#22c55e" strokeWidth="2.2" />
    </svg>
  );
}

function PhoneBriefIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="3" fill="currentColor" fillOpacity=".12" />
      <path d="M9 7h6M9 10h4" opacity=".6" />
      <rect x="9" y="13" width="6" height="4" rx="1.5" fill="#22c55e" stroke="none" />
      <path d="M11 19.5h2" />
    </svg>
  );
}

/* ------------------------------ Pillar illustrations ------------------------------ */
function IsolationArt() {
  return (
    <svg viewBox="0 0 96 56" className="h-14 w-24" aria-hidden="true">
      <rect x="6" y="12" width="32" height="26" rx="6" fill="#cbd5e1" />
      <rect x="58" y="12" width="32" height="26" rx="6" fill="#cbd5e1" />
      <rect x="28" y="16" width="40" height="32" rx="8" fill="#3b82f6" />
      <rect x="40" y="29" width="16" height="13" rx="3" fill="#fff" />
      <path d="M43 29v-4a5 5 0 0 1 10 0v4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="48" cy="35.5" r="2" fill="#3b82f6" />
    </svg>
  );
}

function CouncilArt() {
  const head = (x, c) => (
    <g key={x}>
      <circle cx={x} cy="20" r="9" fill={c} />
      <circle cx={x - 3} cy="19" r="1.3" fill="#0f172a" />
      <circle cx={x + 3} cy="19" r="1.3" fill="#0f172a" />
      <path d={`M${x - 12} 40 a12 10 0 0 1 24 0z`} fill={c} opacity=".7" />
    </g>
  );
  return (
    <svg viewBox="0 0 96 56" className="h-14 w-24" aria-hidden="true">
      {head(16, '#a78bfa')}
      {head(48, '#34d399')}
      {head(80, '#fbbf24')}
      <rect x="34" y="43" width="28" height="11" rx="5.5" fill="#10b981" />
      <path d="M42 48.5l3 3 6-6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LanguagesArt() {
  const bubble = (x, y, c, tail) => <path d={`M${x + 6} ${y}h18a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H${tail + 6}l-5 5v-5h-1a6 6 0 0 1-6-6V${y + 6}a6 6 0 0 1 6-6z`} fill={c} />;
  return (
    <svg viewBox="0 0 96 56" className="h-14 w-24" aria-hidden="true">
      {bubble(2, 6, '#3b82f6', 8)}
      {bubble(33, 22, '#8b5cf6', 39)}
      {bubble(64, 6, '#10b981', 70)}
      <g fill="#fff" fontSize="11" fontWeight="800" textAnchor="middle" fontFamily="ui-sans-serif, system-ui, sans-serif">
        <text x="17" y="20">
          EN
        </text>
        <text x="48" y="36">
          FR
        </text>
        <text x="79" y="21" fontSize="13">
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
      <div className="relative mx-auto h-10 w-1 rounded-full bg-ink-200 md:hidden dark:bg-slate-700" aria-hidden="true">
        <span
          className="pipeline-pulse-y absolute left-1/2 h-2.5 w-2.5 rounded-full -translate-x-1/2 -translate-y-1/2 bg-brand-500 shadow-[0_0_10px_2px_rgba(59,130,246,.6)]"
          style={{ animationDelay: delay }}
        />
      </div>
      <div className="relative hidden h-1 w-full self-center rounded-full bg-ink-200 md:block dark:bg-slate-700" aria-hidden="true">
        <span
          className="pipeline-pulse absolute top-1/2 h-2.5 w-2.5 rounded-full -translate-x-1/2 -translate-y-1/2 bg-brand-500 shadow-[0_0_10px_2px_rgba(59,130,246,.6)]"
          style={{ animationDelay: delay }}
        />
      </div>
    </>
  );
}


/** Section 3: animated pipeline, estimated hours-saved graph + product metrics, and architecture pillars. */
export function ImpactSection() {
  const { t } = useLanguage();
    const [pipeRef, pipeIn] = useInView({ triggerOnce: true });
  const [graphRef, graphIn] = useInView({ triggerOnce: true });
  const [pillarRef, pillarIn] = useInView({ triggerOnce: true });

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
                  className="story-reveal card-lift rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-800"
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
          <HoursSavedCalculator />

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
                className="story-reveal card-lift rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-800"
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
