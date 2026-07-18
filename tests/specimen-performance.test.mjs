import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPECIMEN_RENDER_BUDGET,
  specimenTintKey,
} from '../src/lenses/specimen.js';

test('SPECIMEN uses one fixed render budget rather than load-dependent detail', () => {
  assert.deepEqual(SPECIMEN_RENDER_BUDGET, { bands: 32, voices: 4, ghosts: 2 });
  assert.equal(Object.isFrozen(SPECIMEN_RENDER_BUDGET), true);
  assert.equal('frameTime' in SPECIMEN_RENDER_BUDGET, false);
});

test('SPECIMEN tint cache changes only with source frame, form, or pigment state', () => {
  const base = specimenTintKey('specimen', 4, 0.4);
  assert.equal(specimenTintKey('specimen', 4, 0.84), base, 'ordinary amplitude motion reuses the tint');
  assert.notEqual(specimenTintKey('specimen', 5, 0.4), base, 'a new observed frame refreshes it');
  assert.notEqual(specimenTintKey('specimen2', 4, 0.4), base, 'a new form refreshes it');
  assert.notEqual(specimenTintKey('specimen', 4, 0.9), base, 'crossing the iron threshold refreshes it');
});
