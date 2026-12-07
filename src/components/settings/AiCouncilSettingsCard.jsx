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
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';

const AGENT_ROLES = [
  'drafter',
  'factChecker',
  'clarity',
  'antiMonotony',
  'businessImpact',
  'redactor',
  'leadEditor',
];

const BYOK_PROVIDERS = [
  { id: 'openrouter', labelKey: 'council.providerOpenRouter', placeholder: 'sk-or-v1-...' },
  { id: 'gemini', labelKey: 'council.providerGeminiShort', placeholder: 'AIza...' },
  { id: 'deepseek', labelKey: 'council.providerDeepSeek', placeholder: 'sk-...' },
  { id: 'openai', labelKey: 'council.providerOpenAI', placeholder: 'sk-proj-...' },
  { id: 'anthropic', labelKey: 'council.providerAnthropic', placeholder: 'sk-ant-...' },
  { id: 'opencode', labelKey: 'council.providerOpenCode', placeholder: 'oc_sk_...' },
];

const ROUTING_PROVIDERS = [
  { id: 'auto', labelKey: 'council.providerAuto' },
  { id: 'openrouter', labelKey: 'council.providerOpenRouter' },
  { id: 'gemini', labelKey: 'council.providerGeminiShort' },
  { id: 'deepseek', labelKey: 'council.providerDeepSeek' },
  { id: 'openai', labelKey: 'council.providerOpenAI' },
  { id: 'anthropic', labelKey: 'council.providerAnthropic' },
  { id: 'opencode', labelKey: 'council.providerOpenCode' },
];

const MODEL_HINTS = {
  auto: 'auto',
  openrouter: 'openrouter/free or anthropic/claude-3.5-sonnet',
  gemini: 'gemini-2.5-flash / gemini-2.5-pro',
  deepseek: 'deepseek-chat / deepseek-reasoner',
  openai: 'gpt-4o-mini / gpt-4o',
  anthropic: 'claude-3-5-sonnet-latest',
  opencode: 'deepseek-v4-flash-free',
};

const WEBHOOK_MODES = [
  { id: 'managed_pool', labelKey: 'council.webhookModeManaged' },
  { id: 'workspace_shared_byok', labelKey: 'council.webhookModeSharedByok' },
  { id: 'committer_byok', labelKey: 'council.webhookModeCommitterByok' },
];

function normalizeRouting(raw = {}) {
  const out = {};
  for (const role of AGENT_ROLES) {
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

export function AiCouncilSettingsCard() {
  const { workspace, workspaceId, isLeadDev, isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();

  const savedWsConfig = workspace?.aiConfig || {};
  const [autoPublish, setAutoPublish] = useState(savedWsConfig.autoPublishCleanUpdates !== false);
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
  const [showRouting, setShowRouting] = useState(false);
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
    setAutoPublish(cfg.autoPublishCleanUpdates !== false);
    setDefaultPreset(cfg.defaultPreset || 'detailed_brief');
    setWebhookKeyMode(cfg.webhookKeyMode || 'managed_pool');
    setDraftKeys({});
  }, [workspaceId, workspace?.aiConfig]);

  useEffect(() => {
    loadDevAiState();
  }, [loadDevAiState]);

  if (!isDeveloper) return null;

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
      for (const role of AGENT_ROLES) {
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

  const handleSaveWorkspacePolicy = async (e) => {
    e.preventDefault();
    if (!isOnline || savingWsConfig) return;
    setSavingWsConfig(true);
    try {
      const payload = isLeadDev
        ? { autoPublishCleanUpdates: autoPublish, defaultPreset, webhookKeyMode }
        : { webhookKeyMode };
      await backend.updateWorkspaceAiConfig(workspaceId, payload);
      toast.success(t('council.settingsSaved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setSavingWsConfig(false);
    }
  };

  const managedUsed = quota?.managedRunsUsed ?? 0;
  const managedLimit = quota?.limit ?? 15;
  const quotaPct = Math.min(100, Math.round((managedUsed / Math.max(1, managedLimit)) * 100));

  return (
    <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 dark:bg-slate-900 dark:ring-slate-800">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900 dark:text-slate-100">
            <Bot className="h-4.5 w-4.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {t('council.myAiTitle')}
          </h2>
          <p className="mt-0.5 text-sm text-ink-500 dark:text-slate-400">
            {t('council.myAiDesc')}
          </p>
        </div>
        <Badge tone="brand" icon={Building2}>
          {t('council.scopedToWorkspace', { name: workspace?.name || 'Workspace' })}
        </Badge>
      </div>

      <div className="space-y-5">
        {/* Section A — Monthly Managed Quota Meter */}
        <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-700 dark:text-slate-200">
              <Gauge className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              {t('council.quotaTitle')}
            </span>
            <Badge tone={quota?.plan === 'free' ? 'ink' : 'brand'}>
              {t(`plan.${quota?.plan || 'free'}`)}
            </Badge>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-ink-900 dark:text-slate-100">
              {prefsLoading && !quota
                ? '…'
                : t('council.quotaCount', { used: managedUsed, limit: managedLimit })}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500 dark:text-slate-400">
              <span>{t('council.quotaFreeFallback', { count: quota?.freeFallbackRunsUsed ?? 0 })}</span>
              <span>·</span>
              <span>{t('council.quotaByok', { count: quota?.byokRunsUsed ?? 0 })}</span>
            </div>
          </div>

          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
            role="progressbar"
            aria-valuenow={managedUsed}
            aria-valuemin={0}
            aria-valuemax={managedLimit}
            aria-label={t('council.quotaTitle')}
          >
            <div
              className={cn(
                'h-full rounded-full transition-all duration-300',
                quotaPct >= 100
                  ? 'bg-amber-500'
                  : quotaPct >= 80
                    ? 'bg-brand-500'
                    : 'bg-emerald-500',
              )}
              style={{ width: `${quotaPct}%` }}
            />
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-ink-500 dark:text-slate-400">
            {t('council.quotaReassurance')}
          </p>
        </div>

        {/* Section B — My Personal API Keys (BYOK) for This Workspace */}
        <div className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900 dark:text-slate-100">
              <KeyRound className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              {t('council.byokTitle')}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-500 dark:text-slate-400">
              {t('council.byokDesc')}
            </p>
          </div>

          <div className="space-y-2.5">
            {BYOK_PROVIDERS.map((prov) => {
              const saved = configuredProviders?.[prov.id];
              const val = draftKeys[prov.id] || '';
              const isBusy = savingProvider === prov.id;
              return (
                <div
                  key={prov.id}
                  className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-800/50 dark:ring-slate-800"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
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

          {/* Share with workspace webhooks toggle */}
          <div className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-800/50 dark:ring-slate-800">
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
        </div>

        {/* Section C — My Model Routing for This Workspace */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowRouting((v) => !v)}
            aria-expanded={showRouting}
            className="flex w-full items-center justify-between gap-2 bg-slate-50/80 px-4 py-3 text-start text-xs font-semibold text-ink-800 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 dark:bg-slate-800/50 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              {t('council.myRoutingTitle')}
            </span>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-ink-400 transition-transform duration-200 dark:text-slate-400',
                showRouting && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>

          {showRouting && (
            <form
              onSubmit={handleSaveRouting}
              className="space-y-3 border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="text-xs leading-relaxed text-ink-500 dark:text-slate-400">
                {t('council.myRoutingDesc')}
              </p>
              <div className="space-y-2">
                {AGENT_ROLES.map((agentRole) => {
                  const current = roleModels[agentRole] || { provider: 'auto', model: '' };
                  return (
                    <div
                      key={agentRole}
                      className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-2.5 ring-1 ring-inset ring-slate-200/80 sm:grid-cols-12 sm:items-center dark:bg-slate-800/50 dark:ring-slate-800"
                    >
                      <div className="sm:col-span-4">
                        <span className="text-xs font-semibold text-ink-800 dark:text-slate-200">
                          {t(`council.agent.${agentRole}`)}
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
          )}
        </div>

        {/* Section D — Workspace Webhook AI Mode & Council Policy */}
        <form
          onSubmit={handleSaveWorkspacePolicy}
          className="space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
        >
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900 dark:text-slate-100">
              <Webhook className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              {t('council.webhookModeTitle')}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-500 dark:text-slate-400">
              {t('council.webhookModeDesc')}
            </p>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
              {t('council.webhookModeLabel')}
            </span>
            <Select
              value={webhookKeyMode}
              onChange={(e) => setWebhookKeyMode(e.target.value)}
              className="h-11 py-0"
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

          {isLeadDev ? (
            <>
              <div className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-900 dark:text-slate-100">
                    {t('council.autoPublishLabel')}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-500 dark:text-slate-400">
                    {t('council.autoPublishDesc')}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPublish}
                  aria-label={t('council.autoPublishLabel')}
                  onClick={() => setAutoPublish((v) => !v)}
                  className={cn(
                    'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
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
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
                  {t('council.defaultPresetLabel')}
                </span>
                <Select
                  value={defaultPreset}
                  onChange={(e) => setDefaultPreset(e.target.value)}
                  className="h-11 py-0"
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
              </label>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs ring-1 ring-inset ring-slate-200 dark:bg-slate-800/50 dark:ring-slate-800">
              <span className="text-ink-600 dark:text-slate-300">
                {t('council.autoPublishLabel')}:{' '}
                <strong className="text-ink-900 dark:text-slate-100">
                  {autoPublish ? t('council.enabled') : t('council.disabled')}
                </strong>
              </span>
              <span className="text-ink-600 dark:text-slate-300">
                {t('council.defaultPresetLabel')}:{' '}
                <strong className="text-ink-900 dark:text-slate-100">
                  {t(`council.preset.${defaultPreset}`)}
                </strong>
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="sm" icon={Save} loading={savingWsConfig} disabled={!isOnline}>
              {t('council.saveSettings')}
            </Button>
          </div>
        </form>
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
    </section>
  );
}
