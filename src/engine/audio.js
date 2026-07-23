// The signal path (Manifesto §08), revision C.
//
//   bank (3 manual voices) ──┐
//                            ├→ sum → filter → soft-clip → breath gain
//   suite (5 chord voices) ──┘         → master → analyser → limiter → out
//
// Rev B lifted the SoundIP synthesis DNA (detuned unison, tanh
// saturation, stereo drift, breath noise, binaural carrier).
// Rev C adds custom harmonic spectra (HRM/GLS/VOX), a breath-coupled
// lowpass aperture, and a dedicated five-voice pool for the harmonic
// suites — slow chord fields that glide, never strike.
// The analyser measures AFTER the master ramp — silence is dark.

import { buildImpulse, getImpulse, shapeImpulse } from './chamber.js';
import { extractPartials } from './sample.js';
import { MATERIALS, nearestAnchor, resolve, trimGain } from './material.js';

// a gentle default for the operator's own spectrum — near-harmonic
const DEFAULT_SCULPT = [1, 0.5, 0.33, 0.25, 0.2, 0.16, 0.13, 0.11, 0.09, 0.07, 0.05, 0.04, 0, 0, 0, 0];

const RAMP = 0.35;        // seconds — the instrument never clicks
const SUITE_LEVELS = [0.17, 0.13, 0.115, 0.10, 0.09]; // bass carries

const STD_WAVES = ['sine', 'triangle', 'sawtooth', 'square'];

// The AIGU shimmer, retuned. It used to be four FIXED absolute frequencies
// (5.2–9.5 kHz) with no relation to anything played — a static, inharmonic,
// fatiguing cluster that clashed with every note. Now the four airy voices are
// high HARMONICS of the live carrier (octaves and octave-fifths of the tonic),
// so the shimmer is always in tune with the field and glistens on top of the
// music instead of screaming over it. Clamped to an airy, non-piercing band.
export const SHIMMER_RATIOS = [16, 24, 32, 48]; // ×carrier: 4/4·5/5·5 octave stack
export const SHIMMER_MIN = 1500, SHIMMER_MAX = 7200; // Hz — airy, never piercing
export const shimmerHz = carrier => SHIMMER_RATIOS.map(r =>
  Math.max(SHIMMER_MIN, Math.min(SHIMMER_MAX, carrier * r)));

// The breath-coupled aperture. The lowpass cutoff is `cutoff * (floor + span *
// breath)`: the inhale opens it, the exhale settles it. The floor is lifted
// enough that a bright voice (saw, square) keeps the upper harmonics that give
// it its identity even at rest — a resting aperture too low made every
// waveform read as the same dark hum (the "switching is cosmetic" complaint).
// Shared with tests/voice-spectrum.test.mjs so the guarantee cannot drift.
export const APERTURE = { floor: 0.72, span: 0.6 };

// Per-waveform makeup so switching waveform reads as a change of VOICE, not of
// loudness. Standard oscillators differ in RMS at equal amplitude (a square is
// far hotter than a sine); left uncompensated, an A/B mostly reveals a level
// jump and the soft-clip then flattens the survivors into the same timbre.
// These trims equal-loudness the four standard voices so the ear compares
// harmonic content, not gain. Custom spectra self-normalise in mkWave.
export const WAVE_MAKEUP = {
  sine: 1.0, triangle: 0.92, sawtooth: 0.62, square: 0.5,
};
export const waveMakeup = wave => WAVE_MAKEUP[wave] ?? 1.0;

// The owned Prophet-5 recordings, by register (base pitch = the note played).
// The A/B carrier picks the nearest pad and shifts it by playbackRate; the
// STRIKE picks the nearest struck take. Same files as the field rack.
//
// These now come from the MATERIAL registry so there is a single definition of
// "which recording sounds which register". The frequencies are unchanged and
// deliberately so: Prophet I's anchors are DECLARED, faithful to the shipping
// instrument, and every moment already sealed against them must keep
// reproducing. `tests/material.test.mjs` pins them against re-measurement.
const PROPHET_PADS = MATERIALS.prophet1.anchors;
const PROPHET_STRIKES = MATERIALS.prophet1Strike.anchors;
// nearest register in octave (log-2) distance — a fifth away still reads as
// the same instrument, so we only ever shift by a small amount
const nearestPad = (list, f) => nearestAnchor({ anchors: list }, f);

// Equal-power crossfade between the direct sound and the room. At chamber 0 the
// source is dry and present; at 1 it has receded almost entirely into the
// reverb. cos/sin keeps the perceived level steady across the move, so the
// gesture reads as distance rather than as volume.
export const dryGainFor = v => Math.cos(Math.max(0, Math.min(1, v)) * Math.PI / 2);
export const wetGain = v => Math.sin(Math.max(0, Math.min(1, v)) * Math.PI / 2);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.engaged = false;
    this.voices = [
      { id: 'A', on: true,  freq: 136.10, wave: 'sine', level: 0.50, pan: 0 },
      { id: 'B', on: true,  freq: 204.15, wave: 'sine', level: 0.22, pan: 0 },
      { id: 'C', on: false, freq: 272.20, wave: 'sine', level: 0.14, pan: 0 },
    ];
    this.suiteSpread = 0.5; // how wide the chord pool sits in the field
    this.beat = 0;        // beat rate, Hz — its meaning depends on beatMode
    this.beatMode = 'binaural'; // binaural | monaural | isochronic
    this._amb = new Map(); // the field library: id → { src, gain, level, url }
    this.detune = 8;      // unison spread, cents
    this.drive = 1.15;    // soft-clip drive
    this.cutoff = 2600;   // lowpass aperture, Hz (breath opens it)
    this.resonance = 0.8; // lowpass Q
    this.chamber = 0.32;  // the room: convolution wet level
    this.echo = 0.18;     // the echo: delayed answer level
    this.echoTime = 0.375; // seconds
    this.chamberIR = 'synth'; // which room: synth or a Sound-IP voice
    this.sculpt = [...DEFAULT_SCULPT]; // the operator-drawn spectrum
    this.shimmer = 0;      // the AIGU register: high airy tones, 0..1
    this.adaptiveGain = 1; // the STATE ENGINE's live trim on the whole room
    this.masterLevel = 1;  // the operator's master output trim (post-analyser)
    this.balance = 0;      // synth ↔ source: −1 all instrument, +1 all recorded
    this.masterTune = 0;   // global pitch, semitones (shifts the bank)
    this.clickLevel = 0.7; // metronome loudness, 0..1 (operator-handled)
    this.adaptiveCutoffMul = 1; // the STATE ENGINE's hand on the aperture (1 = released)
    this.playLevel = 1;    // how loud the played voices (keys/MIDI) sit in the field
    this.playedInstrument = 'sine';
    this.playMode = 'field'; // solo | field | chords
    this._playedGeneration = 0;
    this.perf = { cutoffMul: 1 }; // performance modulation (the CYCLE's hand)
    this._lastPerfDrive = null;
    // the studio door
    this.bedLevel = 0.5;     // a loaded recording, looping through the chain
    this.bedActive = false;
    this.bedName = null;
    this.inputLevel = 0.7;   // the live line-in, processed through the chain
    this.inputOpen = false;
    this._bedSrc = null;
    this._inputStream = null;
    // PROPHET A/B: the real pad standing in for the synthesised carrier
    this.prophetReal = false;
    this._prophetSrc = null;
    this._prophetGain = null;
    this._prophetReg = null;
    this._padBufs = new Map(); // id → decoded AudioBuffer, fetched once
    this.suiteActive = false;
    this.suiteFreqs = [];   // live chord, for the lenses
    this.suiteWave = 'harmonic';
    // stem volumes — the operator's mixing desk (Manifesto §08 rev. E)
    this.stems = { pedal: 1, field: 1, bass: 0.85, figure: 0.8, air: 1 };
    this._bassFreq = null;
    this.nodes = null;      // built lazily on first engage (user gesture)
    this._playedVoices = new Map();
    this._midiVoices = this._playedVoices; // compatibility for diagnostics
    // the LOOPER: stack live takes as independent layers (see looperArm below)
    this._loopRec = null;   // the capture in progress, or null when idle
    this._loops = [];        // banked loops: [{ src, gain, startedAt, duration }]
    this.freezeLevel = 1;    // one global level for every frozen layer
    this.freezeMode = 'free'; // 'free' | 'lock' — one global duration law
    this.freezeMonitor = 'over'; // 'over' | 'frozen' - global listening law
    this.freezeTapeSemitones = 0; // honest tape pitch/speed, never independent pitch
    this._barLen = null;     // seconds per bar, supplied by the clock when LOCK
    this._cycleLen = null;   // the locked cycle, set by the first locked layer
    this._cycleOrigin = null;// audio time that cycle began, so layers share phase
    this.onLooperChange = null; // the UI hook — a locked take closes itself
    this.amp = 0;           // smoothed RMS 0..1
    this._breathValue = 0;
    this._timeData = null;
    this._freqData = null;
  }

  _build() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();

    // custom spectra — engraved once per context
    this._customWaves = {
      harmonic: mkWave(ctx, [1, 0.5, 0.33, 0.25, 0.2, 0.167, 0.143, 0.125]),
      glass:    mkWave(ctx, [1, 0, 0, 0.4, 0, 0, 0.25, 0, 0, 0.15, 0, 0, 0.08]),
      vox:      mkWave(ctx, [1, 0.7, 0.35, 0.15, 0.3, 0.25, 0.1, 0.05, 0.15, 0.1]),
      // PROPHET — the measured harmonic fingerprint of a real Prophet-5 pad
      // (C3 register, the warm reedy body), read off the owned recording by
      // the same DFT the AS WAVE path uses. The sample never plays here; only
      // its spectrum does, live at any pitch. See assets/bank/prophet_*.ogg
      // for the living stereo pads themselves.
      prophet:  mkWave(ctx, [1, 0.33, 0.128, 0.036, 0.016, 0.004, 0.004, 0.002, 0.003, 0.001, 0.002, 0.001]),
      sculpt:   mkWave(ctx, this.sculpt),
    };

    const bankGain = ctx.createGain();
    bankGain.gain.value = this.stems.pedal;
    const suiteGain = ctx.createGain();
    suiteGain.gain.value = 0;
    const bassGain = ctx.createGain();
    bassGain.gain.value = 0;
    const figureGain = ctx.createGain();
    figureGain.gain.value = 1;
    // the PLAYED voices (keyboard + live MIDI) get their own bus so the
    // operator can seat what they play against the running field — separate
    // from the suite's own figure, which stays on figureGain.
    const playGain = ctx.createGain();
    playGain.gain.value = this.playLevel * (this.balance > 0 ? 1 - this.balance : 1);
    const sum = ctx.createGain();
    // Both synthesis and recorded material are part of the automatic Field.
    // BALANCE sits at the declared boundary between that Field and PLAYED.
    const synthBus = ctx.createGain();   // bank, suite, bass, figure, breath air
    const sourceBus = ctx.createGain();  // bed, live input, the field library
    const fieldGate = ctx.createGain();  // all automatic/background sound
    const fieldBalance = this.balance < 0 ? 1 + this.balance : 1;
    fieldGate.gain.value = this.playMode === 'field' ? fieldBalance : 0;
    synthBus.gain.value = 1;
    sourceBus.gain.value = 1;
    synthBus.connect(fieldGate);
    sourceBus.connect(fieldGate);
    fieldGate.connect(sum);
    bankGain.connect(synthBus);
    suiteGain.connect(synthBus);
    bassGain.connect(synthBus);
    figureGain.connect(synthBus);
    // PLAYED bypasses the Field gate: SOLO/CHORDS never mute the hands.
    playGain.connect(sum);

    // the studio door: a bed player and a live input, both entering the
    // chain BEFORE the filter — the instrument processes them like its
    // own voices (aperture, drive, breath, chamber, echo, the CYCLE)
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0;
    bedGain.connect(sourceBus);
    const inputGain = ctx.createGain();
    inputGain.gain.value = 0;
    inputGain.connect(sourceBus);
    // the field library: stacked ambient layers, each with its own hand
    const ambGain = ctx.createGain();
    ambGain.gain.value = 1;
    ambGain.connect(sourceBus);

    // the bass stem: one deep voice that follows the chord root
    const bassOsc = ctx.createOscillator();
    bassOsc.type = 'sine';
    bassOsc.frequency.value = 68;
    bassOsc.start();
    bassOsc.connect(bassGain);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.cutoff;
    filter.Q.value = this.resonance;

    const shaper = ctx.createWaveShaper();
    shaper.curve = softClipCurve(this.drive);
    shaper.oversample = '4x'; // cleaner drive — less aliasing on the soft-clip
    const breathGain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.85;
    const master = ctx.createGain();
    master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 4;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;

    // THE CHAMBER — you move INTO the room, you do not add a halo around it.
    //
    // The dry used to pass at full level whatever the chamber did, so raising it
    // only stacked reverb on an undiminished source: never a sense of distance,
    // only more sound. The dry now recedes as the wet rises, on an equal-power
    // curve so the room changes without the level lurching.
    const convolver = ctx.createConvolver();
    convolver.buffer = buildImpulse(ctx);
    const chamberGain = ctx.createGain();
    chamberGain.gain.value = wetGain(this.chamber);
    const dryGain = ctx.createGain();
    dryGain.gain.value = dryGainFor(this.chamber);

    // THE WOO — the wet path is a double stage, not a bare convolution. A slow
    // modulated pre-delay feeds the room: the pre-delay gap seats the room as a
    // place, and the ~0.15 Hz sweep smears the reverb input a few ms back and
    // forth, so the tail shimmers and curves the way sound does through moving
    // air. A slow autopan on the wet RETURN drifts the whole room around the
    // head. Movement lives here; the impulse itself stays deterministic.
    const chamberPre = ctx.createDelay(0.2);
    chamberPre.delayTime.value = 0.022;
    const chamberMod = ctx.createOscillator();
    chamberMod.type = 'sine';
    chamberMod.frequency.value = 0.15;
    const chamberModDepth = ctx.createGain();
    chamberModDepth.gain.value = 0.006; // ±6 ms sweep
    chamberMod.connect(chamberModDepth);
    chamberModDepth.connect(chamberPre.delayTime);
    chamberMod.start();
    const chamberPan = new StereoPannerNode(ctx, { pan: 0 });
    const chamberPanLFO = ctx.createOscillator();
    chamberPanLFO.type = 'sine';
    chamberPanLFO.frequency.value = 0.05;
    const chamberPanDepth = ctx.createGain();
    chamberPanDepth.gain.value = 0.35; // the room sways, never lurches
    chamberPanLFO.connect(chamberPanDepth);
    chamberPanDepth.connect(chamberPan.pan);
    chamberPanLFO.start();

    // the echo: a delayed answer, darkened each return
    const echoDelay = ctx.createDelay(2.0);
    echoDelay.delayTime.value = this.echoTime;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2800;
    const echoFb = ctx.createGain();
    echoFb.gain.value = 0.38;
    const echoGain = ctx.createGain();
    echoGain.gain.value = this.echo;

    // LIVE against FROZEN. The instrument's live signal collects on liveBus and
    // the FREEZE tap listens THERE — so a new capture never re-records the
    // layers already running. Frozen playback returns on freezeBus. Both rejoin
    // at master, so engage/standby, the analyser, OUTPUT and the limiter govern
    // live and frozen alike (a loop is part of the performance, not beside it).
    const liveBus = ctx.createGain();
    const freezeBus = ctx.createGain();
    freezeBus.gain.value = this.freezeLevel;
    liveBus.connect(master);
    freezeBus.connect(master);

    sum.connect(filter);
    filter.connect(shaper);
    shaper.connect(breathGain);
    breathGain.connect(dryGain);
    dryGain.connect(liveBus);
    breathGain.connect(chamberPre);
    chamberPre.connect(convolver);
    convolver.connect(chamberPan);
    chamberPan.connect(chamberGain);
    chamberGain.connect(liveBus);
    breathGain.connect(echoDelay);
    echoDelay.connect(echoFilter);
    echoFilter.connect(echoFb);
    echoFb.connect(echoDelay);
    echoFilter.connect(echoGain);
    echoGain.connect(liveBus);
    // the adaptive trim: the STATE ENGINE softens the room here, AFTER the
    // analyser — so the measurement reads the true field, never the trim
    const adaptiveGain = ctx.createGain();
    adaptiveGain.gain.value = 1;
    // the master output trim — post-analyser, so setting it does not dim the
    // visuals (the analyser still measures the true field); pre-limiter, so the
    // safety stage always has the final word.
    const masterOut = ctx.createGain();
    masterOut.gain.value = this.masterLevel;
    master.connect(analyser);
    analyser.connect(adaptiveGain);
    adaptiveGain.connect(masterOut);
    masterOut.connect(limiter);
    limiter.connect(ctx.destination);

    // the tape head: whatever leaves the limiter can be recorded live
    const tapeDest = ctx.createMediaStreamDestination();
    limiter.connect(tapeDest);

    const voiceNodes = this.voices.map((v, i) => this._buildStack(ctx, bankGain, v.wave, v.freq, i === 0));
    voiceNodes.forEach((n, i) => {
      const v = this.voices[i];
      n.gain.gain.value = v.on ? v.level : 0;
      n.userPan.pan.value = v.pan;
    });

    // suite pool: five stacks, silent until a chord arrives,
    // spread across the stereo field
    const suiteNodes = [];
    for (let i = 0; i < 5; i++) {
      const n = this._buildStack(ctx, suiteGain, this.suiteWave, 220, false, i);
      n.gain.gain.value = 0;
      suiteNodes.push(n);
    }
    suiteNodes.forEach((n, i) => {
      n.userPan.pan.value = this._spreadPan(i);
    });

    // breath noise: a whisper of band-passed air that rides the inhale
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 750;
    noiseFilter.Q.value = 0.7;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(synthBus);
    noiseSrc.start();

    // ---- the shimmer: the AIGU high register (the Swizard territory) ----
    // routed to breathGain (post-lowpass, so the aperture can't swallow
    // it; still breathes and takes the chamber). A high-shelf tames the
    // very top and the gain is capped low — high tones are the fatiguing
    // ones, and a session runs long.
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0;
    const shimmerShelf = ctx.createBiquadFilter();
    shimmerShelf.type = 'highshelf';
    shimmerShelf.frequency.value = 6000;
    shimmerShelf.gain.value = -6;
    const shimmerGate = ctx.createGain();
    shimmerGate.gain.value = this.playMode === 'field' ? 1 : 0;
    shimmerGain.connect(shimmerShelf);
    shimmerShelf.connect(shimmerGate);
    shimmerGate.connect(breathGain);
    const freqs = shimmerHz(this.voices[0].freq);
    this._shimmerOscs = [];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const pan = new StereoPannerNode(ctx, { pan: (i / (freqs.length - 1)) * 2 - 1 });
      const g = ctx.createGain();
      g.gain.value = 0.24;
      const lfo = ctx.createOscillator();       // slow tremolo — the shimmer
      lfo.type = 'sine';
      lfo.frequency.value = 0.07 + i * 0.043;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.18;
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      o.connect(g); g.connect(pan); pan.connect(shimmerGain);
      o.start(); lfo.start();
      this._shimmerOscs.push({ osc: o, ratio: SHIMMER_RATIOS[i] });
    });

    // ---- the ceremony bus: count-in bells + closing tone, post-master ----
    const ceremonyGain = ctx.createGain();
    ceremonyGain.gain.value = 1;
    ceremonyGain.connect(limiter);

    this.ctx = ctx;
    this.nodes = {
      bankGain, suiteGain, bassGain, figureGain, playGain, bassOsc, sum, filter,
      shaper, breathGain, analyser, master, limiter, voiceNodes,
      suiteNodes, noiseGain, convolver, chamberGain, dryGain, tapeDest,
      echoDelay, echoGain, shimmerGain, ceremonyGain, bedGain, inputGain,
      ambGain, adaptiveGain, masterOut, synthBus, sourceBus, fieldGate,
      shimmerGate, liveBus, freezeBus,
    };
    this._timeData = new Float32Array(analyser.fftSize);
    this._freqData = new Uint8Array(analyser.frequencyBinCount);

    // state chosen before first engage is honored now
    if (this.chamberIR !== 'synth') this.setChamberIR(this.chamberIR);
    if (this.shimmer) this.setShimmer(this.shimmer);
    if (this.adaptiveGain !== 1) this.setAdaptiveGain(this.adaptiveGain);
    if (this.beatMode !== 'binaural') this.setBeatMode(this.beatMode);
    if (this.suiteActive) this._rampSuite(true);
    if (this._pendingChord) {
      this.setSuiteChord(this._pendingChord, 0.4);
      this._pendingChord = null;
    }
    if (this.beat) this.setBeat(this.beat);
  }

  // one oscillator stack: main (binaural pair when carrier) + detuned
  // unison pair, with slow stereo drift on non-carrier stacks
  _buildStack(ctx, dest, wave, freq, isCarrier, driftSeed = 0) {
    const gain = ctx.createGain();
    // equal-loudness makeup so waveform reads as timbre, not level
    const makeup = ctx.createGain();
    makeup.gain.value = waveMakeup(wave);
    // the operator's placement in the field, after everything else
    const userPan = new StereoPannerNode(ctx, { pan: 0 });
    gain.connect(makeup);
    makeup.connect(userPan);
    userPan.connect(dest);

    const mk = (f, detuneCents = 0) => {
      const o = ctx.createOscillator();
      this._applyWave(o, wave);
      o.frequency.value = f;
      o.detune.value = detuneCents;
      o.start();
      return o;
    };

    const node = { gain, makeup, userPan, main: [], unison: [], wave };

    if (isCarrier) {
      const oL = mk(freq), oR = mk(freq + this.beat);
      const pL = new StereoPannerNode(ctx, { pan: -1 });
      const pR = new StereoPannerNode(ctx, { pan: 1 });
      const gL = ctx.createGain(); gL.gain.value = 0.5;
      const gR = ctx.createGain(); gR.gain.value = 0.5;
      oL.connect(gL); gL.connect(pL); pL.connect(gain);
      oR.connect(gR); gR.connect(pR); pR.connect(gain);
      node.main = [oL, oR];
      node.beatEars = { pL, pR, gL, gR };
      // the isochronic gate: the whole carrier voice switched on and off
      // at the beat rate — the pulse is in the air, not between the ears.
      // A rounded square (LFO through a lowpass) so the gate never clicks.
      const gate = ctx.createGain();
      gate.gain.value = 1;
      const gateLFO = ctx.createOscillator();
      gateLFO.type = 'square';
      gateLFO.frequency.value = Math.max(0.5, this.beat || 10);
      const gateSmooth = ctx.createBiquadFilter();
      gateSmooth.type = 'lowpass';
      gateSmooth.frequency.value = 120;
      const gateDepth = ctx.createGain();
      gateDepth.gain.value = 0; // silent until the mode asks for it
      gateLFO.connect(gateSmooth);
      gateSmooth.connect(gateDepth);
      gateDepth.connect(gate.gain);
      gateLFO.start();
      node.gate = { gate, lfo: gateLFO, depth: gateDepth };
      // the gate sits between the makeup stage and the operator pan
      makeup.disconnect(userPan);
      makeup.connect(gate);
      gate.connect(userPan);
    } else {
      const o = mk(freq);
      const pan = new StereoPannerNode(ctx, { pan: 0 });
      o.connect(pan);
      pan.connect(gain);
      node.main = [o];
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.27 + driftSeed * 0.037;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.14;
      lfo.connect(lfoGain);
      lfoGain.connect(pan.pan);
      lfo.start();
      node.lfo = lfo;
    }

    const uGain = ctx.createGain();
    uGain.gain.value = 0.35;
    uGain.connect(gain);
    const uUp = mk(freq, this.detune);
    const uDn = mk(freq, -this.detune);
    uUp.connect(uGain);
    uDn.connect(uGain);
    node.unison = [uUp, uDn];

    return node;
  }

  _applyWave(osc, wave) {
    if (STD_WAVES.includes(wave)) osc.type = wave;
    else if (this._customWaves && this._customWaves[wave])
      osc.setPeriodicWave(this._customWaves[wave]);
    else osc.type = 'sine';
  }

  // ramp may be lengthened for a solemn, ceremonial onset
  engage(ramp = RAMP) {
    if (!this.nodes) this._build();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.engaged = true;
    const g = this.nodes.master.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(0.8, this.ctx.currentTime, ramp);
  }

  standby(ramp = RAMP) {
    this.engaged = false;
    if (!this.nodes) return;
    const g = this.nodes.master.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(0, this.ctx.currentTime, ramp);
  }

  // a soft two-partial bell on the ceremony bus — audible regardless of
  // the master ramp, so it can mark the opening and closing of a session
  bell(freq, delay = 0, level = 0.11) {
    if (!this.nodes) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    g.connect(this.nodes.ceremonyGain);
    for (const [mult, lvl] of [[1, 1], [2.01, 0.3], [3.0, 0.12]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      const pg = ctx.createGain();
      pg.gain.value = lvl;
      o.connect(pg); pg.connect(g);
      o.start(t); o.stop(t + 1.8);
    }
  }

  setVoice(i, patch) {
    const v = this.voices[i];
    Object.assign(v, patch);
    if (!this.nodes) return;
    const n = this.nodes.voiceNodes[i];
    const t = this.ctx.currentTime;
    if (patch.wave !== undefined) {
      [...n.main, ...n.unison].forEach(o => this._applyWave(o, v.wave));
      n.makeup.gain.setTargetAtTime(waveMakeup(v.wave), t, 0.05);
    }
    if (patch.freq !== undefined) {
      if (i === 0) {
        n.main[0].frequency.setTargetAtTime(v.freq, t, 0.08);
        n.main[1].frequency.setTargetAtTime(v.freq + this.beat, t, 0.08);
      } else {
        n.main[0].frequency.setTargetAtTime(v.freq, t, 0.08);
      }
      n.unison.forEach(o => o.frequency.setTargetAtTime(v.freq, t, 0.08));
      // the carrier moved — bring the shimmer's harmonics with it
      if (i === 0) this._retuneShimmer();
      // if the real pad is standing in for this carrier, follow its pitch
      if (i === 0 && this.prophetReal && this._prophetSrc && this._prophetReg)
        this._prophetSrc.playbackRate.setTargetAtTime(v.freq / this._prophetReg.freq, t, 0.1);
    }
    if (patch.on !== undefined || patch.level !== undefined) {
      // while A/B holds the real pad, keep the ducked carrier silent
      if (!(i === 0 && this.prophetReal))
        n.gain.gain.setTargetAtTime(v.on ? v.level : 0, t, 0.15);
    }
    if (patch.pan !== undefined)
      n.userPan.pan.setTargetAtTime(v.pan, t, 0.1);
  }

  // the chord pool sits across the field: voice i takes its station
  _spreadPan(i) {
    return this.suiteSpread * ((i / 4) * 2 - 1);
  }

  setSuiteSpread(v) {
    this.suiteSpread = Math.min(1, Math.max(0, v));
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    this.nodes.suiteNodes.forEach((n, i) =>
      n.userPan.pan.setTargetAtTime(this._spreadPan(i), t, 0.15));
  }

  // ---- harmonic suite pool ----

  // glide the pool onto a chord (array of Hz, low→high). Voices beyond
  // the chord fall silent. Nothing strikes; everything arrives.
  // bloom: when true, a chord does not attack all at once. Each voice whose
  // pitch actually changes ducks, moves while quiet, and blooms back IN ITS
  // TURN — lowest first, the top colour last — while any held common tone
  // rides straight through. The listener hears one harmonic organism, not a
  // struck keyboard chord (the five-voice law).
  setSuiteChord(freqs, glide = 1.8, bloom = false) {
    const prev = this.suiteFreqs.slice();
    this.suiteFreqs = freqs.slice(0, 5);
    if (!this.nodes) { this._pendingChord = this.suiteFreqs; return; }
    const t = this.ctx.currentTime;
    const k = Math.max(0.05, glide / 3); // setTargetAtTime time constant
    const step = 0.5;                    // per-voice bloom delay, low → high
    this.nodes.suiteNodes.forEach((n, i) => {
      if (i < this.suiteFreqs.length) {
        const f = this.suiteFreqs[i];
        const changed = Math.abs((prev[i] || 0) - f) > 0.5;
        if (bloom && changed) {
          n.gain.gain.cancelScheduledValues(t);
          n.gain.gain.setTargetAtTime(0.0006, t, 0.09);        // duck to near-silence
          n.main[0].frequency.setTargetAtTime(f, t + 0.14, 0.05); // move while quiet
          n.unison.forEach(o => o.frequency.setTargetAtTime(f, t + 0.14, 0.05));
          n.gain.gain.setTargetAtTime(SUITE_LEVELS[i], t + 0.2 + i * step, Math.max(0.5, k));
        } else {
          n.main[0].frequency.setTargetAtTime(f, t, k);
          n.unison.forEach(o => o.frequency.setTargetAtTime(f, t, k));
          n.gain.gain.setTargetAtTime(SUITE_LEVELS[i], t, k * 0.8);
        }
      } else {
        n.gain.gain.setTargetAtTime(0, t, k * 0.8);
      }
    });
  }

  setSuiteWave(wave) {
    this.suiteWave = wave;
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    for (const n of this.nodes.suiteNodes) {
      [...n.main, ...n.unison].forEach(o => this._applyWave(o, wave));
      n.makeup.gain.setTargetAtTime(waveMakeup(wave), t, 0.05);
    }
  }

  // engaging a suite ducks the manual bank to a pedal under the chords
  setSuiteActive(on) {
    this.suiteActive = on;
    if (!on) this.suiteFreqs = [];
    if (!this.nodes) return;
    this._rampSuite(on);
  }

  _rampSuite(on) {
    const t = this.ctx.currentTime;
    this.nodes.suiteGain.gain.setTargetAtTime(
      (on ? 0.95 : 0) * this.stems.field, t, 0.8);
    this.nodes.bankGain.gain.setTargetAtTime(
      (on ? 0.3 : 1) * this.stems.pedal, t, 0.8);
    if (!on) for (const n of this.nodes.suiteNodes)
      n.gain.gain.setTargetAtTime(0, t, 0.5);
  }

  // ---- arrangement stems ----

  // the bass follows the chord root; null lets it rest
  setBassNote(freq) {
    this._bassFreq = freq;
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    if (freq) {
      this.nodes.bassOsc.frequency.setTargetAtTime(freq, t, 0.3);
      this.nodes.bassGain.gain.setTargetAtTime(0.22 * this.stems.bass, t, 0.5);
    } else {
      this.nodes.bassGain.gain.setTargetAtTime(0, t, 0.5);
    }
  }

  // one figuration note — a nocturne left hand, arriving not striking
  figureNote(freq, dur = 0.5, level = 1) {
    if (!this.nodes || !this.engaged) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const peak = 0.14 * level * this.stems.figure;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.03);
    g.gain.setTargetAtTime(0, t + 0.05, dur / 3);
    osc.connect(g);
    g.connect(this.nodes.figureGain);
    osc.start(t);
    osc.stop(t + dur + 0.4);
  }

  setStemVolume(name, v) {
    this.stems[name] = v;
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    if (name === 'pedal')
      this.nodes.bankGain.gain.setTargetAtTime(
        (this.suiteActive ? 0.3 : 1) * v, t, 0.2);
    else if (name === 'field')
      this.nodes.suiteGain.gain.setTargetAtTime(
        (this.suiteActive ? 0.95 : 0) * v, t, 0.2);
    else if (name === 'bass')
      this.nodes.bassGain.gain.setTargetAtTime(
        (this._bassFreq ? 0.22 : 0) * v, t, 0.2);
    // figure and air apply at emission time
  }

  // metronome tick — a small filtered blip, post-breath so it keeps
  // laboratory time rather than breathing with the field
  clickTick(accent = false) {
    if (!this.nodes || !this.engaged) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = accent ? 1780 : 1320;
    const g = ctx.createGain();
    const peak = (accent ? 0.26 : 0.16) * this.clickLevel;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(g);
    g.connect(this.nodes.master);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  // the metronome's loudness — a real handle, so the click can sit forward
  // of the field or tuck under it. 0 is silent (but the ticks still schedule).
  setClickLevel(v) {
    this.clickLevel = Math.max(0, Math.min(1, v));
    return this.clickLevel;
  }

  // seat the played voices (keyboard + MIDI) against the running field — from
  // silent to well forward of the drone. Held voices follow at once.
  setPlayLevel(v) {
    this.playLevel = Math.max(0, Math.min(1.5, v));
    this._applyPlayRouting();
    return this.playLevel;
  }

  // ---- global stages ----

  setBeat(b) {
    this.beat = b;
    if (!this.nodes) return;
    const carrier = this.nodes.voiceNodes[0];
    // binaural/monaural: the second oscillator carries the offset.
    // isochronic: both oscillators sit on the carrier; the gate carries the beat.
    const offset = this.beatMode === 'isochronic' ? 0 : b;
    carrier.main[1].frequency
      .setTargetAtTime(this.voices[0].freq + offset, this.ctx.currentTime, 0.15);
    if (carrier.gate) carrier.gate.lfo.frequency
      .setTargetAtTime(Math.max(0.5, b || 10), this.ctx.currentTime, 0.1);
  }

  // how the beat reaches the body. BINAURAL: one tone per ear, the beat
  // made inside the head — headphones required. MONAURAL: both tones in
  // the air, beating physically — speakers suffice. ISOCHRONIC: one tone
  // switched on/off at the beat rate — the strongest evoked response of
  // the three (Huang & Charyton 2008), no headphones needed.
  setBeatMode(mode) {
    if (!['binaural', 'monaural', 'isochronic'].includes(mode)) return;
    this.beatMode = mode;
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    const { beatEars, gate } = this.nodes.voiceNodes[0];
    if (!beatEars || !gate) return;
    const split = mode === 'binaural';
    beatEars.pL.pan.setTargetAtTime(split ? -1 : 0, t, 0.1);
    beatEars.pR.pan.setTargetAtTime(split ? 1 : 0, t, 0.1);
    if (mode === 'isochronic') {
      // one voice, gated: silence the pair, drive the gate around 0.5
      beatEars.gL.gain.setTargetAtTime(1, t, 0.1);
      beatEars.gR.gain.setTargetAtTime(0, t, 0.1);
      gate.gate.gain.setTargetAtTime(0.5, t, 0.1);
      gate.depth.gain.setTargetAtTime(0.5, t, 0.1);
    } else {
      beatEars.gL.gain.setTargetAtTime(0.5, t, 0.1);
      beatEars.gR.gain.setTargetAtTime(0.5, t, 0.1);
      gate.gate.gain.setTargetAtTime(1, t, 0.1);
      gate.depth.gain.setTargetAtTime(0, t, 0.1);
    }
    this.setBeat(this.beat); // re-aim the second oscillator for the mode
  }

  setDetune(cents) {
    this.detune = cents;
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    for (const n of [...this.nodes.voiceNodes, ...this.nodes.suiteNodes]) {
      n.unison[0].detune.setTargetAtTime(cents, t, 0.1);
      n.unison[1].detune.setTargetAtTime(-cents, t, 0.1);
    }
  }

  setDrive(d) {
    this.drive = d;
    if (!this.nodes) return;
    this.nodes.shaper.curve = softClipCurve(d);
  }

  setCutoff(hz) {
    this.cutoff = hz;
    if (!this.nodes) return;
    this._applyFilter();
  }

  setResonance(q) {
    this.resonance = q;
    if (!this.nodes) return;
    this.nodes.filter.Q.setTargetAtTime(q, this.ctx.currentTime, 0.1);
  }

  setChamber(v) {
    this.chamber = v;
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    this.nodes.chamberGain.gain.setTargetAtTime(wetGain(v), t, 0.2);
    this.nodes.dryGain.gain.setTargetAtTime(dryGainFor(v), t, 0.2);
  }

  setEcho(v) {
    this.echo = v;
    if (!this.nodes) return;
    this.nodes.echoGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2);
  }

  setEchoTime(seconds) {
    this.echoTime = seconds;
    if (!this.nodes) return;
    this.nodes.echoDelay.delayTime.setTargetAtTime(seconds, this.ctx.currentTime, 0.1);
  }

  // the shimmer follows the carrier: its airy voices are harmonics of the
  // tonal root, so a pitch change keeps the top in tune with the field
  _retuneShimmer() {
    if (!this._shimmerOscs) return;
    const freqs = shimmerHz(this.voices[0].freq);
    const t = this.ctx.currentTime;
    this._shimmerOscs.forEach((s, i) => s.osc.frequency.setTargetAtTime(freqs[i], t, 0.12));
  }

  // the AIGU shimmer level — high tones fatigue, so the real gain is
  // capped low and eased in slowly
  setShimmer(v) {
    this.shimmer = Math.min(1, Math.max(0, v));
    if (!this.nodes) return;
    this.nodes.shimmerGain.gain.setTargetAtTime(this.shimmer * 0.085, this.ctx.currentTime, 0.5);
  }

  // BALANCE is the performance boundary: PLAYED against the complete automatic
  // Field. Center holds both full; -1 is PLAYED only and +1 is Field only.
  setBalance(v) {
    this.balance = Math.max(-1, Math.min(1, v));
    this._applyPlayRouting();
    return this.balance;
  }

  // the operator's master output level — the final body of the instrument,
  // independent of the engage ramp and of the visuals (post-analyser).
  setMasterLevel(v) {
    this.masterLevel = Math.max(0, Math.min(1, v));
    if (this.nodes)
      this.nodes.masterOut.gain.setTargetAtTime(this.masterLevel, this.ctx.currentTime, 0.08);
    return this.masterLevel;
  }

  // the STATE ENGINE's trim on the whole room — smoothed, so a per-second
  // bias never stair-steps. 1 = untouched; below 1 = softened.
  setAdaptiveGain(g) {
    this.adaptiveGain = Math.max(0.4, Math.min(1, g));
    if (this.nodes)
      this.nodes.adaptiveGain.gain.setTargetAtTime(this.adaptiveGain, this.ctx.currentTime, 0.4);
  }

  // the STATE ENGINE's slow hand on the aperture — an arousal reading eases the
  // lowpass shut, calm opens it. Multiplies the operator's cutoff, never
  // overwrites it, and coexists with the CYCLE's own step. 1 = released.
  setAdaptiveAperture(mul) {
    this.adaptiveCutoffMul = Math.max(0.45, Math.min(1, mul));
    if (this.nodes) this._applyFilter();
    return this.adaptiveCutoffMul;
  }

  // cold first: the shimmer (the AIGU top) never arrives at the threshold.
  // The field holds its dark low ground for `delay` seconds, and only then
  // does the airy register ease up over `ramp`. Used by the one-tap
  // experiences; the operator's own slider (setShimmer) stays immediate.
  bloomShimmer(target, delay = 5, ramp = 8) {
    this.shimmer = Math.min(1, Math.max(0, target));
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    const g = this.nodes.shimmerGain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);                                    // cold ground
    g.setTargetAtTime(this.shimmer * 0.085, t + delay, ramp / 3);
  }

  // global pitch — transposes the whole bank. Fractional semitones allowed,
  // so cents are real: the transpose reads to 1/100 of a semitone.
  setMasterTune(st) {
    const s = Math.max(-24, Math.min(24, st));
    const ratio = Math.pow(2, (s - this.masterTune) / 12);
    this.masterTune = s;
    this.voices.forEach((v, i) =>
      this.setVoice(i, { freq: Math.min(12000, Math.max(20, Math.round(v.freq * ratio * 100) / 100)) }));
  }

  // swap the room — the IR loads and lands without interrupting signal
  async setChamberIR(id) {
    this.chamberIR = id;
    if (!this.nodes) return;
    const buf = await getImpulse(this.ctx, id);
    if (this.chamberIR === id) this.nodes.convolver.buffer = buf;
  }

  // the operator-drawn spectrum: 16 partial amplitudes, 0..1
  setSculpt(partials) {
    this.sculpt = partials.slice(0, 16).map(v => Math.min(1, Math.max(0, v)));
    // a spectrum of nothing is not a wave — keep a whisper of fundamental
    if (Math.max(...this.sculpt) < 0.01) this.sculpt[0] = 0.01;
    if (!this.nodes) return;
    this._customWaves.sculpt = mkWave(this.ctx, this.sculpt);
    // anything currently speaking the sculpted wave re-learns it
    for (const [i, v] of this.voices.entries()) {
      if (v.wave === 'sculpt') {
        const n = this.nodes.voiceNodes[i];
        [...n.main, ...n.unison].forEach(o => this._applyWave(o, 'sculpt'));
      }
    }
    if (this.suiteWave === 'sculpt')
      for (const n of this.nodes.suiteNodes)
        [...n.main, ...n.unison].forEach(o => this._applyWave(o, 'sculpt'));
  }

  // ---- the studio door ----

  // ---- the field library: stacked ambient layers ----
  // Unlike the single BED, layers STACK — birds over water over wind over
  // the drone, each with its own hand, all through the whole chain.
  async ambienceAdd(id, url, level = 0.5) {
    if (!this.nodes) this._build();
    if (this._amb.has(id)) { this.ambienceSetLevel(id, level); return; }
    const entry = { src: null, gain: null, level, url, loading: true };
    this._amb.set(id, entry); // claim the slot before the fetch settles
    const res = await fetch(url);
    const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
    if (!this._amb.has(id)) return; // removed while loading
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain);
    gain.connect(this.nodes.ambGain);
    src.start();
    entry.src = src;
    entry.gain = gain;
    entry.loading = false;
    gain.gain.setTargetAtTime(entry.level * 0.7, this.ctx.currentTime, 1.2);
  }

  ambienceRemove(id) {
    const e = this._amb.get(id);
    this._amb.delete(id);
    if (!e || !e.gain) return;
    e.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5);
    const src = e.src;
    setTimeout(() => { try { src.stop(); } catch { /* gone */ } }, 2500);
  }

  ambienceSetLevel(id, v) {
    const e = this._amb.get(id);
    if (!e) return;
    e.level = Math.min(1, Math.max(0, v));
    if (e.gain)
      e.gain.gain.setTargetAtTime(e.level * 0.7, this.ctx.currentTime, 0.2);
  }

  ambienceClear() { for (const id of [...this._amb.keys()]) this.ambienceRemove(id); }

  ambienceList() {
    return [...this._amb.entries()].map(([id, e]) =>
      ({ id, url: e.url, level: e.level }));
  }

  // ---- PROPHET A/B + STRIKE: the real recording, matched to pitch ----
  async _loadPad(id) {
    if (this._padBufs.has(id)) return this._padBufs.get(id);
    const res = await fetch(`assets/bank/${id}.ogg`);
    const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
    this._padBufs.set(id, buf);
    return buf;
  }

  // A designed moment: swap the synthesised carrier for the actual Prophet-5
  // pad at the same pitch, so the ear can hold the difference the wavetable
  // cannot carry (chorus, drift, stereo). The pad is pitched by playbackRate
  // off the nearest register and the synth carrier ducks under it. Live only
  // — like TAPE, this never enters a saved recipe or the plate loop.
  async setProphetReal(on) {
    if (!this.nodes) this._build();
    this.prophetReal = !!on;
    const ctx = this.ctx, t = ctx.currentTime;
    if (on) {
      const f = this.voices[0].freq;
      const reg = nearestPad(PROPHET_PADS, f);
      const buf = await this._loadPad(reg.id);
      if (!this.prophetReal) return; // toggled off while the fetch settled
      if (this._prophetSrc) { try { this._prophetSrc.stop(); } catch { /* gone */ } }
      const src = ctx.createBufferSource();
      // Prophet I loops the WHOLE decoded buffer, Vorbis padding included.
      // That is a real defect (see `loopSecondsDeferred` in material.js) and it
      // is deliberately left in place: moments sealed under SM-01 2.3.0 were
      // recorded against this behaviour, and clamping loopEnd here would change
      // how existing material reproduces. It is corrected at the next engine
      // boundary, not before. New materials declare `loopSeconds` and clamp.
      src.buffer = buf; src.loop = true;
      src.playbackRate.value = f / reg.freq;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g); g.connect(this.nodes.bankGain);
      src.start();
      this._prophetSrc = src; this._prophetGain = g; this._prophetReg = reg;
      g.gain.setTargetAtTime(0.5, t, 0.6);
      // duck the synthesised carrier(s) — this is a swap, not a stack
      this.nodes.voiceNodes.forEach(n => n.gain.gain.setTargetAtTime(0, t, 0.4));
    } else {
      // restore the synthesised carrier(s) to their patched levels
      this.nodes.voiceNodes.forEach((n, i) => {
        const v = this.voices[i];
        n.gain.gain.setTargetAtTime(v.on ? v.level : 0, t, 0.4);
      });
      const g = this._prophetGain, s = this._prophetSrc;
      this._prophetGain = null; this._prophetSrc = null; this._prophetReg = null;
      if (g) g.gain.setTargetAtTime(0, t, 0.4);
      if (s) setTimeout(() => { try { s.stop(); } catch { /* gone */ } }, 1400);
    }
  }

  // a single real Prophet-5 note, struck at the carrier's pitch — a manual
  // gesture, never automatic, so activation stays silent (the onset law).
  async strike(freq = this.voices[0].freq, level = 0.6) {
    if (!this.nodes) this._build();
    const reg = nearestPad(PROPHET_STRIKES, freq);
    const buf = await this._loadPad(reg.id);
    const ctx = this.ctx, t = ctx.currentTime;
    const rate = freq / reg.freq;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = Math.min(1, Math.max(0, level));
    src.connect(g); g.connect(this.nodes.bankGain);
    src.start(t);
    src.stop(t + buf.duration / rate + 0.1);
  }

  // an AudioBuffer loops as a BED through the whole chain
  bedFromBuffer(buf, name = 'capture') {
    if (!this.nodes) this._build();
    if (this._bedSrc) { try { this._bedSrc.stop(); } catch { /* already gone */ } }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.nodes.bedGain);
    src.start();
    this._bedSrc = src;
    this.bedActive = true;
    this.bedName = name;
    this.nodes.bedGain.gain.setTargetAtTime(this.bedLevel * 0.8, this.ctx.currentTime, 0.4);
    return buf;
  }

  // a recording (file) loops as a BED
  async loadBed(arrayBuffer, name = 'bed') {
    if (!this.nodes) this._build();
    const buf = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    return this.bedFromBuffer(buf, name);
  }

  stopBed() {
    this.bedActive = false;
    this.bedName = null;
    if (!this.nodes) return;
    this.nodes.bedGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    const src = this._bedSrc;
    this._bedSrc = null;
    if (src) setTimeout(() => { try { src.stop(); } catch { /* fine */ } }, 1200);
  }

  setBedLevel(v) {
    this.bedLevel = Math.min(1, Math.max(0, v));
    if (this.nodes && this.bedActive)
      this.nodes.bedGain.gain.setTargetAtTime(this.bedLevel * 0.8, this.ctx.currentTime, 0.15);
  }

  // the live LINE IN — the studio enters the instrument. All browser
  // "helpfulness" (echo cancel, noise suppression, AGC) is refused:
  // this is a music signal, not a phone call. Headphones, or feedback.
  async openInput(deviceId) {
    if (this.inputOpen && (!deviceId || deviceId === this._inputDeviceId)) return;
    if (this._inputStream) this.closeInput();
    if (!this.nodes) this._build();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 2,
      },
    });
    this._inputStream = stream;
    this._inputDeviceId =
      stream.getAudioTracks()[0]?.getSettings?.().deviceId || deviceId || '';
    for (const track of stream.getTracks()) {
      track.addEventListener?.('ended', () => {
        if (this._inputStream === stream) this.closeInput();
      }, { once: true });
    }
    this._inputSrc = this.ctx.createMediaStreamSource(stream);
    this._inputSrc.connect(this.nodes.inputGain);
    // a private analyser on the RAW input — the meter reads what arrives,
    // independent of the INPUT fader
    this._inputAnalyser = this.ctx.createAnalyser();
    this._inputAnalyser.fftSize = 1024;
    this._inputSrc.connect(this._inputAnalyser);
    this.inputOpen = true;
    this.nodes.inputGain.gain.setTargetAtTime(this.inputLevel, this.ctx.currentTime, 0.3);
  }

  async listInputDevices() {
    if (!this.inputOpen) throw new Error('Input permission is required before listing devices.');
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter(device => device.kind === 'audioinput');
  }

  closeInput() {
    this.inputOpen = false;
    if (this.nodes)
      this.nodes.inputGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    if (this._inputSrc) { try { this._inputSrc.disconnect(); } catch { /* fine */ } }
    if (this._inputStream) this._inputStream.getTracks().forEach(t => t.stop());
    this._inputSrc = null;
    this._inputStream = null;
    this._inputDeviceId = '';
    this._inputAnalyser = null;
  }

  // the input meter — RMS of the raw incoming signal, 0..~1. Silent when
  // the line is closed (the meter never lies about signal that isn't there)
  inputMeter() {
    const a = this._inputAnalyser;
    if (!a) return 0;
    const buf = this._inMeterBuf || (this._inMeterBuf = new Float32Array(a.fftSize));
    a.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  // CAPTURE — record a few seconds of the raw input into a buffer the
  // studio door can turn into a wave, a room, or a bed. No file, no round
  // trip; lossless PCM, so AS WAVE reads a clean timbre. Opens the line
  // if it isn't already.
  async captureInput(seconds = 3) {
    if (!this.inputOpen) await this.openInput();
    const ctx = this.ctx, sr = ctx.sampleRate, chans = 2;
    const need = Math.ceil(seconds * sr);
    const proc = ctx.createScriptProcessor(4096, chans, chans);
    const mute = ctx.createGain(); mute.gain.value = 0; // a sink, silent
    const grabbed = [[], []];
    let n = 0;
    const buf = await new Promise(resolve => {
      proc.onaudioprocess = e => {
        for (let c = 0; c < chans; c++)
          grabbed[c].push(e.inputBuffer.getChannelData(c).slice());
        n += e.inputBuffer.length;
        if (n >= need) {
          proc.onaudioprocess = null;
          const out = ctx.createBuffer(chans, n, sr);
          for (let c = 0; c < chans; c++) {
            const d = out.getChannelData(c);
            let off = 0;
            for (const blk of grabbed[c]) { d.set(blk, off); off += blk.length; }
          }
          resolve(out);
        }
      };
      this._inputSrc.connect(proc);
      proc.connect(mute); mute.connect(ctx.destination);
    });
    try { this._inputSrc.disconnect(proc); } catch { /* fine */ }
    try { proc.disconnect(); mute.disconnect(); } catch { /* fine */ }
    this._lastCapture = buf;
    return buf;
  }

  // ---- the live tape: record the take itself, straight to PCM ----
  // taps the limiter output (what actually leaves the instrument) and
  // accumulates raw samples, so the take exports as WAV like the mix and
  // stems — one honest format, no lossy webm.
  startTape() {
    if (!this.nodes) this._build();
    if (this._tape) return false;
    const ctx = this.ctx, chans = 2;
    const proc = ctx.createScriptProcessor(4096, chans, chans);
    const mute = ctx.createGain(); mute.gain.value = 0; // a silent sink, only to pull the node
    const grabbed = [[], []];
    proc.onaudioprocess = e => {
      for (let c = 0; c < chans; c++)
        grabbed[c].push(e.inputBuffer.getChannelData(c).slice());
    };
    this.nodes.limiter.connect(proc);
    proc.connect(mute); mute.connect(ctx.destination);
    this._tape = { proc, mute, grabbed, chans, sr: ctx.sampleRate };
    return true;
  }

  get taping() { return !!this._tape; }

  // stop and assemble the take into one AudioBuffer (null if nothing caught)
  stopTape() {
    const t = this._tape;
    this._tape = null;
    if (!t) return null;
    t.proc.onaudioprocess = null;
    try { this.nodes.limiter.disconnect(t.proc); } catch { /* fine */ }
    try { t.proc.disconnect(); t.mute.disconnect(); } catch { /* fine */ }
    let n = 0;
    for (const blk of t.grabbed[0]) n += blk.length;
    if (!n) return null;
    const out = this.ctx.createBuffer(t.chans, n, t.sr);
    for (let c = 0; c < t.chans; c++) {
      const d = out.getChannelData(c);
      let off = 0;
      for (const blk of t.grabbed[c]) { d.set(blk, off); off += blk.length; }
    }
    return out;
  }

  // ---- the LOOPER: record one layer, another, another — stack them ----
  // Live layering, not a timeline editor (the capture-never-edit law holds).
  // It reuses the TAPE capture idea (a ScriptProcessor → PCM), but taps the
  // LIVE bus: the next capture therefore hears only the live instrument, never
  // the layers already running, so layers stay independent instead of
  // cumulatively re-recording each other. The banked loop returns on freezeBus
  // and rejoins master, so engage/standby, the analyser, OUTPUT and the limiter
  // govern frozen audio exactly as they govern the live field.
  // Runs parallel to TAPE state so the two never fight over the tape head.

  // FREE (default) preserves the original law exactly: start and stop on the
  // press, each layer keeps its own captured length, and layers drift against
  // one another — that drift is the character.
  //
  // LOCK makes the cycle musical, and never by rounding a finished take. The
  // first press ARMS: recording begins on the next bar line. The second press
  // asks to stop on the next bar line. The first locked layer establishes an
  // N-whole-bar cycle; every later layer starts on that same cycle phase and
  // captures exactly one cycle. One global mode — no per-layer quantisation.
  setFreezeMode(mode, barLen = null) {
    const next = mode === 'lock' ? 'lock' : 'free';
    if (next === 'lock' && this.freezeTapeSemitones !== 0)
      this._setFreezeTapeSemitones(0);
    this.freezeMode = next;
    if (barLen > 0) this._barLen = barLen;
    return this.freezeMode;
  }

  // the cycle in whole bars, once a locked layer has defined it (else null)
  get freezeCycleBars() {
    if (!this._cycleLen || !this._barLen) return null;
    return Math.max(1, Math.round(this._cycleLen / this._barLen));
  }
  get freezeArmed() { return !!(this._loopRec && this._loopRec.startAt > this.ctx.currentTime); }
  get freezePendingStop() { return !!(this._loopRec && this._loopRec.stopAt != null); }

  // one button: arm a capture, or ask the one in progress to close.
  looperArm(barLen = null) {
    if (barLen > 0) this._barLen = barLen;
    const lock = this.freezeMode === 'lock' && this._barLen > 0;
    if (this._loopRec) {
      if (!lock) return this._loopStop();
      const rec = this._loopRec;
      if (rec.stopAt == null) {
        const now = this.ctx.currentTime;
        const bars = Math.max(1, Math.ceil((now - rec.startAt) / this._barLen));
        rec.stopAt = rec.startAt + bars * this._barLen;
        this._changed();
      }
      return this._loops.length;
    }
    this._loopStart(lock, { source: 'mix' });
    this._changed();
    return this._loops.length;
  }

  // Deterministic performance capture: one press declares the entire window.
  // It is still an ordinary frozen layer; only its source and stop law differ.
  looperArmPlayed(barLen, bars, startDelay = barLen) {
    if (!(barLen > 0) || ![4, 8].includes(bars) || this._loopRec) return false;
    this._barLen = barLen;
    const started = this._loopStart(false, {
      source: 'played', fixedBars: bars, startDelay: Math.max(0, startDelay),
    });
    this._changed();
    return started;
  }

  _loopStart(lock = false, {
    source = 'mix', fixedBars = null, startDelay = null,
  } = {}) {
    if (!this.nodes) this._build();
    if (this._loopRec) return false;
    const ctx = this.ctx, chans = 2;
    const now = ctx.currentTime;
    let startAt = now, stopAt = null;
    const fixed = [4, 8].includes(fixedBars) && this._barLen > 0;
    if (fixed) {
      startAt = now + (startDelay ?? this._barLen);
      stopAt = startAt + fixedBars * this._barLen;
    } else if (lock) {
      if (this._cycleLen && this._cycleOrigin != null) {
        const k = Math.ceil((now - this._cycleOrigin) / this._cycleLen);
        startAt = this._cycleOrigin + Math.max(0, k) * this._cycleLen;
        stopAt = startAt + this._cycleLen;
      } else {
        startAt = now + this._barLen;
      }
    }
    const tap = source === 'played' ? this.nodes.playGain : this.nodes.liveBus;
    if (!tap) return false;
    const proc = ctx.createScriptProcessor(4096, chans, chans);
    const mute = ctx.createGain(); mute.gain.value = 0;
    const grabbed = [[], []];
    const rec = {
      proc, mute, tap, source, fixedBars, grabbed, chans, sr: ctx.sampleRate,
      tapStart: now, startAt, stopAt, lock, quantized: lock || fixed,
    };
    proc.onaudioprocess = e => {
      for (let c = 0; c < chans; c++)
        grabbed[c].push(e.inputBuffer.getChannelData(c).slice());
      if (rec.stopAt != null && ctx.currentTime >= rec.stopAt) this._loopStop();
    };
    tap.connect(proc);
    proc.connect(mute); mute.connect(ctx.destination);
    this._loopRec = rec;
    this._applyPlayRouting();
    return true;
  }

  _loopStop() {
    const rec = this._loopRec;
    this._loopRec = null;
    if (!rec) return this._loops.length;
    rec.proc.onaudioprocess = null;
    try { rec.tap.disconnect(rec.proc); } catch { /* fine */ }
    try { rec.proc.disconnect(); rec.mute.disconnect(); } catch { /* fine */ }
    let samples = 0;
    for (const block of rec.grabbed[0]) samples += block.length;
    if (!samples) {
      this._applyPlayRouting();
      this._changed();
      return this._loops.length;
    }
    const ctx = this.ctx;
    let from = 0, to = samples;
    if (rec.quantized) {
      from = Math.max(0, Math.round((rec.startAt - rec.tapStart) * rec.sr));
      const end = rec.stopAt != null
        ? Math.round((rec.stopAt - rec.tapStart) * rec.sr) : samples;
      to = Math.min(samples, end);
    }
    const length = to - from;
    if (length <= 0) {
      this._applyPlayRouting();
      this._changed();
      return this._loops.length;
    }
    const buf = ctx.createBuffer(rec.chans, length, rec.sr);
    for (let c = 0; c < rec.chans; c++) {
      const data = buf.getChannelData(c);
      let offset = 0, written = 0;
      for (const block of rec.grabbed[c]) {
        const begin = Math.max(from, offset);
        const finish = Math.min(to, offset + block.length);
        if (finish > begin) {
          data.set(block.subarray(begin - offset, finish - offset), written);
          written += finish - begin;
        }
        offset += block.length;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const rate = Math.pow(2, this.freezeTapeSemitones / 12);
    if (src.playbackRate) src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    src.connect(gain);
    gain.connect(this.nodes.freezeBus);

    let startedAt = ctx.currentTime;
    if (rec.lock) {
      if (!this._cycleLen) {
        this._cycleLen = buf.duration;
        this._cycleOrigin = rec.startAt;
      }
      const k = Math.ceil((ctx.currentTime - this._cycleOrigin) / this._cycleLen);
      startedAt = this._cycleOrigin + Math.max(0, k) * this._cycleLen;
      src.start(startedAt);
    } else if (rec.fixedBars) {
      startedAt = rec.stopAt;
      const late = Math.max(0, ctx.currentTime - startedAt);
      src.start(ctx.currentTime, buf.duration ? (late * rate) % buf.duration : 0);
    } else {
      src.start();
    }
    this._loops.push({
      src, gain, buffer: buf, startedAt, duration: buf.duration, rate,
      source: rec.source, bars: rec.fixedBars,
    });
    this._applyPlayRouting();
    this._changed();
    return this._loops.length;
  }

  // the UI listens here, because a locked capture closes itself on a bar line
  // rather than on a press
  _changed() { try { this.onLooperChange?.(); } catch { /* the hook is advisory */ } }

  // stop every layer and abandon any capture in progress
  looperClear() {
    for (const l of this._loops) {
      try { l.src.stop(); } catch { /* already stopped */ }
      try { l.src.disconnect(); l.gain.disconnect(); } catch { /* fine */ }
    }
    this._loops = [];
    const r = this._loopRec;
    this._loopRec = null;
    if (r) {
      r.proc.onaudioprocess = null;
      try { r.tap.disconnect(r.proc); } catch { /* fine */ }
      try { r.proc.disconnect(); r.mute.disconnect(); } catch { /* fine */ }
    }
    // an empty stack has no cycle — the next locked layer defines a fresh one
    this._cycleLen = null;
    this._cycleOrigin = null;
    this._applyPlayRouting();
    this._changed();
  }

  // release only the most recent layer — the performer's undo
  looperUndo() {
    const l = this._loops.pop();
    if (!l) return 0;
    try { l.src.stop(); } catch { /* already stopped */ }
    try { l.src.disconnect(); l.gain.disconnect(); } catch { /* fine */ }
    if (!this._loops.length) { this._cycleLen = null; this._cycleOrigin = null; }
    this._applyPlayRouting();
    this._changed();
    return this._loops.length;
  }

  // one global level for every frozen layer (no per-layer mixer, by design)
  setFreezeLevel(v) {
    this.freezeLevel = Math.max(0, Math.min(1.5, v));
    if (this.nodes)
      this.nodes.freezeBus.gain.setTargetAtTime(this.freezeLevel, this.ctx.currentTime, 0.05);
    return this.freezeLevel;
  }

  get freezeTapeRate() {
    return Math.pow(2, this.freezeTapeSemitones / 12);
  }

  setFreezeTapeSemitones(semitones) {
    if (this.freezeMode === 'lock') {
      return {
        ok: false, semitones: this.freezeTapeSemitones,
        reason: 'AVAILABLE IN FREE - LOCK HOLDS TIME',
      };
    }
    this._setFreezeTapeSemitones(semitones);
    return { ok: true, semitones: this.freezeTapeSemitones, reason: null };
  }

  _setFreezeTapeSemitones(semitones) {
    const next = Math.max(-12, Math.min(12, Math.round(Number(semitones) || 0)));
    if (next === this.freezeTapeSemitones) return next;
    const now = this.ctx?.currentTime ?? 0;
    const rate = Math.pow(2, next / 12);
    if (this.ctx && this.nodes) {
      for (const layer of this._loops) {
        const oldRate = layer.rate || 1;
        const oldDuration = layer.duration / oldRate;
        const rawPhase = oldDuration > 0 ? (now - layer.startedAt) / oldDuration : 0;
        const phase = ((rawPhase % 1) + 1) % 1;
        try { layer.src.stop(); } catch { /* already stopped */ }
        try { layer.src.disconnect(); } catch { /* fine */ }
        const src = this.ctx.createBufferSource();
        src.buffer = layer.buffer;
        src.loop = true;
        if (src.playbackRate) src.playbackRate.value = rate;
        src.connect(layer.gain);
        src.start(now, phase * layer.duration);
        layer.src = src;
        layer.rate = rate;
        layer.startedAt = now - phase * (layer.duration / rate);
      }
    }
    this.freezeTapeSemitones = next;
    this._changed();
    return next;
  }

  // what the CAPTURE block draws: each layer's length and where it currently
  // sits in its own cycle (0..1). Duration and phase are the performance facts.
  looperLayers() {
    const now = this.ctx ? this.ctx.currentTime : 0;
    return this._loops.map(l => {
      const duration = l.duration / (l.rate || 1);
      const raw = duration > 0 ? (now - l.startedAt) / duration : 0;
      return {
        duration,
        phase: ((raw % 1) + 1) % 1,
        rate: l.rate || 1,
      };
    });
  }

  get looperRecording() { return !!this._loopRec; }
  get looperCaptureSource() { return this._loopRec?.source ?? null; }
  get looperCount() { return this._loops.length; }

  setInputLevel(v) {
    this.inputLevel = Math.min(1.5, Math.max(0, v));
    if (this.nodes && this.inputOpen)
      this.nodes.inputGain.gain.setTargetAtTime(this.inputLevel, this.ctx.currentTime, 0.1);
  }

  // a buffer's harmonic fingerprint becomes the SCP wave — the synth's
  // timbre, live at any pitch; the sample itself never plays
  waveFromBuffer(buf) {
    if (!this.nodes) this._build();
    const res = extractPartials(buf, 16);
    if (!res) return null;
    this.setSculpt(res.partials);
    return res; // { partials, freq } — the caller may tune to freq
  }

  // a recording (file) → the SCP wave
  async waveFromRecording(arrayBuffer) {
    if (!this.nodes) this._build();
    const buf = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    return this.waveFromBuffer(buf);
  }

  // a buffer becomes the room itself
  chamberFromBuffer(buf) {
    if (!this.nodes) this._build();
    this.nodes.convolver.buffer = shapeImpulse(this.ctx, buf);
    this.chamberIR = 'custom';
  }

  // a recording (file) → the chamber impulse
  async chamberFromRecording(arrayBuffer) {
    if (!this.nodes) this._build();
    const buf = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    this.chamberFromBuffer(buf);
  }

  // ---- PLAYED: one note engine for keyboard, MIDI and named actions ----

  setPlayedInstrument(id) {
    const synth = { sine: 'sine', triangle: 'triangle', sawtooth: 'sawtooth', square: 'square' };
    if (!synth[id] && !MATERIALS[id])
      throw new Error('unknown played instrument: ' + id);
    this.releasePlayedVoices();
    this._playedGeneration++;
    this.playedInstrument = id;
    return id;
  }

  setPlayMode(mode) {
    if (!['solo', 'field', 'chords'].includes(mode))
      throw new Error('unknown play mode: ' + mode);
    this.playMode = mode;
    this._applyPlayRouting();
    return mode;
  }

  _applyPlayRouting(immediate = false) {
    if (!this.nodes) return;
    const frozenOnly = this.freezeMonitor === 'frozen';
    const capturing = !!this._loopRec;
    const playedCapture = capturing && this._loopRec.source === 'played';
    const fieldBalance = this.balance < 0 ? 1 + this.balance : 1;
    const playedBalance = this.balance > 0 ? 1 - this.balance : 1;
    const fieldTarget = this.playMode === 'field'
      && !(frozenOnly && playedCapture) ? fieldBalance : 0;
    const playedTarget = this.playLevel * playedBalance;
    const liveTarget = !frozenOnly || this._loops.length === 0 || capturing ? 1 : 0;
    const t = this.ctx.currentTime;
    const set = (node, target) => {
      if (!node?.gain) return;
      node.gain.cancelScheduledValues?.(t);
      if (immediate) node.gain.setValueAtTime?.(target, t);
      else node.gain.setTargetAtTime(target, t, 0.04);
    };
    set(this.nodes.fieldGate, fieldTarget);
    set(this.nodes.shimmerGate, fieldTarget);
    set(this.nodes.playGain, playedTarget);
    set(this.nodes.liveBus, liveTarget);
  }

  setFreezeMonitor(mode) {
    if (!['over', 'frozen'].includes(mode))
      throw new Error('unknown freeze monitor: ' + mode);
    this.freezeMonitor = mode;
    this._applyPlayRouting();
    return mode;
  }

  _playedRelease(id, voice, tau = 0.12) {
    if (!voice || voice.released) return;
    voice.released = true;
    const t = this.ctx.currentTime;
    voice.gain?.gain?.cancelScheduledValues(t);
    voice.gain?.gain?.setTargetAtTime(0, t, tau);
    const sources = voice.sources || voice.oscs || [];
    for (const source of sources) {
      try { source.stop(t + Math.max(0.3, tau * 8)); } catch { /* already ended */ }
    }
    if (this._playedVoices.get(id) === voice) this._playedVoices.delete(id);
  }

  playedNoteOn(id, note, velocity = 0.8) {
    if (!this.nodes) return false;
    this.playedNoteOff(id);
    const freq = 440 * Math.pow(2, (note - 69) / 12);
    const wave = { sine: 'sine', triangle: 'triangle', sawtooth: 'sawtooth', square: 'square' }[this.playedInstrument];
    if (wave) {
      const ctx = this.ctx, t = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.22 * velocity * waveMakeup(wave), t + 0.02);
      gain.connect(this.nodes.playGain);
      const sources = [0, this.detune, -this.detune].map((det, i) => {
        const osc = ctx.createOscillator();
        this._applyWave(osc, wave);
        osc.frequency.value = freq;
        osc.detune.value = det;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = i === 0 ? 1 : 0.35;
        osc.connect(voiceGain);
        voiceGain.connect(gain);
        osc.start(t);
        return osc;
      });
      this._playedVoices.set(id, { kind: 'synth', sources, gain, freq, released: false });
      return true;
    }
    this._startMaterialVoice(id, this.playedInstrument, freq, velocity, this._playedGeneration);
    return true;
  }

  async _startMaterialVoice(id, materialId, freq, velocity, generation) {
    const pending = { kind: 'pending', freq, released: false, cancelled: false };
    this._playedVoices.set(id, pending);
    try {
      const spec = resolve(materialId, freq);
      const material = MATERIALS[materialId];
      const buf = await this._loadPad(spec.anchor);
      if (pending.cancelled || generation !== this._playedGeneration
          || this._playedVoices.get(id) !== pending) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = spec.rate;
      if (spec.loop) {
        src.loop = true;
        const loopSeconds = spec.loopSeconds || material.loopSecondsDeferred || 0;
        if (loopSeconds) src.loopEnd = Math.min(loopSeconds, buf.duration);
      }
      const gain = ctx.createGain();
      const level = (material.kind === 'struck' ? 0.62 : 0.34)
        * velocity * trimGain(spec.trimDb);
      // A piano's recorded onset is the attack. Pads take a short anti-click
      // ramp, but struck Materials are never faded in.
      if (material.kind === 'struck') gain.gain.setValueAtTime(level, t);
      else {
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(level, t + 0.035);
      }
      src.connect(gain);
      gain.connect(this.nodes.playGain);
      const voice = {
        kind: material.kind, material: materialId, sources: [src], gain, freq,
        released: false,
      };
      this._playedVoices.set(id, voice);
      src.onended = () => {
        if (this._playedVoices.get(id) === voice) this._playedVoices.delete(id);
      };
      src.start(t);
      if (!spec.loop) src.stop(t + buf.duration / spec.rate + 0.1);
    } catch (error) {
      if (this._playedVoices.get(id) === pending) this._playedVoices.delete(id);
      console.error('PLAYED material failed', materialId, error);
    }
  }

  playedNoteOff(id) {
    const voice = this._playedVoices.get(id);
    if (!voice) return false;
    if (voice.kind === 'pending') {
      voice.cancelled = true;
      this._playedVoices.delete(id);
      return true;
    }
    this._playedRelease(id, voice, voice.kind === 'struck' ? 0.35 : 0.16);
    return true;
  }

  releasePlayedVoices() {
    for (const id of [...this._playedVoices.keys()]) this.playedNoteOff(id);
  }

  // Compatibility for callers outside the main controller.
  midiNoteOn(note, velocity = 0.8) {
    return this.playedNoteOn('legacy:' + note, note, velocity);
  }

  midiNoteOff(note) {
    return this.playedNoteOff('legacy:' + note);
  }

  midiFreqs() {
    return [...this._playedVoices.values()].map(v => v.freq).filter(Number.isFinite);
  }

  _applyFilter() {
    // the aperture follows breath: inhale opens, exhale settles —
    // and the CYCLE may press it shut for a step
    // base × breath aperture × the CYCLE's step × the STATE ENGINE's slow hand
    const f = this.cutoff * (APERTURE.floor + APERTURE.span * this._breathValue)
      * this.perf.cutoffMul * this.adaptiveCutoffMul;
    this.nodes.filter.frequency.setTargetAtTime(Math.max(80, f), this.ctx.currentTime,
      this.perf.cutoffMul < 1 ? 0.06 : 0.25);
  }

  // ---- performance modulation: the CYCLE's hand on the instrument ----
  // Everything is RELATIVE to the operator's base settings and fully
  // released when the loop stops. null → release to base.
  applyPerf(p, stepDur = 0.25) {
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    if (!p) {
      this.perf = { cutoffMul: 1 };
      this._applyFilter();
      this.nodes.sum.gain.cancelScheduledValues(t);
      this.nodes.sum.gain.setTargetAtTime(1, t, 0.05);
      this.nodes.echoGain.gain.setTargetAtTime(this.echo, t, 0.1);
      this.nodes.chamberGain.gain.setTargetAtTime(wetGain(this.chamber), t, 0.1);
      this.nodes.shimmerGain.gain.setTargetAtTime(this.shimmer * 0.085, t, 0.2);
      if (this._lastPerfDrive !== null) {
        this.nodes.shaper.curve = softClipCurve(this.drive);
        this._lastPerfDrive = null;
      }
      return;
    }
    // stutter: a dip at the step's head that recovers before its end
    const g = this.nodes.sum.gain;
    g.cancelScheduledValues(t);
    if (p.gateDip > 0.01) {
      g.setValueAtTime(Math.max(0.06, 1 - p.gateDip * 0.94), t);
      g.setTargetAtTime(1, t + stepDur * 0.35, 0.04);
    } else {
      g.setTargetAtTime(1, t, 0.04);
    }
    this.perf.cutoffMul = p.cutoffMul;
    this._applyFilter();
    this.nodes.echoGain.gain.setTargetAtTime(
      Math.min(0.6, this.echo + p.echoAdd), t, 0.06);
    this.nodes.chamberGain.gain.setTargetAtTime(
      wetGain(Math.min(1, this.chamber + p.chamberAdd)), t, 0.08);
    this.nodes.shimmerGain.gain.setTargetAtTime(
      Math.min(1, this.shimmer + p.shimmerAdd) * 0.085, t, 0.1);
    const d = Math.min(2.5, this.drive + p.driveDelta);
    if (this._lastPerfDrive === null || Math.abs(d - this._lastPerfDrive) > 0.02) {
      this.nodes.shaper.curve = softClipCurve(d);
      this._lastPerfDrive = d;
    }
  }

  // breath coupling: gain swell ±2 dB, air on the inhale, aperture opens
  setBreath(value01) {
    this._breathValue = value01;
    if (!this.nodes) return;
    const t = this.ctx.currentTime;
    const g = 0.79 + value01 * 0.47;
    this.nodes.breathGain.gain.setTargetAtTime(g, t, 0.2);
    this.nodes.noiseGain.gain.setTargetAtTime(
      (0.002 + 0.012 * value01) * this.stems.air, t, 0.3);
    this._applyFilter();
  }

  // per-frame: smoothed RMS amplitude 0..1
  update() {
    if (!this.nodes) { this.amp += (0 - this.amp) * 0.05; return; }
    const a = this.nodes.analyser;
    a.getFloatTimeDomainData(this._timeData);
    let sum = 0;
    for (let i = 0; i < this._timeData.length; i += 4) {
      const s = this._timeData[i];
      sum += s * s;
    }
    const rms = Math.sqrt(sum / (this._timeData.length / 4));
    const target = Math.min(1, rms * 1.8);
    this.amp += (target - this.amp) * 0.08;
  }

  getWaveform() {
    if (!this.nodes) return null;
    this.nodes.analyser.getFloatTimeDomainData(this._timeData);
    return this._timeData;
  }

  getSpectrum() {
    if (!this.nodes) return null;
    this.nodes.analyser.getByteFrequencyData(this._freqData);
    return this._freqData;
  }

  activeVoices() {
    return this.voices.filter(v => v.on);
  }

  // what the lenses observe: the manual bank (ducked when a suite
  // sounds) plus the live chord — everything that reaches the air
  visualVoices() {
    const duck = this.suiteActive ? 0.3 : 1;
    const bank = this.voices
      .filter(v => v.on)
      .map(v => ({ on: true, freq: v.freq, wave: v.wave, level: v.level * duck }));
    const suite = this.suiteFreqs.map((f, i) => ({
      on: true, freq: f, wave: this.suiteWave, level: SUITE_LEVELS[i] * 2,
    }));
    const midi = this.midiFreqs().map(f => ({
      on: true, freq: f, wave: this.suiteWave, level: 0.3,
    }));
    return [...bank, ...suite, ...midi];
  }

  // ratio simplicity between the two loudest active voices
  coherence() {
    const act = this.activeVoices();
    if (act.length < 2) return { ratio: null, coherence: null };
    const [a, b] = act.slice(0, 2);
    const r = Math.max(a.freq, b.freq) / Math.min(a.freq, b.freq);
    let best = { p: 1, q: 1, err: Infinity };
    for (let q = 1; q <= 8; q++) {
      const p = Math.round(r * q);
      if (p < 1 || p > 16) continue;
      const err = Math.abs(r - p / q) / r;
      if (err < best.err) best = { p, q, err };
    }
    const coherence = Math.max(0, 1 - best.err * 40);
    return { ratio: `${best.p}:${best.q}`, coherence };
  }
}

// tanh soft saturation — SoundIP's soft_clip(), as a WaveShaper curve
export function softClipCurve(drive, n = 1024) {
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

// a PeriodicWave from a partial-amplitude list (index 0 = fundamental)
function mkWave(ctx, partials) {
  const n = partials.length + 1;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  partials.forEach((a, i) => { imag[i + 1] = a; });
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}
