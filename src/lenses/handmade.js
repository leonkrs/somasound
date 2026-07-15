// L·13 HANDMADE — a dialogue between the hands and the field.
//
// The grammar is deliberately small:
//   POSE = word · right-hand place = pitch / brightness / intensity
//   MOVEMENT = accent · PINCH = focus · two-hand span = conjunction
//
// Camera frames never leave the browser and are never drawn. Only the
// measured hand traces enter the aperture. The camera exists only while
// this lens is active, after an explicit press inside the aperture.

import { PIG, wash, star } from './common.js';

const MP_VERSION = '0.10.14';
const MP_MODULE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const midiToFreq = midi => 432 * Math.pow(2, (midi - 69) / 12);
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

// A aeolian, three registers. Horizontal motion is therefore musical before
// it is precise: every position resolves to a note in the active vocabulary.
const SCALE = [];
for (let octave = 0; octave < 3; octave++)
  for (const step of [0, 2, 3, 5, 7, 8, 10]) SCALE.push(45 + octave * 12 + step);

export const HAND_DICTIONARY = Object.freeze({
  fist:  { word: 'REST',     meaning: 'release the voices',          offsets: [] },
  point: { word: 'VOICE',    meaning: 'one clear carrier',           offsets: [0] },
  peace: { word: 'FIFTH',    meaning: 'carrier + perfect fifth',     offsets: [0, 7] },
  three: { word: 'TRIAD',    meaning: 'minor triad',                 offsets: [0, 3, 7] },
  open:  { word: 'FIELD',    meaning: 'open fifth + octave',         offsets: [0, 7, 12] },
  thumb: { word: 'LIFT',     meaning: 'raise the voice one octave',  offsets: [12] },
  claw:  { word: 'SUSPEND',  meaning: 'suspended second',            offsets: [0, 2, 7] },
  L:     { word: 'WIDE',     meaning: 'fifth stretched to octave',   offsets: [0, 7, 12] },
});

const POSE_ORDER = ['fist', 'point', 'peace', 'three', 'open', 'thumb', 'claw', 'L'];
const PALM = [0, 5, 9, 13, 17];
const TIPS = [8, 12, 16, 20];
const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

function metrics(lm) {
  let px = 0, py = 0;
  for (const i of PALM) { px += lm[i].x; py += lm[i].y; }
  px /= PALM.length; py /= PALM.length;
  const size = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y) + 1e-6;
  let open = 0;
  for (const i of TIPS) open += Math.hypot(lm[i].x - px, lm[i].y - py);
  return { px, py, sx: 1 - px, size, open: open / TIPS.length / size };
}

function fingerExtensions(lm, m) {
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

function noteName(midi) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export class HandGrammar {
  constructor() {
    this.audio = null;
    this.onChange = null;
    this.hands = [];
    this.pose = 'open';
    this.pendingPose = 'open';
    this.pendingSince = 0;
    this.pitch = 0.5;
    this.brightness = 0.5;
    this.intensity = 0.35;
    this.pinch = 0;
    this.span = 0;
    this.motion = 0;
    this.relation = 'SOLO';
    this.midi = SCALE[Math.floor(SCALE.length / 2)];
    this.frequency = midiToFreq(this.midi);
    this.phrase = 'LISTEN · THE LAST PHRASE HOLDS';
    this._lastPalm = null;
    this._lastAccent = -Infinity;
    this._accentUntil = 0;
    this._accentPlayed = false;
    this._lastNotify = 0;
  }

  bind(audio, onChange) {
    this.audio = audio;
    this.onChange = onChange;
  }

  resetPresence() {
    this.hands = [];
    this._lastPalm = null;
    this.motion = lerp(this.motion, 0, 0.35);
    this.phrase = 'LISTEN · THE LAST PHRASE HOLDS';
  }

  ingest(landmarks, nowMs) {
    this.hands = landmarks || [];
    if (!this.hands.length) { this.resetPresence(); return; }

    const present = this.hands.map(lm => ({ lm, m: metrics(lm) }))
      .sort((a, b) => a.m.sx - b.m.sx);
    this.hands = present.map(hand => hand.lm); // render in the same WORD → VOICE order
    const wordHand = present[0];
    const voiceHand = present[present.length - 1];
    const now = nowMs / 1000;

    const rawPose = classifyHandPose(fingerExtensions(wordHand.lm, wordHand.m));
    if (rawPose !== this.pendingPose) {
      this.pendingPose = rawPose;
      this.pendingSince = now;
    } else if (rawPose !== this.pose && now - this.pendingSince >= 0.16) {
      this.pose = rawPose;
    }

    const vm = voiceHand.m;
    this.pitch = lerp(this.pitch, clamp(vm.sx), 0.22);
    this.brightness = lerp(this.brightness, clamp(1 - vm.py), 0.18);
    this.intensity = lerp(this.intensity, clamp((vm.size - 0.075) / 0.22), 0.16);
    const pinchDistance = Math.hypot(
      voiceHand.lm[4].x - voiceHand.lm[8].x,
      voiceHand.lm[4].y - voiceHand.lm[8].y,
    ) / vm.size;
    this.pinch = lerp(this.pinch, clamp((0.48 - pinchDistance) / 0.34), 0.25);

    if (present.length >= 2) {
      this.span = clamp(Math.hypot(
        present[0].m.sx - present[1].m.sx,
        present[0].m.py - present[1].m.py,
      ));
      this.relation = this.span < 0.20 ? 'UNION' : this.span > 0.52 ? 'EXPAND' : 'WITH';
    } else {
      this.span = lerp(this.span, 0.18, 0.12);
      this.relation = 'SOLO';
    }

    if (this._lastPalm) {
      const dt = Math.max(1 / 120, now - this._lastPalm.t);
      const speed = Math.hypot(vm.sx - this._lastPalm.x, vm.py - this._lastPalm.y) / dt;
      this.motion = lerp(this.motion, clamp(speed / 2.2), 0.25);
      if (speed > 1.55 && now - this._lastAccent > 0.42) {
        this._lastAccent = now;
        this._accentUntil = now + 0.28;
        this._accentPlayed = false;
      }
    }
    this._lastPalm = { x: vm.sx, y: vm.py, t: now };

    this._apply(now);
  }

  _apply(now) {
    const definition = HAND_DICTIONARY[this.pose] || HAND_DICTIONARY.open;
    const scaleIndex = clamp(Math.round(this.pitch * (SCALE.length - 1)), 0, SCALE.length - 1);
    this.midi = SCALE[scaleIndex];
    this.frequency = midiToFreq(this.midi + (definition.offsets[0] || 0));

    const tone = this.brightness < 0.34 ? 'DARK' : this.brightness > 0.67 ? 'BRIGHT' : 'CLEAR';
    const focus = this.pinch > 0.58 ? ' · FOCUS' : '';
    const accent = now < this._accentUntil ? ' · ACCENT' : '';
    this.phrase = `${noteName(this.midi)} · ${definition.word} ${this.relation} ${tone}${focus}${accent}`;

    if (!this.audio) return;
    const level = 0.10 + this.intensity * 0.48;
    const spread = this.relation === 'EXPAND' ? 0.82 : this.relation === 'UNION' ? 0.08 : 0.38;
    const pans = definition.offsets.length <= 1 ? [0] : [-spread, 0, spread];
    for (let i = 0; i < this.audio.voices.length; i++) {
      const offset = definition.offsets[i];
      if (offset === undefined) {
        this.audio.setVoice(i, { on: false });
        continue;
      }
      const voiceLevel = level * [1, 0.70, 0.52][i];
      this.audio.setVoice(i, {
        on: true,
        freq: Math.round(midiToFreq(this.midi + offset) * 100) / 100,
        level: voiceLevel,
        pan: pans[i] || 0,
      });
    }

    const cutoff = Math.round(260 * Math.pow(28, this.brightness));
    const space = this.relation === 'SOLO' ? clamp((this.span + 0.18) * 0.85) : this.span;
    this.audio.setCutoff(cutoff);
    this.audio.setResonance(0.75 + this.pinch * 5.2);
    this.audio.setDrive(1.04 + this.intensity * 0.72);
    this.audio.setChamber(0.16 + space * 0.68);
    this.audio.setEcho(0.04 + space * 0.34);
    this.audio.setSuiteSpread(spread);
    this.audio.setShimmer(
      this.pose === 'thumb' ? 0.22 + this.intensity * 0.25
        : this.brightness > 0.82 ? 0.10 : 0,
    );

    if (now < this._accentUntil && !this._accentPlayed && this.audio.engaged && definition.offsets.length) {
      this._accentPlayed = true;
      void this.audio.strike(this.frequency, 0.22 + this.intensity * 0.40).catch(() => {});
    }
    if (this.onChange && now - this._lastNotify > 0.12) {
      this._lastNotify = now;
      this.onChange();
    }
  }
}

const grammar = new HandGrammar();

const handmade = {
  id: 'L·13',
  name: 'HANDMADE',
  measure: 'speaking to the field with the hands · on-device camera',
  provenance: 'measurement',
  _active: false,
  _status: 'IDLE',
  _detail: 'PRESS INSIDE THE APERTURE TO OPEN THE CAMERA',
  _landmarker: null,
  _video: null,
  _stream: null,
  _lastVideoTime: -1,
  _request: 0,

  bind(audio, onChange) { grammar.bind(audio, onChange); },
  init() {},

  async activate() {
    if (this._active || this._status === 'CALIBRATING') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this._status = 'UNAVAILABLE';
      this._detail = 'THIS BROWSER DOES NOT EXPOSE AN ON-DEVICE CAMERA';
      return;
    }
    const request = ++this._request;
    this._status = 'CALIBRATING';
    this._detail = 'LOADING THE HAND DICTIONARY · CAMERA REMAINS LOCAL';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      if (request !== this._request) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this._stream = stream; // own it before model loading so every failure can close it
      const landmarker = await this._makeLandmarker();
      if (request !== this._request) {
        this._stopStream();
        return;
      }
      if (!this._video) {
        this._video = document.createElement('video');
        this._video.playsInline = true;
        this._video.muted = true;
      }
      this._landmarker = landmarker;
      this._video.srcObject = stream;
      await this._video.play();
      this._active = true;
      this._lastVideoTime = -1;
      this._status = 'OBSERVING';
      this._detail = 'POSE = WORD · PLACE = TONE · MOVEMENT = VERB';
    } catch (error) {
      if (request !== this._request) return;
      this._active = false;
      this._status = 'CAMERA CLOSED';
      this._detail = error?.name === 'NotAllowedError'
        ? 'PERMISSION WAS NOT GIVEN · PRESS TO TRY AGAIN'
        : 'THE HAND SENSOR COULD NOT START · PRESS TO RETRY';
      this._stopStream();
    }
  },

  async _makeLandmarker() {
    if (this._landmarker) return this._landmarker;
    const { FilesetResolver, HandLandmarker } = await import(MP_MODULE);
    const vision = await FilesetResolver.forVisionTasks(MP_WASM);
    const options = delegate => HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MP_MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.60,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.50,
    });
    try { return await options('GPU'); }
    catch { return options('CPU'); }
  },

  deactivate() {
    this._request++;
    this._active = false;
    this._status = 'IDLE';
    this._detail = 'PRESS INSIDE THE APERTURE TO OPEN THE CAMERA';
    this._stopStream();
    grammar.resetPresence();
  },

  _stopStream() {
    if (this._stream) this._stream.getTracks().forEach(track => track.stop());
    this._stream = null;
    if (this._video) this._video.srcObject = null;
  },

  onPointer(type) {
    if (type === 'down' && !this._active) void this.activate();
    return true; // this lens is a control surface; never turn a press into a poke
  },

  _sense(now) {
    if (!this._active || !this._landmarker || !this._video || this._video.readyState < 2) return;
    if (this._video.currentTime === this._lastVideoTime) return;
    this._lastVideoTime = this._video.currentTime;
    try {
      const result = this._landmarker.detectForVideo(this._video, now);
      grammar.ingest(result?.landmarks || [], now);
    } catch { /* a late or duplicate camera timestamp simply misses one frame */ }
  },

  render(ctx, w, h, s) {
    this._sense(performance.now());
    ctx.fillStyle = PIG.void;
    ctx.fillRect(0, 0, w, h);
    this._grid(ctx, w, h, s);
    this._hands(ctx, w, h);
    this._phrase(ctx, w, h, s);
    this._dictionary(ctx, w, h);
    this._statusLine(ctx, w, h);
  },

  _grid(ctx, w, h, s) {
    ctx.strokeStyle = wash(PIG.ash, 0.08);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const step = Math.max(42, Math.round(w / 14));
    for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    ctx.strokeStyle = wash(PIG.amber, 0.10 + s.amp * 0.16);
    ctx.beginPath();
    const phase = (s.t * 22) % step;
    ctx.moveTo(0, h * 0.5 + phase * 0.08);
    ctx.lineTo(w, h * 0.5 - phase * 0.08);
    ctx.stroke();
  },

  _hands(ctx, w, h) {
    for (let hi = 0; hi < grammar.hands.length; hi++) {
      const lm = grammar.hands[hi];
      const m = metrics(lm);
      const activeWord = hi === 0;
      const pigment = activeWord ? PIG.amber : PIG.copper;
      ctx.strokeStyle = wash(pigment, 0.66);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const [a, b] of CONNECTIONS) {
        ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
        ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
      }
      ctx.stroke();
      for (const p of lm) star(ctx, (1 - p.x) * w, p.y * h, 2.2, pigment, 0.55);
      const x = m.sx * w, y = m.py * h;
      ctx.strokeStyle = wash(pigment, 0.38);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(18, m.size * h * 0.42), 0, TAU);
      ctx.stroke();
      ctx.fillStyle = wash(PIG.ivory, 0.55);
      ctx.font = '9px monospace';
      ctx.fillText(
        grammar.hands.length > 1 ? (activeWord ? 'WORD' : 'VOICE') : 'WORD + VOICE',
        x + 12,
        y - 12,
      );
    }
  },

  _phrase(ctx, w, h, s) {
    const wide = w >= 760;
    const cx = wide ? w * 0.60 : w * 0.5;
    const cy = wide ? h * 0.43 : h * 0.30;
    const pulse = 0.5 + 0.5 * Math.sin(s.t * 2.1);
    star(ctx, cx, cy - 48, 5 + pulse * 2, PIG.amber, 0.45 + s.amp * 0.35);
    ctx.textAlign = 'center';
    ctx.fillStyle = wash(PIG.ivory, 0.92);
    ctx.font = `${wide ? 18 : 13}px monospace`;
    ctx.fillText(grammar.phrase, cx, cy);
    ctx.fillStyle = wash(PIG.ash, 0.68);
    ctx.font = '9px monospace';
    ctx.fillText(
      `PITCH ${noteName(grammar.midi)} · ${grammar.frequency.toFixed(2)} Hz   APERTURE ${Math.round(grammar.brightness * 100)}   BODY ${Math.round(grammar.intensity * 100)}   SPAN ${Math.round(grammar.span * 100)}`,
      cx,
      cy + 24,
    );
    ctx.textAlign = 'left';
  },

  _dictionary(ctx, w, h) {
    const wide = w >= 760;
    const x = wide ? 28 : 20;
    const y = wide ? 42 : h * 0.56;
    const panelW = wide ? Math.min(255, w * 0.30) : w - 40;
    const rowH = wide ? 35 : 25;
    ctx.fillStyle = wash(PIG.ash, 0.70);
    ctx.font = '9px monospace';
    ctx.fillText('HAND DICTIONARY · POSE / WORD / EFFECT', x, y - 14);
    ctx.strokeStyle = wash(PIG.rule || PIG.ash, 0.32);
    ctx.strokeRect(x, y, panelW, rowH * (wide ? POSE_ORDER.length : 4));
    for (let i = 0; i < POSE_ORDER.length; i++) {
      const pose = POSE_ORDER[i];
      const entry = HAND_DICTIONARY[pose];
      const col = wide ? 0 : Math.floor(i / 4);
      const row = wide ? i : i % 4;
      const colW = wide ? panelW : panelW / 2;
      const rx = x + col * colW;
      const ry = y + row * rowH;
      if (pose === grammar.pose && grammar.hands.length) {
        ctx.fillStyle = wash(PIG.amber, 0.12);
        ctx.fillRect(rx, ry, colW, rowH);
      }
      ctx.strokeStyle = wash(PIG.ash, 0.15);
      ctx.beginPath();
      ctx.moveTo(rx, ry + rowH);
      ctx.lineTo(rx + colW, ry + rowH);
      ctx.stroke();
      ctx.fillStyle = wash(
        pose === grammar.pose && grammar.hands.length ? PIG.amber : PIG.ivory,
        0.82,
      );
      ctx.font = '9px monospace';
      ctx.fillText(pose.toUpperCase().padEnd(6), rx + 8, ry + (wide ? 13 : 16));
      ctx.fillStyle = wash(PIG.ivory, 0.70);
      ctx.fillText(entry.word, rx + (wide ? 74 : 62), ry + (wide ? 13 : 16));
      if (wide) {
        ctx.fillStyle = wash(PIG.ash, 0.58);
        ctx.fillText(entry.meaning, rx + 8, ry + 27);
      }
    }
  },

  _statusLine(ctx, w, h) {
    ctx.textAlign = 'center';
    ctx.font = '9px monospace';
    ctx.fillStyle = wash(this._status === 'OBSERVING' ? PIG.copper : PIG.amber, 0.78);
    ctx.fillText(this._status, w / 2, h - 36);
    ctx.fillStyle = wash(PIG.ash, 0.68);
    ctx.fillText(this._detail, w / 2, h - 20);
    ctx.textAlign = 'left';
  },
};

export default handmade;
