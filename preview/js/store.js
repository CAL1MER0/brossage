/**
 * Data kept on this device (localStorage).
 *
 * Every store method is async, so a store that syncs between phones can later
 * replace these without changing the screens. Entries carry a unique id, the
 * child's id and an updatedAt timestamp, which is what such a sync needs to merge.
 */
import { dateKey, slotFor, toLocalISO } from './time.js';
import { NAMESPACE } from './env.js';

export const SCHEMA_VERSION = 1;
export const STATUSES = ['in_progress', 'completed', 'interrupted'];
export const SLOTS = ['morning', 'evening'];

const KEYS = {
  log: `${NAMESPACE}.log.v1`,
  profiles: `${NAMESPACE}.profiles.v1`,
  settings: `${NAMESPACE}.settings.v1`,
};

function readJSON(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(storage, key, value) {
  storage.setItem(key, JSON.stringify(value));
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A new log entry for a session that starts now. */
export function createEntry({ childId, plannedSec, appVersion, start = new Date() }) {
  const iso = toLocalISO(start);
  return {
    id: newId(),
    childId,
    date: dateKey(start),
    slot: slotFor(start),
    startedAt: iso,
    endedAt: null,
    plannedSec,
    brushedSec: 0,
    status: 'in_progress',
    updatedAt: iso,
    appVersion,
    schema: SCHEMA_VERSION,
  };
}

export function isValidEntry(e) {
  return (
    e &&
    typeof e.id === 'string' &&
    typeof e.childId === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
    SLOTS.includes(e.slot) &&
    STATUSES.includes(e.status) &&
    !Number.isNaN(Date.parse(e.startedAt)) &&
    !Number.isNaN(Date.parse(e.updatedAt)) &&
    typeof e.brushedSec === 'number'
  );
}

const newer = (a, b) => Date.parse(a.updatedAt) > Date.parse(b.updatedAt);

export class LocalLogStore {
  constructor(storage) {
    this.storage = storage;
  }

  _all() {
    return readJSON(this.storage, KEYS.log, {});
  }

  _save(all) {
    writeJSON(this.storage, KEYS.log, all);
  }

  async list({ childId } = {}) {
    return Object.values(this._all())
      .filter((e) => !childId || e.childId === childId)
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  }

  async put(entry) {
    const all = this._all();
    all[entry.id] = entry;
    this._save(all);
    return entry;
  }

  /** Adds unknown entries and replaces known ones with newer versions. */
  async merge(entries) {
    const all = this._all();
    let added = 0;
    let updated = 0;
    for (const entry of entries) {
      if (!isValidEntry(entry)) continue;
      const existing = all[entry.id];
      if (!existing) {
        all[entry.id] = entry;
        added += 1;
      } else if (newer(entry, existing)) {
        all[entry.id] = entry;
        updated += 1;
      }
    }
    this._save(all);
    return { added, updated };
  }

  /** Sessions still marked in progress were cut off (app closed): mark them interrupted. */
  async closeUnfinished(now = new Date()) {
    const all = this._all();
    let count = 0;
    for (const entry of Object.values(all)) {
      if (entry.status !== 'in_progress') continue;
      entry.status = 'interrupted';
      entry.endedAt = entry.endedAt || entry.updatedAt;
      entry.updatedAt = toLocalISO(now);
      count += 1;
    }
    if (count) this._save(all);
    return count;
  }
}

export class LocalProfileStore {
  constructor(storage) {
    this.storage = storage;
  }

  async list() {
    return readJSON(this.storage, KEYS.profiles, []);
  }

  /** The child using the app. Only one for now; created on first use. */
  async current() {
    const profiles = await this.list();
    if (profiles.length) return profiles[0];
    const profile = { id: newId(), name: '', createdAt: toLocalISO(new Date()) };
    writeJSON(this.storage, KEYS.profiles, [profile]);
    return profile;
  }

  async update(id, patch) {
    const profiles = await this.list();
    const updated = profiles.map((p) => (p.id === id ? { ...p, ...patch } : p));
    writeJSON(this.storage, KEYS.profiles, updated);
    return updated.find((p) => p.id === id);
  }

  /** Restoring a backup on a new phone: the backed-up profiles replace the empty one created here. */
  async replaceAll(profiles) {
    const valid = profiles.filter((p) => p && typeof p.id === 'string');
    if (valid.length) writeJSON(this.storage, KEYS.profiles, valid);
    return valid.length;
  }

  /** Adds profiles from a backup that this device doesn't know yet. */
  async merge(profiles) {
    const current = await this.list();
    const known = new Set(current.map((p) => p.id));
    const added = profiles.filter((p) => p && typeof p.id === 'string' && !known.has(p.id));
    if (added.length) writeJSON(this.storage, KEYS.profiles, [...current, ...added]);
    return added.length;
  }
}

/** voice: chosen voice (voice.js); lastLines: lines said last time, avoided next time. */
export const DEFAULT_SETTINGS = { voice: 'naturelle', lastLines: [] };

export class LocalSettingsStore {
  constructor(storage) {
    this.storage = storage;
  }

  get() {
    return { ...DEFAULT_SETTINGS, ...readJSON(this.storage, KEYS.settings, {}) };
  }

  set(patch) {
    const next = { ...this.get(), ...patch };
    writeJSON(this.storage, KEYS.settings, next);
    return next;
  }
}
