/** Parent settings: first name, birthday, voice, backup. */
import { buildBackup, entriesToCSV, parseBackup } from './backup.js';
import { unlockAudio } from './sound.js';
import { dateKey } from './time.js';
import { shareOrDownload } from './ui.js';
import { VOICES } from './voice.js';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** What each voice says when it is picked. */
const SAMPLE_LINE = 'start-1';

export class SettingsScreen {
  constructor({ root, app }) {
    this.root = root;
    this.app = app;
    this.name = root.querySelector('#set-name');
    this.day = root.querySelector('#set-bday-day');
    this.month = root.querySelector('#set-bday-month');
    this.voices = root.querySelector('#voice-choices');
    this.message = root.querySelector('#backup-message');
    this.fileInput = root.querySelector('#import-file');

    this.day.innerHTML = `<option value="">jour</option>${Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join('')}`;
    this.month.innerHTML = `<option value="">mois</option>${MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}`;
    this.voices.innerHTML = VOICES.map(
      (v) => `<button type="button" class="voice-choice" role="radio" data-voice="${v.id}" aria-checked="false">${v.label}</button>`,
    ).join('');

    this.name.addEventListener('change', () => this.saveName());
    this.day.addEventListener('change', () => this.saveBirthday());
    this.month.addEventListener('change', () => this.saveBirthday());
    this.voices.addEventListener('click', (event) => {
      const button = event.target.closest('[data-voice]');
      if (button) this.pickVoice(button.dataset.voice);
    });
    root.querySelector('#btn-export-csv').addEventListener('click', () => this.exportCSV());
    root.querySelector('#btn-export-json').addEventListener('click', () => this.exportJSON());
    root.querySelector('#btn-import').addEventListener('click', () => this.fileInput.click());
    this.fileInput.addEventListener('change', () => this.importJSON());
  }

  async open() {
    const { app } = this;
    this.name.value = app.child.name || '';
    this.day.value = app.child.birthday ? String(app.child.birthday.day) : '';
    this.month.value = app.child.birthday ? String(app.child.birthday.month) : '';
    this.limitDays();
    this.message.textContent = '';
    this.showVoice(app.voice.voice);
  }

  showVoice(voice) {
    this.voices.querySelectorAll('[data-voice]').forEach((button) => {
      button.setAttribute('aria-checked', String(button.dataset.voice === voice));
    });
  }

  /** Picks a voice and lets it speak (called from a tap, so sound may start). */
  pickVoice(voice) {
    const { app } = this;
    unlockAudio();
    app.voice.stop();
    const changed = voice !== app.voice.voice;
    app.voice.setVoice(voice);
    app.settings.set({ voice: app.voice.voice });
    this.showVoice(app.voice.voice);
    app.voice.sayAll([app.voice.extra('before'), SAMPLE_LINE, app.voice.extra('after')]);
    if (changed) app.keepVoiceOffline();
  }

  async saveName() {
    const name = this.name.value.trim();
    this.app.child = await this.app.profiles.update(this.app.child.id, { name });
    this.app.onChildChanged();
  }

  /** Days that don't exist in the chosen month (31 April, 30 February…) can't be picked. */
  limitDays() {
    const month = Number(this.month.value);
    const max = month ? [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] : 31;
    [...this.day.options].forEach((option) => {
      option.disabled = Number(option.value) > max;
    });
    if (Number(this.day.value) > max) this.day.value = '';
  }

  async saveBirthday() {
    this.limitDays();
    const day = Number(this.day.value);
    const month = Number(this.month.value);
    const birthday = day && month ? { day, month } : null;
    this.app.child = await this.app.profiles.update(this.app.child.id, { birthday });
  }

  async exportCSV() {
    const entries = await this.app.log.list();
    await shareOrDownload(`brossage-journal-${dateKey(new Date())}.csv`, 'text/csv', entriesToCSV(entries));
  }

  async exportJSON() {
    const backup = buildBackup({
      profiles: await this.app.profiles.list(),
      entries: await this.app.log.list(),
      appVersion: this.app.version,
    });
    await shareOrDownload(
      `brossage-sauvegarde-${dateKey(new Date())}.json`,
      'application/json',
      JSON.stringify(backup, null, 2),
    );
  }

  async importJSON() {
    const file = this.fileInput.files[0];
    this.fileInput.value = '';
    if (!file) return;
    try {
      const { profiles, entries } = parseBackup(await file.text());
      const { app } = this;
      // On a new phone (nothing logged yet), take over the backed-up child, name included.
      const ownEntries = await app.log.list({ childId: app.child.id });
      if (!ownEntries.length && profiles.length) {
        await app.profiles.replaceAll(profiles);
        app.child = await app.profiles.current();
        app.onChildChanged();
      } else {
        await app.profiles.merge(profiles);
      }
      const { added, updated } = await app.log.merge(entries);
      this.message.textContent = `Restauré : ${added} brossage(s) ajouté(s), ${updated} mis à jour.`;
      await this.open();
      this.message.textContent = `Restauré : ${added} brossage(s) ajouté(s), ${updated} mis à jour.`;
    } catch (error) {
      this.message.textContent = error.message;
    }
  }
}
