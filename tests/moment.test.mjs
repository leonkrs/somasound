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
  ENGINE, ENGINE_NAME, ENGINE_VERSION, RECIPE_VERSION, LEGACY_ENGINE_HASH,
  computeEngineHash, suiteMaterial, sealMoment, openMoment, EngineMismatch,
} from '../src/engine/moment.js';
import { encodeToken, decodeToken } from '../src/engine/record.js';
import { SUITES } from '../src/engine/suites.js';

const GOLDEN = JSON.parse(
  readFileSync(new URL('./fixtures/moment-sm01-2.3.0.json', import.meta.url), 'utf8'));

const recipe = () => ({
  v: 2,
  material: 'prophet2',
  figure: 'STILL',
  played: {
    instrument: 'prophet2', mode: 'chords',
    chord: { suite: 'lichen', index: 2 },
  },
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
  assert.equal(ENGINE_VERSION, '2.4.0');
  assert.equal(RECIPE_VERSION, 2);
  assert.equal(LEGACY_ENGINE_HASH, 'ec828b4d');
  assert.equal(ENGINE.hash, '101c9e3e');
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
  assert.equal(opened.v, 2, 'the recipe grammar is v2');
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
  const futureHash = computeEngineHash(SUITES, '9.0.0');
  assert.notEqual(futureHash, ENGINE.hash, 'the version alone moves the hash');
  const future = restamp(sealMoment(recipe(), { sealed: 0 }),
    { name: 'SM-01', version: '9.0.0', hash: futureHash });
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
  assert.equal(a, LEGACY_ENGINE_HASH);
  assert.equal(b, ENGINE.hash);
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

test('the golden 2.3.0 moment opens through conditional migration', () => {
  const rawBefore = decodeToken(GOLDEN.token);
  const opened = openMoment(GOLDEN.token);
  assert.equal(opened.v, 1, 'the original grammar remains visible');
  assert.equal(opened.m.engine.hash, LEGACY_ENGINE_HASH);
  assert.equal(opened.voices[0].wave, 'prophet');
  assert.equal(opened.suite.id, 'lichen');
  assert.equal(opened.material, 'none');
  assert.equal(opened.figure, 'STILL');
  assert.equal(opened.played.instrument, 'sine');
  assert.equal(opened.played.mode, 'field');
  assert.equal(opened.played.chord, null);
  assert.equal(opened._legacyV1, true);

  const rawAfter = decodeToken(GOLDEN.token);
  assert.deepEqual(rawAfter, rawBefore, 'opening never rewrites stored legacy bytes');
  for (const key of ['material', 'figure', 'body', 'room', 'form', 'played'])
    assert.equal(rawAfter[key], undefined, 'stored v1 has no ' + key);
});

test('old hash carrying v2 material or play-mode state is refused', () => {
  const forged = decodeToken(GOLDEN.token);
  forged.material = 'none';
  forged.played = { instrument: 'sine', mode: 'field' };
  assert.throws(() => openMoment(encodeToken(forged)), EngineMismatch);
});

test('old hash carrying a v2 recipe is refused', () => {
  const token = restamp(sealMoment(recipe(), { sealed: 0 }), GOLDEN.engine);
  assert.throws(() => openMoment(token), EngineMismatch);
});

test('unknown future recipe version is refused even under the current hash', () => {
  const forged = decodeToken(sealMoment(recipe(), { sealed: 0 }));
  forged.v = 3;
  assert.throws(() => openMoment(encodeToken(forged)), EngineMismatch);
});

test('new v2 Material, play mode and chord state round-trip intact', () => {
  const opened = openMoment(sealMoment(recipe(), { sealed: 22 }));
  assert.equal(opened.material, 'prophet2');
  assert.deepEqual(opened.played, recipe().played);
  assert.equal(opened.played.mode, 'chords');
});

test('an old engine identity would refuse the new engine hash', () => {
  assert.notEqual(ENGINE.hash, LEGACY_ENGINE_HASH);
  const raw = decodeToken(sealMoment(recipe(), { sealed: 0 }));
  assert.notEqual(raw.m.engine.hash, LEGACY_ENGINE_HASH);
});
