import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CreditCard, ExternalLink, Gauge, Sparkles } from 'lucide-react';
import { backend } from '@/lib/data';
import { getMonthlyAiQuota, normalizePlan, PLAN_IDS } from '@/lib/plans';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

const PLAN_TONE = { free: 'ink', solo: 'brand', studio: 'violet', team: 'sky', enterprise: 'emerald' };
const ACTIVE_STATUSES = ['active', 'trialing', 'past_due'];
const UPGRADES = [
  { plan: 'solo', labelKey: 'billing.upgradeSolo' },
  { plan: 'studio', labelKey: 'billing.upgradeStudio' },
];
const STATUS_TONE = { active: 'emerald', trialing: 'sky', past_due: 'amber', canceled: 'ink', unpaid: 'rose' };

/**
 * Workspace "Plan & Billing" card: active tier + monthly Council quota, Stripe Checkout upgrade buttons and the
 * Stripe Billing Portal. Billing fields are written only by the server webhook (see functions/src/billing.js).
 */
export function PlanBillingCard() {
  const { workspace, workspaceId, role } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(null);

  const plan = normalizePlan(workspace?.plan);
  const quotaOverride = typeof workspace?.aiConfig?.quotaOverride === 'number' ? workspace.aiConfig.quotaOverride : null;
  const quota = quotaOverride ?? getMonthlyAiQuota(plan);
  const canManage = role === 'owner' || role === 'lead_dev';
  const status = workspace?.subscriptionStatus || null;
  const hasActiveSub = ACTIVE_STATUSES.includes(status) && Boolean(workspace?.stripeSubscriptionId);
  const planRank = PLAN_IDS.indexOf(plan);
  const upgrades = UPGRADES.filter((u) => PLAN_IDS.indexOf(u.plan) > planRank);

  // Return from Stripe Checkout / Portal: toast once, then strip the query params.
  useEffect(() => {
    const result = params.get('billing');
    if (!result) return;
    if (result === 'success') toast.success(t('billing.checkoutSuccess'));
    else if (result === 'cancelled' || result === 'canceled') toast.toast(t('billing.checkoutCancelled'));
    const next = new URLSearchParams(params);
    next.delete('billing');
    next.delete('session_id');
    setParams(next, { replace: true });
  }, [params, setParams, toast, t]);

  const settingsUrl = (query = '') => `${window.location.origin}/settings${query}`;

  const startCheckout = async (targetPlan) => {
    if (!workspaceId || busy) return;
    setBusy(targetPlan);
    try {
      const { url } = await backend.createStripeCheckoutSession({
        workspaceId,
        plan: targetPlan,
        successUrl: settingsUrl('?billing=success'),
        cancelUrl: settingsUrl('?billing=cancelled'),
      });
      if (url) window.location.assign(url);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const openPortal = async () => {
    if (!workspaceId || busy) return;
    setBusy('portal');
    try {
      const { url } = await backend.createStripePortalSession({ workspaceId, returnUrl: settingsUrl() });
      if (url) window.location.assign(url);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const tierLabel = plan === 'free' ? t('billing.freeSampleName') : t(`plan.${plan}`);

  return (
    <section
      id="billing"
      aria-labelledby="billing-title"
      className="scroll-mt-20 rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 dark:bg-slate-900 dark:ring-slate-800"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="billing-title" className="flex items-center gap-2 text-base font-semibold text-ink-900 dark:text-slate-100">
            <CreditCard className="h-4.5 w-4.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {t('billing.title')}
          </h2>
          <p className="mt-0.5 text-sm text-ink-500 dark:text-slate-400">{t('billing.desc')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={PLAN_TONE[plan] || 'ink'}>{tierLabel}</Badge>
          {status && <Badge tone={STATUS_TONE[status] || 'ink'}>{t(`billing.status.${STATUS_TONE[status] ? status : 'other'}`)}</Badge>}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl bg-slate-50 p-3.5 text-sm ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-800 dark:text-slate-100">
          <Gauge className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          {plan === 'enterprise' && quotaOverride == null
            ? t('billing.quotaCustom')
            : t('billing.quota', { count: quota.toLocaleString() })}
        </span>
        <span className="text-xs text-ink-500 dark:text-slate-400">{t('billing.quotaUnlimitedNote')}</span>
        {workspace?.cancelAtPeriodEnd && (
          <span className="text-xs font-medium text-amber-700 dark:text-amber-300">{t('billing.cancelsAtPeriodEnd')}</span>
        )}
      </div>

      {!canManage ? (
        <p className="mt-3 text-xs text-ink-500 dark:text-slate-400">{t('billing.adminOnly')}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {!hasActiveSub && upgrades.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {upgrades.map((u) => (
                <Button
                  key={u.plan}
                  size="md"
                  variant={u.plan === 'solo' ? 'primary' : 'secondary'}
                  icon={Sparkles}
                  loading={busy === u.plan}
                  disabled={!isOnline || Boolean(busy)}
                  onClick={() => startCheckout(u.plan)}
                  className="w-full sm:w-auto"
                >
                  {t(u.labelKey)}
                </Button>
              ))}
            </div>
          )}
          {!hasActiveSub && upgrades.length > 0 && (
            <p className="text-xs font-medium text-brand-700 dark:text-brand-300">{t('billing.pilotNote')}</p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {workspace?.stripeCustomerId && (
              <Button
                size="md"
                variant="secondary"
                icon={ExternalLink}
                loading={busy === 'portal'}
                disabled={!isOnline || Boolean(busy)}
                onClick={openPortal}
                className="w-full sm:w-auto"
              >
                {t('billing.manage')}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
