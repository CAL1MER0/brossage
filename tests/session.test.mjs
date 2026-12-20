import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BrushingSession, flattenZones } from '../js/session.js';

const sequence = JSON.parse(readFileSync(new URL('../data/sequence.json', import.meta.url), 'utf8'));

/** Runs a session with a fake clock, ticking every 100 ms; returns events with their second. */
function run(session, { until = 200, actions = {} } = {}) {
  const events = [];
  let now = 0;
  session.onEvent = (e) => events.push({ ...e, at: Math.round(session.elapsedSec(now) * 10) / 10, wall: now / 1000 });
  session.start(now);
  while (now / 1000 < until && session.state !== 'finished' && session.state !== 'stopped') {
    now += 100;
    actions[now]?.(now);
    session.tick(now);
  }
  return events;
}

test('the sequence lasts exactly 3 minutes in 10 zones', () => {
  const { zones, totalSec } = flattenZones(sequence);
  assert.equal(totalSec, 180);
  assert.equal(zones.length, 10);
  assert.deepEqual(
    sequence.phases.map((p) => p.zones.reduce((sum, z) => sum + z.seconds, 0)),
    [60, 60, 60],
  );
});

test('every zone has an instruction, a short reminder and a known surface', () => {
  for (const phase of sequence.phases) {
    assert.ok(['chewing', 'outer', 'inner'].includes(phase.surface));
    for (const zone of phase.zones) {
      assert.ok(zone.say?.id && zone.say?.text, zone.id);
      assert.ok(zone.short?.id && zone.short?.text, zone.id);
      assert.ok(['left', 'right'].includes(zone.side), zone.id);
    }
  }
});

test('line ids are unique (they will map to recordings later)', () => {
  const ids = [sequence.intro.id, sequence.end.id, sequence.resume.id, ...sequence.encouragements.map((e) => e.id)];
  for (const zone of flattenZones(sequence).zones) {
    ids.push(zone.say.id, zone.short.id, ...(zone.cues || []).map((c) => c.id));
  }
  assert.equal(new Set(ids).size, ids.length);
});

test('zones start at the right second, in KAI order, and the session finishes at 180 s', () => {
  const events = run(new BrushingSession(sequence));
  const zones = events.filter((e) => e.type === 'zone');
  assert.deepEqual(
    zones.map((e) => [e.zone.id, e.at]),
    [
      ['chewing-upper-right', 0],
      ['chewing-upper-left', 15],
      ['chewing-lower-left', 30],
      ['chewing-lower-right', 45],
      ['outer-right', 60],
      ['outer-left', 90],
      ['inner-upper-right', 120],
      ['inner-upper-left', 135],
      ['inner-lower-left', 150],
      ['inner-lower-right', 165],
    ],
  );
  assert.deepEqual(
    zones.filter((e) => e.phaseChanged).map((e) => e.zone.id),
    ['chewing-upper-right', 'outer-right', 'inner-upper-right'],
  );
  const finished = events.filter((e) => e.type === 'finished');
  assert.equal(finished.length, 1);
  assert.equal(finished[0].at, 180);
});

test('cues are said once, at their time in the zone', () => {
  const events = run(new BrushingSession(sequence));
  assert.deepEqual(
    events.filter((e) => e.type === 'cue').map((e) => [e.line.id, e.at]),
    [
      ['outer-right-cue', 75],
      ['outer-left-cue', 105],
      ['inner-upper-right-cue', 128],
    ],
  );
});

test('one encouragement per phase, all different', () => {
  for (let i = 0; i < 20; i += 1) {
    const events = run(new BrushingSession(sequence));
    const enc = events.filter((e) => e.type === 'encourage');
    assert.equal(enc.length, 3);
    assert.deepEqual(enc.map((e) => e.zone.phaseIndex), [0, 1, 2]);
    assert.equal(new Set(enc.map((e) => e.line.id)).size, 3);
    for (const e of enc) assert.equal(e.at, e.zone.start + e.zone.encourageAt);
  }
});

test('pauses are not counted as brushing time', () => {
  const session = new BrushingSession(sequence);
  const events = run(session, {
    until: 400,
    actions: {
      10000: (now) => session.pause(now), // pause at 10 s ...
      40000: (now) => session.resume(now), // ... for 30 s
    },
  });
  const finished = events.find((e) => e.type === 'finished');
  assert.equal(finished.at, 180);
  assert.equal(finished.wall, 210);
  const resumed = events.find((e) => e.type === 'resumed');
  assert.equal(resumed.zone.id, 'chewing-upper-right');
  assert.equal(events.filter((e) => e.type === 'zone').length, 10);
});

test('stopping early keeps the time brushed so far', () => {
  const session = new BrushingSession(sequence);
  run(session, { actions: { 50000: (now) => session.stop(now) } });
  assert.equal(session.state, 'stopped');
  assert.equal(session.elapsedSec(999999), 50);
});

function jump(ticks) {
  const session = new BrushingSession(sequence, { random: () => 0 });
  const events = [];
  session.onEvent = (e) => events.push(e.type + ':' + (e.line?.id || e.zone.id));
  session.start(0);
  for (const t of ticks) session.tick(t);
  return events;
}

test('after a gap, only the current zone is announced and old hints are dropped', () => {
  // Straight to 100 s (outer-left, 10 s in), then to 110 s: its cue at 15 s is 5 s old.
  assert.deepEqual(jump([100000, 110000]), ['zone:chewing-upper-right', 'zone:outer-left']);
  // A cue only 1 s late is still said.
  assert.deepEqual(jump([100000, 106000]), ['zone:chewing-upper-right', 'zone:outer-left', 'cue:outer-left-cue']);
});
