import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Building2,
  ChevronDown,
  Gauge,
  KeyRound,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Webhook,
} from 'lucide-react';
import { backend } from '@/lib/data';
import { COUNCIL_PRESET_OPTIONS } from '@/lib/constants';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { Sheet } from '@/components/ui/Sheet';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';

const AGENT_ROLES = [
  { id: 'drafter', freeDefault: 'recursive/flint-v1.1:free' },
  { id: 'factChecker', freeDefault: 'nemotron-3-ultra-550b:free' },
  { id: 'clarity', freeDefault: 'nemotron-3-ultra-550b:free' },
  { id: 'antiMonotony', freeDefault: 'nemotron-3-ultra-550b:free' },
  { id: 'businessImpact', freeDefault: 'nemotron-3-ultra-550b:free' },
  { id: 'redactor', freeDefault: 'nemotron-3-ultra-550b:free' },
  { id: 'leadEditor', freeDefault: 'nemotron-3.5-super-vl:free' },
];

const BYOK_PROVIDERS = [
  { id: 'openrouter', labelKey: 'council.providerOpenRouter', placeholder: 'sk-or-v1-...' },
  { id: 'opencode', labelKey: 'council.providerOpenCode', placeholder: 'oc_sk_...' },
  { id: 'gemini', labelKey: 'council.providerGeminiShort', placeholder: 'AIza...' },
  { id: 'deepseek', labelKey: 'council.providerDeepSeek', placeholder: 'sk-...' },
  { id: 'openai', labelKey: 'council.providerOpenAI', placeholder: 'sk-proj-...' },
  { id: 'anthropic', labelKey: 'council.providerAnthropic', placeholder: 'sk-ant-...' },
];

const ROUTING_PROVIDERS = [
  { id: 'auto', labelKey: 'council.providerAuto' },
  { id: 'openrouter', labelKey: 'council.providerOpenRouter' },
  { id: 'opencode', labelKey: 'council.providerOpenCode' },
  { id: 'gemini', labelKey: 'council.providerGeminiShort' },
  { id: 'deepseek', labelKey: 'council.providerDeepSeek' },
  { id: 'openai', labelKey: 'council.providerOpenAI' },
  { id: 'anthropic', labelKey: 'council.providerAnthropic' },
];

const MODEL_HINTS = {
  auto: 'auto',
  openrouter: 'openrouter/free or anthropic/claude-3.5-sonnet',
  opencode: 'deepseek-v4.1-flash-free',
  gemini: 'gemini-2.5-flash / gemini-2.5-pro',
  deepseek: 'deepseek-chat / deepseek-reasoner',
  openai: 'gpt-4o-mini / gpt-4o',
  anthropic: 'claude-3-5-sonnet-latest',
};

const WEBHOOK_MODES = [
  { id: 'managed_pool', labelKey: 'council.webhookModeManaged', shortKey: 'council.webhookModeManagedShort' },
  { id: 'workspace_shared_byok', labelKey: 'council.webhookModeSharedByok', shortKey: 'council.webhookModeSharedShort' },
  { id: 'committer_byok', labelKey: 'council.webhookModeCommitterByok', shortKey: 'council.webhookModeCommitterShort' },
];

function normalizeRouting(raw = {}) {
  const out = {};
  for (const { id: role } of AGENT_ROLES) {
    const entry = raw?.[role];
    if (typeof entry === 'string' && entry.includes(':')) {
      const idx = entry.indexOf(':');
      out[role] = { provider: entry.slice(0, idx), model: entry.slice(idx + 1) };
    } else if (entry && typeof entry === 'object' && entry.provider) {
      out[role] = { provider: entry.provider, model: entry.model || '' };
    } else {
      out[role] = { provider: 'auto', model: '' };
    }
  }
  return out;
}

function AccordionRow({ icon: Icon, title, summaryPill, open, onToggle, children }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 bg-slate-50/80 px-4 py-3 text-start transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 dark:bg-slate-800/50 dark:hover:bg-slate-800"
      >
        <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-ink-800 dark:text-slate-100">
          <Icon className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
            {summaryPill}
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-ink-400 transition-transform duration-200 dark:text-slate-400',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </div>
      </button>
      {open && (
        <div className="border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          {children}
        </div>
      )}
    </div>
  );
}

export function AiCouncilSettingsCard() {
  const { workspace, workspaceId, isLeadDev, isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();

  const savedWsConfig = workspace?.aiConfig || {};
  const [autoPublish, setAutoPublish] = useState(savedWsConfig.autoPublishCleanUpdates === true);
  const [defaultPreset, setDefaultPreset] = useState(savedWsConfig.defaultPreset || 'detailed_brief');
  const [webhookKeyMode, setWebhookKeyMode] = useState(savedWsConfig.webhookKeyMode || 'managed_pool');

  const [quota, setQuota] = useState(null);
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [configuredProviders, setConfiguredProviders] = useState({});
  const [shareWithWorkspace, setShareWithWorkspace] = useState(false);
  const [roleModels, setRoleModels] = useState(() => normalizeRouting({}));
  const [draftKeys, setDraftKeys] = useState({});
  const [savingProvider, setSavingProvider] = useState(null);
  const [confirmRemoveProvider, setConfirmRemoveProvider] = useState(null);
  const [removingKey, setRemovingKey] = useState(false);

  // Request Paid Models modal state
  const [paidModalOpen, setPaidModalOpen] = useState(false);
  const [paidContact, setPaidContact] = useState('');
  const [paidNotes, setPaidNotes] = useState('');
  const [submittingPaidReq, setSubmittingPaidReq] = useState(false);

  // 3 collapsible accordions — ALL closed by default
  const [openByok, setOpenByok] = useState(false);
  const [openWebhook, setOpenWebhook] = useState(false);
  const [openRouting, setOpenRouting] = useState(false);

  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingWsConfig, setSavingWsConfig] = useState(false);

  const loadDevAiState = useCallback(async () => {
    if (!workspaceId || !isDeveloper) return;
    setPrefsLoading(true);
    try {
      const [prefsRes, quotaRes] = await Promise.all([
        backend.getMyWorkspaceAiPrefs?.(workspaceId).catch(() => null),
        backend.getWorkspaceAiQuota?.(workspaceId).catch(() => null),
      ]);
      if (prefsRes) {
        setConfiguredProviders(prefsRes.configuredProviders || {});
        setShareWithWorkspace(Boolean(prefsRes.shareWithWorkspace));
        setRoleModels(normalizeRouting(prefsRes.roleModels || {}));
      }
      if (quotaRes) {
        setQuota(quotaRes);
      }
    } finally {
      setPrefsLoading(false);
    }
  }, [workspaceId, isDeveloper]);

  useEffect(() => {
    const cfg = workspace?.aiConfig || {};
    setAutoPublish(cfg.autoPublishCleanUpdates === true);
    setDefaultPreset(cfg.defaultPreset || 'detailed_brief');
    setWebhookKeyMode(cfg.webhookKeyMode || 'managed_pool');
    setDraftKeys({});
  }, [workspaceId, workspace?.aiConfig]);

  useEffect(() => {
    loadDevAiState();
  }, [loadDevAiState]);

  if (!isDeveloper) return null;

  const persistWorkspaceConfig = async (patch) => {
    if (!isOnline || savingWsConfig) return;
    setSavingWsConfig(true);
    try {
      await backend.updateWorkspaceAiConfig(workspaceId, patch);
      toast.success(t('council.settingsSaved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setSavingWsConfig(false);
    }
  };

  const handleToggleAutoPublish = async () => {
    if (!isLeadDev || !isOnline || savingWsConfig) return;
    const next = !autoPublish;
    setAutoPublish(next);
    await persistWorkspaceConfig({ autoPublishCleanUpdates: next, defaultPreset, webhookKeyMode });
  };

  const handlePresetChange = async (nextPreset) => {
    if (!isLeadDev || !isOnline || savingWsConfig) return;
    setDefaultPreset(nextPreset);
    await persistWorkspaceConfig({ autoPublishCleanUpdates: autoPublish, defaultPreset: nextPreset, webhookKeyMode });
  };

  const handleSaveWebhookMode = async (e) => {
    e.preventDefault();
    const payload = isLeadDev
      ? { autoPublishCleanUpdates: autoPublish, defaultPreset, webhookKeyMode }
      : { webhookKeyMode };
    await persistWorkspaceConfig(payload);
  };

  const handleSaveApiKey = async (providerId) => {
    const keyVal = String(draftKeys[providerId] || '').trim();
    if (!isOnline || keyVal.length < 8 || savingProvider) return;
    setSavingProvider(providerId);
    try {
      const res = await backend.saveMyWorkspaceApiKey(workspaceId, providerId, keyVal);
      setConfiguredProviders((prev) => ({
        ...prev,
        [providerId]: { masked: res.masked, updatedAt: res.updatedAt || Date.now() },
      }));
      setDraftKeys((prev) => ({ ...prev, [providerId]: '' }));
      toast.success(t('council.byokSaved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setSavingProvider(null);
    }
  };

  const handleConfirmRemoveKey = async () => {
    if (!confirmRemoveProvider || !isOnline || removingKey) return;
    setRemovingKey(true);
    try {
      await backend.deleteMyWorkspaceApiKey(workspaceId, confirmRemoveProvider);
      setConfiguredProviders((prev) => {
        const next = { ...prev };
        delete next[confirmRemoveProvider];
        return next;
      });
      setConfirmRemoveProvider(null);
      toast.success(t('council.byokRemoved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setRemovingKey(false);
    }
  };

  const handleToggleShare = async () => {
    if (!isOnline || savingPrefs) return;
    const nextShare = !shareWithWorkspace;
    setShareWithWorkspace(nextShare);
    setSavingPrefs(true);
    try {
      await backend.saveMyWorkspaceAiPrefs(workspaceId, { shareWithWorkspace: nextShare });
      toast.success(t('council.prefsSaved'));
    } catch (err) {
      setShareWithWorkspace(!nextShare);
      toast.error(err);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSaveRouting = async (e) => {
    e.preventDefault();
    if (!isOnline || savingPrefs) return;
    setSavingPrefs(true);
    try {
      const cleaned = {};
      for (const { id: role } of AGENT_ROLES) {
        const entry = roleModels[role];
        if (!entry || entry.provider === 'auto') continue;
        cleaned[role] = {
          provider: entry.provider,
          ...(entry.model?.trim() ? { model: entry.model.trim() } : {}),
        };
      }
      await backend.saveMyWorkspaceAiPrefs(workspaceId, {
        roleModels: cleaned,
        shareWithWorkspace,
      });
      toast.success(t('council.prefsSaved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRequestPaidModels = async (e) => {
    e.preventDefault();
    if (!paidContact.trim() || !isOnline || submittingPaidReq) return;
    setSubmittingPaidReq(true);
    try {
      await backend.requestPaidModels(workspaceId, {
        contactInfo: paidContact.trim(),
        notes: paidNotes.trim(),
      });
      toast.success(t('council.requestPaidSuccess'));
      setPaidModalOpen(false);
      setPaidContact('');
      setPaidNotes('');
    } catch (err) {
      toast.error(err);
    } finally {
      setSubmittingPaidReq(false);
    }
  };

  const managedUsed = quota?.managedRunsUsed ?? 0;
  const managedLimit = quota?.limit ?? 15;
  const quotaPct = Math.min(100, Math.round((managedUsed / Math.max(1, managedLimit)) * 100));

  const configuredKeyCount = Object.keys(configuredProviders || {}).length;
  const customOverrideCount = AGENT_ROLES.filter(({ id }) => roleModels[id]?.provider && roleModels[id].provider !== 'auto').length;
  const activeWebhookMeta = WEBHOOK_MODES.find((m) => m.id === webhookKeyMode) || WEBHOOK_MODES[0];

  return (
    <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 dark:bg-slate-900 dark:ring-slate-800">
      {/* Always-Visible Top Overview */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900 dark:text-slate-100">
            <Bot className="h-4.5 w-4.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {t('council.settingsTitle')}
          </h2>
          <p className="mt-0.5 text-sm text-ink-500 dark:text-slate-400">
            {t('council.myAiDesc')}
          </p>
        </div>
        <Badge tone="brand" icon={Building2}>
          {t('council.scopedToWorkspace', { name: workspace?.name || 'Workspace' })}
        </Badge>
      </div>

      {/* Compact Monthly Quota Bar */}
      <div className="mb-4 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-700 dark:text-slate-200">
            <Gauge className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {prefsLoading && !quota
              ? '…'
              : t('council.quotaCount', { used: managedUsed, limit: managedLimit })}
          </span>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-ink-500 dark:text-slate-400">
            <Badge tone={quota?.plan === 'free' ? 'ink' : 'brand'}>
              {t(`plan.${quota?.plan || 'free'}`)}
            </Badge>
            <span>{t('council.quotaFreeFallback', { count: quota?.freeFallbackRunsUsed ?? 0 })}</span>
            <span>·</span>
            <span>{t('council.quotaByok', { count: quota?.byokRunsUsed ?? 0 })}</span>
          </div>
        </div>
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
          role="progressbar"
          aria-valuenow={managedUsed}
          aria-valuemin={0}
          aria-valuemax={managedLimit}
          aria-label={t('council.quotaTitle')}
        >
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              quotaPct >= 100 ? 'bg-amber-500' : quotaPct >= 80 ? 'bg-brand-500' : 'bg-emerald-500',
            )}
            style={{ width: `${quotaPct}%` }}
          />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] leading-relaxed text-ink-500 dark:text-slate-400">
            {quota?.paidModelsEnabled ? t('council.paidModelsActiveNote') : t('council.freeDefaultNote')}
          </p>
          {!quota?.paidModelsEnabled && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={Sparkles}
              disabled={!isOnline}
              onClick={() => setPaidModalOpen(true)}
            >
              {t('council.requestPaidBtn')}
            </Button>
          )}
        </div>
      </div>

      {/* Auto-Publish Toggle & Default Style Preset */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-start justify-between gap-3 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink-900 dark:text-slate-100">
              {t('council.autoPublishLabel')}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-500 dark:text-slate-400">
              {t('council.autoPublishShort')}
            </p>
          </div>
          {isLeadDev ? (
            <button
              type="button"
              role="switch"
              aria-checked={autoPublish}
              aria-label={t('council.autoPublishLabel')}
              disabled={!isOnline || savingWsConfig}
              onClick={handleToggleAutoPublish}
              className={cn(
                'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50',
                autoPublish ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600',
              )}
            >
              <span
                className={cn(
                  'pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform',
                  autoPublish ? 'translate-x-5.5 rtl:-translate-x-5.5' : 'translate-x-1 rtl:-translate-x-1',
                )}
              />
            </button>
          ) : (
            <Badge tone={autoPublish ? 'emerald' : 'amber'}>
              {autoPublish ? t('council.enabled') : t('council.disabled')}
            </Badge>
          )}
        </div>

        <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-ink-900 dark:text-slate-100">
              {t('council.defaultPresetLabel')}
            </span>
            {isLeadDev ? (
              <Select
                value={defaultPreset}
                disabled={!isOnline || savingWsConfig}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="h-9 bg-white py-0 text-xs dark:bg-slate-900"
              >
                {COUNCIL_PRESET_OPTIONS.map((opt) => (
                  <option
                    key={opt.id}
                    value={opt.id}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {t(opt.labelKey)}
                  </option>
                ))}
              </Select>
            ) : (
              <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">
                {t(`council.preset.${defaultPreset}`)}
              </p>
            )}
          </label>
        </div>
      </div>

      {/* 3 Clean Collapsible Accordion Sections (Closed by Default) */}
      <div className="space-y-2.5">
        {/* Accordion 1: API Keys (BYOK) */}
        <AccordionRow
          icon={KeyRound}
          title={t('council.accordionByok')}
          summaryPill={
            configuredKeyCount > 0
              ? t('council.keysConfiguredPill', { count: configuredKeyCount })
              : t('council.usingFreeDefaultsPill')
          }
          open={openByok}
          onToggle={() => setOpenByok((v) => !v)}
        >
          <p className="mb-3 text-xs leading-relaxed text-ink-500 dark:text-slate-400">
            {t('council.byokDesc')}
          </p>
          <div className="space-y-2">
            {BYOK_PROVIDERS.map((prov) => {
              const saved = configuredProviders?.[prov.id];
              const val = draftKeys[prov.id] || '';
              const isBusy = savingProvider === prov.id;
              return (
                <div
                  key={prov.id}
                  className="rounded-xl bg-slate-50 p-2.5 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-800/50 dark:ring-slate-800"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-800 dark:text-slate-100">
                      {t(prov.labelKey)}
                    </span>
                    {saved?.masked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {saved.masked}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-ink-400 dark:text-slate-500">
                        {t('council.keyNotSet')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      autoComplete="off"
                      aria-label={`${t(prov.labelKey)} ${t('settings.aiApiKey')}`}
                      value={val}
                      onChange={(e) => setDraftKeys((prev) => ({ ...prev, [prov.id]: e.target.value }))}
                      placeholder={saved?.masked ? t('council.replaceKeyPlaceholder') : prov.placeholder}
                      className="h-9 min-w-0 flex-1 rounded-xl border-0 bg-white px-3 font-mono text-xs text-ink-900 ring-1 ring-inset ring-slate-200 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={isBusy}
                      disabled={!isOnline || val.trim().length < 8}
                      onClick={() => handleSaveApiKey(prov.id)}
                    >
                      {t('council.saveKey')}
                    </Button>
                    {saved?.masked && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => setConfirmRemoveProvider(prov.id)}
                        aria-label={`${t('council.removeKey')} ${t(prov.labelKey)}`}
                        className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">{t('council.removeKey')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex items-start justify-between gap-4 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-800/50 dark:ring-slate-800">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink-900 dark:text-slate-100">
                {t('council.shareKeyLabel')}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-500 dark:text-slate-400">
                {t('council.shareKeyDesc')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={shareWithWorkspace}
              aria-label={t('council.shareKeyLabel')}
              disabled={!isOnline || savingPrefs}
              onClick={handleToggleShare}
              className={cn(
                'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50',
                shareWithWorkspace ? 'bg-brand-600 dark:bg-brand-500' : 'bg-slate-300 dark:bg-slate-600',
              )}
            >
              <span
                className={cn(
                  'pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform',
                  shareWithWorkspace ? 'translate-x-5.5 rtl:-translate-x-5.5' : 'translate-x-1 rtl:-translate-x-1',
                )}
              />
            </button>
          </div>
        </AccordionRow>

        {/* Accordion 2: Webhook Key Priority */}
        <AccordionRow
          icon={Webhook}
          title={t('council.accordionWebhook')}
          summaryPill={t(activeWebhookMeta.shortKey)}
          open={openWebhook}
          onToggle={() => setOpenWebhook((v) => !v)}
        >
          <form onSubmit={handleSaveWebhookMode} className="space-y-3">
            <p className="text-xs leading-relaxed text-ink-500 dark:text-slate-400">
              {t('council.webhookModeDesc')}
            </p>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
                {t('council.webhookModeLabel')}
              </span>
              <Select
                value={webhookKeyMode}
                onChange={(e) => setWebhookKeyMode(e.target.value)}
                className="h-10 py-0 text-xs"
              >
                {WEBHOOK_MODES.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {t(m.labelKey)}
                  </option>
                ))}
              </Select>
            </label>
            <div className="flex justify-end">
              <Button type="submit" size="sm" icon={Save} loading={savingWsConfig} disabled={!isOnline}>
                {t('council.saveSettings')}
              </Button>
            </div>
          </form>
        </AccordionRow>

        {/* Accordion 3: Advanced Per-Role Model Overrides */}
        <AccordionRow
          icon={Sliders}
          title={t('council.accordionRouting')}
          summaryPill={
            customOverrideCount > 0
              ? t('council.customOverridesPill', { count: customOverrideCount })
              : t('council.optimizedFreeDefaultsPill')
          }
          open={openRouting}
          onToggle={() => setOpenRouting((v) => !v)}
        >
          <form onSubmit={handleSaveRouting} className="space-y-3">
            <p className="text-xs leading-relaxed text-ink-500 dark:text-slate-400">
              {t('council.myRoutingDesc')}
            </p>
            <div className="space-y-2">
              {AGENT_ROLES.map(({ id: agentRole, freeDefault }) => {
                const current = roleModels[agentRole] || { provider: 'auto', model: '' };
                return (
                  <div
                    key={agentRole}
                    className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-2.5 ring-1 ring-inset ring-slate-200/80 sm:grid-cols-12 sm:items-center dark:bg-slate-800/50 dark:ring-slate-800"
                  >
                    <div className="sm:col-span-4">
                      <span className="block text-xs font-semibold text-ink-800 dark:text-slate-200">
                        {t(`council.agent.${agentRole}`)}
                      </span>
                      <span className="block truncate font-mono text-[10px] text-ink-400 dark:text-slate-500">
                        {t('council.freeDefaultLabel', { model: freeDefault })}
                      </span>
                    </div>
                    <div className="sm:col-span-4">
                      <Select
                        aria-label={`${t(`council.agent.${agentRole}`)} ${t('settings.aiProvider')}`}
                        value={current.provider}
                        onChange={(e) =>
                          setRoleModels((prev) => ({
                            ...prev,
                            [agentRole]: { ...prev[agentRole], provider: e.target.value },
                          }))
                        }
                        className="h-9 bg-white py-0 text-xs dark:bg-slate-900"
                      >
                        {ROUTING_PROVIDERS.map((p) => (
                          <option
                            key={p.id}
                            value={p.id}
                            className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                          >
                            {t(p.labelKey)}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        disabled={current.provider === 'auto'}
                        aria-label={`${t(`council.agent.${agentRole}`)} ${t('settings.aiModel')}`}
                        value={current.provider === 'auto' ? '' : current.model}
                        onChange={(e) =>
                          setRoleModels((prev) => ({
                            ...prev,
                            [agentRole]: { ...prev[agentRole], model: e.target.value },
                          }))
                        }
                        placeholder={MODEL_HINTS[current.provider] || 'auto'}
                        className="h-9 w-full rounded-xl border-0 bg-white px-2.5 font-mono text-xs text-ink-900 ring-1 ring-inset ring-slate-200 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" icon={Save} loading={savingPrefs} disabled={!isOnline}>
                {t('council.saveMyRouting')}
              </Button>
            </div>
          </form>
        </AccordionRow>
      </div>

      <ConfirmActionModal
        open={Boolean(confirmRemoveProvider)}
        onClose={() => !removingKey && setConfirmRemoveProvider(null)}
        onConfirm={handleConfirmRemoveKey}
        loading={removingKey}
        title={t('council.removeKeyTitle')}
        description={t('council.removeKeyDesc')}
        confirmLabel={t('council.removeKey')}
        cancelLabel={t('feed.cancel')}
        danger
      />

      <Sheet
        open={paidModalOpen}
        onClose={() => !submittingPaidReq && setPaidModalOpen(false)}
        title={t('council.requestPaidTitle')}
        subtitle={t('council.requestPaidSub')}
      >
        <form onSubmit={handleRequestPaidModels} className="space-y-3.5">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
              {t('council.requestPaidContactLabel')}
            </span>
            <input
              type="text"
              required
              maxLength={160}
              value={paidContact}
              onChange={(e) => setPaidContact(e.target.value)}
              placeholder={t('council.requestPaidContactPlaceholder')}
              className="h-10 w-full rounded-xl border-0 bg-ink-50 px-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
              {t('council.requestPaidNotesLabel')}
            </span>
            <textarea
              rows={3}
              maxLength={1000}
              value={paidNotes}
              onChange={(e) => setPaidNotes(e.target.value)}
              placeholder={t('council.requestPaidNotesPlaceholder')}
              className="w-full rounded-xl border-0 bg-ink-50 p-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
            />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setPaidModalOpen(false)}>
              {t('feed.cancel')}
            </Button>
            <Button type="submit" size="sm" icon={Sparkles} loading={submittingPaidReq} disabled={!paidContact.trim()}>
              {t('council.requestPaidSubmit')}
            </Button>
          </div>
        </form>
      </Sheet>
    </section>
  );
}
