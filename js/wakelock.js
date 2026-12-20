/** Keeps the screen on during a session (Screen Wake Lock API). */
export class ScreenAwake {
  constructor() {
    this.lock = null;
    this.wanted = false;
    document.addEventListener('visibilitychange', () => {
      // The system releases the lock when the app is hidden: take it again on return.
      if (this.wanted && document.visibilityState === 'visible') this._acquire();
    });
  }

  get supported() {
    return 'wakeLock' in navigator;
  }

  enable() {
    this.wanted = true;
    return this._acquire();
  }

  disable() {
    this.wanted = false;
    this.lock?.release().catch(() => {});
    this.lock = null;
  }

  async _acquire() {
    if (!this.supported || this.lock) return;
    try {
      this.lock = await navigator.wakeLock.request('screen');
      this.lock.addEventListener('release', () => {
        this.lock = null;
      });
    } catch {
      this.lock = null;
    }
  }
}
