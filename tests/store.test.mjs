import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LocalLogStore, LocalProfileStore, LocalSettingsStore, createEntry, isValidEntry } from '../js/store.js';
import { buildBackup, entriesToCSV, parseBackup } from '../js/backup.js';
import { summarize } from '../js/journal.js';
import { formatClock, slotFor, toLocalISO } from '../js/time.js';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
}

test('morning before 15:00, evening from 15:00', () => {
  assert.equal(slotFor(new Date(2026, 11, 20, 7, 30)), 'morning');
  assert.equal(slotFor(new Date(2026, 11, 20, 14, 59)), 'morning');
  assert.equal(slotFor(new Date(2026, 11, 20, 15, 0)), 'evening');
  assert.equal(slotFor(new Date(2026, 11, 20, 20, 15)), 'evening');
});

test('timestamps keep local time and offset', () => {
  const iso = toLocalISO(new Date(2026, 11, 20, 19, 45, 12));
  assert.match(iso, /^2026-12-20T19:45:12[+-]\d{2}:\d{2}$/);
  assert.equal(formatClock(180), '3:00');
  assert.equal(formatClock(64.2), '1:05');
});

test('a new entry is valid and in progress', () => {
  const entry = createEntry({ childId: 'c1', plannedSec: 180, appVersion: 't', start: new Date(2026, 11, 20, 7, 30) });
  assert.ok(isValidEntry(entry));
  assert.equal(entry.status, 'in_progress');
  assert.equal(entry.date, '2026-12-20');
  assert.equal(entry.slot, 'morning');
});

test('unfinished sessions become interrupted on next start', async () => {
  const log = new LocalLogStore(new MemoryStorage());
  const entry = createEntry({ childId: 'c1', plannedSec: 180, appVersion: 't' });
  entry.brushedSec = 42;
  await log.put(entry);
  assert.equal(await log.closeUnfinished(), 1);
  const [saved] = await log.list();
  assert.equal(saved.status, 'interrupted');
  assert.equal(saved.brushedSec, 42);
  assert.ok(saved.endedAt);
  assert.equal(await log.closeUnfinished(), 0);
});

test('merging keeps the newest version of each entry and adds new ones', async () => {
  const log = new LocalLogStore(new MemoryStorage());
  const a = createEntry({ childId: 'c1', plannedSec: 180, appVersion: 't', start: new Date(2026, 11, 1, 7) });
  await log.put(a);
  const newerA = { ...a, status: 'completed', brushedSec: 180, updatedAt: toLocalISO(new Date(2026, 11, 1, 8)) };
  const olderA = { ...a, status: 'interrupted', updatedAt: toLocalISO(new Date(2026, 10, 1)) };
  const b = createEntry({ childId: 'c1', plannedSec: 180, appVersion: 't', start: new Date(2026, 11, 1, 19) });
  assert.deepEqual(await log.merge([newerA, b, { junk: true }]), { added: 1, updated: 1 });
  assert.deepEqual(await log.merge([olderA]), { added: 0, updated: 0 });
  const list = await log.list();
  assert.equal(list.length, 2);
  assert.equal(list[0].status, 'completed');
});

test('backup round trip, CSV and calendar summary', async () => {
  const storage = new MemoryStorage();
  const log = new LocalLogStore(storage);
  const profiles = new LocalProfileStore(storage);
  const child = await profiles.current();
  assert.equal((await profiles.current()).id, child.id, 'the same child on every call');

  const done = { ...createEntry({ childId: child.id, plannedSec: 180, appVersion: 't', start: new Date(2026, 11, 20, 7, 5) }), status: 'completed', brushedSec: 180 };
  const cut = { ...createEntry({ childId: child.id, plannedSec: 180, appVersion: 't', start: new Date(2026, 11, 20, 19, 40) }), status: 'interrupted', brushedSec: 71 };
  await log.put(done);
  await log.put(cut);

  const text = JSON.stringify(buildBackup({ profiles: await profiles.list(), entries: await log.list(), appVersion: 't' }));
  const restored = parseBackup(text);
  assert.equal(restored.entries.length, 2);
  assert.equal(restored.profiles[0].id, child.id);
  assert.throws(() => parseBackup('{"hello": 1}'), /sauvegarde/);
  assert.throws(() => parseBackup('not json'), /sauvegarde/);

  const csv = entriesToCSV(await log.list());
  const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
  assert.equal(lines[0], 'date;heure;moment;statut;secondes_brossees;id');
  assert.match(lines[1], /^2026-12-20;07:05;matin;terminé;180;/);
  assert.match(lines[2], /^2026-12-20;19:40;soir;interrompu;71;/);

  const days = summarize(await log.list());
  assert.deepEqual(days['2026-12-20'], { morning: 'completed', evening: 'interrupted' });
});

test('a completed session wins over an interrupted one in the same slot', () => {
  const base = { childId: 'c', plannedSec: 180, appVersion: 't', start: new Date(2026, 11, 20, 19) };
  const entries = [
    { ...createEntry(base), status: 'completed' },
    { ...createEntry(base), status: 'interrupted' },
  ];
  assert.equal(summarize(entries)['2026-12-20'].evening, 'completed');
});

test('settings have defaults and remember changes', () => {
  const settings = new LocalSettingsStore(new MemoryStorage());
  assert.deepEqual(settings.get(), { voice: 'naturelle', lastLines: [] });
  settings.set({ voice: 'robot' });
  settings.set({ lastLines: ['enc-01'] });
  assert.deepEqual(settings.get(), { voice: 'robot', lastLines: ['enc-01'] });
});
