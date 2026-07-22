import { COPPER_COAST, compileRoom, defaultHandleValues, normaliseRoom } from './room.js';

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const now = ctx => ctx.currentTime;
const target = (param, value, ctx, speed = 0.08) => {
  param.cancelScheduledValues(now(ctx));
  param.setTargetAtTime(value, now(ctx), speed);
};

// Four-line orthogonal feedback matrix. The delay in every branch breaks the
// cycle; coefficients are normalised so the authored feedback remains stable.
const HADAMARD = [
  [1, 1, 1, 1],
  [1, -1, 1, -1],
  [1, 1, -1, -1],
  [1, -1, -1, 1],
];

export class MoodAudio {
  constructor(room = COPPER_COAST) {
    this.room = normaliseRoom(room);
    this.handles = defaultHandleValues(this.room);
    this.route = 'place';
    this.bedEnabled = this.room.bed.enabled;
    this.engaged = false;
    this.ctx = null;
    this.nodes = null;
    this._bedSource = null;
    this._bedBuffer = null;
    this._materialSource = null;
    this._materialStream = null;
    this._materialBytes = null;
    this.materialName = null;
    this.bedError = null;
    this._meterBuf = null;
    this._specBuf = null;
    this.masterLevel = 0.82;   // the room's overall body — the master fader
  }

  // the master: overall room level, live while engaged
  setMaster(v) {
    this.masterLevel = Math.max(0, Math.min(1, Number(v)));
    if (this.nodes && this.engaged)
      target(this.nodes.master.gain, this.masterLevel, this.ctx, 0.1);
    return this.masterLevel;
  }

  // never ask a filter to sit above Nyquist — on a 22.05 kHz context a 16 kHz
  // damping cutoff would be out of range and rob the FDN of its HF loss
  _safeHz(hz) { return Math.min(hz, (this.ctx?.sampleRate || 48000) * 0.5 - 500); }

  get blueprint() { return compileRoom(this.room, this.handles); }

  async engage() {
    if (!this.nodes) this._build();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.engaged = true;
    target(this.nodes.master.gain, this.masterLevel, this.ctx, 0.18);
    // The bed is atmosphere, not the room — a missing or unreadable asset must
    // never fail engage() and strand the graph (nodes torn down, controls inert
    // — the dead-page bug). The room still sounds; the bed simply stays silent
    // and can be retried. _bedSource is left null so setBed can try again.
    if (this.bedEnabled && !this._bedSource) {
      try { await this._loadAuthoredBed(); this.bedError = null; }
      catch (error) { this.bedError = error?.message || 'the bed could not be opened'; }
    }
  }

  // Leaving is a settling, not a cut. A long release lets the FDN tail ring
  // out so the room keeps sounding as it fades — the feeling of continuation.
  // The return path passes a shorter release so the page can turn without a
  // hard chop of the context mid-tail.
  disengage(release = 0.9) {
    if (!this.nodes) return;
    this.engaged = false;
    target(this.nodes.master.gain, 0, this.ctx, release);
  }

  _build() {
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContext) throw new Error('Web Audio is unavailable.');
    const ctx = new AudioContext();
    const blueprint = this.blueprint;
    const master = ctx.createGain();
    master.gain.value = 0;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.82;
    // A true safety limiter, not a gentle glue compressor: dry + wet + bed all
    // sum into master, and a hot dropped file could otherwise pass peaks and
    // clip the DAC. Hard knee, fast attack, high ratio, ceiling just under 0.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.18;
    master.connect(analyser).connect(limiter).connect(ctx.destination);

    const sourceBus = ctx.createGain();
    sourceBus.gain.value = 0.92;
    const placeGain = ctx.createGain();
    const ringGain = ctx.createGain();
    sourceBus.connect(placeGain);
    sourceBus.connect(ringGain);

    const spaceInput = ctx.createGain();
    placeGain.connect(spaceInput);
    const bodySum = ctx.createGain();
    bodySum.gain.value = blueprint.body.mix / Math.sqrt(blueprint.body.modes.length);
    bodySum.connect(spaceInput);
    const body = blueprint.body.modes.map(mode => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = mode.frequency;
      filter.Q.value = mode.q;
      const gain = ctx.createGain();
      gain.gain.value = mode.gain;
      ringGain.connect(filter).connect(gain).connect(bodySum);
      return { filter, gain };
    });

    const dryGain = ctx.createGain();
    dryGain.gain.value = blueprint.space.dry;
    spaceInput.connect(dryGain).connect(master);
    const preDelay = ctx.createDelay(0.25);
    preDelay.delayTime.value = blueprint.space.preDelayMs / 1000;
    spaceInput.connect(preDelay);
    const wetSum = ctx.createGain();
    wetSum.gain.value = blueprint.space.wet / 2;
    const wetPan = ctx.createStereoPanner();
    wetSum.connect(wetPan).connect(master);

    const delays = blueprint.space.delaysMs.map((delayMs, index) => {
      const delay = ctx.createDelay(0.25);
      delay.delayTime.value = delayMs / 1000;
      const damping = ctx.createBiquadFilter();
      damping.type = 'lowpass';
      damping.frequency.value = this._safeHz(blueprint.space.dampingHz);
      damping.Q.value = 0.28;
      const pan = ctx.createStereoPanner();
      pan.pan.value = [-0.82, 0.68, -0.34, 0.88][index] * blueprint.spatial.width;
      preDelay.connect(delay).connect(damping).connect(pan).connect(wetSum);
      return { delay, damping, pan };
    });

    // Cross-feed every delayed branch into all four inputs. This is the SPACE:
    // diffuse air made from delay and feedback, never a convolution IR.
    delays.forEach((from, row) => {
      delays.forEach((to, column) => {
        const feedback = ctx.createGain();
        feedback.gain.value = HADAMARD[row][column] * blueprint.space.feedback * 0.49;
        from.damping.connect(feedback).connect(to.delay);
      });
    });

    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = blueprint.bed.filterHz;
    const bedPan = ctx.createStereoPanner();
    const bedGain = ctx.createGain();
    bedGain.gain.value = this.bedEnabled ? blueprint.bed.gain : 0;
    bedFilter.connect(bedPan).connect(bedGain).connect(master);

    // These oscillators are control clocks only: they never enter the audio
    // graph. MOOD has no sounding synth or mandatory drone.
    const motion = ctx.createOscillator();
    motion.type = 'sine';
    motion.frequency.value = blueprint.spatial.motionHz;
    const wetMotion = ctx.createGain();
    wetMotion.gain.value = blueprint.spatial.motionDepth * 0.34;
    const bedMotion = ctx.createGain();
    bedMotion.gain.value = blueprint.spatial.motionDepth * 0.72;
    motion.connect(wetMotion).connect(wetPan.pan);
    motion.connect(bedMotion).connect(bedPan.pan);
    motion.start(0);

    this.ctx = ctx;
    this.nodes = {
      master, analyser, limiter, sourceBus, placeGain, ringGain, bodySum, body,
      spaceInput, dryGain, preDelay, wetSum, wetPan, delays,
      bedFilter, bedPan, bedGain, motion, wetMotion, bedMotion,
    };
    this.setRoute(this.route, true);
  }

  setRoute(route, immediate = false) {
    if (!['place', 'ring'].includes(route)) throw new Error(`Unknown room route: ${route}`);
    this.route = route;
    if (!this.nodes) return;
    const speed = immediate ? 0.002 : 0.08;
    target(this.nodes.placeGain.gain, route === 'place' ? 1 : 0, this.ctx, speed);
    target(this.nodes.ringGain.gain, route === 'ring' ? 1 : 0, this.ctx, speed);
  }

  setHandle(id, value) {
    const handle = this.room.handles.find(item => item.id === id);
    if (!handle) throw new Error(`The room does not expose ${id}.`);
    this.handles[id] = clamp(Number(value), handle.min, handle.max);
    if (!this.nodes) return this.handles[id];
    const blueprint = this.blueprint;
    blueprint.body.modes.forEach((mode, index) => {
      const node = this.nodes.body[index];
      target(node.filter.frequency, mode.frequency, this.ctx);
      target(node.filter.Q, mode.q, this.ctx);
      target(node.gain.gain, mode.gain, this.ctx);
    });
    this.nodes.delays.forEach(line => target(line.damping.frequency, this._safeHz(blueprint.space.dampingHz), this.ctx, 0.14));
    target(this.nodes.bedFilter.frequency, blueprint.bed.filterHz, this.ctx, 0.14);
    target(this.nodes.bedGain.gain, this.bedEnabled ? blueprint.bed.gain : 0, this.ctx, 0.14);
    target(this.nodes.wetMotion.gain, blueprint.spatial.motionDepth * 0.34, this.ctx, 0.14);
    target(this.nodes.bedMotion.gain, blueprint.spatial.motionDepth * 0.72, this.ctx, 0.14);
    return this.handles[id];
  }

  async _loadAuthoredBed() {
    const { asset } = this.room.bed;
    if (!asset || !this.nodes || this._bedSource) return;
    if (!this._bedBuffer) {
      const response = await fetch(asset);
      if (!response.ok) throw new Error(`Could not open authored bed: ${response.status}`);
      this._bedBuffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this._bedBuffer;
    source.loop = true;
    source.connect(this.nodes.bedFilter);
    source.start(0);
    this._bedSource = source;
  }

  async setBed(enabled) {
    this.bedEnabled = Boolean(enabled);
    if (!this.nodes) return;
    if (this.bedEnabled && !this._bedSource) await this._loadAuthoredBed();
    target(this.nodes.bedGain.gain, this.bedEnabled ? this.blueprint.bed.gain : 0, this.ctx, 0.18);
  }

  async loadMaterial(arrayBuffer, name = 'material') {
    await this.engage();
    this.stopMaterial();
    const bytes = arrayBuffer instanceof ArrayBuffer
      ? arrayBuffer.slice(0)
      : arrayBuffer.buffer.slice(arrayBuffer.byteOffset, arrayBuffer.byteOffset + arrayBuffer.byteLength);
    const buffer = await this.ctx.decodeAudioData(bytes.slice(0));
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.nodes.sourceBus);
    source.start(0);
    this._materialSource = source;
    this._materialBytes = bytes;
    this.materialName = name;
    return { name, duration: buffer.duration, channels: buffer.numberOfChannels };
  }

  async useLiveInput(deviceId = '') {
    await this.engage();
    this.stopMaterial();
    // A music signal, not a phone call — refuse the browser's echo canceller,
    // noise suppressor and AGC, which would mangle a room's material. Mirrors
    // AudioEngine.openInput (audio.js), the shared contract for live input.
    const constraints = {
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 2,
      },
    };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    const source = this.ctx.createMediaStreamSource(stream);
    source.connect(this.nodes.sourceBus);
    this._materialStream = stream;
    this._materialSource = source;
    this.materialName = 'LIVE INPUT';
    return stream;
  }

  stopMaterial() {
    if (this._materialSource) {
      try { this._materialSource.stop?.(); } catch { /* media sources do not stop */ }
      try { this._materialSource.disconnect(); } catch { /* already released */ }
    }
    if (this._materialStream) this._materialStream.getTracks().forEach(track => track.stop());
    this._materialSource = null;
    this._materialStream = null;
    this.materialName = null;
    this._materialBytes = null;
  }

  async replaceRoom(room) {
    const canonical = normaliseRoom(room);
    const wasEngaged = this.engaged;
    const material = this._materialBytes?.slice(0) || null;
    const materialName = this.materialName;
    await this.close();
    this.room = canonical;
    this.handles = defaultHandleValues(canonical);
    this.bedEnabled = canonical.bed.enabled;
    this._bedBuffer = null;
    this._materialBytes = material;
    if (wasEngaged) await this.engage();
    if (material) await this.loadMaterial(material, materialName || 'material');
  }

  meter() {
    if (!this.nodes) return 0;
    // one reused buffer — the meter runs every animation frame; a fresh
    // Uint8Array per call is 60 allocations/second of avoidable GC
    const data = this._meterBuf || (this._meterBuf = new Uint8Array(this.nodes.analyser.fftSize));
    this.nodes.analyser.getByteTimeDomainData(data);
    let energy = 0;
    for (const sample of data) { const value = (sample - 128) / 128; energy += value * value; }
    return Math.min(1, Math.sqrt(energy / data.length) * 3.2);
  }

  // the live spectrum, so the visual traces what actually sounds — never faked
  // (MANIFESTO §10.7). Null until the graph exists; silence reads as zeros.
  spectrum() {
    if (!this.nodes) return null;
    const a = this.nodes.analyser;
    const data = this._specBuf || (this._specBuf = new Uint8Array(a.frequencyBinCount));
    a.getByteFrequencyData(data);
    return data;
  }

  async close() {
    this.stopMaterial();
    if (this._bedSource) { try { this._bedSource.stop(); } catch { /* already stopped */ } }
    this._bedSource = null;
    if (this.ctx && this.ctx.state !== 'closed') await this.ctx.close();
    this.ctx = null;
    this.nodes = null;
    this._meterBuf = null;
    this._specBuf = null;
    this.engaged = false;
  }
}
