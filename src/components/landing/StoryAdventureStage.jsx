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
  AlexTicketBoardScene,
} from '@/components/landing/pixel/AnimePixelScenes';
import { cn } from '@/lib/utils';

const VIEW_W = 400;
const VIEW_H = 225;
const SCENE_COUNT = 4;

const STORIES = {
  owner: { name: 'Maya', emoji: '☕', prefix: 'o', roleKey: 'landing.scene.roleOwner', next: 'dev', endKey: 'landing.scene.playAlex', bg: '#f2cf9b' },
  dev: { name: 'Alex', emoji: '💻', prefix: 'd', roleKey: 'landing.scene.roleDev', next: 'owner', endKey: 'landing.scene.replayMaya', bg: '#111827' },
};

/**
 * Per-scene art, the point (scene units) the bubble tail aims at, and the horizontal focal point that narrow
 * (portrait / mobile) stages re-centre on so the character + key prop stay in frame.
 */
const SCENES = {
  owner: [
    { Comp: MayaCafeScene, shot: 'landing.scene.shotWide', anchor: [200, 98], focusX: 205 },
    { Comp: MayaPhoneCloseScene, shot: 'landing.scene.shotClose', anchor: [176, 74], focusX: 200 },
    { Comp: MayaPickupScene, shot: 'landing.scene.shotMid', anchor: [160, 126], focusX: 185 },
    { Comp: MayaRoadmapScene, shot: 'landing.scene.shotWideBoard', anchor: [156, 106], focusX: 205 },
  ],
  dev: [
    { Comp: AlexStudioScene, shot: 'landing.scene.shotWide', anchor: [160, 104], focusX: 195 },
    { Comp: AlexCouncilCloseScene, shot: 'landing.scene.shotClose', anchor: [64, 74], focusX: 140 },
    { Comp: AlexServerScene, shot: 'landing.scene.shotMid', anchor: [170, 126], focusX: 218 },
    { Comp: AlexTicketBoardScene, shot: 'landing.scene.shotClose', anchor: [200, 60], focusX: 210 },
  ],
};

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/**
 * Maps scene units → stage pixels for preserveAspectRatio="xMidYMid slice", plus `dx`: the focal shift (scene
 * units) applied to the art on narrow stages so the scene's subject is centred instead of the canvas middle.
 */
function makeMapper({ w, h }, focusX) {
  const s = Math.max(w / VIEW_W, h / VIEW_H) || 1;
  const ox = (w - VIEW_W * s) / 2;
  const oy = (h - VIEW_H * s) / 2;
  const dx = w && w / h < 1.2 ? clamp(VIEW_W / 2 - focusX, -60, 60) : 0;
  return { s, dx, x: (x) => ox + (x + dx) * s, y: (y) => oy + y * s };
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

/** HTML overlays that belong to a scene (badges, panels, tickets), anchored to scene coordinates. */
function SceneFx({ story, scene, done, map, w, t, lang }) {
  const at = (x, y) => ({ left: map.x(x), top: map.y(y), transform: 'translate(-50%, -50%)' });
  const textDir = lang === 'ar' ? 'rtl' : 'ltr';
  const size = 'text-[11px] sm:text-xs lg:text-sm';
  const key = `${story}-${scene}`;

  if (key === 'owner-1' && done) {
    return (
      <div className={cn('absolute flex flex-col items-center gap-2', size)} style={at(266, 138)} dir={textDir}>
        <PixelChip className="pixel-bubble-pop whitespace-nowrap">✓ {t('landing.scene.fxMerged')}</PixelChip>
        <PixelChip tone="amber" className="pixel-bubble-pop whitespace-nowrap" style={{ animationDelay: '160ms' }}>
          ⏳ {t('landing.scene.fxProdUnverified')}
        </PixelChip>
      </div>
    );
  }
  if (key === 'owner-3' && done) {
    return (
      <div className={cn('absolute', size)} style={at(266, 152)} dir={textDir}>
        <PixelChip tone="blue" className="pixel-bubble-pop whitespace-nowrap">
          📈 {t('landing.scene.fxMilestone', { pct: 85 })}
        </PixelChip>
      </div>
    );
  }
  if (key === 'dev-1') {
    const width = Math.min(170 * map.s, w - 24);
    const left = clamp(map.x(290), width / 2 + 12, w - width / 2 - 12);
    return (
      <div className={cn('absolute', size)} style={{ ...at(290, 104), left, width }} dir={textDir}>
        <div className="pixel-box pixel-box--ink space-y-2 px-3 py-2.5 text-slate-100" style={{ '--px': '2px' }}>
          <p className="font-mono font-bold" dir="ltr">
            <span className="text-emerald-400">+412</span> <span className="text-slate-500">/</span> <span className="text-rose-400">-98</span>{' '}
            <span className="font-sans font-medium text-slate-400">{t('landing.scene.fxLines')}</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {['landing.scene.fxDrafter', 'landing.scene.fxFactChecker', 'landing.scene.fxLeadEditor'].map((k) => (
              <PixelChip key={k}>✓ {t(k)}</PixelChip>
            ))}
          </div>
          <p className="flex flex-wrap items-center gap-1.5">
            {done ? (
              <>
                <PixelChip tone="amber" className="line-through opacity-70">
                  {t('landing.scene.fxHeld')}
                </PixelChip>
                <span aria-hidden="true" className="inline-block rtl:-scale-x-100">
                  →
                </span>
                <PixelChip className="pixel-bubble-pop">✓ {t('landing.scene.fxPublished')}</PixelChip>
              </>
            ) : (
              <PixelChip tone="amber">⏸ {t('landing.scene.fxHeld')}</PixelChip>
            )}
          </p>
        </div>
      </div>
    );
  }
  if (key === 'dev-3') {
    const width = Math.min(70 * map.s, 230);
    return (
      <div
        className={cn('absolute transition-[left] duration-700 ease-[cubic-bezier(.34,1.3,.64,1)] motion-reduce:transition-none', size)}
        style={{ ...at(done ? 226 : 166, 118), width }}
        dir={textDir}
      >
        <div className="pixel-box space-y-1 px-2.5 py-2 text-ink-900" style={{ '--pf': '#fce7f3', '--pb': '#9d174d', '--px': '2px' }}>
          <p className="font-bold leading-snug">📌 {t('landing.scene.fxTicket')}</p>
          <p className="text-[0.9em] text-ink-600">{t('landing.scene.fxFromMaya')}</p>
          {done && (
            <PixelChip className="pixel-bubble-pop">
              🔗{' '}
              <span dir="ltr" className="font-mono">
                #a4c91e
              </span>
            </PixelChip>
          )}
        </div>
      </div>
    );
  }
  return null;
}

function Bubble({ kind, name, text, w, anchorX, t, lang }) {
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
          {t(speech ? 'landing.scene.says' : 'landing.scene.thinks', { name })}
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
 * Full-bleed, 100% manual click-through pixel-art story. Maya (owner) and Alex (developer) each get 4 scenes
 * (wide shots + close-ups). Each scene: thought bubble → in-scene action → speech bubble → next scene.
 * The SVG art fills the frame (slice); bubbles, chips and controls are crisp HTML overlays.
 */
export function StoryAdventureStage() {
  const { t, lang } = useLanguage();
  const [story, setStory] = useState('owner');
  const [scene, setScene] = useState(0);
  const [phase, setPhase] = useState('thought'); // thought → working → done
  const [sound, setSound] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const stageRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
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
  const caption = t('landing.scene.caption', { n: scene + 1, shot: t(sceneDef.shot), title: t(`${keyBase}Title`) });
  const pad = size.w >= 640 ? 16 : 12;

  const goTo = (nextStory, nextScene) => {
    clearTimeout(timer.current);
    setStory(nextStory);
    setScene(nextScene);
    setPhase('thought');
    playBubblePop();
  };

  const act = () => {
    if (phase !== 'thought') return;
    playActionClick();
    if (prefersReducedMotion()) {
      setPhase('done');
      playSuccessChime();
      return;
    }
    setPhase('working');
    timer.current = setTimeout(() => {
      setPhase('done');
      playSuccessChime();
    }, 750);
  };

  const advance = () => (scene < SCENE_COUNT - 1 ? goTo(story, scene + 1) : goTo(cfg.next, 0));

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
      className="relative h-[560px] w-full select-none overflow-hidden md:h-[clamp(520px,44vw,760px)]"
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
            <SceneArt mood={done ? 'speech' : 'thought'} done={done} working={phase === 'working'} />
          </g>
        </g>
      </svg>

      {/* Scene overlays (badges, panels, ticket) */}
      {size.w > 0 && (
        <div className="pointer-events-none absolute inset-0" dir="ltr">
          <SceneFx key={`${story}-${scene}`} story={story} scene={scene} done={done} map={map} w={size.w} t={t} lang={lang} />
        </div>
      )}

      {/* HUD + bubble column */}
      <div className="absolute inset-x-0 top-0 flex flex-col gap-2" style={{ padding: pad }}>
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
                    {s.name}
                    <span className="hidden sm:inline"> · {t(s.roleKey)}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div role="group" aria-label={t('landing.scene.scenesLabel')} className="pixel-box flex items-center p-1 text-ink-900 dark:text-slate-100" style={{ '--px': '2px' }}>
              {Array.from({ length: SCENE_COUNT }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => i !== scene && goTo(story, i)}
                  aria-current={i === scene ? 'step' : undefined}
                  aria-label={t('landing.scene.sceneN', { n: i + 1 })}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center font-mono text-xs font-bold transition-colors',
                    focusRing,
                    i === scene ? 'bg-amber-300 text-ink-950' : 'text-ink-500 hover:bg-ink-100 dark:text-slate-400 dark:hover:bg-slate-800',
                  )}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleSound}
              aria-pressed={sound}
              aria-label={t('landing.scene.sound')}
              title={t('landing.scene.sound')}
              className={cn('pixel-box flex h-10 w-10 items-center justify-center text-base', focusRing)}
              style={{ '--px': '2px' }}
            >
              <span aria-hidden="true">{sound ? '🔊' : '🔇'}</span>
            </button>
          </div>
        </div>

        <p
          className="pixel-box self-start px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-700 sm:text-[11px] dark:text-slate-300"
          style={{ '--px': '2px' }}
        >
          {caption}
        </p>

        {size.w > 0 && (
          <Bubble
            key={`${story}-${scene}-${bubbleKind}`}
            kind={bubbleKind}
            name={cfg.name}
            text={bubbleText}
            w={size.w - pad * 2}
            anchorX={map.x(sceneDef.anchor[0]) - pad}
            t={t}
            lang={lang}
          />
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {`${caption}. ${t(done ? 'landing.scene.says' : 'landing.scene.thinks', { name: cfg.name })}: ${bubbleText.replaceAll('`', '')}`}
      </p>

      {/* In-scene RPG action button */}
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
              <span>{scene < SCENE_COUNT - 1 ? t('landing.scene.next') : t(cfg.endKey)}</span>
              <span aria-hidden="true" className="inline-block text-amber-300 rtl:-scale-x-100">
                →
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
