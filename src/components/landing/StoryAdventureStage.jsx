import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { prefersReducedMotion } from '@/hooks/useInView';
import { playActionClick, playBubblePop, playSuccessChime, setStoryAudioEnabled } from '@/lib/storyAudio';
import {
  SceneDefs,
  MayaCafeScene,
  MayaPhoneCloseScene,
  MayaPickupScene,
  MayaRoadmapScene,
  AlexStudioScene,
  AlexCouncilCloseScene,
  AlexServerScene,
  AlexSplitFinaleScene,
} from '@/components/landing/comic/AnimeComicScenes';
import { m2Phone, m3Cards, m4Board, m4Bar, m4Digest, d2Screen, d4Banner } from '@/components/landing/comic/comicLayout';
import { cn } from '@/lib/utils';

const SCENE_COUNT = 4;
const DESKTOP_MIN = 768;
const PAD = 16;
const HUD_H = 64;
const INK = '#1b1530';

// World lighting is fixed (golden-hour café / midnight studio) regardless of the page theme.
const STORIES = {
  owner: { name: 'Maya', emoji: '☕', prefix: 'o', roleKey: 'landing.scene.roleOwner', next: 'dev', endKey: 'landing.scene.playAlex', bg: '#efc68f' },
  dev: { name: 'Alex', emoji: '💻', prefix: 'd', roleKey: 'landing.scene.roleDev', next: 'owner', endKey: 'landing.scene.replayMaya', bg: '#141a33' },
};

/**
 * The 8 panels of the storyboard, 1-for-1.
 * - `mode`: 'act' (thought → action → speech → next), 'bridge' (thought → action → next scene, which reveals the
 *   result) or 'reveal' (opens on the speech bubble).
 * - `focus`: world box [x0, y0, x1, y1] (faces + focal props) the camera always keeps whole and unobstructed.
 * - `minH`: fewest world units visible vertically (keeps wide shots wide on big screens).
 * - `anchor`: world point the bubble tail points at (the speaker's head).
 */
const SCENES = {
  owner: [
    { Comp: MayaCafeScene, mode: 'bridge', shot: 'landing.scene.shotWide', focus: [180, 118, 670, 400], minH: 430, anchor: [420, 140] },
    { Comp: MayaPhoneCloseScene, mode: 'reveal', shot: 'landing.scene.shotDramatic', focus: [128, 0, 690, 450], minH: 300, anchor: [548, 20] },
    { Comp: MayaPickupScene, mode: 'act', shot: 'landing.scene.shotMid', focus: [150, 50, 724, 450], minH: 330, anchor: [290, 70] },
    { Comp: MayaRoadmapScene, mode: 'act', shot: 'landing.scene.shotWideBoard', focus: [96, 28, 690, 450], minH: 380, anchor: [566, 80] },
  ],
  dev: [
    { Comp: AlexStudioScene, mode: 'bridge', shot: 'landing.scene.shotWide', focus: [210, 118, 800, 400], minH: 430, anchor: [312, 160] },
    { Comp: AlexCouncilCloseScene, mode: 'reveal', shot: 'landing.scene.shotOts', focus: [64, 22, 724, 450], minH: 300, anchor: [650, 20] },
    { Comp: AlexServerScene, mode: 'act', shot: 'landing.scene.shotAngle', focus: [150, 10, 808, 462], minH: 330, anchor: [300, 30] },
    { Comp: AlexSplitFinaleScene, mode: 'reveal', shot: 'landing.scene.shotSplit', focus: [80, 30, 720, 450], minH: 360, anchor: [588, 60] },
  ],
};

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const startPhase = (story, scene) => (SCENES[story][scene].mode === 'reveal' ? 'done' : 'thought');

/**
 * Cutscene camera: uniform scale (the SVG viewBox always has the element's own aspect ratio, so nothing is ever
 * stretched), fitting the focus box whole into the free rectangle `R` (px) left by the bubble and the button.
 */
function makeCamera(W, H, R, focus, minH) {
  const [fx0, fy0, fx1, fy1] = focus;
  const fw = fx1 - fx0;
  const fh = fy1 - fy0;
  if (!W || !H || R.w <= 0 || R.h <= 0) return null;
  const s = Math.min(R.w / fw, R.h / fh, H / minH);
  const vx = fx0 - (R.x + (R.w - fw * s) / 2) / s;
  const vy = fy0 - (R.y + (R.h - fh * s) / 2) / s;
  return { s, vx, vy, vw: W / s, vh: H / s, x: (X) => (X - vx) * s, y: (Y) => (Y - vy) * s };
}

/** Renders `code` segments (between backticks) as LTR monospace inside any-direction text. */
function RichText({ text }) {
  return String(text)
    .split('`')
    .map((part, i) =>
      i % 2 ? (
        <code key={i} dir="ltr" className="rounded-md bg-slate-100 px-1 font-mono text-[0.9em] text-slate-800">
          {part}
        </code>
      ) : (
        <span key={i}>{part}</span>
      ),
    );
}

function Chip({ tone = 'green', className, style, children }) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
    amber: 'bg-amber-50 text-amber-800 ring-amber-300',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset', tones[tone], className)} style={style}>
      {children}
    </span>
  );
}

const COUNCIL_AGENTS = ['landing.scene.fxDrafter', 'landing.scene.fxFactChecker', 'landing.scene.fxLeadEditor'];
const CARD_KEYS = ['landing.scene.o3PillApprove', 'landing.scene.o3PillTip'];

/** Readable text drawn onto the scene's props (phone, action cards, roadmap, council monitor, finale banner). */
function SceneText({ id, done, cam, t, textDir }) {
  const { s } = cam;
  const fs = (k, lo, hi) => clamp(s * k, lo, hi);
  const box = (r) => ({ left: cam.x(r.x), top: cam.y(r.y), width: r.w * s, height: r.h * s });

  if (id === 'owner-1') {
    const p = m2Phone;
    const sc = p.screen;
    return (
      <div
        className="absolute overflow-hidden font-semibold leading-snug text-slate-800"
        style={{
          ...box(sc),
          padding: `${clamp(14 * s, 8, 18)}px ${clamp(10 * s, 6, 14)}px`,
          fontSize: fs(15, 10, 17),
          transform: `rotate(${p.rot}deg)`,
          transformOrigin: `${(p.x + p.w / 2 - sc.x) * s}px ${(p.y + p.h / 2 - sc.y) * s}px`,
        }}
        dir={textDir}
      >
        <p className="font-extrabold text-blue-700" style={{ fontSize: '1.15em' }}>
          DevBrief:
        </p>
        <p className="mt-1">{t('landing.scene.o2Phone')}</p>
      </div>
    );
  }
  if (id === 'owner-2') {
    return m3Cards.map((r, i) => (
      <div key={r.y} className="absolute" style={{ left: cam.x(r.x), top: cam.y(r.y), width: r.w * s }} dir={textDir}>
        <div
          className={cn(
            'comic-float flex items-center gap-2 rounded-2xl px-3 py-2 font-semibold leading-tight shadow-lg ring-1 backdrop-blur',
            done ? 'bg-emerald-50/95 text-emerald-900 ring-emerald-300 shadow-emerald-500/30' : 'bg-white/95 text-slate-800 ring-amber-200 shadow-amber-500/25',
          )}
          style={{ fontSize: fs(15, 10.5, 15.5), minHeight: r.h * s, animationDelay: `${i * -1.4}s` }}
        >
          <span
            aria-hidden="true"
            className={cn('flex shrink-0 items-center justify-center rounded-full text-white', done ? 'bg-emerald-500' : 'bg-amber-400')}
            style={{ width: '1.5em', height: '1.5em', fontSize: '0.85em' }}
          >
            {done ? '✓' : '✦'}
          </span>
          <span>{t(CARD_KEYS[i])}</span>
        </div>
      </div>
    ));
  }
  if (id === 'owner-3') {
    const b = m4Board;
    const d = m4Digest;
    return (
      <div dir={textDir}>
        <p className="absolute flex items-center justify-center font-extrabold tracking-tight text-slate-800" style={{ ...box({ x: b.x + 10, y: b.y + 12, w: b.w - 20, h: 34 }), fontSize: fs(24, 12, 24) }}>
          {t('landing.scene.o4Roadmap')}
        </p>
        <p
          className={cn('absolute flex items-end font-bold leading-tight', done ? 'text-emerald-700' : 'text-slate-700')}
          style={{ ...box({ x: m4Bar.x, y: m4Bar.y - 46, w: m4Bar.w, h: 42 }), fontSize: fs(15, 9.5, 15) }}
        >
          {t('landing.scene.fxMilestone', { pct: 85 })}
        </p>
        <p
          className="absolute flex items-center justify-center text-center font-bold leading-none text-slate-700"
          style={{ ...box({ x: d.x, y: d.y, w: d.w, h: 30 }), fontSize: fs(12, 8.5, 13), transform: 'rotate(4deg)' }}
        >
          {t('landing.scene.o4Digest')}
        </p>
      </div>
    );
  }
  if (id === 'dev-1') {
    const sc = d2Screen;
    return (
      <div
        className="absolute flex flex-col justify-center gap-[0.55em] overflow-hidden text-slate-800"
        style={{ ...box({ x: sc.x, y: sc.y + 22, w: sc.w, h: sc.h - 22 }), padding: `${clamp(8 * s, 4, 12)}px ${clamp(16 * s, 8, 18)}px`, fontSize: fs(16, 9.5, 17) }}
        dir={textDir}
      >
        <p className="font-extrabold" style={{ fontSize: '1.1em' }}>
          {t('landing.scene.fxCouncil')}:
        </p>
        <div className="flex flex-wrap gap-[0.4em]">
          {COUNCIL_AGENTS.map((k, i) => (
            <Chip key={k} className="comic-pop" style={{ animationDelay: `${i * 140}ms` }}>
              {t(k)} ✓
            </Chip>
          ))}
        </div>
        <p className="flex flex-wrap items-center gap-[0.4em]">
          <Chip tone="amber" className="comic-held">
            {t('landing.scene.fxHeld')}
          </Chip>
          <span aria-hidden="true" className="inline-block rtl:-scale-x-100">
            →
          </span>
          <Chip className="comic-pop" style={{ animationDelay: '1.1s' }}>
            ✓ {t('landing.scene.fxPublished')}
          </Chip>
        </p>
        <p className="font-medium leading-snug">{t('landing.scene.fxSummary')}</p>
      </div>
    );
  }
  if (id === 'dev-3') {
    return (
      <p
        className="comic-pop absolute flex items-center justify-center px-3 text-center font-extrabold leading-tight"
        style={{ ...box(d4Banner), fontSize: fs(18, 11.5, 19), color: INK, animationDelay: '250ms' }}
        dir={textDir}
      >
        {t('landing.scene.d4Bridge')}
      </p>
    );
  }
  return null;
}

/** Comic bubble tail: `side` 'bottom' (mobile, points down at the speaker) or 'left' (desktop, points at the art). */
function Tail({ kind, side, offset }) {
  if (kind === 'thought') {
    const dot = (size) => <span className="block rounded-full border-2 bg-white" style={{ width: size, height: size, borderColor: INK }} />;
    return side === 'left' ? (
      <span className="absolute -left-9 top-1/2 flex -translate-y-1/2 items-center gap-1" aria-hidden="true">
        {dot(9)}
        {dot(14)}
      </span>
    ) : (
      <span className="absolute -bottom-8 flex flex-col items-center gap-1" style={{ left: offset }} aria-hidden="true">
        {dot(13)}
        {dot(8)}
      </span>
    );
  }
  return side === 'left' ? (
    <svg className="absolute -left-[17px] top-1/2 -translate-y-1/2" width="19" height="26" viewBox="0 0 19 26" aria-hidden="true">
      <path d="M19,1 L1,13 L19,25" fill="#fff" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="16.5" y="2.5" width="3" height="21" fill="#fff" />
    </svg>
  ) : (
    <svg className="absolute -bottom-[17px]" style={{ left: offset }} width="28" height="19" viewBox="0 0 28 19" aria-hidden="true">
      <path d="M1,0 L10,18 L27,0" fill="#fff" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="2.5" y="-1" width="23" height="3.5" fill="#fff" />
    </svg>
  );
}

function ComicBubble({ kind, label, text, lang, side, tailOffset }) {
  const speech = kind === 'speech';
  return (
    <div className="comic-pop relative rounded-[1.6rem] border-[2.5px] bg-white px-4 py-3 shadow-[0_6px_0_rgba(27,21,48,.16)]" style={{ borderColor: INK, color: INK }}>
      <Tail kind={kind} side={side} offset={tailOffset} />
      <div dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
          <span aria-hidden="true">{speech ? '💬' : '💭'}</span>
          {label}
        </p>
        <p className="mt-1 text-[14px] font-semibold leading-snug sm:text-[15px] sm:leading-relaxed">
          <RichText text={text} />
        </p>
      </div>
    </div>
  );
}

/**
 * Smooth anime comic story (8-panel storyboard), 100% manual click-through. One full-width edge-to-edge stage on
 * every screen: minimal HUD (story switcher + sound), one comic bubble and one action button inside the scene.
 */
export function StoryAdventureStage() {
  const { t, lang } = useLanguage();
  const [story, setStory] = useState('owner');
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState('thought'); // thought → working → done
  const [sound, setSound] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0, top: 0, bottom: 0 });
  const stageRef = useRef(null);
  const topRef = useRef(null);
  const bottomRef = useRef(null);
  const timer = useRef(null);
  const desktop = size.w >= DESKTOP_MIN;

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const top = topRef.current ? topRef.current.getBoundingClientRect().bottom - r.top : 0;
      const bottom = bottomRef.current ? bottomRef.current.getBoundingClientRect().top - r.top : r.height;
      setSize((prev) => (prev.w === r.width && prev.h === r.height && prev.top === top && prev.bottom === bottom ? prev : { w: r.width, h: r.height, top, bottom }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (topRef.current) ro.observe(topRef.current);
    if (bottomRef.current) ro.observe(bottomRef.current);
    measure();
    return () => ro.disconnect();
  }, [story, scene, phase, lang, desktop]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const cfg = STORIES[story];
  const sceneDef = SCENES[story][scene];
  const SceneArt = sceneDef.Comp;
  const panelW = desktop ? clamp(size.w * 0.34, 300, 420) : 0;
  const R = desktop
    ? { x: PAD, y: HUD_H, w: size.w - panelW - PAD * 3, h: size.h - HUD_H - PAD }
    : { x: 8, y: size.top + 22, w: size.w - 16, h: Math.max(140, size.bottom - size.top - 34) };
  const cam = makeCamera(size.w, size.h, R, sceneDef.focus, sceneDef.minH);
  const done = phase === 'done';
  const fxId = `${story}-${scene}`;
  const textDir = lang === 'ar' ? 'rtl' : 'ltr';
  const keyBase = `landing.scene.${cfg.prefix}${scene + 1}`;
  const bubbleKind = done ? 'speech' : 'thought';
  const bubbleText = t(`${keyBase}${done ? 'Speech' : 'Thought'}`);
  const speaker = sceneDef.both ? t('landing.scene.bothNames') : cfg.name;
  const bubbleLabel = sceneDef.both ? t('landing.scene.sayBoth', { name: speaker }) : t(done ? 'landing.scene.says' : 'landing.scene.thinks', { name: speaker });
  const caption = t('landing.scene.caption', { n: scene + 1, shot: t(sceneDef.shot), title: t(`${keyBase}Title`) });
  const last = scene === SCENE_COUNT - 1;
  // Bubble sits 12px in from the stage edge on mobile; aim the tail at the speaker's head.
  const tailOffset = cam ? clamp(cam.x(sceneDef.anchor[0]) - 12 - 14, 18, size.w - 24 - 44) : 24;

  const goTo = (nextStory, nextScene) => {
    clearTimeout(timer.current);
    setStory(nextStory);
    setScene(nextScene);
    setPhase(startPhase(nextStory, nextScene));
    playBubblePop();
  };

  const act = () => {
    if (phase !== 'thought') return;
    playActionClick();
    const finish = () => {
      if (sceneDef.mode === 'bridge') goTo(story, scene + 1);
      else setPhase('done');
      playSuccessChime();
    };
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    setPhase('working');
    timer.current = setTimeout(finish, 750);
  };

  const advance = () => (last ? goTo(cfg.next, 0) : goTo(story, scene + 1));

  const toggleSound = () => {
    const next = !sound;
    setStoryAudioEnabled(next);
    setSound(next);
    if (next) playBubblePop();
  };

  const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent';

  const hud = (
    <div className="flex items-start justify-between gap-2">
      <div role="tablist" aria-label={t('landing.scene.storyLabel')} className="flex gap-0.5 rounded-full bg-white/90 p-1 shadow-lg ring-1 ring-black/10 backdrop-blur">
        {Object.entries(STORIES).map(([id, s]) => {
          const active = id === story;
          return (
            <button
              key={id}
              id={`px-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => id !== story && goTo(id, 0)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  goTo(s.next, 0);
                  document.getElementById(`px-tab-${s.next}`)?.focus();
                }
              }}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold transition-colors sm:text-sm',
                focusRing,
                active ? 'text-white shadow' : 'text-slate-600 hover:bg-slate-100',
              )}
              style={active ? { backgroundColor: INK } : undefined}
            >
              <span aria-hidden="true">{s.emoji}</span>
              <span>
                {s.name} · {t(s.roleKey)}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={toggleSound}
        aria-pressed={sound}
        aria-label={t('landing.scene.sound')}
        title={t('landing.scene.sound')}
        className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/90 text-base shadow-lg ring-1 ring-black/10 backdrop-blur transition hover:bg-white', focusRing)}
      >
        <span aria-hidden="true">{sound ? '🔊' : '🔇'}</span>
      </button>
    </div>
  );

  const actionButton = (
    <button
      type="button"
      onClick={done ? advance : act}
      disabled={phase === 'working'}
      className={cn(
        'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold text-white shadow-[0_10px_30px_-8px_rgba(27,21,48,.65)] ring-1 ring-white/15 transition hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-wait sm:text-base',
        focusRing,
      )}
      style={{ backgroundColor: INK }}
    >
      {phase === 'thought' && (
        <>
          <span aria-hidden="true" className="inline-block text-amber-300 rtl:-scale-x-100">
            ▶
          </span>
          <span>{t(`${keyBase}Action`)}</span>
        </>
      )}
      {phase === 'working' && <span className="animate-pulse">{t('landing.scene.working')}</span>}
      {done && (
        <>
          <span>{last ? t(cfg.endKey) : t('landing.scene.next')}</span>
          <span aria-hidden="true" className={cn('inline-block text-amber-300', !(last && story === 'dev') && 'rtl:-scale-x-100')}>
            {last && story === 'dev' ? '↺' : '→'}
          </span>
        </>
      )}
    </button>
  );

  const bubble = (
    <ComicBubble
      key={`${fxId}-${bubbleKind}-${lang}`}
      kind={bubbleKind}
      label={bubbleLabel}
      text={bubbleText}
      lang={lang}
      side={desktop ? 'left' : 'bottom'}
      tailOffset={tailOffset}
    />
  );

  return (
    <section
      ref={stageRef}
      aria-roledescription={t('landing.scene.roleDescription')}
      aria-label={t('landing.scene.stageLabel', { name: cfg.name })}
      className="relative h-[600px] w-full select-none overflow-hidden md:h-[500px] lg:h-[540px]"
      style={{ backgroundColor: cfg.bg }}
    >
      {/* Comic art (never mirrored in RTL: it's an illustration; lighting is fixed per world) */}
      {cam && (
        <svg viewBox={`${cam.vx} ${cam.vy} ${cam.vw} ${cam.vh}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full" aria-hidden="true" dir="ltr">
          <SceneDefs />
          <g key={fxId} className="comic-scene-in">
            <SceneArt mood={done ? 'speech' : 'thought'} done={done} working={phase === 'working'} />
          </g>
        </svg>
      )}
      {cam && (
        <div className="pointer-events-none absolute inset-0" dir="ltr">
          <SceneText key={fxId} id={fxId} done={done} cam={cam} t={t} textDir={textDir} />
        </div>
      )}

      <div className="absolute inset-x-0 top-0" style={{ padding: desktop ? PAD : 10 }}>
        {hud}
      </div>

      {desktop ? (
        <div className="absolute flex flex-col justify-center gap-5" style={{ right: PAD, top: HUD_H, bottom: PAD, width: panelW }}>
          {bubble}
          {actionButton}
        </div>
      ) : (
        <>
          <div ref={topRef} className="absolute inset-x-3" style={{ top: HUD_H - 2 }}>
            {bubble}
          </div>
          <div ref={bottomRef} className="absolute inset-x-3 bottom-3">
            {actionButton}
          </div>
        </>
      )}

      <p className="sr-only" aria-live="polite">
        {`${caption}. ${bubbleLabel}: ${bubbleText.replaceAll('`', '')}`}
      </p>
    </section>
  );
}
