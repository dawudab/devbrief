import { useState } from 'react';
import { Star } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { PilotWaitlistModal } from '@/components/landing/PilotWaitlistModal';
import { cn } from '@/lib/utils';

/**
 * "★ Premium Feature · From $24/mo" pill shown on paid features that Demo Mode unlocks.
 * Clicking it opens the Free 30-Day Pilot survey with Solo pre-selected.
 * `tone="onDark"` for use on gradient / dark cards.
 */
export function PremiumFeaturePill({ className, tone = 'default' }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={t('premium.pillHint')}
        className={cn(
          'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
          tone === 'onDark'
            ? 'bg-white/15 text-amber-200 ring-white/25 hover:bg-white/25'
            : 'bg-amber-50 text-amber-800 ring-amber-200 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30 dark:hover:bg-amber-500/20',
          className,
        )}
      >
        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
        {t('premium.pill')}
      </button>
      <PilotWaitlistModal open={open} onClose={() => setOpen(false)} initialPlan="solo" />
    </>
  );
}
