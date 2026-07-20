// Wave 1 · P0 substrate — the store/bus/storage/footer/entrance seam.
import test from 'node:test';
import assert from 'node:assert/strict';

import { EventBus, WRITERS } from '../src/core/bus.js';
import { FieldStore } from '../src/core/store.js';
import { Storage } from '../src/core/storage.js';
import { statusesFor, LENS_TRUTH, TRUTH } from '../src/ui/truth/footer.js';
import { ENTRANCE_GROUPS } from '../src/entrance/entrance.js';

// an AudioEngine double: three voices + the setter surface the registry drives
function audioDouble() {
  const calls = [];
  const audio = {
    calls,
    voices: [
      { id: 'A', on: true, freq: 136.10, level: 0.5, pan: 0, wave: 'sine' },
      { id: 'B', on: true, freq: 204.15, level: 0.22, pan: 0, wave: 'sine' },
      { id: 'C', on: false, freq: 272.20, level: 0.14, pan: 0, wave: 'sine' },
    ],
    cutoff: 2600, resonance: 0.8, drive: 1.15, chamber: 0.32, echo: 0.18, suiteSpread: 0.5,
  };
  audio.setVoice = (i, patch) => { Object.assign(audio.voices[i], patch); calls.push(['setVoice', i, patch]); };
  for (const [name, key] of [['setCutoff', 'cutoff'], ['setResonance', 'resonance'],
    ['setDrive', 'drive'], ['setChamber', 'chamber'], ['setEcho', 'echo'], ['setSuiteSpread', 'suiteSpread']]) {
    audio[name] = v => { audio[key] = v; calls.push([name, v]); };
  }
  return audio;
}

const devBus = () => new EventBus({ dev: true });

// ---- BUS: writer rights (contract §5) ----

test('bus enforces writer rights: B cannot write field/updated', () => {
  const b = devBus();
  assert.throws(() => b.publish('field/updated', {}, WRITERS.B), /writer-rights violation/);
});

test('bus allows A on field/updated and anyone on intent/param', () => {
  const b = devBus();
  let got = null;
  b.subscribe('field/updated', p => { got = p; });
  assert.equal(b.publish('field/updated', { changed: 'x' }, WRITERS.A), true);
  assert.equal(got.changed, 'x');
  assert.equal(b.publish('intent/param', { target: 'chain', param: 'q', value: 2 }, WRITERS.B), true);
});

test('bus rejects unknown topics and honours arrival/* wildcard for A only', () => {
  const b = devBus();
  assert.throws(() => b.publish('nonsense/topic', {}, WRITERS.A), /unknown topic/);
  assert.equal(b.publish('arrival/sternum', { kind: 'FELT' }, WRITERS.A), true);
  assert.throws(() => b.publish('arrival/sternum', {}, WRITERS.B), /writer-rights violation/);
});

test('bus warns (not throws) in production mode', () => {
  const b = new EventBus({ dev: false });
  const orig = console.warn; let warned = false; console.warn = () => { warned = true; };
  try { assert.equal(b.publish('field/updated', {}, WRITERS.B), false); }
  finally { console.warn = orig; }
  assert.equal(warned, true);
});

// ---- STORE: intent → state → audio (contract §4) ----

test('a chain intent updates FieldState AND drives the engine', () => {
  const audio = audioDouble();
  const store = new FieldStore({ eventBus: devBus() }).bindAudio(audio);
  const ok = store.applyIntent({ target: 'chain', param: 'filterHz', value: 1800, source: 'test' });
  assert.equal(ok, true);
  assert.equal(store.state.chain.filterHz, 1800);
  assert.equal(audio.cutoff, 1800);
});

test('intents clamp to the schema range', () => {
  const audio = audioDouble();
  const store = new FieldStore({ eventBus: devBus() }).bindAudio(audio);
  store.applyIntent({ target: 'chain', param: 'q', value: 999 });
  assert.equal(store.state.chain.q, 10);        // clamped 0.5..10
  store.applyIntent({ target: 'carrier', param: 'freqHz', value: 5 });
  assert.equal(store.state.carrier.freqHz, 30); // clamped 30..2000
});

test('a per-voice intent routes to the right engine voice', () => {
  const audio = audioDouble();
  const store = new FieldStore({ eventBus: devBus() }).bindAudio(audio);
  store.applyIntent({ target: 'voice:B', param: 'level', value: 0.4 });
  assert.equal(audio.voices[1].level, 0.4);
  store.applyIntent({ target: 'voice:C', param: 'muted', value: false });
  assert.equal(audio.voices[2].on, true); // muted:false → on:true
});

test('an unknown param is rejected with a warning, never a throw', () => {
  const audio = audioDouble();
  const store = new FieldStore({ eventBus: devBus() }).bindAudio(audio);
  const orig = console.warn; let warned = false; console.warn = () => { warned = true; };
  let ok;
  try { ok = store.applyIntent({ target: 'chain', param: 'nope', value: 1 }); }
  finally { console.warn = orig; }
  assert.equal(ok, false);
  assert.equal(warned, true);
});

test('pitchShift is state-only (CONTRACT-GAP) — no engine call', () => {
  const audio = audioDouble();
  const store = new FieldStore({ eventBus: devBus() }).bindAudio(audio);
  const before = audio.calls.length;
  store.applyIntent({ target: 'chain', param: 'pitchShift', value: 7 });
  assert.equal(store.state.chain.pitchShift, 7);
  assert.equal(audio.calls.length, before); // no audio setter fired
});

test('POLARITY coupling nudges the two pole voices apart in pan', () => {
  const audio = audioDouble();
  const store = new FieldStore({ eventBus: devBus() }).bindAudio(audio);
  store.setPolarity({ enabled: true, coupling: -1 }); // full repulsion
  assert.ok(audio.voices[0].pan < 0, 'pole A pushed left');
  assert.ok(audio.voices[1].pan > 0, 'pole B pushed right');
  store.setPolarity({ enabled: false });
  assert.equal(audio.voices[0].pan, 0);
  assert.equal(audio.voices[1].pan, 0);
});

test('the store is the only publisher of field/updated', () => {
  const bus = devBus();
  let count = 0;
  bus.subscribe('field/updated', () => { count++; });
  const store = new FieldStore({ eventBus: bus }).bindAudio(audioDouble());
  const c0 = count;
  store.applyIntent({ target: 'chain', param: 'drive', value: 2 });
  assert.equal(count, c0 + 1); // exactly one field/updated per applied intent
});

// ---- STORAGE: soma:* namespace, A-only shelves (contract §11) ----

test('storage round-trips a session on the sessions shelf', () => {
  const s = new Storage();
  const key = Storage.key('sessions', 'usr-1');
  assert.equal(s.set(key, { name: 'test', v: 1 }), true);
  assert.deepEqual(s.get(key), { name: 'test', v: 1 });
  assert.equal(s.list('sessions').length, 1);
});

test('storage refuses a foreign (non-soma) key', () => {
  const s = new Storage();
  const orig = console.warn; console.warn = () => {};
  try {
    assert.equal(s.set('evil:key', 1), false);
    assert.equal(s.set('soma:unknownshelf:x', 1), false);
  } finally { console.warn = orig; }
});

// ---- FOOTER: truth status, all twelve doors (contract §1, §3) ----

test('every one of the twelve doors carries a valid truth footer', () => {
  const ids = Object.keys(LENS_TRUTH);
  assert.equal(ids.length, 12, 'exactly twelve doors (MAGNETIC folded)');
  for (const id of ids) {
    const keys = statusesFor(id);
    assert.ok(keys.length >= 1, `${id} has ≥1 status`);
    for (const k of keys) assert.ok(TRUTH[k], `${id} status ${k} is a known TRUTH kind`);
  }
});

test('CYMATICS footer follows its mode', () => {
  assert.deepEqual(statusesFor('L·04', 'REFERENCE'), ['MODELED']);
  assert.deepEqual(statusesFor('L·04', 'LIVE'), ['MEASURED', 'MODELED']);
});

// ---- ENTRANCE: five intention groups (contract §2) ----

test('the entrance is five groups covering the practice/play/shape/observe/seal doors', () => {
  assert.equal(ENTRANCE_GROUPS.length, 5);
  assert.deepEqual(ENTRANCE_GROUPS.map(g => g.key), ['PRACTICE', 'PLAY', 'SHAPE', 'OBSERVE', 'SEAL']);
  const doorIds = ENTRANCE_GROUPS.flatMap(g => g.doors.map(d => d.lensId));
  for (const id of doorIds) assert.ok(LENS_TRUTH[id], `${id} is a real door`);
  assert.ok(!doorIds.includes('L·06'), 'MAGNETIC has no entrance door');
});

// ---- the chamber crossfades dry against wet (engine 2.2.0) ----
// Raising the room used to add reverb on top of an undiminished dry signal, so
// it never read as distance. Equal power keeps the level steady while the
// source recedes.
import { dryGainFor, wetGain } from '../src/engine/audio.js';

test('a dry chamber is present and a full chamber has receded', () => {
  assert.ok(dryGainFor(0) > 0.99, 'at 0 the source is dry and present');
  assert.ok(wetGain(0) < 0.01, 'at 0 there is no room');
  assert.ok(dryGainFor(1) < 0.01, 'at 1 the source has gone into the room');
  assert.ok(wetGain(1) > 0.99, 'at 1 the room is all there is');
});

test('the dry recedes as the wet rises — it is a crossfade, not a send', () => {
  let lastDry = Infinity, lastWet = -Infinity;
  for (let v = 0; v <= 1.0001; v += 0.1) {
    const d = dryGainFor(v), w = wetGain(v);
    assert.ok(d <= lastDry + 1e-9, `dry never rises (at ${v.toFixed(1)})`);
    assert.ok(w >= lastWet - 1e-9, `wet never falls (at ${v.toFixed(1)})`);
    lastDry = d; lastWet = w;
  }
});

test('the move holds equal power, so distance is not heard as volume', () => {
  for (let v = 0; v <= 1.0001; v += 0.125) {
    const power = dryGainFor(v) ** 2 + wetGain(v) ** 2;
    assert.ok(Math.abs(power - 1) < 1e-9, `equal power at ${v.toFixed(3)}`);
  }
});

test('the chamber value is clamped, never inverted by a stray input', () => {
  assert.equal(dryGainFor(-1), dryGainFor(0));
  assert.equal(wetGain(2), wetGain(1));
});
