import { ShieldAlert, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { useLanguage } from '@/context/LanguageContext';
import { AUDIT_ACTION_META, roleMeta } from '@/lib/constants';
import { formatDateTime, timeAgo } from '@/lib/utils';

export function AuditLogList({ logs = [], showWorkspace = false }) {
  const { t, lang } = useLanguage();

  if (!logs.length) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-200 py-8 text-xs text-ink-400 dark:border-slate-800 dark:text-slate-400">
        <ShieldAlert className="h-4 w-4" />
        <span>{t('audit.empty')}</span>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl bg-ink-50/50 ring-1 ring-inset ring-ink-100 dark:divide-slate-800 dark:bg-slate-800/50 dark:ring-slate-800">
      {logs.map((entry) => {
        const meta = AUDIT_ACTION_META[entry.action] || { label: entry.action, tone: 'ink' };
        const role = roleMeta(entry.actorRole);
        return (
          <li key={entry.id} className="flex flex-col gap-1.5 px-3.5 py-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={meta.tone}>{meta.label}</Badge>
                {showWorkspace && entry.workspaceName && (
                  <Badge tone="ink">{entry.workspaceName}</Badge>
                )}
                <span className="text-xs font-semibold text-ink-800 dark:text-slate-200">
                  {entry.actorName || 'Member'}
                </span>
                <Badge tone={role.tone}>{t(`role.${role.value}Short`)}</Badge>
              </div>
              <p className="break-words text-xs leading-relaxed text-ink-600 dark:text-slate-300">
                {entry.summary}
              </p>
            </div>
            <time
              className="flex shrink-0 items-center gap-1 text-[11px] text-ink-400 dark:text-slate-400"
              title={formatDateTime(entry.createdAt, lang)}
            >
              <Clock className="h-3 w-3" />
              {entry.createdAt ? timeAgo(entry.createdAt, lang) : '—'}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
