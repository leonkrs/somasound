// THE VERSION CONTRACT — the baseline that must hold before ENGINE_VERSION
// ever moves. A MOMENT re-grows a session on another machine from a few
// hundred bytes, so the rule that decides whether a sealed field is honoured
// or refused is the most consequential branch in the instrument. It had no
// coverage; this is that coverage, established BEFORE the 2.4.0 migration.
//
// Three versions are distinct and must not be conflated:
//   APP version     release/build distribution        (package.json, 0.1.1)
//   ENGINE version  sealed reproduction semantics     (moment.js, 2.3.0)
//   RECIPE version  serialized state grammar          (recipe.v, 1)
// This file tests the ENGINE and RECIPE layers. The app version is irrelevant
// to reproduction and must never gate a moment.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ENGINE, ENGINE_NAME, ENGINE_VERSION, computeEngineHash, suiteMaterial,
  sealMoment, openMoment, EngineMismatch,
} from '../src/engine/moment.js';
import { encodeToken, decodeToken } from '../src/engine/record.js';
import { SUITES } from '../src/engine/suites.js';

const GOLDEN = JSON.parse(
  readFileSync(new URL('./fixtures/moment-sm01-2.3.0.json', import.meta.url), 'utf8'));

const recipe = () => ({
  v: 1,
  voices: [{ on: true, freq: 136.10, wave: 'prophet', level: 0.6, pan: 0 }],
  suiteSpread: 0.5, chamber: 0.42, chamberIR: 'glass', masterTune: 0,
  suite: { id: 'lichen', clock: 'breath' }, bpm: 100, pitch: 0,
  breath: { inhale: 4, hold: 1, exhale: 6 }, lens: 0,
});

// restamp a sealed token's engine block — the only way to forge a foreign or
// future moment without actually shipping another engine
function restamp(token, engine) {
  const r = decodeToken(token);
  r.m.engine = engine;
  return encodeToken(r);
}

// ---------------------------------------------------------------- the canary

test('the engine identity is exactly what sealed moments in the wild expect', () => {
  // If this fails, something moved the reproduction contract. That is allowed
  // — but it must be DELIBERATE, and it must come with a migration. A silent
  // change here invalidates every moment anyone has ever shared.
  assert.equal(ENGINE_NAME, 'SM-01');
  assert.equal(ENGINE_VERSION, '2.3.0');
  assert.equal(ENGINE.hash, 'ec828b4d');
});

// ------------------------------------------------------------- round-tripping

test('a moment sealed by this engine opens on this engine', () => {
  const token = sealMoment(recipe(), { sealed: 1753200000000 });
  const opened = openMoment(token);
  assert.ok(opened, 'it opens');
  assert.equal(opened.m.engine.hash, ENGINE.hash);
  assert.equal(opened.m.engine.version, ENGINE_VERSION);
});

test('the recipe survives sealing intact — a moment re-grows the same field', () => {
  const before = recipe();
  const opened = openMoment(sealMoment(before, { sealed: 1753200000000 }));
  for (const k of Object.keys(before)) {
    assert.deepEqual(opened[k], before[k], `${k} survived the round trip`);
  }
  assert.equal(opened.v, 1, 'the recipe grammar is v1');
});

test('the sealed moment carries its space and time anchors', () => {
  const token = sealMoment(recipe(), { sealed: 1753200000000, space: { width: 0.75 } });
  const opened = openMoment(token);
  assert.equal(opened.m.sealed, 1753200000000);
  assert.deepEqual(opened.m.space, { width: 0.75 });
});

// ------------------------------------------------------------------ refusals

test('a token with no engine contract is refused', () => {
  const bare = encodeToken(recipe());              // a plate, never sealed
  assert.throws(() => openMoment(bare), EngineMismatch);
  const stripped = decodeToken(sealMoment(recipe(), { sealed: 0 }));
  delete stripped.m.engine;
  assert.throws(() => openMoment(encodeToken(stripped)), EngineMismatch);
});

test('a foreign engine hash is refused, never silently played', () => {
  const foreign = restamp(sealMoment(recipe(), { sealed: 0 }),
    { name: 'SM-01', version: '9.9.9', hash: 'deadbeef' });
  assert.throws(() => openMoment(foreign), (e) => {
    assert.ok(e instanceof EngineMismatch);
    assert.equal(e.sealed.hash, 'deadbeef', 'the refusal reports what sealed it');
    assert.equal(e.current.hash, ENGINE.hash, 'and what this engine is');
    return true;
  });
});

test('a FUTURE engine moment is refused by this engine', () => {
  // the 2.4.0 direction: an old client must never half-play a newer field
  const futureHash = computeEngineHash(SUITES, '2.4.0');
  assert.notEqual(futureHash, ENGINE.hash, 'the version alone moves the hash');
  const future = restamp(sealMoment(recipe(), { sealed: 0 }),
    { name: 'SM-01', version: '2.4.0', hash: futureHash });
  assert.throws(() => openMoment(future), EngineMismatch);
});

// --------------------------------------------------- what actually moves it

test('the hash moves when the suite material changes, not just the version', () => {
  const base = computeEngineHash(SUITES, ENGINE_VERSION);
  assert.equal(base, ENGINE.hash);

  // a mutated chord voicing is a reproduction-affecting change
  const mutated = SUITES.map((s, i) => i > 0 ? s : {
    ...s, chords: s.chords.map((c, j) => j > 0 ? c : { ...c, offsets: [...c.offsets, 13] }),
  });
  assert.notEqual(computeEngineHash(mutated, ENGINE_VERSION), base,
    'changed chord material changes the hash');

  // key/order noise must NOT move it — only real content
  const reordered = [...SUITES].reverse();
  assert.equal(computeEngineHash(reordered, ENGINE_VERSION), base,
    'suite ORDER is canonicalised away');
  assert.equal(suiteMaterial(reordered), suiteMaterial(SUITES));
});

test('the version alone moves the hash — so a bump IS a contract change', () => {
  const a = computeEngineHash(SUITES, '2.3.0');
  const b = computeEngineHash(SUITES, '2.4.0');
  assert.equal(a, ENGINE.hash);
  assert.notEqual(a, b);
});

// ------------------------------------------------------- the bench escape

test('strict:false opens a refused moment for inspection, on the bench', () => {
  const foreign = restamp(sealMoment(recipe(), { sealed: 0 }),
    { name: 'SM-01', version: '9.9.9', hash: 'deadbeef' });
  assert.throws(() => openMoment(foreign), EngineMismatch, 'refused when sounded');
  const inspected = openMoment(foreign, { strict: false });
  assert.ok(inspected.voices, 'but still readable — OPEN ON BENCH · MAY DIFFER');
  assert.equal(inspected.m.engine.hash, 'deadbeef');
});

// --------------------------------------------------------- the golden moment

test('the golden 2.3.0 moment still opens — the baseline for any migration', () => {
  assert.equal(GOLDEN.engine.hash, 'ec828b4d');
  assert.equal(GOLDEN.engine.version, '2.3.0');
  const opened = openMoment(GOLDEN.token);
  assert.equal(opened.v, 1, 'it is a genuine v1 recipe');
  assert.equal(opened.m.engine.hash, 'ec828b4d');
  assert.equal(opened.voices[0].wave, 'prophet');
  assert.equal(opened.suite.id, 'lichen');
});

test('the golden moment carries NO material, figure, room or form state', () => {
  // This is the precondition the future 2.4.0 legacy door will check. A v1
  // recipe that is genuinely inert may be normalised to material=none +
  // figure=STILL; one carrying v2 behaviour under a legacy hash is malformed
  // and must be refused rather than trusted.
  const opened = openMoment(GOLDEN.token);
  for (const key of ['material', 'figure', 'body', 'room', 'form']) {
    assert.equal(opened[key], undefined, `a v1 moment has no ${key}`);
  }
});
