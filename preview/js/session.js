/**
 * Brushing session engine: timing only, no screen, sound or storage.
 *
 * The caller drives it with tick(now) (now = milliseconds from a monotonic clock)
 * and reacts to the events it reports through onEvent:
 *   zone       a new zone starts              { zone, phaseChanged }
 *   paused / resumed / stopped / finished    { zone }
 * What the voice says is planned separately (talk.js) on the same clock: elapsedSec().
 */

/** Flattens the phases of the script into zones with absolute start/end times (seconds). */
export function flattenZones(script) {
  const zones = [];
  let start = 0;
  script.phases.forEach((phase, phaseIndex) => {
    phase.zones.forEach((zone, indexInPhase) => {
      zones.push({
        ...zone,
        phase,
        phaseIndex,
        index: zones.length,
        firstOfPhase: indexInPhase === 0,
        start,
        end: start + zone.seconds,
      });
      start += zone.seconds;
    });
  });
  return { zones, totalSec: start };
}

export class BrushingSession {
  constructor(script, { onEvent = () => {} } = {}) {
    const { zones, totalSec } = flattenZones(script);
    this.zones = zones;
    this.totalSec = totalSec;
    this.onEvent = onEvent;
    this.state = 'ready'; // ready | running | paused | finished | stopped
    this.activeMs = 0; // time brushed before the current run
    this.runningSince = null;
    this.zoneIndex = -1;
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
  }

  _emit(event) {
    this.onEvent(event);
  }
}
