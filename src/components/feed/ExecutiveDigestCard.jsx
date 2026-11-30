import { Sparkles, CheckCircle2, AlertCircle, Clock, Milestone } from 'lucide-react';
import { useNow } from '@/hooks/useNow';
import { useLanguage } from '@/context/LanguageContext';
import { Badge } from '@/components/ui/Badge';
import { deliveryStatus } from '@/lib/utils';

const WEEK = 7 * 24 * 3600 * 1000;

const HEALTH_META = {
  on_track: { label: 'On track', tone: 'emerald' },
  needs_attention: { label: 'Needs attention', tone: 'amber' },
  at_risk: { label: 'At risk', tone: 'rose' },
};

export function ExecutiveDigestCard({ updates, milestones, digests }) {
  const { t, lang } = useLanguage();
  const since = useNow() - WEEK;
  const recent = updates.filter((u) => u.createdAt >= since);
  const shippedCount = recent.filter((u) => deliveryStatus(u).label === 'Shipped').length;
  const pendingApprovals = updates.filter((u) => !u.approvalStatus || u.approvalStatus === 'pending').length;
  const activeMilestones = milestones.filter((m) => m.status === 'in_progress' || m.progress > 0).length;

  const latestDigest = digests?.[0];
  const healthKey = latestDigest?.health || (pendingApprovals > 3 ? 'needs_attention' : 'on_track');
  const health = HEALTH_META[healthKey] || HEALTH_META.on_track;

  const useStoredDigest = Boolean(latestDigest) && lang !== 'ar';

  const headline =
    (useStoredDigest && latestDigest?.headline) ||
    (shippedCount === 1
      ? t('feed.digestHeadlineShippedOne')
      : shippedCount > 1
        ? t('feed.digestHeadlineShipped', { count: shippedCount })
        : t('feed.digestHeadlineQuiet'));

  const pendingText =
    pendingApprovals === 1
      ? t('feed.digestPendingOne')
      : pendingApprovals > 1
        ? t('feed.digestPending', { count: pendingApprovals })
        : t('feed.digestAllReviewed');

  const summary =
    (useStoredDigest && latestDigest?.summary) ||
    t('feed.digestSummary', {
      shipped: shippedCount,
      milestones: activeMilestones,
      pending: pendingText,
    });

  return (
    <section className="rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-ink-900 p-5 text-white shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80">
          <Sparkles className="h-3.5 w-3.5" /> {t('feed.digestTitle')}
        </span>
        <Badge tone={health.tone}>{t(`feed.health.${healthKey}`)}</Badge>
      </div>

      <h2 className="mt-2.5 text-lg font-bold leading-snug">{headline}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-white/80">{summary}</p>

      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 backdrop-blur-sm">
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 text-xs text-white/70">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> {t('feed.shipped')}
          </div>
          <p className="mt-0.5 text-lg font-bold tabular-nums">{shippedCount}</p>
        </div>
        <div className="border-x border-white/10 text-center">
          <div className="flex items-center justify-center gap-1 text-xs text-white/70">
            <Milestone className="h-3.5 w-3.5 text-sky-300" /> {t('feed.milestones')}
          </div>
          <p className="mt-0.5 text-lg font-bold tabular-nums">{activeMilestones}</p>
        </div>
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 text-xs text-white/70">
            {pendingApprovals > 0 ? (
              <AlertCircle className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Clock className="h-3.5 w-3.5 text-white/70" />
            )}
            {t('feed.signOffs')}
          </div>
          <p className="mt-0.5 text-lg font-bold tabular-nums">{pendingApprovals}</p>
        </div>
      </div>
    </section>
  );
}
