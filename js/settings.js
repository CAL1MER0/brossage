/** Parent settings: first name, voice, speed, backup. */
import { buildBackup, entriesToCSV, parseBackup } from './backup.js';
import { dateKey } from './time.js';
import { shareOrDownload } from './ui.js';

export class SettingsScreen {
  constructor({ root, app }) {
    this.root = root;
    this.app = app;
    this.name = root.querySelector('#set-name');
    this.voiceSelect = root.querySelector('#set-voice');
    this.voiceNote = root.querySelector('#voice-note');
    this.rate = root.querySelector('#set-rate');
    this.message = root.querySelector('#backup-message');
    this.fileInput = root.querySelector('#import-file');

    this.name.addEventListener('change', () => this.saveName());
    this.voiceSelect.addEventListener('change', () => this.saveVoice());
    this.rate.addEventListener('change', () => this.saveVoice());
    root.querySelector('#btn-test-voice').addEventListener('click', () => this.testVoice());
    root.querySelector('#btn-export-csv').addEventListener('click', () => this.exportCSV());
    root.querySelector('#btn-export-json').addEventListener('click', () => this.exportJSON());
    root.querySelector('#btn-import').addEventListener('click', () => this.fileInput.click());
    this.fileInput.addEventListener('change', () => this.importJSON());
  }

  async open() {
    const { app } = this;
    this.name.value = app.child.name || '';
    this.message.textContent = '';
    const settings = app.settings.get();
    this.rate.value = settings.rate;

    await app.voice.loadVoices();
    const voices = app.voice.frenchVoices();
    app.voice.configure(settings);
    this.voiceSelect.innerHTML = voices
      .map((v) => `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`)
      .join('');
    if (app.voice.voice) this.voiceSelect.value = app.voice.voice.voiceURI;
    this.voiceSelect.disabled = !voices.length;
    this.voiceNote.textContent = !app.voice.supported
      ? 'Ce navigateur ne sait pas parler.'
      : voices.length
        ? "D'autres voix françaises peuvent être téléchargées dans Réglages iPhone › Accessibilité › Contenu énoncé › Voix."
        : 'Aucune voix française trouvée sur cet appareil.';
  }

  async saveName() {
    const name = this.name.value.trim();
    this.app.child = await this.app.profiles.update(this.app.child.id, { name });
    this.app.onChildChanged();
  }

  saveVoice() {
    const settings = this.app.settings.set({
      voiceURI: this.voiceSelect.value || null,
      rate: Number(this.rate.value),
    });
    this.app.voice.configure(settings);
  }

  testVoice() {
    this.saveVoice();
    this.app.chime.unlock();
    this.app.voice.cancel();
    this.app.voice.say(this.app.lineFor({ id: 'test', text: 'Coucou{name} ! Voici ma voix. En haut, à droite.' }));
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
      this.name.value = app.child.name || '';
    } catch (error) {
      this.message.textContent = error.message;
    }
  }
}
