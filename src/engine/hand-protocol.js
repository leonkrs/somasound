// HANDMADE - hybrid hand grammar.
//
// Two contextual layers:
//   HOME        a neutral selector. Tracking and hover stay visible while the
//               existing acoustic field holds unchanged.
//   CONTINUOUS  after a station is entered, the hand moves a smoothed musical
//               bed - horizontal is pitch, vertical is brightness, hand size
//               is intensity, pinch is focus, and a second hand opens relation.
//   STATIONS    a visible grammar on top. Position enters a station (one hand,
//               every station), an object appears, a held pinch SHAPES that one
//               facet with precision, a fist HOLDS the sound and marks the
//               state, a swipe moves on, an open palm at HOME releases.
//
// Nothing here claims a fist makes an independent sounding layer: a fist holds
// the current sound and files a state snapshot. Mark recall is not implemented.

import { PhraseRecorder } from './hand-phrase.js';
import { timeAdjustedAlpha } from './hand-tracking-clock.js';

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

export const HAND_GRAMMAR_VERSION = '2.8.0';

export const STATIONS = Object.freeze([
  { id: 'aperture', label: 'APERTURE', x: 0.24, y: 0.28, hands: 1, depth: 'FOUNDATION', object: 'FILTER IRIS' },
  { id: 'space', label: 'SPACE', x: 0.50, y: 0.19, hands: 2, depth: 'RELATIONAL', object: 'ROOM' },
  { id: 'binaural', label: 'BINAURAL', x: 0.76, y: 0.28, hands: 2, depth: 'RELATIONAL', object: 'TWIN FIELD' },
  { id: 'spectrum', label: 'SPECTRUM', x: 0.76, y: 0.63, hands: 1, depth: 'DEEP', object: 'PARTIAL COMB' },
  { id: 'nodes', label: 'NODES', x: 0.50, y: 0.74, hands: 1, depth: 'EMERGENT', object: 'VOICE CONSTELLATION' },
  { id: 'master', label: 'MASTER', x: 0.24, y: 0.63, hands: 2, depth: 'GUARDED', object: 'SOURCE' },
]);

// stations whose object OWNS the voices; while one of these is grabbed, the
// continuous bed leaves the voices to the station (but still shapes timbre)
const VOICE_STATIONS = new Set(['nodes', 'binaural', 'master']);

// FINGER-ADDRESSABLE FACETS — the instrument, not a menu. At HOME, which finger
// meets the thumb selects a facet. Inside it, every pinch shapes that selected
// noun until HOME is explicitly recalled. (BINAURAL/MASTER stay relational.)
const FINGER_FACET = Object.freeze({ index: 'aperture', middle: 'space', ring: 'spectrum', pinky: 'nodes' });
const FINGER_TIP = Object.freeze({ index: 8, middle: 12, ring: 16, pinky: 20 });
export const STATION_FINGER = Object.freeze({ aperture: 'INDEX', space: 'MIDDLE', spectrum: 'RING', nodes: 'PINKY' });

const PALM = [0, 5, 9, 13, 17];
const TIPS = [8, 12, 16, 20];

// A aeolian across three registers - horizontal motion is musical before it is
// precise: every position resolves to a note in the vocabulary
const SCALE = [];
for (let octave = 0; octave < 3; octave++)
  for (const step of [0, 2, 3, 5, 7, 8, 10]) SCALE.push(45 + octave * 12 + step);

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const noteName = midi => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

// pose -> the chord the continuous bed voices. A fist is not here: it HOLDS.
const CHORDS = Object.freeze({
  point: { word: 'VOICE', offsets: [0] },
  peace: { word: 'FIFTH', offsets: [0, 7] },
  three: { word: 'TRIAD', offsets: [0, 3, 7] },
  open: { word: 'FIELD', offsets: [0, 7, 12] },
  thumb: { word: 'LIFT', offsets: [12] },
  claw: { word: 'SUSPEND', offsets: [0, 2, 7] },
  L: { word: 'WIDE', offsets: [0, 7, 12] },
});

// THE GRAMMAR DICTIONARY — the codex, as data (contract §9: "the mudra-chart
// moment; it should read as a plate from a manual, always one tap away"). One
// source of truth the in-lens codex renders and the tests read. Each row is a
// glyph kind (drawn by the visuals), a name, and a one-line meaning; station
// rows derive straight from STATIONS so the manual can never drift from the
// instrument it documents.
// The codex is written as a GRAMMAR, not a control map: each row says what kind
// of musical sentence the gesture makes, not merely which knob it turns.
export const GRAMMAR_CODEX = Object.freeze([
  {
    title: 'PLAY · AFTER A STATION IS ENTERED',
    note: 'HOME holds the field; movement sounds only inside',
    rows: [
      { glyph: 'move',    name: 'MOVE',      meaning: 'THE HAND SOUNDS AS IT GOES — PITCH RISES, LIGHT OPENS' },
      { glyph: 'size',    name: 'NEAR / FAR', meaning: 'COMING CLOSER PRESSES HARDER — SCALE AND INTENSITY' },
      { glyph: 'pinch',   name: 'PINCH',     meaning: 'ISOLATES A REGION MOVEMENT REVEALED — FOCUS' },
      { glyph: 'twohand', name: 'TWO HANDS', meaning: 'ESTABLISHES A RELATION — DISTANCE, ORBIT, UNION' },
      { glyph: 'motion',  name: 'MOTION',    meaning: 'A FAST PASS STRIKES ONE ACCENT' },
      { glyph: 'pose',    name: 'POSE',      meaning: 'NAMES THE CHORD — VOICE · FIFTH · TRIAD · FIELD · SUSPEND' },
    ],
  },
  {
    title: 'GRAMMAR · MOVEMENT BECOMES A SENTENCE',
    note: 'gesture gives meaning; returning develops what was inscribed',
    rows: [
      { glyph: 'enter', name: 'ENTER',        meaning: 'AN INTENTIONAL ACT — ADDRESS ONE STATION, HOLD 700MS' },
      { glyph: 'pinch', name: 'PINCH / SHAPE', meaning: 'AT HOME IT ADDRESSES; INSIDE, IT SHAPES THE SELECTED OBJECT' },
      { glyph: 'fist',  name: 'FIST',         meaning: 'HOLDS NOW — A SHORT HOLD MARKS, A LONG HOLD WRITES THE TRAJECTORY' },
      { glyph: 'swipe', name: 'SWIPE',        meaning: 'TRAVERSAL — MOVE TO ANOTHER STATION' },
      { glyph: 'home',  name: 'OPEN @ HOME',  meaning: 'OPEN RELEASES THE GRIP; ONLY HOME RETURNS TO THE CONSTELLATION' },

    ],
  },
  {
    title: 'STATIONS · PINCH A FINGER TO ADDRESS ONE',
    note: 'index · middle · ring · pinky — two hands for the relational',
    rows: STATIONS.map(st => ({
      glyph: `station:${st.id}`,
      name: st.label,
      meaning: `${STATION_FINGER[st.id] ? STATION_FINGER[st.id] + ' · ' : '2 HANDS · '}${st.object} · ${st.depth}`,
    })),
  },
  {
    title: 'RELATION · THE SECOND HAND',
    note: 'not a second control — a relationship; its pose names which',
    rows: [
      { glyph: 'mirror',       name: 'MIRROR',       meaning: '2ND HAND OPEN — A SYMMETRIC FIELD, WIDENING AS THE HANDS PART' },
      { glyph: 'counterpoint', name: 'COUNTERPOINT', meaning: '2ND HAND PINCH — AN INDEPENDENT PARTNER VOICE' },
      { glyph: 'bind',         name: 'BIND',         meaning: '2ND HAND FIST — THE PARTNER LOCKS TO THE PRIMARY, MOVING TOGETHER' },
      { glyph: 'm01',          name: 'M-01 · FOCUS', meaning: 'CONTACT + THREE FINGERS — QUANTIZED, PRECISE SHAPING' },
      { glyph: 'm02',          name: 'M-02 · UNION', meaning: 'TWO HANDS CONVERGE — THE FIELDS BIND, AND BINAURAL OPENS' },
    ],
  },
]);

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
    this.primaryIndex = 0;
    this.phase = 'home';
    this.stationIndex = -1;
    this.hoverIndex = -1;
    this.hoverProgress = 0;
    this.pose = 'open';
    this.pendingPose = 'open';
    this.grabbed = false;
    this.grabConfidence = 0;
    this.held = false;
    this.confidence = 0;
    this.intention = 'CHOOSE A STATION';
    this.phrase = 'HOME HOLDS THE FIELD - ENTER A STATION TO PLAY';
    // the four-layer feedback (contract §9): believed gesture · selected object ·
    // changing parameter — always readable while a hand is tracked
    this.feedback = { hands: 0, gesture: 'NO HAND', confidence: 0, object: '—', param: 'THE LAST STATE HOLDS', modifier: null, uncertain: false };
    this.mudra = { code: null, confidence: 0, meaning: '' };
    this.mudraProgress = 0;
    this.focusUntil = 0;
    this.unionUntil = 0;
    this.marks = [];
    // the compositional layer: a rolling trace of the sounding hand, and the
    // phrases the fist inscribes from it (STATE -> PHRASE -> RELATION)
    this.recorder = new PhraseRecorder();
    this._present = false;
    this.nodes = [];
    this.selectedNode = -1;
    this.sculpt = [1, 0.72, 0.48, 0.34, 0.25, 0.19, 0.14, 0.10, 0.08, 0.06, 0.04, 0.03];
    // the continuous, smoothed signals under everything
    this.signals = { pitch: 0.5, brightness: 0.5, intensity: 0.35, pinch: 0, span: 0.18, motion: 0, relation: 'SOLO' };
    // the two-hand relation (law 7): the SECOND hand is a relationship, not a
    // second control — MIRROR (open), COUNTERPOINT (pinch), BIND (fist)
    this.relation = 'SOLO';
    this.relationHand = null;
    this._bindRatio = null;
    this._relationSeenAt = -Infinity;
    this._relationCandidate = null;
    this._relationCandidateSince = 0;
    this.relationGrace = false;
    // the finger-addressable facet grip (index/middle/ring/pinky -> a facet)
    this._fingerLatch = false;
    this._fingerGripping = false;
    this._gripFinger = null;
    this.note = { midi: SCALE[Math.floor(SCALE.length / 2)], freq: midiToFreq(SCALE[Math.floor(SCALE.length / 2)]), word: 'FIELD' };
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
    this._fistPhraseLatched = false;
    this._homeSince = 0;
    this._releasing = false;
    this._mudraSince = 0;
    this._mudraCode = null;
    this._mudraLatched = false;
    this._lastPalm = null;
    this._lastSignalAt = null;
    this._lastSwipe = -Infinity;
    this._wasGrabbed = false;
    this._grabLatch = false;
    this._primaryAnchor = null;
    this._lastAccent = -Infinity;
    this._accentUntil = 0;
    this._accentPlayed = false;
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
  get primary() { return this.observed[this.primaryIndex] || null; }

  // the continuous bed leaves the voices alone while a voice-owning station is
  // actively grabbed; otherwise it always voices the pose chord
  _voicesOwned() {
    return this.phase === 'playing' && this.grabbed && this.station && VOICE_STATIONS.has(this.station.id);
  }

  resetPresence() {
    this.hands = [];
    this.observed = [];
    this.hoverIndex = -1;
    this.hoverProgress = 0;
    this.grabbed = false;
    this.grabConfidence = 0;
    this.held = false;
    this._grabLatch = false;
    this._lastPalm = null;
    this._lastSignalAt = null;
    this._wasGrabbed = false;
    this._primaryAnchor = null;
    // transient timers cleared, so a returning hand starts a fresh gesture
    this._hoverSince = 0;
    this._pendingSince = 0;
    this._fistSince = 0;
    this._fistLatched = false;
    this._fistPhraseLatched = false;
    this._homeSince = 0;
    this._releasing = false;
    this._mudraSince = 0;
    this._mudraCode = null;
    this._mudraLatched = false;
    this.mudraProgress = 0;
    this._accentUntil = 0;
    this._accentPlayed = false;
    this._present = false;                 // a returning hand opens a fresh phrase
    this.relation = 'SOLO';
    this.relationHand = null;
    this._bindRatio = null;
    this._relationSeenAt = -Infinity;
    this._relationCandidate = null;
    this._relationCandidateSince = 0;
    this.relationGrace = false;
    this._fingerLatch = false;
    this._fingerGripping = false;
    this._gripFinger = null;
    this.signals.motion = 0;
    this.intention = this.phase === 'home' ? 'CHOOSE A STATION' : 'LISTEN';
    this.phrase = 'NO HAND - THE LAST STATE HOLDS';
    this.feedback = { hands: 0, gesture: 'NO HAND', confidence: 0, object: '—', param: 'THE LAST STATE HOLDS', modifier: null, uncertain: false };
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
    this._selectPrimary();
    if (!this._present) { this.recorder.markSegment(this._now); this._present = true; }
    const primary = this.primary;
    this._stabilizePose(primary.pose);
    this.mudra = inferMudra(this.observed);
    this._updateMudra();
    this._readRelation();                             // the second hand's relationship
    this._readSignals(primary, this._now);
    this._applyContinuous();                          // the bed - always
    // the hand IS the instrument: a finger-pinch grips a facet directly. When no
    // finger is gripping, the spatial constellation still works as a fallback.
    if (!this._updateFingerFacet(primary)) {
      if (this.phase === 'home') this._updateHome(primary);
      else this._updatePlaying(primary);               // stations refine on top
    }
    this._composeFeedback();                           // the four-layer readout, from the frame just resolved
    if (!this.recorder.isReplaying) this._recordTrace(primary);  // the handprint — one sample per frame
    this._lastPalm = { x: primary.m.sx, y: primary.m.py, t: this._now };
    if (this.onChange && this._now - this._lastNotify > 0.12) {
      this._lastNotify = this._now;
      this.onChange();
    }
  }

  // keep the primary (intent) hand stable when hands cross: pick the observed
  // hand nearest to where the primary was last frame
  _selectPrimary() {
    if (this.observed.length === 1) {
      this.primaryIndex = 0;
    } else if (this._primaryAnchor) {
      let best = this.observed.length - 1, distance = Infinity;
      this.observed.forEach((hand, index) => {
        const d = Math.hypot(hand.m.sx - this._primaryAnchor.x, hand.m.py - this._primaryAnchor.y);
        if (d < distance) { distance = d; best = index; }
      });
      this.primaryIndex = best;
    } else {
      this.primaryIndex = this.observed.length - 1;
    }
    const p = this.observed[this.primaryIndex];
    this._primaryAnchor = { x: p.m.sx, y: p.m.py };
  }

  _stabilizePose(rawPose) {
    if (rawPose !== this.pendingPose) {
      this.pendingPose = rawPose;
      this._pendingSince = this._now;
    } else if (rawPose !== this.pose && this._now - this._pendingSince >= 0.18) {
      this.pose = rawPose;
    }
  }

  // ---- the continuous, smoothed musical bed ----
  _readSignals(primary, now) {
    const m = primary.m;
    const S = this.signals;
    const size = Number.isFinite(m.size) ? m.size : 0.16;
    const elapsedMs = this._lastSignalAt === null ? 1000 / 30 : Math.max(0, (now - this._lastSignalAt) * 1000);
    this._lastSignalAt = now;
    const smooth = referenceAlpha => timeAdjustedAlpha(referenceAlpha, elapsedMs);
    S.pitch = lerp(S.pitch, clamp(m.sx), smooth(0.22));
    S.brightness = lerp(S.brightness, clamp(1 - m.py), smooth(0.18));
    S.intensity = lerp(S.intensity, clamp((size - 0.075) / 0.22), smooth(0.16));
    S.pinch = lerp(S.pinch, clamp(m.pinch), smooth(0.25));
    if (this.observed.length >= 2) {
      const a = this.observed[0].m, b = this.observed[1].m;
      S.span = clamp(Math.hypot(a.sx - b.sx, a.py - b.py));
      S.relation = S.span < 0.20 ? 'UNION' : S.span > 0.52 ? 'EXPAND' : 'WITH';
    } else {
      S.span = lerp(S.span, 0.18, smooth(0.12));
      S.relation = 'SOLO';
    }
    if (this._lastPalm) {
      const dt = Math.max(1 / 120, now - this._lastPalm.t);
      const speed = Math.hypot(m.sx - this._lastPalm.x, m.py - this._lastPalm.y) / dt;
      S.motion = lerp(S.motion, clamp(speed / 2.2), smooth(0.25));
      if (speed > 1.55 && now - this._lastAccent > 0.42) {
        this._lastAccent = now;
        this._accentUntil = now + 0.28;
        this._accentPlayed = false;
      }
    }
  }

  // LAW 7 — the second hand is a relationship, not a second control. Its POSE
  // names which of three the field is in: MIRROR (open, symmetric field),
  // COUNTERPOINT (pinch, an independent partner voice), BIND (fist, the partner
  // locks to the primary and both evolve together).
  _readRelation() {
    if (this.observed.length < 2) {
      this.relationGrace = this.relation !== 'SOLO' && this._now - this._relationSeenAt <= 0.24;
      if (this.relationGrace) return;
      this.relation = 'SOLO';
      this.relationHand = null;
      this._bindRatio = null;
      this._relationCandidate = null;
      return;
    }
    const other = this.observed[this.primaryIndex === 0 ? 1 : 0];
    this.relationHand = other;
    this._relationSeenAt = this._now;
    this.relationGrace = false;
    const next = other.pose === 'fist' ? 'BIND' : (other.m.pinch > 0.6 ? 'COUNTERPOINT' : 'MIRROR');
    if (this.relation === 'SOLO') {
      this.relation = next;
      this._relationCandidate = null;
    } else if (next !== this.relation) {
      if (this._relationCandidate !== next) {
        this._relationCandidate = next;
        this._relationCandidateSince = this._now;
        return;
      }
      if (this._now - this._relationCandidateSince < 0.16) return;
      this.relation = next;
      this._relationCandidate = null;
    } else {
      this._relationCandidate = null;
    }
    if (this.relation !== 'BIND') this._bindRatio = null; // leaving BIND forgets the locked interval
  }

  _applyContinuous() {
    const a = this.audio;
    if (!a) return;
    if (this.phase === 'home') return; // HOME is a neutral selector; the sounding field holds
    if (this.recorder.isReplaying) return; // a ghost is retracing - the bed yields to it
    if (this.pose === 'fist' || this.held) return; // a fist holds - the bed does not move
    const S = this.signals;
    const twoHand = this.relation !== 'SOLO';
    // the named relation shapes the width; a lone hand keeps the gentle default
    const spread = !twoHand ? 0.38
      : this.relation === 'MIRROR' ? clamp(0.12 + S.span * 1.3)       // apart opens the field symmetrically
      : this.relation === 'COUNTERPOINT' ? 0.5                        // two voices, held apart
      : 0.2;                                                          // BIND locks it narrow
    const space = !twoHand ? clamp((S.span + 0.18) * 0.85) : S.span;
    a.setCutoff?.(Math.round(260 * Math.pow(28, S.brightness)));
    a.setResonance?.(round(0.75 + S.pinch * 5.2, 2));
    a.setDrive?.(round(1.04 + S.intensity * 0.72, 2));
    a.setChamber?.(round(0.16 + space * 0.68, 2));
    a.setEcho?.(round(0.04 + space * 0.34, 2));
    a.setSuiteSpread?.(round(spread, 2));
    a.setShimmer?.(this.pose === 'thumb' ? 0.22 + S.intensity * 0.25 : S.brightness > 0.82 ? 0.10 : 0);

    if (!this._voicesOwned() && Array.isArray(a.voices)) {
      const def = CHORDS[this.pose] || CHORDS.open;
      const scaleIndex = clamp(Math.round(S.pitch * (SCALE.length - 1)), 0, SCALE.length - 1);
      const midi = SCALE[scaleIndex];
      const level = 0.10 + S.intensity * 0.48;
      const gains = [1, 0.70, 0.52];
      const pans = def.offsets.length <= 1 ? [0] : [-spread, 0, spread];
      for (let i = 0; i < a.voices.length; i++) {
        const offset = def.offsets[i];
        if (offset === undefined) { a.setVoice?.(i, { on: false }); continue; }
        a.setVoice?.(i, {
          on: true,
          freq: round(midiToFreq(midi + offset), 2),
          level: round(level * (gains[i] ?? 0.4), 3),
          pan: round(pans[i] || 0, 2),
        });
      }
      this.note = { midi, freq: midiToFreq(midi + (def.offsets[0] || 0)), word: def.word };
      // Inside a station, the second hand can establish an independent partner
      // voice (COUNTERPOINT) or a locked, parallel one (BIND).
      if (this.relation !== 'SOLO') this._applyPartner(a);
    }

    // motion strikes an accent, once per gesture, only while sounding
    if (this._now < this._accentUntil && !this._accentPlayed && a.engaged) {
      this._accentPlayed = true;
      const p = a.strike?.(this.note.freq, 0.22 + S.intensity * 0.40);
      if (p?.catch) p.catch(() => {});
    }
  }

  // the partner voice the second hand drives. COUNTERPOINT: an independent line
  // (its own pitch and level). BIND: the interval is captured once, then the
  // partner tracks the primary in parallel — two states evolving together.
  _applyPartner(a) {
    const other = this.relationHand;
    if (!other || !Array.isArray(a.voices) || a.voices.length < 2) return;
    const idx = a.voices.length - 1;
    if (this.relation === 'COUNTERPOINT') {
      const si = clamp(Math.round(other.m.sx * (SCALE.length - 1)), 0, SCALE.length - 1);
      a.setVoice?.(idx, {
        on: true,
        freq: round(midiToFreq(SCALE[si]), 2),
        level: round(0.06 + clamp(1 - other.m.py) * 0.4, 3),
        pan: round((other.m.sx - 0.5) * 1.4, 2),
      });
    } else if (this.relation === 'BIND') {
      const pf = this.note?.freq || a.voices[0]?.freq || 220;
      if (this._bindRatio == null) {
        const si = clamp(Math.round(other.m.sx * (SCALE.length - 1)), 0, SCALE.length - 1);
        this._bindRatio = clamp(midiToFreq(SCALE[si]) / pf, 0.25, 4);
      }
      a.setVoice?.(idx, {
        on: true,
        freq: round(pf * this._bindRatio, 2),
        level: round(0.10 + this.signals.intensity * 0.30, 3),
        pan: 0,
      });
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
      if (this.phase === 'home') this.enterStation(1, 'M-02');
    }
  }

  _updateHome(primary) {
    const nearest = nearestStation(primary, this.aspect);
    if (nearest.distance > 0.075) {
      this.hoverIndex = -1;
      this.hoverProgress = 0;
      this._hoverSince = this._now;
      this.confidence = clamp(1 - nearest.distance / 0.35) * 0.45;
      this.intention = 'THE FIELD FOLLOWS YOUR HAND';
      this.phrase = 'MOVE INTO A STATION AND HOLD TO ENTER';
      return;
    }
    // one hand enters every station; a second hand is only needed to SHAPE a
    // relational object once inside
    if (nearest.index !== this.hoverIndex) {
      this.hoverIndex = nearest.index;
      this._hoverSince = this._now;
    }
    const station = STATIONS[nearest.index];
    this.hoverProgress = clamp((this._now - this._hoverSince) / 0.70);
    this.confidence = 0.68 + this.hoverProgress * 0.32;
    const relational = station.hands > 1 ? ` - ${station.hands} HANDS TO SHAPE` : '';
    this.intention = `ENTER ${station.label}`;
    this.phrase = `${station.object} - HOLD ${Math.round(this.hoverProgress * 100)}%${relational}`;
    if (this.hoverProgress >= 1) this.enterStation(nearest.index, 'HOLD');
  }

  enterStation(index, via = 'HOLD') {
    this.stationIndex = (index + STATIONS.length) % STATIONS.length;
    this.phase = 'playing';
    this.hoverIndex = -1;
    this.hoverProgress = 0;
    this.grabbed = false;
    this._grabLatch = false;
    this._wasGrabbed = false;
    if (via !== 'PINCH') {
      this._fingerLatch = false;
      this._fingerGripping = false;
      this._gripFinger = null;
    }
    this.selectedNode = -1;
    if (this.station.id === 'nodes') this._ensureNodes();
    if (this.station.id === 'master' && this.audio?.voices) {
      this._masterBase = this.audio.voices.map(v => v.level);
      this.values.master.armed = false;
    }
    this.recorder.markSegment(this._now);  // a new phrase segment begins here
    this.intention = `${via} - ${this.station.label}`;
    this.phrase = `${this.station.object} APPEARS - PINCH TO SHAPE, FIST TO HOLD`;
  }

  releaseHome() {
    this.phase = 'home';
    this.stationIndex = -1;
    this.grabbed = false;
    this._grabLatch = false;
    this._fingerLatch = false;
    this._fingerGripping = false;
    this._gripFinger = null;
    this.selectedNode = -1;
    this.recorder.markSegment(this._now);  // releasing opens a fresh phrase segment
    this.intention = 'RELEASE - HOME';
    this.phrase = 'THE FIELD HOLDS - CHOOSE A STATION TO PLAY AGAIN';
  }

  // which finger meets the thumb, and how firmly (0..1). Needs real landmarks —
  // a hand with no lm (a test stub, a lost hand) reports no finger, so the
  // spatial fallback and the unit tests keep their meaning.
  _readFinger(primary) {
    const lm = primary && primary.lm;
    if (!lm || primary.pose === 'fist') return { finger: null, contact: 0 };
    const size = (primary.m && primary.m.size) || 0.16;
    let best = null, bestC = 0;
    for (const f in FINGER_TIP) {
      const t = FINGER_TIP[f];
      const d = Math.hypot(lm[4].x - lm[t].x, lm[4].y - lm[t].y) / size;
      const c = clamp((0.50 - d) / 0.34);
      if (c > bestC) { bestC = c; best = f; }
    }
    return { finger: best, contact: bestC };
  }

  // a finger-pinch grips its facet (enter + grab in one gesture); opening the
  // hand releases it. Returns true when it owns the frame.
  _updateFingerFacet(primary) {
    const grip = this._readFinger(primary);
    // Finger contact addresses a facet only at HOME. Once a station is selected,
    // every pinch shapes that noun until HOME is explicitly recalled.
    if (this.phase !== 'home') {
      if (this._fingerGripping && grip.contact < 0.55) {
        this._fingerLatch = false;
        this._fingerGripping = false;
        this._gripFinger = null;
      }
      return false;
    }
    if (!this._fingerLatch && grip.contact >= 0.68) this._fingerLatch = true;
    else if (this._fingerLatch && grip.contact < 0.55) this._fingerLatch = false;
    const gripping = this._fingerLatch && !!grip.finger;
    if (!gripping) {
      if (this._fingerGripping) { this._fingerGripping = false; this._gripFinger = null; }
      return false;                       // hand open — let the fallback flow run
    }
    const facet = FINGER_FACET[grip.finger];
    const idx = STATIONS.findIndex(s => s.id === facet);
    if (idx < 0) return false;
    if (this.phase !== 'playing' || this.stationIndex !== idx) this.enterStation(idx, 'PINCH');
    this._fingerGripping = true;
    this._gripFinger = grip.finger;
    this.grabbed = true;
    this._grabLatch = true;
    this._wasGrabbed = true;
    this.grabConfidence = grip.contact;
    this.confidence = grip.contact;
    this.intention = `SHAPE ${this.station.object}`;
    this._applyStation(primary);
    return true;
  }

  _updatePlaying(primary) {
    if (this._updateHomeRelease(primary)) return;
    const pinchHands = this.observed.filter(hand => hand.m.pinch > 0.62);
    const raw = this.station.id === 'master'
      ? (pinchHands.length >= 2 ? Math.min(...pinchHands.map(h => h.m.pinch)) : 0)
      : primary.m.pinch;
    this.grabConfidence = raw;
    // pinch hysteresis: engage at 0.68, only release under 0.55, so jitter in
    // the contact does not chatter the grab
    if (!this._grabLatch && raw >= 0.68) this._grabLatch = true;
    else if (this._grabLatch && raw < 0.55) this._grabLatch = false;
    this.grabbed = this._grabLatch && this.pose !== 'fist';
    if (this._updateFreeze(primary)) return;
    if (!this.grabbed && this._updateSwipe(primary)) return;
    if (this.grabbed) {
      this.confidence = this.grabConfidence;
      this.intention = `SHAPE ${this.station.object}`;
      this._applyStation(primary);
    } else {
      this.confidence = Math.max(0.4, this.grabConfidence);
      this.intention = this.grabConfidence > 0.4 ? 'HOLD THE CONTACT TO SHAPE' : 'THE FIELD FOLLOWS - PINCH TO SHAPE';
      this.phrase = this.station.id === 'master'
        ? 'GUARDED - TWO PINCHES ARM THE SOURCE'
        : `${this.station.label} FOLLOWS YOUR HAND - PINCH TO SHAPE IT`;
    }
    this._wasGrabbed = this.grabbed;
  }

  _updateHomeRelease(primary) {
    const inside = primary.m.sx < 0.17 && primary.m.py < 0.18 && this.pose === 'open';
    this._releasing = inside;
    if (!inside) { this._homeSince = 0; return false; }
    if (!this._homeSince) this._homeSince = this._now;
    const progress = clamp((this._now - this._homeSince) / 0.80);
    this.intention = `RELEASE HOME ${Math.round(progress * 100)}%`;
    this.confidence = 0.7 + progress * 0.3;
    if (progress >= 1) this.releaseHome();
    return true;
  }

  // a fist HOLDS the current sound immediately; then two thresholds — a short
  // hold MARKS the state (the point), a longer hold INSCRIBES the trajectory
  // that reached it (the phrase). State vs trajectory, in one gesture.
  _updateFreeze(primary) {
    if (this.pose !== 'fist') {
      this._fistSince = 0;
      this._fistLatched = false;
      this._fistPhraseLatched = false;
      this.held = false;
      return false;
    }
    this.held = true; // the continuous bed stops moving the sound
    if (!this._fistSince) this._fistSince = this._now;
    const markProg = clamp((this._now - this._fistSince) / 0.65);
    const phraseProg = clamp((this._now - this._fistSince) / 1.5);
    this.confidence = 0.72 + markProg * 0.28;
    if (markProg >= 1 && !this._fistLatched) {
      this._fistLatched = true;
      this._mark(primary);
    }
    if (phraseProg >= 1 && !this._fistPhraseLatched) {
      this._fistPhraseLatched = true;
      this._inscribePhrase();
    } else if (this._fistLatched && !this._fistPhraseLatched && phraseProg > 0.55) {
      // the mark's confirmation shows first; then the trajectory prompt takes over
      this.intention = `INSCRIBE ${Math.round(phraseProg * 100)}%`;
      this.phrase = 'KEEP THE FIST CLOSED TO WRITE THE TRAJECTORY AS A PHRASE';
    } else if (!this._fistLatched) {
      this.intention = `HOLD ${Math.round(markProg * 100)}%`;
      this.phrase = 'THE FIST HOLDS THE SOUND - KEEP IT CLOSED TO MARK THIS STATE';
    }
    return true;
  }

  // inscribe the preceding trajectory into a phrase (law 6, trajectory arm).
  // Law 8: returning to a station DEVELOPS its phrase, it does not reset it.
  _inscribePhrase() {
    const station = this.station ? this.station.id : 'home';
    const ph = this.recorder.inscribe(this._now, station);
    if (!ph) {
      this.phrase = 'TOO SHORT TO INSCRIBE - MOVE FIRST, THEN HOLD THE FIST';
      return;
    }
    this.intention = ph.generations > 1
      ? `PHRASE DEVELOPED - ${station.toUpperCase()} · GEN ${ph.generations}`
      : `PHRASE INSCRIBED - ${station.toUpperCase()}`;
    this.phrase = 'THE TRAJECTORY IS WRITTEN - OPEN TO RELEASE, GHOST TO REPLAY';
  }

  _mark(primary) {
    const snapshot = {
      id: `${this.station.id}-${Math.round(this._now * 1000)}`,
      station: this.station.id,
      label: this.station.label,
      x: primary.m.sx,
      y: primary.m.py,
      values: structuredClone(this.values[this.station.id]),
      created: this._now,
    };
    this.marks.push(snapshot);
    if (this.marks.length > 8) this.marks.shift();
    this.intention = `STATE MARKED - ${this.station.label} ${this.marks.length}`;
    this.phrase = 'A MARK FILED FROM THIS STATE';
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
      this.phrase = 'SPACE FOLLOWS ONE HAND - A SECOND HAND SETS THE ROOM';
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
      this.phrase = 'BINAURAL FOLLOWS ONE HAND - A SECOND HAND SETS THE BEAT';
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

  // ---- the four-layer feedback (contract §9) ----
  // selected sonic object + changing parameter for the active station, formatted
  // with units so the readout states a measurement, never a mood
  _stationFeedback() {
    const st = this.station;
    if (!st) return { object: 'HOME', param: '—' };
    const v = this.values[st.id];
    switch (st.id) {
      case 'aperture': return { object: 'APERTURE · FILTER IRIS', param: `IRIS ${v.cutoff} HZ · Q ${v.resonance}` };
      case 'space':    return { object: 'SPACE · ROOM', param: `ROOM ${Math.round(v.chamber * 100)} · ECHO ${Math.round(v.echo * 100)}` };
      case 'binaural': return { object: 'BINAURAL · TWIN FIELD', param: `BEAT ${v.beat.toFixed(1)} HZ` };
      case 'spectrum': return { object: `SPECTRUM · PARTIAL ${v.partial}`, param: `AMPLITUDE ${Math.round(v.amplitude * 100)}` };
      case 'nodes': {
        const n = this.selectedNode >= 0 ? this.nodes[this.selectedNode] : null;
        return { object: `NODES · N${(this.selectedNode >= 0 ? this.selectedNode : 0) + 1}`,
                 param: n ? `${n.freq.toFixed(1)} HZ · BODY ${Math.round(n.level * 100)}` : 'SELECT A NODE' };
      }
      case 'master':   return { object: 'MASTER · SOURCE', param: v.armed ? `LEVEL ${Math.round(v.level * 100)}` : 'GUARDED' };
      default:         return { object: st.label, param: '—' };
    }
  }

  // resolve the believed gesture, its selected object and its changing parameter
  // from the frame just processed. Never guesses silently: a borderline pinch
  // reads UNCERTAIN, and a lost hand reads NO HAND — the line never disappears.
  _composeFeedback() {
    const hands = this.observed.length;
    if (!hands) {
      this.feedback = { hands: 0, gesture: 'NO HAND', confidence: 0, object: '—', param: 'THE LAST STATE HOLDS', modifier: null, uncertain: false };
      return;
    }
    let gesture, object, param, uncertain = false;
    if (this.phase === 'home') {
      if (this.hoverIndex >= 0) {
        const st = STATIONS[this.hoverIndex];
        gesture = 'ENTER';
        object = `${st.label} · ${st.object}`;
        param = `HOLD ${Math.round(this.hoverProgress * 100)}%`;
      } else {
        gesture = 'READY';
        object = 'FIELD HOLDS';
        param = 'ENTER A STATION';
      }
    } else {
      const sf = this._stationFeedback();
      object = sf.object;
      param = sf.param;
      if (this.pose === 'fist' || this.held) {
        gesture = 'HOLD';
      } else if (this._releasing) {
        gesture = 'RELEASE';
        object = this.station ? this.station.label : 'HOME';
        param = `HOME ${Math.round(clamp((this._now - this._homeSince) / 0.80) * 100)}%`;
      } else if (this.grabbed) {
        gesture = 'PINCH';
      } else {
        gesture = 'MOVE';
        // a contact hovering in the hysteresis band is a gesture we are not sure
        // of yet — say so rather than committing to PINCH or dropping to MOVE
        if (this.grabConfidence > 0.30 && this.grabConfidence < 0.68) uncertain = true;
      }
    }
    // two hands name a relation; a finger-grip names its finger; else a mudra
    const modifier = this.relation !== 'SOLO' ? this.relation
      : this._gripFinger ? this._gripFinger.toUpperCase()
      : this.focused ? 'FOCUS' : this.united ? 'UNION' : null;
    this.feedback = { hands, gesture, confidence: this.confidence, object, param, modifier, uncertain };
  }

  // the canonical readout line (contract §9): `PINCH 82% — VOICE 03 — HARMONIC
  // APERTURE 0.42`. Below threshold it states the uncertainty instead of guessing.
  readout() {
    const f = this.feedback;
    if (!f || f.gesture === 'NO HAND') return 'NO HAND — THE LAST STATE HOLDS';
    const c = Math.round(f.confidence * 100);
    if (f.uncertain) return `UNCERTAIN ${c}% — HOLD THE SHAPE`;
    const mod = f.modifier ? ` · ${f.modifier}` : '';
    return `${f.gesture} ${c}% — ${f.object} — ${f.param}${mod}`;
  }

  // ---- the compositional layer (STATE -> PHRASE -> RELATION) ----

  // one handprint sample: where the hand is, how hard, what it is shaping, and
  // the param snapshot needed to retrace the sound later
  _recordTrace(primary) {
    const a = this.audio;
    const params = {
      cutoff: a?.cutoff ?? this.values.aperture.cutoff,
      resonance: a?.resonance ?? this.values.aperture.resonance,
      drive: a?.drive ?? this.values.aperture.drive,
      chamber: a?.chamber ?? this.values.space.chamber,
      echo: a?.echo ?? this.values.space.echo,
      spread: a?.suiteSpread ?? this.values.space.spread,
    };
    this.recorder.sample({
      t: this._now,
      x: primary.m.sx,
      y: primary.m.py,
      pinch: clamp(primary.m.pinch ?? 0),
      intensity: this.signals.intensity,
      pose: this.pose,
      station: this.station ? this.station.id : null,
      held: this.held,
      note: this.note ? this.note.midi : null,
      event: this.grabbed ? 'shape' : null,
      params,
    });
  }

  // drive the sound from a replaying phrase — the ghost retraces itself. Called
  // every frame by the lens, even with no hand present. Returns the replay
  // frame (for the ghost visuals) or null when the ghost has finished.
  driveReplay(now) {
    const rs = this.recorder.replayState(now);
    if (!rs) return null;
    const a = this.audio;
    if (a && a.engaged) {
      a.setCutoff?.(rs.params.cutoff);
      a.setResonance?.(rs.params.resonance);
      a.setDrive?.(rs.params.drive);
      a.setChamber?.(rs.params.chamber);
      a.setEcho?.(rs.params.echo);
      a.setSuiteSpread?.(rs.params.spread);
    }
    return rs;
  }
}

export const HAND_CONNECTIONS = Object.freeze([
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
]);

export { TAU, clamp, lerp, noteName, SCALE, CHORDS };
