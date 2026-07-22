// THE PLAYED INSTRUMENT — the one named action.
//
// These tests guard the two things that would quietly hurt: offering an
// instrument the recipe grammar cannot express, and disturbing state the player
// did not ask to change.

import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYED, playable, byId, current, set, labelFor, pendingMaterials } from '../src/played.js';

// a stub engine: records what was asked of it, changes nothing else
function stubAudio(over = {}) {
  const a = {
    prophetReal: false,
    voices: [
      { on: true, wave: 'sine', level: 0.5, pan: 0, freq: 136.1 },
      { on: true, wave: 'sine', level: 0.2, pan: 0, freq: 204.15 },
    ],
    chamber: 0.32, detune: 8, masterTune: 0,
    _amb: new Map([['field-layer', { level: 0.5 }]]),
    calls: [],
    setProphetReal(on) { this.calls.push(['setProphetReal', on]); this.prophetReal = !!on; },
    setVoice(i, patch) { this.calls.push(['setVoice', i, { ...patch }]); Object.assign(this.voices[i], patch); },
    ...over,
  };
  return a;
}

const snapshot = (a) => JSON.stringify({
  voices: a.voices, chamber: a.chamber, detune: a.detune, masterTune: a.masterTune,
  amb: [...a._amb.entries()],
});

test('every entry is well formed and uniquely identified', () => {
  const ids = PLAYED.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length, 'ids must be unique');
  for (const p of PLAYED) {
    assert.ok(p.label && p.short && p.note, `${p.id} must be nameable and explainable`);
    assert.ok(['synth', 'real', 'material'].includes(p.kind), `${p.id} has an unknown kind`);
    if (p.kind === 'synth') assert.ok(p.wave, `${p.id} must name its wave`);
  }
});

test('only what recipe v1 can express is playable', () => {
  // The engine records the played instrument as voices[0].wave plus the boolean
  // prophetReal. Anything needing a `material` key must stay pending until the
  // 2.4.0 bump, or a sealed moment silently fails to reproduce what was heard.
  assert.deepEqual(playable().map(p => p.id),
    ['sine', 'triangle', 'sawtooth', 'square', 'prophet1']);
  for (const p of PLAYED.filter(p => p.kind === 'material'))
    assert.equal(p.pending, '2.4.0', `${p.id} must state the version it waits for`);
});

test('a pending instrument is refused, with a reason and without throwing', () => {
  const a = stubAudio();
  const before = snapshot(a);
  const r = set(a, 'prophet2');
  assert.equal(r.ok, false);
  assert.match(r.reason, /2\.4\.0/);
  assert.equal(snapshot(a), before, 'a refusal must change nothing');
  assert.equal(a.calls.length, 0, 'a refusal must not reach the engine at all');
});

test('an unknown id is refused rather than thrown', () => {
  // a controller sending an out-of-range value is an ordinary event
  const a = stubAudio();
  const r = set(a, 'harpsichord');
  assert.equal(r.ok, false);
  assert.equal(r.id, null);
  assert.equal(a.calls.length, 0);
});

test('choosing a synth voice sets ONLY the wave', () => {
  const a = stubAudio();
  a.voices[0].level = 0.37; a.voices[0].pan = -0.25; a.voices[0].freq = 152.5;
  const r = set(a, 'sawtooth');
  assert.equal(r.ok, true);
  assert.deepEqual(a.calls, [['setVoice', 0, { wave: 'sawtooth' }]],
    'level, pan, freq and on-ness belong to the player, not to this action');
  assert.equal(a.voices[0].level, 0.37);
  assert.equal(a.voices[0].pan, -0.25);
  assert.equal(a.voices[0].freq, 152.5);
});

test('choosing an instrument never touches the FIELD', () => {
  const a = stubAudio();
  const field = [...a._amb.entries()];
  set(a, 'prophet1');
  set(a, 'square');
  assert.deepEqual([...a._amb.entries()], field,
    'what you play and what plays under you are separate choices');
});

test('leaving PROPHET I lowers the real pad before the carrier returns', () => {
  // otherwise the synthesised carrier stays ducked underneath it
  const a = stubAudio({ prophetReal: true });
  set(a, 'triangle');
  assert.deepEqual(a.calls[0], ['setProphetReal', false]);
  assert.deepEqual(a.calls[1], ['setVoice', 0, { wave: 'triangle' }]);
});

test('a synth-to-synth change does not touch the prophet path', () => {
  const a = stubAudio();
  set(a, 'square');
  assert.ok(!a.calls.some(c => c[0] === 'setProphetReal'),
    'nothing to leave, so nothing should be said about it');
});

test('current() reads the engine, so it survives a recipe load', () => {
  // there is no stored selection to drift: the engine state IS the selection
  const a = stubAudio();
  assert.equal(current(a).id, 'sine');
  a.voices[0].wave = 'sawtooth';              // as applyRecipe would leave it
  assert.equal(current(a).id, 'sawtooth', 'no one had to tell us');
  a.prophetReal = true;
  assert.equal(current(a).id, 'prophet1', 'the real pad wins over the wave');
});

test('current() falls back rather than reporting nothing', () => {
  assert.equal(current(null).id, 'sine');
  assert.equal(current({ voices: [{ wave: 'bogus' }] }).id, 'sine');
});

test('labels have a compact form for narrow spines', () => {
  assert.equal(labelFor(byId('prophet2')), 'PROPHET II');
  assert.equal(labelFor(byId('prophet2'), true), 'P II');
  assert.equal(labelFor(null), '—');
});

test('pending materials are actually registered, not invented', () => {
  // a greyed row promising something that does not exist would be worse than
  // no row at all
  const p = pendingMaterials();
  assert.ok(p.length >= 2);
  for (const m of p) assert.equal(m.registered, true, `${m.id} must exist in MATERIALS`);
});
