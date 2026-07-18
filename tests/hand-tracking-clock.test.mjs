import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatHandTrackingMetrics,
  handObservationEnabled,
  HandTrackingClock,
  timeAdjustedAlpha,
} from '../src/engine/hand-tracking-clock.js';

test('tracking clock rejects duplicate camera frames and caps inference cadence', () => {
  const clock = new HandTrackingClock({ maxFps: 30 });
  assert.equal(clock.shouldSample(0, 0), true, 'the first camera frame is sampled');
  assert.equal(clock.shouldSample(10, 0), false, 'the same camera frame is never sampled twice');
  assert.equal(clock.shouldSample(20, 0.02), false, 'a new frame cannot exceed the cadence ceiling');
  assert.equal(clock.shouldSample(33, 0.033), true, 'camera jitter near 30 fps is tolerated');
  assert.equal(clock.samples, 2);
});

test('tracking performance remains separate from render performance', () => {
  const clock = new HandTrackingClock({ maxFps: 30 });
  clock.shouldSample(0, 0);
  clock.noteInference(8, 8);
  clock.noteRender(0);
  clock.noteRender(16.67);
  clock.shouldSample(34, 0.034);
  clock.noteInference(10, 44);
  const metrics = clock.snapshot(50);
  assert.equal(metrics.targetFps, 30);
  assert.equal(metrics.samples, 2);
  assert.ok(metrics.sampleFps > 29 && metrics.sampleFps < 30);
  assert.ok(metrics.renderFps > 59 && metrics.renderFps < 61);
  assert.ok(metrics.inferenceMs > 8 && metrics.inferenceMs < 10);
  assert.equal(metrics.resultAgeMs, 6);
});

test('time-adjusted smoothing has the same response across camera rates', () => {
  const oneFrame = timeAdjustedAlpha(0.22, 1000 / 30);
  const twoFrames = timeAdjustedAlpha(0.22, 2000 / 30);
  const composed = 1 - (1 - oneFrame) * (1 - oneFrame);
  assert.ok(Math.abs(twoFrames - composed) < 1e-12);
  assert.ok(timeAdjustedAlpha(0.22, 1000 / 60) < oneFrame, 'a faster sample takes a proportionally smaller step');
});

test('observation metrics stay behind an explicit URL mode', () => {
  assert.equal(handObservationEnabled('?observe=performance'), true);
  assert.equal(handObservationEnabled('?observe=anything-else'), false);
  assert.equal(handObservationEnabled(''), false);
  assert.equal(formatHandTrackingMetrics({
    renderFps: 59.7,
    sampleFps: 29.6,
    inferenceMs: 7.84,
    resultAgeMs: 12.2,
  }), 'OBSERVE · RENDER 60 FPS · SENSOR 30 FPS · INFERENCE 7.8 MS · AGE 12 MS');
});
