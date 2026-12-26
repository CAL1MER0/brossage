/** Export and import of the log (CSV to read, JSON to restore). */
import { SCHEMA_VERSION, isValidEntry } from './store.js';
import { clockOf } from './time.js';

const SLOT_LABEL = { morning: 'matin', evening: 'soir' };
const STATUS_LABEL = { completed: 'terminé', interrupted: 'interrompu', in_progress: 'en cours' };

export function buildBackup({ profiles, entries, appVersion, now = new Date() }) {
  return {
    app: 'brossage',
    schema: SCHEMA_VERSION,
    appVersion,
    exportedAt: now.toISOString(),
    profiles,
    entries,
  };
}

/** Reads a JSON backup; throws an Error with a French message if it isn't one. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier n'est pas une sauvegarde Brossage.");
  }
  if (!data || data.app !== 'brossage' || !Array.isArray(data.entries)) {
    throw new Error("Ce fichier n'est pas une sauvegarde Brossage.");
  }
  return {
    profiles: Array.isArray(data.profiles) ? data.profiles : [],
    entries: data.entries.filter(isValidEntry),
  };
}

/** Semicolon-separated with a BOM, so Excel set to French or German opens it directly. */
export function entriesToCSV(entries) {
  const header = ['date', 'heure', 'moment', 'statut', 'secondes_brossees', 'id'];
  const rows = entries.map((e) => [
    e.date,
    clockOf(e.startedAt),
    SLOT_LABEL[e.slot] || e.slot,
    STATUS_LABEL[e.status] || e.status,
    Math.round(e.brushedSec),
    e.id,
  ]);
  return '\uFEFF' + [header, ...rows].map((r) => r.join(';')).join('\r\n') + '\r\n';
}
