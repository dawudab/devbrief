import { ExternalLink, Globe, FlaskConical, Palette } from 'lucide-react';
import { backend } from '@/lib/data';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';

const LINK_DEFS = [
  { key: 'productionUrl', labelKey: 'links.liveApp', subKey: 'links.production', icon: Globe, tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' },
  { key: 'stagingUrl', labelKey: 'links.staging', subKey: 'links.testPreview', icon: FlaskConical, tone: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30' },
  { key: 'designUrl', labelKey: 'links.prototype', subKey: 'links.design', icon: Palette, tone: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30' },
];

export function LiveLinksBar() {
  const { isSandbox } = useAuth();
  const { workspace } = useWorkspace();
  const { t } = useLanguage();
  const links = workspace?.workspaceLinks || {};
  const configured = LINK_DEFS.filter((d) => links[d.key]?.trim());
  const isDemo = isSandbox || backend.mode === 'demo';

  if (!configured.length) return null;

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {configured.map(({ key, labelKey, subKey, icon: Icon, tone }) => {
        const href = links[key];
        const isSample = isDemo || /\.example\.com/i.test(href || '');
        return (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200 active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${tone}`}>
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-semibold text-ink-900 dark:text-slate-100">{t(labelKey)}</span>
                {isSample && (
                  <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                    {t('demo.sampleLink')}
                  </span>
                )}
              </span>
              <span className="block truncate text-[11px] text-ink-400 dark:text-slate-400">{t(subKey)}</span>
            </span>
            <ExternalLink className="h-4 w-4 shrink-0 text-ink-300 transition group-hover:text-brand-600" />
          </a>
        );
      })}
    </div>
  );
}
