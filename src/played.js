// PLAYED - the instrument under the player's hands.
//
// This module owns the public performance actions. UI, keyboard, MIDI, hardware
// and future plugin surfaces all invoke the same controller; none reach into DOM
// state. Instrument choice is deliberately independent from the Field.

import { MATERIALS } from './engine/material.js';

export const PLAY_MODES = Object.freeze({
  SOLO: 'solo',
  FIELD: 'field',
  CHORDS: 'chords',
});

export const PLAYED = [
  { id: 'sine', label: 'SINE', short: 'SIN', kind: 'synth', wave: 'sine',
    note: 'the bare tone - no harmonics above the fundamental' },
  { id: 'triangle', label: 'TRIANGLE', short: 'TRI', kind: 'synth', wave: 'triangle',
    note: 'odd harmonics, steeply rolled off - soft but present' },
  { id: 'sawtooth', label: 'SAW', short: 'SAW', kind: 'synth', wave: 'sawtooth',
    note: 'every harmonic - the brightest of the four' },
  { id: 'square', label: 'SQUARE', short: 'SQR', kind: 'synth', wave: 'square',
    note: 'odd harmonics, hollow - reads as a woodwind' },
  { id: 'prophet1', label: 'PROPHET I', short: 'P I', kind: 'material', material: 'prophet1',
    note: 'the owned Prophet-5 recording - warm, reedy and narrow' },
  { id: 'prophet2', label: 'PROPHET II', short: 'P II', kind: 'material', material: 'prophet2',
    note: 'five measured looping anchors - bright, wide and singing' },
  { id: 'steinway', label: 'STEINWAY', short: 'STW', kind: 'material', material: 'steinway',
    note: 'four struck anchors with their physical attack and natural tail' },
];

export const playable = () => [...PLAYED];
export const byId = id => PLAYED.find(p => p.id === id) || null;

export function current(audio) {
  const selected = byId(audio?.playedInstrument);
  if (selected) return selected;

  // Conditional legacy reading for v1 sessions before applyRecipe normalises
  // them into the 2.4 controller.
  if (audio?.prophetReal) return byId('prophet1');
  const wave = audio?.voices?.[0]?.wave ?? 'sine';
  return PLAYED.find(p => p.kind === 'synth' && p.wave === wave) ?? byId('sine');
}

export function currentMode(audio) {
  return Object.values(PLAY_MODES).includes(audio?.playMode)
    ? audio.playMode : PLAY_MODES.FIELD;
}

export function set(audio, id) {
  const inst = byId(id);
  if (!inst) return { ok: false, id: null, reason: 'unknown instrument' };
  if (!audio) return { ok: false, id, reason: 'no engine' };

  if (typeof audio.setPlayedInstrument === 'function') {
    audio.setPlayedInstrument(id);
  } else if (inst.kind === 'synth') {
    // Compatibility for small consumers and old test doubles.
    if (audio.prophetReal && typeof audio.setProphetReal === 'function')
      audio.setProphetReal(false);
    audio.setVoice?.(0, { wave: inst.wave });
    audio.playedInstrument = id;
  } else if (inst.id === 'prophet1' && typeof audio.setProphetReal === 'function') {
    audio.setProphetReal(true);
    audio.playedInstrument = id;
  } else {
    return { ok: false, id, reason: 'engine has no playable Material path' };
  }
  return { ok: true, id, reason: null };
}

export function setMode(audio, mode) {
  if (!Object.values(PLAY_MODES).includes(mode))
    return { ok: false, mode: null, reason: 'unknown play mode' };
  if (!audio) return { ok: false, mode, reason: 'no engine' };
  if (typeof audio.setPlayMode === 'function') audio.setPlayMode(mode);
  else audio.playMode = mode;
  return { ok: true, mode, reason: null };
}

export const labelFor = (inst, compact = false) =>
  compact ? (inst?.short ?? '\u2014') : (inst?.label ?? '\u2014');

export const modeLabel = (mode, compact = false) => {
  if (mode === PLAY_MODES.SOLO) return 'SOLO';
  if (mode === PLAY_MODES.CHORDS) return 'CHORDS';
  return compact ? 'FIELD' : 'WITH FIELD';
};

export const readoutFor = (inst, mode, compact = false) =>
  `${labelFor(inst, compact)} \u00b7 ${modeLabel(mode, compact)}`;

export const pendingMaterials = () => [];

export function validateLoopPlayed(clockMode, bars) {
  if (clockMode !== 'bpm')
    return { ok: false, bars, reason: 'CLOCK PULSE TO LOOP PLAYED' };
  if (bars !== 4 && bars !== 8)
    return { ok: false, bars: null, reason: 'loop length must be 4 or 8 bars' };
  return { ok: true, bars, reason: null };
}

const clampMidi = note => Math.max(0, Math.min(127, Math.round(Number(note) || 0)));
const clampVelocity = velocity => Math.max(0, Math.min(1, Number(velocity) || 0));

/**
 * One performance entry point with atomic ownership of chord voices.
 *
 * `owner` is a stable physical input id such as "kbd:q" or "midi:0:60".
 * Repeated note-ons release the old group before retriggering. Voice pressure is
 * relieved a complete, oldest key-group at a time, so note-off can never leave
 * an orphaned chord tone.
 */
export class PlayController {
  constructor(audio, {
    chordOffsets = () => [0],
    armPlayedLoop = null,
    voiceCeiling = 24,
  } = {}) {
    this.audio = audio;
    this.chordOffsets = chordOffsets;
    this.armPlayedLoop = armPlayedLoop;
    this.voiceCeiling = Math.max(1, voiceCeiling | 0);
    this.groups = new Map();
    this.serial = 0;
    this.selectedLoopBars = 4;
  }

  current() { return current(this.audio); }
  mode() { return currentMode(this.audio); }

  setInstrument(id) {
    this.releaseAll();
    return set(this.audio, id);
  }

  setMode(mode) {
    this.releaseAll();
    return setMode(this.audio, mode);
  }

  loopBars(bars) {
    if (bars !== 4 && bars !== 8)
      return { ok: false, bars: null, reason: 'loop length must be 4 or 8 bars' };
    this.selectedLoopBars = bars;
    return { ok: true, bars, reason: null };
  }

  armLoop() {
    if (typeof this.armPlayedLoop !== 'function')
      return { ok: false, bars: this.selectedLoopBars, reason: 'loop capture unavailable' };
    return this.armPlayedLoop(this.selectedLoopBars);
  }

  _offsets() {
    if (this.mode() !== PLAY_MODES.CHORDS) return [0];
    const supplied = this.chordOffsets();
    const values = Array.isArray(supplied)
      ? supplied.map(Number).filter(Number.isFinite).map(Math.round)
      : [];
    return [...new Set(values.length ? values : [0])];
  }

  _voiceCount() {
    let n = 0;
    for (const group of this.groups.values()) n += group.voices.length;
    return n;
  }

  _makeRoom(wanted) {
    while (this.groups.size && this._voiceCount() + wanted > this.voiceCeiling) {
      const oldest = this.groups.keys().next().value;
      this.noteOff(oldest);
    }
  }

  noteOn(owner, note, velocity = 0.8) {
    if (!this.audio || typeof this.audio.playedNoteOn !== 'function')
      return { ok: false, reason: 'played voice engine unavailable', voices: [] };

    const key = String(owner);
    this.noteOff(key);
    const offsets = this._offsets();
    this._makeRoom(offsets.length);

    // A single chord larger than the ceiling is bounded deterministically.
    const bounded = offsets.slice(0, this.voiceCeiling);
    const voices = bounded.map((offset, index) => {
      const voiceId = `${key}:${++this.serial}:${index}`;
      const midi = clampMidi(Number(note) + offset);
      this.audio.playedNoteOn(voiceId, midi, clampVelocity(velocity));
      return { voiceId, midi, offset };
    });
    this.groups.set(key, { note: clampMidi(note), voices });
    return { ok: true, reason: null, voices };
  }

  noteOff(owner) {
    const key = String(owner);
    const group = this.groups.get(key);
    if (!group) return false;
    for (const { voiceId } of group.voices) this.audio?.playedNoteOff?.(voiceId);
    this.groups.delete(key);
    return true;
  }

  releaseAll() {
    for (const key of [...this.groups.keys()]) this.noteOff(key);
    this.audio?.releasePlayedVoices?.();
  }
}

export function materialStatus() {
  return PLAYED.filter(p => p.kind === 'material').map(p => ({
    ...p,
    registered: !!MATERIALS[p.material],
  }));
}
