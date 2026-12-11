import { FolderLock, Languages, ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useInView } from '@/hooks/useInView';
import { Badge } from '@/components/ui/Badge';

const PILLARS = [
  { id: 'p1', icon: FolderLock, accent: 'bg-brand-50 text-brand-600 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30' },
  { id: 'p2', icon: ShieldCheck, accent: 'bg-emerald-50 text-emerald-600 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' },
  { id: 'p3', icon: Languages, accent: 'bg-violet-50 text-violet-600 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30' },
];

/** Section 3: compact trust & architecture strip, revealed on scroll (staggered). */
export function TrustStrip() {
  const { t } = useLanguage();
  const [ref, inView] = useInView();
  return (
    <section id="trust" aria-labelledby="trust-title" className="scroll-mt-20 py-14 sm:py-20">
      <div ref={ref} className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="story-reveal mx-auto max-w-2xl text-center" data-inview={inView}>
          <Badge tone="emerald">{t('landing.trust.badge')}</Badge>
          <h2 id="trust-title" className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl dark:text-white">
            {t('landing.trust.title')}
          </h2>
        </div>
        <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PILLARS.map(({ id, icon: Icon, accent }, i) => (
            <li
              key={id}
              className="story-reveal rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 dark:bg-slate-900 dark:ring-slate-800"
              data-inview={inView}
              style={{ transitionDelay: inView ? `${120 + i * 120}ms` : '0ms' }}
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ring-1 ring-inset ${accent}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-base font-bold text-ink-900 dark:text-slate-100">{t(`landing.trust.${id}Title`)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-slate-400">{t(`landing.trust.${id}Desc`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
