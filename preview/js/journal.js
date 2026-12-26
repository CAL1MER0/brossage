/** Calendar of brushing sessions: one morning and one evening mark per day. */
import { ICONS } from './ui.js';
import { clockOf, dateKey, formatClock } from './time.js';

const WEEKDAYS = ['lu', 'ma', 'me', 'je', 've', 'sa', 'di'];
const SLOT_LABEL = { morning: 'Matin', evening: 'Soir' };
const STATUS_LABEL = { completed: 'terminé', interrupted: 'interrompu', in_progress: 'en cours' };
const RANK = { completed: 2, interrupted: 1, in_progress: 1 };

const monthTitle = new Intl.DateTimeFormat('fr-CH', { month: 'long', year: 'numeric' });
const dayTitle = new Intl.DateTimeFormat('fr-CH', { weekday: 'long', day: 'numeric', month: 'long' });
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Best status per day and slot: { '2026-12-20': { morning: 'completed', evening: 'interrupted' } } */
export function summarize(entries) {
  const days = {};
  for (const entry of entries) {
    const day = (days[entry.date] ||= {});
    const best = day[entry.slot];
    if (!best || RANK[entry.status] > RANK[best]) day[entry.slot] = entry.status;
  }
  return days;
}

export class Journal {
  constructor({ root, log }) {
    this.root = root;
    this.log = log;
    this.grid = root.querySelector('.cal-grid');
    this.title = root.querySelector('.cal-title');
    this.details = root.querySelector('.cal-details');
    root.querySelector('[data-month="-1"]').addEventListener('click', () => this.shift(-1));
    root.querySelector('[data-month="1"]').addEventListener('click', () => this.shift(1));
    this.grid.addEventListener('click', (event) => {
      const cell = event.target.closest('[data-date]');
      if (!cell) return;
      this.selected = cell.dataset.date;
      this.render();
    });
  }

  async open() {
    // Version 1 has a single child, so every entry is shown.
    this.entries = await this.log.list();
    this.days = summarize(this.entries);
    const today = new Date();
    this.month = new Date(today.getFullYear(), today.getMonth(), 1);
    this.selected = dateKey(today);
    this.render();
  }

  shift(months) {
    this.month = new Date(this.month.getFullYear(), this.month.getMonth() + months, 1);
    this.render();
  }

  render() {
    const year = this.month.getFullYear();
    const month = this.month.getMonth();
    this.title.textContent = capitalize(monthTitle.format(this.month));

    const today = dateKey(new Date());
    const blanks = (new Date(year, month, 1).getDay() + 6) % 7; // weeks start on Monday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = WEEKDAYS.map((d) => `<div class="cal-weekday">${d}</div>`);
    for (let i = 0; i < blanks; i += 1) cells.push('<div></div>');
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = dateKey(new Date(year, month, day));
      const marks = this.days[key] || {};
      const classes = ['cal-day', key === today ? 'today' : '', key === this.selected ? 'selected' : ''].join(' ');
      cells.push(
        `<button class="${classes}" data-date="${key}">
          <span class="cal-num">${day}</span>
          <span class="cal-marks">
            <span class="mark ${marks.morning || 'none'}">${ICONS.sun}</span>
            <span class="mark ${marks.evening || 'none'}">${ICONS.moon}</span>
          </span>
        </button>`,
      );
    }
    this.grid.innerHTML = cells.join('');
    this.renderDetails();
  }

  renderDetails() {
    const [y, m, d] = this.selected.split('-').map(Number);
    const entries = this.entries.filter((e) => e.date === this.selected);
    const items = entries.length
      ? entries
          .map(
            (e) => `<li class="entry ${e.status}">
              <span class="mark ${e.status}">${e.slot === 'morning' ? ICONS.sun : ICONS.moon}</span>
              <span>${SLOT_LABEL[e.slot]} · ${clockOf(e.startedAt)}</span>
              <span class="entry-status">${STATUS_LABEL[e.status]} · ${formatClock(e.brushedSec)}</span>
            </li>`,
          )
          .join('')
      : '<li class="entry empty">Pas de brossage enregistré.</li>';
    this.details.innerHTML = `<h3>${capitalize(dayTitle.format(new Date(y, m - 1, d)))}</h3><ul>${items}</ul>`;
  }
}
