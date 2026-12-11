import { useEffect, useState } from 'react';
import {
  ArrowDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  GitCommit,
  GitMerge,
  Link2,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Terminal,
  TicketPlus,
  Webhook,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useInView, prefersReducedMotion } from '@/hooks/useInView';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

const BEAT_MS = 5500;
const BEATS = 4;

const PERSPECTIVES = [
  { id: 'owner', emoji: '☕', labelKey: 'landing.story.ownerTab', subKey: 'landing.story.ownerTabSub', introKey: 'landing.story.ownerIntro', prefix: 'o' },
  { id: 'dev', emoji: '💻', labelKey: 'landing.story.devTab', subKey: 'landing.story.devTabSub', introKey: 'landing.story.devIntro', prefix: 'd' },
];

// The translated owner brief is demo content shown in all three languages regardless of the UI language.
const O1_BRIEF = {
  en: 'Customers can now pay for mobile pickup orders without double-charges.',
  fr: 'Vos clients peuvent désormais payer leurs commandes à emporter sur mobile sans double débit.',
  ar: 'أصبح بإمكان العملاء الدفع لطلبات الاستلام عبر الجوال دون أي خصم مزدوج.',
};

/** Staggered entrance: `animate-story-enter` + delay (fill-mode both keeps it hidden until its turn). */
const enter = (ms = 0) => ({ className: 'animate-story-enter', style: { animationDelay: `${ms}ms` } });

const card = 'rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-700';
const mono = 'font-mono text-[11px] leading-relaxed';

/* ------------------------------ Owner visuals ------------------------------ */

function OwnerJargonVisual({ t, lang }) {
  const [briefLang, setBriefLang] = useState(O1_BRIEF[lang] ? lang : 'en');
  return (
    <div className="space-y-2.5">
      <div {...enter(0)}>
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">{t('landing.story.v.devMessage')}</p>
        <p className={cn('rounded-xl bg-ink-900 px-3 py-2 text-emerald-300', mono)} dir="ltr">
          <GitCommit className="me-1.5 inline h-3 w-3 align-[-2px]" aria-hidden="true" />
          feat(stripe-intent): idempotency webhook guard
        </p>
      </div>
      <div className="flex justify-center text-brand-500" {...enter(450)}>
        <ArrowDown className="h-4 w-4 animate-pulse-subtle" aria-hidden="true" />
      </div>
      <div className={card} {...enter(750)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-600 dark:text-brand-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> {t('landing.story.v.ownerBrief')}
          </span>
          <div role="group" aria-label={t('landing.story.v.briefLanguage')} className="flex gap-1">
            {['en', 'fr', 'ar'].map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={briefLang === l}
                onClick={() => setBriefLang(l)}
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                  briefLang === l
                    ? 'bg-brand-600 text-white ring-brand-600'
                    : 'bg-ink-50 text-ink-600 ring-ink-200 hover:bg-ink-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <p
          key={briefLang}
          lang={briefLang}
          dir={briefLang === 'ar' ? 'rtl' : 'ltr'}
          className="animate-story-enter mt-2 text-sm font-bold leading-snug text-ink-900 dark:text-slate-100"
        >
          {O1_BRIEF[briefLang]}
        </p>
      </div>
    </div>
  );
}

function OwnerTruthVisual({ t }) {
  const rows = [
    { icon: GitMerge, label: t('landing.story.v.merged'), note: t('landing.story.v.mergedNote'), tone: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/30' },
    { icon: Clock3, label: t('landing.story.v.prodUnverified'), note: t('landing.story.v.prodNote'), tone: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30', pulse: true },
    { icon: Eye, label: t('landing.story.v.stagingReady'), note: t('landing.story.v.stagingNote'), tone: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/30' },
  ];
  return (
    <ol className="space-y-2">
      {rows.map(({ icon: Icon, label, note, tone, pulse }, i) => (
        <li key={label} {...enter(i * 280)}>
          <div className={cn('flex items-start gap-2.5 rounded-2xl px-3 py-2.5 ring-1 ring-inset', tone)}>
            <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/80 dark:bg-slate-900/60', pulse && 'animate-pulse-subtle')}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-bold">{label}</span>
              <span className="block text-xs opacity-85">{note}</span>
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function OwnerSignOffVisual({ t }) {
  const [reactions, setReactions] = useState({ '👍': 1, '🚀': 0 });
  const [mine, setMine] = useState([]);
  const [approved, setApproved] = useState(false);
  const [requested, setRequested] = useState(false);
  const toggle = (emoji) => {
    const has = mine.includes(emoji);
    setMine(has ? mine.filter((e) => e !== emoji) : [...mine, emoji]);
    setReactions((r) => ({ ...r, [emoji]: r[emoji] + (has ? -1 : 1) }));
  };
  return (
    <div className={card} {...enter(0)}>
      <Badge tone="violet" dot>{t('impact.feature')}</Badge>
      <p className="mt-2 text-sm font-bold leading-snug text-ink-900 dark:text-slate-100">{t('landing.story.v.o3Headline')}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {Object.keys(reactions).map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-pressed={mine.includes(emoji)}
            onClick={() => toggle(emoji)}
            className={cn(
              'inline-flex h-8 items-center gap-1 rounded-full px-3 text-sm ring-1 ring-inset transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
              mine.includes(emoji)
                ? 'bg-brand-50 text-brand-700 ring-brand-300 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30'
                : 'bg-ink-50 text-ink-700 ring-ink-200 hover:bg-ink-100 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
            )}
          >
            <span>{emoji}</span>
            {reactions[emoji] > 0 && <span className="text-xs font-semibold tabular-nums">{reactions[emoji]}</span>}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
        <button
          type="button"
          onClick={() => setApproved(true)}
          disabled={approved}
          className={cn(
            'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1',
            approved ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' : 'bg-emerald-600 text-white hover:bg-emerald-700',
          )}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {approved ? t('landing.story.v.approved') : t('landing.story.v.approve')}
        </button>
        <button
          type="button"
          onClick={() => setRequested(true)}
          disabled={requested}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-ink-50 px-3 text-xs font-bold text-ink-700 ring-1 ring-inset ring-ink-200 transition hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-70 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
        >
          <TicketPlus className="h-4 w-4" aria-hidden="true" />
          {t('landing.story.v.changeRequest')}
        </button>
      </div>
      {requested && (
        <p className="animate-story-enter mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300" role="status">
          {t('landing.story.v.requestSent')}
        </p>
      )}
    </div>
  );
}

function OwnerProgressVisual({ t }) {
  return (
    <div className="space-y-2.5">
      <div className={card} {...enter(0)}>
        <div className="flex items-center justify-between gap-2 text-sm font-bold text-ink-900 dark:text-slate-100">
          <span>{t('landing.story.v.milestone')}</span>
          <span className="tabular-nums text-brand-600 dark:text-brand-300" dir="ltr">85%</span>
        </div>
        <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-ink-100 dark:bg-slate-800">
          <div className="h-full w-[85%] rounded-full">
            <div className="animate-progress-fill h-full w-full origin-left rounded-full bg-gradient-to-r from-brand-600 to-emerald-500 rtl:origin-right rtl:bg-gradient-to-l" style={{ animationDelay: '200ms' }} />
          </div>
        </div>
        <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">{t('landing.story.v.milestoneNote')}</p>
      </div>
      <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-ink-900 p-3.5 text-white shadow-card" {...enter(450)}>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-white/75">{t('landing.story.v.digestTitle')}</p>
        <p className="mt-1 text-sm font-bold leading-snug">{t('landing.story.v.digestBody')}</p>
      </div>
    </div>
  );
}

/* ------------------------------ Developer visuals ------------------------------ */

function DevInvisibleWorkVisual({ t }) {
  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-ink-900 p-3 text-white shadow-sm" {...enter(0)}>
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-brand-300">
          <span className="inline-flex items-center gap-1"><Terminal className="h-3 w-3" aria-hidden="true" /> git diff --stat</span>
          <span className="font-mono text-emerald-400" dir="ltr">+412 / -98</span>
        </div>
        <ul className={cn('mt-2 space-y-0.5 text-white/85', mono)} dir="ltr">
          <li>db/indexes.sql <span className="text-emerald-400">+188</span> <span className="text-rose-400">-12</span></li>
          <li>webhooks/retry.js <span className="text-emerald-400">+164</span> <span className="text-rose-400">-61</span></li>
          <li>payments/guard.js <span className="text-emerald-400">+60</span> <span className="text-rose-400">-25</span></li>
        </ul>
        <p className="mt-2 text-[11px] text-white/60">{t('landing.story.v.zeroPixels')}</p>
      </div>
      <div className="flex justify-center text-brand-500" {...enter(450)}>
        <ArrowDown className="h-4 w-4 animate-pulse-subtle" aria-hidden="true" />
      </div>
      <div className={card} {...enter(750)}>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">{t('landing.story.v.clientSees')}</p>
        <p className="mt-1 text-sm font-bold leading-snug text-ink-900 dark:text-slate-100">{t('landing.story.v.d1Headline')}</p>
        <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <Clock3 className="h-3 w-3" aria-hidden="true" /> {t('landing.story.v.hoursVisible')}
        </p>
      </div>
    </div>
  );
}

function DevCouncilVisual({ t }) {
  const [tone, setTone] = useState('client');
  const [published, setPublished] = useState(false);
  const stages = [t('landing.story.v.drafter'), t('landing.story.v.factChecker'), t('landing.story.v.leadEditor')];
  const tones = [
    { id: 'client', label: t('landing.story.v.toneClient') },
    { id: 'exec', label: t('landing.story.v.toneExec') },
    { id: 'tech', label: t('landing.story.v.toneTech') },
  ];
  return (
    <div className={card}>
      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-800 dark:text-slate-100">
        <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        {t('landing.mockup.councilTitle')}
      </p>
      <ol className="mt-2 flex flex-wrap gap-1.5">
        {stages.map((s, i) => (
          <li key={s} {...enter(i * 320)}>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/30">
              <Check className="h-3 w-3" aria-hidden="true" /> {s}
            </span>
          </li>
        ))}
      </ol>
      <div role="radiogroup" aria-label={t('landing.mockup.stylePreset')} className="mt-3 flex flex-wrap gap-1.5" {...enter(1000)}>
        {tones.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={tone === o.id}
            onClick={() => setTone(o.id)}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
              tone === o.id ? 'bg-brand-600 text-white ring-brand-600' : 'bg-ink-50 text-ink-600 ring-ink-200 hover:bg-ink-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="mt-3" {...enter(1200)}>
        {published ? (
          <p className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30" role="status">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {t('landing.story.v.publishedToClient')}
          </p>
        ) : (
          <div className="flex flex-col gap-2 min-[380px]:flex-row min-[380px]:items-center">
            <span className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> {t('landing.mockup.heldAsDraft')}
            </span>
            <button
              type="button"
              onClick={() => setPublished(true)}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {t('landing.mockup.approvePublish')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function DevNoMeetingsVisual({ t }) {
  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-ink-900 p-3 shadow-sm" {...enter(0)}>
        <div className="mb-2 flex gap-1.5" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-rose-400" />
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
        </div>
        <p className={cn('text-white/90', mono)} dir="ltr">
          <span className="text-emerald-400">$</span> git push origin main
        </p>
        <p className={cn('text-white/50', mono)} dir="ltr">→ 3 commits · main</p>
      </div>
      <div className="flex items-center gap-2 px-1 text-xs font-semibold text-brand-700 dark:text-brand-300" {...enter(500)}>
        <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-500/20">
          <Webhook className="h-3.5 w-3.5 animate-pulse-subtle" aria-hidden="true" />
        </span>
        {t('landing.story.v.webhookReceived')}
      </div>
      <div className={card} {...enter(900)}>
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-600 dark:text-brand-300">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> {t('landing.story.v.briefQueued')}
        </p>
        <p className="mt-1.5 text-xs text-ink-600 dark:text-slate-300">{t('landing.story.v.keepCoding')}</p>
      </div>
    </div>
  );
}

function DevBoundariesVisual({ t }) {
  return (
    <div className="space-y-2.5">
      <div className={card} {...enter(0)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">{t('landing.story.v.clientRequest')} · #15</span>
          <Badge tone="sky" dot>{t('landing.story.v.inProgress')}</Badge>
        </div>
        <p className="mt-1.5 text-sm font-bold text-ink-900 dark:text-slate-100">{t('landing.story.v.d4Title')}</p>
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-ink-50 px-2.5 py-1 text-[11px] font-semibold text-ink-700 ring-1 ring-inset ring-ink-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700" {...enter(500)}>
          <Link2 className="h-3 w-3" aria-hidden="true" />
          {t('landing.story.v.linkedCommit', { sha: '#a4c91e' })}
        </p>
      </div>
      <p className="flex items-center gap-1.5 px-1 text-xs font-medium text-emerald-700 dark:text-emerald-300" {...enter(900)}>
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t('landing.story.v.noIssues')}
      </p>
    </div>
  );
}

const VISUALS = {
  owner: [OwnerJargonVisual, OwnerTruthVisual, OwnerSignOffVisual, OwnerProgressVisual],
  dev: [DevInvisibleWorkVisual, DevCouncilVisual, DevNoMeetingsVisual, DevBoundariesVisual],
};

/**
 * Hero story stage: two perspectives (owner / developer) × 4 beats. Auto-advances every 5.5s; the timer is the
 * CSS progress animation itself (`animationend` → next beat), so pausing is just `animation-play-state`.
 * Pauses on hover, keyboard focus, when scrolled out of view, after any manual step, and with the Pause button.
 * With prefers-reduced-motion the animation is off, so nothing auto-advances.
 */
export function DualStoryStage() {
  const { t, lang } = useLanguage();
  const [perspective, setPerspective] = useState('owner');
  const [beat, setBeat] = useState(0);
  const [reducedMotion] = useState(() => prefersReducedMotion());
  const [userPaused, setUserPaused] = useState(reducedMotion);
  const [hovering, setHovering] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [stageRef, visible] = useInView({ threshold: 0.25, once: false, rootMargin: '0px' });

  const p = PERSPECTIVES.find((x) => x.id === perspective);
  const running = !userPaused && !hovering && !focusWithin && visible;

  // Reduced motion turns the CSS timer off, so an explicit Play falls back to a plain timeout.
  useEffect(() => {
    if (!reducedMotion || !running) return undefined;
    const id = setTimeout(() => setBeat((b) => (b + 1) % BEATS), BEAT_MS);
    return () => clearTimeout(id);
  }, [reducedMotion, running, beat, perspective]);
  const Visual = VISUALS[perspective][beat];
  const beatTitle = (i) => t(`landing.story.${p.prefix}${i + 1}Title`);

  const goTo = (i) => {
    setBeat(((i % BEATS) + BEATS) % BEATS);
    setUserPaused(true);
  };
  const switchPerspective = (id) => {
    if (id === perspective) return;
    setPerspective(id);
    setBeat(0);
  };

  return (
    <div
      ref={stageRef}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocusWithin(false);
      }}
      className="rounded-[2rem] bg-white/80 p-3 shadow-elevated ring-1 ring-ink-200/80 backdrop-blur sm:p-5 dark:bg-slate-900/80 dark:ring-slate-800"
    >
      {/* Perspective toggle */}
      <div role="tablist" aria-label={t('landing.story.toggleLabel')} className="grid grid-cols-2 gap-1.5 rounded-2xl bg-ink-100 p-1.5 dark:bg-slate-800">
        {PERSPECTIVES.map((opt) => {
          const active = opt.id === perspective;
          return (
            <button
              key={opt.id}
              id={`story-tab-${opt.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="story-panel"
              onClick={() => switchPerspective(opt.id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  const other = PERSPECTIVES.find((x) => x.id !== opt.id);
                  switchPerspective(other.id);
                  document.getElementById(`story-tab-${other.id}`)?.focus();
                }
              }}
              tabIndex={active ? 0 : -1}
              className={cn(
                'flex min-h-[3.5rem] flex-col items-center justify-center rounded-xl px-2 py-2 text-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:flex-row sm:gap-2.5 sm:text-start',
                active
                  ? 'bg-white text-ink-900 shadow-sm ring-1 ring-ink-200/80 dark:bg-slate-900 dark:text-white dark:ring-slate-700'
                  : 'text-ink-600 hover:bg-white/60 hover:text-ink-900 active:scale-[0.98] dark:text-slate-300 dark:hover:bg-slate-900/50',
              )}
            >
              <span className="text-xl leading-none sm:text-2xl" aria-hidden="true">{opt.emoji}</span>
              <span className="mt-1 sm:mt-0">
                <span className="block text-xs font-bold sm:text-sm">{t(opt.labelKey)}</span>
                <span className="hidden text-[11px] font-medium text-ink-500 sm:block dark:text-slate-400">{t(opt.subKey)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div id="story-panel" role="tabpanel" aria-labelledby={`story-tab-${perspective}`} className="mt-4">
        <p className="px-1 text-sm italic leading-relaxed text-ink-600 dark:text-slate-300">{t(p.introKey)}</p>

        {/* Progress: done segments full, current one fills over 5.5s (this animation is the auto-advance timer). */}
        <div className="mt-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
          {Array.from({ length: BEATS }, (_, i) => (
            <div
              key={i}
              className={cn(
                'h-1.5 overflow-hidden rounded-full',
                i === beat ? 'bg-brand-200 dark:bg-brand-900/70' : 'bg-ink-200/80 dark:bg-slate-700',
              )}
            >
              {i < beat && <div className="h-full w-full rounded-full bg-brand-600 dark:bg-brand-400" />}
              {i === beat && (
                <div
                  key={`${perspective}-${beat}`}
                  className="animate-progress-fill h-full w-full origin-left rounded-full bg-brand-600 motion-reduce:scale-x-100 rtl:origin-right dark:bg-brand-400"
                  style={{ animationDuration: `${BEAT_MS}ms`, animationTimingFunction: 'linear', animationPlayState: running ? 'running' : 'paused' }}
                  onAnimationEnd={() => setBeat((b) => (b + 1) % BEATS)}
                />
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 md:items-center">
          {/* Narrative */}
          <div key={`n-${perspective}-${beat}`} className="animate-story-enter px-1" aria-live={running ? 'off' : 'polite'}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              {t('landing.story.beatOf', { n: beat + 1, total: BEATS })}
            </p>
            <h3 className="mt-1 font-display text-xl font-bold leading-snug text-ink-950 sm:text-2xl dark:text-white">{beatTitle(beat)}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-600 sm:text-[15px] dark:text-slate-300">
              {t(`landing.story.${p.prefix}${beat + 1}Body`)}
            </p>
          </div>
          {/* Live visual */}
          <div key={`v-${perspective}-${beat}`} className="rounded-3xl bg-ink-50/90 p-3 ring-1 ring-inset ring-ink-200/70 sm:p-4 dark:bg-slate-950/60 dark:ring-slate-800">
            <Visual t={t} lang={lang} />
          </div>
        </div>

        {/* Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ink-200/70 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goTo(beat - 1)}
              aria-label={t('landing.story.prev')}
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-600 ring-1 ring-inset ring-ink-200 transition hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
            <ol className="flex items-center gap-1.5">
              {Array.from({ length: BEATS }, (_, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={i === beat ? 'step' : undefined}
                    aria-label={t('landing.story.stepLabel', { n: i + 1, title: beatTitle(i) })}
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                      i === beat
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'bg-ink-100 text-ink-600 hover:bg-ink-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                    )}
                  >
                    {i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => goTo(beat + 1)}
              aria-label={t('landing.story.next')}
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-600 ring-1 ring-inset ring-ink-200 transition hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              // An explicit Play overrides the hover/focus pause (the pointer and focus are still on the stage).
              if (userPaused) {
                setHovering(false);
                setFocusWithin(false);
              }
              setUserPaused((v) => !v);
            }}
            aria-pressed={userPaused}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-ink-600 ring-1 ring-inset ring-ink-200 transition hover:bg-ink-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
          >
            {userPaused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
            {userPaused ? t('landing.story.play') : t('landing.story.pause')}
          </button>
        </div>
      </div>
    </div>
  );
}
