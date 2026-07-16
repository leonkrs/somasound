// THE FIELD STATE STORE — contract §4, the single source of truth.
//
// One writer. The store is the ONLY thing that mutates FieldState; everyone
// else — the shell, the gesture pipeline, a lens, the console — publishes an
// `intent/param` and the store applies it. That is what makes "single writer"
// real instead of aspirational: there is exactly one function (`_write`) that
// touches state, and one door in (`applyIntent`) that anything may knock on.
//
// The store is engine-bound: applying an intent both updates the canonical
// FieldState AND drives the live AudioEngine through the param registry below,
// so the sounding instrument and the recorded truth never diverge. Unknown
// targets/params are REJECTED with a logged warning — never a crash, never a
// silent write (contract §4: "reject unknowns with a logged warning").
//
// This is an ADDITIVE seam. The legacy direct-drive paths in main.js still
// run; the migration audit (contract/MIGRATION_AUDIT.md) flips them onto this
// store site-by-site. Until a site is flipped, `syncFromAudio()` mirrors the
// engine so the store reflects reality.

import { bus } from './bus.js';
import { WRITERS } from './bus.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);
const WAVEFORMS = ['sine', 'triangle', 'sawtooth', 'square', 'harmonic', 'glass', 'vox', 'prophet', 'sculpt'];

// canonical empty FieldState (contract §4). `coherence` and
// `spatial.positions[*].elevation` are NOT YET PRODUCED — null/0 until a
// MEASURED producer exists (contract Δ, §4).
export function blankField() {
  return {
    carrier:   { freqHz: 136.10, amplitude: 0.5 },
    voices:    [],                 // Voice[] mirrored from the engine
    breath:    { phase: 'free', phasePos: 0, periodSec: 11, protocolId: null, measuredCurve: null, drift: 0 },
    spectrum:  null,               // Float32Array · MEASURED (engine publishes)
    micSpectrum: null,             // Float32Array · MEASURED (B publishes)
    coherence: null,               // NOT YET PRODUCED
    chain:     { filterHz: 2600, q: 0.8, drive: 1.15, chamberWet: 0.32, echo: 0.18, pitchShift: 0 },
    spatial:   { positions: {}, spread: 0.5 },
    cycle:     { running: false, steps: 16, lanes: [], chaos: { probability: 0, drift: 0, mutation: 0, entropy: 0 }, returnHomeAfter: null },
    orbital:   { ratios: [], polarity: { enabled: false, poles: ['A', 'B'], coupling: 0 } },
    session:   { id: null, startedAt: null, protocolId: null, marks: [], sealed: null },
  };
}

// ---- the param registry: (target, param) → clamp + engine setter ----
// Each entry validates a value into the schema's range, writes it into the
// FieldState slice, and (when the store is engine-bound) drives the live
// audio. A param with no `set` is state-only — the honest home for a stage
// the engine does not yet render (see chain.pitchShift, CONTRACT-GAP).

function voiceIndex(audio, id) {
  if (!audio || !audio.voices) return -1;
  if (typeof id === 'number') return id;
  return audio.voices.findIndex(v => v.id === id);
}

const PARAMS = {
  'carrier.freqHz':   { clamp: v => clamp(num(v) ?? 136.10, 30, 2000),
                        write: (s, v) => { s.carrier.freqHz = v; },
                        audio: (a, v) => a.setVoice(0, { freq: Math.round(v * 100) / 100 }) },
  'carrier.amplitude':{ clamp: v => clamp(num(v) ?? 0.5, 0, 1),
                        write: (s, v) => { s.carrier.amplitude = v; },
                        audio: (a, v) => a.setVoice(0, { level: v }) },

  'chain.filterHz':   { clamp: v => clamp(num(v) ?? 2600, 200, 8000),
                        write: (s, v) => { s.chain.filterHz = v; },
                        audio: (a, v) => a.setCutoff(v) },
  'chain.q':          { clamp: v => clamp(num(v) ?? 0.8, 0.5, 10),
                        write: (s, v) => { s.chain.q = v; },
                        audio: (a, v) => a.setResonance(v) },
  'chain.drive':      { clamp: v => clamp(num(v) ?? 1.15, 1, 2.5),
                        write: (s, v) => { s.chain.drive = v; },
                        audio: (a, v) => a.setDrive(v) },
  'chain.chamberWet': { clamp: v => clamp(num(v) ?? 0.32, 0, 1),
                        write: (s, v) => { s.chain.chamberWet = v; },
                        audio: (a, v) => a.setChamber(v) },
  'chain.echo':       { clamp: v => clamp(num(v) ?? 0.18, 0, 0.6),
                        write: (s, v) => { s.chain.echo = v; },
                        audio: (a, v) => a.setEcho(v) },
  // CONTRACT-GAP: pitchShift is a NEW chain stage (contract §4). The v2.1.0
  // engine has no per-signal pitch-shifter node, so this is state-only until
  // one lands — never a silent no-op dressed as a live control.
  'chain.pitchShift': { clamp: v => clamp(num(v) ?? 0, -24, 24),
                        write: (s, v) => { s.chain.pitchShift = v; },
                        audio: null },

  'spatial.spread':   { clamp: v => clamp(num(v) ?? 0.5, 0, 1),
                        write: (s, v) => { s.spatial.spread = v; },
                        audio: (a, v) => a.setSuiteSpread(v) },

  'orbital.polarity.coupling': { clamp: v => clamp(num(v) ?? 0, -1, 1),
                        write: (s, v) => { s.orbital.polarity.coupling = v; },
                        audio: null /* handled by _applyPolarity after write */,
                        after: 'polarity' },
  'orbital.polarity.enabled':  { clamp: v => !!v,
                        write: (s, v) => { s.orbital.polarity.enabled = v; },
                        audio: null, after: 'polarity' },
};

// per-voice params live under target `voice:<id>` (e.g. `voice:A`), param one
// of level|pan|freqHz|muted|waveform
const VOICE_PARAMS = {
  level:    { clamp: v => clamp(num(v) ?? 0, 0, 1),         patch: v => ({ level: v }) },
  pan:      { clamp: v => clamp(num(v) ?? 0, -1, 1),        patch: v => ({ pan: v }) },
  freqHz:   { clamp: v => clamp(num(v) ?? 136.10, 30, 2000),patch: v => ({ freq: v }) },
  muted:    { clamp: v => !!v,                              patch: v => ({ on: !v }) },
  waveform: { clamp: v => (WAVEFORMS.includes(v) ? v : 'sine'), patch: v => ({ wave: v }) },
};

export class FieldStore {
  constructor({ eventBus = bus } = {}) {
    this.bus = eventBus;
    this.state = blankField();
    this.audio = null;
  }

  // bind the live engine and seed the mirror from it
  bindAudio(audio) {
    this.audio = audio;
    this.syncFromAudio();
    return this;
  }

  // the ONLY writer. Applies a mutator to state, then announces `field/updated`
  // as writer A. Nothing else in the codebase may call `_write`.
  _write(mutator, changed) {
    mutator(this.state);
    this.bus.publish('field/updated', { changed, state: this.state }, WRITERS.A);
  }

  // the door in: apply an intent/param. Returns true if applied, false if the
  // target/param was unknown (logged, never thrown).
  // intent = { target, param, value, source }
  applyIntent(intent) {
    if (!intent || typeof intent.target !== 'string') {
      console.warn('[store] malformed intent', intent);
      return false;
    }
    const { target, param, value } = intent;

    // per-voice: target 'voice:<id>'
    if (target.startsWith('voice:')) return this._applyVoice(target.slice(6), param, value);

    const key = `${target}.${param}`;
    const spec = PARAMS[key];
    if (!spec) {
      console.warn(`[store] unknown intent param "${key}" — rejected`);
      return false;
    }
    const clamped = spec.clamp(value);
    this._write(s => spec.write(s, clamped), key);
    if (this.audio && spec.audio) spec.audio(this.audio, clamped);
    if (spec.after === 'polarity') this._applyPolarity();
    return true;
  }

  _applyVoice(id, param, value) {
    const spec = VOICE_PARAMS[param];
    if (!spec) {
      console.warn(`[store] unknown voice param "${param}" — rejected`);
      return false;
    }
    const idx = voiceIndex(this.audio, id);
    if (idx < 0) {
      console.warn(`[store] unknown voice "${id}" — rejected`);
      return false;
    }
    const clamped = spec.clamp(value);
    const patch = spec.patch(clamped);
    this._write(s => {
      const v = s.voices[idx] || (s.voices[idx] = { id });
      Object.assign(v, this._voicePatchToState(param, clamped, patch));
    }, `voice:${id}.${param}`);
    if (this.audio) this.audio.setVoice(idx, patch);
    return true;
  }

  _voicePatchToState(param, clamped, patch) {
    if (param === 'freqHz') return { freqHz: clamped };
    if (param === 'muted') return { muted: clamped };
    if (param === 'waveform') return { waveform: clamped };
    return { [param]: clamped };
  }

  // POLARITY (ORBITAL fold of the retired L·06 MAGNETIC): the two pole voices
  // are pushed apart (coupling < 0, repulsion) or drawn together (> 0,
  // attraction) in the stereo field, with a gentle matching pitch nudge. A
  // stub — enough of a distinct operation to earn its mode, not the full
  // magnetic instrument.
  _applyPolarity() {
    const pol = this.state.orbital.polarity;
    const a = this.audio;
    if (!a) return;
    const [p0, p1] = pol.poles;
    const i0 = voiceIndex(a, p0), i1 = voiceIndex(a, p1);
    if (i0 < 0 || i1 < 0) return;
    if (!pol.enabled) {
      a.setVoice(i0, { pan: 0 });
      a.setVoice(i1, { pan: 0 });
      return;
    }
    const c = pol.coupling;               // -1 repel … +1 attract
    const pan = clamp(0.9 * -c, -1, 1);   // repulsion widens, attraction centres
    a.setVoice(i0, { pan: -pan });
    a.setVoice(i1, { pan: pan });
    // a gentle pitch nudge in the same sense (±~0.4% at full coupling)
    const f0 = a.voices[i0]?.freq, f1 = a.voices[i1]?.freq;
    if (Number.isFinite(f0) && Number.isFinite(f1)) {
      a.setVoice(i0, { freq: Math.round(f0 * (1 - 0.004 * c) * 100) / 100 });
      a.setVoice(i1, { freq: Math.round(f1 * (1 + 0.004 * c) * 100) / 100 });
    }
    this._write(s => { s.orbital.polarity = { ...pol }; }, 'orbital.polarity');
  }

  // convenience for the shell's POLARITY toggle
  setPolarity(patch = {}) {
    const pol = this.state.orbital.polarity;
    if (Array.isArray(patch.poles) && patch.poles.length === 2) pol.poles = patch.poles.slice();
    if (typeof patch.enabled === 'boolean') pol.enabled = patch.enabled;
    if (Number.isFinite(Number(patch.coupling))) pol.coupling = clamp(Number(patch.coupling), -1, 1);
    this._applyPolarity();
    return pol;
  }

  // mirror the live engine into the FieldState — used to seed the store and,
  // until a site is flipped, to keep the mirror honest after a legacy direct
  // write. Never publishes as anything but A.
  syncFromAudio() {
    const a = this.audio;
    if (!a) return;
    this._write(s => {
      s.carrier.freqHz = a.voices[0]?.freq ?? s.carrier.freqHz;
      s.carrier.amplitude = a.voices[0]?.level ?? s.carrier.amplitude;
      s.voices = a.voices.map(v => ({
        id: v.id, freqHz: v.freq, ratio: null, level: v.level,
        pan: v.pan, spread: 0, muted: !v.on, waveform: v.wave,
      }));
      s.chain = {
        filterHz: a.cutoff, q: a.resonance, drive: a.drive,
        chamberWet: a.chamber, echo: a.echo, pitchShift: s.chain.pitchShift,
      };
      s.spatial.spread = a.suiteSpread;
    }, 'sync');
  }
}
