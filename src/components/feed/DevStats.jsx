import { useMemo } from 'react';
import { GitCommitHorizontal, GitMerge, Plus, Minus } from 'lucide-react';
import { useNow } from '@/hooks/useNow';

const WEEK = 7 * 24 * 3600 * 1000;

export function DevStats({ updates }) {
  const now = useNow();
  const stats = useMemo(() => {
    const since = now - WEEK;
    const recent = updates.filter((u) => u.createdAt >= since);
    return {
      commits: recent.reduce((n, u) => n + (u.kind === 'push' ? u.commits?.length || 0 : 0), 0),
      merged: recent.filter((u) => u.kind === 'pull_request_merged').length,
      additions: recent.reduce((n, u) => n + (u.stats?.additions || 0), 0),
      deletions: recent.reduce((n, u) => n + (u.stats?.deletions || 0), 0),
    };
  }, [updates, now]);

  const items = [
    { label: 'Commits', value: stats.commits, icon: GitCommitHorizontal, color: 'text-blue-600 dark:text-blue-400' },
    { label: 'PRs merged', value: stats.merged, icon: GitMerge, color: 'text-violet-600 dark:text-violet-400' },
    { label: 'Added', value: stats.additions, icon: Plus, color: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Removed', value: stats.deletions, icon: Minus, color: 'text-rose-600 dark:text-rose-400' },
  ];

  return (
    <div className="grid w-full grid-cols-4 gap-2 sm:gap-3">
      {items.map(({ label, value, icon: Icon, color }) => (
        <div
          key={label}
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-card dark:border-slate-800 dark:bg-slate-900 sm:p-4"
        >
          <Icon className={`h-4 w-4 shrink-0 ${color}`} />
          <p className="mt-1.5 truncate font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 sm:text-2xl">
            {value.toLocaleString()}
          </p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">{label}</p>
        </div>
      ))}
    </div>
  );
}
