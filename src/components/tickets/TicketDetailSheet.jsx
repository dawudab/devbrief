import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitCommitHorizontal, Link2, Unlink, ExternalLink, ArrowRight, Search, Clock } from 'lucide-react';
import { backend } from '@/lib/data';
import { TICKET_STATUSES, STATUS_ICONS } from '@/lib/constants';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useFeed } from '@/hooks/useWorkspaceData';
import { Sheet } from '@/components/ui/Sheet';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { DirectShareActions } from '@/components/ui/DirectShareMenu';
import { PriorityBadge, StatusBadge } from './TicketBadges';
import { formatTicketShare } from '@/lib/contact';
import { cn, formatDateTime, sanitizeMarkdown, shortSha, timeAgo } from '@/lib/utils';
import { localizeDemoText } from '@/lib/demoL10n';

function activityText(a, t) {
  if (a.type === 'created') return t('ticket.activity.created');
  if (a.type === 'status') return t('ticket.activity.status', { status: t(`status.${a.to}`) });
  if (a.type === 'linked') return t('ticket.activity.linked', { sha: shortSha(a.sha) });
  if (a.type === 'unlinked') return t('ticket.activity.unlinked');
  return a.type;
}

function CommitPicker({ onPick, onCancel }) {
  const { updates } = useFeed();
  const [q, setQ] = useState('');
  const commits = useMemo(() => {
    const all = updates.flatMap((u) =>
      (u.commits || []).map((c) => ({ ...c, updateId: u.id, publishStatus: u.publishStatus || 'draft', createdAt: u.createdAt })),
    );
    const needle = q.trim().toLowerCase();
    return (needle ? all.filter((c) => c.sha?.startsWith(needle) || c.message.toLowerCase().includes(needle)) : all).slice(0, 25);
  }, [updates, q]);

  return (
    <div className="space-y-2 rounded-2xl bg-ink-50 p-3 ring-1 ring-inset ring-ink-200 dark:bg-slate-800/70 dark:ring-slate-800">
      <div className="flex items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-inset ring-ink-200 focus-within:ring-2 focus-within:ring-brand-500 dark:bg-slate-900 dark:ring-slate-800">
        <Search className="h-4 w-4 text-ink-400 dark:text-slate-400" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by SHA or message" className="h-10 flex-1 bg-transparent font-mono text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500" />
      </div>
      <ul className="max-h-60 space-y-1 overflow-y-auto">
        {commits.map((c) => (
          <li key={c.sha}>
            <button onClick={() => onPick(c)} className="flex w-full items-start gap-2 rounded-xl px-2 py-2 text-left hover:bg-white dark:hover:bg-slate-800">
              <span className="mt-px rounded bg-white px-1.5 font-mono text-[11px] text-brand-700 ring-1 ring-ink-200 dark:bg-slate-900 dark:ring-slate-800 dark:text-brand-300">{shortSha(c.sha)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-xs text-ink-800 dark:text-slate-100">{c.message.split('\n')[0]}</span>
                <span className="text-[11px] text-ink-400 dark:text-slate-400">{timeAgo(c.createdAt)}</span>
              </span>
            </button>
          </li>
        ))}
        {!commits.length && <li className="py-3 text-center text-xs text-ink-400 dark:text-slate-400">No matching commits in the feed</li>}
      </ul>
      <Button variant="ghost" size="sm" onClick={onCancel} className="w-full">
        Cancel
      </Button>
    </div>
  );
}

export function TicketDetailSheet({ ticket, linkedDraft = false, onClose }) {
  const { workspaceId, workspace, author, isDeveloper } = useWorkspace();
  const { t, lang } = useLanguage();
  const toast = useToast();
  const navigate = useNavigate();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!ticket) return null;

  const share = formatTicketShare(ticket, workspace?.name);

  const mutate = async (patch, entry, message) => {
    setBusy(true);
    try {
      await backend.updateTicket(workspaceId, ticket.id, patch, author, entry);
      if (message) toast.success(message);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (status) => status !== ticket.status && mutate({ status }, { type: 'status', from: ticket.status, to: status });

  const link = async (c) => {
    setPicking(false);
    const isDraft = c.publishStatus !== 'published';
    const nextStatus = isDraft
      ? (ticket.status === 'todo' ? { status: 'in_progress' } : {})
      : (ticket.status !== 'completed' ? { status: 'completed' } : {});
    await mutate(
      {
        linkedCommit: {
          sha: c.sha,
          message: c.message.split('\n')[0],
          url: c.url || null,
          updateId: c.updateId || null,
          updatePublishStatus: isDraft ? 'draft' : 'published',
        },
        ...nextStatus,
      },
      { type: 'linked', sha: c.sha },
      isDraft
        ? 'Draft commit linked (shown as In Review / Draft to Owner)'
        : ticket.status !== 'completed'
          ? 'Commit linked and request completed'
          : 'Commit linked',
    );
  };

  return (
    <Sheet open onClose={onClose} title={sanitizeMarkdown(localizeDemoText(ticket.title, lang))} subtitle={`#${ticket.number} · ${ticket.createdBy?.name} · ${timeAgo(ticket.createdAt, lang)}`}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </div>
          <DirectShareActions subject={share.subject} body={share.body} />
        </div>

        {ticket.description ? (
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink-700 dark:text-slate-300">
            {sanitizeMarkdown(localizeDemoText(ticket.description, lang))}
          </p>
        ) : (
          <p className="text-sm italic text-ink-400 dark:text-slate-400">{t('requests.noDetails')}</p>
        )}

        {isDeveloper && (
          <section className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">{t('requests.status')}</h4>
            <SegmentedControl
              ariaLabel="Ticket status"
              className="w-full"
              value={ticket.status}
              onChange={setStatus}
              options={TICKET_STATUSES.map((s) => ({ value: s.value, label: t(`status.${s.value}`), icon: STATUS_ICONS[s.value] }))}
            />
          </section>
        )}

        <section className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">{isDeveloper ? t('requests.linkedCommit') : t('requests.deliveredIn')}</h4>
          {ticket.linkedCommit ? (
            <div
              className={cn(
                'rounded-2xl p-3 ring-1 ring-inset',
                linkedDraft
                  ? 'bg-amber-50/70 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30'
                  : 'bg-emerald-50/70 ring-emerald-100 dark:bg-emerald-500/15 dark:ring-emerald-500/30',
              )}
            >
              <div className="flex items-start gap-2">
                {linkedDraft ? (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                ) : (
                  <GitCommitHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                )}
                <div className="min-w-0 flex-1">
                  {isDeveloper ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">{shortSha(ticket.linkedCommit.sha)}</p>
                        {linkedDraft && <Badge tone="amber" dot>{t('requests.inReviewDraft')}</Badge>}
                      </div>
                      <p className="break-words font-mono text-xs text-ink-700 dark:text-slate-300">{ticket.linkedCommit.message}</p>
                    </>
                  ) : linkedDraft ? (
                    <div className="space-y-1">
                      <Badge tone="amber" dot>{t('requests.inReviewDraft')}</Badge>
                      <p className="text-sm text-amber-900 dark:text-amber-200">{t('requests.inReviewDraftDesc')}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-emerald-900 dark:text-emerald-300">{t('requests.deliveredDesc')}</p>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {ticket.linkedCommit.updateId && (isDeveloper || !linkedDraft) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={ArrowRight}
                    onClick={() => {
                      onClose();
                      navigate(`/#update-${ticket.linkedCommit.updateId}`);
                    }}
                  >
                    {t('requests.seeUpdate')}
                  </Button>
                )}
                {isDeveloper && ticket.linkedCommit.url && (
                  <a href={ticket.linkedCommit.url} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="ghost" icon={ExternalLink}>
                      GitHub
                    </Button>
                  </a>
                )}
                {isDeveloper && (
                  <Button size="sm" variant="ghost" icon={Unlink} disabled={busy} onClick={() => mutate({ linkedCommit: null }, { type: 'unlinked' })}>
                    {t('requests.unlink')}
                  </Button>
                )}
              </div>
            </div>
          ) : isDeveloper ? (
            picking ? (
              <CommitPicker onPick={link} onCancel={() => setPicking(false)} />
            ) : (
              <Button variant="secondary" icon={Link2} onClick={() => setPicking(true)} className="w-full" disabled={busy}>
                {t('requests.linkCommit')}
              </Button>
            )
          ) : (
            <p className="text-sm text-ink-500 dark:text-slate-400">{t('requests.notDelivered')}</p>
          )}
        </section>

        <section>
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-400 dark:text-slate-400">{t('requests.activity')}</h4>
          <ol className="relative space-y-4 border-s border-ink-200 ps-5 dark:border-slate-800">
            {[...(ticket.activity || [])].reverse().map((a, i) => (
              <li key={i} className="relative">
                <span className={cn('absolute -start-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white', i === 0 ? 'bg-brand-500' : 'bg-ink-300')} />
                <p className="text-sm text-ink-700 dark:text-slate-300">
                  <span className="font-semibold text-ink-900 dark:text-slate-100">{a.by}</span> {activityText(a, t)}
                </p>
                <p className="text-xs text-ink-400 dark:text-slate-400">{formatDateTime(a.at, lang)}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Sheet>
  );
}
