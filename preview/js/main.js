import { APP_VERSION } from './version.js';
import { IS_PREVIEW } from './env.js';
import { BrushingSession } from './session.js';
import { fanfare, ting, unlockAudio } from './sound.js';
import { VoicePlayer } from './voice.js';
import { LinePicker, planBrushing, planEnd, planIntro, planResume } from './talk.js';
import { ScreenAwake } from './wakelock.js';
import { MouthView } from './mouth.js';
import { Ring, PhaseStrip, injectIcons } from './ui.js';
import { Journal, summarize } from './journal.js';
import { SettingsScreen } from './settings.js';
import { LocalLogStore, LocalProfileStore, LocalSettingsStore, createEntry } from './store.js';
import { dateKey, formatClock, toLocalISO } from './time.js';

const $ = (selector) => document.querySelector(selector);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Saves the time brushed so far at least this often (ms), in case the app is closed. */
const SAVE_EVERY_MS = 5000;
/** A line that comes due later than this (s) is skipped, unless it says where to brush. */
const LATE_SEC = 1.5;
/** Restart is offered on the pause screen during the first seconds of brushing only. */
const RESTART_WITHIN_SEC = 30;

const app = {
  version: APP_VERSION,
  script: null,
  child: null,
  today: {},
  voice: null,
  awake: new ScreenAwake(),
  log: new LocalLogStore(localStorage),
  profiles: new LocalProfileStore(localStorage),
  settings: new LocalSettingsStore(localStorage),

  onChildChanged() {
    refreshHome();
  },

  /** Sounds of the chosen voice kept on the phone for offline use (in the background). */
  keepVoiceOffline() {
    setTimeout(() => app.voice.keepOffline().catch(() => {}), 1500);
  },
};

let mouth;
let ring;
let phases;
let journal;
let settingsScreen;

let currentScreen = null;
let reloadWhenHome = false;

function show(name) {
  currentScreen = name;
  document.querySelectorAll('.screen').forEach((node) => {
    node.hidden = node.id !== `screen-${name}`;
  });
  window.scrollTo(0, 0);
  reloadIfHome();
}

/* ---------- Updates ---------- */

/** Shows a newly installed version: reloads as soon as she is on the start screen, never while brushing. */
function reloadIfHome() {
  if (reloadWhenHome && currentScreen === 'home' && !brushing.active) window.location.reload();
}

/**
 * A new version downloads itself in the background (sw.js) and then takes over; the app
 * reloads to show it. Checked at each opening and each time the app comes back to the front.
 */
function watchForUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw.controller) return; // first visit: this page is already the newest version
  sw.addEventListener('controllerchange', () => {
    reloadWhenHome = true;
    reloadIfHome();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sw.getRegistration().then((reg) => reg?.update()).catch(() => {});
  });
}

/* ---------- Brushing ---------- */

class Brushing {
  constructor() {
    this.session = null;
    this.entry = null;
    this.intro = false;
    this.paused = false;
    this.finishedAt = null;
    this.timer = null;
    this.frame = null;
    this.lastSave = 0;
  }

  get active() {
    return !!this.session;
  }

  /**
   * Called directly from the Start tap, or the Restart tap: sound must be started inside it (iOS).
   * A restart begins the 3 minutes again without the day's greeting, in the same calendar entry.
   */
  start({ restart = false } = {}) {
    if (this.active !== restart) return;
    unlockAudio();
    app.awake.enable();
    app.voice.stop();
    this.stopDrawing();
    clearInterval(this.timer);
    this.timer = null;
    const run = (this.run = (this.run || 0) + 1); // a later start or restart makes this one stale
    const heard = restart ? [...this.introIds, ...this.talk.slice(0, this.talkIndex).map((l) => l.id)] : [];

    const now = new Date();
    const { script, voice } = app;
    this.session = new BrushingSession(script, { onEvent: (event) => this.onEvent(event) });
    this.totalSec = this.session.totalSec;
    this.phaseBounds = script.phases.map((_, i) => {
      const zones = this.session.zones.filter((z) => z.phaseIndex === i);
      return { start: zones[0].start, end: zones[zones.length - 1].end };
    });

    // Everything the voice will say this time, picked now (and not the same as last time,
    // or, after a restart, not what she has just heard).
    this.picker = new LinePicker({ avoid: restart ? heard : app.settings.get().lastLines || [] });
    const introIds = restart
      ? [this.picker.pick(script.pools.start)]
      : planIntro(script, this.picker, {
          date: now,
          birthday: app.child.birthday || null,
          morningDone: app.today.morning === 'completed',
        });
    this.introIds = introIds;
    this.talk = planBrushing(script, this.picker, { duration: (id) => voice.duration(id) });
    this.talkIndex = 0;
    this.endIds = planEnd(script, this.picker, { date: now });
    app.settings.set({ lastLines: [...this.picker.used] });

    const before = restart ? null : voice.extra('before');
    const after = voice.extra('after');
    const intro = [before, ...introIds].filter(Boolean);
    voice.preload(intro).then(() => voice.preload([...this.talk.map((l) => l.id), ...this.endIds, after]));

    const entry = createEntry({ childId: app.child.id, plannedSec: this.totalSec, appVersion: APP_VERSION, start: now });
    // After a restart the calendar keeps one session: the new start replaces the first try.
    this.entry = restart ? { ...entry, id: this.entry.id } : entry;
    app.log.put(this.entry);

    this.intro = true;
    this.paused = false;
    this.finishedAt = null;
    this.lastT = 0;
    this.wall = 0;
    mouth.setup(this.session.zones);
    mouth.setPaused(false);
    phases.set(-1);
    ring.set([0, 0, 0]);
    $('#ring-time').textContent = formatClock(this.totalSec);
    $('#pause-overlay').hidden = true;
    $('#btn-pause').hidden = false;
    show('brush');
    this.loop();

    // The 3 minutes start once the introduction has been said (or after a while if it doesn't play).
    const longest = intro.reduce((sum, id) => sum + voice.duration(id) + 0.5, 6);
    Promise.race([voice.sayAll(intro), delay(longest * 1000)]).then(() => {
      if (this.run === run && this.intro && !this.paused && this.active) this.beginTimer();
    });
  }

  /** Called from the Restart tap on the pause screen. */
  restart() {
    if (!this.active || !this.paused || this.brushedSec() > RESTART_WITHIN_SEC) return;
    this.start({ restart: true });
  }

  brushedSec() {
    return this.intro ? 0 : this.session.elapsedSec(performance.now());
  }

  beginTimer() {
    this.intro = false;
    this.lastSave = performance.now();
    this.session.start(performance.now());
    this.timer = setInterval(() => this.tick(), 100);
  }

  tick() {
    if (!this.session) return;
    const now = performance.now();
    this.session.tick(now);
    if (!this.session) return; // finished during this tick
    this.speak(this.session.elapsedSec(now));
    if (now - this.lastSave > SAVE_EVERY_MS) this.save();
  }

  /** Says the planned lines that are due. */
  speak(elapsed) {
    while (this.talkIndex < this.talk.length && this.talk[this.talkIndex].at <= elapsed) {
      const line = this.talk[this.talkIndex];
      this.talkIndex += 1;
      if (line.keep) app.voice.say(line.id);
      else if (!app.voice.busy && elapsed - line.at <= LATE_SEC) app.voice.say(line.id);
    }
  }

  onEvent(event) {
    switch (event.type) {
      case 'zone':
        phases.set(event.zone.phaseIndex);
        this.save();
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
    app.voice.stop();
    if (!this.intro) this.session.pause(performance.now());
    mouth.setPaused(true);
    $('#btn-restart').hidden = this.brushedSec() > RESTART_WITHIN_SEC;
    $('#pause-overlay').hidden = false;
    this.save();
  }

  /** Called from the Resume tap. */
  resume() {
    if (!this.active || !this.paused) return;
    unlockAudio();
    app.awake.enable();
    this.paused = false;
    mouth.setPaused(false);
    $('#pause-overlay').hidden = true;
    if (this.intro) {
      this.beginTimer();
      return;
    }
    this.session.resume(performance.now());
    app.voice.sayAll(planResume(app.script, this.picker, this.session.zoneIndex));
  }

  stop() {
    if (!this.active) return;
    // eslint-disable-next-line no-alert
    if (!window.confirm('Arrêter le brossage ?')) return;
    if (!this.intro) this.session.stop(performance.now());
    this.end('interrupted');
    app.voice.stop();
    this.stopDrawing();
    refreshHome();
    show('home');
  }

  finish() {
    this.end('completed');
    this.finishedAt = performance.now();
    app.voice.stop();
    phases.set(3);
    $('#btn-pause').hidden = true;
    fanfare();
    const [ending, ...rest] = this.endIds;
    const after = app.voice.extra('after');
    const finishedAt = this.finishedAt;
    // The clean teeth sparkle while "bravo" is said, then the Bravo screen.
    delay(1300)
      .then(() => Promise.race([app.voice.say(ending), delay(6000)]))
      .then(() => {
        if (this.finishedAt !== finishedAt) return; // a new session has started
        this.stopDrawing();
        celebrate();
        app.voice.sayAll([...rest, after]);
      });
  }

  end(status) {
    clearInterval(this.timer);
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

  /** Animation: ring, remaining time, mouth picture, and a "ting" for each tooth turning clean. */
  loop() {
    let last = null;
    const draw = (now) => {
      const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      let t;
      if (this.finishedAt != null) t = this.totalSec + (now - this.finishedAt) / 1000;
      else if (this.session) t = this.session.elapsedSec(now);
      else return;
      if (!this.paused) this.wall += dt;
      const shown = Math.min(t, this.totalSec);
      ring.set(this.phaseBounds.map((b) => (shown - b.start) / (b.end - b.start)));
      $('#ring-time').textContent = formatClock(this.totalSec - shown);
      mouth.render(t, this.wall, { still: this.intro || this.paused || reducedMotion() });
      if (!this.intro && !this.paused) {
        const count = mouth.tingsBetween(this.lastT, t);
        for (let i = 0; i < count; i += 1) ting(i * 0.12);
      }
      this.lastT = t;
      this.frame = requestAnimationFrame(draw);
    };
    this.frame = requestAnimationFrame(draw);
  }

  stopDrawing() {
    cancelAnimationFrame(this.frame);
    this.frame = null;
    this.finishedAt = null;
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
  app.today = summarize(await app.log.list())[dateKey(new Date())] || {};
  for (const slot of ['morning', 'evening']) {
    const node = document.querySelector(`.today-slot[data-slot="${slot}"]`);
    node.className = `today-slot ${app.today[slot] || 'none'}`;
  }
}

/* ---------- Start-up ---------- */

async function init() {
  injectIcons(document);
  mouth = new MouthView($('#mouth'));
  ring = new Ring($('#ring'), 3);
  phases = new PhaseStrip($('#phases'));
  journal = new Journal({ root: $('#screen-journal'), log: app.log });

  const response = await fetch('data/script.json');
  app.script = await response.json();
  app.voice = await new VoicePlayer({ script: app.script }).init();
  app.voice.setVoice(app.settings.get().voice);
  app.child = await app.profiles.current();
  await app.log.closeUnfinished();
  settingsScreen = new SettingsScreen({ root: $('#screen-settings'), app });

  $('#btn-start').addEventListener('click', () => brushing.start());
  $('#btn-pause').addEventListener('click', () => brushing.pause());
  $('#btn-resume').addEventListener('click', () => brushing.resume());
  $('#btn-stop').addEventListener('click', () => brushing.stop());
  $('#btn-restart').addEventListener('click', () => brushing.restart());
  $('#btn-done-home').addEventListener('click', () => {
    app.voice.stop();
    refreshHome();
    show('home');
  });
  document.querySelectorAll('[data-nav]').forEach((button) => {
    button.addEventListener('click', async () => {
      const target = button.dataset.nav;
      if (target !== 'settings') app.voice.stop();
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

  $('#app-version').textContent = IS_PREVIEW ? `${APP_VERSION} (copie de test)` : APP_VERSION;
  await refreshHome();
  show('home');

  if ('serviceWorker' in navigator) {
    watchForUpdates();
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  app.keepVoiceOffline();
}

init();
