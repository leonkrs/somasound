import { isDesktop, openFileDialog, readTextDocument, saveFileDialog, saveTextDocument } from './platform.js';

export const SOMA_FORMAT = 'soma.session';
export const SOMA_VERSION = 1;
export const SOMA_FILTERS = [{ name: 'SOMA document', extensions: ['soma'] }];

export class SomaDocumentError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SomaDocumentError';
    this.code = code;
  }
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => JSON.parse(JSON.stringify(value));

export function documentFilename(title = 'untitled') {
  const forbidden = '<>:' + String.fromCharCode(34) + '/\\|?*';
  let stem = Array.from(String(title).normalize('NFKC'))
    .map(character => forbidden.includes(character) || character.charCodeAt(0) < 32 ? '-' : character)
    .join('').trim().slice(0, 90);
  while (stem.endsWith('.') || stem.endsWith(' ')) stem = stem.slice(0, -1);
  stem = stem || 'untitled';
  return stem.toLowerCase().endsWith('.soma') ? stem : stem + '.soma';
}

export function migrateSomaDocument(input) {
  if (!object(input) || input.format !== SOMA_FORMAT) {
    throw new SomaDocumentError('invalid-document', 'This file is not a SOMA session document.');
  }
  if (!Number.isInteger(input.version)) {
    throw new SomaDocumentError('invalid-document', 'The SOMA document has no valid version.');
  }
  if (input.version > SOMA_VERSION || input.version < 0) {
    throw new SomaDocumentError('unsupported-version',
      'This document uses version ' + input.version + '; this build supports up to version ' + SOMA_VERSION + '.');
  }
  let migrated = clone(input);
  if (migrated.version === 0) {
    migrated = {
      format: SOMA_FORMAT, version: 1, title: migrated.title || 'Untitled',
      createdAt: migrated.createdAt || null, savedAt: migrated.savedAt || null,
      instrument: migrated.instrument || { product: 'SOMA Studio' },
      state: migrated.recipe, metadata: migrated.metadata || {},
    };
  }
  return migrated;
}

export function validateSomaDocument(input) {
  const doc = migrateSomaDocument(input);
  if (!object(doc.state) || !Array.isArray(doc.state.voices)) {
    throw new SomaDocumentError('invalid-document', 'The SOMA document does not contain an instrument state.');
  }
  if (doc.state.voices.length < 1 || doc.state.voices.length > 32) {
    throw new SomaDocumentError('invalid-document', 'The SOMA document has an invalid voice bank.');
  }
  for (const voice of doc.state.voices) {
    if (!object(voice) || !Number.isFinite(Number(voice.freq))) {
      throw new SomaDocumentError('invalid-document', 'The SOMA document contains an invalid voice.');
    }
  }
  return {
    ...doc,
    title: typeof doc.title === 'string' && doc.title.trim() ? doc.title.trim() : 'Untitled',
    metadata: object(doc.metadata) ? doc.metadata : {},
  };
}

export function parseSomaDocument(text) {
  let input;
  try { input = JSON.parse(text); }
  catch { throw new SomaDocumentError('invalid-document', 'The SOMA document is not valid JSON.'); }
  return validateSomaDocument(input);
}

export function createSomaDocument(state, options = {}) {
  if (!object(state) || !Array.isArray(state.voices)) {
    throw new SomaDocumentError('invalid-state', 'The current instrument state cannot be saved.');
  }
  const now = options.now || new Date().toISOString();
  return validateSomaDocument({
    format: SOMA_FORMAT, version: SOMA_VERSION,
    title: options.title || 'Untitled',
    createdAt: options.createdAt || now, savedAt: now,
    instrument: { product: 'SOMA Studio', engine: options.engine || null },
    state: clone(state), metadata: options.metadata || {},
  });
}

export function serializeSomaDocument(state, options = {}) {
  return JSON.stringify(createSomaDocument(state, options), null, 2);
}

export function normaliseDocumentReference(source) {
  const raw = typeof source === 'string'
    ? source
    : source ? String(source.name || '') + ':' + (source.lastModified || 0) + ':' + (source.size || 0) : '';
  return raw.normalize('NFKC').split('\\').join('/').toLocaleLowerCase('en-US');
}

export class LaunchDocumentDeduper {
  constructor() { this.seen = new Set(); }
  take(source) {
    const key = normaliseDocumentReference(source);
    if (!key || this.seen.has(key)) return false;
    this.seen.add(key);
    return true;
  }
}

export class SomaDocumentService {
  constructor(options) {
    this.capture = options.capture;
    this.apply = options.apply;
    this.recent = options.recent || null;
    this.runtime = options.runtime || globalThis;
    this.engine = options.engine || null;
    this.current = null;
    this.dirty = false;
    this.lastExplicitSavedAt = 0;
  }

  markDirty() { this.dirty = true; }

  async loadSource(source, options = {}) {
    const text = await readTextDocument(source, this.runtime);
    const doc = parseSomaDocument(text);
    await this.apply(clone(doc.state), doc);
    const reference = typeof source === 'string' ? source : null;
    const name = reference ? reference.split('\\').pop().split('/').pop() : source?.name || documentFilename(doc.title);
    this.current = {
      title: doc.title, name, reference,
      target: reference && isDesktop(this.runtime)
        ? (options.shelf
          ? { dir: 'sessions', name, overwrite: true }
          : { path: reference, overwrite: true })
        : null,
      createdAt: doc.createdAt || null,
    };
    this.dirty = false;
    this.recent?.record({ title: doc.title, reference, name, lastOpened: Date.now() });
    return doc;
  }

  async open() {
    const picked = await openFileDialog(SOMA_FILTERS, false, this.runtime);
    if (!picked.length) return { cancelled: true };
    return { cancelled: false, document: await this.loadSource(picked[0]) };
  }

  async save(title, options = {}) {
    const saveAs = !!options.saveAs;
    const name = documentFilename(title || this.current?.title || 'Untitled');
    let target = this.current?.target;
    if (saveAs && isDesktop(this.runtime)) {
      const path = await saveFileDialog(name, SOMA_FILTERS, this.runtime);
      if (!path) return { cancelled: true };
      target = { path, overwrite: true };
    } else if (!target || !isDesktop(this.runtime)) {
      target = { dir: 'sessions', name, overwrite: false };
    }
    const now = new Date().toISOString();
    const contents = serializeSomaDocument(this.capture(), {
      title: title || this.current?.title || 'Untitled',
      createdAt: this.current?.createdAt, now, engine: this.engine,
    });
    const saved = await saveTextDocument(target, contents, { name, runtime: this.runtime });
    const shelfTarget = target.path
      ? { path: saved.path || target.path, overwrite: true }
      : { dir: 'sessions', name: saved.name || name, overwrite: true };
    this.current = {
      title: title || this.current?.title || 'Untitled',
      name: saved.name || name, reference: saved.path || null,
      target: isDesktop(this.runtime) ? shelfTarget : null,
      createdAt: this.current?.createdAt || now,
    };
    this.dirty = false;
    this.lastExplicitSavedAt = Date.now();
    this.recent?.record({
      title: this.current.title, reference: this.current.reference,
      name: this.current.name, lastOpened: Date.now(), lastSaved: this.lastExplicitSavedAt,
    });
    return { cancelled: false, saved };
  }

  saveAs(title) { return this.save(title, { saveAs: true }); }
}
