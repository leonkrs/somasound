// Séances — scored programs for the instrument, 10 to 30 minutes.
// A séance is composed deterministically from three things: a PROTOCOL
// (an orientation of the field, not a promise), a DURATION, and a
// READING (the camera's measurement of the operator and the room).
// Same three inputs → the same séance, forever: the plate reproduces
// it. A different person, a different evening → a different piece.
// The seed is you, now.
//
// The composer speaks in named mappings, not mystery: a measured
// respiration sets the opening breath ratio; motility sets how dense
// the arrangement begins; warmth leans the pitch; lux scales the
// aperture; the hour lowers the carrier at night. What cannot be
// explained is not used.

import { SUITES } from './suites.js';

export const PROTOCOLS = [
  {
    id: 'descente',
    name: 'DESCENTE',
    note: 'the long exhale — the field settles',
    families: ['noct', 'berc', 'pedal', 'march'],
    bpm: 72,
    chamberIR: 'deep', chamberLevel: 0.42,
    // breath stations as fractions of the séance: ratio drifts down
    breath: [
      { frac: 0.0, inhale: 4, hold: 0, exhale: 4 },
      { frac: 0.4, inhale: 4, hold: 0, exhale: 6 },
      { frac: 1.0, inhale: 4, hold: 2, exhale: 8 },
    ],
    complexityArc: [3, 1],
    cutoffArc: [2600, 900],
  },
  {
    id: 'immobile',
    name: 'IMMOBILE',
    note: 'stillness study — almost nothing moves',
    families: ['organ', 'pedal', 'chrom'],
    bpm: 60,
    chamberIR: 'grain', chamberLevel: 0.45,
    breath: [
      { frac: 0.0, inhale: 5, hold: 2, exhale: 7 },
      { frac: 1.0, inhale: 6, hold: 3, exhale: 9 },
    ],
    complexityArc: [2, 1],
    cutoffArc: [1400, 1000],
  },
  {
    id: 'aube',
    name: 'AUBE',
    note: 'activation, gently — the field brightens',
    families: ['prel', 'valse', 'etud'],
    bpm: 92,
    chamberIR: 'glass', chamberLevel: 0.30,
    breath: [
      { frac: 0.0, inhale: 5, hold: 0, exhale: 5 },
      { frac: 1.0, inhale: 4, hold: 0, exhale: 4 },
    ],
    complexityArc: [2, 4],
    cutoffArc: [1200, 4200],
  },
  {
    id: 'continuum',
    name: 'CONTINUUM',
    note: 'held attention — a level line',
    families: ['etud', 'ball', 'mazur'],
    bpm: 84,
    chamberIR: 'synth', chamberLevel: 0.30,
    breath: [
      { frac: 0.0, inhale: 4, hold: 4, exhale: 4 },
      { frac: 1.0, inhale: 4, hold: 4, exhale: 4 },
    ],
    complexityArc: [3, 3],
    cutoffArc: [2000, 2400],
  },
];

// the neutral reading: a séance without a camera is still a séance
export const UNREAD = {
  motility: 0.3, lux: 0.5, warmth: 0, respiration: null,
  respConfidence: 0, hour: 12, takenAt: null,
};

function hashVector(v) {
  const s = [v.motility, v.lux, v.warmth, v.respiration || 0, Math.floor(v.hour)]
    .map(x => Math.round(Number(x) * 100)).join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function composeSeance(protocolId, minutes, vector = UNREAD) {
  const p = PROTOCOLS.find(x => x.id === protocolId) || PROTOCOLS[0];
  const total = minutes * 60;
  const rng = mulberry(hashVector(vector) ^ (minutes * 2654435761));

  // ---- segments: one suite per movement, drawn from the protocol pool ----
  const segCount = Math.max(3, Math.min(7, Math.round(minutes / 4)));
  const pool = SUITES.filter(s => p.families.includes(s.family));
  const segments = [];
  let lastId = null;
  for (let i = 0; i < segCount; i++) {
    let pick = pool[Math.floor(rng() * pool.length)];
    if (pick.id === lastId) pick = pool[Math.floor(rng() * pool.length)];
    lastId = pick.id;
    const u = segCount === 1 ? 0 : i / (segCount - 1);
    // motility meets the operator where they are, then the arc leads
    const motLift = i === 0 ? Math.round(vector.motility * 1.5) : 0;
    segments.push({
      at: (i / segCount) * total,
      suiteId: pick.id,
      complexity: Math.max(1, Math.min(5, Math.round(
        p.complexityArc[0] + (p.complexityArc[1] - p.complexityArc[0]) * u) + motLift)),
    });
  }

  // ---- breath stations: absolute seconds; a confident respiration
  // measurement sets the opening tempo of the lungs ----
  const breath = p.breath.map(st => ({ at: st.frac * total, ...st }));
  if (vector.respiration && vector.respConfidence >= 0.35) {
    const cycle = Math.max(6, Math.min(14, 60 / vector.respiration));
    const first = breath[0];
    const protoTotal = first.inhale + first.hold + first.exhale;
    const k = cycle / protoTotal;
    breath[0] = { ...first, inhale: first.inhale * k, hold: first.hold * k, exhale: first.exhale * k };
  }

  // ---- global colors from the reading ----
  const pitch = Math.max(-4, Math.min(4,
    Math.round(vector.warmth * 2) + (vector.hour >= 21 || vector.hour < 6 ? -2 : 0)));
  const luxScale = 0.75 + 0.5 * vector.lux; // a dark room keeps a dark aperture
  const cutoff = [
    { at: 0, v: Math.round(p.cutoffArc[0] * luxScale) },
    { at: total, v: Math.round(p.cutoffArc[1] * luxScale) },
  ];

  return {
    protocol: p.id,
    name: p.name,
    minutes,
    vector,
    bpm: p.bpm,
    chamberIR: p.chamberIR,
    chamberLevel: p.chamberLevel,
    pitch,
    segments,
    breath,
    cutoff,
  };
}

// the conductor: applies the plan to the engines as time passes
export class SeanceEngine {
  constructor({ audio, suite, arranger, breath }) {
    this.audio = audio;
    this.suite = suite;
    this.arranger = arranger;
    this.breath = breath;
    this.plan = null;
    this.elapsed = 0;
    this._segIndex = -1;
    this._throttle = 0;
  }

  get active() { return !!this.plan; }

  begin(plan) {
    this.plan = plan;
    this.elapsed = 0;
    this._segIndex = -1;
    this.audio.engage();
    this.suite.setClock('breath');
    this.suite.setBpm(plan.bpm);
    this.suite.setPitch(plan.pitch);
    this.audio.setChamberIR(plan.chamberIR);
    this.audio.setChamber(plan.chamberLevel);
  }

  end() {
    if (!this.plan) return;
    this.plan = null;
    this.suite.select(null); // the field settles back to the bank
  }

  update(dt) {
    if (!this.plan) return;
    this.elapsed += dt;
    const total = this.plan.minutes * 60;
    if (this.elapsed >= total) { this.end(); return; }

    // movements
    let seg = 0;
    for (let i = 0; i < this.plan.segments.length; i++)
      if (this.elapsed >= this.plan.segments[i].at) seg = i;
    if (seg !== this._segIndex) {
      this._segIndex = seg;
      const s = this.plan.segments[seg];
      this.suite.select(s.suiteId);
      this.suite.setPitch(this.plan.pitch); // select() keeps pitch, but be explicit
      this.arranger.setComplexity(s.complexity);
    }

    // continuous arcs, once a second — ratios morph, nothing snaps
    this._throttle += dt;
    if (this._throttle >= 1) {
      this._throttle = 0;
      const b = lerpStations(this.plan.breath, this.elapsed);
      this.breath.setRatio(b.inhale, b.hold, b.exhale);
      const c = lerpStations(this.plan.cutoff, this.elapsed);
      this.audio.setCutoff(Math.round(c.v));
    }
  }

  status() {
    if (!this.plan) return null;
    const total = this.plan.minutes * 60;
    const mm = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    return `${this.plan.name} · ${mm(this.elapsed)} / ${mm(total)} · ` +
           `MOVEMENT ${this._segIndex + 1}/${this.plan.segments.length}`;
  }
}

function lerpStations(stations, t) {
  if (t <= stations[0].at) return stations[0];
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (t >= a.at && t < b.at) {
      const u = (t - a.at) / (b.at - a.at);
      const out = {};
      for (const k of Object.keys(a)) {
        if (k === 'at' || k === 'frac') continue;
        out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * u : a[k];
      }
      return out;
    }
  }
  return stations[stations.length - 1];
}
