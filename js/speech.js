/**
 * Spoken instructions with the phone's built-in voice (Web Speech API).
 *
 * Lines are { id, text }. The id isn't used here but lets recorded audio files
 * replace the built-in voice line by line later, behind the same say()/cancel().
 *
 * say() modes:
 *   queue  speak after whatever is being said now
 *   flush  drop lines still waiting, then speak after the current one
 *   ifIdle speak only if nothing is being said or waiting
 */

/** Apple's novelty voices: fun, but not for instructions. */
const NOVELTY = /^(eddy|flo|grandma|grandpa|grand-mère|grand-père|jacques|reed|rocko|sandy|shelley|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i;

function frenchScore(voice) {
  const lang = (voice.lang || '').toLowerCase().replace('_', '-');
  let score = 0;
  if (lang === 'fr-ch') score += 4;
  else if (lang === 'fr-fr') score += 3;
  else if (lang.startsWith('fr')) score += 1;
  if (/(premium|enhanced|amélioré|améliorée|neural|natural)/i.test(voice.name)) score += 3;
  if (NOVELTY.test(voice.name)) score -= 5;
  if (voice.localService) score += 1;
  return score;
}

export function isFrench(voice) {
  return (voice.lang || '').toLowerCase().startsWith('fr');
}

/** Generous upper bound for how long a line takes, in case the browser never reports the end. */
function maxDurationMs(text, rate) {
  return (text.length * 90) / Math.max(rate, 0.5) + 2500;
}

export class SpeechVoice {
  constructor(synth = globalThis.speechSynthesis) {
    this.synth = synth || null;
    this.queue = [];
    this.current = null;
    this.generation = 0;
    this.voices = [];
    this.voice = null;
    this.rate = 1;
  }

  get supported() {
    return !!this.synth && typeof globalThis.SpeechSynthesisUtterance !== 'undefined';
  }

  get busy() {
    return !!this.current || this.queue.length > 0;
  }

  /** Voices load asynchronously, and on iOS the voiceschanged event is unreliable: poll briefly. */
  async loadVoices() {
    if (!this.supported) return [];
    for (let i = 0; i < 20; i += 1) {
      this.voices = this.synth.getVoices();
      if (this.voices.length) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return this.voices;
  }

  /** French voices, best first. */
  frenchVoices() {
    return this.voices.filter(isFrench).sort((a, b) => frenchScore(b) - frenchScore(a));
  }

  configure({ voiceURI, rate }) {
    const french = this.frenchVoices();
    this.voice = french.find((v) => v.voiceURI === voiceURI) || french[0] || null;
    this.rate = rate || 1;
  }

  say(line, { mode = 'queue' } = {}) {
    if (!this.supported || !line?.text) return Promise.resolve(false);
    if (mode === 'ifIdle' && this.busy) return Promise.resolve(false);
    if (mode === 'flush') this._dropWaiting();
    return new Promise((resolve) => {
      this.queue.push({ line, resolve });
      // Speak right away when idle: the first line must start inside the tap that started the session (iOS).
      if (!this.current) this._next();
    });
  }

  /** Stops speaking now and forgets everything waiting. */
  cancel() {
    this.generation += 1;
    this._dropWaiting();
    if (this.current) {
      this.current.resolve(false);
      this.current = null;
    }
    // Only when needed: on some browsers a cancel right before speak() swallows the new line.
    if (this.supported && (this.synth.speaking || this.synth.pending)) this.synth.cancel();
  }

  _dropWaiting() {
    for (const item of this.queue) item.resolve(false);
    this.queue = [];
  }

  _next() {
    const item = this.queue.shift();
    if (!item) {
      this.current = null;
      return;
    }
    const generation = this.generation;
    const utterance = new SpeechSynthesisUtterance(item.line.text);
    utterance.lang = this.voice?.lang || 'fr-FR';
    if (this.voice) utterance.voice = this.voice;
    utterance.rate = this.rate;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      item.resolve(true);
      if (generation !== this.generation) return; // cancelled meanwhile
      this.current = null;
      this._next();
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    const watchdog = setTimeout(finish, maxDurationMs(item.line.text, this.rate));

    // Keep a reference to the utterance: Safari can drop its events if it is garbage-collected.
    this.current = { ...item, utterance };
    this.synth.speak(utterance);
  }
}
