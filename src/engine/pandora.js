// PANDORA — an intention, seeded into a field.
//
// After Pandora Box: a (bank, seed) pair fixes a deterministic FIELD; the
// INTENTION knob only moves a threshold over it. So intention reshapes
// brightness, spread, movement and presence live, with zero re-derive, and
// every (bank, seed, intention) is exactly reproducible — the seed is the
// field's signature. VARY mints a new seed. This is ORIENTATION tier:
// reproducible, non-medical, it claims nothing beyond sound and show.
//
// The engine is pure — it composes a config from the instrument's own parts
// (a healing carrier, a suite progression, the Prophet voice, a chamber, one
// field layer). The UI applies that config through the existing audio path.

import { SUITES } from './suites.js';

// mulberry32 — a tiny deterministic PRNG. Same seed, same field, forever.
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const toHex = s => (s >>> 0).toString(16).padStart(8, '0');
export function mintSeed() {
  // app runtime — Math.random is fine here; the seed, once minted, is fixed
  return (Math.floor(Math.random() * 0x100000000)) >>> 0;
}

// Each intention is a SPACE to sample a coherent field from. Carriers are
// healing/reference roots; families draw from the suite library; layers ride
// the field rack (id + file, so no manifest lookup is needed). clock/cutoff/
// spread are [min,max] ranges the seed lands inside and intention thresholds.
export const BANKS = {
  repos: {
    label: 'REPOS', note: 'rest — deep, low and slow; the room recedes',
    carriers: [98.00, 110.00, 130.81, 136.10],
    families: ['nappe', 'drift', 'pedal', 'berc'],
    chambers: ['deep', 'glass'],
    layers: [
      { id: 'brown-smooth', file: 'brown_noise_smoothed.ogg' },
      { id: 'pink-soft', file: 'pink_noise_soft.ogg' },
      { id: 'prophet-grave', file: 'prophet_grave.ogg' },
    ],
    clock: [12, 18], cutoff: [900, 2200], spread: [0.3, 0.6], intention: 40,
  },
  derive: {
    label: 'DÉRIVE', note: 'the ambient drifts — wide, patient, cadence-averse',
    carriers: [130.81, 146.83, 155.56, 174.00],
    families: ['nappe', 'drift', 'noct'],
    chambers: ['glass', 'shimmer', 'grain'],
    layers: [
      { id: 'prophet-bas', file: 'prophet_bas.ogg' },
      { id: 'prophet-haut', file: 'prophet_haut.ogg' },
      { id: 'singing-ice', file: 'singing_ice.ogg' },
    ],
    clock: [9, 15], cutoff: [1600, 3400], spread: [0.5, 0.85], intention: 55,
  },
  clarte: {
    label: 'CLARTÉ', note: 'clarity — glass and open air, major light',
    carriers: [136.10, 172.06, 194.18, 220.00],
    families: ['nappe', 'prel', 'etud'],
    chambers: ['glass', 'shimmer'],
    layers: [
      { id: 'dawn-chorus', file: 'dawn_chorus.ogg' },
      { id: 'water-trickle', file: 'water_trickle.ogg' },
      { id: 'prophet-aigu', file: 'prophet_aigu.ogg' },
    ],
    clock: [8, 12], cutoff: [2600, 4200], spread: [0.6, 0.9], intention: 65,
  },
  rituel: {
    label: 'RITUEL', note: 'ritual — open fifths in stone, low and grave',
    carriers: [98.00, 110.00, 126.22, 147.85],
    families: ['organ', 'march', 'pedal'],
    chambers: ['deep', 'grain'],
    layers: [
      { id: 'prophet-sub', file: 'prophet_sub.ogg' },
      { id: 'prophet-noise', file: 'prophet_noise.ogg' },
      { id: 'ganymede', file: 'ganymede.ogg' },
    ],
    clock: [12, 20], cutoff: [800, 2000], spread: [0.35, 0.65], intention: 35,
  },
  vaste: {
    label: 'VASTE', note: 'the far places — sonification under a slow field',
    carriers: [68.05, 136.10, 172.06, 183.58],
    families: ['chrom', 'organ', 'noct'],
    chambers: ['grain', 'deep', 'glass'],
    layers: [
      { id: 'jwst-carina', file: 'jwst_carina.ogg' },
      { id: 'mars-wind', file: 'mars_wind.ogg' },
      { id: 'ganymede', file: 'ganymede.ogg' },
      { id: 'jwst-ring', file: 'jwst_ring.ogg' },
    ],
    clock: [10, 16], cutoff: [1400, 3200], spread: [0.55, 0.9], intention: 50,
  },
};

export const BANK_ORDER = ['repos', 'derive', 'clarte', 'rituel', 'vaste'];

// derive the FIELD from (bank, seed) — the seed's fixed coordinate. Intention
// is NOT baked here; resolve() thresholds these base fields at apply time.
export function derive(bankId, seed) {
  const b = BANKS[bankId];
  const r = mulberry32(seed);
  const pick = arr => arr[Math.floor(r() * arr.length)];
  const fam = pick(b.families);
  const inFam = SUITES.filter(s => s.family === fam);
  const suite = inFam.length ? inFam[Math.floor(r() * inFam.length)] : pick(SUITES);
  return {
    bank: bankId, seed: seed >>> 0, seedHex: toHex(seed),
    carrier: pick(b.carriers),
    suiteId: suite.id,
    suiteName: suite.name,
    progression: suite.chords.map(c => c.label).join(' '),
    chamber: pick(b.chambers),
    layer: pick(b.layers),
    // the raw field — three coordinates in 0..1 that intention thresholds
    field: { clock: r(), cutoff: r(), spread: r() },
  };
}

// resolve (field, intention) → concrete engine values. The seed sets the base
// position; intention biases brightness/spread/presence upward and movement
// faster, without ever re-deriving. Nothing here mints randomness.
export function resolve(d, intention) {
  const b = BANKS[d.bank];
  const i = Math.max(0, Math.min(100, intention)) / 100;
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (base, w) => clamp(base * (1 - w) + i * w); // seed vs intention
  const lerp = ([lo, hi], x) => lo + (hi - lo) * x;
  return {
    carrier: d.carrier,
    suiteId: d.suiteId,
    chamber: d.chamber,
    layer: d.layer,
    cutoff: Math.round(lerp(b.cutoff, mix(d.field.cutoff, 0.55))),
    spread: +lerp(b.spread, mix(d.field.spread, 0.40)).toFixed(2),
    // more presence → shorter clock (more change); the range is reversed
    clock: +lerp([b.clock[1], b.clock[0]], mix(d.field.clock, 0.35)).toFixed(1),
    layerLevel: +(0.18 + 0.45 * i).toFixed(2),
    // a faint root pedal appears only in the top third of presence
    droneLevel: i > 0.6 ? +((i - 0.6) * 0.5).toFixed(2) : 0,
  };
}
