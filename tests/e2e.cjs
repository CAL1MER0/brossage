// End-to-end run in Chromium emulating an iPhone, with a fake clock and a fake audio output
// that records which recording plays, and when.
// Usage: node tests/e2e.cjs [screenshot-dir]
// Serves the app itself on a free port; needs Playwright with Chromium.
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium, devices } = require('playwright');

const root = path.join(__dirname, '..');
const shots = process.argv[2] || null;
const script = JSON.parse(fs.readFileSync(path.join(root, 'data/script.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'audio/voices.json'), 'utf8'));
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg',
};

/** Set to a version number to serve a pretend newer version of the app (sw.js and js/version.js). */
let newerVersion = null;

function serve() {
  const server = http.createServer((req, res) => {
    // The same files are also served under /preview/, like the test copy on GitHub Pages.
    const url = decodeURIComponent(req.url.split('?')[0]).replace(/^\/preview\//, '/');
    const file = path.join(root, url.endsWith('/') ? `${url}index.html` : url);
    if (!file.startsWith(root) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    if (newerVersion && (url === '/sw.js' || url === '/js/version.js')) {
      res.end(fs.readFileSync(file, 'utf8').split(version).join(newerVersion));
      return;
    }
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

/**
 * Runs in the page: an AudioContext that "plays" each recording for its real length on the
 * page's (fake) clock and logs it, and counts the "ting" and fanfare notes.
 */
function fakeAudio({ voices, startDelayMs = 0 }) {
  window.__played = []; // { voice, id, t }
  window.__spoken = []; // the phone's own voice: must stay empty
  if (window.speechSynthesis) window.speechSynthesis.speak = (u) => window.__spoken.push(u.text);
  window.__tings = 0;
  window.__fanfares = 0;
  const arrayBuffer = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function tagged() {
    const data = await arrayBuffer.call(this);
    data.__url = this.url;
    return data;
  };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  class FakeAudioContext {
    constructor() {
      // Like an iPhone: the sound output can take a moment to switch on after the tap.
      this.state = startDelayMs ? 'suspended' : 'running';
      this.destination = {};
      this.sampleRate = 24000;
    }

    get currentTime() {
      return performance.now() / 1000;
    }

    resume() {
      if (this.state !== 'running' && !this.starting) {
        this.starting = true;
        setTimeout(() => {
          this.state = 'running';
        }, startDelayMs);
      }
      return Promise.resolve();
    }

    createBuffer() {
      return { silent: true };
    }

    createGain() {
      return { gain: param(), connect: (node) => node };
    }

    createOscillator() {
      const osc = { type: 'sine', frequency: { value: 0 }, connect: (node) => node, stop() {} };
      osc.start = () => {
        if (osc.frequency.value === 1568) window.__tings += 1;
        if (osc.type === 'triangle' && osc.frequency.value === 523.25) window.__fanfares += 1;
      };
      return osc;
    }

    createBufferSource() {
      const source = {
        buffer: null,
        connect() {},
        start() {
          if (source.buffer.silent) return;
          if (window.__ctxState && window.__ctxState() !== 'running') window.__playedWhileOff = true;
          const { voice, id, duration } = source.buffer;
          window.__played.push({ voice, id, t: performance.now() });
          source.timer = setTimeout(() => source.onended?.(), duration * 1000);
        },
        stop() {
          clearTimeout(source.timer);
        },
      };
      return source;
    }

    decodeAudioData(data, ok) {
      const [, voice, id] = data.__url.match(/audio\/([a-z]+)\/([^/?]+)\.mp3/);
      const buffer = { voice, id, duration: voices[voice].lines[id][0] };
      ok?.(buffer);
      return Promise.resolve(buffer);
    }
  }
  let made = null;
  window.__ctxState = () => made?.state;
  window.AudioContext = class extends FakeAudioContext {
    constructor() {
      super();
      made = this;
    }
  };
  window.webkitAudioContext = undefined;
}

async function main() {
  const server = await serve();
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices['iPhone 13'], locale: 'fr-CH', timezoneId: 'Europe/Zurich', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(fakeAudio, { voices: manifest.voices });
  await page.clock.install({ time: new Date('2026-12-21T07:30:00+01:00') }); // a Monday morning
  await page.goto(base);
  await page.waitForSelector('#screen-home:not([hidden])');
  const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
  const entries = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('brossage.log.v1') || '{}')));
  const played = () => page.evaluate(() => window.__played.map((p) => ({ ...p })));
  const ids = async () => (await played()).map((p) => p.id);
  const isIn = (pool) => (id) => pool.includes(id);
  await shot('01-home');

  // --- A full session, with a pause ---
  await page.click('#btn-start');
  assert.equal(await page.isVisible('#screen-brush'), true);
  await page.clock.runFor(1_000);
  await shot('02-intro');
  assert.equal(await page.textContent('#ring-time'), '3:00', 'the introduction is not counted');
  await page.clock.runFor(9_000);
  let said = await ids();
  assert.ok(script.intro.weekday[1].includes(said[0]), `Monday greeting first, not ${said[0]}`);
  assert.ok(script.pools.morning.includes(said[1]), said[1]);
  assert.ok(script.pools.start.includes(said[2]), said[2]);
  assert.ok(said[3].startsWith('z1-where-'), `then zone 1: ${said[3]}`);
  const introEnd = (await played())[3].t;

  // Every zone, a few seconds in: one picture each.
  const zoneShots = [
    [6, '03-z1-chewing-top-right'],
    [21, '04-z2-chewing-top-left'],
    [36, '05-z3-chewing-bottom-left'],
    [51, '06-z4-chewing-bottom-right'],
  ];
  const elapsed = () => page.evaluate((t0) => (performance.now() - t0) / 1000, introEnd);
  for (const [at, name] of zoneShots) {
    await page.clock.runFor(Math.round((at - (await elapsed())) * 1000));
    await shot(name);
  }

  // Pause in zone 4 for 20 s: the time stops, the voice is quiet, then "on continue" and where.
  await page.click('#btn-pause');
  const beforePause = await page.textContent('#ring-time');
  const countBefore = (await played()).length;
  await page.clock.runFor(20_000);
  assert.equal(await page.textContent('#ring-time'), beforePause, 'paused time is not counted');
  assert.equal((await played()).length, countBefore, 'silence while paused');
  await shot('07-paused');
  await page.click('#btn-resume');
  await page.clock.runFor(4_000);
  said = await ids();
  const resumed = said.slice(countBefore, countBefore + 2);
  assert.ok(script.pools.restart.includes(resumed[0]), resumed.join());
  assert.ok(resumed[1].startsWith('z4-back-'), resumed.join());

  const brushedAt = async () => 180 - (await page.evaluate(() => {
    const [m, s] = document.querySelector('#ring-time').textContent.split(':').map(Number);
    return m * 60 + s;
  }));
  for (const [at, name] of [
    [68, '08-z5-outer-right'],
    [98, '09-z6-outer-left'],
    [126, '10-z7-inner-top-right'],
    [141, '11-z8-inner-top-left'],
    [156, '12-z9-inner-bottom-left'],
    [171, '13-z10-inner-bottom-right'],
  ]) {
    await page.clock.runFor(Math.max(0, at - (await brushedAt())) * 1000);
    await shot(name);
  }
  await page.clock.runFor((180 - (await brushedAt())) * 1000 + 1_400);
  assert.equal(await page.evaluate(() => window.__fanfares), 1, 'one fanfare at the end');
  await shot('14-all-clean');
  await page.waitForSelector('#screen-done:not([hidden])', { timeout: 1000 }).catch(() => {});
  await page.clock.runFor(4_000);
  await page.waitForSelector('#screen-done:not([hidden])');
  await page.clock.runFor(6_000);
  await shot('15-done');

  const log1 = await played();
  said = log1.map((p) => p.id);
  // Every zone's "where" line, in order; no line twice except the restart reminders.
  const wheres = said.filter((id) => /^z\d+-where-/.test(id)).map((id) => id.split('-')[0]);
  assert.deepEqual(wheres, ['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9', 'z10']);
  assert.equal(new Set(said).size, said.length, `a line was said twice:\n${said.join('\n')}`);
  assert.ok(said.some(isIn(script.pools.advice)), 'some advice');
  assert.ok(said.some((id) => id.startsWith('countdown-')), 'the countdown');
  const tail = said.slice(-3);
  assert.ok(script.pools.ending.includes(tail[0]) && script.pools.spit.includes(tail[1]) && script.pools.byeMorning.includes(tail[2]), tail.join());
  assert.deepEqual([...new Set(log1.map((p) => p.voice))], ['naturelle']);
  // Lines never overlap.
  for (let i = 1; i < log1.length; i += 1) {
    const prev = log1[i - 1];
    assert.ok(log1[i].t >= prev.t + manifest.voices.naturelle.lines[prev.id][0] * 1000 - 1, `${prev.id} overlaps ${log1[i].id}`);
  }
  const tings = await page.evaluate(() => window.__tings);
  assert.ok(tings >= 30 && tings <= 40, `${tings} tings`);
  console.log(`session: ${said.length} lines, ${tings} tings`);

  let log = await entries();
  assert.equal(log.length, 1);
  assert.equal(log[0].status, 'completed');
  assert.equal(log[0].brushedSec, 180);
  assert.equal(log[0].slot, 'morning');

  await page.click('#btn-done-home');
  await page.waitForSelector('#screen-home:not([hidden])');
  assert.equal(await page.getAttribute('.today-slot[data-slot="morning"]', 'class'), 'today-slot completed');
  await shot('16-home-after');

  // --- Evening: the nod to this morning; stopped early, then a session cut off by closing the app ---
  await page.clock.setSystemTime(new Date('2026-12-21T19:40:00+01:00'));
  let mark = (await played()).length;
  await page.click('#btn-start');
  await page.clock.runFor(30_000);
  said = (await ids()).slice(mark);
  assert.ok(script.pools.evening.includes(said[1]), said[1]);
  assert.ok(script.pools.nod.includes(said[2]), `the nod to this morning: ${said[2]}`);
  await page.click('#btn-pause');
  await page.click('#btn-stop');
  await page.waitForSelector('#screen-home:not([hidden])');
  log = await entries();
  const stopped = log.find((e) => e.slot === 'evening');
  assert.equal(stopped.status, 'interrupted');
  assert.ok(stopped.brushedSec > 15 && stopped.brushedSec < 30, `brushed ${stopped.brushedSec}`);

  await page.click('#btn-start');
  await page.clock.runFor(20_000);
  await page.reload();
  await page.waitForSelector('#screen-home:not([hidden])');
  log = await entries();
  assert.equal(log.length, 3);
  assert.equal(log.filter((e) => e.status === 'interrupted').length, 2, 'the cut-off session is closed on restart');

  // --- Journal ---
  await page.click('[data-nav="journal"]');
  await page.waitForSelector('#screen-journal:not([hidden])');
  assert.equal(await page.textContent('.cal-title'), 'Décembre 2026');
  const marks = await page.$$eval('[data-date="2026-12-21"] .mark', (n) => n.map((m) => m.className));
  assert.deepEqual(marks, ['mark completed', 'mark interrupted']);
  assert.equal(await page.locator('.cal-details .entry').count(), 3);
  await shot('17-journal');

  // --- Settings: name on screen only, birthday, voice ---
  await page.click('#screen-journal [data-nav="home"]');
  await page.click('[data-nav="settings"]');
  await page.waitForSelector('#screen-settings:not([hidden])');
  assert.deepEqual(await page.$$eval('.voice-choice', (b) => b.map((x) => [x.textContent, x.getAttribute('aria-checked')])), [
    ['Naturelle', 'true'], ['Souris', 'false'], ['Robot', 'false'],
  ]);
  await page.fill('#set-name', 'Léa');
  await page.locator('#set-name').blur();
  await page.selectOption('#set-bday-day', '22');
  await page.selectOption('#set-bday-month', '12');
  mark = (await played()).length;
  await page.click('.voice-choice[data-voice="robot"]');
  // Files not loaded in advance arrive in real time, while the page's clock is fake: step both.
  for (let i = 0; i < 60 && (await played()).length < mark + 2; i += 1) {
    await page.clock.runFor(300);
    await page.waitForTimeout(30);
  }
  assert.deepEqual((await played()).slice(mark).map((p) => `${p.voice}/${p.id}`), ['robot/fx-in', 'robot/start-1']);
  // The robot's droid chirp says hello before; there is nothing after.
  await shot('18-settings');
  await page.click('#screen-settings [data-nav="home"]');
  assert.equal(await page.textContent('#home-greeting'), 'Coucou Léa !');
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('brossage.profiles.v1'))[0]);
  assert.deepEqual(profile.birthday, { day: 22, month: 12 });

  // --- Her birthday, with the robot voice; the name is never spoken ---
  await page.clock.setSystemTime(new Date('2026-12-22T07:20:00+01:00'));
  mark = (await played()).length;
  await page.click('#btn-start');
  await page.clock.runFor(12_000);
  const birthdayRun = (await played()).slice(mark);
  assert.equal(birthdayRun[0].id, 'fx-in');
  assert.ok(script.intro.birthday.includes(birthdayRun[1].id), birthdayRun[1].id);
  assert.deepEqual([...new Set(birthdayRun.map((p) => p.voice))], ['robot']);

  // --- Landscape ---
  await page.setViewportSize({ width: 844, height: 390 });
  await page.clock.runFor(60_000);
  await shot('19-landscape');
  await page.click('#btn-pause');
  await page.click('#btn-stop');

  assert.deepEqual(errors, [], 'no JavaScript errors');
  await context.close();

  // --- Offline: once the voice is on the phone, the app works without network ---
  const offline = await browser.newContext({ ...devices['iPhone 13'], locale: 'fr-CH', timezoneId: 'Europe/Zurich', reducedMotion: 'reduce' });
  const page2 = await offline.newPage();
  page2.on('pageerror', (e) => errors.push(e.message));
  await page2.addInitScript(fakeAudio, { voices: manifest.voices });
  await page2.goto(base);
  await page2.waitForSelector('#screen-home:not([hidden])');
  await page2.evaluate(() => navigator.serviceWorker.ready);
  const stored = () => page2.evaluate(async () => (await (await caches.open('brossage-audio')).keys()).length);
  const all = Object.keys(manifest.voices.naturelle.lines).length;
  for (let i = 0; i < 120 && (await stored()) < all; i += 1) await page2.waitForTimeout(500);
  assert.equal(await stored(), all, 'every recording of the chosen voice is kept on the phone');
  await offline.setOffline(true);
  await page2.reload();
  await page2.waitForSelector('#screen-home:not([hidden])');
  await page2.click('#btn-start');
  await page2.waitForFunction(() => window.__played.length >= 4, null, { timeout: 30_000 });
  assert.ok((await page2.evaluate(() => window.__played[3].id)).startsWith('z1-where-'));

  // --- The test copy (…/preview/) next to it: its own calendar, settings and offline files ---
  await offline.setOffline(false);
  const page3 = await offline.newPage();
  page3.on('pageerror', (e) => errors.push(e.message));
  await page3.addInitScript(fakeAudio, { voices: manifest.voices });
  await page3.goto(`${base}preview/`);
  // The live copy's offline files take this first visit; once the test copy's own take over,
  // the page reloads once on the start screen (automatic update). Wait until that is done.
  const ownFiles = () =>
    page3
      .evaluate(() => !!navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.includes('/preview/'))
      .catch(() => false);
  for (let i = 0; i < 40 && !(await ownFiles()); i += 1) await page3.waitForTimeout(250);
  await page3.waitForTimeout(1000);
  assert.ok(await ownFiles(), 'the test copy runs from its own offline files');
  await page3.waitForSelector('#screen-home:not([hidden])');
  assert.match(await page3.textContent('#app-version'), /test/);
  await page3.click('#btn-start');
  await page3.waitForFunction(() => window.__played.length >= 1, null, { timeout: 30_000 });
  const logs = await page3.evaluate(() => ({
    test: Object.keys(JSON.parse(localStorage.getItem('brossage-test.log.v1') || '{}')).length,
    real: Object.keys(JSON.parse(localStorage.getItem('brossage.log.v1') || '{}')).length,
  }));
  assert.equal(logs.test, 1, 'the test session is in the test calendar');
  assert.equal(logs.real, 1, 'the real calendar still has only its own session');
  for (let i = 0; i < 120; i += 1) {
    const names = await page3.evaluate(() => caches.keys());
    if (names.includes('brossage-test-audio') && names.includes(`brossage-test-${version}`)) break;
    await page3.waitForTimeout(500);
  }
  const names = (await page3.evaluate(() => caches.keys())).sort();
  assert.deepEqual(names, [`brossage-${version}`, 'brossage-audio', `brossage-test-${version}`, 'brossage-test-audio'], 'both copies keep their own caches');
  await offline.close();

  // --- Sound that takes a moment to switch on after the tap (as on an iPhone), mouse voice ---
  // The lines wait for the sound instead of being lost, the phone's own voice is never heard,
  // and after stopping and starting again only one line plays at a time.
  const slow = await browser.newContext({ ...devices['iPhone 13'], locale: 'fr-CH', timezoneId: 'Europe/Zurich', reducedMotion: 'reduce' });
  const page4 = await slow.newPage();
  page4.on('pageerror', (e) => errors.push(e.message));
  page4.on('dialog', (d) => d.accept());
  await page4.addInitScript(fakeAudio, { voices: manifest.voices, startDelayMs: 1200 });
  await page4.addInitScript(() => localStorage.setItem('brossage.settings.v1', JSON.stringify({ voice: 'souris' })));
  await page4.goto(base);
  await page4.waitForSelector('#screen-home:not([hidden])');
  const tapped = await page4.evaluate(() => performance.now());
  await page4.click('#btn-start');
  await page4.waitForFunction(() => window.__played.length >= 2, null, { timeout: 30_000 });
  const first = await page4.evaluate(() => window.__played);
  assert.ok(first[0].t - tapped >= 1100, 'the first line waits for the sound to be on');
  assert.match(first[0].id, /^(day|special|birthday)-/, 'it starts with the greeting');
  await page4.click('#btn-pause');
  await page4.click('#btn-stop');
  await page4.waitForSelector('#screen-home:not([hidden])');
  const before = await page4.evaluate(() => window.__played.length);
  await page4.click('#btn-start');
  await page4.waitForFunction((n) => window.__played.length >= n + 3, before, { timeout: 30_000 });
  const run = await page4.evaluate(() => ({ played: window.__played, spoken: window.__spoken, off: !!window.__playedWhileOff }));
  assert.deepEqual(run.spoken, [], "the phone's own voice is never used");
  assert.equal(run.off, false, 'nothing is started while the sound is off');
  assert.ok(run.played.every((p) => p.voice === 'souris'), 'only the chosen voice');
  const again = run.played.slice(before);
  for (let i = 1; i < again.length; i += 1) {
    const prev = again[i - 1];
    assert.ok(again[i].t >= prev.t + manifest.voices.souris.lines[prev.id][0] * 1000 - 1, `${prev.id} overlaps ${again[i].id}`);
  }
  await slow.close();

  // --- Restart: offered during the first 30 s only; no greeting again; one calendar entry ---
  const again2 = await browser.newContext({ ...devices['iPhone 13'], locale: 'fr-CH', timezoneId: 'Europe/Zurich', reducedMotion: 'reduce' });
  const pr = await again2.newPage();
  pr.on('pageerror', (e) => errors.push(e.message));
  pr.on('dialog', (d) => d.accept());
  await pr.addInitScript(fakeAudio, { voices: manifest.voices });
  await pr.clock.install({ time: new Date('2026-12-22T07:30:00+01:00') });
  await pr.goto(base);
  await pr.waitForSelector('#screen-home:not([hidden])');
  const step = async (ms) => {
    for (let left = ms; left > 0; left -= 300) {
      await pr.clock.runFor(Math.min(300, left));
      await pr.waitForTimeout(10);
    }
  };
  await pr.click('#btn-start');
  await step(10_000);
  const greeting = await pr.evaluate(() => window.__played[0].id);
  // Paused during the introduction: restart is offered.
  await pr.click('#btn-pause');
  assert.equal(await pr.isVisible('#btn-restart'), true, 'restart offered during the introduction');
  await pr.click('#btn-resume');
  await step(18_000);
  await pr.click('#btn-pause');
  const clockBefore = await pr.textContent('#ring-time');
  assert.ok(clockBefore < '3:00' && clockBefore >= '2:30', `paused early (${clockBefore})`);
  assert.equal(await pr.isVisible('#btn-restart'), true, 'restart offered in the first 30 s');
  const heardBefore = await pr.evaluate(() => window.__played.length);
  await pr.click('#btn-restart');
  assert.equal(await pr.textContent('#ring-time'), '3:00', 'back to 3 minutes');
  assert.equal(await pr.isVisible('#pause-overlay'), false);
  await step(12_000);
  const afterRestart = await pr.evaluate((n) => window.__played.slice(n).map((p) => p.id), heardBefore);
  assert.ok(script.pools.start.includes(afterRestart[0]), `restart begins with a start line, not a greeting (${afterRestart[0]})`);
  assert.ok(!afterRestart.includes(greeting), 'no greeting again');
  assert.ok(afterRestart.some((id) => id.startsWith('z1-where-')), 'then where to brush, from zone 1');
  const t2 = await pr.textContent('#ring-time');
  assert.ok(t2 > '2:45' && t2 < '3:00', `the 3 minutes run again (${t2})`);
  const entries2 = await pr.evaluate(() => Object.values(JSON.parse(localStorage.getItem('brossage.log.v1') || '{}')));
  assert.equal(entries2.length, 1, 'one calendar entry for the restarted session');
  // Later than 30 s: no restart, only continue or stop.
  await step(25_000);
  await pr.click('#btn-pause');
  assert.equal(await pr.isVisible('#btn-restart'), false, 'no restart after 30 s');
  if (shots) await pr.screenshot({ path: path.join(shots, '20-paused-late.png') });
  await pr.click('#btn-resume');
  await again2.close();

  // --- A new version: downloaded in the background, shown on the start screen, never while brushing ---
  const upd = await browser.newContext({ ...devices['iPhone 13'], locale: 'fr-CH', timezoneId: 'Europe/Zurich', reducedMotion: 'reduce' });
  const pu = await upd.newPage();
  pu.on('pageerror', (e) => errors.push(e.message));
  pu.on('dialog', (d) => d.accept());
  await pu.addInitScript(fakeAudio, { voices: manifest.voices });
  await pu.goto(base);
  await pu.waitForSelector('#screen-home:not([hidden])');
  await pu.waitForFunction(() => !!navigator.serviceWorker.controller);
  await pu.reload(); // opened again: now with this version installed
  await pu.waitForSelector('#screen-home:not([hidden])');
  assert.equal(await pu.textContent('#app-version'), version);
  await pu.evaluate(() => {
    window.__samePage = true;
  });
  await pu.click('#btn-start');
  newerVersion = '9.9.9';
  await pu.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  const installed = () => pu.evaluate(async () => (await caches.keys()).includes('brossage-9.9.9'));
  for (let i = 0; i < 60 && !(await installed()); i += 1) await pu.waitForTimeout(500);
  assert.equal(await installed(), true, 'the new version downloaded in the background');
  await pu.waitForTimeout(1_500);
  assert.equal(await pu.evaluate(() => window.__samePage), true, 'no reload while brushing');
  await pu.click('#btn-pause');
  await pu.click('#btn-stop');
  await pu.waitForFunction(() => !window.__samePage, null, { timeout: 15_000 });
  await pu.waitForSelector('#screen-home:not([hidden])');
  assert.equal(await pu.textContent('#app-version'), '9.9.9', 'the new version shows once back on the start screen');
  newerVersion = null;
  await upd.close();

  assert.deepEqual(errors, [], 'no JavaScript errors');
  await browser.close();
  server.close();
  console.log('e2e: all checks passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
