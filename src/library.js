// The repertoire — the instrument's own page of sessions.
//
// A SESSION is a saved instrument state plus a little metadata: a name, a
// template it came from, its evidence tier, a note. It plays two ways —
// but always the same way to the operator: the session reproduces the
// state, SESSION mode locks the rig to it, and only the console stays live.
//
// Built-in sessions are generated from the instrument's own deterministic
// configs (experiences, séance protocols) so the repertoire never drifts
// from the engine. The operator's own saves are full recipes, kept in
// localStorage, on the same machine — a filed record, never a share.

import { EXPERIENCES } from './experiences.js';
import { PROTOCOLS } from './engine/seance.js';

export const LIB_KEY = 'somatone.library.v1';

// kind 'experience' → runs the one-tap config; 'seance' → composes a
// scored program; 'compose' → drone + suite + stacked field layers;
// 'recipe' → reproduces a full saved state.

// composed fields — real recorded ground under the instrument's voice.
// Lenses: 0 field · 1 topology · 2 orbital · 3 cymatics · 4 neural ·
// 5 magnetic · 6 breath · 7 specimen
export const COMPOSED_SESSIONS = [
  {
    id: 'cf-mars', kind: 'compose', name: 'MARS · SOL 235', meta: 'InSight',
    tier: 'field recording · another planet', group: 'FIELDS',
    note: 'the wind of sol 4 and the quake of sol 235 — the ground of Mars under a low drone',
    config: { carrier: 68.05, chamber: 'deep', lens: 1,
      ambience: [{ id: 'mars-wind', file: 'mars_wind.ogg', level: 0.6 },
                 { id: 'marsquake', file: 'marsquake.ogg', level: 0.5 }] },
  },
  {
    id: 'cf-observatoire', kind: 'compose', name: 'OBSERVATOIRE', meta: 'Juno · JWST',
    tier: 'data sonification', group: 'FIELDS',
    note: 'Ganymede’s magnetosphere and the Cosmic Cliffs, shifted into hearing, over stone arches',
    config: { carrier: 136.10, suiteId: 'organ-1', chamber: 'grain', lens: 2,
      ambience: [{ id: 'ganymede', file: 'ganymede.ogg', level: 0.55 },
                 { id: 'jwst-carina', file: 'jwst_carina.ogg', level: 0.4 }] },
  },
  {
    id: 'cf-abysse', kind: 'compose', name: 'ABYSSE', meta: 'Atlantic',
    tier: 'field recording · ocean', group: 'FIELDS',
    note: 'a blue whale at true speed, a pod passing — the deepest room the bank holds',
    config: { carrier: 96.22, suiteId: 'berc-1', chamber: 'deep', lens: 6,
      ambience: [{ id: 'blue-whale', file: 'blue_whale.ogg', level: 0.6 },
                 { id: 'whales-dolphins', file: 'whales_dolphins.ogg', level: 0.35 }] },
  },
  {
    id: 'cf-aube', kind: 'compose', name: 'AUBE BORÉALE', meta: 'Yellowstone',
    tier: 'field recording', group: 'FIELDS',
    note: 'the dawn chorus over thin water — first light as a living network',
    config: { carrier: 141.27, suiteId: 'prel-3', chamber: 'glass', lens: 4,
      ambience: [{ id: 'dawn-chorus', file: 'dawn_chorus.ogg', level: 0.55 },
                 { id: 'water-trickle', file: 'water_trickle.ogg', level: 0.4 }] },
  },
  {
    id: 'cf-orage', kind: 'compose', name: 'ORAGE', meta: 'Yellowstone',
    tier: 'field recording', group: 'FIELDS',
    note: 'rain, thunder, one robin — the storm as a magnetic field',
    config: { carrier: 110, suiteId: 'noct-2', chamber: 'deep', lens: 5,
      ambience: [{ id: 'thunder-rain', file: 'thunder_rain.ogg', level: 0.6 },
                 { id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.3 }] },
  },
  {
    id: 'cf-glace', kind: 'compose', name: 'GLACE QUI CHANTE', meta: 'lake ice',
    tier: 'field recording', group: 'FIELDS',
    note: 'the frozen lake speaks in descending glissandi — the specimen listens',
    config: { carrier: 172.06, suiteId: 'organ-9', chamber: 'glass', lens: 7,
      ambience: [{ id: 'singing-ice', file: 'singing_ice.ogg', level: 0.6 }] },
  },
  {
    id: 'cf-masque', kind: 'compose', name: 'MASQUE', meta: 'pink · 6/min',
    tier: 'generated noise', group: 'FIELDS',
    note: 'a pink field breathing six times a minute — the room disappears into it',
    config: { carrier: 136.10, chamber: 'synth', lens: 6,
      ambience: [{ id: 'pink-soft', file: 'pink_noise_soft.ogg', level: 0.7 },
                 { id: 'breath-swell', file: 'brown_noise_6bpm_breath_clock_swell.ogg', level: 0.4 }] },
  },
  {
    id: 'cf-signal40', kind: 'compose', name: 'SIGNAL 40', meta: 'γ 40 Hz · iso',
    tier: 'measured · no headphones needed', group: 'FIELDS',
    note: 'the 40 Hz line carried three ways at once — gated carrier, pulsed noise, standing pattern',
    config: { carrier: 183.58, beat: 40, beatMode: 'isochronic',
      suiteId: 'etud-5', chamber: 'grain', lens: 3,
      ambience: [{ id: 'pulse-40', file: 'brown_noise_40hz_pulse.ogg', level: 0.35 }] },
  },

  // pure masks + the felt low end — the broadband grounds and the sub.
  // Masks run drone-off (nothing but the field); the sub keeps a low tone.
  {
    id: 'cf-brown', kind: 'compose', name: 'BROWN', meta: 'broadband mask',
    tier: 'generated · CC0', group: 'MASKS',
    note: 'the deep mask — energy weighted to the low end, furthest from speech; nothing but the field',
    config: { drone: false, chamber: 'synth', lens: 6,
      ambience: [{ id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.85 }] },
  },
  {
    id: 'cf-pink', kind: 'compose', name: 'PINK', meta: 'broadband mask',
    tier: 'generated · CC0', group: 'MASKS',
    note: 'equal energy per octave — the gentlest broadband mask, the one most reached for to sleep',
    config: { drone: false, chamber: 'synth', lens: 6,
      ambience: [{ id: 'pink-soft', file: 'pink_noise_soft.ogg', level: 0.85 }] },
  },
  {
    id: 'cf-white', kind: 'compose', name: 'WHITE', meta: 'broadband mask',
    tier: 'generated · CC0', group: 'MASKS',
    note: 'the flat reference — every frequency at equal weight, a wall of air that covers the room',
    config: { drone: false, chamber: 'synth', lens: 3,
      ambience: [{ id: 'white-flat', file: 'white_noise_flat.ogg', level: 0.72 }] },
  },
  {
    id: 'cf-sub', kind: 'compose', name: 'SUB · 34 Hz', meta: 'felt, not heard',
    tier: 'vibroacoustic · needs a subwoofer or body transducer',
    group: 'MASKS',
    note: 'a low tone in the vibroacoustic band under a brown field. On earbuds it is nearly silent — it wants a sub or a body transducer to become real. Kept honest: it sounds; what it does past that is the body’s.',
    config: { carrier: 34, chamber: 'deep', lens: 1,
      ambience: [{ id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.4 }] },
  },
];

export const BUILTIN_SESSIONS = [
  ...COMPOSED_SESSIONS,
  ...EXPERIENCES.map(e => ({
    id: `xp-${e.id}`, kind: 'experience', ref: e.id,
    name: e.name, meta: e.band, tier: 'binaural · headphones',
    group: 'BEATS', note: e.note,
  })),
  ...PROTOCOLS.map(p => ({
    id: `se-${p.id}`, kind: 'seance', ref: p.id, minutes: 20,
    name: p.name, meta: '20 MIN', tier: 'scored programme',
    group: 'PROGRAMMES', note: p.note || '',
  })),
];

export function savedSessions() {
  try {
    const v = JSON.parse(localStorage.getItem(LIB_KEY));
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

export function allSessions() {
  return [...BUILTIN_SESSIONS, ...savedSessions()];
}

export function getSession(id) {
  return allSessions().find(s => s.id === id) || null;
}

export function isBuiltin(id) {
  return BUILTIN_SESSIONS.some(s => s.id === id);
}

// upsert an operator session (newest first); returns it
export function saveSession(session) {
  const list = savedSessions();
  const i = list.findIndex(s => s.id === session.id);
  if (i >= 0) list[i] = session; else list.unshift(session);
  localStorage.setItem(LIB_KEY, JSON.stringify(list));
  return session;
}

export function deleteSession(id) {
  localStorage.setItem(LIB_KEY,
    JSON.stringify(savedSessions().filter(s => s.id !== id)));
}
