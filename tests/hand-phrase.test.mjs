import test from 'node:test';
import assert from 'node:assert/strict';
import { PhraseRecorder, sampleAt } from '../src/engine/hand-phrase.js';

function sample(t, x, y, extra = {}) {
  return {
    t, x, y, pinch: 0, intensity: 0.3, pose: 'open', station: 'aperture', held: false,
    note: 57, event: null,
    params: { cutoff: 2600, resonance: 1.4, drive: 1.15, chamber: 0.3, echo: 0.1, spread: 0.4 },
    ...extra,
  };
}

test('the rolling trace drops samples older than its window', () => {
  const rec = new PhraseRecorder({ maxSeconds: 5 });
  for (let t = 0; t <= 10; t += 1) rec.sample(sample(t, t / 10, 0.5));
  assert.ok(rec.trace.length > 0);
  assert.ok(rec.trace[0].t >= 5, 'nothing older than the 5s window survives');
  assert.equal(rec.trace[rec.trace.length - 1].t, 10);
});

test('a held fist inscribes the trajectory since the segment began', () => {
  const rec = new PhraseRecorder();
  rec.markSegment(1);
  for (let t = 1; t <= 4; t += 0.5) rec.sample(sample(t, (t - 1) / 3, 0.5));
  const ph = rec.inscribe(4, 'aperture');
  assert.ok(ph, 'a phrase is inscribed');
  assert.equal(ph.station, 'aperture');
  assert.equal(ph.generations, 1);
  assert.equal(ph.points[0].t, 0, 'points are normalized to start at 0');
  assert.ok(Math.abs(ph.duration - 3) < 1e-9);
});

test('too short a trajectory does not inscribe', () => {
  const rec = new PhraseRecorder({ minPoints: 4 });
  rec.markSegment(1);
  rec.sample(sample(1, 0.1, 0.5));
  rec.sample(sample(1.1, 0.2, 0.5));
  assert.equal(rec.inscribe(1.1, 'aperture'), null);
});

test('clearing the live trace preserves inscribed phrases', () => {
  const rec = new PhraseRecorder();
  rec.markSegment(0);
  for (let t = 0; t <= 2; t += 0.5) rec.sample(sample(t, t / 2, 0.5));
  rec.inscribe(2, 'aperture');
  rec.sample(sample(3, 0.2, 0.4));
  rec.clearTrace();
  assert.equal(rec.trace.length, 0, 'the unfinished drawing is cleared');
  assert.equal(rec.phrases.length, 1, 'the inscribed phrase remains');
});

test('law 8: returning to a station develops its phrase, never duplicates it', () => {
  const rec = new PhraseRecorder();
  rec.markSegment(0);
  for (let t = 0; t <= 2; t += 0.5) rec.sample(sample(t, t / 2, 0.5));
  const first = rec.inscribe(2, 'aperture');
  assert.equal(rec.phrases.length, 1);
  rec.markSegment(3);
  for (let t = 3; t <= 5; t += 0.5) rec.sample(sample(t, 1 - (t - 3) / 2, 0.4));
  const second = rec.inscribe(5, 'aperture');
  assert.equal(rec.phrases.length, 1, 'still one phrase for the station');
  assert.equal(second.generations, 2, 'it deepened to a second generation');
  assert.equal(second.id, first.id, 'same phrase, developed');
});

test('replay interpolates the trajectory and clears itself when the ghost finishes', () => {
  const rec = new PhraseRecorder();
  rec.markSegment(0);
  // a real trajectory: x 0→1, y 0.2→0.8, cutoff 1000→3000 over 2 seconds
  for (let t = 0; t <= 2; t += 0.5) {
    const k = t / 2;
    rec.sample(sample(t, k, 0.2 + 0.6 * k, {
      params: { cutoff: 1000 + 2000 * k, resonance: 1 + k, drive: 1.1, chamber: 0.2 + 0.4 * k, echo: 0.2 * k, spread: 0.3 + 0.4 * k },
    }));
  }
  const ph = rec.inscribe(2, 'space');
  assert.ok(rec.startReplay(ph, 100));
  const mid = rec.replayState(101);              // halfway
  assert.ok(Math.abs(mid.x - 0.5) < 0.05, 'position interpolates');
  assert.ok(Math.abs(mid.params.cutoff - 2000) < 50, 'params interpolate for the sonic retrace');
  assert.ok(mid.progress > 0.4 && mid.progress < 0.6);
  assert.equal(rec.replayState(103), null, 'past the end, the ghost clears itself');
  assert.equal(rec.isReplaying, false);
});

test('sampleAt clamps before the start and after the end', () => {
  const points = [{ t: 0, x: 0, y: 0, pinch: 0, intensity: 0, station: 'a', pose: 'open', params: { cutoff: 1, resonance: 1, drive: 1, chamber: 0, echo: 0, spread: 0 } },
                  { t: 1, x: 1, y: 1, pinch: 0, intensity: 0, station: 'a', pose: 'open', params: { cutoff: 2, resonance: 1, drive: 1, chamber: 0, echo: 0, spread: 0 } }];
  assert.equal(sampleAt(points, -5).x, 0);
  assert.equal(sampleAt(points, 5).x, 1);
});
