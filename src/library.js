// The Protocol Library.
//
// One repertoire held three distrustful audiences — a neuroscientist lost
// confidence at "Manifestation", a wellness listener felt shut out by
// "Signal 40", the artist cared for neither. The fix is not a coat of
// paint: it is to stop mixing epistemologies and let each protocol say
// exactly what it is. Everything here is a PROTOCOL — a reproducible
// configuration with a spec and a version — sorted into five categories
// by what kind of thing it is, never by what it promises.
//
// Positioning (from the dossier): this is sound-healing under WELLNESS —
// support for relaxation, attention, and rest. It is not medical, makes no
// claim to cure, and is not entertainment. Modest words, engineered form.
//
// launch keys: kind 'experience' | 'seance' | 'compose' | 'recipe' with
// ref/config — untouched by the renaming; category/code/rev/spec are the
// protocol's face, derived or authored, display only.

import { EXPERIENCES } from './experiences.js';
import { PROTOCOLS } from './engine/seance.js';
import { SUITES } from './engine/suites.js';
import { composeAvailable } from './web-demo.js';

export const LIB_KEY = 'somatone.library.v1';
export const LIBRARY_REVISION = '3.2';

// the five categories, in order, each with its one-line register
export const CATEGORIES = [
  ['NATURAL FIELDS', 'recordings · facts only — where and what, no adjectives'],
  ['ROOM INTENTIONS', 'atmospheres poured into a room · the field library, curved through a chosen space'],
  ['SIGNALS', 'engineered tones and broadband masks · a parameter, not a promise'],
  ['RESEARCH', 'protocols with a literature · tap SOURCES for the papers'],
  ['EXPEDITIONS', 'data made audible · the far places, where beauty is allowed'],
  ['INSTRUMENTS', 'owned instrument recordings, played · the machine’s own voice, two ways'],
  ['DRIFTS', 'ambient chord fields · a progression turning on the breath, voiced by the instrument'],
  ['NAPPES', 'five-voice fields · one harmonic organism — the voices hold, move few at a time, and bloom in turn'],
  ['COMPOSITIONS', 'scored programmes · protocol × duration × reading'],
];

const ENV = { synth: 'SYNTHETIC', deep: 'DEEP CHAMBER', glass: 'GLASS ROOM', grain: 'GRAIN', shimmer: 'SHIMMER' };
const MODE = { binaural: 'BINAURAL', monaural: 'MONAURAL', isochronic: 'ISOCHRONIC · gated' };
const clean = id => id.replace(/[-_]/g, ' ').toUpperCase();

// derive a protocol spec sheet from a compose config
function specFromCompose(c) {
  const s = {};
  s.CARRIER = c.drone === false
    ? (c.suiteId ? `${c.carrier || 136.10} Hz · root` : '— (field only)')
    : `${c.carrier || 136.10} Hz`;
  const voiceW = c.wave || c.suiteWave;
  if (voiceW) s.VOICE = voiceW === 'prophet' ? 'PROPHET-5 · measured fingerprint' : clean(voiceW);
  if (c.suiteId) {
    const su = SUITES.find(x => x.id === c.suiteId);
    if (su) { s.PROGRESSION = su.chords.map(k => k.label).join(' · '); s.CLOCK = 'BREATH'; }
  }
  s.MODE = c.beat ? `${MODE[c.beatMode || 'binaural']} · ${c.beat} Hz` : 'CONTINUOUS';
  s.ENVIRONMENT = ENV[c.chamber || 'synth'] || 'SYNTHETIC';
  if (c.ambience && c.ambience.length)
    s.FIELD = c.ambience.map(a => clean(a.id)).join(' · ');
  if ((c.carrier || 136.10) <= 40 && c.drone !== false) s['LF TACTILE'] = 'ENABLED · wants a transducer';
  return s;
}
function specFromExperience(e) {
  if (!e) return {}; // a missing ref must never blank the whole library
  return {
    CARRIER: `${e.carrier} Hz`,
    MODE: `BINAURAL · ${e.beat} Hz`,
    BAND: e.band,
    ENVIRONMENT: ENV[e.chamber] || 'SYNTHETIC',
  };
}
function specFromProtocol() {
  return { DURATION: '20:00', 'ACOUSTIC FIELD': 'ADAPTIVE', CARRIER: 'DRIFT (scored)', BREATH: 'GUIDED ARC' };
}

// ---- CATEGORY 01 · NATURAL FIELDS — recordings, facts only ----
const NATURAL = [
  { id: 'cf-mars', kind: 'compose', code: 'NF-01', name: 'MARS', meta: 'SOL-235',
    rev: '1.2', tier: 'field recording · another planet',
    note: 'atmospheric pressure oscillations and a marsquake — InSight Lander, NASA',
    config: { carrier: 68.05, chamber: 'deep', lens: 1,
      ambience: [{ id: 'mars-wind', file: 'mars_wind.ogg', level: 0.6 },
                 { id: 'marsquake', file: 'marsquake.ogg', level: 0.5 }] } },
  { id: 'cf-abysse', kind: 'compose', code: 'NF-02', name: 'ABYSS', meta: 'Atlantic',
    rev: '1.1', tier: 'field recording · hydrophone',
    note: 'blue whale migration at true speed, a pod passing — the deepest room the bank holds',
    config: { carrier: 96.22, suiteId: 'berc-1', chamber: 'deep', lens: 6,
      ambience: [{ id: 'blue-whale', file: 'blue_whale.ogg', level: 0.6 },
                 { id: 'whales-dolphins', file: 'whales_dolphins.ogg', level: 0.35 }] } },
  { id: 'cf-aube', kind: 'compose', code: 'NF-03', name: 'AURORA', meta: 'Yellowstone',
    rev: '1.0', tier: 'biome recording',
    note: 'dawn chorus over thin water — first light, a living network',
    config: { carrier: 141.27, suiteId: 'prel-3', chamber: 'glass', lens: 4,
      ambience: [{ id: 'dawn-chorus', file: 'dawn_chorus.ogg', level: 0.55 },
                 { id: 'water-trickle', file: 'water_trickle.ogg', level: 0.4 }] } },
  { id: 'cf-orage', kind: 'compose', code: 'NF-04', name: 'STORM', meta: 'Yellowstone',
    rev: '1.0', tier: 'biome recording',
    note: 'rain, thunder, one robin — the storm as a magnetic field',
    config: { carrier: 110, suiteId: 'noct-2', chamber: 'deep', lens: 5,
      ambience: [{ id: 'thunder-rain', file: 'thunder_rain.ogg', level: 0.6 },
                 { id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.3 }] } },
];

// ---- CATEGORY · ROOM INTENTIONS — atmospheres poured into a room ----
// Not a factual recording (that is NATURAL FIELDS) but a composed PLACE: two or
// three sources of the field library curved through a chosen room, so the
// intention IS the space — a dome, a chapel, an abyss. Drone off: the recordings
// are the sound, the chamber is the architecture. Every source is rights-clean
// (see assets/bank/manifest.json). Deterministic — a plate reproduces the room.
const ROOM_INTENTIONS = [
  { id: 'ri-copper-dome', kind: 'compose', code: 'RI-01', name: 'COPPER DOME', meta: 'birds · wind · bright',
    rev: '1.1', tier: 'room intention · field + chamber',
    note: 'birds and wind from an open morning, gathered into a bright resonant room — the outside air brought in.',
    config: { drone: false, chamber: 'glass', lens: 3,
      ambience: [{ id: 'dawn-chorus', file: 'dawn_chorus.ogg', level: 0.58 },
                 { id: 'wind-trees', file: 'wind_trees.ogg', level: 0.3 }] } },
  { id: 'ri-stone-chapel', kind: 'compose', code: 'RI-02', name: 'STONE CHAPEL', meta: 'water · stone',
    rev: '1.1', tier: 'room intention · field + chamber',
    note: 'water at a lake\'s edge over thin stone, held in a grain of stone reverb — a cool, resonant hollow.',
    config: { drone: false, chamber: 'grain', lens: 5,
      ambience: [{ id: 'lake-lapping', file: 'lake_lapping.ogg', level: 0.46 },
                 { id: 'water-trickle', file: 'water_trickle.ogg', level: 0.3 }] } },
  { id: 'ri-glass-glacier', kind: 'compose', code: 'RI-03', name: 'GLASS GLACIER', meta: 'ice · wind · shimmer',
    rev: '1.0', tier: 'room intention · field + chamber',
    note: 'a frozen lake speaking in glissandi and wind over the ice, opened into a shimmering hall — a cathedral of cold.',
    config: { drone: false, chamber: 'shimmer', lens: 7,
      ambience: [{ id: 'singing-ice', file: 'singing_ice.ogg', level: 0.5 },
                 { id: 'wind-trees', file: 'wind_trees.ogg', level: 0.3 }] } },
  { id: 'ri-the-deep', kind: 'compose', code: 'RI-04', name: 'THE DEEP', meta: 'whale · sub · abyss',
    rev: '1.0', tier: 'room intention · field + chamber',
    note: 'the largest voice on earth, far off, under a brown floor — the deepest room the bank holds, an abyssal hall.',
    config: { drone: false, chamber: 'deep', lens: 6,
      ambience: [{ id: 'blue-whale', file: 'blue_whale.ogg', level: 0.55 },
                 { id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.28 }] } },
  { id: 'ri-rain-atrium', kind: 'compose', code: 'RI-05', name: 'RAIN ATRIUM', meta: 'storm · birds · glass',
    rev: '1.0', tier: 'room intention · field + chamber',
    note: 'rain and distant thunder with one robin, run through a glass atrium — weather heard from inside a bright room.',
    config: { drone: false, chamber: 'glass', lens: 4,
      ambience: [{ id: 'thunder-rain', file: 'thunder_rain.ogg', level: 0.5 },
                 { id: 'dawn-chorus', file: 'dawn_chorus.ogg', level: 0.3 }] } },
  { id: 'ri-mars-observatory', kind: 'compose', code: 'RI-06', name: 'MARS OBSERVATORY', meta: 'mars wind · moon · grain',
    rev: '1.0', tier: 'room intention · field + chamber',
    note: 'the first wind recorded on another planet and a moon’s magnetosphere shifted into hearing, held in a domed observatory of stone.',
    config: { drone: false, chamber: 'grain', lens: 1,
      ambience: [{ id: 'mars-wind', file: 'mars_wind.ogg', level: 0.55 },
                 { id: 'ganymede', file: 'ganymede.ogg', level: 0.35 }] } },
];

// ---- CATEGORY 02 · SIGNALS — engineered tones + masks ----
// experience-backed tones (launch via ref), renamed to their parameter
const SIGNAL_TONES = [
  ['deep-delta', 'SIG-01', 'DELTA', '2 Hz', 'entrainment · headphones', '1.2'],
  ['theta', 'SIG-02', 'THETA', '6 Hz', 'entrainment · headphones', '1.2'],
  ['flow', 'SIG-03', '8 HZ', 'α–θ border', 'entrainment · headphones', '1.0'],
  ['alpha', 'SIG-04', 'ALPHA', '10 Hz', 'entrainment · headphones', '1.1'],
  ['concentration', 'SIG-05', 'BETA', '14 Hz', 'entrainment · headphones', '1.0'],
  ['focus-beta', 'SIG-06', 'BETA', '20 Hz', 'entrainment · headphones', '1.0'],
  ['schumann', 'SIG-07', '7.83 HZ', 'Schumann', 'tradition · labeled, not calibrated', '1.0'],
  ['manifestation', 'SIG-08', '528 HZ', 'MI', 'tradition · no known mechanism', '1.0'],
  ['aigu', 'SIG-09', 'AIGU', 'high register', 'sensation · not a mechanism', '1.0'],
].map(([ref, code, name, meta, tier, rev]) => {
  const e = EXPERIENCES.find(x => x.id === ref);
  return { id: `xp-${ref}`, kind: 'experience', ref, code, name, meta, rev, tier,
    note: e ? e.note : '', spec: specFromExperience(e) };
});
const SIGNAL_MASKS = [
  { id: 'cf-pink', kind: 'compose', code: 'SIG-10', name: 'NOISE', meta: 'Pink Spectrum',
    rev: '1.0', tier: 'generated · ISO', drone: true,
    note: 'equal energy per octave — the gentlest broadband mask, the one most reached for to sleep',
    config: { drone: false, chamber: 'synth', lens: 6,
      ambience: [{ id: 'pink-soft', file: 'pink_noise_soft.ogg', level: 0.85 }] } },
  { id: 'cf-brown', kind: 'compose', code: 'SIG-11', name: 'NOISE', meta: 'Brown Spectrum',
    rev: '1.0', tier: 'generated · ISO',
    note: 'energy weighted to the low end, furthest from speech — the deep mask',
    config: { drone: false, chamber: 'synth', lens: 6,
      ambience: [{ id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.85 }] } },
  { id: 'cf-white', kind: 'compose', code: 'SIG-12', name: 'NOISE', meta: 'White Spectrum',
    rev: '1.0', tier: 'generated · ISO',
    note: 'every frequency at equal weight — the flat reference, a wall of air',
    config: { drone: false, chamber: 'synth', lens: 3,
      ambience: [{ id: 'white-flat', file: 'white_noise_flat.ogg', level: 0.72 }] } },
  { id: 'cf-masque', kind: 'compose', code: 'SIG-13', name: 'MASK', meta: 'pink · 6/min',
    rev: '1.1', tier: 'generated · adaptive',
    note: 'a pink field breathing six times a minute — the room disappears into it',
    config: { carrier: 136.10, chamber: 'synth', lens: 6,
      ambience: [{ id: 'pink-soft', file: 'pink_noise_soft.ogg', level: 0.7 },
                 { id: 'breath-swell', file: 'brown_noise_6bpm_breath_clock_swell.ogg', level: 0.4 }] } },
  { id: 'cf-sub', kind: 'compose', code: 'SIG-14', name: 'SUB', meta: '34 Hz · felt',
    rev: '1.0', tier: 'vibroacoustic · needs a subwoofer or body transducer',
    note: 'a low tone in the vibroacoustic band under a brown field. On earbuds nearly silent — it wants a sub or a body transducer to become real. Adjunctive; keep the level moderate.',
    config: { carrier: 34, chamber: 'deep', lens: 1,
      ambience: [{ id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.4 }] } },
];

// ---- CATEGORY 03 · RESEARCH — protocols with a literature ----
const RESEARCH = [
  { id: 'cf-signal40', kind: 'compose', code: 'RES-01', name: 'GENUS', meta: '40 Hz · sensory',
    rev: '2.3', tier: 'neurostimulation research · NOT a wellness or relaxation claim',
    note: '40 Hz carried three ways at once — gated carrier, pulsed field, standing pattern; no headphones needed. This line targets Alzheimer’s mechanisms in trials (the GENUS lineage), not ordinary relaxation. A binaural/isochronic analog of that sensory stimulation: promising, unproven, and filed here as research, not as a benefit.',
    sources: [
      'Martorell et al. (2019), Cell — combined 40 Hz auditory + visual stimulation (Tsai/Boyden, MIT).',
      'Iaccarino et al. (2016), Nature — 40 Hz gamma entrainment reduces amyloid (mouse, visual).',
      'Chan et al. (2022), PLOS ONE — 40 Hz sensory stimulation, human feasibility/safety.',
      'ASSR literature — the 40 Hz auditory steady-state response is a robust, measurable EEG phenomenon.',
    ],
    config: { carrier: 183.58, beat: 40, beatMode: 'isochronic',
      suiteId: 'etud-5', chamber: 'grain', lens: 3,
      ambience: [{ id: 'pulse-40', file: 'brown_noise_40hz_pulse.ogg', level: 0.35 }] } },
  (() => { const e = EXPERIENCES.find(x => x.id === 'gamma-40');
    return { id: 'xp-gamma-40', kind: 'experience', ref: 'gamma-40', code: 'RES-02',
      name: 'GAMMA', meta: '40 Hz · binaural', rev: '1.2',
      tier: 'neurostimulation research · NOT a wellness or relaxation claim',
      note: e ? e.note : '', spec: specFromExperience(e),
      sources: [
        'Martorell et al. (2019), Cell — 40 Hz light + sound (Tsai/Boyden, MIT); Alzheimer’s mechanisms.',
        'Garcia-Argibay et al. (2019), Psychological Research — meta-analysis of binaural-beat effects.',
        'Huang & Charyton (2008), Altern Ther Health Med — review of brainwave entrainment.',
      ] }; })(),
];

// ---- CATEGORY 04 · EXPEDITIONS — data made audible ----
const EXPEDITIONS = [
  { id: 'cf-observatoire', kind: 'compose', code: 'EXP-01', name: 'JUPITER', meta: 'Juno · JWST',
    rev: '1.1', tier: 'data sonification',
    note: 'Ganymede’s magnetosphere and the Carina cliffs, shifted into hearing, over stone arches',
    config: { carrier: 136.10, suiteId: 'organ-1', chamber: 'grain', lens: 2,
      ambience: [{ id: 'ganymede', file: 'ganymede.ogg', level: 0.55 },
                 { id: 'jwst-carina', file: 'jwst_carina.ogg', level: 0.4 }] } },
  { id: 'cf-glace', kind: 'compose', code: 'EXP-02', name: 'ICE', meta: 'lake ice',
    rev: '1.0', tier: 'field recording',
    note: 'a frozen lake speaks in descending glissandi — the specimen listens',
    config: { carrier: 172.06, suiteId: 'organ-9', chamber: 'glass', lens: 7,
      ambience: [{ id: 'singing-ice', file: 'singing_ice.ogg', level: 0.6 }] } },
];

// ---- CATEGORY 05 · INSTRUMENTS — owned recordings, played ----
// A real Prophet-5 enters SOMA.TONE two honest ways at once: its measured
// harmonic fingerprint drives the bank live at any pitch (the sample never
// plays), and its actual 88-second stereo pads ride the field rack as owned
// recordings (the chorus and drift a wavetable cannot hold). These presets
// let the ear hear the difference.
const INSTRUMENTS = [
  { id: 'ins-prophet-c', kind: 'compose', code: 'INS-01', name: 'PROPHÈTE', meta: 'C · 130.8 Hz',
    rev: '1.0', tier: 'instrument · fingerprint + owned pad',
    note: 'the bank wears the measured spectrum of a real Prophet-5, tuned to C — and its own C2 pad lies underneath, the analog chorus the wavetable cannot hold. The synth resynthesised and the synth itself, sounding together.',
    config: { carrier: 130.81, wave: 'prophet', chamber: 'glass', lens: 2,
      ambience: [{ id: 'prophet-grave', file: 'prophet_grave.ogg', level: 0.5 }] } },
  { id: 'ins-prophet-choir', kind: 'compose', code: 'INS-02', name: 'CHŒUR', meta: 'C1 · C2 · C3',
    rev: '1.0', tier: 'instrument · owned recording, played',
    note: 'three registers of the same Prophet-5, C stacked across three octaves — no synthesis, only the recording: chorus, drift, stereo width. The felt sub wants a subwoofer or a body transducer to arrive.',
    config: { drone: false, chamber: 'deep', lens: 6,
      ambience: [{ id: 'prophet-sub', file: 'prophet_sub.ogg', level: 0.5 },
                 { id: 'prophet-grave', file: 'prophet_grave.ogg', level: 0.45 },
                 { id: 'prophet-bas', file: 'prophet_bas.ogg', level: 0.4 }] } },
  { id: 'ins-prophet-528', kind: 'compose', code: 'INS-03', name: 'MI · PROPHÈTE', meta: '528 Hz',
    rev: '1.0', tier: 'instrument · fingerprint · the tone is tradition, the timbre is measured',
    note: 'the 528 reference tone voiced by the Prophet fingerprint instead of a bare sine — the number stays folklore, the timbre is real. Its own high C5 air floats above.',
    config: { carrier: 528, wave: 'prophet', chamber: 'shimmer', lens: 4,
      ambience: [{ id: 'prophet-aigu', file: 'prophet_aigu.ogg', level: 0.3 }] } },
];

// ---- CATEGORY 06 · DRIFTS — ambient chord fields, voiced by the Prophet ----
// Cadence-averse progressions after the sound-healing / minimalist canon,
// turning one chord per breath, the whole pool wearing the Prophet-5
// fingerprint. The drone is off — the chord field itself is the ground.
const DRIFTS = [
  { id: 'dr-stone', kind: 'compose', code: 'DRF-01', name: 'STONE', meta: 'deep · filtered · barely moving',
    rev: '1.0', tier: 'ambient chord field · after Aphex Twin',
    note: 'I–IV–V under a maj7/dom7 veil, sunk to the sub register and filtered almost shut — the chords more felt than heard, a brown floor beneath. Stone in Focus.',
    config: { carrier: 68.05, drone: false, suiteWave: 'prophet', suiteId: 'drift-1', chamber: 'deep', lens: 1, spread: 0.5, cutoff: 1200,
      ambience: [{ id: 'brown-smooth', file: 'brown_noise_smoothed.ogg', level: 0.32 }] } },
  { id: 'dr-cristal', kind: 'compose', code: 'DRF-02', name: 'CRISTAL', meta: 'C minor · shared tones',
    rev: '1.0', tier: 'ambient chord field · after Aphex Twin',
    note: 'a minor seventh sliding to its relative major on common tones, almost nothing moving — over a frozen lake speaking in glissandi. Xtal.',
    config: { carrier: 130.81, drone: false, suiteWave: 'prophet', suiteId: 'drift-2', chamber: 'glass', lens: 6, spread: 0.7, cutoff: 2000,
      ambience: [{ id: 'singing-ice', file: 'singing_ice.ogg', level: 0.3 }] } },
  { id: 'dr-rhubarb', kind: 'compose', code: 'DRF-03', name: 'RHUBARBE', meta: 'A · bright wash',
    rev: '1.0', tier: 'ambient chord field · after Aphex Twin',
    note: 'a bright vi-rooted wash with added sixths, birds at the edge of first light — nothing hurried, open and airy. Rhubarb.',
    config: { carrier: 220.00, drone: false, suiteWave: 'prophet', suiteId: 'drift-3', chamber: 'shimmer', lens: 4, spread: 0.85, cutoff: 3200,
      ambience: [{ id: 'dawn-chorus', file: 'dawn_chorus.ogg', level: 0.28 }] } },
  { id: 'dr-clairiere', kind: 'compose', code: 'DRF-04', name: 'CLAIRIÈRE', meta: 'E♭ · three bright fields',
    rev: '1.0', tier: 'ambient chord field · after Apje',
    note: 'three major fields, the middle one borrowed from far off — bright, unhurried, no shadow. Opened wide and airy.',
    config: { carrier: 155.56, drone: false, suiteWave: 'prophet', suiteId: 'drift-4', chamber: 'shimmer', lens: 4, spread: 0.85, cutoff: 3200 } },
  { id: 'dr-aeroport', kind: 'compose', code: 'DRF-05', name: 'AÉROPORT', meta: 'D · no cadence',
    rev: '1.0', tier: 'ambient chord field · after Eno',
    note: 'maj-sevenths that return without ever arriving — no dominant, no home, only the turning. Music for Airports, on the breath.',
    config: { carrier: 146.83, drone: false, suiteWave: 'prophet', suiteId: 'drift-5', chamber: 'glass', lens: 5, spread: 0.75, cutoff: 2800 } },
  { id: 'dr-voiles', kind: 'compose', code: 'DRF-06', name: 'VOILES', meta: 'whole tone · no ground',
    rev: '1.0', tier: 'ambient chord field · after Debussy',
    note: 'parallel ninths planing down by whole tones — a scale with no leading tone, so nothing pulls home. Voiles, opened to the air.',
    config: { carrier: 130.81, drone: false, suiteWave: 'prophet', suiteId: 'drift-6', chamber: 'grain', lens: 7, spread: 0.85, cutoff: 3400 } },
];

// ---- CATEGORY 07 · NAPPES — five-voice fields, the harmonic organism ----
// Prophet-voiced fields under the five-voice law: common tones held, few
// voices moving, and the chords bloom in turn (root first, top colour last)
// rather than attacking together. Held longer than the drifts — several
// breaths per chord — some sitting on a natural element.
const NAPPES = [
  { id: 'np-halo', kind: 'compose', code: 'NAP-01', name: 'HALO', meta: 'C · one luminous object',
    rev: '1.0', tier: 'five-voice field',
    note: 'a single maj9♯11 whose inner voices exchange register — nothing progresses, the light merely rotates. White air.',
    config: { carrier: 130.81, drone: false, suiteWave: 'prophet', suiteId: 'nappe-1', chamber: 'shimmer', lens: 4, spread: 0.8, cutoff: 3200 } },
  { id: 'np-estuaire', kind: 'compose', code: 'NAP-02', name: 'ESTUAIRE', meta: 'A♭ · two shores',
    rev: '1.0', tier: 'five-voice field',
    note: 'two major ninths a third apart, alternating so slowly that neither becomes home — tidal glass, water at the edge.',
    config: { carrier: 207.65, drone: false, suiteWave: 'prophet', suiteId: 'nappe-2', chamber: 'glass', lens: 6, spread: 0.75, cutoff: 2600,
      ambience: [{ id: 'lake-lapping', file: 'lake_lapping.ogg', level: 0.28 }] } },
  { id: 'np-orbite', kind: 'compose', code: 'NAP-03', name: 'ORBITE', meta: 'G · suspended circulation',
    rev: '1.0', tier: 'five-voice field',
    note: 'G and D held below while three upper voices pass slowly above — soft gravity, a single bass that never leaves.',
    config: { carrier: 98.00, drone: false, suiteWave: 'prophet', suiteId: 'nappe-3', chamber: 'deep', lens: 3, spread: 0.6, cutoff: 1800 } },
  { id: 'np-nacre', kind: 'compose', code: 'NAP-04', name: 'NACRE', meta: 'E · close inner movement',
    rev: '1.0', tier: 'five-voice field',
    note: 'four voices held, only one moving at a time (C♯ → D♯ → A♯ → C♯) — almost one chord, a pearl turning.',
    config: { carrier: 164.81, drone: false, suiteWave: 'prophet', suiteId: 'nappe-4', chamber: 'glass', lens: 2, spread: 0.7, cutoff: 2800 } },
  { id: 'np-horizon', kind: 'compose', code: 'NAP-05', name: 'HORIZON', meta: 'B♭ · open fifths',
    rev: '1.0', tier: 'five-voice field',
    note: 'wide, consonant and nearly empty — harmony appears through overtones rather than density. Distant blue.',
    config: { carrier: 116.54, drone: false, suiteWave: 'prophet', suiteId: 'nappe-5', chamber: 'deep', lens: 1, spread: 0.85, cutoff: 2000 } },
  { id: 'np-lichen', kind: 'compose', code: 'NAP-06', name: 'LICHEN', meta: 'F · slow organic drift',
    rev: '1.0', tier: 'five-voice field',
    note: 'a modal field growing around an F pedal, breathing unevenly (4·7·5·8), no major or minor declared at first — moss, wind in the pines.',
    config: { carrier: 174.61, drone: false, suiteWave: 'prophet', suiteId: 'nappe-6', chamber: 'grain', lens: 5, spread: 0.65, cutoff: 2200,
      ambience: [{ id: 'wind-trees', file: 'wind_trees.ogg', level: 0.3 }] } },
  { id: 'np-parhelie', kind: 'compose', code: 'NAP-07', name: 'PARHÉLIE', meta: 'D♭ · three suns',
    rev: '1.0', tier: 'five-voice field',
    note: 'three unrelated major-seventh colours joined by one common upper tone held throughout — a prism, three suns at once.',
    config: { carrier: 138.59, drone: false, suiteWave: 'prophet', suiteId: 'nappe-7', chamber: 'shimmer', lens: 4, spread: 0.85, cutoff: 3400 } },
  { id: 'np-dormance', kind: 'compose', code: 'NAP-08', name: 'DORMANCE', meta: 'A · almost silence',
    rev: '1.0', tier: 'five-voice field',
    note: 'a single minor field without sorrow — spacious, neutral, bodily; a voice leaves and returns in another register. Warm dark.',
    config: { carrier: 110.00, drone: false, suiteWave: 'prophet', suiteId: 'nappe-8', chamber: 'deep', lens: 1, spread: 0.5, cutoff: 1400 } },
  { id: 'np-meridien', kind: 'compose', code: 'NAP-09', name: 'MÉRIDIEN', meta: 'E♭ · parallel light',
    rev: '1.0', tier: 'five-voice field',
    note: 'add-nine shapes moving without function, one voice lingering behind at every change — pale current.',
    config: { carrier: 155.56, drone: false, suiteWave: 'prophet', suiteId: 'nappe-9', chamber: 'glass', lens: 7, spread: 0.8, cutoff: 2600 } },
  { id: 'np-source', kind: 'compose', code: 'NAP-10', name: 'SOURCE', meta: 'C♯ · upward without arrival',
    rev: '1.0', tier: 'five-voice field',
    note: 'the bass ascends while the upper field stays nearly motionless — clear water, rising without arriving.',
    config: { carrier: 138.59, drone: false, suiteWave: 'prophet', suiteId: 'nappe-10', chamber: 'glass', lens: 6, spread: 0.7, cutoff: 2400,
      ambience: [{ id: 'water-trickle', file: 'water_trickle.ogg', level: 0.26 }] } },
];

// tag a fixed category + derived spec onto each list, in order
function tag(list, category) {
  return list.map(s => ({
    ...s, category,
    spec: s.spec || (s.config ? specFromCompose(s.config) : {}),
  }));
}

// ---- CATEGORY 05 · COMPOSITIONS — the scored programmes ----
const COMPOSITIONS = PROTOCOLS.map((p, i) => ({
  id: `se-${p.id}`, kind: 'seance', ref: p.id, minutes: 20,
  category: 'COMPOSITIONS', code: `CMP-${String(i + 1).padStart(2, '0')}`,
  name: p.name, meta: '20:00', rev: '1.0', tier: 'scored programme · reproducible',
  note: p.note || '', spec: specFromProtocol(),
}));

export const BUILTIN_SESSIONS = [
  ...tag(NATURAL, 'NATURAL FIELDS'),
  ...tag(ROOM_INTENTIONS, 'ROOM INTENTIONS'),
  ...tag([...SIGNAL_TONES, ...SIGNAL_MASKS], 'SIGNALS'),
  ...tag(RESEARCH, 'RESEARCH'),
  ...tag(EXPEDITIONS, 'EXPEDITIONS'),
  ...tag(INSTRUMENTS, 'INSTRUMENTS'),
  ...tag(DRIFTS, 'DRIFTS'),
  ...tag(NAPPES, 'NAPPES'),
  ...COMPOSITIONS,
  // The web demo lists only sessions whose every material is deployed —
  // a curated absence, never a broken entry (no-op inside the desktop shell).
].filter(session => composeAvailable(session));

export function savedSessions() {
  try {
    const v = JSON.parse(localStorage.getItem(LIB_KEY));
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}
export function allSessions() { return [...BUILTIN_SESSIONS, ...savedSessions()]; }
export function getSession(id) { return allSessions().find(s => s.id === id) || null; }
export function isBuiltin(id) { return BUILTIN_SESSIONS.some(s => s.id === id); }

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
