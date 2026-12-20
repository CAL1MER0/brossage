// End-to-end run in Chromium emulating an iPhone, with a fake clock and a fake voice.
// Usage: node tests/e2e.cjs [screenshot-dir]
// Serves the app itself on a free port; needs Playwright with Chromium.
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium, devices } = require('playwright');

const root = path.join(__dirname, '..');
const shots = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, url.endsWith('/') ? `${url}index.html` : url);
    if (!file.startsWith(root) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

// Replaces the browser's voice with one that records each line and "speaks" 70 ms per character.
function fakeVoice() {
  window.__spoken = [];
  const voices = [
    { name: 'Amélie', lang: 'fr-CA', voiceURI: 'amelie', localService: true },
    { name: 'Thomas', lang: 'fr-FR', voiceURI: 'thomas', localService: true },
    { name: 'Samantha', lang: 'en-US', voiceURI: 'samantha', localService: true },
  ];
  let timers = [];
  window.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  Object.defineProperty(window, 'speechSynthesis', {
    value: {
      getVoices: () => voices,
      get speaking() {
        return timers.length > 0;
      },
      pending: false,
      speak(u) {
        window.__spoken.push({ text: u.text, voice: u.voice?.name, t: Date.now() });
        const timer = setTimeout(() => {
          timers = timers.filter((t) => t !== timer);
          u.onend?.();
        }, u.text.length * 70);
        timers.push(timer);
      },
      cancel() {
        timers.forEach(clearTimeout);
        timers = [];
      },
    },
  });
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
  await page.addInitScript(fakeVoice);
  await page.clock.install({ time: new Date('2026-12-21T07:30:00+01:00') });
  await page.goto(base);
  await page.waitForSelector('#screen-home:not([hidden])');
  const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
  const entries = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('brossage.log.v1') || '{}')));
  const spoken = () => page.evaluate(() => window.__spoken.map((s) => s.text));
  await shot('1-home');

  // --- A full session, with a pause ---
  await page.click('#btn-start');
  assert.equal(await page.isVisible('#screen-brush'), true);
  assert.match((await spoken())[0], /^Coucou ! On se brosse les dents pendant trois minutes/);
  assert.equal(await page.textContent('#ring-time'), '3:00', 'the intro is not counted');
  await page.clock.runFor(12_000); // intro (~6 s) + 6 s of zone 1
  await shot('2-chewing-upper-right');
  assert.match((await spoken())[1], /^D'abord, le dessus des dents du fond. En haut, à droite/);
  const beforePause = await page.textContent('#ring-time');
  assert.match(beforePause, /^2:5[45]$/);

  await page.click('#btn-pause');
  await page.clock.runFor(20_000);
  assert.equal(await page.textContent('#ring-time'), beforePause, 'paused time is not counted');
  await shot('3-paused');
  await page.click('#btn-resume');
  await page.clock.runFor(1_500);
  assert.deepEqual((await spoken()).slice(-2), ['On continue !', 'Le dessus des dents du fond, en haut à droite. Fais des allers-retours.']);

  await page.clock.runFor(60_000); // → 66 s: outer surfaces, right side
  await shot('4-outer-right');
  await page.clock.runFor(30_000); // → 96 s: outer, left
  await shot('5-outer-left');
  await page.clock.runFor(34_000); // → 130 s: inner, upper right
  await shot('6-inner-upper-right');
  await page.clock.runFor(30_000); // → 160 s: inner, lower left
  await shot('7-inner-lower-left');
  await page.clock.runFor(25_000); // → end
  await page.waitForSelector('#screen-done:not([hidden])');
  await page.clock.runFor(1_500);
  await shot('8-done');

  const lines = await spoken();
  const expectedOrder = [
    /^Coucou/, /^D'abord/, /^On continue/, /^Le dessus/, /^En haut, à gauche/, /^En bas, à gauche/, /^En bas, à droite/,
    /^Bravo, une minute de faite/, /^Avance doucement/, /^Côté gauche/, /^Continue jusqu'aux/,
    /^Plus qu'une minute/, /^Pour les dents de devant/, /^En haut, à gauche/, /^En bas, à gauche. Pour les dents/, /^Et pour finir/, /^Bravo, c'est fini/,
  ];
  const instructions = lines.filter((l) => !/^(Super|Continue comme ça|Tu brosses très bien|Bien joué) !$/.test(l));
  assert.equal(instructions.length, expectedOrder.length, `spoken:\n${lines.join('\n')}`);
  expectedOrder.forEach((re, i) => assert.match(instructions[i], re));
  const voicesUsed = await page.evaluate(() => [...new Set(window.__spoken.map((s) => s.voice))]);
  assert.deepEqual(voicesUsed, ['Thomas'], 'a fr-FR voice is preferred over fr-CA');

  let log = await entries();
  assert.equal(log.length, 1);
  assert.equal(log[0].status, 'completed');
  assert.equal(log[0].brushedSec, 180);
  assert.equal(log[0].slot, 'morning');

  await page.click('#btn-done-home');
  await page.waitForSelector('#screen-home:not([hidden])');
  assert.equal(await page.getAttribute('.today-slot[data-slot="morning"]', 'class'), 'today-slot completed');
  await shot('9-home-after');

  // --- Evening: stopped early, then a session cut off by closing the app ---
  await page.clock.setSystemTime(new Date('2026-12-21T19:40:00+01:00'));
  await page.click('#btn-start');
  await page.clock.runFor(30_000);
  await page.click('#btn-pause');
  await page.click('#btn-stop');
  await page.waitForSelector('#screen-home:not([hidden])');
  log = await entries();
  const stopped = log.find((e) => e.slot === 'evening');
  assert.equal(stopped.status, 'interrupted');
  assert.ok(stopped.brushedSec > 20 && stopped.brushedSec < 30, `brushed ${stopped.brushedSec}`);

  await page.click('#btn-start');
  await page.clock.runFor(20_000);
  await page.reload();
  await page.waitForSelector('#screen-home:not([hidden])');
  log = await entries();
  assert.equal(log.length, 3);
  assert.equal(log.filter((e) => e.status === 'interrupted').length, 2, 'the cut-off session is closed on restart');

  // --- Journal and settings ---
  await page.click('[data-nav="journal"]');
  await page.waitForSelector('#screen-journal:not([hidden])');
  assert.equal(await page.textContent('.cal-title'), 'Décembre 2026');
  const marks = await page.$$eval('[data-date="2026-12-21"] .mark', (n) => n.map((m) => m.className));
  assert.deepEqual(marks, ['mark completed', 'mark interrupted']);
  assert.equal(await page.locator('.cal-details .entry').count(), 3);
  await shot('10-journal');

  await page.click('#screen-journal [data-nav="home"]');
  await page.click('[data-nav="settings"]');
  await page.waitForSelector('#screen-settings:not([hidden])');
  const options = await page.$$eval('#set-voice option', (o) => o.map((x) => x.textContent));
  assert.deepEqual(options, ['Thomas (fr-FR)', 'Amélie (fr-CA)']);
  await page.fill('#set-name', 'Léa');
  await page.press('#set-name', 'Enter');
  await page.locator('#set-name').blur();
  await page.click('#btn-test-voice');
  assert.equal((await spoken()).at(-1), 'Coucou Léa ! Voici ma voix. En haut, à droite.');
  await shot('11-settings');
  await page.click('#screen-settings [data-nav="home"]');
  assert.equal(await page.textContent('#home-greeting'), 'Coucou Léa !');

  // --- Landscape ---
  await page.setViewportSize({ width: 844, height: 390 });
  await page.click('#btn-start');
  await page.clock.runFor(75_000);
  await shot('12-landscape');

  assert.deepEqual(errors, [], 'no JavaScript errors');
  await browser.close();
  server.close();
  console.log('e2e: all checks passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
