import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Cpu,
  Gauge,
  KeyRound,
  Mail,
  MessageCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  XCircle,
  HeartHandshake,
} from 'lucide-react';
import { backend } from '@/lib/data';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { mailtoLink, whatsappLink } from '@/lib/contact';
import { CRYPTO_SUPPORT_OPTIONS } from '@/lib/cryptoSupport';
import { cn, formatDateTime } from '@/lib/utils';

const PLATFORM_PROVIDERS = [
  { id: 'openrouter', labelKey: 'council.providerOpenRouter', tagKey: 'adminAi.tagPrimaryFree', defaultTestModel: 'openrouter/free', placeholder: 'sk-or-v1-...' },
  { id: 'opencode', labelKey: 'council.providerOpenCode', tagKey: 'adminAi.tagSecondaryFree', defaultTestModel: 'deepseek-v4.1-flash-free', placeholder: 'oc_sk_...' },
  { id: 'gemini', labelKey: 'council.providerGeminiShort', tagKey: 'adminAi.tagOptionalPaid', defaultTestModel: 'gemini-2.5-flash', placeholder: 'AIza...' },
  { id: 'deepseek', labelKey: 'council.providerDeepSeek', tagKey: 'adminAi.tagOptionalPaid', defaultTestModel: 'deepseek-chat', placeholder: 'sk-...' },
  { id: 'openai', labelKey: 'council.providerOpenAI', tagKey: 'adminAi.tagOptionalPaid', defaultTestModel: 'gpt-4o-mini', placeholder: 'sk-proj-...' },
  { id: 'anthropic', labelKey: 'council.providerAnthropic', tagKey: 'adminAi.tagOptionalPaid', defaultTestModel: 'claude-3-5-haiku-latest', placeholder: 'sk-ant-...' },
];

const STAGES = [
  { id: 'drafter', titleKey: 'adminAi.stage1Title', descKey: 'adminAi.stage1Desc' },
  { id: 'critics', titleKey: 'adminAi.stage2Title', descKey: 'adminAi.stage2Desc' },
  { id: 'leadEditor', titleKey: 'adminAi.stage3Title', descKey: 'adminAi.stage3Desc' },
];

function parseStagePrimary(spec = '') {
  const s = String(spec || '').trim();
  const colon = s.indexOf(':');
  if (colon > 0 && ['openrouter', 'opencode', 'gemini', 'deepseek', 'openai', 'anthropic'].includes(s.slice(0, colon))) {
    return { provider: s.slice(0, colon), model: s.slice(colon + 1) };
  }
  return { provider: 'openrouter', model: s || 'openrouter/free' };
}

function sourceBadgeMeta(source, t) {
  if (source === 'admin_vault') {
    return { label: t('adminAi.sourceAdminVault'), tone: 'emerald' };
  }
  if (source === 'env_secret') {
    return { label: t('adminAi.sourceCliSecret'), tone: 'brand' };
  }
  return { label: t('adminAi.sourceNotSet'), tone: 'ink' };
}

export function AdminAiControlPanel() {
  const { t, lang } = useLanguage();
  const toast = useToast();

  const [section, setSection] = useState('keys');
  const [loading, setLoading] = useState(true);

  // Platform keys & stage models
  const [keysMeta, setKeysMeta] = useState({});
  const [stageModels, setStageModels] = useState(null);
  const [recommendedModels, setRecommendedModels] = useState(null);
  const [draftKeys, setDraftKeys] = useState({});
  const [busyKey, setBusyKey] = useState(null);
  const [pingResults, setPingResults] = useState({});
  const [stagePingResults, setStagePingResults] = useState({});
  const [removeKeyTarget, setRemoveKeyTarget] = useState(null);

  // Workspace usage & overrides
  const [usageMonth, setUsageMonth] = useState('');
  const [usageRows, setUsageRows] = useState([]);
  const [quotaDrafts, setQuotaDrafts] = useState({});
  const [resetTargetWs, setResetTargetWs] = useState(null);

  // Paid model requests
  const [paidRequests, setPaidRequests] = useState([]);

  // Crypto Contribution & Support records (null = failed to load)
  const [contributions, setContributions] = useState([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, usageRes, reqRes, contribRes] = await Promise.all([
        backend.adminGetPlatformAiConfig(),
        backend.adminGetAiUsageOverview(),
        backend.adminGetPaidModelRequests(),
        // Loaded independently so the rest of the panel still works if this call is unavailable.
        backend.adminGetCryptoContributions().catch(() => null),
      ]);
      setContributions(contribRes ? contribRes.contributions || [] : null);
      if (cfgRes) {
        setKeysMeta(cfgRes.keys || {});
        setStageModels(cfgRes.stageModels || cfgRes.recommendedStageModels || null);
        setRecommendedModels(cfgRes.recommendedStageModels || null);
      }
      if (usageRes) {
        setUsageMonth(usageRes.month || '');
        setUsageRows(usageRes.workspaces || []);
        const drafts = {};
        for (const row of usageRes.workspaces || []) {
          drafts[row.workspaceId] = row.quotaOverride != null ? String(row.quotaOverride) : '';
        }
        setQuotaDrafts(drafts);
      }
      if (reqRes) {
        setPaidRequests(reqRes.requests || []);
      }
    } catch (err) {
      toast.error(err);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSavePlatformKey = async (provider) => {
    const val = String(draftKeys[provider] || '').trim();
    if (val.length < 8) return;
    setBusyKey(`save-${provider}`);
    try {
      const res = await backend.adminSavePlatformApiKey({ provider, apiKey: val });
      setKeysMeta((prev) => ({
        ...prev,
        [provider]: { provider, masked: res.masked, source: 'admin_vault', updatedAt: res.updatedAt },
      }));
      setDraftKeys((prev) => ({ ...prev, [provider]: '' }));
      toast.success(t('adminAi.keySaved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDeleteKey = async () => {
    if (!removeKeyTarget) return;
    setBusyKey(`del-${removeKeyTarget}`);
    try {
      await backend.adminDeletePlatformApiKey({ provider: removeKeyTarget });
      setRemoveKeyTarget(null);
      toast.success(t('adminAi.keyDeleted'));
      await loadAll();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestProvider = async (provider, model) => {
    setBusyKey(`test-${provider}`);
    try {
      const res = await backend.adminTestPlatformProvider({ provider, model });
      setPingResults((prev) => ({ ...prev, [provider]: res }));
    } catch (err) {
      setPingResults((prev) => ({
        ...prev,
        [provider]: { ok: false, status: 500, latencyMs: 0, error: err.message },
      }));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveGlobalModels = async () => {
    if (!stageModels) return;
    setBusyKey('save-stages');
    try {
      const res = await backend.adminUpdateGlobalRoleModels({ stageModels });
      if (res?.stageModels) setStageModels(res.stageModels);
      toast.success(t('adminAi.modelsSaved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetRecommended = async () => {
    if (!recommendedModels) return;
    setStageModels(recommendedModels);
    setBusyKey('reset-stages');
    try {
      await backend.adminUpdateGlobalRoleModels({ stageModels: recommendedModels });
      toast.success(t('adminAi.modelsReset'));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestStage = async (stageId) => {
    const primary = stageModels?.[stageId]?.primary || '';
    const { provider, model } = parseStagePrimary(primary);
    setBusyKey(`test-stage-${stageId}`);
    try {
      const res = await backend.adminTestPlatformProvider({ provider, model });
      setStagePingResults((prev) => ({ ...prev, [stageId]: res }));
    } catch (err) {
      setStagePingResults((prev) => ({
        ...prev,
        [stageId]: { ok: false, status: 500, latencyMs: 0, error: err.message },
      }));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveQuotaOverride = async (row) => {
    const raw = String(quotaDrafts[row.workspaceId] ?? '').trim();
    const quotaOverride = raw === '' ? null : Number(raw);
    if (quotaOverride !== null && (!Number.isFinite(quotaOverride) || quotaOverride < 0)) {
      toast.error('Enter a valid non-negative number');
      return;
    }
    setBusyKey(`quota-${row.workspaceId}`);
    try {
      await backend.adminUpdateWorkspaceAiLimits({
        workspaceId: row.workspaceId,
        quotaOverride,
      });
      toast.success(t('adminAi.limitsSaved'));
      await loadAll();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePaidModels = async (row) => {
    setBusyKey(`paid-${row.workspaceId}`);
    try {
      await backend.adminUpdateWorkspaceAiLimits({
        workspaceId: row.workspaceId,
        paidModelsEnabled: !row.paidModelsEnabled,
      });
      toast.success(t('adminAi.limitsSaved'));
      await loadAll();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmResetUsage = async () => {
    if (!resetTargetWs) return;
    setBusyKey(`reset-${resetTargetWs.workspaceId}`);
    try {
      await backend.adminUpdateWorkspaceAiLimits({
        workspaceId: resetTargetWs.workspaceId,
        resetUsage: true,
      });
      setResetTargetWs(null);
      toast.success(t('adminAi.usageResetDone'));
      await loadAll();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateRequestStatus = async (requestId, status) => {
    setBusyKey(`req-${requestId}`);
    try {
      await backend.adminUpdatePaidModelRequestStatus({ requestId, status });
      setPaidRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status } : r)));
      toast.success(t('adminAi.requestStatusUpdated'));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateContributionStatus = async (contributionId, status) => {
    setBusyKey(`contrib-${contributionId}`);
    try {
      await backend.adminUpdateCryptoContributionStatus({ contributionId, status });
      setContributions((prev) => (prev || []).map((c) => (c.id === contributionId ? { ...c, status } : c)));
      toast.success(t('adminAi.contribStatusUpdated'));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="space-y-5 rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-200/70 sm:p-6 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink-900 dark:text-slate-100">
            <Bot className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {t('adminAi.title')}
          </h2>
          <p className="mt-0.5 text-xs text-ink-500 dark:text-slate-400">{t('adminAi.sub')}</p>
        </div>
        <Button size="sm" variant="secondary" icon={RefreshCw} loading={loading} onClick={loadAll}>
          {t('admin.refresh')}
        </Button>
      </div>

      <SegmentedControl
        ariaLabel={t('adminAi.title')}
        value={section}
        onChange={setSection}
        options={[
          { value: 'keys', label: t('adminAi.secKeys'), icon: KeyRound },
          { value: 'models', label: t('adminAi.secModels'), icon: Cpu },
          { value: 'usage', label: t('adminAi.secUsage'), icon: Gauge },
          { value: 'requests', label: t('adminAi.secRequests', { count: paidRequests.length }), icon: Sparkles },
          {
            value: 'contributions',
            label: t('adminAi.secContributions', { count: (contributions || []).filter((c) => c.status === 'pending').length }),
            icon: HeartHandshake,
          },
        ]}
      />

      {/* 1. Platform API Keys & Live Provider Tester */}
      {section === 'keys' && (
        <div className="space-y-3">
          {PLATFORM_PROVIDERS.map((prov) => {
            const meta = keysMeta[prov.id] || { source: 'not_set', masked: null };
            const badge = sourceBadgeMeta(meta.source, t);
            const ping = pingResults[prov.id];
            const val = draftKeys[prov.id] || '';
            return (
              <div
                key={prov.id}
                className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/50 dark:ring-slate-800"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink-900 dark:text-slate-100">
                      {t(prov.labelKey)}
                    </span>
                    <span className="text-[11px] font-medium text-ink-400 dark:text-slate-400">
                      {t(prov.tagKey)}
                    </span>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    {meta.masked && (
                      <code className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-ink-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                        {meta.masked}
                      </code>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={Play}
                    loading={busyKey === `test-${prov.id}`}
                    onClick={() => handleTestProvider(prov.id, prov.defaultTestModel)}
                  >
                    {t('adminAi.testBtn')}
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    autoComplete="off"
                    aria-label={`${t(prov.labelKey)} key`}
                    value={val}
                    onChange={(e) => setDraftKeys((prev) => ({ ...prev, [prov.id]: e.target.value }))}
                    placeholder={meta.masked ? t('council.replaceKeyPlaceholder') : prov.placeholder}
                    className="h-9 min-w-0 flex-1 rounded-xl border-0 bg-white px-3 font-mono text-xs text-ink-900 ring-1 ring-inset ring-slate-200 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500"
                  />
                  <Button
                    type="button"
                    size="sm"
                    icon={Save}
                    loading={busyKey === `save-${prov.id}`}
                    disabled={val.trim().length < 8}
                    onClick={() => handleSavePlatformKey(prov.id)}
                  >
                    {t('council.saveKey')}
                  </Button>
                  {meta.source === 'admin_vault' && (
                    <button
                      type="button"
                      onClick={() => setRemoveKeyTarget(prov.id)}
                      className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('council.removeKey')}</span>
                    </button>
                  )}
                </div>

                {ping && (
                  <div
                    className={cn(
                      'mt-2.5 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ring-1 ring-inset',
                      ping.ok
                        ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
                        : 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
                    )}
                  >
                    {ping.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="font-mono font-semibold">
                      {ping.status} {ping.ok ? 'OK' : 'ERROR'} · {ping.latencyMs}ms
                    </span>
                    {ping.error && <span className="truncate opacity-90">— {ping.error}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 2. Global Free-Model Routing (No-Redeploy Hot Swap) */}
      {section === 'models' && stageModels && (
        <div className="space-y-4">
          <div className="space-y-3">
            {STAGES.map((stage) => {
              const cfg = stageModels[stage.id] || { primary: '', fallbacks: [] };
              const ping = stagePingResults[stage.id];
              return (
                <div
                  key={stage.id}
                  className="space-y-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/50 dark:ring-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink-900 dark:text-slate-100">{t(stage.titleKey)}</h3>
                      <p className="text-xs text-ink-500 dark:text-slate-400">{t(stage.descKey)}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      icon={Play}
                      loading={busyKey === `test-stage-${stage.id}`}
                      onClick={() => handleTestStage(stage.id)}
                    >
                      {t('adminAi.testStageBtn')}
                    </Button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
                        {t('adminAi.primaryModelLabel')}
                      </span>
                      <input
                        type="text"
                        value={cfg.primary || ''}
                        onChange={(e) =>
                          setStageModels((prev) => ({
                            ...prev,
                            [stage.id]: { ...prev[stage.id], primary: e.target.value },
                          }))
                        }
                        className="h-9 w-full rounded-xl border-0 bg-white px-3 font-mono text-xs text-ink-900 ring-1 ring-inset ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-ink-700 dark:text-slate-300">
                        {t('adminAi.fallbackChainLabel')}
                      </span>
                      <input
                        type="text"
                        value={(cfg.fallbacks || []).join(', ')}
                        onChange={(e) =>
                          setStageModels((prev) => ({
                            ...prev,
                            [stage.id]: {
                              ...prev[stage.id],
                              fallbacks: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            },
                          }))
                        }
                        className="h-9 w-full rounded-xl border-0 bg-white px-3 font-mono text-xs text-ink-900 ring-1 ring-inset ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700"
                      />
                    </label>
                  </div>

                  {ping && (
                    <div
                      className={cn(
                        'flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ring-1 ring-inset',
                        ping.ok
                          ? 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
                          : 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
                      )}
                    >
                      {ping.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      <span className="font-mono font-semibold">
                        {ping.status} {ping.ok ? 'OK' : 'ERROR'} · {ping.latencyMs}ms ({ping.model})
                      </span>
                      {ping.error && <span className="truncate opacity-90">— {ping.error}</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              icon={RotateCcw}
              loading={busyKey === 'reset-stages'}
              onClick={handleResetRecommended}
            >
              {t('adminAi.resetDefaultsBtn')}
            </Button>
            <Button
              type="button"
              size="sm"
              icon={Save}
              loading={busyKey === 'save-stages'}
              onClick={handleSaveGlobalModels}
            >
              {t('adminAi.saveModelsBtn')}
            </Button>
          </div>
        </div>
      )}

      {/* 3. Workspace AI Usage & Quota Overrides */}
      {section === 'usage' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-ink-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Activity className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              {t('adminAi.usageMonthLabel', { month: usageMonth || '—' })}
            </span>
          </div>

          <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-200 dark:ring-slate-800">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-start text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5 text-start">{t('adminAi.colWorkspace')}</th>
                  <th className="px-3 py-2.5 text-start">{t('adminAi.colRuns')}</th>
                  <th className="px-3 py-2.5 text-start">{t('adminAi.colFallbackRate')}</th>
                  <th className="px-3 py-2.5 text-start">{t('adminAi.colLimit')}</th>
                  <th className="px-3 py-2.5 text-start">{t('adminAi.colPaidAccess')}</th>
                  <th className="px-3 py-2.5 text-end">{t('adminAi.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {usageRows.map((row) => (
                  <tr key={row.workspaceId} className="align-middle">
                    <td className="px-3.5 py-3">
                      <p className="font-semibold text-ink-900 dark:text-slate-100">{row.workspaceName}</p>
                      <Badge tone={row.plan === 'free' ? 'ink' : 'brand'}>{t(`plan.${row.plan}`)}</Badge>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-ink-700 dark:text-slate-300">
                      <div>Free: {row.freeRuns}</div>
                      <div>Paid: {row.paidRuns}</div>
                      <div>BYOK: {row.byokRuns}</div>
                    </td>
                    <td className="px-3 py-3 font-mono">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          row.fallbackRate > 20
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                            : 'bg-slate-100 text-ink-600 dark:bg-slate-800 dark:text-slate-300',
                        )}
                      >
                        {row.fallbackRate}% ({row.fallbackFailures})
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Limit override for ${row.workspaceName}`}
                          value={quotaDrafts[row.workspaceId] ?? ''}
                          onChange={(e) =>
                            setQuotaDrafts((prev) => ({ ...prev, [row.workspaceId]: e.target.value }))
                          }
                          placeholder={String(row.quotaLimit)}
                          className="h-8 w-20 rounded-lg border-0 bg-slate-50 px-2 font-mono text-xs text-ink-900 ring-1 ring-inset ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={busyKey === `quota-${row.workspaceId}`}
                          onClick={() => handleSaveQuotaOverride(row)}
                        >
                          {t('adminAi.saveShort')}
                        </Button>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        disabled={busyKey === `paid-${row.workspaceId}`}
                        onClick={() => handleTogglePaidModels(row)}
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition',
                          row.paidModelsEnabled
                            ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
                            : 'bg-slate-100 text-ink-600 ring-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
                        )}
                      >
                        {row.paidModelsEnabled ? t('council.enabled') : t('council.disabled')}
                      </button>
                    </td>
                    <td className="px-3 py-3 text-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        icon={RotateCcw}
                        onClick={() => setResetTargetWs(row)}
                      >
                        {t('adminAi.resetUsageBtn')}
                      </Button>
                    </td>
                  </tr>
                ))}
                {usageRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-ink-400 dark:text-slate-500">
                      {t('admin.noWorkspacesFound')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Paid Model Requests */}
      {section === 'requests' && (
        <div className="space-y-3">
          {paidRequests.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 p-6 text-center text-xs text-ink-500 dark:bg-slate-800/50 dark:text-slate-400">
              {t('adminAi.noPaidRequests')}
            </p>
          ) : (
            paidRequests.map((req) => {
              const isEmail = String(req.contactInfo || '').includes('@');
              const outreachHref = isEmail
                ? mailtoLink(req.contactInfo, `DevBrief Paid AI Models — ${req.workspaceName}`)
                : whatsappLink(req.contactInfo, `Hi ${req.requesterName}, following up on your DevBrief Paid AI Models request for ${req.workspaceName}.`);
              return (
                <div
                  key={req.id}
                  className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/50 dark:ring-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-ink-900 dark:text-slate-100">
                        {req.workspaceName}
                      </p>
                      <p className="text-xs text-ink-500 dark:text-slate-400">
                        {req.requesterName} ({req.requesterRole}) ·{' '}
                        {req.createdAt ? formatDateTime(req.createdAt, lang) : '—'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {['pending', 'contacted', 'approved'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyKey === `req-${req.id}`}
                          onClick={() => handleUpdateRequestStatus(req.id, st)}
                          className={cn(
                            'rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition',
                            req.status === st
                              ? st === 'approved'
                                ? 'bg-emerald-600 text-white ring-emerald-600'
                                : st === 'contacted'
                                  ? 'bg-brand-600 text-white ring-brand-600'
                                  : 'bg-amber-500 text-white ring-amber-500'
                              : 'bg-white text-ink-600 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700',
                          )}
                        >
                          {t(`adminAi.reqStatus.${st}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {req.notes && (
                    <p className="mt-2 rounded-xl bg-white p-2.5 text-xs leading-relaxed text-ink-700 ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
                      {req.notes}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-ink-600 dark:text-slate-300">{req.contactInfo}</span>
                    {outreachHref && (
                      <a
                        href={outreachHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
                      >
                        {isEmail ? <Mail className="h-3 w-3" /> : <MessageCircle className="h-3 w-3" />}
                        {isEmail ? t('adminAi.sendEmail') : t('adminAi.openWhatsapp')}
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. Crypto Contributions */}
      {section === 'contributions' && (
        <div className="space-y-3">
          <p className="text-xs text-ink-500 dark:text-slate-400">{t('adminAi.contribHelp')}</p>
          {contributions === null ? (
            <p className="rounded-2xl bg-amber-50 p-4 text-center text-xs text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30">
              {t('adminAi.contribLoadFailed')}
            </p>
          ) : contributions.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 p-6 text-center text-xs text-ink-500 dark:bg-slate-800/50 dark:text-slate-400">
              {t('adminAi.noContributions')}
            </p>
          ) : (
            contributions.map((c) => {
              const net = CRYPTO_SUPPORT_OPTIONS.find((o) => o.id === c.network);
              const usageRow = usageRows.find((r) => r.workspaceId === c.workspaceId);
              return (
                <div key={c.id} className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/50 dark:ring-slate-800">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-ink-900 dark:text-slate-100">
                        <Badge tone="brand">{net?.label || c.network}</Badge>
                        {c.asset && <span className="text-xs font-medium text-ink-500 dark:text-slate-400">{c.asset}</span>}
                      </p>
                      <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">
                        {c.createdAt ? formatDateTime(c.createdAt, lang) : '—'}
                        {c.workspaceId && ` · ${usageRow?.workspaceName || c.workspaceId}`}
                        {c.uid ? ` · uid ${c.uid}` : ` · ${t('adminAi.contribAnonymous')}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('adminAi.contribStatusLabel')}>
                      {['pending', 'verified', 'credited'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          aria-pressed={c.status === st}
                          disabled={busyKey === `contrib-${c.id}`}
                          onClick={() => handleUpdateContributionStatus(c.id, st)}
                          className={cn(
                            'rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                            c.status === st
                              ? st === 'credited'
                                ? 'bg-emerald-600 text-white ring-emerald-600'
                                : st === 'verified'
                                  ? 'bg-brand-600 text-white ring-brand-600'
                                  : 'bg-amber-500 text-white ring-amber-500'
                              : 'bg-white text-ink-600 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700',
                          )}
                        >
                          {t(`adminAi.contribStatus.${st}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {c.txHash && (
                    <p className="mt-2 break-all rounded-xl bg-white px-2.5 py-1.5 font-mono text-[11px] text-ink-700 ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800" dir="ltr">
                      {c.txHash}
                    </p>
                  )}
                  {c.amountNote && (
                    <p className="mt-2 whitespace-pre-line rounded-xl bg-white p-2.5 text-xs leading-relaxed text-ink-700 ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
                      {c.amountNote}
                    </p>
                  )}
                  {c.emailOrContact && (
                    <p className="mt-2 font-mono text-xs text-ink-600 dark:text-slate-300" dir="ltr">{c.emailOrContact}</p>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(removeKeyTarget)}
        onClose={() => setRemoveKeyTarget(null)}
        onConfirm={handleConfirmDeleteKey}
        loading={Boolean(removeKeyTarget && busyKey === `del-${removeKeyTarget}`)}
        title={t('council.removeKeyTitle')}
        description={t('adminAi.removePlatformKeyDesc')}
        confirmLabel={t('council.removeKey')}
        cancelLabel={t('feed.cancel')}
        danger
      />

      <ConfirmActionModal
        open={Boolean(resetTargetWs)}
        onClose={() => setResetTargetWs(null)}
        onConfirm={handleConfirmResetUsage}
        loading={Boolean(resetTargetWs && busyKey === `reset-${resetTargetWs.workspaceId}`)}
        title={t('adminAi.resetUsageTitle', { name: resetTargetWs?.workspaceName || '' })}
        description={t('adminAi.resetUsageDesc')}
        confirmLabel={t('adminAi.resetUsageBtn')}
        cancelLabel={t('feed.cancel')}
        danger
      />
    </section>
  );
}
