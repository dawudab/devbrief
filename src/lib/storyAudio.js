/**
 * Tiny zero-dependency Web Audio "retro blip" synth for the landing story (no audio files).
 * Muted by default: nothing is created until `setStoryAudioEnabled(true)` runs from a user gesture,
 * which lazily creates (or resumes) the AudioContext. Every sound is short and quiet.
 */
let ctx = null;
let soundEnabled = false;

function getContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setStoryAudioEnabled(value) {
  soundEnabled = Boolean(value);
  if (soundEnabled) getContext();
  else if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}

export function isStoryAudioEnabled() {
  return soundEnabled;
}

/** One enveloped square/triangle note. `at` is seconds from now. */
function tone({ freq, endFreq, type = 'square', at = 0, duration = 0.1, volume = 0.03 }) {
  const ac = soundEnabled ? getContext() : null;
  if (!ac) return;
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Two-step pop when a thought or speech bubble opens. */
export function playBubblePop() {
  tone({ freq: 620, endFreq: 760, type: 'square', duration: 0.06, volume: 0.025 });
  tone({ freq: 930, type: 'square', at: 0.05, duration: 0.06, volume: 0.02 });
}

/** Short chunky click for the in-scene RPG action button. */
export function playActionClick() {
  tone({ freq: 220, endFreq: 140, type: 'square', duration: 0.07, volume: 0.03 });
}

/** Bright ascending 3-note chime when DevBrief solves the scene's problem. */
export function playSuccessChime() {
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    tone({ freq, type: 'triangle', at: i * 0.09, duration: 0.16, volume: 0.045 });
  });
}
