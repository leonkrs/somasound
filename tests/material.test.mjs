// MATERIAL — the anchor registry and the law for choosing between anchors.
// These tests exist mainly to stop two specific regressions:
//   1. someone "corrects" Prophet I's declared frequencies by measuring them,
//      which would silently change every moment already sealed against them;
//   2. someone drops Prophet II's C4 anchor again on the strength of the old
//      octave-error reading.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  MATERIALS, MATERIAL_IDS, getMaterial, nearestAnchor,
  resolve, stretchSemitones, trimGain,
} from '../src/engine/material.js';

// ---------------------------------------------------------------------------
// Prophet I is declared, not measured — and must stay that way
// ---------------------------------------------------------------------------

test('prophet I keeps its DECLARED frequencies, exactly', () => {
  // Idealised equal-temperament C's. If a future session measures the actual
  // recordings and writes those numbers here, every moment sealed under
  // SM-01 2.3.0 starts reproducing at a different pitch. Do not "fix" these.
  assert.deepEqual(
    MATERIALS.prophet1.anchors.map(a => a.freq),
    [32.70, 65.41, 130.81, 261.63, 523.25]);
  assert.equal(MATERIALS.prophet1.tuning, 'declared');
});

test('prophet I strike has no C4 anchor, and that is correct', () => {
  const ids = MATERIALS.prophet1Strike.anchors.map(a => a.id);
  assert.deepEqual(ids, [
    'prophet_strike_sub', 'prophet_strike_grave',
    'prophet_strike_med', 'prophet_strike_aigu',
  ]);
});

// ---------------------------------------------------------------------------
// Prophet II — the family that was thought to be missing a register
// ---------------------------------------------------------------------------

test('prophet II HAS a C4 anchor', () => {
  // The handoff recorded "the BRIGHT family has no C4 anchor" on an
  // autocorrelation octave error. HAUTMED2 measures 261.80 Hz at confidence
  // 0.99, with no energy at 131 Hz. Losing this anchor again would stretch
  // every pitch between C3 and C5 by up to an octave.
  const c4 = MATERIALS.prophet2.anchors.find(a => a.id === 'prophet2_hautmed');
  assert.ok(c4, 'prophet2_hautmed must exist');
  assert.ok(Math.abs(12 * Math.log2(c4.freq / 261.63)) < 0.1,
    'prophet2_hautmed must sit within a tenth of a semitone of C4');
});

test('prophet II covers C1..C5 with no gap wider than an octave', () => {
  const f = MATERIALS.prophet2.anchors.map(a => a.freq);
  for (let i = 1; i < f.length; i++) {
    const octaves = Math.log2(f[i] / f[i - 1]);
    assert.ok(octaves <= 1.01,
      `gap ${f[i - 1]}->${f[i]} spans ${octaves.toFixed(2)} octaves`);
  }
});

test('prophet II is measured, and essentially in tune', () => {
  assert.equal(MATERIALS.prophet2.tuning, 'measured');
  const ideal = [32.70, 65.41, 130.81, 261.63, 523.25];
  MATERIALS.prophet2.anchors.forEach((a, i) => {
    const cents = 1200 * Math.log2(a.freq / ideal[i]);
    assert.ok(Math.abs(cents) < 5, `${a.id} is ${cents.toFixed(1)} cents off`);
  });
});

// ---------------------------------------------------------------------------
// Steinway
// ---------------------------------------------------------------------------

test('steinway is C2..C5 — C6 stays deferred', () => {
  assert.deepEqual(MATERIALS.steinway.anchors.map(a => a.id),
    ['steinway_c2', 'steinway_c3', 'steinway_c4', 'steinway_c5']);
});

test('steinway trims preserve the natural register decay', () => {
  // Onset-aligned compensation at 60% of the measured delta. The point is that
  // it does NOT flatten the registers: the trims must still span a range, and
  // C4 stays the untouched reference.
  const t = Object.fromEntries(MATERIALS.steinway.anchors.map(a => [a.id, a.trimDb]));
  assert.equal(t.steinway_c4, 0, 'C4 is the reference and is never trimmed');
  assert.ok(t.steinway_c2 < 0 && t.steinway_c3 < 0, 'low registers come down');
  assert.ok(t.steinway_c5 > 0, 'C5 is the register that disappears — it comes up');
  const span = Math.max(...Object.values(t)) - Math.min(...Object.values(t));
  assert.ok(span > 3 && span < 8, `trim span ${span} dB should stay partial`);
});

// ---------------------------------------------------------------------------
// The resolution law
// ---------------------------------------------------------------------------

test('nearestAnchor picks by octave distance, not hertz distance', () => {
  // 200 Hz is 69 Hz above C3 (130.83) but only 62 Hz below C4 (261.80), so
  // hertz distance would already pick C4 — weakly. In octaves the margin is
  // decisive: 0.612 above C3 against 0.388 below C4. Proportion is what the ear
  // hears, so proportion is what decides.
  const a = nearestAnchor(MATERIALS.prophet2, 200);
  const c3 = Math.abs(Math.log2(200 / 130.83));   // 0.612
  const c4 = Math.abs(Math.log2(200 / 261.80));   // 0.388
  assert.ok(c4 < c3);
  assert.equal(a.id, 'prophet2_hautmed');
});

test('an exact anchor pitch resolves to rate 1', () => {
  const r = resolve(MATERIALS.prophet2, 261.80);
  assert.equal(r.anchor, 'prophet2_hautmed');
  assert.ok(Math.abs(r.rate - 1) < 1e-12);
});

test('rate self-corrects a material that sits off ideal', () => {
  // Ask for a true C4. The recording sits at 261.80, so the rate must pull it
  // DOWN slightly rather than sounding sharp.
  const r = resolve(MATERIALS.prophet2, 261.63);
  assert.ok(r.rate < 1, 'a sharp recording must be slowed to reach the target');
  assert.ok(Math.abs(261.80 * r.rate - 261.63) < 1e-9, 'rate must land on target');
});

test('a tie resolves downward, toward the thicker anchor', () => {
  // exactly between two anchors an octave apart
  const mid = Math.sqrt(130.83 * 261.80);
  assert.equal(nearestAnchor(MATERIALS.prophet2, mid).id, 'prophet2_basmed');
});

test('stretch is reported in semitones and is signed', () => {
  assert.ok(stretchSemitones(MATERIALS.prophet2, 300) > 0, 'above anchor is positive');
  assert.ok(stretchSemitones(MATERIALS.prophet2, 240) < 0, 'below anchor is negative');
  assert.ok(Math.abs(stretchSemitones(MATERIALS.prophet2, 261.80)) < 1e-9);
});

test('no pitch across the musical range stretches beyond a tritone', () => {
  // The reason the C4 anchor matters: with a full C1..C5 ladder nothing is ever
  // dragged more than half an octave, so the stretch artifact stays bounded.
  for (let hz = 32.70; hz <= 523.88; hz *= 1.01) {
    const s = Math.abs(stretchSemitones(MATERIALS.prophet2, hz));
    assert.ok(s <= 6.01, `${hz.toFixed(1)} Hz stretches ${s.toFixed(2)} semitones`);
  }
});

test('pads loop and struck materials do not', () => {
  assert.equal(resolve(MATERIALS.prophet2, 200).loop, true);
  assert.equal(resolve(MATERIALS.steinway, 200).loop, false);
  assert.equal(resolve(MATERIALS.prophet1Strike, 200).loop, false);
});

test('new pads state their encoded loop length', () => {
  // Consumers must clamp loopEnd to this rather than trusting buffer.duration:
  // Vorbis decodes long by a few hundred samples, and looping through that
  // padding is audible. Struck materials never loop and must not claim a length.
  assert.equal(MATERIALS.prophet2.loopSeconds, 60);
  assert.equal(resolve(MATERIALS.prophet2, 200).loopSeconds, 60);
  assert.equal(resolve(MATERIALS.steinway, 200).loopSeconds, 0);
  assert.equal(MATERIALS.steinway.loopSeconds, undefined, 'struck must not loop');
  assert.equal(MATERIALS.prophet1Strike.loopSeconds, undefined, 'struck must not loop');
});

test('PROPHET I keeps its legacy loop path — the 2.3.0 contract', () => {
  // The engine-contract rule, not a style preference. Prophet I is what moments
  // sealed under SM-01 2.3.0 reproduce. Its loop runs to the end of the decoded
  // buffer, Vorbis padding included. Clamping it is a real fix and an audible
  // change to existing material, so it may only land at an engine boundary.
  //
  // If this test fails because someone gave prophet1 a `loopSeconds`, that is
  // the failure working: bump ENGINE_VERSION in the same commit, or revert.
  assert.equal(MATERIALS.prophet1.loopSeconds, undefined,
    'prophet1 must NOT declare loopSeconds while the engine is 2.3.0');
  assert.equal(resolve(MATERIALS.prophet1, 200).loopSeconds, 0,
    'resolve must report no clamp for prophet1, so consumers use the legacy path');

  // the correction is recorded, ready to apply at the boundary — not applied
  assert.equal(MATERIALS.prophet1.loopSecondsDeferred, 60,
    'the deferred fix must stay recorded so it is not rediscovered');
});

test('PROPHET I and PROPHET II genuinely differ in loop treatment', () => {
  // The whole point of the split, asserted as one statement.
  const legacy = resolve(MATERIALS.prophet1, 261.63);
  const current = resolve(MATERIALS.prophet2, 261.63);
  assert.equal(legacy.loop, true);
  assert.equal(current.loop, true);
  assert.equal(legacy.loopSeconds, 0, 'legacy pad: no clamp');
  assert.ok(current.loopSeconds > 0, 'new pad: clamped');
});

test('resolve carries the anchor trim through', () => {
  assert.equal(resolve(MATERIALS.steinway, 524.30).trimDb, 2.2);
  assert.equal(resolve(MATERIALS.prophet2, 261.80).trimDb, 0, 'absent trim reads as 0');
});

test('trimGain converts dB to a multiplier', () => {
  assert.ok(Math.abs(trimGain(0) - 1) < 1e-12);
  assert.ok(Math.abs(trimGain(-6) - 0.5011872) < 1e-6);
});

// ---------------------------------------------------------------------------
// Registry hygiene
// ---------------------------------------------------------------------------

test('materials may be addressed by id or by object', () => {
  assert.equal(getMaterial('prophet2'), MATERIALS.prophet2);
  assert.equal(getMaterial(MATERIALS.prophet2), MATERIALS.prophet2);
  assert.throws(() => getMaterial('nope'), /unknown material/);
  assert.throws(() => getMaterial(null), /unknown material/);
});

test('every material is well formed and every anchor ascends', () => {
  for (const id of MATERIAL_IDS) {
    const m = MATERIALS[id];
    assert.equal(m.id, id, `${id} must carry its own key as id`);
    assert.ok(m.label && m.note, `${id} must be nameable in the UI`);
    assert.ok(m.origin, `${id} must state its origin — the bank is rights-clean`);
    assert.ok(['pad', 'struck'].includes(m.kind), `${id} has an unknown kind`);
    assert.ok(['declared', 'measured'].includes(m.tuning), `${id} must say which`);
    for (let i = 1; i < m.anchors.length; i++)
      assert.ok(m.anchors[i].freq > m.anchors[i - 1].freq,
        `${id} anchors must ascend — the tie rule depends on it`);
  }
});

test('STEINWAY stays out of the published bank while it is development-only', () => {
  // Vercel serves assets/ publicly with a one-year immutable cache, and the
  // bank manifest is what the web app actually fetches. Steinway's rights are
  // not confirmed, so it must not appear here — being in the manifest is the
  // difference between a file in a repo and a file being distributed.
  //
  // If this fails because someone added STEINWAY to the field rack: confirm the
  // rights and remove the .vercelignore entries in the same change, or don't.
  const manifest = JSON.parse(
    readFileSync(new URL('../assets/bank/manifest.json', import.meta.url), 'utf8'));
  const published = manifest.layers.map(l => l.file);
  for (const a of MATERIALS.steinway.anchors)
    assert.ok(!published.includes(`${a.id}.ogg`),
      `${a.id} must not be in the published bank manifest`);

  // the .vercelignore must still name every one of them
  const ignore = readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8');
  for (const a of MATERIALS.steinway.anchors)
    assert.ok(ignore.includes(`${a.id}.ogg`),
      `${a.id}.ogg must be listed in .vercelignore`);
});

test('every material file the manifest publishes actually exists', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../assets/bank/manifest.json', import.meta.url), 'utf8'));
  for (const l of manifest.layers)
    assert.ok(existsSync(new URL(`../assets/bank/${l.file}`, import.meta.url)),
      `${l.file} is in the manifest but missing from the bank`);
});

test('anchor ids are unique across the whole registry', () => {
  const seen = new Set();
  for (const id of MATERIAL_IDS)
    for (const a of MATERIALS[id].anchors) {
      assert.ok(!seen.has(a.id), `duplicate anchor id ${a.id}`);
      seen.add(a.id);
    }
});
