import { useState } from 'react';
import { GitCommitHorizontal, Wand2 } from 'lucide-react';
import { heuristicTranslate, parseCommitMessage } from '@shared/translator-core.js';
import { useLanguage } from '@/context/LanguageContext';
import { useInView } from '@/hooks/useInView';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

/** One-click presets: the raw commit (never translated: it's code) + curated briefs per audience (dictionary keys). */
const PRESETS = [
  { id: 'p1', commit: 'perf(db): add orders(created_at, status) index + backoff for webhook retries' },
  { id: 'p2', commit: 'feat(stripe-intent): idempotency webhook guard' },
  { id: 'p3', commit: 'fix(checkout): lazy-load payment sheet to speed up mobile checkout' },
];
const VIEWS = [
  { id: 'owner', key: 'landing.play.viewOwner', icon: '☕' },
  { id: 'client', key: 'landing.play.viewClient', icon: '🤝' },
  { id: 'tech', key: 'landing.play.viewTech', icon: '🛠' },
];
const MAX_LEN = 160;

/** Custom commits go through DevBrief's real offline fast-track translator (shared/translator-core.js), in the browser. */
function translateCustom(message, view, lang) {
  const summary = heuristicTranslate({ kind: 'push', commits: [{ message, sha: 'a4c91e0' }], stats: { files: [], filesChanged: 0 } });
  const local = lang === 'fr' ? summary.fr : lang === 'ar' ? summary.ar : summary;
  const bullets = local?.bullets?.length ? local.bullets : summary.bullets;
  const headline = local?.headline || summary.headline;
  if (view === 'client') return { headline, bullets: bullets.slice(1, 2) };
  if (view === 'tech') {
    const parsed = parseCommitMessage(message);
    const code = [parsed.type, parsed.scope && `(${parsed.scope})`].filter(Boolean).join('');
    const breakdown = local?.detailedBreakdown?.length ? local.detailedBreakdown : summary.detailedBreakdown;
    return { headline: code ? `${code}: ${parsed.subject}` : parsed.subject, bullets: breakdown.slice(0, 3), code: true };
  }
  return { headline, bullets: bullets.slice(0, 2) };
}

function TruthPill({ tone, children }) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-800 ring-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/40',
    amber: 'bg-amber-50 text-amber-800 ring-amber-300 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/40',
    blue: 'bg-blue-50 text-blue-800 ring-blue-300 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/40',
  };
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset', tones[tone])}>{children}</span>;
}

/** Widget 1: pick a preset or type a raw commit, switch the audience, and watch the brief update live. */
export function CommitTranslatorPlayground() {
  const { t, lang } = useLanguage();
  const [ref, inView] = useInView({ threshold: 0.1, triggerOnce: true });
  const [preset, setPreset] = useState('p2');
  const [custom, setCustom] = useState('');
  const [view, setView] = useState('owner');

  const usingCustom = custom.trim().length > 0;
  const commit = usingCustom ? custom.trim() : PRESETS.find((p) => p.id === preset).commit;
  let brief;
  if (usingCustom) {
    brief = translateCustom(custom.trim(), view, lang);
  } else {
    const [headline, ...bullets] = t(`landing.play.${preset}${view[0].toUpperCase()}${view.slice(1)}`).split('|');
    brief = { headline, bullets, code: view === 'tech' };
  }

  return (
    <div ref={ref} className="story-reveal card-lift rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 dark:bg-slate-900 dark:ring-slate-800" data-inview={inView}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-lg font-bold text-ink-900 dark:text-slate-100">
          <Wand2 className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          {t('landing.play.title')}
        </h3>
        <Badge tone="brand">{t('landing.play.badge')}</Badge>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-slate-400">{t('landing.play.sub')}</p>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Input side */}
        <div className="min-w-0 space-y-4">
          <fieldset>
            <legend className="text-xs font-bold uppercase tracking-wider text-ink-500 dark:text-slate-400">{t('landing.play.presetsLabel')}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((p) => {
                const active = !usingCustom && p.id === preset;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setPreset(p.id);
                      setCustom('');
                    }}
                    className={cn(
                      'rounded-xl px-3 py-2 text-start text-sm font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                      active
                        ? 'bg-brand-600 text-white ring-brand-600 shadow-glow'
                        : 'bg-ink-50 text-ink-700 ring-ink-200 hover:bg-brand-50 hover:ring-brand-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-700',
                    )}
                  >
                    {t(`landing.play.${p.id}Label`)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="play-commit" className="text-xs font-bold uppercase tracking-wider text-ink-500 dark:text-slate-400">
              {t('landing.play.customLabel')}
            </label>
            <div className="relative mt-2">
              <GitCommitHorizontal className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-ink-400" aria-hidden="true" />
              <textarea
                id="play-commit"
                rows={2}
                maxLength={MAX_LEN}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder={t('landing.play.customPlaceholder')}
                dir="ltr"
                className="block w-full resize-none rounded-xl bg-ink-950 py-2.5 pe-3 ps-9 font-mono text-[13px] leading-relaxed text-emerald-300 placeholder:text-slate-500 ring-1 ring-inset ring-ink-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <p className="mt-1.5 text-xs text-ink-500 dark:text-slate-400">{t('landing.play.customNote')}</p>
          </div>

          <div className="rounded-xl bg-ink-50 px-3 py-2.5 ring-1 ring-inset ring-ink-200 dark:bg-slate-800/70 dark:ring-slate-700">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-500 dark:text-slate-400">{t('landing.play.rawLabel')}</p>
            <p className="mt-1 break-words font-mono text-[13px] text-ink-800 dark:text-slate-200" dir="ltr">
              {commit}
            </p>
          </div>
        </div>

        {/* Output side */}
        <div className="min-w-0">
          <div role="radiogroup" aria-label={t('landing.play.viewLabel')} className="flex flex-wrap gap-1 rounded-xl bg-ink-100 p-1 dark:bg-slate-800">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={view === v.id}
                onClick={() => setView(v.id)}
                className={cn(
                  'flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:text-sm',
                  view === v.id ? 'bg-white text-ink-950 shadow-sm dark:bg-slate-950 dark:text-white' : 'text-ink-600 hover:text-ink-900 dark:text-slate-400 dark:hover:text-white',
                )}
              >
                <span aria-hidden="true">{v.icon}</span> {t(v.key)}
              </button>
            ))}
          </div>

          <article aria-live="polite" className="mt-3 rounded-2xl bg-gradient-to-br from-brand-50 to-white p-4 ring-1 ring-inset ring-brand-200 dark:from-brand-500/10 dark:to-slate-900 dark:ring-brand-500/30">
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">{t('landing.play.outputLabel')}</p>
            <h4 key={`${commit}-${view}-${lang}`} className={cn('play-swap mt-1.5 font-display text-base font-bold leading-snug text-ink-950 dark:text-white', brief.code && 'break-words font-mono text-sm')} dir={brief.code && usingCustom ? 'ltr' : undefined}>
              {brief.headline}
            </h4>
            <ul key={`${commit}-${view}-${lang}-b`} className="play-swap mt-2 space-y-1.5" style={{ animationDelay: '80ms' }}>
              {brief.bullets.map((b) => (
                <li key={b} className="flex gap-2 text-sm leading-snug text-ink-700 dark:text-slate-300">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-brand-200/70 pt-3 dark:border-brand-500/20">
              <TruthPill tone="green">✓ {t('landing.play.pillMerged')}</TruthPill>
              <TruthPill tone="amber">⏳ {t('landing.play.pillProd')}</TruthPill>
              <TruthPill tone="blue">✎ {t('landing.play.pillDraft')}</TruthPill>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
