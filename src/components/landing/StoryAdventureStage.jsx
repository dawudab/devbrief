import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Eye,
  GitMerge,
  Link2,
  Repeat,
  ShieldCheck,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { prefersReducedMotion } from "@/hooks/useInView";
import {
  playBubblePop,
  playStepBlip,
  playSuccessChime,
  setStoryAudioEnabled,
} from "@/lib/storyAudio";
import { Maya, Alex } from "@/components/landing/story/StoryCharacters";
import {
  CafeScene,
  StudioScene,
  Hotspots,
} from "@/components/landing/story/StoryScenes";
import {
  STATION_X,
  OWNER_HOTSPOTS,
  DEV_HOTSPOTS,
} from "@/components/landing/story/storyLayout";
import { cn } from "@/lib/utils";

const FEET_Y = 322;
const STATIONS = 4;
const NONE_SOLVED = [false, false, false, false];

const STORIES = {
  owner: {
    prefix: "o",
    name: "Maya",
    emoji: "☕",
    labelKey: "landing.game.maya",
    worldKey: "landing.game.mayaWorld",
    other: "dev",
    switchKey: "landing.game.switchToAlex",
  },
  dev: {
    prefix: "d",
    name: "Alex",
    emoji: "💻",
    labelKey: "landing.game.alex",
    worldKey: "landing.game.alexWorld",
    other: "owner",
    switchKey: "landing.game.switchToMaya",
  },
};

function subscribeWide(cb) {
  const mq = window.matchMedia("(min-width: 768px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const getWide = () => window.matchMedia("(min-width: 768px)").matches;
const getWideServer = () => false;

/* ------------------------------ Result cards (after a DevBrief action) ------------------------------ */
function ResultCard({ story, station, t }) {
  const pill =
    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset";
  const ok = `${pill} bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/30`;
  const key = `${story}-${station}`;
  const body = {
    "owner-0": (
      <p className="text-sm font-bold leading-snug text-ink-900 dark:text-slate-100">
        <Sparkles
          className="me-1.5 inline h-4 w-4 align-[-3px] text-brand-600 dark:text-brand-300"
          aria-hidden="true"
        />
        {t("landing.game.o1Card")}
      </p>
    ),
    "owner-1": (
      <div className="flex flex-wrap gap-1.5">
        <span className={ok}>
          <GitMerge className="h-3 w-3" aria-hidden="true" />{" "}
          {t("landing.story.v.merged")}
        </span>
        <span
          className={`${pill} bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30`}
        >
          <Clock3 className="h-3 w-3" aria-hidden="true" />{" "}
          {t("landing.story.v.prodUnverified")}
        </span>
        <span
          className={`${pill} bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/30`}
        >
          <Eye className="h-3 w-3" aria-hidden="true" />{" "}
          {t("landing.story.v.stagingReady")}
        </span>
      </div>
    ),
    "owner-2": (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={ok}>
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />{" "}
          {t("landing.story.v.approved")}
        </span>
        <span className="text-xs font-medium text-ink-700 dark:text-slate-300">
          {t("landing.game.o3Card")}
        </span>
      </div>
    ),
    "owner-3": (
      <div>
        <div className="flex items-center justify-between text-xs font-bold text-ink-900 dark:text-slate-100">
          <span>{t("landing.story.v.milestone")}</span>
          <span
            className="tabular-nums text-brand-600 dark:text-brand-300"
            dir="ltr"
          >
            85%
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100 dark:bg-slate-800">
          <div className="h-full w-[85%]">
            <div className="animate-progress-fill h-full w-full origin-left rounded-full bg-brand-600 rtl:origin-right" />
          </div>
        </div>
        <p className="mt-1.5 text-xs text-ink-600 dark:text-slate-300">
          {t("landing.story.v.digestBody")}
        </p>
      </div>
    ),
    "dev-0": (
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="rounded-lg bg-ink-900 px-2 py-1 font-mono text-[11px] text-emerald-300"
          dir="ltr"
        >
          +412 / -98
        </span>
        <ArrowRight
          className="h-3.5 w-3.5 text-ink-400 rtl:rotate-180"
          aria-hidden="true"
        />
        <span className="text-sm font-bold leading-snug text-ink-900 dark:text-slate-100">
          {t("landing.story.v.d1Headline")}
        </span>
      </div>
    ),
    "dev-1": (
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          "landing.story.v.drafter",
          "landing.story.v.factChecker",
          "landing.story.v.leadEditor",
        ].map((k, i) => (
          <span
            key={k}
            className={cn(ok, "animate-story-enter")}
            style={{ animationDelay: `${i * 160}ms` }}
          >
            <Check className="h-3 w-3" aria-hidden="true" /> {t(k)}
          </span>
        ))}
        <span className="text-xs text-ink-500 dark:text-slate-400">
          <span className="line-through">
            {t("landing.mockup.heldAsDraft")}
          </span>{" "}
          →{" "}
          <strong className="text-emerald-700 dark:text-emerald-300">
            {t("landing.story.v.publishedToClient")}
          </strong>
        </span>
      </div>
    ),
    "dev-2": (
      <p className="text-xs font-medium text-ink-700 dark:text-slate-300">
        <span
          className="me-1.5 rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300"
          dir="ltr"
        >
          git push origin main
        </span>
        {t("landing.game.d3Card")}
      </p>
    ),
    "dev-3": (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-lg bg-pink-50 px-2 py-1 text-xs font-semibold text-pink-800 ring-1 ring-inset ring-pink-200 dark:bg-pink-500/10 dark:text-pink-200 dark:ring-pink-500/30">
          {t("landing.story.v.d4Title")}
        </span>
        <span className={ok}>
          <Link2 className="h-3 w-3" aria-hidden="true" />{" "}
          {t("landing.story.v.linkedCommit", { sha: "#a4c91e" })}
        </span>
      </div>
    ),
  }[key];
  return (
    <div
      key={key}
      className="animate-story-enter rounded-2xl bg-white p-3 shadow-sm ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-700"
    >
      {body}
    </div>
  );
}

/* ------------------------------ Bubble ------------------------------ */
function Bubble({ kind, name, text, pct, wide, t, lang }) {
  const thought = kind === "thought";
  const bubble = (
    <div
      className={cn(
        "bubble-pop relative text-[13px] leading-relaxed shadow-elevated sm:text-sm",
        thought
          ? "rounded-[1.75rem] bg-white px-4 py-3 text-ink-800 ring-2 ring-ink-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600"
          : "rounded-2xl bg-brand-600 px-4 py-3 font-medium text-white ring-2 ring-brand-500",
      )}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      <span className="sr-only">
        {t(thought ? "landing.game.thinks" : "landing.game.says", { name })}
        :{" "}
      </span>
      <span aria-hidden="true" className="me-1.5">
        {thought ? "💭" : "💬"}
      </span>
      {text}
    </div>
  );
  // Tail: three shrinking dots for thoughts, a notch for speech. Points at the character (physical x, LTR canvas).
  const tail = thought ? (
    <div
      className={cn(
        "flex gap-1",
        wide
          ? "mt-1 flex-col items-start"
          : "mb-1 flex-col-reverse items-start",
      )}
      style={{ marginLeft: `calc(${pct}% - 6px)` }}
      aria-hidden="true"
    >
      <span className="h-3 w-3 rounded-full bg-white ring-2 ring-ink-200 dark:bg-slate-800 dark:ring-slate-600" />
      <span className="ms-1 h-2 w-2 rounded-full bg-white ring-2 ring-ink-200 dark:bg-slate-800 dark:ring-slate-600" />
    </div>
  ) : (
    <div
      className={cn(
        "h-3 w-3 rotate-45 bg-brand-600",
        wide ? "-mt-1.5" : "-mb-1.5",
      )}
      style={{ marginLeft: `calc(${pct}% - 6px)` }}
      aria-hidden="true"
    />
  );
  if (wide) {
    return (
      <div
        className="pointer-events-none absolute inset-x-0 top-2 z-10 px-3"
        dir="ltr"
      >
        <div
          className="pointer-events-auto w-[min(21rem,48%)]"
          style={{
            marginLeft: `clamp(0px, calc(${pct}% - 10.5rem), calc(100% - min(21rem, 48%)))`,
          }}
        >
          {bubble}
        </div>
        {tail}
      </div>
    );
  }
  return (
    <div className="mt-2 px-1" dir="ltr">
      {tail}
      {bubble}
    </div>
  );
}

/**
 * Hero "playable story": Maya (café owner) or Alex (backend developer) walks between 4 glowing checkpoints in an
 * illustrated SVG world. Each checkpoint shows a thought bubble (the problem); the DevBrief action solves it,
 * plays an effect in the scene and opens a speech bubble. Sound is muted by default (Web Audio, lazily created).
 */
export function StoryAdventureStage() {
  const { t, lang } = useLanguage();
  const wide = useSyncExternalStore(subscribeWide, getWide, getWideServer);
  const [story, setStory] = useState("owner");
  const [station, setStation] = useState(0);
  const [charX, setCharX] = useState(STATION_X[0]);
  const [walkMs, setWalkMs] = useState(0);
  const [walking, setWalking] = useState(false);
  const [solved, setSolved] = useState(NONE_SOLVED);
  const [effectKey, setEffectKey] = useState(0);
  const [sound, setSound] = useState(false);
  const timers = useRef({ walk: null, steps: null });

  const clearTimers = () => {
    clearTimeout(timers.current.walk);
    clearInterval(timers.current.steps);
  };
  useEffect(() => () => clearTimers(), []);

  const cfg = STORIES[story];
  const stationName = (i) => t(`landing.game.${cfg.prefix}${i + 1}Name`);
  const doneCount = solved.filter(Boolean).length;
  const isSolved = solved[station];
  const allDone = doneCount === STATIONS;
  // Narrow screens: a 440u-wide camera follows the character so the world (and its tap targets) stays large.
  const viewW = wide ? 800 : 440;
  const focusX = story === "dev" && station === 2 ? 620 : charX; // keep Maya's phone in frame for the git-push packet
  const camX = wide
    ? 0
    : Math.min(800 - viewW, Math.max(0, focusX - viewW / 2));
  const pct = ((charX - camX) / viewW) * 100;

  const walkTo = (i) => {
    if (walking || i === station) return;
    const reduce = prefersReducedMotion();
    const ms = reduce
      ? 0
      : Math.min(1700, Math.max(650, Math.abs(STATION_X[i] - charX) * 2.6));
    clearTimers();
    setWalkMs(ms);
    setStation(i);
    setCharX(STATION_X[i]);
    if (!ms) {
      playBubblePop();
      return;
    }
    setWalking(true);
    playStepBlip();
    timers.current.steps = setInterval(playStepBlip, 260);
    timers.current.walk = setTimeout(() => {
      clearInterval(timers.current.steps);
      setWalking(false);
      playBubblePop();
    }, ms);
  };

  const solve = () => {
    if (walking || isSolved) return;
    setSolved((s) => s.map((v, i) => (i === station ? true : v)));
    setEffectKey((k) => k + 1);
    playSuccessChime();
    setTimeout(playBubblePop, 380);
  };

  const switchStory = (next) => {
    if (next === story) return;
    clearTimers();
    setStory(next);
    setStation(0);
    setWalkMs(0);
    setWalking(false);
    setCharX(STATION_X[0]);
    setSolved(NONE_SOLVED);
    playBubblePop();
  };

  const toggleSound = () => {
    const next = !sound;
    setStoryAudioEnabled(next);
    setSound(next);
    if (next) playBubblePop();
  };

  const hotspotLabels = Array.from({ length: STATIONS }, (_, i) =>
    t("landing.game.checkpointGo", { n: i + 1, title: stationName(i) }),
  );
  const bubbleKind = walking ? null : isSolved ? "speech" : "thought";
  const bubbleText =
    bubbleKind &&
    t(
      `landing.game.${cfg.prefix}${station + 1}${bubbleKind === "speech" ? "Speech" : "Thought"}`,
    );
  const Character = story === "owner" ? Maya : Alex;

  return (
    <div className="overflow-hidden rounded-[2rem] bg-white shadow-elevated ring-1 ring-ink-200/80 dark:bg-slate-900 dark:ring-slate-800">
      {/* HUD */}
      <div className="flex flex-col gap-3 border-b border-ink-200/70 p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
        <div
          role="tablist"
          aria-label={t("landing.game.storyLabel")}
          className="grid grid-cols-2 gap-1.5 rounded-2xl bg-ink-100 p-1.5 lg:min-w-[30rem] dark:bg-slate-800"
        >
          {Object.entries(STORIES).map(([id, s]) => {
            const active = id === story;
            return (
              <button
                key={id}
                id={`adv-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="adv-panel"
                tabIndex={active ? 0 : -1}
                onClick={() => switchStory(id)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                    e.preventDefault();
                    switchStory(s.other);
                    document.getElementById(`adv-tab-${s.other}`)?.focus();
                  }
                }}
                className={cn(
                  "flex min-h-[3.25rem] items-center justify-center gap-2 rounded-xl px-2 py-1.5 text-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:justify-start sm:text-start",
                  active
                    ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-200/80 dark:bg-slate-900 dark:text-white dark:ring-slate-700"
                    : "text-ink-600 hover:bg-white/60 active:scale-[0.98] dark:text-slate-300 dark:hover:bg-slate-900/50",
                )}
              >
                <span className="text-xl leading-none" aria-hidden="true">
                  {s.emoji}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold leading-tight sm:text-sm">
                    {t(s.labelKey)}
                  </span>
                  <span className="hidden text-[11px] text-ink-500 sm:block dark:text-slate-400">
                    {t(s.worldKey)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label={t("landing.game.checkpointsLabel")}
          >
            {Array.from({ length: STATIONS }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => walkTo(i)}
                disabled={walking}
                aria-current={station === i ? "step" : undefined}
                aria-label={
                  hotspotLabels[i] +
                  (solved[i] ? ` · ${t("landing.game.solved")}` : "")
                }
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                  station === i
                    ? "bg-amber-100 ring-2 ring-amber-400 dark:bg-amber-500/20"
                    : "hover:bg-ink-100 dark:hover:bg-slate-800",
                )}
              >
                <Star
                  className={cn(
                    "h-5 w-5",
                    solved[i]
                      ? "fill-amber-400 text-amber-500"
                      : "text-ink-300 dark:text-slate-600",
                  )}
                  aria-hidden="true"
                />
              </button>
            ))}
            <span className="ms-1 whitespace-nowrap text-xs font-bold tabular-nums text-ink-700 dark:text-slate-200">
              {t("landing.game.progress", { done: doneCount, total: STATIONS })}
            </span>
          </div>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={sound}
            aria-label={t("landing.game.soundLabel")}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ring-1 ring-inset transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              sound
                ? "bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30"
                : "text-ink-600 ring-ink-200 hover:bg-ink-100 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800",
            )}
          >
            {sound ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {sound ? t("landing.game.soundOn") : t("landing.game.soundOff")}
            </span>
          </button>
        </div>
      </div>

      <div id="adv-panel" role="tabpanel" aria-labelledby={`adv-tab-${story}`}>
        {/* World canvas — not mirrored in RTL (it's an illustration); bubble text follows the UI language. */}
        <div className="relative bg-ink-50 dark:bg-slate-950">
          <svg
            viewBox={`0 0 ${viewW} 340`}
            className="block h-auto w-full select-none dark:brightness-[.92]"
            role="group"
            aria-label={t("landing.game.sceneLabel", {
              world: t(cfg.worldKey),
            })}
            dir="ltr"
          >
            <g
              className="char-mover"
              style={{
                transform: `translateX(${-camX}px)`,
                "--walk-ms": `${walkMs}ms`,
              }}
            >
              {story === "owner" ? (
                <CafeScene solved={solved} effectKey={effectKey} />
              ) : (
                <StudioScene solved={solved} effectKey={effectKey} />
              )}
              <Hotspots
                spots={story === "owner" ? OWNER_HOTSPOTS : DEV_HOTSPOTS}
                solved={solved}
                station={station}
                labels={hotspotLabels}
                onActivate={(i) => (i === station ? solve() : walkTo(i))}
              />
              <g
                className="char-mover"
                style={{
                  transform: `translate(${charX}px, ${FEET_Y}px)`,
                  "--walk-ms": `${walkMs}ms`,
                }}
              >
                <Character
                  walking={walking}
                  mood={isSolved && !walking ? "happy" : "worried"}
                  phoneGlow={story === "owner" && solved[2]}
                />
              </g>
            </g>
          </svg>
          {wide && bubbleKind && (
            <Bubble
              key={`${story}-${station}-${bubbleKind}`}
              kind={bubbleKind}
              name={cfg.name}
              text={bubbleText}
              pct={pct}
              wide
              t={t}
              lang={lang}
            />
          )}
        </div>

        {/* Dialogue & action dock */}
        <div className="space-y-3 p-3 sm:p-4" aria-live="polite">
          {!wide && bubbleKind && (
            <Bubble
              key={`${story}-${station}-${bubbleKind}`}
              kind={bubbleKind}
              name={cfg.name}
              text={bubbleText}
              pct={pct}
              wide={false}
              t={t}
              lang={lang}
            />
          )}
          {walking && (
            <p className="px-1 text-sm italic text-ink-500 dark:text-slate-400">
              {t("landing.game.walking", { name: cfg.name })}
            </p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                {t("landing.game.checkpointTitle", {
                  n: station + 1,
                  title: stationName(station),
                })}
              </p>
              {!walking && !isSolved && (
                <p className="mt-0.5 text-xs text-ink-500 dark:text-slate-400">
                  {t("landing.game.tapHint")}
                </p>
              )}
              {isSolved && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {allDone
                    ? t("landing.game.allDone")
                    : t("landing.game.solved")}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2 min-[420px]:flex-row">
              {!isSolved && (
                <button
                  type="button"
                  onClick={solve}
                  disabled={walking}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-glow transition hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-60 dark:focus-visible:ring-offset-slate-900"
                >
                  <ShieldCheck
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  {t(`landing.game.${cfg.prefix}${station + 1}Action`)}
                </button>
              )}
              {station < STATIONS - 1 ? (
                <button
                  type="button"
                  onClick={() => walkTo(station + 1)}
                  disabled={walking}
                  className={cn(
                    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60",
                    isSolved
                      ? "bg-ink-900 text-white hover:bg-ink-800 dark:bg-white dark:text-ink-900"
                      : "text-ink-700 ring-1 ring-inset ring-ink-200 hover:bg-ink-100 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800",
                  )}
                >
                  {t("landing.game.next")}
                  <ArrowRight
                    className="h-4 w-4 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchStory(cfg.other)}
                  className={cn(
                    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                    isSolved
                      ? "bg-ink-900 text-white hover:bg-ink-800 dark:bg-white dark:text-ink-900"
                      : "text-ink-700 ring-1 ring-inset ring-ink-200 hover:bg-ink-100 dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800",
                  )}
                >
                  <Repeat className="h-4 w-4" aria-hidden="true" />
                  {t(cfg.switchKey)}
                </button>
              )}
            </div>
          </div>

          {isSolved && !walking && (
            <ResultCard story={story} station={station} t={t} />
          )}
        </div>
      </div>
    </div>
  );
}
