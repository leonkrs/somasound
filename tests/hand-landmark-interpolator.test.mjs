import test from 'node:test';
import assert from 'node:assert/strict';
import { HandLandmarkInterpolator } from '../src/engine/hand-landmark-interpolator.js';

const handAt = x => Array.from({ length: 21 }, (_, index) => ({
  x,
  y: index / 20,
  z: -index / 100,
}));

test('presentation moves continuously between two real observations', () => {
  const presentation = new HandLandmarkInterpolator({ delayMs: 1000 / 30 });
  presentation.push([handAt(0.2)], 0);
  presentation.push([handAt(0.8)], 1000 / 30);

  assert.equal(presentation.sample(1000 / 30)[0][0].x, 0.2, 'a new sample begins from the prior observed pose');
  const halfway = presentation.sample(50)[0][0].x;
  assert.ok(halfway > 0.49 && halfway < 0.51, 'the display advances between camera frames');
  assert.equal(presentation.sample(2000 / 30)[0][0].x, 0.8, 'the display reaches the latest real pose');
});

test('hand loss clears immediately instead of interpolating a phantom hand', () => {
  const presentation = new HandLandmarkInterpolator();
  presentation.push([handAt(0.4)], 10);
  assert.equal(presentation.sample(20).length, 1);
  presentation.push([], 30);
  assert.deepEqual(presentation.sample(31), []);
});

test('a hand-count change snaps safely instead of pairing unrelated hands', () => {
  const presentation = new HandLandmarkInterpolator();
  presentation.push([handAt(0.2)], 0);
  presentation.push([handAt(0.3), handAt(0.7)], 34);
  const result = presentation.sample(35);
  assert.equal(result.length, 2);
  assert.equal(result[0][0].x, 0.3);
  assert.equal(result[1][0].x, 0.7);
});
