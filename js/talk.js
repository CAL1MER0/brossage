/**
 * What the voice says, and when: picks the wordings and places every line on the
 * 3-minute timeline, using the length of each recording so that lines never overlap.
 * No sound, screen or storage here: the same plan can be tested without a browser.
 *
 * Lines are ids into script.lines; their sound files are audio/<voice>/<id>.mp3.
 */
import { flattenZones } from './session.js';
import { slotFor } from './time.js';

/** Silence kept between two lines (seconds). */
export const GAP = 0.45;
/** Pieces of advice per session, in place of an encouragement or germ line. */
export const ADVICE_PER_SESSION = 4;

/** Rough length of a line without a recording (built-in voice): about 14 characters a second. */
export function estimateSec(text) {
  return 0.4 + (text || '').length / 14;
}

/**
 * Picks one wording out of several: never one already said in this session if it can help it,
 * and preferably not one said last time either.
 */
export class LinePicker {
  constructor({ random = Math.random, avoid = [] } = {}) {
    this.random = random;
    this.used = new Set();
    this.avoid = new Set(avoid);
  }

  pick(ids) {
    return this._choose(ids, true);
  }

  /** Among the wordings that pass fits() (e.g. short enough) and weren't said yet; null if none. */
  pickFitting(ids, fits) {
    return this._choose(ids.filter(fits), false);
  }

  _choose(ids, mayRepeat) {
    const fresh = ids.filter((id) => !this.used.has(id));
    const best = fresh.filter((id) => !this.avoid.has(id));
    const from = best.length ? best : fresh.length ? fresh : mayRepeat ? ids : [];
    if (!from.length) return null;
    const id = from[Math.floor(this.random() * from.length)];
    this.used.add(id);
    return id;
  }
}

const pad = (n) => String(n).padStart(2, '0');
const DAY_MS = 24 * 3600 * 1000;

/** Days since 1 January 1970 in local time (so a day starts at local midnight). */
function localDayNumber(date) {
  return Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) / DAY_MS);
}

/** The greeting of the day: the same all day; the two weekday wordings alternate week by week. */
/** True on her birthday; born on 29 February, she is celebrated on the 28th in other years. */
export function isBirthday({ day, month }, date) {
  const year = date.getFullYear();
  const leap = new Date(year, 1, 29).getMonth() === 1;
  const d = month === 2 && day === 29 && !leap ? 28 : day;
  return d === date.getDate() && month === date.getMonth() + 1;
}

export function greetingFor(script, date, { birthday = null, random = Math.random } = {}) {
  const { intro } = script;
  if (birthday && isBirthday(birthday, date)) {
    return intro.birthday[Math.floor(random() * intro.birthday.length)];
  }
  const special = intro.special[`${pad(date.getMonth() + 1)}-${pad(date.getDate())}`];
  if (special) return special[Math.floor(random() * special.length)];
  const options = intro.weekday[date.getDay()];
  // 1 January 1970 was a Thursday: count weeks from a Monday so the wording changes on Mondays.
  const week = Math.floor((localDayNumber(date) + 3) / 7);
  return options[week % options.length];
}

/** The introduction, said before the 3 minutes start. */
export function planIntro(script, picker, { date = new Date(), birthday = null, morningDone = false } = {}) {
  const evening = slotFor(date) === 'evening';
  const ids = [
    greetingFor(script, date, { birthday, random: picker.random }),
    picker.pick(script.pools[evening ? 'evening' : 'morning']),
  ];
  if (evening && morningDone) ids.push(picker.pick(script.pools.nod));
  ids.push(picker.pick(script.pools.start));
  return ids;
}

/** Which encouragement/germ slots become advice: spread over the session, never two in a row. */
function chooseAdviceSlots(count, wanted, random) {
  const chosen = new Set();
  if (!count || !wanted) return chosen;
  const groups = Math.min(wanted, count);
  let last = -2;
  for (let g = 0; g < groups; g += 1) {
    const from = Math.floor((g * count) / groups);
    const to = Math.floor(((g + 1) * count) / groups);
    const options = [];
    for (let i = from; i < to; i += 1) if (i !== last + 1) options.push(i);
    if (!options.length) continue;
    last = options[Math.floor(random() * options.length)];
    chosen.add(last);
  }
  return chosen;
}

/**
 * The talking during the 3 minutes: [{ id, at, dur, keep, zone, kind }], at in seconds from the start.
 * Each zone's timeline gives the moment of every line. A line that would run into the next
 * fixed line (or the next zone) is shifted, replaced by a shorter wording of the same kind,
 * or dropped if none fits; "where to brush" lines and the countdown are never dropped.
 */
export function planBrushing(script, picker, { duration }) {
  const { zones } = flattenZones(script);
  const fillCount = zones.reduce((n, z) => n + z.timeline.filter((s) => s.fill).length, 0);
  const advice = chooseAdviceSlots(fillCount, ADVICE_PER_SESSION, picker.random);
  let fillIndex = 0;

  const lines = [];
  let cursor = -Infinity;
  zones.forEach((zone, zoneIndex) => {
    const slots = zone.timeline.map((slot) => {
      let options = slot.say || script.pools[slot.pool];
      let kind = slot.pool || 'say';
      if (slot.fill) {
        if (advice.has(fillIndex)) {
          options = script.pools.advice;
          kind = 'advice';
        }
        fillIndex += 1;
      }
      const planned = { options, kind, keep: !!slot.keep, zone: zoneIndex, at: zone.start + slot.at };
      if (slot.keep) {
        // Fixed lines are chosen first: the countdown is placed from its length, to end with the zone.
        planned.id = picker.pick(options);
        planned.dur = duration(planned.id);
        if (slot.at === 'end') planned.at = zone.end - planned.dur - 0.25;
      }
      return planned;
    });
    slots.forEach((slot, i) => {
      const start = Math.max(slot.at, cursor + GAP);
      const next = slots.slice(i + 1).find((s) => s.keep);
      const room = (next ? next.at : zone.end) - GAP - start;
      let { id, dur } = slot;
      if (!slot.keep) {
        id = picker.pickFitting(slot.options, (option) => duration(option) <= room);
        if (!id) return;
        dur = duration(id);
      }
      lines.push({ id, at: Math.round(start * 100) / 100, dur, keep: slot.keep, zone: slot.zone, kind: slot.kind });
      cursor = start + dur;
    });
  });
  return lines;
}

/** Said after a pause: "on continue" and where she was. */
export function planResume(script, picker, zoneIndex) {
  const { zones } = flattenZones(script);
  const zone = zones[Math.max(0, Math.min(zoneIndex, zones.length - 1))];
  return [picker.pick(script.pools.restart), picker.pick(zone.resume)];
}

/** Said after the fanfare: well done, spit, and good day or good night. */
export function planEnd(script, picker, { date = new Date() } = {}) {
  const evening = slotFor(date) === 'evening';
  return [
    picker.pick(script.pools.ending),
    picker.pick(script.pools.spit),
    picker.pick(script.pools[evening ? 'byeEvening' : 'byeMorning']),
  ];
}

/** Every line id that the script can say (for checks and for loading the sounds in advance). */
export function allLineIds(script) {
  return Object.keys(script.lines);
}
