import { GitCommitHorizontal, ChevronRight, Lightbulb, Clock } from 'lucide-react';
import { PriorityBadge, StatusBadge } from './TicketBadges';
import { Badge } from '@/components/ui/Badge';
import { DirectShareActions } from '@/components/ui/DirectShareMenu';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { formatTicketShare } from '@/lib/contact';
import { cn, sanitizeMarkdown, shortSha, timeAgo } from '@/lib/utils';
import { localizeDemoText } from '@/lib/demoL10n';

export function TicketCard({ ticket, onOpen, technical = false, linkedDraft = false }) {
  const { workspace } = useWorkspace();
  const { t, lang } = useLanguage();
  const share = formatTicketShare(ticket, workspace?.name);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(ticket)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(ticket);
        }
      }}
      className={cn(
        'group flex w-full cursor-pointer animate-card-in items-start gap-3 rounded-2xl bg-white p-4 text-start shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200 dark:bg-slate-900 dark:ring-slate-800',
        ticket.status === 'completed' && 'opacity-80',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs text-ink-400 dark:text-slate-400">#{ticket.number}</span>
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          {ticket.kind === 'suggestion' && (
            <Badge tone="violet">
              <Lightbulb className="h-3 w-3" /> {t('requests.suggestionBadge')}
            </Badge>
          )}
        </div>
        <h3 className={cn('font-semibold leading-snug text-ink-900 dark:text-slate-100', ticket.status === 'completed' && 'line-through decoration-ink-300')}>
          {sanitizeMarkdown(localizeDemoText(ticket.title, lang))}
        </h3>
        {ticket.description && (
          <p className="mt-1 line-clamp-2 text-sm text-ink-500 dark:text-slate-400">
            {sanitizeMarkdown(localizeDemoText(ticket.description, lang))}
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-400 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {ticket.createdBy?.name} · {timeAgo(ticket.createdAt, lang)}
            </span>
            {ticket.linkedCommit && (
              linkedDraft ? (
                <Badge tone="amber" dot>
                  <Clock className="h-3 w-3" />
                  {t('requests.inReviewDraft')}
                </Badge>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <GitCommitHorizontal className="h-3 w-3" />
                  {technical ? <span className="font-mono">{shortSha(ticket.linkedCommit.sha)}</span> : t('requests.linkedUpdate')}
                </span>
              )
            )}
          </div>
          <DirectShareActions subject={share.subject} body={share.body} compact />
        </div>
      </div>
      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-ink-500 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
    </div>
  );
}
