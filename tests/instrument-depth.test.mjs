import test from 'node:test';
import assert from 'node:assert/strict';
import { PROVENANCE } from '../src/provenance.js';
import {
  INSTRUMENT_CONTROL_META,
  instrumentControlKeys,
  catchDrag,
  nudgeNorm,
  recallSelection,
  NUDGE,
  NUDGE_FINE,
  SELECTION_KEY,
} from '../src/ui/instrument-depth.js';

const LENSES = [
  'FIELD', 'TOPOLOGY', 'ORBITAL', 'CYMATICS', 'NEURAL', 'BREATH',
  'SPECIMEN', 'CONSOLE', 'CYCLE', 'CHAIN', 'SPATIAL', 'HANDMADE',
];

test('every visible lens gets three to five contextual controls', () => {
  LENSES.forEach(lens => {
    const keys = instrumentControlKeys(lens);
    assert.ok(keys.length >= 3 && keys.length <= 5, lens + ' has a bounded middle depth');
    assert.equal(new Set(keys).size, keys.length, lens + ' has no duplicate control');
  });
});

test('every promoted control carries a valid provenance chip', () => {
  const promoted = new Set(LENSES.flatMap(lens => instrumentControlKeys(lens)));
  promoted.forEach(key => {
    const meta = INSTRUMENT_CONTROL_META[key];
    assert.ok(meta, key + ' is documented');
    assert.ok(PROVENANCE[meta.provenance], key + ' has a known provenance tier');
  });
});

test('HANDMADE middle depth follows the existing pinned station', () => {
  const expected = {
    aperture: ['cutoff', 'q', 'drive'],
    space: ['chamber', 'echo', 'spread'],
    binaural: ['carrier', 'beat', 'spread'],
    spectrum: ['carrier', 'drive', 'cutoff'],
    nodes: ['carrier', 'amplitude', 'spread'],
    master: ['amplitude', 'drive', 'chamber'],
  };
  Object.entries(expected).forEach(([station, keys]) =>
    assert.deepEqual(instrumentControlKeys('HANDMADE', station), keys));
});

test('control plans are returned by value and cannot mutate the contract', () => {
  const first = instrumentControlKeys('CHAIN');
  first.length = 0;
  assert.deepEqual(instrumentControlKeys('CHAIN'), ['cutoff', 'q', 'drive', 'chamber', 'echo']);
});

test('a catch never jumps the value — zero travel returns the caught value', () => {
  for (const start of [0, 0.25, 0.5, 0.99]) {
    assert.equal(catchDrag(start, 0, 200), start);
  }
});

test('the same movement means the same amount everywhere', () => {
  // a full-track drag traverses the full range, from anywhere, clamped
  assert.equal(catchDrag(0, 200, 200), 1);
  assert.equal(catchDrag(1, -200, 200), 0);
  // half a track is half the range regardless of the caught value
  assert.equal(catchDrag(0.1, 100, 200), 0.6);
  assert.equal(catchDrag(0.4, 100, 200), 0.9);
  // over-travel is held at the rails, never wrapped
  assert.equal(catchDrag(0.9, 400, 200), 1);
  assert.equal(catchDrag(0.1, -400, 200), 0);
});

test('the nudge vocabulary is uniform: 1% per arrow, 0.1% fine', () => {
  assert.equal(nudgeNorm(0.5, 1), 0.5 + NUDGE);
  assert.equal(nudgeNorm(0.5, -1), 0.5 - NUDGE);
  assert.equal(nudgeNorm(0.5, 1, true), 0.5 + NUDGE_FINE);
  assert.equal(nudgeNorm(1, 1), 1);
  assert.equal(nudgeNorm(0, -1), 0);
});

test('return develops: the remembered selection is restored per context', () => {
  const keys = ['cutoff', 'q', 'drive'];
  assert.equal(recallSelection({ CHAIN: 'drive' }, 'CHAIN', keys), 'drive');
  // an unknown or missing memory falls back to the first control, never throws
  assert.equal(recallSelection({ CHAIN: 'gone' }, 'CHAIN', keys), 'cutoff');
  assert.equal(recallSelection(null, 'CHAIN', keys), 'cutoff');
  // stations remember independently of their lens
  assert.equal(recallSelection({ 'HANDMADE:space': 'echo' }, 'HANDMADE:space',
    instrumentControlKeys('HANDMADE', 'space')), 'echo');
});

test('selection memory has its own store — never the bench fold key', () => {
  assert.notEqual(SELECTION_KEY, 'somatone.folded');
});
