import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, EyeOff, Loader2, RefreshCw, Save, Send, ShieldCheck, Wand2, X } from 'lucide-react';
import { detectSemanticMismatch } from '@shared/translator-core.js';
import { backend } from '@/lib/data';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { COUNCIL_PRESET_OPTIONS } from '@/lib/constants';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

export function PresetToolbar({ update, compact = false }) {
  const { workspaceId, isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const [restylingPreset, setRestylingPreset] = useState(null);

  if (!isDeveloper) return null;

  const activePreset =
    update?.preset ||
    update?.councilReview?.preset ||
    update?.draftSummary?.preset ||
    update?.summary?.preset ||
    'detailed_brief';
  const cachedPresets = update?.presetVersions || {};

  // Cached views switch with 0 AI calls; `force` (Regenerate) is the only path that re-runs the model for a cached view.
  const handleSelectPreset = async (presetId, { force = false } = {}) => {
    if (!isOnline || restylingPreset || (presetId === activePreset && !force)) return;
    setRestylingPreset(presetId);
    try {
      const res = await backend.restyleUpdateWithPreset(workspaceId, update.id, presetId, { force });
      const presetLabel = t(`council.preset.${presetId}`);
      toast.success(
        res?.cached
          ? t('council.presetSwitchedCached', { preset: presetLabel })
          : t('council.restyleSuccess', { preset: presetLabel }),
      );
    } catch (err) {
      toast.error(err);
    } finally {
      setRestylingPreset(null);
    }
  };

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-1.5',
        compact
          ? 'mt-2.5'
          : 'rounded-xl bg-white/80 px-2.5 py-2 ring-1 ring-inset ring-amber-200/70 dark:bg-slate-900/70 dark:ring-slate-800',
      )}
      role="group"
      aria-label={t('council.presetToolbarLabel')}
    >
      <span className="inline-flex items-center gap-1 pe-1 text-[11px] font-semibold text-ink-500 dark:text-slate-400">
        {restylingPreset ? (
          <Loader2 className="h-3 w-3 animate-spin text-brand-600 dark:text-brand-400" aria-hidden="true" />
        ) : (
          <Wand2 className="h-3 w-3 text-brand-600 dark:text-brand-400" aria-hidden="true" />
        )}
        {t('council.stylePreset')}
      </span>
      {COUNCIL_PRESET_OPTIONS.map((opt) => {
        const isActive = activePreset === opt.id;
        const isBusyThis = restylingPreset === opt.id;
        const isCached = !isActive && Boolean(cachedPresets[opt.id]?.summary);
        return (
          <button
            key={opt.id}
            type="button"
            disabled={!isOnline || Boolean(restylingPreset)}
            aria-pressed={isActive}
            title={isCached ? t('council.presetCached') : undefined}
            onClick={() => handleSelectPreset(opt.id)}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60',
              isActive
                ? 'bg-brand-600 text-white shadow-xs dark:bg-brand-500'
                : 'bg-slate-100 text-ink-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
            )}
          >
            {isBusyThis && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
            <span>{t(opt.labelKey)}</span>
            {isCached && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-label={t('council.presetCached')} />
            )}
          </button>
        );
      })}
      <button
        type="button"
        disabled={!isOnline || Boolean(restylingPreset)}
        onClick={() => handleSelectPreset(activePreset, { force: true })}
        title={t('council.presetRegenerate')}
        aria-label={t('council.presetRegenerate')}
        className="inline-flex items-center rounded-full p-1 text-ink-500 transition hover:bg-slate-200 hover:text-ink-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  );
}

function buildCandidateSummary(baseSummary, headline, bulletsText) {
  const cleanHeadline = headline.trim() || baseSummary?.headline || '';
  const cleanBullets = bulletsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 5);
  return {
    ...(baseSummary || {}),
    headline: cleanHeadline,
    bullets: cleanBullets.length ? cleanBullets : baseSummary?.bullets || [],
  };
}

export function DraftPublishPanel({ update }) {
  const { workspaceId, author } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();

  const baseSummary = useMemo(
    () => update.draftSummary || update.summary || {},
    [update.draftSummary, update.summary],
  );
  const [editing, setEditing] = useState(false);
  const [headline, setHeadline] = useState(baseSummary.headline || '');
  const [bulletsText, setBulletsText] = useState((baseSummary.bullets || []).join('\n'));
  const [verifiedMismatch, setVerifiedMismatch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const openEditor = () => {
    setHeadline(baseSummary.headline || '');
    setBulletsText((baseSummary.bullets || []).join('\n'));
    setEditing(true);
  };

  const candidateSummary = useMemo(
    () => (editing ? buildCandidateSummary(baseSummary, headline, bulletsText) : baseSummary),
    [editing, baseSummary, headline, bulletsText],
  );

  const semanticCheck = useMemo(
    () => detectSemanticMismatch(candidateSummary, update),
    [candidateSummary, update],
  );

  const hasWarning = semanticCheck.hasSemanticWarning;
  const warnings = semanticCheck.semanticWarnings;
  const claimsText = warnings.map((w) => `${w.label} ("${w.term}")`).join(', ');
  const publishBlocked = !isOnline || (hasWarning && !verifiedMismatch);

  const handleSaveDraft = async () => {
    if (!isOnline) return;
    setSaving(true);
    try {
      await backend.updateDraftSummary(workspaceId, update.id, candidateSummary, update);
      setEditing(false);
      setVerifiedMismatch(false);
      toast.success(t('publish.draftSaved'));
    } catch (e) {
      toast.error(e);
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (publishBlocked || publishing) return;
    setPublishing(true);
    try {
      await backend.publishUpdate(
        workspaceId,
        update.id,
        { summary: candidateSummary, verifiedMismatch: hasWarning && verifiedMismatch },
        author,
        update,
      );
      setEditing(false);
      setVerifiedMismatch(false);
      toast.success(t('publish.publishedSuccess'));
    } catch (e) {
      toast.error(e);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <EyeOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{t('publish.hiddenFromClients')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!editing ? (
            <Button size="sm" variant="secondary" icon={Edit3} onClick={openEditor} disabled={publishing}>
              {t('publish.editDraft')}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" icon={X} onClick={() => setEditing(false)} disabled={saving || publishing}>
              {t('feed.cancel')}
            </Button>
          )}
          <Button
            size="sm"
            variant="primary"
            icon={Send}
            loading={publishing}
            disabled={publishBlocked || saving}
            onClick={handlePublish}
          >
            {t('publish.publishToClient')}
          </Button>
        </div>
      </div>

      <PresetToolbar update={update} />

      {editing && (
        <div className="space-y-3 rounded-xl bg-white p-3 ring-1 ring-inset ring-amber-200/80 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
              {t('publish.headlineLabel')}
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              maxLength={200}
              className="h-10 w-full rounded-xl border-0 bg-ink-50 px-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
              {t('publish.bulletsLabel')}
            </label>
            <textarea
              rows={3}
              value={bulletsText}
              onChange={(e) => setBulletsText(e.target.value)}
              className="w-full rounded-xl border-0 bg-ink-50 p-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
            />
          </div>
          <div className="flex justify-end">
            <Button size="sm" variant="secondary" icon={Save} loading={saving} disabled={!isOnline} onClick={handleSaveDraft}>
              {t('publish.saveDraft')}
            </Button>
          </div>
        </div>
      )}

      {hasWarning && (
        <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t('publish.semanticWarningTitle')}</p>
              <p className="mt-0.5 leading-relaxed opacity-90">
                {t('publish.semanticWarningDesc', { claims: claimsText })}
              </p>
            </div>
          </div>
          <label className={cn('flex cursor-pointer items-center gap-2 rounded-lg bg-white/80 px-2.5 py-2 font-medium text-ink-800 ring-1 ring-rose-200/80 dark:bg-slate-900/70 dark:text-slate-200 dark:ring-rose-500/30')}>
            <input
              type="checkbox"
              checked={verifiedMismatch}
              onChange={(e) => setVerifiedMismatch(e.target.checked)}
              className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
            />
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
            <span>{t('publish.verifyCheckbox')}</span>
          </label>
        </div>
      )}
    </div>
  );
}

export function PublishedProvenanceBar({ update }) {
  const { t } = useLanguage();
  if (update.publishStatus !== 'published' || !update.publishedByName) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-400 dark:text-slate-400">
      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-3 w-3" />
        {t('publish.publishedBy', { name: update.publishedByName })}
      </span>
      {update.semanticVerifiedByName && (
        <span className="inline-flex items-center gap-1 text-brand-700 dark:text-brand-400">
          <ShieldCheck className="h-3 w-3" />
          {t('publish.verifiedProvenance', { name: update.semanticVerifiedByName })}
        </span>
      )}
    </div>
  );
}
