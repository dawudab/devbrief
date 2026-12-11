import { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  GitBranch,
  GitCommit,
  Building2,
  Code2,
  Lock,
  Loader2,
  Terminal,
  ExternalLink,
  MessageSquare,
  Send,
  TicketPlus,
  ShieldCheck,
  FileDiff,
  Clock3,
  Bell,
} from 'lucide-react';
import { Github } from '@/components/ui/GithubIcon';
import { useLanguage } from '@/context/LanguageContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { COUNCIL_PRESET_OPTIONS, REACTIONS } from '@/lib/constants';
import { cn } from '@/lib/utils';

const MOCK_SCENARIOS = {
  'stripe-race': {
    sha: '9f3c81a',
    branch: 'main',
    rawCommit: 'fix(checkout): resolve stripe webhook race condition on duplicate payment_intent',
    files: ['src/server/stripe/webhook.ts', 'src/checkout/ConfirmOrder.tsx'],
    additions: 84,
    deletions: 19,
    impactKey: 'impact.fix',
    impactTone: 'emerald',
    headlineKey: 'landing.mockup.s1Headline',
    bulletKeys: ['landing.mockup.s1B1', 'landing.mockup.s1B2', 'landing.mockup.s1B3'],
    baseConfidence: 93,
  },
  'wallet-pay': {
    sha: '4d21e0b',
    branch: 'main',
    rawCommit: 'feat(checkout): mount PaymentRequestButtonElement for Apple Pay & Google Pay',
    files: ['src/checkout/ExpressWallet.tsx', 'src/server/payments/intent.ts'],
    additions: 216,
    deletions: 28,
    impactKey: 'impact.feature',
    impactTone: 'violet',
    headlineKey: 'landing.mockup.s2Headline',
    bulletKeys: ['landing.mockup.s2B1', 'landing.mockup.s2B2', 'landing.mockup.s2B3'],
    baseConfidence: 91,
  },
  'order-tracking': {
    sha: 'b71e2c9',
    branch: 'feature/order-tracking',
    rawCommit: 'feat(orders): add carrier tracking link + ETA to confirmation email template',
    files: ['src/emails/OrderConfirmation.tsx', 'src/server/orders/tracking.ts', 'src/server/orders/eta.ts'],
    additions: 142,
    deletions: 11,
    impactKey: 'impact.improvement',
    impactTone: 'sky',
    headlineKey: 'landing.mockup.s3Headline',
    bulletKeys: ['landing.mockup.s3B1', 'landing.mockup.s3B2', 'landing.mockup.s3B3'],
    baseConfidence: 94,
  },
};
const PUSH_CYCLE = ['stripe-race', 'wallet-pay', 'order-tracking'];

// Three-stage free-model council shown in the Developer view only.
const COUNCIL_STAGES = [
  { id: 'drafter', labelKey: 'council.stageDrafter', model: 'nvidia/nemotron-3.5-lightning:free', noteKey: 'landing.mockup.noteDrafter', delta: 0 },
  { id: 'critics', labelKey: 'council.stageCritics', model: 'nvidia/nemotron-3-ultra-550b-a55b:free', noteKey: 'landing.mockup.noteCritics', delta: 2 },
  { id: 'editor', labelKey: 'council.stageEditor', model: 'nvidia/nemotron-3.5-super-vl:free', noteKey: 'landing.mockup.noteEditor', delta: 1 },
];
// Presets subtly shift the council's confidence (more aggressive rewrites = slightly lower).
const PRESET_DELTA = { detailed_brief: 0, executive_brief: -1, client_friendly: -2, launch_milestone: -3, technical_stakeholder: 1 };
const PRESETS = COUNCIL_PRESET_OPTIONS.slice(0, 3);
const OWNER_NAME = 'Sarah';
const EMPTY_REACTIONS = { '👍': 0, '🚀': 0, '❤️': 0, '👀': 0 };

/** One shared project: both views read and write this exact state. */
function initialProject() {
  return {
    published: [
      {
        key: 'wallet-pay-0',
        scenarioId: 'wallet-pay',
        preset: 'detailed_brief',
        whenKey: 'landing.mockup.twoHoursAgo',
        reactions: { ...EMPTY_REACTIONS, '🚀': 2, '👍': 1 },
        mine: ['🚀'],
        comments: [],
      },
      {
        key: 'stripe-race-0',
        scenarioId: 'stripe-race',
        preset: 'detailed_brief',
        whenKey: 'landing.mockup.yesterday',
        reactions: { ...EMPTY_REACTIONS, '❤️': 1 },
        mine: [],
        comments: [],
      },
    ],
    draft: { key: 'order-tracking-0', scenarioId: 'order-tracking', preset: 'detailed_brief' },
    tickets: [],
    activity: [], // owner → developer events, newest first
    eventSeq: 0,
    nextTicket: 14,
    pushCount: 0,
  };
}

const segBtn = (active) =>
  cn(
    'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
    active
      ? 'bg-white text-ink-900 shadow-sm ring-1 ring-ink-200/70 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700'
      : 'text-ink-600 hover:text-ink-900 dark:text-slate-400 dark:hover:text-slate-200',
  );

const inputCls =
  'h-8 min-w-0 rounded-xl bg-ink-50 px-2.5 text-xs text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700';

function SummaryBody({ t, scenario, preset = 'detailed_brief', compact = false }) {
  const bullets = compact ? [] : preset === 'executive_brief' ? scenario.bulletKeys.slice(0, 1) : scenario.bulletKeys;
  return (
    <>
      {!compact && (
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-brand-600 dark:text-brand-300">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('landing.mockup.aiCardLabel')}</span>
        </div>
      )}
      <h4 className={cn('font-bold leading-snug text-ink-900 dark:text-slate-100', compact ? 'mt-1.5 text-[13px]' : 'mt-1 text-[15px]')}>
        {t(scenario.headlineKey)}
      </h4>
      {bullets.length > 0 && (
        <ul className="mt-2.5 space-y-1.5">
          {bullets.map((bKey) => (
            <li key={bKey} className="flex items-start gap-2 text-xs leading-relaxed text-ink-600 dark:text-slate-300">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
              <span>{t(bKey)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ReactionBar({ item, onToggle }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {REACTIONS.map((emoji) => {
        const count = item.reactions[emoji] || 0;
        const mine = item.mine.includes(emoji);
        return (
          <button
            key={emoji}
            type="button"
            aria-pressed={mine}
            onClick={() => onToggle(item.key, emoji)}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium ring-1 ring-inset transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
              mine
                ? 'bg-brand-50 text-brand-700 ring-brand-300 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30'
                : 'bg-ink-50 text-ink-600 ring-ink-200 hover:bg-ink-100 dark:bg-slate-800/70 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800',
            )}
          >
            <span>{emoji}</span>
            {count > 0 && <span className="tabular-nums">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Landing-page phone mockup. Owner and Developer views are two windows onto ONE shared project state:
 *  - Developer publishes the held draft (or restyles it) → it lands at the top of the Owner feed.
 *  - Owner reacts, asks a question or opens a request → it shows up in the Developer's owner-activity panel.
 * Controls are strictly role-accurate: the Owner never sees draft/publish, council, presets or raw commits.
 */
export function InteractiveDemoMockup({ onOpenOwnerDemo, onOpenDevDemo }) {
  const { t } = useLanguage();
  const [viewRole, setViewRole] = useState('owner'); // 'owner' | 'dev'
  const [project, setProject] = useState(initialProject);
  const [phase, setPhase] = useState('ready'); // 'pushing' | 'translating' | 'ready'
  const [seenActivity, setSeenActivity] = useState(0);
  const [question, setQuestion] = useState('');
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestTitle, setRequestTitle] = useState('');
  const [lastRequest, setLastRequest] = useState(null);
  const [previewNoteOpen, setPreviewNoteOpen] = useState(false);

  const { published, draft, tickets, activity } = project;
  const draftScenario = draft ? MOCK_SCENARIOS[draft.scenarioId] : null;
  const confidence = draftScenario ? draftScenario.baseConfidence + (PRESET_DELTA[draft.preset] || 0) : 0;
  const top = published[0];
  const isOwner = viewRole === 'owner';
  const unseen = Math.max(0, project.eventSeq - seenActivity);

  const switchView = (role) => {
    setViewRole(role);
    if (role === 'dev') setSeenActivity(project.eventSeq);
  };

  const logActivity = (p, event) => ({
    ...p,
    eventSeq: p.eventSeq + 1,
    activity: [{ id: p.eventSeq, ...event }, ...p.activity].slice(0, 6),
  });

  const handleSimulatePush = () => {
    if (phase !== 'ready') return;
    setPhase('pushing');
    setTimeout(() => {
      setProject((p) => {
        const n = p.pushCount + 1;
        const scenarioId = PUSH_CYCLE[n % PUSH_CYCLE.length];
        return { ...p, pushCount: n, draft: { key: `${scenarioId}-${n}`, scenarioId, preset: 'detailed_brief' } };
      });
      setPhase('translating');
      setTimeout(() => setPhase('ready'), 650);
    }, 550);
  };

  const setDraftPreset = (preset) => setProject((p) => (p.draft ? { ...p, draft: { ...p.draft, preset } } : p));

  const handlePublish = () => {
    setProject((p) => {
      if (!p.draft) return p;
      const item = {
        key: p.draft.key,
        scenarioId: p.draft.scenarioId,
        preset: p.draft.preset,
        whenKey: 'landing.mockup.justNow',
        reactions: { ...EMPTY_REACTIONS },
        mine: [],
        comments: [],
        fresh: true,
      };
      // Newest on top; a re-published scenario replaces its older copy so the feed stays short.
      const rest = p.published.filter((u) => u.scenarioId !== item.scenarioId).map((u) => ({ ...u, fresh: false }));
      return { ...p, draft: null, published: [item, ...rest].slice(0, 3) };
    });
  };

  const toggleEmoji = (itemKey, emoji) => {
    setProject((p) => {
      let added = false;
      let scenarioId = null;
      const next = p.published.map((u) => {
        if (u.key !== itemKey) return u;
        scenarioId = u.scenarioId;
        const has = u.mine.includes(emoji);
        added = !has;
        return {
          ...u,
          mine: has ? u.mine.filter((e) => e !== emoji) : [...u.mine, emoji],
          reactions: { ...u.reactions, [emoji]: Math.max(0, (u.reactions[emoji] || 0) + (has ? -1 : 1)) },
        };
      });
      const updated = { ...p, published: next };
      return added ? logActivity(updated, { type: 'reaction', emoji, scenarioId }) : updated;
    });
  };

  const submitQuestion = (e) => {
    e.preventDefault();
    const text = question.trim();
    if (!text || !top) return;
    setProject((p) =>
      logActivity(
        { ...p, published: p.published.map((u, i) => (i === 0 ? { ...u, comments: [...u.comments, text].slice(-3) } : u)) },
        { type: 'comment', text, scenarioId: p.published[0].scenarioId },
      ),
    );
    setQuestion('');
  };

  const submitRequest = (e) => {
    e.preventDefault();
    const title = requestTitle.trim();
    if (!title) return;
    const number = project.nextTicket;
    setProject((p) =>
      logActivity({ ...p, nextTicket: p.nextTicket + 1, tickets: [{ number, title }, ...p.tickets] }, { type: 'ticket', number, title }),
    );
    setLastRequest(number);
    setRequestTitle('');
    setRequestOpen(false);
  };

  return (
    <div className="flex flex-col items-center">
      {/* Role switch + simulated push */}
      <div className="mb-5 flex flex-wrap items-center justify-center gap-2.5">
        <div
          role="radiogroup"
          aria-label={t('landing.mockup.roleSwitchLabel')}
          className="inline-flex rounded-2xl bg-ink-100 p-1 ring-1 ring-inset ring-ink-200/80 dark:bg-slate-800 dark:ring-slate-700"
        >
          <button type="button" role="radio" aria-checked={isOwner} onClick={() => switchView('owner')} className={segBtn(isOwner)}>
            <Building2 className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            {t('landing.mockup.ownerView')}
          </button>
          <button type="button" role="radio" aria-checked={!isOwner} onClick={() => switchView('dev')} className={segBtn(!isOwner)}>
            <Code2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
            {t('landing.mockup.devView')}
            {isOwner && unseen > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold tabular-nums text-white">
                {unseen}
                <span className="sr-only"> {t('landing.mockup.ownerActivity')}</span>
              </span>
            )}
          </button>
        </div>

        <Button
          size="sm"
          variant="dark"
          icon={phase === 'ready' ? Github : undefined}
          onClick={handleSimulatePush}
          disabled={phase !== 'ready'}
          className="rounded-2xl px-4 shadow-sm"
        >
          {phase !== 'ready' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {phase === 'ready' ? t('landing.mockup.simulateBtn') : t('landing.mockup.simulating')}
        </Button>
      </div>

      {/* Phone frame */}
      <div className="relative w-full max-w-[390px]">
        <div className="pointer-events-none absolute -inset-4 -z-10 rounded-[3.25rem] bg-gradient-to-b from-brand-500/20 via-brand-400/5 to-transparent blur-2xl" />

        <div className="overflow-hidden rounded-[2.75rem] border-[8px] border-ink-900 bg-ink-50 shadow-elevated ring-1 ring-ink-950/10 dark:bg-slate-800/70">
          <div className="flex items-center justify-between bg-white px-6 pb-2 pt-3 text-[11px] font-semibold text-ink-900 dark:bg-slate-900 dark:text-slate-100">
            <span className="font-mono" dir="ltr">9:41</span>
            <div className="h-4 w-24 rounded-full bg-ink-900" />
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-ink-500 dark:text-slate-400">5G</span>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-ink-200/70 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-xs font-bold text-white">A</span>
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-400 dark:text-slate-400">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" /> {t('workspace.private')}
                </p>
                <p className="truncate text-xs font-bold text-ink-900 dark:text-slate-100">{t('landing.mockup.workspaceTitle')}</p>
              </div>
            </div>
            <Badge tone={isOwner ? 'brand' : 'sky'}>{isOwner ? t('role.ownerShort') : t('role.lead_devShort')}</Badge>
          </div>

          <div className="space-y-3 p-3.5" aria-live="polite">
            {isOwner ? (
              /* ---------------- OWNER VIEW: published, plain-language only ---------------- */
              <>
                {top && (
                  <div
                    key={top.key}
                    className={cn(
                      'rounded-3xl bg-white p-4 shadow-card ring-1 dark:bg-slate-900',
                      top.fresh ? 'ring-2 ring-emerald-400 dark:ring-emerald-500/60' : 'ring-ink-200/80 dark:ring-slate-800',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Badge tone={MOCK_SCENARIOS[top.scenarioId].impactTone} dot>{t(MOCK_SCENARIOS[top.scenarioId].impactKey)}</Badge>
                      <span className="text-[11px] text-ink-400 dark:text-slate-400">{t(top.whenKey)}</span>
                    </div>
                    <SummaryBody t={t} scenario={MOCK_SCENARIOS[top.scenarioId]} preset={top.preset} />

                    <button
                      type="button"
                      onClick={() => setPreviewNoteOpen((v) => !v)}
                      aria-expanded={previewNoteOpen}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      {t('landing.mockup.stagingLink')}
                    </button>
                    {previewNoteOpen && <p className="mt-1.5 text-[11px] text-ink-500 dark:text-slate-400">{t('landing.mockup.stagingNote')}</p>}

                    <div className="mt-3.5 border-t border-ink-100 pt-3 dark:border-slate-800">
                      <ReactionBar item={top} onToggle={toggleEmoji} />
                    </div>

                    {top.comments.length > 0 && (
                      <ul className="mt-3 space-y-1.5">
                        {top.comments.map((q, i) => (
                          <li key={`${i}-${q}`} className="rounded-xl bg-ink-50 px-2.5 py-1.5 text-[11px] text-ink-700 dark:bg-slate-800 dark:text-slate-200">
                            <span className="font-semibold">{OWNER_NAME}:</span> {q}
                          </li>
                        ))}
                      </ul>
                    )}
                    <form onSubmit={submitQuestion} className="mt-3 flex items-center gap-1.5">
                      <label className="sr-only" htmlFor="mockup-question">{t('landing.mockup.questionPlaceholder')}</label>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ink-50 text-ink-500 dark:bg-slate-800 dark:text-slate-400">
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <input
                        id="mockup-question"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        maxLength={140}
                        placeholder={t('landing.mockup.questionPlaceholder')}
                        className={cn(inputCls, 'flex-1')}
                      />
                      <button
                        type="submit"
                        aria-label={t('landing.mockup.sendQuestion')}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1"
                      >
                        <Send className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
                      </button>
                    </form>
                  </div>
                )}

                {/* Older published updates (compact) */}
                {published.slice(1, 2).map((u) => (
                  <div key={u.key} className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Badge tone={MOCK_SCENARIOS[u.scenarioId].impactTone} dot>{t(MOCK_SCENARIOS[u.scenarioId].impactKey)}</Badge>
                      <span className="text-[11px] text-ink-400 dark:text-slate-400">{t(u.whenKey)}</span>
                    </div>
                    <SummaryBody t={t} scenario={MOCK_SCENARIOS[u.scenarioId]} compact />
                    <div className="mt-2.5">
                      <ReactionBar item={u} onToggle={toggleEmoji} />
                    </div>
                  </div>
                ))}

                {/* Change request / ticket */}
                <div className="rounded-3xl bg-white p-3 shadow-card ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
                  {lastRequest && !requestOpen && (
                    <p className="mb-2 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-2 text-[11px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {t('landing.mockup.requestCreated', { number: lastRequest })}
                    </p>
                  )}
                  {requestOpen ? (
                    <form onSubmit={submitRequest} className="space-y-1.5">
                      <label className="sr-only" htmlFor="mockup-request">{t('landing.mockup.requestPlaceholder')}</label>
                      <input
                        id="mockup-request"
                        autoFocus
                        value={requestTitle}
                        onChange={(e) => setRequestTitle(e.target.value)}
                        maxLength={100}
                        placeholder={t('landing.mockup.requestPlaceholder')}
                        className={cn(inputCls, 'w-full')}
                      />
                      <div className="flex gap-1.5">
                        <button type="submit" className="h-8 flex-1 rounded-xl bg-ink-900 px-3 text-xs font-semibold text-white hover:bg-ink-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-white dark:text-ink-900">
                          {t('landing.mockup.requestSubmit')}
                        </button>
                        <button type="button" onClick={() => setRequestOpen(false)} className="h-8 rounded-xl px-3 text-xs font-semibold text-ink-600 ring-1 ring-inset ring-ink-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-300 dark:ring-slate-700">
                          {t('feed.cancel')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRequestOpen(true)}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-ink-50 px-3 text-xs font-semibold text-ink-700 ring-1 ring-inset ring-ink-200 hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-slate-800/70 dark:text-slate-200 dark:ring-slate-700"
                    >
                      <TicketPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('landing.mockup.requestBtn')}
                    </button>
                  )}
                  {draft && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-500 dark:text-slate-400">
                      <Clock3 className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {t('landing.mockup.ownerPendingNote')}
                    </p>
                  )}
                </div>
              </>
            ) : (
              /* ---------------- DEVELOPER VIEW: draft, council, presets, stats + owner activity ---------------- */
              <>
                {draft ? (
                  <>
                    <div className="rounded-2xl bg-ink-900 p-3 text-white shadow-sm">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-brand-300">
                        <span className="inline-flex items-center gap-1">
                          <Terminal className="h-3 w-3" aria-hidden="true" /> {t('landing.mockup.rawCommitLabel')}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-emerald-400" dir="ltr">
                          <FileDiff className="h-3 w-3" aria-hidden="true" />
                          {draftScenario.files.length} · +{draftScenario.additions} -{draftScenario.deletions}
                        </span>
                      </div>
                      <p className="mt-1.5 break-words font-mono text-[11px] leading-relaxed text-white/90" dir="ltr">{draftScenario.rawCommit}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-ink-300" dir="ltr">
                        <span className="inline-flex items-center gap-1 font-mono"><GitCommit className="h-3 w-3" aria-hidden="true" /> {draftScenario.sha}</span>
                        <span className="inline-flex min-w-0 items-center gap-1 font-mono"><GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" /> <span className="truncate">{draftScenario.branch}</span></span>
                        {draftScenario.files.map((f) => (
                          <span key={f} className="max-w-full truncate font-mono text-ink-400">{f}</span>
                        ))}
                      </div>
                    </div>

                    <div
                      key={`${draft.key}-${phase}`}
                      className={cn(
                        'rounded-3xl bg-white p-4 shadow-card ring-1 ring-ink-200/80 transition-all duration-300 dark:bg-slate-900 dark:ring-slate-800',
                        phase !== 'ready' && 'opacity-60 blur-[1px]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('landing.mockup.heldAsDraft')}
                        </span>
                        <Badge tone={draftScenario.impactTone} dot>{t(draftScenario.impactKey)}</Badge>
                      </div>

                      <SummaryBody t={t} scenario={draftScenario} preset={draft.preset} />

                      <div className="mt-3">
                        <p id="mockup-preset-label" className="text-[10px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                          {t('landing.mockup.stylePreset')}
                        </p>
                        <div role="radiogroup" aria-labelledby="mockup-preset-label" className="mt-1.5 flex flex-wrap gap-1.5">
                          {PRESETS.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              role="radio"
                              aria-checked={draft.preset === p.id}
                              onClick={() => setDraftPreset(p.id)}
                              className={cn(
                                'rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                                draft.preset === p.id
                                  ? 'bg-brand-600 text-white ring-brand-600'
                                  : 'bg-ink-50 text-ink-600 ring-ink-200 hover:bg-ink-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
                              )}
                            >
                              {t(p.labelKey)}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-3 rounded-2xl bg-ink-50 p-3 ring-1 ring-inset ring-ink-200/80 dark:bg-slate-800/60 dark:ring-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink-800 dark:text-slate-100">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            {t('landing.mockup.councilTitle')}
                          </p>
                          <span className="text-[11px] font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {t('landing.mockup.confidence', { value: confidence })}
                          </span>
                        </div>
                        <ol className="mt-2 space-y-1.5">
                          {COUNCIL_STAGES.map((s, i) => (
                            <li key={s.id} className="text-[11px] leading-snug">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-ink-800 dark:text-slate-100">{i + 1}. {t(s.labelKey)}</span>
                                <span className="tabular-nums text-ink-500 dark:text-slate-400">{Math.min(99, confidence + s.delta)}%</span>
                              </div>
                              <p className="truncate font-mono text-[10px] text-ink-400 dark:text-slate-500" dir="ltr">{s.model}</p>
                              <p className="text-ink-600 dark:text-slate-300">{t(s.noteKey)}</p>
                            </li>
                          ))}
                        </ol>
                      </div>

                      <button
                        type="button"
                        onClick={handlePublish}
                        disabled={phase !== 'ready'}
                        className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('landing.mockup.approvePublish')}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-3xl bg-white p-4 text-center shadow-card ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
                    <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <p className="mt-2 text-xs font-semibold text-ink-900 dark:text-slate-100">{t('landing.mockup.publishedToOwner')}</p>
                    <p className="mt-1 text-[11px] text-ink-500 dark:text-slate-400">{t('landing.mockup.noDrafts')}</p>
                  </div>
                )}

                {/* Owner activity: reactions, questions and requests from the Owner view, live */}
                <div className="rounded-3xl bg-white p-3.5 shadow-card ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink-800 dark:text-slate-100">
                    <Bell className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                    {t('landing.mockup.ownerActivity')}
                  </p>
                  {activity.length === 0 ? (
                    <p className="mt-1.5 text-[11px] text-ink-500 dark:text-slate-400">{t('landing.mockup.ownerActivityEmpty')}</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {activity.map((ev) => (
                        <li key={ev.id} className="rounded-xl bg-ink-50 px-2.5 py-1.5 text-[11px] leading-snug text-ink-700 dark:bg-slate-800 dark:text-slate-200">
                          {ev.type === 'reaction' && t('landing.mockup.actReaction', { name: OWNER_NAME, emoji: ev.emoji })}
                          {ev.type === 'comment' && t('landing.mockup.actComment', { name: OWNER_NAME, text: ev.text })}
                          {ev.type === 'ticket' && t('landing.mockup.actTicket', { number: ev.number, title: ev.title })}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Published (developer lens: commit + engagement) */}
                <div className="rounded-3xl bg-white p-3.5 shadow-card ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
                  <p className="text-[11px] font-bold text-ink-800 dark:text-slate-100">{t('landing.mockup.publishedList')}</p>
                  <ul className="mt-2 space-y-2">
                    {published.map((u) => {
                      const sc = MOCK_SCENARIOS[u.scenarioId];
                      const reactionCount = Object.values(u.reactions).reduce((a, b) => a + b, 0);
                      return (
                        <li key={u.key} className="text-[11px] leading-snug">
                          <p className="line-clamp-2 font-semibold text-ink-800 dark:text-slate-100">{t(sc.headlineKey)}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-ink-500 dark:text-slate-400">
                            <span className="font-mono" dir="ltr">{sc.sha}</span>
                            <span>{t('landing.mockup.devItemStats', { reactions: reactionCount, comments: u.comments.length })}</span>
                            {u.fresh && <Badge tone="emerald">{t('landing.mockup.justNow')}</Badge>}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                  {tickets.length > 0 && (
                    <p className="mt-2 border-t border-ink-100 pt-2 text-[11px] text-ink-600 dark:border-slate-800 dark:text-slate-300">
                      {t('landing.mockup.openRequests', { count: tickets.length })}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Optional direct sandbox launches (the landing page renders its own above the phone) */}
      {(onOpenOwnerDemo || onOpenDevDemo) && (
        <div className="mt-6 flex w-full max-w-[390px] flex-col gap-2 sm:flex-row">
          <Button size="md" variant="secondary" icon={Building2} onClick={onOpenOwnerDemo} className="w-full sm:flex-1">
            {t('landing.demo.launchOwner')}
          </Button>
          <Button size="md" variant="secondary" icon={Code2} onClick={onOpenDevDemo} className="w-full sm:flex-1">
            {t('landing.demo.launchDev')}
          </Button>
        </div>
      )}
    </div>
  );
}
