import { memo, useState } from 'react';
import { MessageCircle, CheckCircle2, RotateCcw, Trash2, ChevronRight, Clock, EyeOff, AlertCircle } from 'lucide-react';
import { backend } from '@/lib/data';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { IMPACT_META, approvalMeta } from '@/lib/constants';
import { formatUpdateShare } from '@/lib/contact';
import { cn, deliveryStatus, timeAgo, formatDateTime, sanitizeMarkdown } from '@/lib/utils';
import { localizeDemoText } from '@/lib/demoL10n';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { DirectShareActions } from '@/components/ui/DirectShareMenu';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { AISummary, AISourceTag } from './AISummary';
import { CouncilReviewCard } from './CouncilReviewCard';
import { DraftPublishPanel, PresetToolbar, PublishedProvenanceBar } from './DraftPublishPanel';
import { TechnicalDetails } from './TechnicalDetails';
import { ReactionBar } from './ReactionBar';
import { CommentThread } from './CommentThread';
import { UpdateDetailSheet } from './UpdateDetailSheet';

export const FeedCard = memo(function FeedCard({ update, highlighted = false, forceOwnerView = false, style }) {
  const { workspaceId, workspace, isDeveloper, isLeadDev, isOwner, author } = useWorkspace();
  const { t, lang } = useLanguage();
  const toast = useToast();
  const isOnline = useOnlineStatus();
  const [showComments, setShowComments] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [tweaking, setTweaking] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isDraft = update.publishStatus !== 'published';
  const activeSummary = isDeveloper ? (update.draftSummary || update.summary) : (update.publishedSummary || update.summary);
  const impact = IMPACT_META[activeSummary?.impact] || IMPACT_META.maintenance;
  const ImpactIcon = impact.icon;
  const status = deliveryStatus(update);
  const approval = approvalMeta(update.approvalStatus);
  const share = formatUpdateShare(update, workspace?.name, lang);

  const setApproval = async (approvalStatus, approvalNote = null) => {
    if (!isOnline) return;
    setBusy(true);
    try {
      await backend.setUpdateApproval(workspaceId, update.id, { approvalStatus, approvalNote }, author);
      setTweaking(false);
      setNote('');
      toast.success(approvalStatus === 'approved' ? 'Update approved' : 'Tweak request sent to your developer');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!isLeadDev || deleting) return;
    setDeleting(true);
    try {
      await backend.deleteFeedEvent(workspaceId, update.id, author);
      setConfirmDelete(false);
      toast.success(t('feed.postDeleted'));
    } catch (e) {
      toast.error(e);
      setDeleting(false);
    }
  };

  const impactKey = IMPACT_META[activeSummary?.impact] ? activeSummary.impact : 'maintenance';
  const deliveryKey = status.label === 'In review' ? 'inReview' : status.label === 'Shipped' ? 'shipped' : 'inProgress';
  const approvalKey = approval.value;

  const deliveryIcon = status.label === 'Shipped' ? CheckCircle2 : Clock;
  const approvalIcon =
    approvalKey === 'approved' ? CheckCircle2 : approvalKey === 'changes_requested' ? RotateCcw : AlertCircle;

  const showTechnical = isDeveloper && !forceOwnerView;
  return (
    <article
      id={`update-${update.id}`}
      style={style}
      className={cn(
        'animate-card-in min-w-0 scroll-mt-24 overflow-hidden break-words rounded-3xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition sm:p-5 dark:bg-slate-900 dark:ring-slate-800',
        isDeveloper && isDraft && 'ring-amber-300/80 dark:ring-amber-500/40',
        highlighted && 'ring-2 ring-brand-400',
      )}
    >
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', impact.chip)}>
          <ImpactIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t(`impact.${impactKey}`)}
        </span>
        {isDeveloper && (
          <Badge tone={isDraft ? 'amber' : 'emerald'} icon={isDraft ? EyeOff : CheckCircle2}>
            {isDraft ? t('publish.draft') : t('publish.published')}
          </Badge>
        )}
        <Badge tone={status.tone} icon={deliveryIcon}>
          {t(`delivery.${deliveryKey}`)}
        </Badge>
        {!isDraft && <Badge tone={approval.tone} icon={approvalIcon}>{t(`approval.${approvalKey}`)}</Badge>}
        <div className="ms-auto flex items-center gap-2">
          <time className="text-xs text-ink-400 dark:text-slate-400" title={formatDateTime(update.createdAt, lang)}>
            {timeAgo(update.createdAt, lang)}
          </time>
          {isLeadDev && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={deleting}
              aria-label={t('feed.deletePost')}
              title={t('feed.deletePost')}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 dark:text-slate-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('feed.deletePost')}</span>
            </button>
          )}
        </div>
      </header>

      {showTechnical ? <TechnicalDetails update={update} /> : <AISummary summary={activeSummary} update={update} />}

      {showTechnical && <CouncilReviewCard update={update} />}
      {showTechnical && !isDraft && <PresetToolbar update={update} compact />}
      {isDeveloper && isDraft && <DraftPublishPanel update={update} />}
      {isDeveloper && !isDraft && <PublishedProvenanceBar update={update} />}

      <div className="mt-3">
        <button
          type="button"
          onClick={() => setShowDetail(true)}
          className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-slate-200 transition hover:bg-blue-50 hover:ring-blue-200 dark:bg-slate-800/70 dark:text-blue-400 dark:ring-slate-700 dark:hover:bg-blue-500/15 dark:hover:ring-blue-500/30"
        >
          <span>{t('feed.viewBreakdown')}</span>
          <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </button>
      </div>

      {update.approvalStatus === 'changes_requested' && update.approvalNote && (
        <div className="mt-3 rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:ring-rose-500/30">
          <span className="font-semibold">{t('feed.ownerTweaks')}</span> {sanitizeMarkdown(localizeDemoText(update.approvalNote, lang))}
        </div>
      )}

      {isOwner && !isDraft && (
        <div className="mt-4 rounded-2xl bg-ink-50/80 p-3 ring-1 ring-inset ring-ink-100 dark:bg-slate-800/70 dark:ring-slate-800">
          {!tweaking ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-600 dark:text-slate-300">
                {update.approvalStatus === 'approved'
                  ? update.approvedBy?.name
                    ? t('feed.signedOffBy', { name: update.approvedBy.name })
                    : t('feed.signedOff')
                  : update.approvalStatus === 'changes_requested'
                    ? t('feed.waitingTweaks')
                    : t('feed.readySignOff')}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {update.approvalStatus !== 'approved' && (
                  <Button size="sm" variant="primary" icon={CheckCircle2} loading={busy} disabled={!isOnline} onClick={() => setApproval('approved')}>
                    {t('feed.approveUpdate')}
                  </Button>
                )}
                {update.approvalStatus !== 'changes_requested' && (
                  <Button size="sm" variant="secondary" icon={RotateCcw} disabled={busy || !isOnline} onClick={() => setTweaking(true)}>
                    {t('feed.requestTweaks')}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setApproval('changes_requested', note.trim() || null);
              }}
              className="space-y-2"
            >
              <input
                autoFocus
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                placeholder={t('feed.tweaksPlaceholder')}
                className="h-10 w-full rounded-xl border-0 bg-white px-3 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-800"
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setTweaking(false)}>
                  {t('feed.cancel')}
                </Button>
                <Button size="sm" variant="danger" type="submit" loading={busy} disabled={!isOnline}>
                  {t('feed.sendTweaks')}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center gap-2 text-xs text-ink-400 dark:text-slate-400">
        <Avatar name={update.actor?.login} src={update.actor?.avatarUrl} size="xs" />
        <span className="truncate">
          {isDeveloper ? `@${update.actor?.login} · ${update.repo}` : t('feed.byActor', { name: update.actor?.login })}
        </span>
        {!isDeveloper && <span className="ms-auto shrink-0"><AISourceTag source={update.summary?.source} /></span>}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3 dark:border-slate-800">
        <ReactionBar update={update} />
        <div className="flex flex-wrap items-center gap-2">
          <DirectShareActions subject={share.subject} body={share.body} compact />
          <button
            type="button"
            onClick={() => setShowComments((s) => !s)}
            aria-expanded={showComments}
            aria-label={`Comments (${update.commentCount || 0})`}
            className={cn(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              showComments ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-100 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            <MessageCircle className="h-4 w-4" />
            {update.commentCount || 0}
          </button>
        </div>
      </div>

      {showComments && (
        <div className="mt-3">
          <CommentThread update={update} />
        </div>
      )}

      <UpdateDetailSheet update={update} open={showDetail} onClose={() => setShowDetail(false)} />

      <ConfirmActionModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title={t('confirm.deletePostTitle')}
        details={update.sourceTitle || update.pr?.title || update.commits?.[0]?.message?.split('\n')[0] || null}
        impact={t('confirm.deletePostImpact')}
        confirmLabel={t('confirm.deletePostBtn')}
        cancelLabel={t('feed.cancel')}
        tone="danger"
        loading={deleting}
      />
    </article>
  );
});
