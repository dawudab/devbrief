import { useEffect, useState } from 'react';
import { Bot, ChevronDown, Save, ShieldCheck, Sliders } from 'lucide-react';
import { backend } from '@/lib/data';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { COUNCIL_PRESET_OPTIONS } from '@/lib/constants';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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

const PROVIDER_OPTIONS = [
  { id: 'gemini', labelKey: 'council.providerGemini' },
  { id: 'openrouter', labelKey: 'council.providerOpenRouter' },
  { id: 'deepseek', labelKey: 'council.providerDeepSeek' },
];

const DEFAULT_MODEL_HINTS = {
  gemini: 'gemini-2.5-flash / gemini-2.5-pro',
  openrouter: 'anthropic/claude-3.5-sonnet',
  deepseek: 'deepseek-chat / deepseek-reasoner',
};

function normalizeRoleModels(raw = {}) {
  const out = {};
  for (const role of AGENT_ROLES) {
    const entry = raw?.[role];
    if (typeof entry === 'string' && entry.includes(':')) {
      const idx = entry.indexOf(':');
      out[role] = { provider: entry.slice(0, idx), model: entry.slice(idx + 1) };
    } else if (entry && typeof entry === 'object') {
      out[role] = {
        provider: entry.provider || 'gemini',
        model: entry.model || '',
      };
    } else {
      out[role] = { provider: 'gemini', model: '' };
    }
  }
  return out;
}

export function AiCouncilSettingsCard() {
  const { workspace, workspaceId, isLeadDev, isDeveloper } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();

  const savedConfig = workspace?.aiConfig || {};
  const [autoPublish, setAutoPublish] = useState(savedConfig.autoPublishCleanUpdates !== false);
  const [defaultPreset, setDefaultPreset] = useState(savedConfig.defaultPreset || 'detailed_brief');
  const [roleModels, setRoleModels] = useState(() => normalizeRoleModels(savedConfig.roleModels));
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const cfg = workspace?.aiConfig || {};
    setAutoPublish(cfg.autoPublishCleanUpdates !== false);
    setDefaultPreset(cfg.defaultPreset || 'detailed_brief');
    setRoleModels(normalizeRoleModels(cfg.roleModels));
  }, [workspaceId, workspace?.aiConfig]);

  if (!isDeveloper) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isLeadDev || !isOnline || saving) return;
    setSaving(true);
    try {
      const cleanedRoleModels = {};
      for (const role of AGENT_ROLES) {
        const entry = roleModels[role];
        if (!entry) continue;
        if (entry.provider !== 'gemini' || entry.model.trim()) {
          cleanedRoleModels[role] = {
            provider: entry.provider || 'gemini',
            ...(entry.model.trim() ? { model: entry.model.trim() } : {}),
          };
        }
      }
      await backend.updateWorkspaceAiConfig(workspaceId, {
        autoPublishCleanUpdates: autoPublish,
        defaultPreset,
        roleModels: cleanedRoleModels,
      });
      toast.success(t('council.settingsSaved'));
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 dark:bg-slate-900 dark:ring-slate-800">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900 dark:text-slate-100">
            <Bot className="h-4.5 w-4.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {t('council.settingsTitle')}
          </h2>
          <p className="mt-0.5 text-sm text-ink-500 dark:text-slate-400">
            {t('council.settingsDesc')}
          </p>
        </div>
        {!isLeadDev && (
          <Badge tone="ink">{t('council.readOnlyBadge')}</Badge>
        )}
      </div>

      {!isLeadDev ? (
        <div className="space-y-3 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-ink-700 dark:text-slate-300">
              {t('council.autoPublishLabel')}
            </span>
            <Badge tone={autoPublish ? 'emerald' : 'amber'} icon={ShieldCheck}>
              {autoPublish ? t('council.enabled') : t('council.disabled')}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-ink-700 dark:text-slate-300">
              {t('council.defaultPresetLabel')}
            </span>
            <span className="font-semibold text-ink-900 dark:text-slate-100">
              {t(`council.preset.${defaultPreset}`)}
            </span>
          </div>
          <p className="pt-1 text-xs text-ink-500 dark:text-slate-400">
            {t('council.leadDevOnlyNote')}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          {/* 1. Auto-Publish Clean Updates Toggle */}
          <div className="flex items-start justify-between gap-4 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/60 dark:ring-slate-700">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink-900 dark:text-slate-100">
                {t('council.autoPublishLabel')}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-500 dark:text-slate-400">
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
                'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900',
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

          {/* 2. Default Workspace Preset Dropdown */}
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
            <span className="mt-1 block text-xs text-ink-500 dark:text-slate-400">
              {t('council.defaultPresetDesc')}
            </span>
          </label>

          {/* 3. Advanced: Role Model Routing (Collapsible) */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="flex w-full items-center justify-between gap-2 bg-slate-50/80 px-3.5 py-2.5 text-start text-xs font-semibold text-ink-700 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 dark:bg-slate-800/50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                {t('council.advancedRoutingTitle')}
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 text-ink-400 transition-transform duration-200 dark:text-slate-400',
                  showAdvanced && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>

            {showAdvanced && (
              <div className="space-y-3 border-t border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs leading-relaxed text-ink-500 dark:text-slate-400">
                  {t('council.advancedRoutingDesc')}
                </p>
                <div className="space-y-2.5">
                  {AGENT_ROLES.map((agentRole) => {
                    const current = roleModels[agentRole] || { provider: 'gemini', model: '' };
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
                            {PROVIDER_OPTIONS.map((p) => (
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
                            aria-label={`${t(`council.agent.${agentRole}`)} ${t('settings.aiModel')}`}
                            value={current.model}
                            onChange={(e) =>
                              setRoleModels((prev) => ({
                                ...prev,
                                [agentRole]: { ...prev[agentRole], model: e.target.value },
                              }))
                            }
                            placeholder={DEFAULT_MODEL_HINTS[current.provider] || 'auto'}
                            className="h-9 w-full rounded-xl border-0 bg-white px-2.5 font-mono text-xs text-ink-900 ring-1 ring-inset ring-slate-200 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" icon={Save} loading={saving} disabled={!isOnline}>
              {t('council.saveSettings')}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
