import { normaliseDocumentReference } from './documents.js';

export const RECENT_KEY = 'somatone.desktop.recents.v1';

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export class RecentSessions {
  constructor(options = {}) {
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.limit = options.limit || 8;
  }

  list() {
    try {
      const value = JSON.parse(this.storage?.getItem(RECENT_KEY) || '[]');
      return Array.isArray(value)
        ? value.filter(item => item && typeof item.title === 'string')
          .sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0)).slice(0, this.limit)
        : [];
    } catch { return []; }
  }

  write(items) {
    try {
      this.storage?.setItem(RECENT_KEY, JSON.stringify(items.slice(0, this.limit)));
      return true;
    } catch { return false; }
  }

  record(entry) {
    const key = normaliseDocumentReference(entry.reference || entry.name || entry.title);
    const next = this.list().filter(item =>
      normaliseDocumentReference(item.reference || item.name || item.title) !== key);
    next.unshift({
      title: entry.title, reference: entry.reference || null,
      name: entry.name || entry.title, lastOpened: entry.lastOpened || Date.now(),
      lastSaved: entry.lastSaved || null, missing: false,
    });
    this.write(next);
    return next.slice(0, this.limit);
  }

  markMissing(reference) {
    const key = normaliseDocumentReference(reference);
    const items = this.list().map(item =>
      normaliseDocumentReference(item.reference || item.name) === key
        ? { ...item, missing: true } : item);
    this.write(items);
    return items;
  }

  remove(reference) {
    const key = normaliseDocumentReference(reference);
    const items = this.list().filter(item =>
      normaliseDocumentReference(item.reference || item.name) !== key);
    this.write(items);
    return items;
  }
}
