/**
 * Brushing session engine: timing only, no screen, sound or storage.
 *
 * The caller drives it with tick(now) (now = milliseconds from a monotonic clock)
 * and reacts to the events it reports through onEvent:
 *   zone       a new zone starts              { zone, phaseChanged }
 *   cue        a timed hint inside a zone     { zone, line }
 *   encourage  a moment for encouragement    { zone, line }
 *   paused / resumed / stopped / finished    { zone }
 */

/** Hints older than this (seconds) are dropped instead of spoken late. */
const STALE_AFTER_SEC = 2;

/** Flattens the phases of a sequence into zones with absolute start/end times. */
export function flattenZones(sequence) {
  const zones = [];
  let start = 0;
  sequence.phases.forEach((phase, phaseIndex) => {
    phase.zones.forEach((zone, indexInPhase) => {
      zones.push({
        ...zone,
        phase,
        phaseIndex,
        firstOfPhase: indexInPhase === 0,
        start,
        end: start + zone.seconds,
      });
      start += zone.seconds;
    });
  });
  return { zones, totalSec: start };
}

/** For each phase, picks one zone (among those with encourageAt) and one line. */
function pickEncouragements(sequence, zones, random) {
  const pool = [...(sequence.encouragements || [])];
  const byZone = new Map();
  sequence.phases.forEach((phase, phaseIndex) => {
    const candidates = zones.filter((z) => z.phaseIndex === phaseIndex && typeof z.encourageAt === 'number');
    if (!candidates.length || !pool.length) return;
    const zone = candidates[Math.floor(random() * candidates.length)];
    const [line] = pool.splice(Math.floor(random() * pool.length), 1);
    byZone.set(zone.id, { at: zone.encourageAt, line });
  });
  return byZone;
}

export class BrushingSession {
  constructor(sequence, { onEvent = () => {}, random = Math.random } = {}) {
    const { zones, totalSec } = flattenZones(sequence);
    this.zones = zones;
    this.totalSec = totalSec;
    this.onEvent = onEvent;
    this.state = 'ready'; // ready | running | paused | finished | stopped
    this.activeMs = 0; // time brushed before the current run
    this.runningSince = null;
    this.zoneIndex = -1;
    this.fired = new Set();
    this.encouragements = pickEncouragements(sequence, zones, random);
  }

  get zone() {
    return this.zones[this.zoneIndex] || null;
  }

  /** Seconds actually brushed (pauses excluded), capped at the total. */
  elapsedSec(now) {
    const ms = this.activeMs + (this.state === 'running' ? now - this.runningSince : 0);
    return Math.min(ms / 1000, this.totalSec);
  }

  start(now) {
    if (this.state !== 'ready') return;
    this.state = 'running';
    this.runningSince = now;
    this.tick(now);
  }

  pause(now) {
    if (this.state !== 'running') return;
    this.activeMs += now - this.runningSince;
    this.runningSince = null;
    this.state = 'paused';
    this._emit({ type: 'paused', zone: this.zone });
  }

  resume(now) {
    if (this.state !== 'paused') return;
    this.state = 'running';
    this.runningSince = now;
    this._emit({ type: 'resumed', zone: this.zone });
    this.tick(now);
  }

  stop(now) {
    if (this.state === 'running') this.activeMs += now - this.runningSince;
    if (this.state !== 'running' && this.state !== 'paused') return;
    this.runningSince = null;
    this.state = 'stopped';
    this._emit({ type: 'stopped', zone: this.zone });
  }

  tick(now) {
    if (this.state !== 'running') return;
    const elapsed = this.elapsedSec(now);
    if (elapsed >= this.totalSec) {
      this.activeMs = this.totalSec * 1000;
      this.runningSince = null;
      this.state = 'finished';
      this._emit({ type: 'finished', zone: this.zone });
      return;
    }

    const index = this.zones.findIndex((z) => elapsed < z.end);
    if (index !== this.zoneIndex) {
      const previous = this.zone;
      this.zoneIndex = index;
      this._emit({
        type: 'zone',
        zone: this.zone,
        phaseChanged: !previous || previous.phaseIndex !== this.zone.phaseIndex,
      });
    }

    const zone = this.zone;
    const offset = elapsed - zone.start;
    for (const cue of zone.cues || []) {
      this._fireOnce(`cue:${zone.id}:${cue.at}`, cue.at, offset, { type: 'cue', zone, line: cue });
    }
    const enc = this.encouragements.get(zone.id);
    if (enc) {
      this._fireOnce(`enc:${zone.id}`, enc.at, offset, { type: 'encourage', zone, line: enc.line });
    }
  }

  _fireOnce(key, at, offset, event) {
    if (offset < at || this.fired.has(key)) return;
    this.fired.add(key);
    if (offset - at <= STALE_AFTER_SEC) this._emit(event);
  }

  _emit(event) {
    this.onEvent(event);
  }
}
