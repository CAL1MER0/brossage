import { APP_VERSION } from './version.js';
import { BrushingSession } from './session.js';
import { SpeechVoice } from './speech.js';
import { Chime } from './sound.js';
import { ScreenAwake } from './wakelock.js';
import { MouthView } from './mouth.js';
import { Ring, PhaseStrip, injectIcons } from './ui.js';
import { Journal, summarize } from './journal.js';
import { SettingsScreen } from './settings.js';
import { LocalLogStore, LocalProfileStore, LocalSettingsStore, createEntry } from './store.js';
import { dateKey, formatClock, toLocalISO } from './time.js';

const $ = (selector) => document.querySelector(selector);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Saves the time brushed so far at least this often (ms), in case the app is closed. */
const SAVE_EVERY_MS = 5000;

const app = {
  version: APP_VERSION,
  sequence: null,
  child: null,
  voice: new SpeechVoice(),
  chime: new Chime(),
  awake: new ScreenAwake(),
  log: new LocalLogStore(localStorage),
  profiles: new LocalProfileStore(localStorage),
  settings: new LocalSettingsStore(localStorage),

  /** Fills in {name}: "Coucou{name} !" → "Coucou Léa !" or "Coucou !" */
  lineFor(line) {
    const name = app.child?.name?.trim();
    return { ...line, text: line.text.replaceAll('{name}', name ? ` ${name}` : '') };
  },

  onChildChanged() {
    refreshHome();
  },
};

let mouth;
let ring;
let phases;
let journal;
let settingsScreen;

function show(name) {
  document.querySelectorAll('.screen').forEach((screen) => {
    screen.hidden = screen.id !== `screen-${name}`;
  });
  window.scrollTo(0, 0);
}

/* ---------- Brushing ---------- */

class Brushing {
  constructor() {
    this.session = null;
    this.entry = null;
    this.intro = false;
    this.paused = false;
    this.timer = null;
    this.frame = null;
    this.lastSave = 0;
  }

  get active() {
    return !!this.session;
  }

  /** Called directly from the Start tap: sound and voice must be started inside it (iOS). */
  start() {
    if (this.active) return;
    app.chime.unlock();
    app.awake.enable();
    app.voice.cancel();

    this.session = new BrushingSession(app.sequence, { onEvent: (event) => this.onEvent(event) });
    this.phaseBounds = app.sequence.phases.map((_, i) => {
      const zones = this.session.zones.filter((z) => z.phaseIndex === i);
      return { start: zones[0].start, end: zones[zones.length - 1].end };
    });
    this.entry = createEntry({ childId: app.child.id, plannedSec: this.session.totalSec, appVersion: APP_VERSION });
    app.log.put(this.entry);

    this.intro = true;
    this.paused = false;
    mouth.clear();
    mouth.setPaused(false);
    phases.set(-1);
    ring.set([0, 0, 0]);
    $('#ring-time').textContent = formatClock(this.session.totalSec);
    $('#pause-overlay').hidden = true;
    show('brush');

    const introSpoken = app.voice.say(app.lineFor(app.sequence.intro), { mode: 'flush' });
    this.loop();
    // The 3 minutes start once the intro has been said (or after a while if the voice doesn't answer).
    Promise.race([introSpoken, delay(app.voice.supported ? 9000 : 1500)]).then(() => {
      if (this.intro && !this.paused && this.active) this.beginTimer();
    });
  }

  beginTimer() {
    this.intro = false;
    this.lastSave = performance.now();
    this.session.start(performance.now());
    this.timer = setInterval(() => {
      if (!this.session) return;
      const now = performance.now();
      this.session.tick(now);
      if (this.session && now - this.lastSave > SAVE_EVERY_MS) this.save();
    }, 200);
  }

  onEvent(event) {
    switch (event.type) {
      case 'zone':
        mouth.showZone(event.zone);
        phases.set(event.zone.phaseIndex);
        if (event.zone !== this.session.zones[0]) app.chime.play();
        app.voice.say(app.lineFor(event.zone.say), { mode: 'flush' });
        this.save();
        break;
      case 'cue':
        app.voice.say(app.lineFor(event.line));
        break;
      case 'encourage':
        app.voice.say(app.lineFor(event.line), { mode: 'ifIdle' });
        break;
      case 'resumed':
        app.voice.say(app.lineFor(app.sequence.resume), { mode: 'flush' });
        app.voice.say(app.lineFor(event.zone.short));
        break;
      case 'finished':
        this.finish();
        break;
      default:
        break;
    }
  }

  pause() {
    if (!this.active || this.paused) return;
    this.paused = true;
    app.voice.cancel();
    if (!this.intro) this.session.pause(performance.now());
    mouth.setPaused(true);
    $('#pause-overlay').hidden = false;
    this.save();
  }

  /** Called from the Resume tap. */
  resume() {
    if (!this.active || !this.paused) return;
    app.chime.unlock();
    app.awake.enable();
    this.paused = false;
    mouth.setPaused(false);
    $('#pause-overlay').hidden = true;
    if (this.intro) this.beginTimer();
    else this.session.resume(performance.now());
  }

  stop() {
    if (!this.active) return;
    // eslint-disable-next-line no-alert
    if (!window.confirm('Arrêter le brossage ?')) return;
    if (!this.intro) this.session.stop(performance.now());
    this.end('interrupted');
    app.voice.cancel();
    refreshHome();
    show('home');
  }

  finish() {
    this.end('completed');
    app.voice.say(app.lineFor(app.sequence.end), { mode: 'flush' });
    celebrate();
  }

  end(status) {
    clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
    this.timer = null;
    app.awake.disable();
    const now = new Date();
    Object.assign(this.entry, {
      status,
      endedAt: toLocalISO(now),
      updatedAt: toLocalISO(now),
      brushedSec: Math.round(this.session.elapsedSec(performance.now())),
    });
    app.log.put(this.entry);
    this.session = null;
    this.intro = false;
    this.paused = false;
  }

  save() {
    if (!this.session || !this.entry) return;
    this.lastSave = performance.now();
    this.entry.brushedSec = Math.round(this.session.elapsedSec(performance.now()));
    this.entry.updatedAt = toLocalISO(new Date());
    app.log.put(this.entry);
  }

  /** Animation: ring, remaining time, brush. */
  loop() {
    const draw = () => {
      if (!this.session) return;
      const now = performance.now();
      const elapsed = this.session.elapsedSec(now);
      ring.set(this.phaseBounds.map((b) => (elapsed - b.start) / (b.end - b.start)));
      $('#ring-time').textContent = formatClock(this.session.totalSec - elapsed);
      const zone = this.session.zone;
      if (zone && !this.paused) mouth.render((elapsed - zone.start) / zone.seconds, now);
      this.frame = requestAnimationFrame(draw);
    };
    this.frame = requestAnimationFrame(draw);
  }
}

const brushing = new Brushing();

function celebrate() {
  const name = app.child?.name?.trim();
  $('#done-title').textContent = name ? `Bravo ${name} !` : 'Bravo !';
  const confetti = $('#confetti');
  const colors = ['#FF7A59', '#14B8D8', '#7C5CFF', '#FFC233', '#22B573'];
  confetti.innerHTML = Array.from({ length: 36 }, (_, i) => {
    const left = Math.random() * 100;
    const delayS = Math.random() * 0.8;
    const color = colors[i % colors.length];
    const rotate = Math.round(Math.random() * 360);
    return `<i style="left:${left}%;background:${color};animation-delay:${delayS}s;--r:${rotate}deg"></i>`;
  }).join('');
  show('done');
}

/* ---------- Home ---------- */

async function refreshHome() {
  const name = app.child?.name?.trim();
  $('#home-greeting').textContent = name ? `Coucou ${name} !` : 'Coucou !';
  const today = summarize(await app.log.list())[dateKey(new Date())] || {};
  for (const slot of ['morning', 'evening']) {
    const node = document.querySelector(`.today-slot[data-slot="${slot}"]`);
    node.className = `today-slot ${today[slot] || 'none'}`;
  }
}

/* ---------- Start-up ---------- */

async function init() {
  injectIcons(document);
  mouth = new MouthView($('#mouth'));
  ring = new Ring($('#ring'), 3);
  phases = new PhaseStrip($('#phases'));
  journal = new Journal({ root: $('#screen-journal'), log: app.log });
  settingsScreen = new SettingsScreen({ root: $('#screen-settings'), app });

  const response = await fetch('data/sequence.json');
  app.sequence = await response.json();
  app.child = await app.profiles.current();
  await app.log.closeUnfinished();

  app.voice.loadVoices().then(() => app.voice.configure(app.settings.get()));

  $('#btn-start').addEventListener('click', () => brushing.start());
  $('#btn-pause').addEventListener('click', () => brushing.pause());
  $('#btn-resume').addEventListener('click', () => brushing.resume());
  $('#btn-stop').addEventListener('click', () => brushing.stop());
  $('#btn-done-home').addEventListener('click', () => {
    app.voice.cancel();
    refreshHome();
    show('home');
  });
  document.querySelectorAll('[data-nav]').forEach((button) => {
    button.addEventListener('click', async () => {
      const target = button.dataset.nav;
      if (target === 'journal') await journal.open();
      if (target === 'settings') await settingsScreen.open();
      if (target === 'home') await refreshHome();
      show(target);
    });
  });

  // Leaving the app (or locking the phone) pauses; the session waits on the pause screen.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') brushing.pause();
  });

  $('#app-version').textContent = APP_VERSION;
  await refreshHome();
  show('home');

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
