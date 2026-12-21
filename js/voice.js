/**
 * The voice: recorded sound files (audio/<voice>/<id>.mp3), played one after the other,
 * never two at once. A line whose file can't be played is left out (the picture still shows
 * where to brush); the phone's own voice is never used.
 *
 * say(id) queues a line and resolves true once it has been said (false if stopped before).
 */
import { audioContext, audioOutput, whenRunning } from './sound.js';
import { estimateSec } from './talk.js';
import { NAMESPACE } from './env.js';

export const VOICES = [
  { id: 'naturelle', label: 'Naturelle' },
  { id: 'souris', label: 'Souris' },
  { id: 'robot', label: 'Robot' },
];
export const DEFAULT_VOICE = 'naturelle';
export const AUDIO_CACHE = `${NAMESPACE}-audio`;

function decode(ctx, data) {
  // Older Safari only has the callback form.
  return new Promise((resolve, reject) => {
    const result = ctx.decodeAudioData(data, resolve, reject);
    if (result?.then) result.then(resolve, reject);
  });
}

export class VoicePlayer {
  constructor({ script, fetchImpl = (...args) => globalThis.fetch(...args) }) {
    this.script = script;
    this.fetch = fetchImpl;
    this.manifest = null;
    this.voice = DEFAULT_VOICE;
    this.buffers = new Map(); // "voice/id" → Promise<AudioBuffer|null>
    this.queue = [];
    this.current = null;
    this.generation = 0;
  }

  async init() {
    try {
      const response = await this.fetch('audio/voices.json');
      if (response.ok) this.manifest = await response.json();
    } catch {
      this.manifest = null;
    }
    return this;
  }

  setVoice(voice) {
    this.voice = VOICES.some((v) => v.id === voice) ? voice : DEFAULT_VOICE;
  }

  _entry(id, voice = this.voice) {
    return this.manifest?.voices?.[voice]?.lines?.[id] || null;
  }

  url(id, voice = this.voice) {
    const entry = this._entry(id, voice);
    return `audio/${voice}/${id}.mp3${entry ? `?h=${entry[1]}` : ''}`;
  }

  /** Length of a line in seconds, in the current voice. */
  duration(id) {
    const entry = this._entry(id);
    return entry ? entry[0] : estimateSec(this.script.lines[id]);
  }

  /** Short sounds of the voice before the introduction and after the goodbye (the robot's beeps). */
  extra(which) {
    return this.manifest?.voices?.[this.voice]?.[which] || null;
  }

  load(id, voice = this.voice) {
    const key = `${voice}/${id}`;
    if (!this.buffers.has(key)) {
      const ctx = audioContext();
      const promise =
        ctx && this._entry(id, voice)
          ? this.fetch(this.url(id, voice))
              .then((response) => {
                if (!response.ok) throw new Error(response.status);
                return response.arrayBuffer();
              })
              .then((data) => decode(ctx, data))
              .catch(() => null)
          : Promise.resolve(null);
      this.buffers.set(key, promise);
      promise.then((buffer) => {
        if (!buffer) this.buffers.delete(key); // try again next time
      });
    }
    return this.buffers.get(key);
  }

  preload(ids) {
    return Promise.all(ids.filter(Boolean).map((id) => this.load(id)));
  }

  get busy() {
    return !!this.current || this.queue.length > 0;
  }

  say(id) {
    return new Promise((resolve) => {
      this.queue.push({ id, resolve });
      if (!this.current) this._next();
    });
  }

  async sayAll(ids) {
    let ok = true;
    for (const id of ids.filter(Boolean)) {
      // eslint-disable-next-line no-await-in-loop
      ok = await this.say(id);
      if (!ok) return false;
    }
    return ok;
  }

  /** Stops now and forgets everything waiting. */
  stop() {
    this.generation += 1;
    for (const item of this.queue) item.resolve(false);
    this.queue = [];
    if (this.current) {
      const { source, resolve, timer } = this.current;
      clearTimeout(timer);
      try {
        source?.stop();
      } catch {
        /* already stopped */
      }
      resolve(false);
      this.current = null;
    }
  }

  _next() {
    const item = this.queue.shift();
    if (!item) {
      this.current = null;
      return;
    }
    const generation = this.generation;
    this.current = item;
    let done = false;
    const finish = () => {
      if (done || generation !== this.generation) return;
      done = true;
      clearTimeout(item.timer);
      try {
        item.source?.stop(); // ended by the watchdog: make sure it is silent before the next line
      } catch {
        /* already stopped */
      }
      item.resolve(true);
      this.current = null;
      this._next();
    };

    this.play(item, generation).then((playing) => {
      if (!playing) finish();
      else item.source.onended = finish;
    });
  }

  /** Starts a line's file; false if it can't be played (not downloaded, or no sound output). */
  async play(item, generation) {
    let buffer = await this.load(item.id);
    if (!buffer && generation === this.generation) buffer = await this.load(item.id); // one more try
    if (!buffer || generation !== this.generation) return false;
    const running = await whenRunning();
    const ctx = audioContext();
    if (!running || !ctx || generation !== this.generation) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(audioOutput());
    item.source = source;
    item.timer = setTimeout(() => source.onended?.(), (buffer.duration + 1.5) * 1000);
    source.start();
    return true;
  }

  /**
   * Downloads every sound of a voice into the phone's offline store, a few at a time,
   * then removes files that are no longer used. Runs in the background.
   */
  async keepOffline(voice = this.voice) {
    if (!this.manifest || !globalThis.caches) return;
    const cache = await caches.open(AUDIO_CACHE);
    const ids = Object.keys(this.manifest.voices?.[voice]?.lines || {});
    let next = 0;
    const worker = async () => {
      while (next < ids.length) {
        const url = new URL(this.url(ids[next], voice), location.href).href;
        next += 1;
        // eslint-disable-next-line no-await-in-loop
        if (await cache.match(url)) continue;
        try {
          // eslint-disable-next-line no-await-in-loop
          const response = await this.fetch(url);
          // eslint-disable-next-line no-await-in-loop
          if (response.ok) await cache.put(url, response);
        } catch {
          /* offline: next time */
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);

    const wanted = new Set();
    for (const v of VOICES) {
      for (const id of Object.keys(this.manifest.voices?.[v.id]?.lines || {})) {
        wanted.add(new URL(this.url(id, v.id), location.href).href);
      }
    }
    for (const request of await cache.keys()) {
      if (!wanted.has(request.url)) await cache.delete(request);
    }
  }
}
