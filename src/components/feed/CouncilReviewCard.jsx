import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  Cpu,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { backend } from '@/lib/data';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { Button } from '@/components/ui/Button';
import { cn, sanitizeMarkdown } from '@/lib/utils';

const TIER_KEY = {
  simple: 'council.tierSimple',
  standard: 'council.tierStandard',
  complex: 'council.tierComplex',
};

const ROLE_ORDER = [
  'factChecker',
  'clarity',
  'antiMonotony',
  'businessImpact',
  'redactor',
  'leadEditor',
  'drafter',
];

const AGENT_STATUS_STYLES = {
  pass: {
    pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
    labelKey: 'council.statusPass',
  },
  revise: {
    pill: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30',
    labelKey: 'council.statusRevised',
  },
  flag: {
    pill: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
    labelKey: 'council.statusFlagged',
  },
};

const BILLING_SOURCE_META = {
  managed_pool: {
    labelKey: 'council.billingManaged',
    cls: 'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30',
  },
  free_fallback: {
    labelKey: 'council.billingFreeFallback',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  },
  byok_personal: {
    labelKey: 'council.billingPersonalByok',
    cls: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
  },
  byok_workspace: {
    labelKey: 'council.billingWorkspaceByok',
    cls: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  },
};

export function CouncilReviewCard({ update }) {
  const { workspaceId, isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const [expanded, setExpanded] = useState(false);
  const [running, setRunning] = useState(false);

  if (!isDeveloper) return null;

  const review = update?.councilReview || null;
  const tier = review?.tier || 'simple';
  const isPassed = review?.overallVerdict === 'passed';
  const isPublished = update?.publishStatus === 'published';
  const confidence = typeof review?.confidence === 'number' ? Math.round(review.confidence) : null;
  const revisionLoops = Number(review?.revisionLoops) || 0;
  const agents = Array.isArray(review?.agents)
    ? [...review.agents].sort((a, b) => {
        const ai = ROLE_ORDER.indexOf(a.role);
        const bi = ROLE_ORDER.indexOf(b.role);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      })
    : [];

  const handleRunFullCouncil = async () => {
    if (!isOnline || running) return;
    setRunning(true);
    try {
      const res = await backend.runCouncilOnUpdate(workspaceId, update.id, { forceFullCouncil: true });
      toast.success(
        res?.autoPublished ? t('council.runSuccessAutoPublished') : t('council.runSuccess'),
      );
      setExpanded(true);
    } catch (err) {
      toast.error(err);
    } finally {
      setRunning(false);
    }
  };

  const verdictLabel = !review
    ? t('council.verdictNotRun')
    : isPassed && isPublished
      ? t('council.verdictAutoPublished')
      : isPassed
        ? t('council.verdictVerified')
        : t('council.verdictNeedsReview');

  return (
    <section
      aria-label={t('council.title')}
      className="mt-3.5 overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-800/50"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center gap-2 px-3.5 py-2.5 text-start transition hover:bg-slate-100/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 dark:hover:bg-slate-800/80"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-800 dark:text-slate-100">
          <Bot className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          {t('council.title')}
        </span>

        {review && (
          <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-ink-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
            {t(TIER_KEY[tier] || TIER_KEY.standard)}
          </span>
        )}

        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
            !review
              ? 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
              : isPassed
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
                : 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
          )}
        >
          {isPassed ? (
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          )}
          {verdictLabel}
        </span>

        <div className="ms-auto flex items-center gap-2 text-[11px] font-semibold text-ink-500 dark:text-slate-400">
          {confidence != null && (
            <span
              className="rounded-full bg-white px-2 py-0.5 text-ink-700 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
              title={t('council.confidenceLabel')}
            >
              {confidence}%
            </span>
          )}
          {revisionLoops > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-blue-700 ring-1 ring-inset ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30">
              <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
              {t('council.revisionCount', { count: revisionLoops })}
            </span>
          )}
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 text-ink-400 transition-transform duration-200 dark:text-slate-400',
              expanded && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </div>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-slate-200/80 px-3.5 py-3 dark:border-slate-800">
          {agents.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {agents.map((agent, idx) => {
                const statusInfo = AGENT_STATUS_STYLES[agent.status] || AGENT_STATUS_STYLES.pass;
                const notes = [
                  ...(Array.isArray(agent.issues) ? agent.issues : []),
                  ...(Array.isArray(agent.suggestions) ? agent.suggestions : []),
                ]
                  .map((n) => sanitizeMarkdown(n))
                  .filter(Boolean);

                return (
                  <div
                    key={`${agent.role}-${idx}`}
                    className="rounded-xl bg-white p-2.5 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-800"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-ink-800 dark:text-slate-100">
                        {t(`council.agent.${agent.role}`)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {typeof agent.confidence === 'number' && (
                          <span className="text-[11px] font-medium text-ink-400 dark:text-slate-400">
                            {Math.round(agent.confidence)}%
                          </span>
                        )}
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                            statusInfo.pill,
                          )}
                        >
                          {agent.status === 'pass' && <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />}
                          {t(statusInfo.labelKey)}
                        </span>
                      </div>
                    </div>
                    {notes.length > 0 && (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600 dark:text-slate-300">
                        {notes[0]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-ink-500 dark:text-slate-400">{t('council.noAgentDetails')}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              {review?.billingSource && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                    (BILLING_SOURCE_META[review.billingSource] || BILLING_SOURCE_META.managed_pool).cls,
                  )}
                >
                  <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    {t((BILLING_SOURCE_META[review.billingSource] || BILLING_SOURCE_META.managed_pool).labelKey)}
                  </span>
                  {review.providerUsed && (
                    <span className="opacity-75">· {review.providerUsed}</span>
                  )}
                </span>
              )}
              <span className="text-[11px] text-ink-400 dark:text-slate-400">
                {t('council.devOnlyHint')}
              </span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              icon={Sparkles}
              loading={running}
              disabled={!isOnline}
              onClick={handleRunFullCouncil}
            >
              {t('council.runFullCouncil')}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
