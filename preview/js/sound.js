/**
 * The app's one audio output, shared by the voice and the little sounds.
 * The "ting" (a tooth turns clean) and the end fanfare are made here, without sound files.
 */

let ctx = null;
let master = null;

/** Must be called from a tap: iOS only allows sound that a tap started. */
export function unlockAudio() {
  try {
    // Ask iOS (Safari 17+) to play sound even when the silent switch is on.
    // Only when it changes: setting it again while sound plays can interrupt the sound on iOS.
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
  } catch {
    /* not supported */
  }
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
  // Older iOS only lets sound out once something has played inside a tap: a silent instant.
  try {
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    /* nothing to unlock */
  }
  return ctx;
}

/**
 * Resolves true once the sound output is on, or false after waitMs.
 * After a tap the phone can take a moment to switch its sound on: a line waits for it
 * rather than being lost.
 */
export function whenRunning(waitMs = 3000) {
  if (!ctx) return Promise.resolve(false);
  if (ctx.state === 'running') return Promise.resolve(true);
  ctx.resume().catch(() => {});
  return new Promise((resolve) => {
    const started = Date.now();
    const check = () => {
      if (ctx.state === 'running') resolve(true);
      else if (Date.now() - started >= waitMs) resolve(false);
      else setTimeout(check, 50);
    };
    check();
  });
}

export function audioContext() {
  return ctx;
}

export function audioOutput() {
  return master;
}

function note(freq, when, { type = 'sine', vol = 0.15, decay = 0.55, attack = 0.006 } = {}) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(vol, when + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
  osc.connect(gain).connect(master);
  osc.start(when);
  osc.stop(when + decay + 0.05);
}

const ready = () => ctx && ctx.state === 'running';

/** A soft high "ting" with the sparkle of a tooth turning clean. */
export function ting(offsetSec = 0) {
  if (!ready()) return;
  const when = ctx.currentTime + 0.02 + offsetSec;
  note(1568, when, { vol: 0.12, decay: 0.5 });
  note(3136, when, { vol: 0.03, decay: 0.3 });
  note(2349, when + 0.07, { vol: 0.1, decay: 0.6 });
  note(4699, when + 0.07, { vol: 0.02, decay: 0.3 });
}

/** Four rising notes and a shimmer, at the end of the 3 minutes (about 1.5 s). */
export function fanfare() {
  if (!ready()) return;
  const when = ctx.currentTime + 0.03;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
    note(freq, when + i * 0.12, { type: 'triangle', vol: 0.16, decay: i === 3 ? 1.4 : 0.5 }),
  );
  note(2093, when + 0.5, { vol: 0.06, decay: 1.2 });
}
