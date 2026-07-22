// THE STATE ENGINE — the instrument's closed loop.
//
//   SENSORS → FEATURES → STATE → (PROTOCOL) → RESPONSE
//
// The engine never names a sensor. Sensors PUSH features (a camera pushes
// motility and an estimated respiration; the audio pushes its own loudness
// and coherence); the engine estimates a small STATE VECTOR of product
// indices — its own vocabulary, never a clinical claim — each carried with
// a CONFIDENCE, and returns a gentle BIAS the room applies in real time.
//
// Honesty, load-bearing: these indices are behavioural, not medical. A
// camera cannot read the brain; it estimates correlates of state. The loop
// is consent-based, on-device, non-diagnostic. Nothing is stored, nothing
// leaves the machine. The vector is DEPTH / DRIFT / COHERENCE / AROUSAL —
// SOMA.TONE's own metrics, like a readiness ring, argued with no one.

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
function stddev(a) {
  if (a.length < 2) return 0;
  const m = a.reduce((s, v) => s + v, 0) / a.length;
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
}

export class StateEngine {
  constructor() {
    this.mode = 'passive';        // 'passive' | 'adaptive' | 'research'
    this.sensing = false;         // a camera stream is live
    // smoothed features
    this.f = { motility: 0, respiration: null, respConf: 0, lux: 0.5, warmth: 0, amp: 0, coherence: 0 };
    // the state vector — the product indices
    this.vec = { arousal: 0, depth: 0, coherence: 0, drift: 0 };
    this.confidence = 0;
    this._engaged = false;
    this._camConf = 0;            // how much the camera is actually giving us
    this._arousalHist = [];
  }

  get on() { return this.mode !== 'passive'; }
  get adapting() { return this.mode === 'adaptive'; } // 'research' observes but does not steer

  setMode(mode) {
    if (!['passive', 'adaptive', 'research'].includes(mode)) return;
    this.mode = mode;
  }
  cycleMode() {
    this.setMode({ passive: 'adaptive', adaptive: 'research', research: 'passive' }[this.mode]);
    return this.mode;
  }

  // a sensor pushes behavioural features (camera, ~1/s)
  pushSensor(feat) {
    const k = 0.3;
    if (Number.isFinite(feat.motility)) this.f.motility += (feat.motility - this.f.motility) * k;
    if (Number.isFinite(feat.lux)) this.f.lux += (feat.lux - this.f.lux) * k;
    if (Number.isFinite(feat.warmth)) this.f.warmth += (feat.warmth - this.f.warmth) * k;
    if (feat.respiration != null && feat.respConfidence >= 0.3) {
      this.f.respiration = feat.respiration;
      this.f.respConf = feat.respConfidence;
    }
    this.sensing = true;
    this._camConf = Math.min(1, this._camConf + 0.12);
  }

  sensorLost() { this.sensing = false; this._camConf = 0; this.f.respiration = null; this.f.respConf = 0; }

  // the audio pushes its own live signals every frame — a sensor too
  pushAudio({ amp = 0, coherence = null, engaged = false }) {
    this.f.amp += (amp - this.f.amp) * 0.1;
    if (coherence != null) this.f.coherence += (coherence - this.f.coherence) * 0.08;
    this._engaged = engaged;
  }

  // recompute the vector; returns the bias the room should apply this tick
  update(dt) {
    const f = this.f;
    // AROUSAL — movement + loudness + a fast breath push it up (6/min calm → ~18/min high)
    const respFast = f.respiration ? clamp((f.respiration - 6) / 12) : 0;
    const rawArousal = clamp(0.5 * f.motility + 0.3 * f.amp + 0.2 * respFast);
    this.vec.arousal += (rawArousal - this.vec.arousal) * clamp(dt * 0.5);
    // DEPTH — settledness: stillness + a slow breath + an engaged field
    const respSlow = f.respiration ? clamp((10 - f.respiration) / 6) : 0.3;
    const rawDepth = clamp(0.5 * (1 - f.motility) + 0.3 * respSlow + 0.2 * (this._engaged ? 1 : 0));
    this.vec.depth += (rawDepth - this.vec.depth) * clamp(dt * 0.3);
    // COHERENCE — read straight from the acoustic field (already a product metric)
    this.vec.coherence = f.coherence;
    // DRIFT — short-term instability of arousal (the field's restlessness)
    this._arousalHist.push(this.vec.arousal);
    if (this._arousalHist.length > 120) this._arousalHist.shift();
    this.vec.drift = clamp(stddev(this._arousalHist) * 3);
    // CONFIDENCE — how much signal we actually hold; the engine that knows it
    const camConf = this.sensing ? (0.4 + 0.6 * clamp(this._camConf * (0.5 + this.f.respConf))) : 0;
    this.confidence = clamp(0.25 * (this._engaged ? 1 : 0) + 0.75 * camConf);
    return this.bias();
  }

  // the gentle nudges the room applies — only in 'adaptive', scaled by
  // confidence so an unsure engine barely moves the field
  bias() {
    if (this.mode !== 'adaptive') return NEUTRAL_BIAS;
    const a = this.vec.arousal, c = this.confidence;
    const push = a * c; // 0..1 — only a confident, aroused reading steers hard
    return {
      gain: 1 - 0.22 * push,       // high arousal → soften the output
      cutoffMul: 1 - 0.35 * push,  // → close the aperture
      exhaleMul: 1 + 0.4 * push,   // → lengthen the exhale
      // steer the breath toward the measured respiration, a touch slower
      targetCycle: (this.f.respiration && this.f.respConf >= 0.35)
        ? clamp(60 / Math.max(4, this.f.respiration - 1), 6, 12)
        : null,
      confidence: c,
    };
  }

  // for the RESEARCH readout — the vector as product indices, 0..100
  readout() {
    return {
      depth: Math.round(this.vec.depth * 100),
      drift: Math.round(this.vec.drift * 100),
      coherence: this.vec.coherence == null ? null : Math.round(this.vec.coherence * 100),
      arousal: Math.round(this.vec.arousal * 100),
      confidence: Math.round(this.confidence * 100),
      // how hard the field is actually being steered right now (only 'adaptive'
      // steers; a confident, aroused reading moves it most)
      steer: this.mode === 'adaptive' ? Math.round(this.vec.arousal * this.confidence * 100) : 0,
    };
  }
}

const NEUTRAL_BIAS = { gain: 1, cutoffMul: 1, exhaleMul: 1, targetCycle: null, confidence: 0 };
