import { useState } from 'react';
import { Gauge, HeartHandshake, Layers } from 'lucide-react';
import { getMonthlyAiQuota, normalizePlan } from '@/lib/plans';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CryptoSupportModal } from '@/components/billing/CryptoSupportModal';

const PLAN_TONE = { free: 'ink', solo: 'brand', studio: 'violet', team: 'sky', enterprise: 'emerald' };

/**
 * Workspace "Plan & Quota" card: active tier + monthly AI Council quota, and the "Support DevBrief (Crypto)" entry.
 * Paid tiers are applied manually by a Super Admin (e.g. after a verified contribution) — no card payments.
 */
export function PlanQuotaCard() {
  const { workspace, workspaceId } = useWorkspace();
  const { t } = useLanguage();
  const [supportOpen, setSupportOpen] = useState(false);

  const plan = normalizePlan(workspace?.plan);
  const quotaOverride = typeof workspace?.aiConfig?.quotaOverride === 'number' ? workspace.aiConfig.quotaOverride : null;
  const quota = quotaOverride ?? getMonthlyAiQuota(plan);
  const tierLabel = plan === 'free' ? t('billing.freeSampleName') : t(`plan.${plan}`);

  return (
    <section
      id="billing"
      aria-labelledby="plan-quota-title"
      className="scroll-mt-20 rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 dark:bg-slate-900 dark:ring-slate-800"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="plan-quota-title" className="flex items-center gap-2 text-base font-semibold text-ink-900 dark:text-slate-100">
            <Layers className="h-4.5 w-4.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {t('billing.title')}
          </h2>
          <p className="mt-0.5 text-sm text-ink-500 dark:text-slate-400">{t('billing.desc')}</p>
        </div>
        <Badge tone={PLAN_TONE[plan] || 'ink'}>{tierLabel}</Badge>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl bg-slate-50 p-3.5 text-sm ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-800 dark:text-slate-100">
          <Gauge className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          {plan === 'enterprise' && quotaOverride == null
            ? t('billing.quotaCustom')
            : t('billing.quota', { count: quota.toLocaleString() })}
        </span>
        <span className="text-xs text-ink-500 dark:text-slate-400">{t('billing.quotaUnlimitedNote')}</span>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-ink-500 dark:text-slate-400">{t('billing.supportNote')}</p>
        <Button size="md" variant="secondary" icon={HeartHandshake} onClick={() => setSupportOpen(true)} className="w-full shrink-0 sm:w-auto">
          {t('crypto.trigger')}
        </Button>
      </div>

      <CryptoSupportModal open={supportOpen} onClose={() => setSupportOpen(false)} workspaceId={workspaceId} />
    </section>
  );
}
