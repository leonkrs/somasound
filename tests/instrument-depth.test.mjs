import test from 'node:test';
import assert from 'node:assert/strict';
import { PROVENANCE } from '../src/provenance.js';
import {
  INSTRUMENT_CONTROL_META,
  instrumentControlKeys,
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
