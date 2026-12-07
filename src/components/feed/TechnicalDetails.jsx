import { useState } from 'react';
import { GitBranch, GitCommitHorizontal, GitMerge, GitPullRequest, ExternalLink, FileCode2, RefreshCw, ChevronDown } from 'lucide-react';
import { backend } from '@/lib/data';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { AISummary } from './AISummary';
import { Button } from '@/components/ui/Button';
import { cn, shortSha } from '@/lib/utils';

const KIND_META = {
  push: { label: 'push', icon: GitCommitHorizontal },
  pull_request_opened: { label: 'pull_request.opened', icon: GitPullRequest },
  pull_request_merged: { label: 'pull_request.merged', icon: GitMerge },
};

export function TechnicalDetails({ update }) {
  const [showSummary, setShowSummary] = useState(true);
  const [pending, setPending] = useState(false);
  const { workspaceId } = useWorkspace();
  const { t } = useLanguage();
  const toast = useToast();
  const kind = KIND_META[update.kind] || KIND_META.push;
  const KindIcon = kind.icon;
  const stats = update.stats || {};

  const onRegenerate = async () => {
    setPending(true);
    try {
      await backend.retranslateUpdate(workspaceId, update.id);
      toast.success('Summary regenerated');
      setShowSummary(true);
    } catch (e) {
      toast.error(e);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
        <span className="inline-flex items-center gap-1 rounded-md bg-ink-900 px-1.5 py-0.5 text-white">
          <KindIcon className="h-3 w-3" /> {kind.label}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-ink-100 px-1.5 py-0.5 text-ink-700 dark:bg-slate-800 dark:text-slate-300">
          <GitBranch className="h-3 w-3" /> {update.pr ? `${update.pr.headBranch} → ${update.pr.baseBranch}` : update.branch}
        </span>
        {stats.additions != null && (
          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
            +{stats.additions}
          </span>
        )}
        {stats.deletions != null && (
          <span className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            −{stats.deletions}
          </span>
        )}
        {stats.filesChanged != null && (
          <span className="inline-flex items-center gap-1 rounded-md bg-ink-100 px-1.5 py-0.5 text-ink-600 dark:bg-slate-800 dark:text-slate-300">
            <FileCode2 className="h-3 w-3" /> {stats.filesChanged} files
          </span>
        )}
      </div>

      {update.pr && (
        <a href={update.pr.url} target="_blank" rel="noreferrer" className="flex items-start gap-2 text-[15px] font-semibold text-ink-900 hover:text-brand-700 dark:text-slate-100">
          <span className="text-ink-400 dark:text-slate-400">#{update.pr.number}</span>
          <span className="flex-1">{update.pr.title}</span>
          <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-ink-400 dark:text-slate-400" />
        </a>
      )}

      <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl bg-ink-50/70 ring-1 ring-inset ring-ink-100 dark:divide-slate-800 dark:bg-slate-800/70 dark:ring-slate-800">
        {update.commits?.map((c) => (
          <li key={c.sha} className="flex items-start gap-2.5 px-3 py-2.5">
            <a href={c.url} target="_blank" rel="noreferrer" className="mt-px shrink-0 rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-brand-700 ring-1 ring-ink-200 hover:ring-brand-300 dark:bg-slate-900 dark:ring-slate-800">
              {shortSha(c.sha)}
            </a>
            <div className="min-w-0 flex-1">
              <p className="break-words font-mono text-[12.5px] leading-relaxed text-ink-800 dark:text-slate-100">{String(c.message).split('\n')[0]}</p>
              <p className="mt-0.5 text-[11px] text-ink-400 dark:text-slate-400">@{c.author}</p>
            </div>
          </li>
        ))}
      </ul>

      {stats.files?.length > 0 && (
        <details className="group text-xs">
          <summary className="flex cursor-pointer list-none items-center gap-1 font-medium text-ink-500 hover:text-ink-700 dark:text-slate-400">
            <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" /> Changed files
          </summary>
          <ul className="mt-2 space-y-1 font-mono text-[11.5px] text-ink-600 dark:text-slate-300">
            {stats.files.slice(0, 20).map((f) => (
              <li key={f} className="truncate">{f}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-slate-800/60">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowSummary((s) => !s)}
            className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400"
          >
            <ChevronDown className={cn('h-4 w-4 transition', showSummary && 'rotate-180')} />
            {t('tech.whatOwnerSees')}
          </button>
          <Button
            variant="ghost"
            size="sm"
            icon={RefreshCw}
            loading={pending}
            onClick={onRegenerate}
            className="h-8 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            {t('tech.regenerate')}
          </Button>
        </div>
        {showSummary && (
          <div className="mt-2 rounded-xl border border-slate-200/70 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <AISummary summary={update.draftSummary || update.summary} update={update} compact />
          </div>
        )}
      </div>

      {update.deliveryId && <p className="font-mono text-[10.5px] text-ink-400 dark:text-slate-400">delivery {update.deliveryId}</p>}
    </div>
  );
}
