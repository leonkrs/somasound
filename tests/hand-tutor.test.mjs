import test from 'node:test';
import assert from 'node:assert/strict';
import { HandTutor, ETUDES } from '../src/engine/hand-tutor.js';

// a minimal protocol double — the tutor only READS these fields, never writes
function proto(over = {}) {
  return {
    grabbed: false, held: false, pose: 'open', phase: 'home',
    station: null, values: { aperture: { cutoff: 2600, resonance: 1.4 } },
    marks: [], _releasing: false, _homeSince: 0,
    ...over,
  };
}

test('the tutor is inert until it is started', () => {
  const t = new HandTutor();
  t.update(proto({ grabbed: true }), 1);
  assert.equal(t.active, false);
  assert.equal(t.stage, 'idle');
});

test('starting opens the first étude and the ghost animates', () => {
  const t = new HandTutor();
  t.start(0);
  assert.equal(t.active, true);
  assert.equal(t.stage, 'demonstrate');
  assert.equal(t.etude.glyph, 'pinch');
  t.update(proto(), 0.8);                    // phase ~0.5 of the 1.6s loop → full gesture
  assert.ok(t.demoAmt > 0.6 && t.demoAmt <= 1, 'the ghost reaches the gesture');
});

test('demonstration hands over to practice, then recognises the gesture', () => {
  const t = new HandTutor();
  t.start(0);
  t.update(proto(), 5.01);                   // past the demonstration window
  assert.equal(t.stage, 'practice');
  t.update(proto({ grabbed: true }), 5.2);   // a pinch engaged in a station
  assert.equal(t.stage, 'exercise');
});

test('É·01 PINCH completes when the iris is held near 2600 Hz / Q 1.4', () => {
  const t = new HandTutor();
  t.start(0);
  t.update(proto(), 5.01);
  t.update(proto({ grabbed: true }), 5.1);
  const p = proto({ grabbed: true, station: { id: 'aperture' }, values: { aperture: { cutoff: 2600, resonance: 1.4 } } });
  let now = 5.1;
  for (let i = 0; i < 80 && t.stage === 'exercise'; i++) { now += 0.1; t.update(p, now); }
  assert.ok(t.completed.has('e01'), 'the étude is marked complete');
  assert.equal(t.stage, 'done');
});

test('drifting off target stalls the PINCH exercise instead of completing it', () => {
  const t = new HandTutor();
  t.index = 0; t.active = true; t._enter('exercise', 0);
  const off = proto({ grabbed: true, station: { id: 'aperture' }, values: { aperture: { cutoff: 800, resonance: 4 } } });
  let now = 0;
  for (let i = 0; i < 80; i++) { now += 0.1; t.update(off, now); }
  assert.equal(t.stage, 'exercise');
  assert.ok(!t.completed.has('e01'));
});

test('É·02 FIST completes when a mark is filed', () => {
  const t = new HandTutor();
  t.index = 1; t.active = true; t._enter('exercise', 0);
  assert.equal(t.etude.glyph, 'fist');
  t.update(proto({ held: true, pose: 'fist', marks: [] }), 0.1);       // baseline: 0 marks
  assert.equal(t.stage, 'exercise');
  t.update(proto({ held: true, pose: 'fist', marks: [{ id: 'm' }] }), 0.2); // a mark appears
  assert.ok(t.completed.has('e02'));
  assert.equal(t.stage, 'done');
});

test('É·03 OPEN completes on release to home', () => {
  const t = new HandTutor();
  t.index = 2; t.active = true; t._enter('exercise', 0);
  assert.equal(t.etude.glyph, 'home');
  t.update(proto({ phase: 'playing' }), 0.1);
  assert.equal(t.stage, 'exercise');
  t.update(proto({ phase: 'home' }), 0.2);
  assert.ok(t.completed.has('e03'));
});

test('finishing the last étude reaches the complete stage', () => {
  const t = new HandTutor();
  t.index = ETUDES.length - 1; t.active = true;
  t.completed = new Set(ETUDES.slice(0, -1).map(e => e.id));
  t._enter('done', 0);
  t.update(proto(), 2.4);                     // past the DONE beat
  assert.equal(t.stage, 'complete');
});

test('toggle stops a running tutor', () => {
  const t = new HandTutor();
  t.start(0);
  assert.equal(t.active, true);
  t.toggle(1);
  assert.equal(t.active, false);
});
