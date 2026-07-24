import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LaunchDocumentDeduper, SomaDocumentError, createSomaDocument, documentFilename,
  migrateSomaDocument, parseSomaDocument, serializeSomaDocument,
} from '../src/documents.js';
import { RecentSessions } from '../src/recent.js';
import { DebouncedRecovery, recoveryDecision } from '../src/recovery.js';

const state = () => ({
  v: 1,
  voices: [{ on: true, freq: 136.1, wave: 'sine', level: 0.5, pan: 0 }],
  cutoff: 2600,
});

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

test('.soma serialization is transparent, versioned, and round-trips state', () => {
  const text = serializeSomaDocument(state(), {
    title: 'Été Room', now: '2026-07-18T10:00:00.000Z', engine: 'SM-01',
  });
  const raw = JSON.parse(text);
  assert.equal(raw.format, 'soma.session');
  assert.equal(raw.version, 1);
  assert.equal(raw.title, 'Été Room');
  assert.deepEqual(parseSomaDocument(text).state, state());
});

test('session filenames are deterministic and filesystem-safe', () => {
  assert.equal(documentFilename('  Night:Field / Take*01  '), 'Night-Field - Take-01.soma');
  assert.equal(documentFilename('Already.SOMA'), 'Already.SOMA');
  assert.equal(documentFilename('...'), 'untitled.soma');
});

test('.soma validation explains invalid and unsupported documents', () => {
  assert.throws(() => parseSomaDocument('{'), error =>
    error instanceof SomaDocumentError && error.code === 'invalid-document');
  assert.throws(() => createSomaDocument({ nope: true }), error =>
    error.code === 'invalid-state');
  assert.throws(() => migrateSomaDocument({ format: 'soma.session', version: 99 }), error =>
    error.code === 'unsupported-version');
});

test('version zero migrates explicitly from recipe to state', () => {
  const migrated = migrateSomaDocument({
    format: 'soma.session', version: 0, title: 'Old', recipe: state(),
  });
  assert.equal(migrated.version, 1);
  assert.deepEqual(migrated.state, state());
});

test('launch document deduplication handles slash, case, spaces and unicode', () => {
  const dedupe = new LaunchDocumentDeduper();
  assert.equal(dedupe.take('C:\\SOMA\\Été Room.soma'), true);
  assert.equal(dedupe.take('c:/soma/été room.soma'), false);
  assert.equal(dedupe.take('C:/SOMA/Other.soma'), true);
});

test('recent sessions are newest-first, bounded and deduplicated', () => {
  const recent = new RecentSessions({ storage: memoryStorage(), limit: 3 });
  recent.record({ title: 'One', reference: 'C:/One.soma', lastOpened: 1 });
  recent.record({ title: 'Two', reference: 'C:/Two.soma', lastOpened: 2 });
  recent.record({ title: 'One newer', reference: 'c:\\one.soma', lastOpened: 3 });
  recent.record({ title: 'Three', reference: 'C:/Three.soma', lastOpened: 4 });
  const items = recent.list();
  assert.deepEqual(items.map(item => item.title), ['Three', 'One newer', 'Two']);
  assert.equal(items.filter(item => item.reference.toLowerCase().includes('one.soma')).length, 1);
});

test('recovery writes are debounced and only flush meaningful changes', async () => {
  let queued = null;
  let writes = 0;
  const scheduler = new DebouncedRecovery(async () => { writes++; }, {
    delay: 10,
    setTimer: callback => { queued = callback; return 1; },
    clearTimer: () => { queued = null; },
  });
  assert.equal(await scheduler.flush(), false);
  scheduler.markChanged();
  scheduler.markChanged();
  assert.equal(writes, 0);
  await queued();
  assert.equal(writes, 1);
  assert.equal(await scheduler.flush(), false);
});

test('recovery timer defaults do not depend on a receiver binding', () => {
  const originalSet = globalThis.setTimeout;
  const originalClear = globalThis.clearTimeout;
  const calls = [];
  globalThis.setTimeout = function (callback, delay) {
    assert.equal(this, globalThis);
    calls.push(['set', delay]);
    return 17;
  };
  globalThis.clearTimeout = function (timer) {
    assert.equal(this, globalThis);
    calls.push(['clear', timer]);
  };
  try {
    const recovery = new DebouncedRecovery(async () => {}, { delay: 25 });
    recovery.markChanged();
    recovery.markChanged();
    assert.deepEqual(calls, [['set', 25], ['clear', 17], ['set', 25]]);
  } finally {
    globalThis.setTimeout = originalSet;
    globalThis.clearTimeout = originalClear;
  }
});

test('debounced recovery reports write failures through its visible error hook', async () => {
  let scheduled;
  let reported;
  const failure = new Error('disk full');
  const recovery = new DebouncedRecovery(async () => { throw failure; }, {
    setTimer: callback => { scheduled = callback; return 1; },
    clearTimer: () => {},
    onError: error => { reported = error; },
  });
  recovery.markChanged();
  scheduled();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reported, failure);
});

test('recovery decisions distinguish stale, clean-newer and unclean state', () => {
  const candidate = { document: {}, modified: 200 };
  assert.equal(recoveryDecision(null, 0, false), 'none');
  assert.equal(recoveryDecision(candidate, 200, false), 'stale');
  assert.equal(recoveryDecision(candidate, 100, true), 'offer-newer');
  assert.equal(recoveryDecision(candidate, 100, false), 'offer-unclean');
});

test('starting a session preserves the stored recovery candidate', async () => {
  const store = new Map();
  const storage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key),
  };
  const { RecoveryService, RECOVERY_KEY } = await import('../src/recovery.js');
  storage.setItem(RECOVERY_KEY, JSON.stringify({ modified: 200, title: 'HELD FIELD' }));
  const service = new RecoveryService({ capture: () => ({}), storage });
  service.startSession(); // marks the session open — the candidate must survive
  assert.equal(JSON.parse(storage.getItem(RECOVERY_KEY)).title, 'HELD FIELD');
});
