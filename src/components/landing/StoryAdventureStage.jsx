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
import { VIEW_W, VIEW_H, roadmapBoard, digestCard, heroPhone, councilMonitor, splitPos } from '@/components/landing/pixel/sceneLayout';
import { cn } from '@/lib/utils';

const SCENE_COUNT = 4;

const STORIES = {
  owner: { name: 'Maya', emoji: '☕', prefix: 'o', roleKey: 'landing.scene.roleOwner', next: 'dev', endKey: 'landing.scene.playAlex', bg: '#f2cf9b' },
  dev: { name: 'Alex', emoji: '💻', prefix: 'd', roleKey: 'landing.scene.roleDev', next: 'owner', endKey: 'landing.scene.replayMaya', bg: '#111827' },
};

/**
 * Per-scene art and flow, following the 8-panel storyboard.
 * - `mode`: 'act' (thought → action → speech → next), 'bridge' (thought → action → straight into the next scene, which
 *   reveals the result) or 'reveal' (opens on the speech bubble; just "Next Scene").
 * - `anchor`: bubble-tail x (scene units) as [wide, narrow]; `focusX`: what narrow stages centre on.
 */
const SCENES = {
  owner: [
    { Comp: MayaCafeScene, mode: 'bridge', shot: 'landing.scene.shotWide', anchor: [200, 200], focusX: 205 },
    { Comp: MayaPhoneCloseScene, mode: 'reveal', shot: 'landing.scene.shotDramatic', anchor: [262, 236], focusX: 211 },
    { Comp: MayaPickupScene, mode: 'act', shot: 'landing.scene.shotMid', anchor: [160, 160], focusX: 185 },
    { Comp: MayaRoadmapScene, mode: 'act', shot: 'landing.scene.shotWideBoard', anchor: [156, 150], focusX: 206 },
  ],
  dev: [
    { Comp: AlexStudioScene, mode: 'bridge', shot: 'landing.scene.shotWide', anchor: [160, 160], focusX: 190 },
    { Comp: AlexCouncilCloseScene, mode: 'reveal', shot: 'landing.scene.shotOts', anchor: [322, 244], focusX: 192 },
    { Comp: AlexServerScene, mode: 'act', shot: 'landing.scene.shotAngle', anchor: [170, 170], focusX: 200 },
    { Comp: AlexSplitFinaleScene, mode: 'reveal', shot: 'landing.scene.shotSplit', anchor: [200, 200], focusX: 200, both: true },
  ],
};

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const startPhase = (story, scene) => (SCENES[story][scene].mode === 'reveal' ? 'done' : 'thought');

/**
 * Maps scene units → stage pixels for preserveAspectRatio="xMidYMid slice", plus `dx`: the focal shift (scene
 * units) applied to the art on narrow (portrait / phone) stages so the scene's subject is centred.
 */
function makeMapper({ w, h }, focusX) {
  const s = Math.max(w / VIEW_W, h / VIEW_H) || 1;
  const ox = (w - VIEW_W * s) / 2;
  const oy = (h - VIEW_H * s) / 2;
  const narrow = Boolean(w) && w / h < 1.2;
  const dx = narrow ? clamp(VIEW_W / 2 - focusX, -60, 60) : 0;
  return { s, dx, narrow, x: (x) => ox + (x + dx) * s, y: (y) => oy + y * s };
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

/** HTML overlays drawn onto scene props (phone screen, action pills, board labels, council UI, finale banner). */
function SceneFx({ story, scene, done, map, w, hudBottom, t, lang }) {
  const textDir = lang === 'ar' ? 'rtl' : 'ltr';
  const key = `${story}-${scene}`;
  const { s, narrow } = map;
  const fs = (k, lo, hi) => clamp(s * k, lo, hi);

  if (key === 'owner-1') {
    const sc = heroPhone.screen;
    return (
      <div
        className="absolute overflow-hidden font-semibold leading-snug text-slate-800"
        style={{
          left: map.x(sc.x),
          top: map.y(sc.y + 3),
          width: sc.w * s,
          height: (sc.h - 3) * s,
          padding: `${4 * s}px ${3 * s}px`,
          fontSize: fs(4, 10, 16),
        }}
        dir={textDir}
      >
        <p className="font-extrabold text-blue-700">DevBrief:</p>
        <p className="mt-1">{t('landing.scene.o2Phone')}</p>
      </div>
    );
  }
  if (key === 'owner-2') {
    const left = clamp(map.x(186), 8, w - 120);
    return (
      <div
        className="absolute flex flex-col items-start gap-2"
        style={{ left, top: map.y(narrow ? 96 : 88), maxWidth: w - left - 10, fontSize: fs(3.4, 11, 14) }}
        dir={textDir}
      >
        {['landing.scene.o3PillApprove', 'landing.scene.o3PillTip'].map((k, i) => (
          <PixelChip
            key={k}
            tone={done ? 'green' : 'amber'}
            className={cn('pill-glow', done && 'pixel-bubble-pop')}
            style={{ animationDelay: `${i * 160}ms` }}
          >
            <span aria-hidden="true">{done ? '✓' : '✨'}</span> [ {t(k)} ]
          </PixelChip>
        ))}
      </div>
    );
  }
  if (key === 'owner-3') {
    const b = roadmapBoard(narrow);
    return (
      <div className="pointer-events-none" dir={textDir}>
        <p
          className="absolute flex items-center justify-center font-extrabold uppercase tracking-wider text-white"
          style={{ left: map.x(b.x + 6), top: map.y(b.y + 6), width: (b.w - 12) * s, height: 13 * s, fontSize: fs(3.4, 11, 16) }}
        >
          {t('landing.scene.o4Roadmap')}
        </p>
        <p
          className={cn('absolute flex items-center font-bold', done ? 'text-emerald-800' : 'text-slate-700')}
          style={{ left: map.x(b.x + 9), top: map.y(b.y + 20), width: (b.w - 18) * s, height: 16 * s, fontSize: fs(3, 10, 14) }}
        >
          {t('landing.scene.fxMilestone', { pct: 85 })}
        </p>
        {!narrow && (
          <p
            className="absolute flex items-center justify-center text-center font-bold leading-tight text-slate-700"
            style={{ left: map.x(digestCard.x + 1), top: map.y(digestCard.y + 1), width: (digestCard.w - 2) * s, height: 14 * s, fontSize: fs(2.6, 9, 12) }}
          >
            {t('landing.scene.o4Digest')}
          </p>
        )}
      </div>
    );
  }
  if (key === 'dev-1') {
    const m = councilMonitor(narrow);
    const width = Math.min((m.w - 14) * s, w - 16, 620);
    const left = clamp(map.x(m.x + m.w / 2) - width / 2, 8, w - width - 8);
    // keep the UI below the HUD row (and on phones below the bubble too)
    const top = Math.max(map.y(m.y + 14), narrow ? hudBottom + 10 : 72);
    return (
      <div className="absolute space-y-2.5 text-slate-800" style={{ left, top, width, fontSize: fs(4.6, 11, 18) }} dir={textDir}>
        <p className="font-extrabold" style={{ fontSize: '1.15em' }}>
          {t('landing.scene.fxCouncil')}:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {['landing.scene.fxDrafter', 'landing.scene.fxFactChecker', 'landing.scene.fxLeadEditor'].map((k, i) => (
            <PixelChip key={k} className="pixel-bubble-pop" style={{ animationDelay: `${i * 140}ms` }}>
              {t(k)} ✓
            </PixelChip>
          ))}
        </div>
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
        <p className="font-medium leading-snug">{t('landing.scene.fxSummary')}</p>
      </div>
    );
  }
  if (key === 'dev-3') {
    const p = splitPos(narrow);
    const width = narrow ? w - 48 : Math.min(72 * s, 300);
    const top = narrow ? Math.max(map.y(p.banner[1]) - 24, hudBottom + 10) : map.y(p.banner[1]) - 30;
    return (
      <div className="absolute" style={{ left: map.x(p.banner[0]) - width / 2, top, width, fontSize: fs(3.4, 12, 16) }} dir={textDir}>
        <p className="pixel-box pixel-bubble-pop px-3 py-2 text-center font-bold leading-snug text-ink-900 dark:text-slate-100" style={{ animationDelay: '300ms' }}>
          {t('landing.scene.d4Bridge')}
        </p>
      </div>
    );
  }
  return null;
}

function Bubble({ kind, label, text, w, anchorX, lang }) {
  const speech = kind === 'speech';
  const bw = Math.max(200, Math.min(448, w));
  const left = clamp(anchorX - bw / 2, 0, w - bw);
  const tailX = clamp(anchorX - left, 22, bw - 22);
  return (
    <div style={{ width: bw, marginLeft: left }} dir="ltr">
      <div
        className={cn('pixel-box pixel-bubble-pop px-3.5 py-2.5', speech ? 'pixel-box--speech text-white' : 'text-ink-900 dark:text-slate-100')}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        <p className={cn('flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em]', speech ? 'text-blue-100' : 'text-ink-500 dark:text-slate-400')}>
          <span aria-hidden="true">{speech ? '💬' : '💭'}</span>
          {label}
        </p>
        <p className="mt-1 text-[13px] font-medium leading-snug sm:text-sm sm:leading-relaxed">
          <RichText text={text} />
        </p>
      </div>
      <div className="pixel-bubble-pop flex flex-col items-start gap-1.5 pt-2" style={{ paddingLeft: tailX - 6, animationDelay: '120ms' }} aria-hidden="true">
        <span className={cn('pixel-box block h-2.5 w-2.5', speech && 'pixel-box--speech')} style={{ '--px': '2px', margin: 0 }} />
        <span className={cn('pixel-box ms-2 block h-1.5 w-1.5', speech && 'pixel-box--speech')} style={{ '--px': '2px', margin: 0 }} />
      </div>
    </div>
  );
}

/**
 * Full-bleed, 100% manual click-through pixel-art story (8-panel anime storyboard). Maya (owner) and Alex (developer)
 * each get 4 scenes; every step is advanced only by the in-scene RPG button. The SVG art fills the frame (slice);
 * bubbles, labels and controls are crisp HTML overlays.
 */
export function StoryAdventureStage() {
  const { t, lang } = useLanguage();
  const [story, setStory] = useState('owner');
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState('thought'); // thought → working → done
  const [sound, setSound] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hudBottom, setHudBottom] = useState(0);
  const stageRef = useRef(null);
  const hudRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    const el = stageRef.current;
    const hud = hudRef.current;
    if (!el || !hud || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
      setHudBottom(hud.offsetTop + hud.offsetHeight);
    });
    ro.observe(el);
    ro.observe(hud);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const cfg = STORIES[story];
  const sceneDef = SCENES[story][scene];
  const SceneArt = sceneDef.Comp;
  const map = makeMapper(size, sceneDef.focusX);
  const done = phase === 'done';
  const keyBase = `landing.scene.${cfg.prefix}${scene + 1}`;
  const bubbleKind = done ? 'speech' : 'thought';
  const bubbleText = t(`${keyBase}${done ? 'Speech' : 'Thought'}`);
  const speaker = sceneDef.both ? t('landing.scene.bothNames') : cfg.name;
  const bubbleLabel = sceneDef.both ? t('landing.scene.sayBoth', { name: speaker }) : t(done ? 'landing.scene.says' : 'landing.scene.thinks', { name: speaker });
  const caption = t('landing.scene.caption', { n: scene + 1, shot: t(sceneDef.shot), title: t(`${keyBase}Title`) });
  const pad = size.w >= 640 ? 16 : 12;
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

  return (
    <section
      ref={stageRef}
      aria-roledescription={t('landing.scene.roleDescription')}
      aria-label={t('landing.scene.stageLabel', { name: cfg.name })}
      className="relative h-[560px] min-h-[380px] w-full select-none overflow-hidden sm:min-h-[440px] md:h-[clamp(520px,44vw,760px)]"
      style={{ backgroundColor: cfg.bg }}
    >
      {/* Pixel-art backdrop (not mirrored in RTL: it's an illustration) */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="pixel-art absolute inset-0 h-full w-full dark:brightness-[.9]"
        aria-hidden="true"
        dir="ltr"
      >
        <SceneDefs />
        <g transform={`translate(${map.dx} 0)`}>
          <g key={`${story}-${scene}`} className="scene-fade-zoom">
            <SceneArt mood={done ? 'speech' : 'thought'} done={done} working={phase === 'working'} narrow={map.narrow} />
          </g>
        </g>
      </svg>

      {/* Scene overlays (phone screen, pills, board labels, council UI, banner) */}
      {size.w > 0 && (
        <div className="pointer-events-none absolute inset-0" dir="ltr">
          <SceneFx key={`${story}-${scene}`} story={story} scene={scene} done={done} map={map} w={size.w} hudBottom={hudBottom} t={t} lang={lang} />
        </div>
      )}

      {/* Minimal HUD (story switcher + sound) + bubble column */}
      <div ref={hudRef} className="absolute inset-x-0 top-0 flex flex-col gap-2" style={{ padding: pad }}>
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

        {size.w > 0 && (
          <Bubble
            key={`${story}-${scene}-${bubbleKind}`}
            kind={bubbleKind}
            label={bubbleLabel}
            text={bubbleText}
            w={size.w - pad * 2}
            anchorX={map.x(sceneDef.anchor[map.narrow ? 1 : 0]) - pad}
            lang={lang}
          />
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {`${caption}. ${bubbleLabel}: ${bubbleText.replaceAll('`', '')}`}
      </p>

      {/* In-scene RPG action button (the only way forward) */}
      <div className="absolute inset-x-0 bottom-0 flex justify-center" style={{ padding: pad + 4 }}>
        <button
          type="button"
          onClick={done ? advance : act}
          disabled={phase === 'working'}
          className={cn(
            'pixel-box pixel-box--ink inline-flex min-h-12 max-w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-wait sm:px-6 sm:text-base',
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
      </div>
    </section>
  );
}
