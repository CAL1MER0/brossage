import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BrushingSession, flattenZones } from '../js/session.js';

const script = JSON.parse(readFileSync(new URL('../data/script.json', import.meta.url), 'utf8'));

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

test('the script lasts exactly 3 minutes in 10 zones, 1 minute per phase', () => {
  const { zones, totalSec } = flattenZones(script);
  assert.equal(totalSec, 180);
  assert.equal(zones.length, 10);
  assert.deepEqual(
    script.phases.map((p) => p.zones.reduce((sum, z) => sum + z.seconds, 0)),
    [60, 60, 60],
  );
  assert.deepEqual(
    script.phases.map((p) => p.surface),
    ['chewing', 'outer', 'inner'],
  );
});

test('zones follow the KAI order, from the child’s point of view', () => {
  const { zones } = flattenZones(script);
  assert.deepEqual(
    zones.map((z) => `${z.phase.surface} ${z.arch} ${z.side} ${z.start}`),
    [
      'chewing upper right 0',
      'chewing upper left 15',
      'chewing lower left 30',
      'chewing lower right 45',
      'outer both right 60',
      'outer both left 90',
      'inner upper right 120',
      'inner upper left 135',
      'inner lower left 150',
      'inner lower right 165',
    ],
  );
});

test('zones start at the right second and the session finishes at 180 s', () => {
  const events = run(new BrushingSession(script));
  const zones = events.filter((e) => e.type === 'zone');
  assert.deepEqual(
    zones.map((e) => [e.zone.id, e.at]),
    [
      ['z1', 0],
      ['z2', 15],
      ['z3', 30],
      ['z4', 45],
      ['z5', 60],
      ['z6', 90],
      ['z7', 120],
      ['z8', 135],
      ['z9', 150],
      ['z10', 165],
    ],
  );
  assert.deepEqual(
    zones.filter((e) => e.phaseChanged).map((e) => e.zone.id),
    ['z1', 'z5', 'z7'],
  );
  const finished = events.filter((e) => e.type === 'finished');
  assert.equal(finished.length, 1);
  assert.equal(finished[0].at, 180);
});

test('pauses are not counted as brushing time', () => {
  const session = new BrushingSession(script);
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
  assert.equal(resumed.zone.id, 'z1');
  assert.equal(events.filter((e) => e.type === 'zone').length, 10);
});

test('stopping early keeps the time brushed so far', () => {
  const session = new BrushingSession(script);
  run(session, { actions: { 50000: (now) => session.stop(now) } });
  assert.equal(session.state, 'stopped');
  assert.equal(session.elapsedSec(999999), 50);
});

test('after a gap, only the current zone is announced', () => {
  const session = new BrushingSession(script);
  const events = [];
  session.onEvent = (e) => events.push(`${e.type}:${e.zone.id}`);
  session.start(0);
  session.tick(100000);
  assert.deepEqual(events, ['zone:z1', 'zone:z6']);
});
