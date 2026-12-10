import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FileEdit,
  FingerprintPattern,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { backend } from '@/lib/data';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { projectPublicationStatus } from '@shared/evidence.js';
import { Button } from '@/components/ui/Button';
import { cn, sanitizeMarkdown } from '@/lib/utils';

const TIER_KEY = {
  deterministic: 'council.tierDeterministic',
  light: 'council.tierLight',
  simple: 'council.tierLight',
  standard: 'council.tierStandard',
  full: 'council.tierFull',
  complex: 'council.tierFull',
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

const CHIP_BASE = 'inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset';
const CHIP_OK = 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30';
const CHIP_WARN = 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30';
const CHIP_NEUTRAL = 'bg-white text-ink-600 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700';

/** Developer-only: verified evidence chips + deterministic repairs (no extra LLM tokens). */
function EvidenceAndRepairs({ bundle, repairs, isPublished, isOfflineFallback, t }) {
  const status = projectPublicationStatus({
    feedState: isPublished ? 'published' : 'draft',
    reviewState: isOfflineFallback ? 'fallback-held' : 'completed',
  });
  const chips = [
    { key: 'feed', label: t(status.feedKey === 'published' ? 'council.evidenceFeedPublished' : 'council.evidenceFeedDraft'), cls: CHIP_NEUTRAL },
    { key: 'review', label: t(status.reviewKey === 'completed' ? 'council.evidenceReviewCompleted' : 'council.evidenceReviewPaused'), cls: status.reviewKey === 'completed' ? CHIP_OK : CHIP_WARN },
  ];
  if (bundle) {
    if (bundle.codeState) {
      chips.push({ key: 'code', label: t(`council.evidence.code.${bundle.codeState}`), cls: bundle.codeState === 'merged' ? CHIP_OK : CHIP_NEUTRAL });
    }
    const deploy = bundle.deployment || 'unverified';
    chips.push({ key: 'deploy', label: t(`council.evidence.deploy.${deploy}`), cls: deploy === 'production-verified' ? CHIP_OK : CHIP_WARN });
    if (bundle.filesChangedCount) {
      chips.push({ key: 'files', label: t('council.evidenceFiles', { count: bundle.filesChangedCount }), cls: CHIP_NEUTRAL });
    }
    if (bundle.hasMigrationFiles) {
      chips.push({
        key: 'migration',
        label: t(bundle.hasMigrationExecutionEvidence ? 'council.evidenceMigrationExecuted' : 'council.evidenceMigrationUnverified'),
        cls: bundle.hasMigrationExecutionEvidence ? CHIP_OK : CHIP_WARN,
      });
    }
    if (bundle.testOnlyChange) chips.push({ key: 'tests', label: t('council.evidenceTestOnly'), cls: CHIP_NEUTRAL });
    if (bundle.generation === 'offline-fallback') chips.push({ key: 'gen', label: t('council.evidenceOfflineFallback'), cls: CHIP_WARN });
  }
  const missing = Array.isArray(bundle?.missingEvidenceMarkers) ? bundle.missingEvidenceMarkers : [];

  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-800">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-600 dark:text-slate-300">
        <FingerprintPattern className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t('council.evidenceTitle')}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <span key={c.key} className={cn(CHIP_BASE, c.cls)}>
            {c.label}
          </span>
        ))}
      </div>
      {missing.length > 0 && (
        <p className="mt-1.5 font-mono text-[10px] text-ink-400 dark:text-slate-500">
          {t('council.evidenceMissing', { items: missing.join(', ') })}
        </p>
      )}
      {repairs.length > 0 && (
        <div className="mt-2.5">
          <p className="text-[11px] font-semibold text-ink-700 dark:text-slate-200">{t('council.repairsTitle')}</p>
          <ul className="mt-1 space-y-1">
            {repairs.map((r, i) => (
              <li key={`${r.ruleId}-${r.lang}-${i}`} className="text-[11px] leading-relaxed text-ink-600 dark:text-slate-300">
                <span className="font-semibold text-amber-800 dark:text-amber-300">{t(`council.repair.${r.ruleId}`)}</span>
                <span className="ms-1 rounded bg-slate-100 px-1 font-mono text-[9.5px] uppercase dark:bg-slate-800">{r.lang}</span>
                <span className="block" dir="auto">
                  <span className="line-through opacity-70">{sanitizeMarkdown(r.before)}</span>
                  {' → '}
                  <span>{sanitizeMarkdown(r.after)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const BILLING_SOURCE_META = {
  managed_pool: {
    labelKey: 'council.billingManaged',
    cls: 'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30',
  },
  free_fallback: {
    labelKey: 'council.billingFreeOptimized',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  },
  offline_fallback: {
    labelKey: 'council.billingOfflineFallback',
    cls: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  },
  byok_personal: {
    labelKey: 'council.billingPersonalByok',
    cls: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
  },
  byok_workspace: {
    labelKey: 'council.billingWorkspaceByok',
    cls: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  },
  deterministic_rules: {
    labelKey: 'council.billingDeterministicRules',
    cls: 'bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30',
  },
};

function shortModelLabel(model = '') {
  const clean = String(model || '').trim();
  if (!clean || clean === 'unknown') return '';
  const parts = clean.split('/');
  return parts[parts.length - 1];
}

export function CouncilReviewCard({ update }) {
  const { workspaceId, isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const [expanded, setExpanded] = useState(false);
  const [running, setRunning] = useState(false);

  if (!isDeveloper) return null;

  const review = update?.councilReview || null;
  const tier = review?.tier || 'light';
  const isPassed = review?.overallVerdict === 'passed';
  const isPublished = update?.publishStatus === 'published';
  const confidence = typeof review?.confidence === 'number' ? Math.round(review.confidence) : null;
  const revisionLoops = Number(review?.revisionLoops) || 0;
  const isOfflineFallback =
    Boolean(review?.fallbackReason) || review?.providerUsed === 'deterministic_fallback';
  const guardrails = Array.isArray(review?.evidenceGuardrailsApplied)
    ? review.evidenceGuardrailsApplied.filter(Boolean)
    : [];

  const evidenceBundle = review?.evidenceBundle && typeof review.evidenceBundle === 'object' ? review.evidenceBundle : null;
  const repairsApplied = Array.isArray(review?.repairsApplied)
    ? review.repairsApplied.filter((r) => r && r.ruleId && typeof r.before === 'string')
    : [];

  const agents = Array.isArray(review?.agents)
    ? [...review.agents].sort((a, b) => {
        const baseA = String(a.role || '').split('.')[0];
        const baseB = String(b.role || '').split('.')[0];
        const ai = ROLE_ORDER.indexOf(baseA);
        const bi = ROLE_ORDER.indexOf(baseB);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      })
    : [];

  const leadEditorAgent = agents.find((a) => a.role === 'leadEditor') || null;
  const revisionsMade = Array.isArray(review?.revisionsMade) && review.revisionsMade.length
    ? review.revisionsMade
    : Array.isArray(leadEditorAgent?.revisionsMade)
      ? leadEditorAgent.revisionsMade
      : [];

  const billingKey = isOfflineFallback
    ? 'offline_fallback'
    : review?.billingSource || 'free_fallback';
  const billingMeta = BILLING_SOURCE_META[billingKey] || BILLING_SOURCE_META.free_fallback;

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
      {/* Collapsed Header Bar */}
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
            {t(TIER_KEY[tier] || TIER_KEY.full)}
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

        {review && (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset',
              billingMeta.cls,
            )}
          >
            <Cpu className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            {t(billingMeta.labelKey)}
          </span>
        )}

        {guardrails.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
            <ShieldCheck className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            {t('council.guardrailBadge', { count: guardrails.length })}
          </span>
        )}

        {repairsApplied.length > 0 && (
          <span className={cn(CHIP_BASE, 'gap-1', CHIP_WARN)}>
            <ShieldCheck className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            {t('council.repairsBadge', { count: repairsApplied.length })}
          </span>
        )}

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

      {/* Expanded Panel */}
      {expanded && (
        <div className="space-y-3 border-t border-slate-200/80 px-3.5 py-3 dark:border-slate-800">
          {/* Fallback Alert Banner */}
          {isOfflineFallback && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t('council.fallbackAlertTitle')}</p>
                <p className="mt-0.5 leading-relaxed opacity-90">
                  {sanitizeMarkdown(review?.fallbackReason) || t('council.fallbackAlertDesc')}
                </p>
              </div>
            </div>
          )}

          {/* Hard Evidence Guardrails Banner */}
          {guardrails.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t('council.guardrailTitle')}</p>
                <ul className="mt-1 space-y-0.5 text-[11.5px] opacity-90">
                  {guardrails.map((g) => (
                    <li key={g}>• {t(`council.guardrail.${g}`)}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {(evidenceBundle || repairsApplied.length > 0) && (
            <EvidenceAndRepairs
              bundle={evidenceBundle}
              repairs={repairsApplied}
              isPublished={isPublished}
              isOfflineFallback={isOfflineFallback}
              t={t}
            />
          )}

          {/* 3-Stage Models Strip */}
          {agents.length > 0 && (() => {
            const drafterModel = shortModelLabel(agents.find((a) => a.role === 'drafter')?.modelUsed || agents.find((a) => a.role === 'drafter')?.model);
            const criticModel = shortModelLabel(agents.find((a) => a.role === 'factChecker')?.modelUsed || agents.find((a) => a.role === 'factChecker')?.model);
            const editorModel = shortModelLabel(leadEditorAgent?.modelUsed || leadEditorAgent?.model);
            const items = [
              drafterModel && { label: t('council.stageDrafter'), model: drafterModel },
              criticModel && { label: t('council.stageCritics'), model: criticModel },
              editorModel && { label: t('council.stageEditor'), model: editorModel },
            ].filter(Boolean);
            if (!items.length) return null;
            return (
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                {items.map((it) => (
                  <span
                    key={it.label}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-ink-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
                  >
                    <span className="font-semibold">{it.label}:</span>
                    <code className="font-mono text-brand-700 dark:text-brand-300">{it.model}</code>
                  </span>
                ))}
              </div>
            );
          })()}

          {/* Lead Editor — Revisions Made Box */}
          {revisionsMade.length > 0 && (
            <div className="rounded-xl bg-brand-50/60 p-3 ring-1 ring-inset ring-brand-200/70 dark:bg-brand-500/10 dark:ring-brand-500/25">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
                <FileEdit className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t('council.revisionsMadeTitle')}
              </p>
              {leadEditorAgent?.note && (
                <p className="mt-1 text-xs font-medium text-ink-800 dark:text-slate-200">
                  {sanitizeMarkdown(leadEditorAgent.note)}
                </p>
              )}
              <ul className="mt-1.5 space-y-1">
                {revisionsMade.map((rev, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-700 dark:text-slate-300">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                    <span>{sanitizeMarkdown(rev)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Per-Agent Breakdown List */}
          {agents.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {agents.map((agent, idx) => {
                const statusInfo = AGENT_STATUS_STYLES[agent.status] || AGENT_STATUS_STYLES.pass;
                const baseRole = String(agent.role || '').split('.')[0];
                const modelBadge = shortModelLabel(agent.modelUsed || agent.model);
                const issues = Array.isArray(agent.issues) ? agent.issues.map(sanitizeMarkdown).filter(Boolean) : [];
                const suggestions = Array.isArray(agent.suggestions)
                  ? agent.suggestions.map(sanitizeMarkdown).filter(Boolean)
                  : [];
                const primaryNote = sanitizeMarkdown(agent.note) || issues[0] || suggestions[0] || '';

                return (
                  <div
                    key={`${agent.role}-${idx}`}
                    className="rounded-xl bg-white p-2.5 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-800"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-ink-800 dark:text-slate-100">
                        {t(`council.agent.${baseRole}`)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {typeof agent.confidence === 'number' && (
                          <span className="text-[11px] font-semibold text-ink-500 dark:text-slate-400">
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

                    {modelBadge && (
                      <p className="mt-1 truncate font-mono text-[10px] text-ink-400 dark:text-slate-500">
                        {modelBadge}
                      </p>
                    )}

                    {primaryNote && (
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-600 dark:text-slate-300">
                        {primaryNote}
                      </p>
                    )}

                    {issues.length > 0 && primaryNote !== issues[0] && (
                      <ul className="mt-1 space-y-0.5 text-[11px] text-amber-800 dark:text-amber-300">
                        {issues.slice(0, 2).map((iss, j) => (
                          <li key={j}>• {iss}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-ink-500 dark:text-slate-400">{t('council.noAgentDetails')}</p>
          )}

          {/* Footer Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-ink-400 dark:text-slate-400">
              {t('council.devOnlyHint')}
            </span>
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
