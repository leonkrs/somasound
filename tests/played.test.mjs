// THE PLAYED INSTRUMENT — the one named action.
//
// These tests guard the two things that would quietly hurt: offering an
// instrument the recipe grammar cannot express, and disturbing state the player
// did not ask to change.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYED, PLAY_MODES, PlayController, playable, byId, current, set,
  labelFor, readoutFor, materialStatus, validateLoopPlayed,
} from '../src/played.js';
import { AudioEngine } from '../src/engine/audio.js';
import { SuiteEngine } from '../src/engine/suites.js';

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

test('all seven displayed instruments are selectable at the 2.4 boundary', () => {
  assert.deepEqual(playable().map(p => p.id), [
    'sine', 'triangle', 'sawtooth', 'square', 'prophet1', 'prophet2', 'steinway',
  ]);
  assert.ok(PLAYED.every(p => !p.pending), 'no pending flag may outlive implementation');
});

test('a Material selection reaches the generic engine action', () => {
  const a = stubAudio({
    setPlayedInstrument(id) {
      this.calls.push(['setPlayedInstrument', id]);
      this.playedInstrument = id;
    },
  });
  const r = set(a, 'prophet2');
  assert.equal(r.ok, true);
  assert.equal(a.playedInstrument, 'prophet2');
  assert.deepEqual(a.calls, [['setPlayedInstrument', 'prophet2']]);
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

test('every displayed Material is registered', () => {
  const materials = materialStatus();
  assert.equal(materials.length, 3);
  for (const m of materials)
    assert.equal(m.registered, true, `${m.id} must exist in MATERIALS`);
});

test('collapsed readings preserve instrument and mode without ellipsis', () => {
  assert.equal(readoutFor(byId('prophet2'), PLAY_MODES.SOLO), 'PROPHET II \u00b7 SOLO');
  assert.equal(readoutFor(byId('prophet2'), PLAY_MODES.SOLO, true), 'P II \u00b7 SOLO');
  assert.equal(readoutFor(byId('steinway'), PLAY_MODES.FIELD, true), 'STW \u00b7 FIELD');
  assert.equal(readoutFor(byId('sawtooth'), PLAY_MODES.CHORDS, true), 'SAW \u00b7 CHORDS');
  assert.ok(!readoutFor(byId('steinway'), PLAY_MODES.FIELD, true).includes('\u2026'));
});

test('LOOP PLAYED refuses FREE PULSE with the exact operator message', () => {
  assert.deepEqual(validateLoopPlayed('breath', 4), {
    ok: false, bars: 4, reason: 'CLOCK PULSE TO LOOP PLAYED',
  });
  assert.equal(validateLoopPlayed('bpm', 4).ok, true);
  assert.equal(validateLoopPlayed('bpm', 8).ok, true);
});

test('global CLOCKED PULSE keeps bar phase even with no active suite', () => {
  const audio = { setSuiteActive() {} };
  const pulse = new SuiteEngine(audio);
  pulse.setClock('bpm');
  pulse.setBpm(120);
  const beats = [];
  pulse.onBeat = accent => beats.push(accent);
  const breathState = { cyclePhase: 0 };

  pulse.update(0.25, breathState);
  assert.ok(Math.abs(pulse.secondsUntilNextBar() - 1.75) < 1e-12);
  pulse.update(1.75, breathState);
  assert.equal(beats.length, 4, 'the global beat advances without a suite');
  assert.equal(beats.at(-1), true, 'the fourth beat is the bar boundary');
  assert.ok(Math.abs(pulse.secondsUntilNextBar() - 2) < 1e-12,
    'arming at a boundary targets the next bar, never the boundary just passed');
});

function audioRig() {
  const parameter = value => ({
    value,
    cancelScheduledValues() {},
    setValueAtTime(next) { this.value = next; },
    linearRampToValueAtTime(next) { this.value = next; },
    setTargetAtTime(next) { this.value = next; },
  });
  const sources = [];
  const oscillators = [];
  const ctx = {
    currentTime: 0,
    createGain() {
      return { gain: parameter(1), connect(dest) { this.destination = dest; } };
    },
    createOscillator() {
      const osc = {
        type: 'sine', frequency: parameter(440), detune: parameter(0),
        connect(dest) { this.destination = dest; },
        start() { this.started = true; },
        stop() { this.stopped = true; },
      };
      oscillators.push(osc);
      return osc;
    },
    createBufferSource() {
      const source = {
        buffer: null, loop: false, loopEnd: 0, playbackRate: parameter(1),
        connect(dest) { this.destination = dest; },
        start() { this.started = true; },
        stop() { this.stopped = true; },
      };
      sources.push(source);
      return source;
    },
  };
  const audio = new AudioEngine();
  audio.ctx = ctx;
  audio.nodes = {
    playGain: { connect() {}, gain: parameter(1) },
    fieldGate: { gain: parameter(1) },
    shimmerGate: { gain: parameter(1) },
    liveBus: { gain: parameter(1) },
  };
  audio._loadPad = async () => ({ duration: 61 });
  return { audio, sources, oscillators };
}

test('SOLO and CHORDS mute Field gates while performed notes stay on PLAYED', () => {
  const { audio } = audioRig();
  audio.setPlayMode('solo');
  assert.equal(audio.nodes.fieldGate.gain.value, 0);
  assert.equal(audio.nodes.shimmerGate.gain.value, 0);
  assert.equal(audio.playedNoteOn('solo-note', 60, 1), true);
  assert.ok(audio._playedVoices.has('solo-note'), 'SOLO preserves the performed note');

  audio.setPlayMode('field');
  assert.equal(audio.nodes.fieldGate.gain.value, 1);
  assert.equal(audio.nodes.shimmerGate.gain.value, 1);
  assert.ok(audio._playedVoices.has('solo-note'), 'WITH FIELD preserves played sound');

  audio.setPlayMode('chords');
  assert.equal(audio.nodes.fieldGate.gain.value, 0);
  assert.equal(audio.nodes.shimmerGate.gain.value, 0);
  assert.ok(audio._playedVoices.has('solo-note'), 'CHORDS also preserves played voices');
});

test('MIX BALANCE crossfades PLAYED against the complete Field', () => {
  const { audio } = audioRig();
  audio.setPlayMode('field');

  audio.setBalance(-1);
  assert.equal(audio.nodes.playGain.gain.value, 1, 'VOICE side preserves PLAYED');
  assert.equal(audio.nodes.fieldGate.gain.value, 0, 'VOICE side removes Field');
  assert.equal(audio.nodes.shimmerGate.gain.value, 0, 'the entire Field follows balance');

  audio.setBalance(1);
  assert.equal(audio.nodes.playGain.gain.value, 0, 'FIELD side removes PLAYED');
  assert.equal(audio.nodes.fieldGate.gain.value, 1, 'FIELD side preserves Field');

  audio.setBalance(0);
  audio.setPlayLevel(1.25);
  assert.equal(audio.nodes.playGain.gain.value, 1.25, 'PLAYED level remains independent');
  assert.equal(audio.nodes.fieldGate.gain.value, 1);
});

test('each synthesized PLAYED instrument keeps its own audible oscillator identity', () => {
  const { audio } = audioRig();
  for (const [id, wave] of [
    ['sine', 'sine'], ['triangle', 'triangle'],
    ['sawtooth', 'sawtooth'], ['square', 'square'],
  ]) {
    audio.setPlayedInstrument(id);
    assert.equal(audio.playedNoteOn(id, 60, 0.8), true);
    const voice = audio._playedVoices.get(id);
    assert.equal(voice.kind, 'synth');
    assert.ok(voice.sources.every(source => source.type === wave));
    assert.equal(audio.playedNoteOff(id), true);
    assert.ok(voice.sources.every(source => source.stopped));
  }
});

test('generic pad Materials resolve, loop at their declared boundary and release', async () => {
  const { audio } = audioRig();
  for (const id of ['prophet1', 'prophet2']) {
    audio.setPlayedInstrument(id);
    audio.playedNoteOn(id, 60, 0.75);
    await Promise.resolve();
    await Promise.resolve();
    const voice = audio._playedVoices.get(id);
    assert.equal(voice.material, id);
    assert.equal(voice.kind, 'pad');
    assert.equal(voice.sources[0].loop, true);
    assert.equal(voice.sources[0].loopEnd, 60);
    audio.playedNoteOff(id);
    assert.equal(voice.sources[0].stopped, true);
  }
});

test('STEINWAY uses one non-looping BufferSource, preserves attack and releases', async () => {
  const { audio } = audioRig();
  audio.setPlayedInstrument('steinway');
  audio.playedNoteOn('piano:60', 60, 0.9);
  await Promise.resolve();
  await Promise.resolve();
  const voice = audio._playedVoices.get('piano:60');
  assert.equal(voice.kind, 'struck');
  assert.equal(voice.sources.length, 1);
  assert.equal(voice.sources[0].loop, false);
  assert.ok(voice.gain.gain.value > 0, 'recorded physical onset is not faded in');
  audio.playedNoteOff('piano:60');
  assert.equal(voice.sources[0].stopped, true);
});

test('switching instruments releases the previous playable Material safely', async () => {
  const { audio } = audioRig();
  audio.setPlayedInstrument('prophet2');
  audio.playedNoteOn('held', 60, 1);
  await Promise.resolve();
  await Promise.resolve();
  const voice = audio._playedVoices.get('held');
  audio.setPlayedInstrument('steinway');
  assert.equal(voice.sources[0].stopped, true);
  assert.equal(audio._playedVoices.size, 0);
});

function controllerAudio() {
  return {
    playedInstrument: 'sine',
    playMode: PLAY_MODES.FIELD,
    events: [],
    setPlayedInstrument(id) { this.playedInstrument = id; },
    setPlayMode(mode) { this.playMode = mode; },
    playedNoteOn(id, note, velocity) { this.events.push(['on', id, note, velocity]); },
    playedNoteOff(id) { this.events.push(['off', id]); },
    releasePlayedVoices() { this.events.push(['releaseAll']); },
  };
}

test('CHORDS uses supplied suite offsets and note-off releases the whole key', () => {
  const audio = controllerAudio();
  const play = new PlayController(audio, { chordOffsets: () => [-12, 0, 3, 7, 12] });
  play.setMode(PLAY_MODES.CHORDS);
  audio.events.length = 0;
  const result = play.noteOn('kbd:q', 60, 0.73);
  assert.deepEqual(result.voices.map(v => v.midi), [48, 60, 63, 67, 72]);
  assert.deepEqual(audio.events.filter(e => e[0] === 'on').map(e => e[2]),
    [48, 60, 63, 67, 72]);
  play.noteOff('kbd:q');
  assert.equal(audio.events.filter(e => e[0] === 'off').length, 5);
  assert.equal(play.groups.size, 0);
});

test('repeated keys retrigger safely and the ceiling removes whole oldest groups', () => {
  const audio = controllerAudio();
  const play = new PlayController(audio, {
    chordOffsets: () => [0, 4, 7],
    voiceCeiling: 6,
  });
  play.setMode(PLAY_MODES.CHORDS);
  audio.events.length = 0;
  play.noteOn('a', 60, 1);
  play.noteOn('b', 62, 1);
  play.noteOn('c', 64, 1);
  assert.deepEqual([...play.groups.keys()], ['b', 'c'], 'oldest complete key is stolen');
  assert.equal(play._voiceCount(), 6);
  play.noteOn('c', 65, 1);
  assert.equal(play.groups.size, 2, 'retrigger replaces rather than stacks');
  assert.equal(play._voiceCount(), 6);
});

test('instrument and mode changes release performed voices without touching Field data', () => {
  const audio = controllerAudio();
  audio.fieldState = { suite: 'shumann', ambience: ['rain'] };
  const play = new PlayController(audio);
  play.noteOn('midi:0:60', 60, 0.8);
  const before = JSON.stringify(audio.fieldState);
  assert.equal(play.setInstrument('steinway').ok, true);
  assert.equal(play.setMode(PLAY_MODES.SOLO).ok, true);
  assert.equal(JSON.stringify(audio.fieldState), before);
  assert.equal(audio.playedInstrument, 'steinway');
  assert.equal(audio.playMode, PLAY_MODES.SOLO);
});
