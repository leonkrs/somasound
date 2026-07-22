import { parseSomaDocument, serializeSomaDocument } from './documents.js';
import { isDesktop, listRecentDocuments, readTextDocument, saveTextDocument } from './platform.js';

export const RECOVERY_KEY = 'somatone.desktop.recovery.v1';
export const CLEAN_KEY = 'somatone.desktop.clean-exit.v1';
export const LAST_SAVE_KEY = 'somatone.desktop.last-save.v1';

export function recoveryDecision(candidate, lastSavedAt = 0, wasClean = false) {
  if (!candidate?.document) return 'none';
  if ((candidate.modified || 0) <= Number(lastSavedAt || 0)) return 'stale';
  return wasClean ? 'offer-newer' : 'offer-unclean';
}

export class DebouncedRecovery {
  constructor(write, options = {}) {
    this.write = write;
    this.delay = options.delay || 1800;
    this.setTimer = options.setTimer || ((callback, delay) => globalThis.setTimeout(callback, delay));
    this.clearTimer = options.clearTimer || (timer => globalThis.clearTimeout(timer));
    this.onError = options.onError || (() => {});
    this.timer = null;
    this.pending = false;
  }
  markChanged() {
    this.pending = true;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.flush().catch(error => this.onError(error));
    }, this.delay);
  }
  async flush() {
    if (!this.pending) return false;
    this.pending = false;
    await this.write();
    return true;
  }
  cancel() {
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
    this.pending = false;
  }
}

function localStore(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage || null; } catch { return null; }
}

export class RecoveryService {
  constructor(options) {
    this.capture = options.capture;
    this.title = options.title || (() => 'Recovery');
    this.runtime = options.runtime || globalThis;
    this.storage = localStore(options.storage);
    this.scheduler = new DebouncedRecovery(() => this.write(), options);
  }
  markChanged() { this.scheduler.markChanged(); }
  flush() { return this.scheduler.flush(); }

  startSession() {
    const wasClean = this.storage?.getItem(CLEAN_KEY) === '1';
    try { this.storage?.setItem(CLEAN_KEY, '0'); } catch { /* unavailable */ }
    return wasClean;
  }
  markClean() {
    try { this.storage?.setItem(CLEAN_KEY, '1'); } catch { /* unavailable */ }
  }
  lastSavedAt() {
    try { return Number(this.storage?.getItem(LAST_SAVE_KEY) || 0); } catch { return 0; }
  }
  successfulSave(at = Date.now()) {
    try {
      this.storage?.setItem(LAST_SAVE_KEY, String(at));
      if (!isDesktop(this.runtime)) this.storage?.removeItem(RECOVERY_KEY);
    } catch { /* unavailable */ }
  }

  async write() {
    const contents = serializeSomaDocument(this.capture(), {
      title: this.title(), metadata: { recovery: true },
    });
    if (isDesktop(this.runtime)) {
      return saveTextDocument(
        { dir: 'recovery', name: 'current.soma', overwrite: true },
        contents,
        { name: 'current.soma', runtime: this.runtime },
      );
    }
    this.storage?.setItem(RECOVERY_KEY, JSON.stringify({ contents, modified: Date.now() }));
    return { name: 'current.soma', path: null, renamed: false };
  }

  async candidate() {
    if (isDesktop(this.runtime)) {
      const entries = await listRecentDocuments('recovery', 1, this.runtime);
      if (!entries.length) return null;
      const document = parseSomaDocument(await readTextDocument(entries[0].path, this.runtime));
      return { document, modified: entries[0].modified || 0, reference: entries[0].path };
    }
    try {
      const saved = JSON.parse(this.storage?.getItem(RECOVERY_KEY) || 'null');
      return saved ? { document: parseSomaDocument(saved.contents), modified: saved.modified || 0 } : null;
    } catch { return null; }
  }
}
