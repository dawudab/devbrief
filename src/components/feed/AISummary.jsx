import { Check, AlertTriangle, Sparkles } from 'lucide-react';
import { localizedSummary } from '@shared/translator-core.js';
import { useLanguage } from '@/context/LanguageContext';
import { cn, sanitizeMarkdown } from '@/lib/utils';

export function AISummary({ summary, update = null, compact = false }) {
  const { t, lang } = useLanguage();
  const display = localizedSummary(summary, update, lang);
  if (!display) return null;
  return (
    <div>
      <h3 className={cn('font-semibold leading-snug text-ink-900 dark:text-slate-100', compact ? 'text-[15px]' : 'text-[17px]')}>
        {sanitizeMarkdown(display.headline)}
      </h3>
      <ul className="mt-3 space-y-2">
        {(display.bullets || []).map((b, i) => (
          <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-ink-600 dark:text-slate-300">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            </span>
            <span>{sanitizeMarkdown(b)}</span>
          </li>
        ))}
      </ul>
      {(display.risk === 'high' || display.breaking) && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {t('feed.highRiskWarning')}
        </p>
      )}
    </div>
  );
}

export function AISourceTag({ source }) {
  const { t } = useLanguage();
  const label =
    source === 'council'
      ? t('feed.explainedCouncil')
      : source === 'gemini'
        ? t('feed.explainedGemini')
        : t('feed.autoExplained');
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-400 dark:text-slate-400">
      <Sparkles className="h-3 w-3" />
      {label}
    </span>
  );
}
