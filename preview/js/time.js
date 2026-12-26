/** Brushing that starts from this hour on counts as "evening". */
export const EVENING_FROM_HOUR = 15;

const pad = (n) => String(n).padStart(2, '0');

/** Local date and time with its UTC offset, e.g. 2026-12-20T19:45:12+01:00 */
export function toLocalISO(date) {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${dateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** Local calendar day, e.g. 2026-12-20 */
export function dateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function slotFor(date) {
  return date.getHours() < EVENING_FROM_HOUR ? 'morning' : 'evening';
}

/** 125 → "2:05" */
export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** The hours and minutes of an ISO string as written, e.g. "19:45" */
export function clockOf(iso) {
  return iso ? iso.slice(11, 16) : '';
}
