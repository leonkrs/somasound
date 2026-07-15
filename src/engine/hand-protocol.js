// HANDMADE V2 - deterministic, contextual hand grammar.
// A gesture proposes an intention. Sound changes only when the intention is
// confident, held long enough, and meaningful inside the current station.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

export const HAND_GRAMMAR_VERSION = '2.0.0';

export const STATIONS = Object.freeze([
  { id: 'aperture', label: 'APERTURE', x: 0.24, y: 0.28, hands: 1, depth: 'FOUNDATION', object: 'FILTER IRIS' },
  { id: 'space', label: 'SPACE', x: 0.50, y: 0.19, hands: 2, depth: 'RELATIONAL', object: 'ROOM' },
  { id: 'binaural', label: 'BINAURAL', x: 0.76, y: 0.28, hands: 2, depth: 'RELATIONAL', object: 'TWIN FIELD' },
  { id: 'spectrum', label: 'SPECTRUM', x: 0.76, y: 0.63, hands: 1, depth: 'DEEP', object: 'PARTIAL COMB' },
  { id: 'nodes', label: 'NODES', x: 0.50, y: 0.74, hands: 1, depth: 'EMERGENT', object: 'VOICE CONSTELLATION' },
  { id: 'master', label: 'MASTER', x: 0.24, y: 0.63, hands: 2, depth: 'GUARDED', object: 'SOURCE' },
]);

const PALM = [0, 5, 9, 13, 17];
const TIPS = [8, 12, 16, 20];
const SCALE = [];
for (let octave = 0; octave < 3; octave++)
  for (const step of [0, 2, 3, 5, 7, 8, 10]) SCALE.push(45 + octave * 12 + step);

export const midiToFreq = midi => 432 * Math.pow(2, (midi - 69) / 12);

export function handMetrics(lm) {
  let px = 0, py = 0;
  for (const i of PALM) { px += lm[i].x; py += lm[i].y; }
  px /= PALM.length;
  py /= PALM.length;
  const size = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y) + 1e-6;
  let openness = 0;
  for (const i of TIPS) openness += Math.hypot(lm[i].x - px, lm[i].y - py);
  const pinchDistance = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / size;
  return {
    px,
    py,
    sx: 1 - px,
    size,
    openness: openness / TIPS.length / size,
    pinch: clamp((0.50 - pinchDistance) / 0.34),
  };
}

export function fingerExtensions(lm, m = handMetrics(lm)) {
  const ext = tip => Math.hypot(lm[tip].x - m.px, lm[tip].y - m.py) / m.size;
  return [ext(4), ext(8), ext(12), ext(16), ext(20)];
}

export function classifyHandPose(ext) {
  const threshold = 1.05;
  const thumb = ext[0] > 0.95;
  const raised = [ext[1] > threshold, ext[2] > threshold, ext[3] > threshold, ext[4] > threshold];
  const count = raised.filter(Boolean).length;
  if ([1, 2, 3, 4].every(i => ext[i] > 0.80 && ext[i] <= threshold)) return 'claw';
  if (count === 0) return thumb ? 'thumb' : 'fist';
  if (count === 1 && raised[0]) return thumb ? 'L' : 'point';
  if (count === 2 && raised[0] && raised[1]) return 'peace';
  if (count === 3 && raised[0] && raised[1] && raised[2]) return 'three';
  if (count === 4) return 'open';
  return count === 1 ? 'point' : count === 2 ? 'peace' : count === 3 ? 'three' : 'open';
}

function stationDistance(hand, station, aspect) {
  return Math.hypot((hand.m.sx - station.x) * aspect, hand.m.py - station.y);
}

function nearestStation(hand, aspect) {
  let best = -1;
  let distance = Infinity;
  STATIONS.forEach((station, index) => {
    const d = stationDistance(hand, station, aspect);
    if (d < distance) { best = index; distance = d; }
  });
  return { index: best, distance };
}

function quantize(value, steps) {
  return Math.round(clamp(value) * steps) / steps;
}

function round(value, places = 2) {
  const p = Math.pow(10, places);
  return Math.round(value * p) / p;
}

export function inferMudra(hands) {
  if (!hands.length) return { code: null, confidence: 0, meaning: '' };
  const first = hands[0];
  const threeLong = [2, 3, 4].filter(i => first.ext[i] > 1.04).length;
  const focus = clamp((first.m.pinch - 0.58) / 0.30) * clamp(threeLong / 3);
  if (focus > 0.58) return { code: 'M-01', confidence: focus, meaning: 'FOCUS' };
  if (hands.length >= 2) {
    const span = Math.hypot(hands[0].m.sx - hands[1].m.sx, hands[0].m.py - hands[1].m.py);
    const openness = clamp((Math.min(hands[0].m.openness, hands[1].m.openness) - 0.82) / 0.55);
    const union = clamp((0.23 - span) / 0.14) * openness;
    if (union > 0.55) return { code: 'M-02', confidence: union, meaning: 'UNION' };
  }
  return { code: null, confidence: 0, meaning: '' };
}

export class HandProtocol {
  constructor() {
    this.audio = null;
    this.onChange = null;
    this.hands = [];
    this.observed = [];
    this.phase = 'home';
    this.stationIndex = -1;
    this.hoverIndex = -1;
    this.hoverProgress = 0;
    this.pose = 'open';
    this.pendingPose = 'open';
    this.grabbed = false;
    this.grabConfidence = 0;
    this.confidence = 0;
    this.intention = 'CHOOSE A STATION';
    this.phrase = 'HOLD A HAND INSIDE A STATION';
    this.mudra = { code: null, confidence: 0, meaning: '' };
    this.mudraProgress = 0;
    this.focusUntil = 0;
    this.unionUntil = 0;
    this.frozen = [];
    this.nodes = [];
    this.selectedNode = -1;
    this.sculpt = [1, 0.72, 0.48, 0.34, 0.25, 0.19, 0.14, 0.10, 0.08, 0.06, 0.04, 0.03];
    this.values = {
      aperture: { cutoff: 2600, resonance: 1.4, drive: 1.15 },
      space: { chamber: 0.28, echo: 0.10, spread: 0.35 },
      binaural: { beat: 7.8, carrier: 216 },
      spectrum: { partial: 0, amplitude: 1 },
      nodes: { selected: -1 },
      master: { level: 0.72, armed: false },
    };
    this._now = 0;
    this.aspect = 1;
    this._hoverSince = 0;
    this._pendingSince = 0;
    this._fistSince = 0;
    this._fistLatched = false;
    this._homeSince = 0;
    this._mudraSince = 0;
    this._mudraCode = null;
    this._mudraLatched = false;
    this._lastPalm = null;
    this._lastSwipe = -Infinity;
    this._wasGrabbed = false;
    this._lastNotify = 0;
    this._masterBase = [0.5, 0.2, 0.14];
  }

  bind(audio, onChange) {
    this.audio = audio;
    this.onChange = onChange;
    if (audio?.sculpt?.length) this.sculpt = audio.sculpt.slice(0, 12);
  }

  get station() { return this.stationIndex >= 0 ? STATIONS[this.stationIndex] : null; }
  get focused() { return this._now < this.focusUntil; }
  get united() { return this._now < this.unionUntil; }

  resetPresence() {
    this.hands = [];
    this.observed = [];
    this.hoverIndex = -1;
    this.hoverProgress = 0;
    this.grabbed = false;
    this.grabConfidence = 0;
    this._lastPalm = null;
    this._wasGrabbed = false;
    this.intention = this.phase === 'home' ? 'CHOOSE A STATION' : 'LISTEN';
    this.phrase = 'NO HAND - THE LAST STATE HOLDS';
  }

  ingest(landmarks, nowMs, aspect = 1) {
    this._now = nowMs / 1000;
    this.aspect = Math.max(0.45, Math.min(2.4, aspect));
    if (!landmarks?.length) { this.resetPresence(); return; }
    this.observed = landmarks.map(lm => {
      const m = handMetrics(lm);
      const ext = fingerExtensions(lm, m);
      return { lm, m, ext, pose: classifyHandPose(ext) };
    }).sort((a, b) => a.m.sx - b.m.sx);
    this.hands = this.observed.map(hand => hand.lm);
    const primary = this.observed[this.observed.length - 1];
    this._stabilizePose(primary.pose);
    this.mudra = inferMudra(this.observed);
    this._updateMudra();
    if (this.phase === 'home') this._updateHome(primary);
    else this._updatePlaying(primary);
    this._lastPalm = { x: primary.m.sx, y: primary.m.py, t: this._now };
    if (this.onChange && this._now - this._lastNotify > 0.12) {
      this._lastNotify = this._now;
      this.onChange();
    }
  }

  _stabilizePose(rawPose) {
    if (rawPose !== this.pendingPose) {
      this.pendingPose = rawPose;
      this._pendingSince = this._now;
    } else if (rawPose !== this.pose && this._now - this._pendingSince >= 0.18) {
      this.pose = rawPose;
    }
  }

  _updateMudra() {
    const code = this.mudra.code;
    if (!code || this.mudra.confidence < 0.62) {
      this._mudraCode = null;
      this._mudraSince = 0;
      this._mudraLatched = false;
      this.mudraProgress = 0;
      return;
    }
    if (code !== this._mudraCode) {
      this._mudraCode = code;
      this._mudraSince = this._now;
      this._mudraLatched = false;
    }
    const duration = code === 'M-02' ? 0.90 : 0.70;
    this.mudraProgress = clamp((this._now - this._mudraSince) / duration);
    if (this.mudraProgress < 1 || this._mudraLatched) return;
    this._mudraLatched = true;
    if (code === 'M-01') {
      this.focusUntil = this._now + 4;
      this.intention = 'M-01 COMMITTED - FOCUS';
    } else {
      this.unionUntil = this._now + 4;
      this.intention = 'M-02 COMMITTED - UNION';
      if (this.phase === 'home') this.enterStation(2, 'M-02');
    }
  }

  _updateHome(primary) {
    const nearest = nearestStation(primary, this.aspect);
    if (nearest.distance > 0.075) {
      this.hoverIndex = -1;
      this.hoverProgress = 0;
      this._hoverSince = this._now;
      this.confidence = clamp(1 - nearest.distance / 0.35) * 0.45;
      this.intention = 'PREVIEW - MOVE INTO A STATION';
      this.phrase = 'SHAPE + POSITION + HOLD = ENTER';
      return;
    }
    const station = STATIONS[nearest.index];
    if (this.observed.length < station.hands) {
      this.hoverIndex = nearest.index;
      this.hoverProgress = 0;
      this._hoverSince = this._now;
      this.confidence = 0.52;
      this.intention = 'PREVIEW ENTER ' + station.label + ' - ' + station.hands + ' HANDS REQUIRED';
      this.phrase = station.object + ' WAITS FOR A SECOND HAND';
      return;
    }
    if (nearest.index !== this.hoverIndex) {
      this.hoverIndex = nearest.index;
      this._hoverSince = this._now;
    }
    this.hoverProgress = clamp((this._now - this._hoverSince) / 0.70);
    this.confidence = 0.68 + this.hoverProgress * 0.32;
    this.intention = this.hoverProgress < 1 ? `PREVIEW ENTER ${station.label}` : `ENTER ${station.label}`;
    this.phrase = `${station.object} - HOLD ${Math.round(this.hoverProgress * 100)}%`;
    if (this.hoverProgress >= 1) this.enterStation(nearest.index, 'HOLD');
  }

  enterStation(index, via = 'HOLD') {
    this.stationIndex = (index + STATIONS.length) % STATIONS.length;
    this.phase = 'playing';
    this.hoverIndex = -1;
    this.hoverProgress = 0;
    this.grabbed = false;
    this._wasGrabbed = false;
    this.selectedNode = -1;
    if (this.station.id === 'nodes') this._ensureNodes();
    if (this.station.id === 'master' && this.audio?.voices) {
      this._masterBase = this.audio.voices.map(v => v.level);
      this.values.master.armed = false;
    }
    this.intention = `${via} - ${this.station.label}`;
    this.phrase = `${this.station.object} APPEARS - PINCH TO GRAB`;
  }

  releaseHome() {
    this.phase = 'home';
    this.stationIndex = -1;
    this.grabbed = false;
    this.selectedNode = -1;
    this.intention = 'RELEASE - HOME';
    this.phrase = 'THE SOUND HOLDS - CHOOSE A STATION';
  }

  _updatePlaying(primary) {
    if (this._updateHomeRelease(primary)) return;
    const pinchHands = this.observed.filter(hand => hand.m.pinch > 0.62);
    this.grabConfidence = this.station.id === 'master'
      ? (pinchHands.length >= 2 ? Math.min(...pinchHands.map(h => h.m.pinch)) : 0)
      : primary.m.pinch;
    this.grabbed = this.grabConfidence >= 0.68 && this.pose !== 'fist';
    if (this._updateFreeze(primary)) return;
    if (!this.grabbed && this._updateSwipe(primary)) return;
    if (this.grabbed) {
      this.confidence = this.grabConfidence;
      this.intention = `GRAB ${this.station.object}`;
      this._applyStation(primary);
    } else {
      this.confidence = Math.max(0.35, this.grabConfidence);
      this.intention = this.grabConfidence > 0.35 ? 'PREVIEW PINCH - HOLD THE CONTACT' : 'LISTEN / PINCH TO GRAB';
      this.phrase = this.station.id === 'master'
        ? 'GUARDED - TWO PINCHES ARM THE SOURCE'
        : `${this.station.label} HOLDS - SOUND IS UNCHANGED`;
    }
    this._wasGrabbed = this.grabbed;
  }

  _updateHomeRelease(primary) {
    const inside = primary.m.sx < 0.17 && primary.m.py < 0.18 && this.pose === 'open';
    if (!inside) { this._homeSince = 0; return false; }
    if (!this._homeSince) this._homeSince = this._now;
    const progress = clamp((this._now - this._homeSince) / 0.80);
    this.intention = `RELEASE HOME ${Math.round(progress * 100)}%`;
    this.confidence = 0.7 + progress * 0.3;
    if (progress >= 1) this.releaseHome();
    return true;
  }

  _updateFreeze(primary) {
    if (this.pose !== 'fist') {
      this._fistSince = 0;
      this._fistLatched = false;
      return false;
    }
    if (!this._fistSince) this._fistSince = this._now;
    const progress = clamp((this._now - this._fistSince) / 0.65);
    this.intention = `FREEZE ${Math.round(progress * 100)}%`;
    this.phrase = 'CLOSE THE HAND - THE OBJECT BECOMES A LAYER';
    this.confidence = 0.72 + progress * 0.28;
    if (progress >= 1 && !this._fistLatched) {
      this._fistLatched = true;
      this._freeze(primary);
    }
    return true;
  }

  _freeze(primary) {
    const snapshot = {
      id: `${this.station.id}-${Math.round(this._now * 1000)}`,
      station: this.station.id,
      label: this.station.label,
      x: primary.m.sx,
      y: primary.m.py,
      values: structuredClone(this.values[this.station.id]),
      created: this._now,
    };
    this.frozen.push(snapshot);
    if (this.frozen.length > 8) this.frozen.shift();
    this.intention = `FROZEN - ${this.station.label} LAYER ${this.frozen.length}`;
    this.phrase = 'THE LAYER HOLDS - SWIPE FOR THE NEXT STATION';
  }

  _updateSwipe(primary) {
    if (!this._lastPalm || this._now - this._lastSwipe < 0.75) return false;
    const dt = Math.max(1 / 120, this._now - this._lastPalm.t);
    const dx = primary.m.sx - this._lastPalm.x;
    const dy = primary.m.py - this._lastPalm.y;
    const vx = dx / dt;
    if (Math.abs(vx) < 1.35 || Math.abs(dx) < Math.abs(dy) * 1.45 || this.pose === 'fist') return false;
    this._lastSwipe = this._now;
    const direction = vx > 0 ? 1 : -1;
    this.enterStation(this.stationIndex + direction, direction > 0 ? 'NEXT' : 'PREVIOUS');
    this.confidence = clamp(Math.abs(vx) / 2.6, 0.72, 1);
    return true;
  }

  _applyStation(primary) {
    switch (this.station.id) {
      case 'aperture': this._applyAperture(primary); break;
      case 'space': this._applySpace(); break;
      case 'binaural': this._applyBinaural(); break;
      case 'spectrum': this._applySpectrum(primary); break;
      case 'nodes': this._applyNodes(primary); break;
      case 'master': this._applyMaster(); break;
    }
  }

  _value(v, steps = 10) { return this.focused ? quantize(v, steps) : clamp(v); }

  _applyAperture(primary) {
    const x = this._value(primary.m.sx, 12);
    const y = this._value(1 - primary.m.py, 12);
    const value = this.values.aperture;
    value.cutoff = Math.round(220 * Math.pow(34, y));
    value.resonance = round(0.7 + x * 6.2, 2);
    value.drive = round(1.02 + primary.m.openness * 0.22, 2);
    this.audio?.setCutoff(value.cutoff);
    this.audio?.setResonance(value.resonance);
    this.audio?.setDrive(value.drive);
    this.phrase = `IRIS ${value.cutoff} HZ - SHAPE Q ${value.resonance}`;
  }

  _applySpace() {
    if (this.observed.length < 2) {
      this.grabbed = false;
      this.confidence = 0.42;
      this.phrase = 'SPACE WAITS FOR A SECOND HAND';
      return;
    }
    const [a, b] = this.observed;
    const span = this._value(Math.hypot(a.m.sx - b.m.sx, a.m.py - b.m.py) / 0.72, 10);
    const centerX = this._value((a.m.sx + b.m.sx) / 2, 10);
    const height = this._value(1 - (a.m.py + b.m.py) / 2, 10);
    const value = this.values.space;
    value.chamber = round(0.08 + span * 0.82);
    value.echo = round(0.02 + height * 0.48);
    value.spread = round(centerX);
    this.audio?.setChamber(value.chamber);
    this.audio?.setEcho(value.echo);
    this.audio?.setSuiteSpread(value.spread);
    this.phrase = `ROOM ${Math.round(value.chamber * 100)} - ECHO ${Math.round(value.echo * 100)} - WIDTH ${Math.round(value.spread * 100)}`;
  }

  _applyBinaural() {
    if (this.observed.length < 2) {
      this.grabbed = false;
      this.confidence = 0.42;
      this.phrase = 'BINAURAL WAITS FOR TWO HANDS';
      return;
    }
    const [a, b] = this.observed;
    const span = clamp(Math.hypot(a.m.sx - b.m.sx, a.m.py - b.m.py) / 0.72);
    const height = clamp(1 - (a.m.py + b.m.py) / 2);
    const beatRaw = 1 + span * 15;
    const scaleIndex = Math.round(this._value(height, SCALE.length - 1) * (SCALE.length - 1));
    const value = this.values.binaural;
    value.beat = round(this.focused ? Math.round(beatRaw * 2) / 2 : beatRaw, 1);
    value.carrier = round(midiToFreq(SCALE[scaleIndex]));
    this.audio?.setBeatMode('binaural');
    this.audio?.setBeat(value.beat);
    this.audio?.setVoice(0, { on: true, freq: value.carrier });
    this.phrase = `TWIN FIELD ${value.beat.toFixed(1)} HZ - CARRIER ${value.carrier.toFixed(1)} HZ`;
  }

  _applySpectrum(primary) {
    const index = Math.round(this._value(primary.m.sx, 11) * 11);
    const amplitude = round(this._value(1 - primary.m.py, 20));
    this.sculpt[index] = amplitude;
    this.values.spectrum = { partial: index + 1, amplitude };
    this.audio?.setSculpt(this.sculpt.slice());
    this.audio?.setVoice(0, { on: true, wave: 'sculpt' });
    this.phrase = `PARTIAL ${index + 1} - AMPLITUDE ${Math.round(amplitude * 100)}`;
  }

  _ensureNodes() {
    if (this.nodes.length) return;
    const voices = this.audio?.voices || [];
    this.nodes = [0, 1, 2].map((index) => ({
      index,
      x: 0.34 + index * 0.16,
      y: 0.48 + (index === 1 ? -0.10 : 0.08),
      freq: voices[index]?.freq || midiToFreq(SCALE[7 + index * 3]),
      level: voices[index]?.level || [0.44, 0.25, 0.16][index],
    }));
  }

  _applyNodes(primary) {
    this._ensureNodes();
    if (!this._wasGrabbed || this.selectedNode < 0) {
      let best = 0, distance = Infinity;
      this.nodes.forEach((node, index) => {
        const d = Math.hypot(node.x - primary.m.sx, node.y - primary.m.py);
        if (d < distance) { best = index; distance = d; }
      });
      this.selectedNode = best;
    }
    const node = this.nodes[this.selectedNode];
    node.x = this._value(primary.m.sx, 20);
    node.y = this._value(primary.m.py, 20);
    const scaleIndex = Math.round(node.x * (SCALE.length - 1));
    node.freq = round(midiToFreq(SCALE[scaleIndex]));
    node.level = round(0.06 + (1 - node.y) * 0.48);
    this.values.nodes.selected = node.index;
    this.audio?.setVoice(node.index, {
      on: true,
      freq: node.freq,
      level: node.level,
      pan: round((node.x - 0.5) * 1.7),
    });
    this.phrase = `NODE ${node.index + 1} - ${node.freq.toFixed(1)} HZ - BODY ${Math.round(node.level * 100)}`;
  }

  _applyMaster() {
    const pinched = this.observed.filter(hand => hand.m.pinch > 0.68);
    if (pinched.length < 2) {
      this.values.master.armed = false;
      this.grabbed = false;
      this.confidence = 0.48;
      this.phrase = 'MASTER GUARDED - TWO PINCHES REQUIRED';
      return;
    }
    this.values.master.armed = true;
    const height = this._value(1 - pinched.reduce((sum, hand) => sum + hand.m.py, 0) / pinched.length, 20);
    const level = round(0.20 + height * 0.80);
    this.values.master.level = level;
    this.audio?.voices?.forEach((voice, index) => {
      const base = this._masterBase[index] ?? voice.level;
      this.audio.setVoice(index, { level: round(Math.max(0.02, base) * level, 3) });
    });
    this.phrase = `SOURCE ARMED - MASTER ${Math.round(level * 100)}`;
  }
}

export const HAND_CONNECTIONS = Object.freeze([
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
]);

export { TAU, clamp, lerp };
