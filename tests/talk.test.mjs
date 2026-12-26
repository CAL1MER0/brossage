import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { flattenZones } from '../js/session.js';
import { ADVICE_PER_SESSION, GAP, LinePicker, greetingFor, isBirthday, planBrushing, planEnd, planIntro, planResume } from '../js/talk.js';

const root = new URL('../', import.meta.url);
const script = JSON.parse(readFileSync(new URL('data/script.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('audio/voices.json', root), 'utf8'));
const VOICE_NAMES = ['naturelle', 'souris', 'robot'];
const { zones } = flattenZones(script);

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const durationIn = (voice) => (id) => manifest.voices[voice].lines[id][0];

/** Every line id the script refers to. */
function referencedIds() {
  const ids = new Set();
  Object.values(script.pools).flat().forEach((id) => ids.add(id));
  script.intro.weekday.flat().forEach((id) => ids.add(id));
  Object.values(script.intro.special).flat().forEach((id) => ids.add(id));
  script.intro.birthday.forEach((id) => ids.add(id));
  for (const zone of zones) {
    zone.resume.forEach((id) => ids.add(id));
    for (const slot of zone.timeline) (slot.say || []).forEach((id) => ids.add(id));
  }
  return ids;
}

test('every line the script refers to exists, and every line is used', () => {
  const ids = referencedIds();
  for (const id of ids) assert.ok(script.lines[id], `missing line ${id}`);
  for (const id of Object.keys(script.lines)) assert.ok(ids.has(id), `line ${id} is never said`);
  for (const zone of zones) {
    for (const slot of zone.timeline) {
      if (slot.pool) assert.ok(script.pools[slot.pool], `${zone.id}: unknown pool ${slot.pool}`);
    }
  }
});

test('every line has a recording in each voice, with its length', () => {
  for (const voice of VOICE_NAMES) {
    for (const id of Object.keys(script.lines)) {
      const entry = manifest.voices[voice].lines[id];
      assert.ok(entry, `${voice}/${id} missing from audio/voices.json`);
      // Up to 9 s: the longest announcements (Google's voices, speed 0.9, from version 0.5).
      assert.ok(entry[0] > 0.3 && entry[0] < 10, `${voice}/${id}: odd length ${entry[0]}`);
      assert.ok(existsSync(new URL(`audio/${voice}/${id}.mp3`, root)), `${voice}/${id}.mp3 missing`);
    }
  }
});

test('nothing religious, and the child’s name is never in the voice', () => {
  for (const text of Object.values(script.lines)) {
    assert.doesNotMatch(text, /noël|noel|jésus|pâques|dieu/i, text);
    assert.doesNotMatch(text, /\{name\}/, text);
  }
  assert.deepEqual(Object.keys(script.intro.special).sort(), ['01-01', '12-31']);
});

test('the talking never overlaps, keeps to its zone and leaves no long silence (each voice, many sessions)', () => {
  for (const voice of VOICE_NAMES) {
    for (let seed = 1; seed <= 150; seed += 1) {
      const picker = new LinePicker({ random: seeded(seed) });
      const lines = planBrushing(script, picker, { duration: durationIn(voice) });
      const label = `${voice} #${seed}`;

      // Every zone starts with where to brush, right on time.
      for (const [i, zone] of zones.entries()) {
        const first = lines.find((l) => l.zone === i);
        assert.equal(first.at, zone.start, label);
        assert.ok(zone.timeline[0].say.includes(first.id), `${label}: ${zone.id} starts with ${first.id}`);
      }
      let silence = 0;
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const zone = zones[line.zone];
        assert.ok(line.at + line.dur <= zone.end + 1e-9, `${label}: ${line.id} runs into the next zone`);
        if (i > 0) {
          const prev = lines[i - 1];
          assert.ok(prev.at + prev.dur + GAP <= line.at + 1e-6, `${label}: ${prev.id} overlaps ${line.id}`);
          silence = Math.max(silence, line.at - (prev.at + prev.dur));
        }
      }
      assert.ok(silence <= 5, `${label}: ${silence.toFixed(1)} s of silence`);

      // The countdown ends just before 3:00.
      const last = lines[lines.length - 1];
      assert.match(last.id, /^countdown-/, label);
      assert.ok(last.at + last.dur <= 180 && last.at + last.dur > 179.3, label);

      // No line twice; a few pieces of advice, never two in a row.
      assert.equal(new Set(lines.map((l) => l.id)).size, lines.length, label);
      const advice = lines.map((l, i) => (l.kind === 'advice' ? i : -1)).filter((i) => i >= 0);
      assert.ok(advice.length >= 2 && advice.length <= ADVICE_PER_SESSION, `${label}: ${advice.length} advice`);
      for (let k = 1; k < advice.length; k += 1) assert.ok(advice[k] - advice[k - 1] > 1, label);
      assert.ok(lines.length >= 35 && lines.length <= 55, `${label}: ${lines.length} lines`);
    }
  }
});

test('lines said last time are avoided next time', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const first = new LinePicker({ random: seeded(seed) });
    planBrushing(script, first, { duration: durationIn('naturelle') });
    const second = new LinePicker({ random: seeded(seed + 1000), avoid: [...first.used] });
    const lines = planBrushing(script, second, { duration: durationIn('naturelle') });
    // 12 encouragements, at most 6 a session: not the same as last time, unless no new wording is
    // short enough for the moment (then a short one from last time rather than a silence).
    const again = lines.filter((l) => l.kind === 'encouragement' && first.used.has(l.id));
    assert.ok(again.length <= 1, `#${seed}: ${again.length} encouragements from last time`);
    for (const line of again) {
      const unused = script.pools.encouragement.filter((id) => !first.used.has(id) && !second.used.has(id));
      const duration = durationIn('naturelle');
      assert.ok(unused.every((id) => duration(id) > line.dur), `#${seed}: ${line.id} again, although a new wording was short enough`);
    }
  }
});

test('the greeting: same all day, alternating by week, special days and birthday first', () => {
  const at = (iso) => new Date(`${iso}T08:00:00`);
  const g = (iso, opts) => greetingFor(script, at(iso), opts);
  assert.equal(g('2026-12-21'), g('2026-12-21')); // Monday
  assert.equal(new Date(`2026-12-21T19:00:00`).getDay(), 1);
  assert.equal(greetingFor(script, new Date('2026-12-21T19:00:00')), g('2026-12-21'));
  assert.notEqual(g('2026-12-21'), g('2026-12-28')); // next Monday: the other wording
  assert.equal(g('2026-12-21'), g('2027-01-04'));
  assert.ok(script.intro.weekday[1].includes(g('2026-12-21')));
  assert.ok(script.intro.weekday[0].includes(g('2026-12-27'))); // Sunday
  assert.ok(script.intro.special['12-31'].includes(g('2026-12-31')));
  assert.ok(script.intro.special['01-01'].includes(g('2027-01-01')));
  assert.ok(script.intro.weekday[5].includes(g('2026-12-25'))); // 25 December: an ordinary Friday
  const birthday = { day: 31, month: 12 };
  assert.ok(script.intro.birthday.includes(g('2026-12-31', { birthday })));
  assert.ok(script.intro.weekday[3].includes(g('2026-12-30', { birthday })));
});

test('the introduction: morning or evening line, and the nod only in the evening after a morning brushing', () => {
  const picker = () => new LinePicker({ random: seeded(3) });
  const morning = planIntro(script, picker(), { date: new Date('2026-12-21T07:30:00'), morningDone: true });
  assert.equal(morning.length, 3);
  assert.ok(script.pools.morning.includes(morning[1]));
  assert.ok(script.pools.start.includes(morning[2]));
  const evening = planIntro(script, picker(), { date: new Date('2026-12-21T19:30:00'), morningDone: false });
  assert.equal(evening.length, 3);
  assert.ok(script.pools.evening.includes(evening[1]));
  const nod = planIntro(script, picker(), { date: new Date('2026-12-21T19:30:00'), morningDone: true });
  assert.equal(nod.length, 4);
  assert.ok(script.pools.nod.includes(nod[2]));
});

test('the end and the restart after a pause', () => {
  const picker = new LinePicker({ random: seeded(5) });
  const day = planEnd(script, picker, { date: new Date('2026-12-21T07:30:00') });
  assert.ok(script.pools.ending.includes(day[0]) && script.pools.spit.includes(day[1]));
  assert.ok(script.pools.byeMorning.includes(day[2]));
  const night = planEnd(script, picker, { date: new Date('2026-12-21T20:00:00') });
  assert.ok(script.pools.byeEvening.includes(night[2]));
  for (const [i, zone] of zones.entries()) {
    const [restart, where] = planResume(script, picker, i);
    assert.ok(script.pools.restart.includes(restart));
    assert.ok(zone.resume.includes(where));
  }
});

test('born on 29 February: celebrated on the 28th when the year has no 29th', () => {
  const bday = { day: 29, month: 2 };
  assert.equal(isBirthday(bday, new Date(2027, 1, 28)), true);
  assert.equal(isBirthday(bday, new Date(2028, 1, 28)), false);
  assert.equal(isBirthday(bday, new Date(2028, 1, 29)), true);
  assert.equal(isBirthday({ day: 22, month: 12 }, new Date(2026, 11, 22)), true);
  assert.equal(isBirthday({ day: 22, month: 12 }, new Date(2026, 11, 21)), false);
});

