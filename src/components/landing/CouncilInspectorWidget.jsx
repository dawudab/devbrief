import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useInView } from '@/hooks/useInView';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

const NODES = ['drafter', 'checker', 'editor'];
const SCENARIOS = ['merged', 'verified'];

/** Glowing pixel pulse travelling along the connector between two council nodes (SVG + CSS keyframes only). */
function Pulse({ delay, vertical, tone }) {
  const color = tone === 'amber' ? '#f59e0b' : '#3b82f6';
  return vertical ? (
    <svg viewBox="0 0 8 40" className="mx-auto block h-10 w-2 md:hidden" aria-hidden="true">
      <rect x="3" width="2" height="40" className="fill-ink-200 dark:fill-slate-700" />
      <rect x="1" y="-3" width="6" height="6" fill={color} className="council-pulse-y" style={{ animationDelay: delay, filter: `drop-shadow(0 0 3px ${color})` }} />
    </svg>
  ) : (
    <svg viewBox="0 0 60 8" preserveAspectRatio="none" className="hidden h-2 w-full self-center md:block rtl:-scale-x-100" aria-hidden="true">
      <rect y="3" width="60" height="2" className="fill-ink-200 dark:fill-slate-700" />
      <rect x="-3" y="1" width="6" height="6" fill={color} className="council-pulse-x" style={{ animationDelay: delay, filter: `drop-shadow(0 0 3px ${color})` }} />
    </svg>
  );
}

/** Widget 2: the 3-agent AI Council (Drafter → Fact-Checker → Lead Editor), inspectable per node and per evidence scenario. */
export function CouncilInspectorWidget() {
  const { t } = useLanguage();
  const [ref, inView] = useInView({ threshold: 0.1, triggerOnce: true });
  const [scenario, setScenario] = useState('merged');
  const [node, setNode] = useState('checker');
  const blocked = scenario === 'merged';
  const outcomeKey = blocked ? 'landing.council.outcomeHeld' : 'landing.council.outcomePublished';

  return (
    <div ref={ref} className="story-reveal card-lift rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 dark:bg-slate-900 dark:ring-slate-800" data-inview={inView}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-lg font-bold text-ink-900 dark:text-slate-100">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          {t('landing.council.title')}
        </h3>
        <Badge tone="emerald">{t('landing.council.badge')}</Badge>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-slate-400">{t('landing.council.sub')}</p>

      <div role="radiogroup" aria-label={t('landing.council.scenarioLabel')} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {SCENARIOS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={scenario === id}
            onClick={() => setScenario(id)}
            className={cn(
              'rounded-xl px-3 py-2.5 text-start text-sm font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
              scenario === id
                ? id === 'merged'
                  ? 'bg-amber-50 text-amber-900 ring-amber-400 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/50'
                  : 'bg-emerald-50 text-emerald-900 ring-emerald-400 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/50'
                : 'bg-ink-50 text-ink-600 ring-ink-200 hover:ring-ink-300 dark:bg-slate-800/70 dark:text-slate-400 dark:ring-slate-700',
            )}
          >
            {t(`landing.council.scenario_${id}`)}
          </button>
        ))}
      </div>

      {/* 3-node pipeline */}
      <ol aria-label={t('landing.council.pipelineLabel')} className="mt-5 grid grid-cols-1 md:grid-cols-[1fr_3rem_1fr_3rem_1fr]">
        {NODES.map((id, i) => {
          const active = node === id;
          const flagged = blocked && id !== 'drafter';
          return (
            <li key={id} className="contents">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setNode(id)}
                className={cn(
                  'flex items-center gap-3 rounded-2xl p-3 text-start ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 md:flex-col md:text-center',
                  active
                    ? 'bg-brand-50 ring-2 ring-brand-500 shadow-glow dark:bg-brand-500/15'
                    : 'bg-ink-50 ring-ink-200 hover:-translate-y-0.5 hover:ring-brand-300 dark:bg-slate-800/70 dark:ring-slate-700',
                )}
              >
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold text-white',
                    flagged ? 'bg-amber-500' : 'bg-emerald-500',
                    active && 'council-node-glow',
                  )}
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink-900 dark:text-slate-100">{t(`landing.council.node_${id}`)}</span>
                  <span className={cn('block text-xs font-semibold', flagged ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300')}>
                    {t(`landing.council.state_${id}_${scenario}`)}
                  </span>
                </span>
              </button>
              {i < NODES.length - 1 && (
                <div>
                  <Pulse delay={`${i * 0.9}s`} vertical tone={blocked ? 'amber' : 'blue'} />
                  <Pulse delay={`${i * 0.9}s`} tone={blocked ? 'amber' : 'blue'} />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {/* Inspector panel */}
      <div key={`${node}-${scenario}`} className="play-swap mt-4 rounded-2xl bg-ink-950 p-4 text-slate-200 ring-1 ring-ink-800" aria-live="polite">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          {t('landing.council.inspecting', { name: t(`landing.council.node_${node}`) })}
        </p>
        <p className="mt-2 text-sm leading-relaxed">{t(`landing.council.detail_${node}_${scenario}`)}</p>
        <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div className="rounded-lg bg-white/5 px-3 py-2">
            <dt className="font-semibold text-slate-400">{t('landing.council.evidence')}</dt>
            <dd className="mt-0.5 font-mono text-slate-100" dir="ltr">
              {blocked ? 'pr#142 merged=true · deploy=none' : 'pr#142 merged=true · release v2.4.0 · deploy=prod ✓'}
            </dd>
          </div>
          <div className="rounded-lg bg-white/5 px-3 py-2">
            <dt className="font-semibold text-slate-400">{t('landing.council.claim')}</dt>
            <dd className={cn('mt-0.5 font-semibold', blocked ? 'text-amber-300' : 'text-emerald-300')}>
              {blocked ? (
                <>
                  <s>“{t('landing.council.claimLive')}”</s> → “{t('landing.council.claimMerged')}”
                </>
              ) : (
                <>“{t('landing.council.claimLive')}” ✓</>
              )}
            </dd>
          </div>
        </dl>
        <p className={cn('mt-3 inline-flex items-center gap-2 px-2.5 py-1 text-xs font-bold', blocked ? 'bg-amber-400 text-ink-950' : 'bg-emerald-400 text-ink-950')}>
          {blocked ? '⏸' : '✓'} {t(outcomeKey)}
        </p>
      </div>
    </div>
  );
}
