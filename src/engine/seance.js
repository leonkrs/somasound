// Séances — scored programs for the instrument, 10 to 45 minutes.
// A séance is composed deterministically from three things: a PROTOCOL
// (an orientation of the field, not a promise), a DURATION, and a
// READING (the camera's measurement of the operator and the room).
// Same three inputs → the same séance, forever: the plate reproduces
// it. A different person, a different evening → a different piece.
//
// A séance EVOLVES on its own: the conductor arcs the interaural beat,
// the aperture, the chamber, the tempo and the breath continuously —
// nothing snaps — and moves through its suites as MOVEMENTS. The
// operator engages once and touches nothing.
//
// Honesty (Manifesto §09b): protocols are ORIENTATION-tier. Where a
// protocol uses an entrainment technique — a beat descending toward
// delta, a sustained 40 Hz — the note names the technique and its
// lineage, and says "promising, not proven". Never an outcome.
//
// Bands (EEG convention): δ 0.5–4 · θ 4–8 · α 8–12 · β 12–30 · γ 30–100.

import { SUITES } from './suites.js';

// arcs are station lists {frac 0..1, v}; breath is its own multi-key list
export const PROTOCOLS = [
  {
    id: 'descente', name: 'DESCENTE',
    note: 'the long exhale — the beat drifts α→θ, the field settles',
    families: ['noct', 'berc', 'pedal', 'march'],
    chamberIR: 'deep',
    breath: [
      { frac: 0.0, inhale: 4, hold: 0, exhale: 4 },
      { frac: 0.4, inhale: 4, hold: 0, exhale: 6 },
      { frac: 1.0, inhale: 4, hold: 2, exhale: 8 },
    ],
    complexityArc: [3, 1],
    cutoff: [{ frac: 0, v: 2600 }, { frac: 1, v: 900 }],
    beat: [{ frac: 0, v: 8 }, { frac: 1, v: 5 }],
    chamber: [{ frac: 0, v: 0.35 }, { frac: 1, v: 0.52 }],
    bpm: [{ frac: 0, v: 76 }, { frac: 1, v: 60 }],
  },
  {
    id: 'immobile', name: 'IMMOBILE',
    note: 'stillness study — a steady θ field, almost nothing moves',
    families: ['organ', 'pedal', 'chrom'],
    chamberIR: 'grain',
    breath: [
      { frac: 0.0, inhale: 5, hold: 2, exhale: 7 },
      { frac: 1.0, inhale: 6, hold: 3, exhale: 9 },
    ],
    complexityArc: [2, 1],
    cutoff: [{ frac: 0, v: 1400 }, { frac: 1, v: 1000 }],
    beat: [{ frac: 0, v: 6 }, { frac: 1, v: 6 }],
    chamber: [{ frac: 0, v: 0.45 }, { frac: 1, v: 0.5 }],
    bpm: [{ frac: 0, v: 60 }, { frac: 1, v: 54 }],
  },
  {
    id: 'aube', name: 'AUBE',
    note: 'activation, gently — the beat climbs θ→β, the field brightens',
    families: ['prel', 'valse', 'etud'],
    chamberIR: 'glass',
    breath: [
      { frac: 0.0, inhale: 5, hold: 0, exhale: 5 },
      { frac: 1.0, inhale: 4, hold: 0, exhale: 4 },
    ],
    complexityArc: [2, 4],
    cutoff: [{ frac: 0, v: 1200 }, { frac: 1, v: 4200 }],
    beat: [{ frac: 0, v: 6 }, { frac: 0.6, v: 10 }, { frac: 1, v: 14 }],
    chamber: [{ frac: 0, v: 0.32 }, { frac: 1, v: 0.24 }],
    bpm: [{ frac: 0, v: 84 }, { frac: 1, v: 96 }],
  },
  {
    id: 'continuum', name: 'CONTINUUM',
    note: 'held attention — a level α line',
    families: ['etud', 'ball', 'mazur'],
    chamberIR: 'synth',
    breath: [
      { frac: 0.0, inhale: 4, hold: 4, exhale: 4 },
      { frac: 1.0, inhale: 4, hold: 4, exhale: 4 },
    ],
    complexityArc: [3, 3],
    cutoff: [{ frac: 0, v: 2000 }, { frac: 1, v: 2400 }],
    beat: [{ frac: 0, v: 10 }, { frac: 1, v: 10 }],
    chamber: [{ frac: 0, v: 0.30 }, { frac: 1, v: 0.30 }],
    bpm: [{ frac: 0, v: 84 }, { frac: 1, v: 84 }],
  },
  {
    id: 'sommeil', name: 'SOMMEIL',
    note: 'a descent toward delta — the sleep-onset entrainment technique (α→θ→δ); promising, not proven',
    families: ['berc', 'pedal', 'noct', 'organ'],
    chamberIR: 'deep',
    breath: [
      { frac: 0.0, inhale: 4, hold: 0, exhale: 6 },
      { frac: 0.35, inhale: 4, hold: 2, exhale: 8 },
      { frac: 0.7, inhale: 5, hold: 2, exhale: 10 },
      { frac: 1.0, inhale: 5, hold: 3, exhale: 12 },
    ],
    complexityArc: [2, 1],
    cutoff: [{ frac: 0, v: 2200 }, { frac: 0.5, v: 1200 }, { frac: 1, v: 560 }],
    // the documented sleep line: wakeful alpha guided down toward delta
    beat: [{ frac: 0, v: 10 }, { frac: 0.3, v: 6 }, { frac: 0.65, v: 3 }, { frac: 1, v: 2 }],
    chamber: [{ frac: 0, v: 0.38 }, { frac: 1, v: 0.58 }],
    bpm: [{ frac: 0, v: 66 }, { frac: 1, v: 48 }],
  },
  {
    id: 'genus', name: 'GENUS',
    note: '40 Hz — the most-studied sensory line (GENUS lineage); a binaural analog, promising, not proven',
    families: ['etud', 'ball', 'mazur'],
    chamberIR: 'glass',
    breath: [
      { frac: 0.0, inhale: 4, hold: 1, exhale: 5 },
      { frac: 1.0, inhale: 4, hold: 1, exhale: 5 },
    ],
    complexityArc: [3, 4],
    cutoff: [{ frac: 0, v: 2400 }, { frac: 1, v: 3200 }],
    beat: [{ frac: 0, v: 40 }, { frac: 1, v: 40 }], // sustained, that is the point
    chamber: [{ frac: 0, v: 0.26 }, { frac: 1, v: 0.30 }],
    bpm: [{ frac: 0, v: 80 }, { frac: 1, v: 80 }],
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

// a scalar arc {frac,v}[] → absolute-time stations {at,v}[], optionally scaled
function absStations(arc, total, scale = 1) {
  return arc.map(st => ({ at: st.frac * total, v: st.v * scale }));
}

export function composeSeance(protocolId, minutes, vector = UNREAD) {
  const p = PROTOCOLS.find(x => x.id === protocolId) || PROTOCOLS[0];
  const total = minutes * 60;
  const rng = mulberry(hashVector(vector) ^ (minutes * 2654435761));

  // ---- movements: one suite per movement, drawn from the protocol pool ----
  const segCount = Math.max(3, Math.min(8, Math.round(minutes / 4)));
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

  // ---- breath stations: a confident respiration sets the opening lungs ----
  const breath = p.breath.map(st => ({ at: st.frac * total, ...st }));
  if (vector.respiration && vector.respConfidence >= 0.35) {
    const cycle = Math.max(6, Math.min(14, 60 / vector.respiration));
    const first = breath[0];
    const protoTotal = first.inhale + first.hold + first.exhale;
    const k = cycle / protoTotal;
    breath[0] = { ...first, inhale: first.inhale * k, hold: first.hold * k, exhale: first.exhale * k };
  }

  // ---- the reading colors the whole session ----
  const pitch = Math.max(-4, Math.min(4,
    Math.round(vector.warmth * 2) + (vector.hour >= 21 || vector.hour < 6 ? -2 : 0)));
  const luxScale = 0.75 + 0.5 * vector.lux; // a dark room keeps a dark aperture

  return {
    protocol: p.id,
    name: p.name,
    minutes,
    vector,
    chamberIR: p.chamberIR,
    pitch,
    segments,
    breath,
    cutoff: absStations(p.cutoff, total, luxScale),
    beat: absStations(p.beat, total),
    chamber: absStations(p.chamber, total),
    bpm: absStations(p.bpm, total),
  };
}

// the conductor: arcs the plan across the engines as time passes
export class SeanceEngine {
  constructor({ audio, suite, arranger, breath }) {
    this.audio = audio;
    this.suite = suite;
    this.arranger = arranger;
    this.breath = breath;
    this.plan = null;
    this.elapsed = 0;
    this._segIndex = -1;
    this._throttle = 1; // apply the arcs immediately on the first tick
    // the STATE ENGINE's live bias, identity by default (no adaptation)
    this.bias = { exhaleMul: 1, cutoffMul: 1 };
  }

  get active() { return !!this.plan; }

  // the closed loop nudges the conductor's targets here; identity = off
  setBias(bias) {
    this.bias = { exhaleMul: 1, cutoffMul: 1, ...(bias || {}) };
  }

  begin(plan) {
    this.plan = plan;
    this.elapsed = 0;
    this._segIndex = -1;
    this._throttle = 1;
    // no announcement — the field just comes on under its own envelope
    this.audio.engage(2.6);
    this.suite.setClock('breath');
    this.suite.setPitch(plan.pitch);
    this.audio.setChamberIR(plan.chamberIR);
    // land the opening values so the session starts where it means to
    this.audio.setBeat(plan.beat[0].v);
    this.audio.setChamber(plan.chamber[0].v);
    this.audio.setCutoff(plan.cutoff[0].v);
    this.suite.setBpm(plan.bpm[0].v);
  }

  end() {
    if (!this.plan) return;
    this.plan = null;
    // solemn close — a low tone and a slow fade to standby
    this.audio.bell(196.00, 0, 0.12);
    this.audio.standby(2.4);
    this.suite.select(null); // the field settles back to the bank
  }

  update(dt) {
    if (!this.plan) return;
    this.elapsed += dt;
    const total = this.plan.minutes * 60;
    if (this.elapsed >= total) { this.end(); return; }

    // movements — the suite and its density step forward
    let seg = 0;
    for (let i = 0; i < this.plan.segments.length; i++)
      if (this.elapsed >= this.plan.segments[i].at) seg = i;
    if (seg !== this._segIndex) {
      this._segIndex = seg;
      const s = this.plan.segments[seg];
      this.suite.select(s.suiteId);
      this.suite.setPitch(this.plan.pitch);
      this.arranger.setComplexity(s.complexity);
    }

    // continuous arcs, once a second — the beat descends, the room
    // grows, the tempo slows, the aperture closes: all on their own
    this._throttle += dt;
    if (this._throttle >= 1) {
      this._throttle = 0;
      const t = this.elapsed;
      const b = lerpStations(this.plan.breath, t);
      // the state bias lengthens the exhale and closes the aperture under
      // arousal; identity when the loop is off. Downstream setters smooth.
      this.breath.setRatio(b.inhale, b.hold, b.exhale * this.bias.exhaleMul);
      this.audio.setCutoff(Math.round(lerpStations(this.plan.cutoff, t).v * this.bias.cutoffMul));
      this.audio.setBeat(round2(lerpStations(this.plan.beat, t).v));
      this.audio.setChamber(round2(lerpStations(this.plan.chamber, t).v));
      this.suite.setBpm(Math.round(lerpStations(this.plan.bpm, t).v));
    }
  }

  status() {
    if (!this.plan) return null;
    const total = this.plan.minutes * 60;
    const mm = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const beat = this.audio.beat.toFixed(1);
    return `${this.plan.name} · ${mm(this.elapsed)} / ${mm(total)} · ` +
           `MVT ${this._segIndex + 1}/${this.plan.segments.length} · BEAT ${beat} Hz`;
  }
}

function round2(x) { return Math.round(x * 100) / 100; }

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
