/**
 * Tiny zero-dependency Web Audio "retro blip" synth for the landing story.
 * Muted by default: nothing is created until `setStoryAudioEnabled(true)` is called from a user gesture,
 * which lazily creates (or resumes) the AudioContext. Every sound is short and quiet.
 */
let ctx = null;
let enabled = false;

function getContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setStoryAudioEnabled(value) {
  enabled = Boolean(value);
  if (enabled) getContext();
  else if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}

export function isStoryAudioSupported() {
  return typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
}

/** One enveloped oscillator note. `at` is seconds from now. */
function tone({ freq, endFreq, type = 'sine', at = 0, duration = 0.12, volume = 0.05 }) {
  const ac = enabled ? getContext() : null;
  if (!ac) return;
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Soft, muted footstep tick. */
export function playStepBlip() {
  tone({ freq: 180, endFreq: 90, type: 'triangle', duration: 0.05, volume: 0.03 });
}

/** Warm two-tone pop when a thought or speech bubble opens. */
export function playBubblePop() {
  tone({ freq: 520, endFreq: 640, type: 'sine', duration: 0.07, volume: 0.045 });
  tone({ freq: 780, endFreq: 900, type: 'sine', at: 0.06, duration: 0.08, volume: 0.04 });
}

/** Bright ascending 3-note chime when a DevBrief action solves the problem. */
export function playSuccessChime() {
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    tone({ freq, type: 'triangle', at: i * 0.09, duration: 0.18, volume: 0.05 });
  });
}
