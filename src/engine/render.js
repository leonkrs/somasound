// The tape machine — offline re-synthesis of the current recipe.
// One pass renders one selection of stems through the same signal path
// as the live instrument (sum → filter → soft-clip → breath → master →
// limiter), with the breath clock simulated as automation curves.
// Everything is deterministic: the same plate prints the same tape.

import { SUITES } from './suites.js';
import { arpSteps, bassRegister, DEFAULT_ARP } from './arrange.js';
import { getImpulse } from './chamber.js';

const RATE = 44100;
const SUITE_LEVELS = [0.17, 0.13, 0.115, 0.10, 0.09];
export const STEM_NAMES = ['field', 'bass', 'figure', 'pedal', 'air'];

// one full pass of the progression, clamped to sane tape lengths
export function loopDuration(recipe) {
  if (!recipe.suite) return 16;
  const suiteDef = SUITES.find(s => s.id === recipe.suite.id);
  if (!suiteDef) return 16;
  const c = recipe.suite.clock;
  const chordDur =
    c === 'bpm' ? (4 * 60) / (recipe.bpm || 100)
    : c === 'breath' ? (recipe.breath.inhale + recipe.breath.hold + recipe.breath.exhale)
    : Number(c) || 8;
  return Math.min(90, Math.max(8, chordDur * suiteDef.chords.length));
}

export async function renderMix(recipe) {
  return renderPass(recipe, new Set(STEM_NAMES));
}

export async function renderStems(recipe) {
  const out = {};
  for (const name of STEM_NAMES) {
    out[name] = await renderPass(recipe, new Set([name]));
  }
  return out;
}

async function renderPass(recipe, include) {
  const dur = loopDuration(recipe);
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * RATE), RATE);
  await schedule(ctx, recipe, include, dur);
  return ctx.startRendering();
}

async function schedule(ctx, recipe, include, dur) {
  const stems = recipe.stems || { pedal: 1, field: 1, bass: 0.85, figure: 0.8, air: 1 };
  const suiteDef = recipe.suite ? SUITES.find(s => s.id === recipe.suite.id) : null;
  const suiteOn = !!suiteDef;

  // ---- shared chain ----
  const sum = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = recipe.resonance ?? 0.8;
  const shaper = ctx.createWaveShaper();
  shaper.curve = softClipCurve(recipe.drive || 1.15);
  shaper.oversample = '2x';
  const breathGain = ctx.createGain();
  const master = ctx.createGain();
  master.gain.value = 0.8;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 4;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  const convolver = ctx.createConvolver();
  convolver.buffer = await getImpulse(ctx, recipe.chamberIR || 'synth');
  const chamberGain = ctx.createGain();
  chamberGain.gain.value = recipe.chamber ?? 0.32;
  const echoDelay = ctx.createDelay(2.0);
  echoDelay.delayTime.value = recipe.echoTime ?? 0.375;
  const echoFilter = ctx.createBiquadFilter();
  echoFilter.type = 'lowpass';
  echoFilter.frequency.value = 2800;
  const echoFb = ctx.createGain();
  echoFb.gain.value = 0.38;
  const echoGain = ctx.createGain();
  echoGain.gain.value = recipe.echo ?? 0.18;
  sum.connect(filter);
  filter.connect(shaper);
  shaper.connect(breathGain);
  breathGain.connect(master);
  breathGain.connect(convolver);
  convolver.connect(chamberGain);
  chamberGain.connect(master);
  breathGain.connect(echoDelay);
  echoDelay.connect(echoFilter);
  echoFilter.connect(echoFb);
  echoFb.connect(echoDelay);
  echoFilter.connect(echoGain);
  echoGain.connect(master);
  master.connect(limiter);
  limiter.connect(ctx.destination);

  // ---- the breath, as automation curves ----
  const b = recipe.breath || { inhale: 4, hold: 0, exhale: 6 };
  const total = b.inhale + b.hold + b.exhale;
  const steps = Math.max(2, Math.ceil(dur / 0.05));
  const gainCurve = new Float32Array(steps);
  const filterCurve = new Float32Array(steps);
  const airCurve = new Float32Array(steps);
  const cutoff = recipe.cutoff || 2600;
  for (let i = 0; i < steps; i++) {
    const tt = ((i / (steps - 1)) * dur) % total;
    let raw;
    if (tt < b.inhale) raw = tt / b.inhale;
    else if (tt < b.inhale + b.hold) raw = 1;
    else raw = 1 - (tt - b.inhale - b.hold) / b.exhale;
    const v = raw * raw * (3 - 2 * raw);
    gainCurve[i] = 0.79 + v * 0.47;
    filterCurve[i] = cutoff * (0.55 + 0.75 * v);
    airCurve[i] = (0.002 + 0.012 * v) * (stems.air ?? 1);
  }
  breathGain.gain.setValueCurveAtTime(gainCurve, 0, dur);
  filter.frequency.setValueCurveAtTime(filterCurve, 0, dur);

  // ---- custom spectra ----
  const waves = {
    harmonic: mkWave(ctx, [1, 0.5, 0.33, 0.25, 0.2, 0.167, 0.143, 0.125]),
    glass:    mkWave(ctx, [1, 0, 0, 0.4, 0, 0, 0.25, 0, 0, 0.15, 0, 0, 0.08]),
    vox:      mkWave(ctx, [1, 0.7, 0.35, 0.15, 0.3, 0.25, 0.1, 0.05, 0.15, 0.1]),
    sculpt:   mkWave(ctx, (recipe.sculpt && recipe.sculpt.some(v => v > 0.01))
                          ? recipe.sculpt
                          : [1, 0.5, 0.33, 0.25]),
  };
  const applyWave = (osc, wave) => {
    if (['sine', 'triangle', 'sawtooth', 'square'].includes(wave)) osc.type = wave;
    else if (waves[wave]) osc.setPeriodicWave(waves[wave]);
    else osc.type = 'sine';
  };
  const detune = recipe.detune ?? 8;

  const mkOsc = (wave, freq, det = 0) => {
    const o = ctx.createOscillator();
    applyWave(o, wave);
    o.frequency.value = freq;
    o.detune.value = det;
    o.start(0);
    o.stop(dur);
    return o;
  };

  // a stack: main + unison pair; binaural pair for the carrier;
  // placed in the field exactly as the live instrument places it
  const mkStack = (dest, wave, freq, level, { binaural = false, beat = 0, pan = 0 } = {}) => {
    const gain = ctx.createGain();
    gain.gain.value = level;
    const userPan = new StereoPannerNode(ctx, { pan });
    gain.connect(userPan);
    userPan.connect(dest);
    const mains = [];
    if (binaural) {
      const oL = mkOsc(wave, freq), oR = mkOsc(wave, freq + beat);
      const pL = new StereoPannerNode(ctx, { pan: -1 });
      const pR = new StereoPannerNode(ctx, { pan: 1 });
      const gL = ctx.createGain(); gL.gain.value = 0.5;
      const gR = ctx.createGain(); gR.gain.value = 0.5;
      oL.connect(gL); gL.connect(pL); pL.connect(gain);
      oR.connect(gR); gR.connect(pR); pR.connect(gain);
      mains.push(oL, oR);
    } else {
      const o = mkOsc(wave, freq);
      o.connect(gain);
      mains.push(o);
    }
    const uGain = ctx.createGain();
    uGain.gain.value = 0.35;
    uGain.connect(gain);
    const u1 = mkOsc(wave, freq, detune), u2 = mkOsc(wave, freq, -detune);
    u1.connect(uGain); u2.connect(uGain);
    return { gain, mains, unison: [u1, u2] };
  };

  // ---- chord timeline ----
  const root = (recipe.voices[0]?.freq || 136.10) * Math.pow(2, (recipe.pitch || 0) / 12);
  let chordTimes = [];
  if (suiteOn) {
    const chordDur = dur / suiteDef.chords.length;
    chordTimes = suiteDef.chords.map((chord, i) => ({
      t: i * chordDur,
      freqs: chord.offsets.map(o => root * Math.pow(2, o / 12)).slice(0, 5),
    }));
    chordTimes.chordDur = chordDur;
  }

  // ---- PEDAL: the manual bank ----
  if (include.has('pedal')) {
    const duck = suiteOn ? 0.3 : 1;
    recipe.voices.forEach((v, i) => {
      if (!v.on) return;
      mkStack(sum, v.wave, v.freq, v.level * duck * (stems.pedal ?? 1),
              { binaural: i === 0, beat: recipe.beat || 0, pan: v.pan || 0 });
    });
  }

  // ---- FIELD: the chord pad, gliding through the progression ----
  if (include.has('field') && suiteOn) {
    const glideK = Math.max(0.05, 1.8 / 3);
    const spread = recipe.suiteSpread ?? 0.5;
    for (let vi = 0; vi < 5; vi++) {
      const first = chordTimes[0].freqs[vi];
      if (first === undefined) continue;
      const stack = mkStack(sum, recipe.suiteWave || 'harmonic', first,
                            SUITE_LEVELS[vi] * 0.95 * (stems.field ?? 1),
                            { pan: spread * ((vi / 4) * 2 - 1) });
      for (const ct of chordTimes.slice(1)) {
        const f = ct.freqs[vi];
        if (f === undefined) continue;
        for (const o of [...stack.mains, ...stack.unison])
          o.frequency.setTargetAtTime(f, ct.t, glideK);
      }
    }
  }

  // ---- BASS: the root, an octave under the chord ----
  if (include.has('bass') && suiteOn && (recipe.complexity ?? 3) >= 2) {
    const bass = ctx.createOscillator();
    bass.type = 'sine';
    bass.frequency.value = bassRegister(chordTimes[0].freqs[0]);
    const g = ctx.createGain();
    g.gain.value = 0.22 * (stems.bass ?? 1);
    bass.connect(g);
    g.connect(sum);
    bass.start(0); bass.stop(dur);
    for (const ct of chordTimes.slice(1))
      bass.frequency.setTargetAtTime(bassRegister(ct.freqs[0]), ct.t, 0.3);
  }

  // ---- FIGURE: the shaped arpeggiator ----
  const complexity = recipe.complexity ?? 3;
  if (include.has('figure') && suiteOn && complexity >= 3) {
    const arp = { ...DEFAULT_ARP, ...(recipe.arp || {}) };
    const interval = 60 / (recipe.bpm || 100) / arp.subdiv;
    const figGain = ctx.createGain();
    figGain.connect(sum);
    let step = 0;
    let lastChord = -1;
    let steps = [];
    for (let t = 0; t + 0.1 < dur; t += interval) {
      const ci = Math.min(chordTimes.length - 1, Math.floor(t / chordTimes.chordDur));
      if (ci !== lastChord) {
        step = 0;
        lastChord = ci;
        steps = arpSteps(chordTimes[ci].freqs.length, arp, ci);
      }
      const [idx, oct] = steps[step % steps.length];
      const tones = chordTimes[ci].freqs;
      const f = tones[Math.min(idx, tones.length - 1)] * Math.pow(2, oct);
      const level = step % steps.length === 0 ? 1 : 0.72;
      const noteDur = interval * 2 * arp.gate;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const peak = 0.14 * level * (stems.figure ?? 1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.03);
      g.gain.setTargetAtTime(0, t + 0.05, noteDur / 3);
      osc.connect(g);
      g.connect(figGain);
      osc.start(t);
      osc.stop(Math.min(dur, t + noteDur + 0.4));
      step++;
    }
  }

  // ---- AIR: the breath made audible ----
  if (include.has('air')) {
    const noiseBuf = ctx.createBuffer(1, RATE * 2, RATE);
    const nd = noiseBuf.getChannelData(0);
    let seed = 0x2F6E2B1; // deterministic air — same plate, same tape
    for (let i = 0; i < nd.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      nd[i] = (seed / 0x3fffffff) - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 750;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueCurveAtTime(airCurve, 0, dur);
    src.connect(bp); bp.connect(g); g.connect(sum);
    src.start(0); src.stop(dur);
  }
}

function softClipCurve(drive, n = 1024) {
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

function mkWave(ctx, partials) {
  const n = partials.length + 1;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  partials.forEach((a, i) => { imag[i + 1] = a; });
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}
