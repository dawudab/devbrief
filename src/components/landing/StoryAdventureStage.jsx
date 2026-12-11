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
} from '@/components/landing/pixel/AnimePixelScenes';
import { WORLD_H, heroPhone, actionPills, roadmapBoard, digestCard, councilMonitor, finaleBanner } from '@/components/landing/pixel/sceneLayout';
import { cn } from '@/lib/utils';

const SCENE_COUNT = 4;
const DESKTOP_MIN = 768;
const PAD = 16;

// World lighting is fixed (golden-hour café / midnight studio) regardless of the page theme.
const STORIES = {
  owner: { name: 'Maya', emoji: '☕', prefix: 'o', roleKey: 'landing.scene.roleOwner', next: 'dev', endKey: 'landing.scene.playAlex', bg: '#c06d40' },
  dev: { name: 'Alex', emoji: '💻', prefix: 'd', roleKey: 'landing.scene.roleDev', next: 'owner', endKey: 'landing.scene.replayMaya', bg: '#1b1838' },
};

/**
 * Per-scene art and flow, following the 8-panel storyboard.
 * - `mode`: 'act' (thought → action → speech → next), 'bridge' (thought → action → straight into the next scene, which
 *   reveals the result) or 'reveal' (opens on the speech bubble; just "Next Scene").
 * - `focus`: world-unit span [x0, x1] (character + key prop) the camera always keeps fully in frame.
 * - `anchor`: x the dialogue tail points at (the speaking character).
 */
const SCENES = {
  owner: [
    { Comp: MayaCafeScene, mode: 'bridge', shot: 'landing.scene.shotWide', focus: [66, 330], anchor: 196 },
    { Comp: MayaPhoneCloseScene, mode: 'reveal', shot: 'landing.scene.shotDramatic', focus: [104, 342], anchor: 262 },
    { Comp: MayaPickupScene, mode: 'act', shot: 'landing.scene.shotMid', focus: [70, 350], anchor: 140 },
    { Comp: MayaRoadmapScene, mode: 'act', shot: 'landing.scene.shotWideBoard', focus: [62, 362], anchor: 128 },
  ],
  dev: [
    { Comp: AlexStudioScene, mode: 'bridge', shot: 'landing.scene.shotWide', focus: [96, 332], anchor: 150 },
    { Comp: AlexCouncilCloseScene, mode: 'reveal', shot: 'landing.scene.shotOts', focus: [56, 370], anchor: 290 },
    { Comp: AlexServerScene, mode: 'act', shot: 'landing.scene.shotAngle', focus: [70, 362], anchor: 150 },
    { Comp: AlexSplitFinaleScene, mode: 'reveal', shot: 'landing.scene.shotSplit', focus: [54, 370], anchor: 212, both: true },
  ],
};

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const startPhase = (story, scene) => (SCENES[story][scene].mode === 'reveal' ? 'done' : 'thought');

/**
 * Cutscene camera. Uniform scale only (the SVG viewBox always has the element's exact aspect ratio), bottom-anchored
 * at the world floor (y = 160), zoomed so the focus span fits:
 * - desktop: the focus span is centred in the area left of the dialogue column;
 * - mobile: the focus span is centred in the full-width 240px art strip.
 */
function makeCamera({ w, h }, focus, desktop) {
  const [fx0, fx1] = focus;
  const fw = fx1 - fx0;
  if (!w || !h) return { s: 1, x0: 0, y0: 0, vw: 1, vh: 1, panelW: 0, x: (x) => x, y: (y) => y };
  let s;
  let x0;
  let panelW = 0;
  if (desktop) {
    panelW = clamp(w * 0.36, 300, 440);
    const avail = w - panelW - PAD * 3;
    s = Math.min(h / WORLD_H, avail / fw);
    x0 = fx0 - (PAD + (avail - fw * s) / 2) / s;
  } else {
    s = Math.min(h / WORLD_H, w / (fw + 8));
    x0 = (fx0 + fx1) / 2 - w / s / 2;
  }
  const vw = w / s;
  const vh = h / s;
  const y0 = WORLD_H - vh;
  return { s, x0, y0, vw, vh, panelW, x: (x) => (x - x0) * s, y: (y) => (y - y0) * s };
}

/** Renders `code` segments (between backticks) as LTR monospace inside any-direction text. */
function RichText({ text }) {
  return String(text)
    .split('`')
    .map((part, i) =>
      i % 2 ? (
        <code key={i} dir="ltr" className="rounded-sm bg-ink-900/10 px-1 font-mono text-[0.92em] dark:bg-white/10">
          {part}
        </code>
      ) : (
        <span key={i}>{part}</span>
      ),
    );
}

const CHIP_TONES = {
  green: { '--pf': '#dcfce7', '--pb': '#166534' },
  amber: { '--pf': '#fef3c7', '--pb': '#92400e' },
  blue: { '--pf': '#dbeafe', '--pb': '#1e40af' },
};

function PixelChip({ tone = 'green', className, style, children }) {
  return (
    <span
      className={cn('pixel-box inline-flex items-center gap-1 px-2 py-1 font-semibold text-ink-900', className)}
      style={{ ...CHIP_TONES[tone], '--px': '2px', ...style }}
    >
      {children}
    </span>
  );
}

/** The Held-as-Draft → Published flip shared by both overlay modes. */
function CouncilStatus({ t }) {
  return (
    <p className="flex flex-wrap items-center gap-1.5">
      <PixelChip tone="amber" className="flip-held">
        [ {t('landing.scene.fxHeld')} ]
      </PixelChip>
      <span aria-hidden="true" className="inline-block rtl:-scale-x-100">
        →
      </span>
      <PixelChip className="pixel-bubble-pop" style={{ animationDelay: '900ms' }}>
        [ ✓ {t('landing.scene.fxPublished')} ]
      </PixelChip>
    </p>
  );
}

const COUNCIL_AGENTS = ['landing.scene.fxDrafter', 'landing.scene.fxFactChecker', 'landing.scene.fxLeadEditor'];
const PILL_KEYS = ['landing.scene.o3PillApprove', 'landing.scene.o3PillTip'];

/** Readable labels drawn directly onto the scene's props (wide screens, where props are big enough). */
function SceneFxOnArt({ id, done, cam, t, textDir }) {
  const { s } = cam;
  const fs = (k, lo, hi) => clamp(s * k, lo, hi);
  const box = (r) => ({ left: cam.x(r.x), top: cam.y(r.y), width: r.w * s, height: r.h * s });

  if (id === 'owner-1') {
    return (
      <div
        className="absolute overflow-hidden bg-[#eef7ff] font-semibold leading-snug text-slate-800"
        style={{ ...box(heroPhone.screen), padding: `${4 * s}px ${3 * s}px`, fontSize: fs(4, 11, 16) }}
        dir={textDir}
      >
        <p className="font-extrabold text-blue-700">DevBrief:</p>
        <p className="mt-1">{t('landing.scene.o2Phone')}</p>
      </div>
    );
  }
  if (id === 'owner-2') {
    return actionPills.map((r, i) => (
      <div key={r.y} className="absolute flex items-center" style={{ left: cam.x(r.x), top: cam.y(r.y), height: r.h * s, fontSize: fs(r.h * 0.4, 11, 16) }} dir={textDir}>
        <PixelChip
          tone={done ? 'green' : 'amber'}
          className={cn('pill-glow h-full whitespace-nowrap', done && 'pixel-bubble-pop')}
          style={{ minWidth: r.w * s, animationDelay: `${i * 160}ms` }}
        >
          <span aria-hidden="true">{done ? '✓' : '✨'}</span> [ {t(PILL_KEYS[i])} ]
        </PixelChip>
      </div>
    ));
  }
  if (id === 'owner-3') {
    const b = roadmapBoard;
    return (
      <div dir={textDir}>
        <p
          className="absolute flex items-center justify-center font-extrabold uppercase tracking-wider text-white"
          style={{ ...box({ x: b.x + 6, y: b.y + 6, w: b.w - 12, h: 13 }), fontSize: fs(3.6, 11, 16) }}
        >
          {t('landing.scene.o4Roadmap')}
        </p>
        <p
          className={cn('absolute flex items-center bg-[#fbf5e6] font-bold', done ? 'text-emerald-800' : 'text-slate-700')}
          style={{ ...box({ x: b.x + 9, y: b.y + 21, w: b.w - 18, h: 12 }), fontSize: fs(3.1, 10, 14) }}
        >
          {t('landing.scene.fxMilestone', { pct: 85 })}
        </p>
        <p
          className="absolute flex items-center justify-center text-center font-bold leading-tight text-slate-700"
          style={{ ...box({ x: digestCard.x + 1, y: digestCard.y + 1, w: digestCard.w - 2, h: 13 }), fontSize: fs(2.6, 9, 12) }}
        >
          {t('landing.scene.o4Digest')}
        </p>
      </div>
    );
  }
  if (id === 'dev-1') {
    const sc = councilMonitor.screen;
    return (
      <div
        className="absolute space-y-2 overflow-hidden bg-[#e8f1ff] text-slate-800"
        style={{ ...box({ x: sc.x, y: sc.y + 8, w: sc.w, h: sc.h - 8 }), padding: `${3 * s}px ${5 * s}px`, fontSize: fs(4.2, 11, 17) }}
        dir={textDir}
      >
        <p className="font-extrabold" style={{ fontSize: '1.12em' }}>
          {t('landing.scene.fxCouncil')}:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {COUNCIL_AGENTS.map((k, i) => (
            <PixelChip key={k} className="pixel-bubble-pop" style={{ animationDelay: `${i * 140}ms` }}>
              {t(k)} ✓
            </PixelChip>
          ))}
        </div>
        <CouncilStatus t={t} />
        <p className="font-medium leading-snug">{t('landing.scene.fxSummary')}</p>
      </div>
    );
  }
  if (id === 'dev-3') {
    return (
      <p
        className="pixel-bubble-pop absolute flex items-center justify-center bg-[#fffaf0] px-2 text-center font-bold leading-tight text-ink-900"
        style={{ ...box({ x: finaleBanner.x + 1, y: finaleBanner.y + 1, w: finaleBanner.w - 2, h: finaleBanner.h - 2 }), fontSize: fs(3.4, 11, 15), animationDelay: '300ms' }}
        dir={textDir}
      >
        {t('landing.scene.d4Bridge')}
      </p>
    );
  }
  return null;
}

/** The same scene information as a compact card in the dialogue box (phones / narrow tablets): never on the artwork. */
function SceneFxCard({ id, done, t }) {
  const card = 'pixel-box mt-3 space-y-2 px-3 py-2.5 text-[13px] text-ink-900 dark:text-slate-100';
  if (id === 'owner-1') {
    return (
      <div className={card} style={{ '--pf': '#eef7ff', '--px': '2px' }}>
        <p className="font-extrabold text-blue-700">📱 DevBrief:</p>
        <p className="font-semibold leading-snug text-slate-800">{t('landing.scene.o2Phone')}</p>
      </div>
    );
  }
  if (id === 'owner-2') {
    return (
      <div className="mt-3 flex flex-wrap gap-2 text-[13px]">
        {PILL_KEYS.map((k, i) => (
          <PixelChip key={k} tone={done ? 'green' : 'amber'} className={cn('pill-glow', done && 'pixel-bubble-pop')} style={{ animationDelay: `${i * 160}ms` }}>
            <span aria-hidden="true">{done ? '✓' : '✨'}</span> [ {t(k)} ]
          </PixelChip>
        ))}
      </div>
    );
  }
  if (id === 'owner-3') {
    return (
      <div className={card} style={{ '--px': '2px' }}>
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">{t('landing.scene.o4Roadmap')}</p>
        <p className="font-bold">{t('landing.scene.fxMilestone', { pct: 85 })}</p>
        <div className="h-2.5 bg-ink-100 dark:bg-slate-800">
          <div
            className={cn('h-full', done ? 'bar-grow bg-emerald-500' : 'bg-slate-400/60')}
            style={{ width: '85%', transformOrigin: 'left' }}
          />
        </div>
        <p className="text-[12px] font-semibold text-ink-600 dark:text-slate-400">📰 {t('landing.scene.o4Digest')}</p>
      </div>
    );
  }
  if (id === 'dev-1') {
    return (
      <div className={card} style={{ '--px': '2px' }}>
        <p className="font-extrabold">{t('landing.scene.fxCouncil')}:</p>
        <div className="flex flex-wrap gap-1.5">
          {COUNCIL_AGENTS.map((k) => (
            <PixelChip key={k}>{t(k)} ✓</PixelChip>
          ))}
        </div>
        <CouncilStatus t={t} />
        <p className="font-medium leading-snug text-ink-700 dark:text-slate-300">{t('landing.scene.fxSummary')}</p>
      </div>
    );
  }
  if (id === 'dev-3') {
    return (
      <p className={cn(card, 'text-center font-bold')} style={{ '--px': '2px' }}>
        {t('landing.scene.d4Bridge')}
      </p>
    );
  }
  return null;
}

/** Thought / speech text box. `tail`: 'left' (desktop, points at the character beside it) or a px offset from the box's left edge (mobile, points up). */
function DialogueBubble({ kind, label, text, lang, tail }) {
  const speech = kind === 'speech';
  const square = (size) => <span className={cn('pixel-box block', size, speech && 'pixel-box--speech')} style={{ '--px': '2px', margin: 0 }} />;
  return (
    <div className="relative">
      {tail === 'left' ? (
        <div className="pixel-bubble-pop absolute -left-9 top-1/2 flex -translate-y-1/2 items-center gap-1.5" style={{ animationDelay: '120ms' }} aria-hidden="true">
          {square('h-1.5 w-1.5')}
          {square('h-2.5 w-2.5')}
        </div>
      ) : (
        <div className="pixel-bubble-pop absolute -top-7 flex flex-col items-center gap-1" style={{ left: tail, animationDelay: '120ms' }} aria-hidden="true">
          {square('h-1.5 w-1.5')}
          {square('h-2.5 w-2.5')}
        </div>
      )}
      <div
        className={cn('pixel-box pixel-bubble-pop px-3.5 py-2.5', speech ? 'pixel-box--speech text-white' : 'text-ink-900 dark:text-slate-100')}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        <p className={cn('flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em]', speech ? 'text-blue-100' : 'text-ink-500 dark:text-slate-400')}>
          <span aria-hidden="true">{speech ? '💬' : '💭'}</span>
          {label}
        </p>
        <p className="mt-1 text-[14px] font-medium leading-snug sm:text-[15px] sm:leading-relaxed">
          <RichText text={text} />
        </p>
      </div>
    </div>
  );
}

/**
 * Cutscene-grade, 100% manual click-through pixel-art story (8-panel anime storyboard).
 * Desktop (≥768px): full-width canvas with the dialogue + RPG button in a column beside the characters.
 * Mobile: unobstructed 240px art strip with a flush dialogue + action box directly underneath.
 */
export function StoryAdventureStage() {
  const { t, lang } = useLanguage();
  const [story, setStory] = useState('owner');
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState('thought'); // thought → working → done
  const [sound, setSound] = useState(false);
  const [sectionW, setSectionW] = useState(() => (typeof window === 'undefined' ? 1024 : window.innerWidth));
  const [art, setArt] = useState({ w: 0, h: 0 });
  const sectionRef = useRef(null);
  const artRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    const section = sectionRef.current;
    const artEl = artRef.current;
    if (!section || !artEl || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      setSectionW(section.clientWidth);
      setArt({ w: artEl.clientWidth, h: artEl.clientHeight });
    });
    ro.observe(section);
    ro.observe(artEl);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const desktop = sectionW >= DESKTOP_MIN;
  const cfg = STORIES[story];
  const sceneDef = SCENES[story][scene];
  const SceneArt = sceneDef.Comp;
  const cam = makeCamera(art, sceneDef.focus, desktop);
  const fxOnArt = desktop && cam.s >= 2;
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

  const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2';

  const hud = (
    <div className="flex items-start justify-between gap-2">
      <div role="tablist" aria-label={t('landing.scene.storyLabel')} className="pixel-box flex gap-1 p-1 text-ink-900 dark:text-slate-100" style={{ '--px': '2px' }}>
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
                'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-bold transition-colors sm:text-sm',
                focusRing,
                active ? 'bg-amber-300 text-ink-950' : 'text-ink-600 hover:bg-ink-100 dark:text-slate-300 dark:hover:bg-slate-800',
              )}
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
        className={cn('pixel-box flex h-10 w-10 shrink-0 items-center justify-center text-base', focusRing)}
        style={{ '--px': '2px' }}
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
        'pixel-box pixel-box--ink inline-flex min-h-12 w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-wait sm:text-base',
        focusRing,
      )}
    >
      <span aria-hidden="true" className="font-mono text-amber-300">
        [
      </span>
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
      <span aria-hidden="true" className="font-mono text-amber-300">
        ]
      </span>
    </button>
  );

  const bubble = (
    <DialogueBubble
      key={`${fxId}-${bubbleKind}`}
      kind={bubbleKind}
      label={bubbleLabel}
      text={bubbleText}
      lang={lang}
      tail={desktop ? 'left' : clamp(cam.x(sceneDef.anchor) - 12 - 6, 14, sectionW - 48)}
    />
  );

  return (
    <section
      ref={sectionRef}
      aria-roledescription={t('landing.scene.roleDescription')}
      aria-label={t('landing.scene.stageLabel', { name: cfg.name })}
      className={cn('relative w-full select-none', desktop ? 'h-[440px] overflow-hidden lg:h-[480px]' : 'flex flex-col bg-white dark:bg-slate-900')}
      style={desktop ? { backgroundColor: cfg.bg } : undefined}
    >
      {!desktop && <div className="border-b-4 border-ink-900 p-3 dark:border-slate-950">{hud}</div>}

      {/* Cutscene art (never mirrored in RTL: it's an illustration; lighting is fixed per world) */}
      <div ref={artRef} className={desktop ? 'absolute inset-0' : 'relative h-[240px] overflow-hidden'} style={{ backgroundColor: cfg.bg }}>
        {art.w > 0 && (
          <svg
            viewBox={`${cam.x0} ${cam.y0} ${cam.vw} ${cam.vh}`}
            preserveAspectRatio="xMidYMid meet"
            shapeRendering="crispEdges"
            className="pixel-art absolute inset-0 h-full w-full"
            aria-hidden="true"
            dir="ltr"
          >
            <SceneDefs />
            <g key={fxId} className="scene-fade-zoom">
              <SceneArt mood={done ? 'speech' : 'thought'} done={done} working={phase === 'working'} />
            </g>
          </svg>
        )}
        {fxOnArt && art.w > 0 && (
          <div className="pointer-events-none absolute inset-0" dir="ltr">
            <SceneFxOnArt key={fxId} id={fxId} done={done} cam={cam} t={t} textDir={textDir} />
          </div>
        )}
      </div>

      {desktop ? (
        <>
          <div className="absolute inset-x-0 top-0" style={{ padding: PAD }}>
            {hud}
          </div>
          <div className="absolute flex flex-col justify-center gap-4" style={{ right: PAD, top: 72, bottom: PAD, width: cam.panelW }}>
            {bubble}
            {!fxOnArt && <SceneFxCard key={fxId} id={fxId} done={done} t={t} />}
            {actionButton}
          </div>
        </>
      ) : (
        <div className="relative border-t-4 border-ink-900 px-3 pb-4 pt-5 dark:border-slate-950">
          {bubble}
          <div dir={textDir}>
            <SceneFxCard key={fxId} id={fxId} done={done} t={t} />
          </div>
          <div className="mt-4">{actionButton}</div>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {`${caption}. ${bubbleLabel}: ${bubbleText.replaceAll('`', '')}`}
      </p>
    </section>
  );
}
