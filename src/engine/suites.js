// Harmonic suites — a library of loopable chord fields in the nocturne
// register, ~100 progressions across eleven families.
//
// Progressions are authored as chord SYMBOLS (roman-numeral grammar) and
// compiled to five-note voicings by one rule, so the whole library
// shares a voice: bass an octave below the chord root, root, third,
// fifth, crown. Degrees at or above the fifth drop an octave — which is
// exactly how the original hand voicings sat. Chords never strike; the
// pool glides. Offsets are semitones from the suite root, and the suite
// root is the carrier shifted by PITCH — the library transposes live.
//
// Clocks: BREATH (one field per breath cycle), BPM (four beats per
// field, tap-settable), or fixed seconds. The language is measurement.

// ---------------- chord grammar ----------------

const DEGREES = {
  minor: { i: 0, N: 1, ii: 2, III: 3, iv: 5, v: 7, V: 7, VI: 8, VII: 10 },
  major: {
    I: 0, N: 1, II: 2, ii: 2, bIII: 3, iii: 4, IV: 5, iv: 5,
    V: 7, v: 7, bVI: 8, vi: 9, bVII: 10, vii: 11,
  },
};

// symbol → { label, offsets }. Grammar: degree token, optional °, then
// suffixes: ∆ 7 9 6 b9 sus 5(open fifth organum), optional /P (pedal bass).
function compileChord(sym, keyType) {
  const pedal = sym.endsWith('/P');
  const body = pedal ? sym.slice(0, -2) : sym;
  const m = body.match(/^(b?[IViv]+|N)(°?)(.*)$/);
  if (!m) throw new Error(`bad chord symbol: ${sym}`);
  const [, deg, dim, suffix] = m;
  const table = DEGREES[keyType];
  if (!(deg in table)) throw new Error(`degree ${deg} not in ${keyType}: ${sym}`);
  let r = table[deg];
  if (r >= 5) r -= 12; // high degrees sit below the root — nocturne register

  const majorQuality = deg === 'N' || deg[0] === 'b'
    ? true
    : deg === deg.toUpperCase();
  let intervals;
  if (suffix.includes('5')) intervals = [0, 7, 12];         // organum
  else if (dim === '°') intervals = [0, 3, 6];
  else if (suffix.includes('sus')) intervals = [0, 5, 7];
  else intervals = majorQuality ? [0, 4, 7] : [0, 3, 7];

  const ext = [];
  if (suffix.includes('∆')) ext.push(11);
  else if (suffix.includes('7')) ext.push(10);
  if (suffix.includes('b9')) ext.push(13);
  else if (suffix.includes('9')) ext.push(14);
  if (suffix.includes('6')) ext.push(9);
  const tones = [...intervals, ...ext];

  // the voicing rule: bass, then up to four tones, crowned by the octave
  let offsets;
  if (tones.length <= 3) offsets = [r - 12, r, ...tones.slice(1).map(t => r + t), r + 12];
  else offsets = [r - 12, r, ...tones.slice(1, 4).map(t => r + t)];
  if (tones.length >= 5) offsets = [r - 12, ...tones.slice(1, 5).map(t => r + t)];
  if (pedal) offsets[0] = -12; // the suite root holds the ground
  offsets = [...new Set(offsets)]; // organum doubles collapse to one voice

  return { label: sym.replace('/P', '·P'), offsets };
}

// ---------------- the library ----------------

export const FAMILIES = [
  { id: 'noct',  label: 'NOCT' },
  { id: 'prel',  label: 'PRÉL' },
  { id: 'berc',  label: 'BERC' },
  { id: 'valse', label: 'VALSE' },
  { id: 'mazur', label: 'MAZUR' },
  { id: 'ball',  label: 'BALL' },
  { id: 'march', label: 'MARCH' },
  { id: 'etud',  label: 'ÉTUD' },
  { id: 'organ', label: 'ORGAN' },
  { id: 'pedal', label: 'PÉDAL' },
  { id: 'chrom', label: 'CHROM' },
  { id: 'drift', label: 'DRIFT' },
];

// [family, keyType, [symbols-or-raw, note], ...]
const LIB = {
  noct: ['minor', [
    ['i9 VI∆ iv7 V7b9', 'the night piece'],
    ['i VI III VII', 'descending lights'],
    ['i iv VII III', 'ladder of thirds'],
    ['i v VI iv V7', 'pale rounds'],
    ['i9 iv9 i9 V7', 'slow tide'],
    ['i VI ii° V7', 'sighing cadence'],
    ['i III iv VI', 'inner dusk'],
    ['i VII VI V7', 'andalouse'],
    ['i VI III iv V7b9', 'long shadow'],
    ['i N V7 i', 'napolitaine'],
    ['i9 v iv7 VI∆', 'low mirror'],
    ['i iv i V7', 'plain lament'],
  ]],
  prel: ['major', [
    { raw: true, note: 'op. 28 № 4 lineage — the chromatic descent', chords: [
      { label: 'i',  offsets: [-12, 0, 3, 7, 12] },
      { label: '↓1', offsets: [-12, 0, 2, 7, 11] },
      { label: '↓2', offsets: [-14, -2, 2, 5, 11] },
      { label: '↓3', offsets: [-14, -2, 1, 5, 10] },
      { label: '↓4', offsets: [-17, -5, 0, 4, 9] },
      { label: 'V',  offsets: [-17, -5, -1, 2, 7] },
    ]},
    ['I vi ii7 V7', 'the turning wheel'],
    ['I IV I V', 'first light'],
    ['I∆ iii IV∆ V7', 'clear morning'],
    ['vi IV I V', 'inverted round'],
    ['I V vi iii IV I IV V', 'canon'],
    { key: 'minor', sym: 'i VII VI VII', note: 'aeolian wave' },
    ['I bVII IV I', 'mixolydienne'],
    ['I bVI bVII I', 'borrowed dusk'],
    { key: 'minor', sym: 'i VI∆ III∆ VII7', note: 'circle of thirds' },
    ['ii7 V7 I∆ vi7', 'cycle engine'],
    ['I/P IV/P I/P V/P', 'pedal prelude'],
  ]],
  berc: ['major', [
    ['I9/P IV/P I6/P V9/P', 'the rocking pedal'],
    ['I/P IV/P', 'two fields'],
    ['I9/P V7/P', 'lull'],
    ['I/P ii7/P IV/P V7/P', 'four-hand cradle'],
    ['I6 IV9 I6 V9/P', 'high cradle'],
    ['I∆ vi9 IV∆ Vsus', 'suspended song'],
    ['I/P bVII/P', 'soft modal rock'],
    ['I9 IV∆ I9 IV6', 'amber cradle'],
  ]],
  valse: ['major', [
    ['I V7 vi iii IV I ii7 V7', 'grande valse lente'],
    { key: 'minor', sym: 'i V7 i iv VI V7', note: 'valse triste' },
    ['I vi IV V7', 'salon round'],
    { key: 'minor', sym: 'i VI V7 i', note: 'minor turn' },
    ['I∆ I6 IV∆ V9', 'glass waltz'],
    { key: 'minor', sym: 'i9 iv6 V7b9 i9', note: 'shadow waltz' },
    ['I iii vi IV V', 'long ribbon'],
    { key: 'minor', sym: 'i III VI ii° V7', note: 'spiral waltz' },
  ]],
  mazur: ['minor', [
    ['i VII i v', 'dorian step'],
    { key: 'major', sym: 'I ii I bVII', note: 'village mode' },
    ['i VI VII i', 'stamped round'],
    ['i v VII iv', 'low heel'],
    { key: 'major', sym: 'I bIII IV I', note: 'bright mediant' },
    ['i VII III VI', 'falling fourths'],
    { key: 'major', sym: 'I vi bVI V', note: 'chromatic sway' },
    ['i iv VII VI V', 'five step'],
  ]],
  ball: ['major', [
    ['I∆ vi IV∆ ii7 V7 iii IV V', 'first ballade'],
    { key: 'minor', sym: 'i VI III VII iv i V7 i', note: 'second ballade' },
    ['I iii IV iv I V7 vi V', 'borrowed light'],
    { key: 'minor', sym: 'i VII VI V7 VI VII i i9', note: 'wave form' },
    ['I V vi IV ii V7 I∆ I6', 'open road'],
    { key: 'minor', sym: 'i9 iv7 VII7 III∆ VI∆ ii° V7b9 i9', note: 'full circle' },
    ['I∆ IV∆ iii7 vi9 ii7 V9 I9 I', 'ascending story'],
    { key: 'minor', sym: 'i V7 VI III iv i ii° V7', note: 'return story' },
  ]],
  march: ['minor', [
    { raw: true, note: 'op. 28 № 20 lineage — grave', chords: [
      { label: 'i',  offsets: [-12, 0, 3, 7, 12] },
      { label: 'VI', offsets: [-16, -4, 0, 3, 8] },
      { label: 'iv', offsets: [-19, -7, -4, 0, 5] },
      { label: 'V⁷', offsets: [-17, -5, -1, 2, 5] },
      { label: 'i·', offsets: [-24, 0, 3, 7, 12] },
    ]},
    ['i iv i V7 i', 'processional'],
    ['i VI iv i', 'plain grief'],
    ['i v i iv i V7', 'stone steps'],
    ['i N i V7', 'dark neapolitan'],
    ['i VII7 VI∆ V7b9', 'iron descent'],
    ['i iv7 VI ii° V7b9 i', 'last march'],
    ['i III i VI i V7', 'bell tolling'],
  ]],
  etud: ['major', [
    ['vi7 ii7 V7 I∆', 'quint circle'],
    ['I vi IV ii V7 I', 'descending thirds'],
    { key: 'minor', sym: 'i iv VII III VI ii° V7 i', note: 'full minor circle' },
    ['I bVI I bIII I V7', 'mediant study'],
    ['I∆ iii7 vi9 IV∆ ii7 V9', 'chain study'],
    { key: 'minor', sym: 'i iv VII III', note: 'rising fourths' },
    ['I6 ii7 iii7 IV∆ V9 vi9', 'scalewise rise'],
    ['vi V IV iii ii I', 'scalewise fall'],
  ]],
  organ: ['minor', [
    ['i5 VII5 VI5 VII5', 'stone arches'],
    { key: 'major', sym: 'I5 IV5', note: 'two pillars' },
    ['i5 III5 VII5 iv5', 'cloister'],
    { key: 'major', sym: 'I5 V5 IV5 V5', note: 'high vault' },
    ['i5 VI5 VII5 i5', 'round vault'],
    ['i5 N5 i5 V5', 'phrygian arch'],
    { key: 'major', sym: 'I5 bVII5 IV5 I5', note: 'wide field' },
    ['i5 iv5 v5 i5', 'deep well'],
    { key: 'major', sym: 'I∆ II I∆ II', note: 'lydian shimmer' },
    ['i5 VII5', 'dark pair'],
  ]],
  pedal: ['minor', [
    ['i9 VI∆', 'slow pair'],
    { key: 'major', sym: 'I∆ IV∆', note: 'plain pair' },
    ['i V7', 'question answer'],
    { key: 'major', sym: 'I9 vi9', note: 'relative pair' },
    ['i iv9', 'low swing'],
    { key: 'major', sym: 'I∆ bVII', note: 'modal pair' },
    ['i9 III∆', 'mirror pair'],
    { key: 'major', sym: 'I6 ii7', note: 'step pair' },
    ['i VI iv', 'three shades'],
    { key: 'major', sym: 'I Vsus IV∆', note: 'three lights' },
  ]],
  chrom: ['minor', [
    { raw: true, note: 'lamento — the bass sinks by semitone', chords: [
      { label: 'i',  offsets: [-12, 0, 3, 7, 12] },
      { label: '↓1', offsets: [-13, -1, 3, 7, 12] },
      { label: '↓2', offsets: [-14, -2, 2, 7, 11] },
      { label: '↓3', offsets: [-15, -3, 2, 5, 11] },
      { label: '↓4', offsets: [-16, -4, 0, 5, 9] },
      { label: 'V',  offsets: [-17, -5, -1, 2, 7] },
    ]},
    { raw: true, note: 'montée — inner voices rise', chords: [
      { label: 'i',  offsets: [-12, 0, 3, 7, 12] },
      { label: '↑1', offsets: [-12, 0, 4, 7, 12] },
      { label: '↑2', offsets: [-12, 0, 4, 8, 12] },
      { label: '↑3', offsets: [-12, 1, 5, 8, 13] },
      { label: '↑4', offsets: [-12, 2, 5, 9, 14] },
      { label: '↑5', offsets: [-10, 2, 5, 9, 14] },
    ]},
    { raw: true, note: 'spirale — falling by whole tones', chords: [
      { label: 'S1', offsets: [-12, 0, 3, 7, 12] },
      { label: 'S2', offsets: [-14, -2, 2, 5, 10] },
      { label: 'S3', offsets: [-16, -4, 0, 3, 8] },
      { label: 'S4', offsets: [-18, -6, -2, 1, 6] },
    ]},
    { raw: true, note: 'voile — a veil drawn slowly', chords: [
      { label: 'V1', offsets: [-12, 0, 4, 7, 14] },
      { label: 'V2', offsets: [-13, -1, 4, 7, 13] },
      { label: 'V3', offsets: [-14, -2, 3, 6, 12] },
      { label: 'V4', offsets: [-15, -3, 2, 7, 11] },
    ]},
  ]],
  // DRIFT — ambient chord fields after the sound-healing / minimalist canon.
  // Slow, cadence-averse, made to turn on the breath and be voiced by a pad.
  drift: ['minor', [
    { raw: true, note: 'after Aphex Twin · Stone in Focus — I–IV–V under a maj7/dom7 veil, sunk to the sub and filtered almost shut, barely moving', chords: [
      { label: 'I∆',  offsets: [-12,  0, 4, 7, 11] },
      { label: 'IV∆', offsets: [-19, -7, -3, 0, 4] },
      { label: 'V7',  offsets: [-17, -5, -1, 2, 5] },
      { label: 'I7',  offsets: [-12,  0, 4, 7, 10] },
    ]},
    { raw: true, note: 'after Aphex Twin · Xtal — a minor seventh sliding to its relative major on shared tones, almost nothing moving', chords: [
      { label: 'i⁷',  offsets: [-12,  0, 3, 7, 10] },
      { label: 'VI∆', offsets: [-16, -4, 0, 3, 7] },
      { label: 'III', offsets: [-14, -2, 3, 7, 10] },
    ]},
    { raw: true, note: 'after Aphex Twin · Rhubarb — a bright vi-rooted wash with added sixths, nothing hurried', chords: [
      { label: 'vi',  offsets: [-15, -3, 0, 4, 9] },
      { label: 'IV∆', offsets: [-19, -7, -3, 0, 4] },
      { label: 'I6',  offsets: [-12,  0, 4, 7, 9] },
      { label: 'V',   offsets: [-17, -5, -1, 2, 7] },
    ]},
    { key: 'major', sym: 'I IV II I', note: 'after Apje — three bright fields, the middle one borrowed from far off' },
    { key: 'major', sym: 'I∆ iii7 vi9 IV∆', note: 'after Eno · Music for Airports — maj-sevenths that return without ever arriving' },
    { raw: true, note: 'after Debussy · Voiles — parallel ninths planing down by whole tones, no ground beneath', chords: [
      { label: 'I⁹', offsets: [-12,  0, 4, 7, 14] },
      { label: '↓',  offsets: [-14, -2, 2, 5, 12] },
      { label: '↓↓', offsets: [-16, -4, 0, 3, 10] },
      { label: '↓',  offsets: [-14, -2, 2, 5, 12] },
    ]},
  ]],
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'];
const FAMILY_NAMES = {
  noct: 'NOCTURNE', prel: 'PRÉLUDE', berc: 'BERCEUSE', valse: 'VALSE',
  mazur: 'MAZURKA', ball: 'BALLADE', march: 'MARCHE', etud: 'ÉTUDE',
  organ: 'ORGANUM', pedal: 'PÉDALE', chrom: 'CHROMATIQUE', drift: 'DÉRIVE',
};

function compileLibrary() {
  const suites = [];
  for (const [family, [defaultKey, entries]] of Object.entries(LIB)) {
    entries.forEach((entry, idx) => {
      const name = `${FAMILY_NAMES[family]} ${ROMAN[idx]}`;
      const id = `${family}-${idx + 1}`;
      if (Array.isArray(entry)) {
        const [syms, note] = entry;
        suites.push({
          id, family, name, note,
          chords: syms.split(/\s+/).map(s => compileChord(s, defaultKey)),
        });
      } else if (entry.raw) {
        suites.push({ id, family, name, note: entry.note, chords: entry.chords });
      } else {
        suites.push({
          id, family, name, note: entry.note,
          chords: entry.sym.split(/\s+/).map(s => compileChord(s, entry.key)),
        });
      }
    });
  }
  return suites;
}

export const SUITES = compileLibrary();

export const SUITE_CLOCKS = [
  { label: 'BREATH', mode: 'breath' }, // one field per breath cycle
  { label: 'BPM',    mode: 'bpm' },    // four beats per field
  { label: '8 S',    mode: 8 },
  { label: '16 S',   mode: 16 },
];

// ---------------- the engine ----------------

export class SuiteEngine {
  constructor(audio) {
    this.audio = audio;
    this.suite = null;
    this.chordIndex = 0;
    this.clockMode = 'breath';   // 'breath' | 'bpm' | seconds
    this.bpm = 100;
    this.beatsPerChord = 4;
    this.pitch = 0;              // semitones added to the carrier root
    this.click = false;          // audible metronome tick
    this.onChord = null;         // callback(chordIndex, chord)
    this.onBeat = null;          // callback(isChordBeat) — lamp + click
    this._timer = 0;
    this._beatTimer = 0;
    this._beatCount = 0;
    this._prevCyclePhase = 0;
    this._taps = [];
  }

  select(id) {
    const suite = SUITES.find(s => s.id === id) || null;
    this.suite = suite;
    this.chordIndex = 0;
    this._timer = 0;
    this._beatTimer = 0;
    this._beatCount = 0;
    this.audio.setSuiteActive(!!suite);
    if (suite) this._apply(2.5); // the first field arrives slowly
  }

  draw() { // a random suite from the whole library
    const pick = SUITES[Math.floor(Math.random() * SUITES.length)];
    this.select(pick.id);
    return pick;
  }

  setClock(mode) {
    this.clockMode = mode;
    this._timer = 0;
    this._beatTimer = 0;
    this._beatCount = 0;
  }

  setBpm(bpm) {
    this.bpm = Math.min(180, Math.max(40, Math.round(bpm)));
  }

  // tap tempo: average interval of the recent taps
  tap() {
    const now = performance.now();
    if (this._taps.length && now - this._taps[this._taps.length - 1] > 3000)
      this._taps = [];
    this._taps.push(now);
    if (this._taps.length > 5) this._taps.shift();
    if (this._taps.length >= 2) {
      const spans = [];
      for (let i = 1; i < this._taps.length; i++)
        spans.push(this._taps[i] - this._taps[i - 1]);
      const avg = spans.reduce((a, b) => a + b, 0) / spans.length;
      this.setBpm(60000 / avg);
    }
    return this.bpm;
  }

  setPitch(semitones) {
    this.pitch = Math.min(12, Math.max(-12, Math.round(semitones)));
    this.retranspose();
  }

  retranspose() {
    if (this.suite) this._apply(0.9);
  }

  currentLabel() {
    if (!this.suite) return null;
    const c = this.suite.chords[this.chordIndex];
    return `${this.suite.name} · ${this.chordIndex + 1}/${this.suite.chords.length} · ${c.label}`;
  }

  update(dt, breath) {
    if (!this.suite) return;
    let advance = false;
    if (this.clockMode === 'breath') {
      if (breath.cyclePhase < this._prevCyclePhase) advance = true;
      this._prevCyclePhase = breath.cyclePhase;
    } else if (this.clockMode === 'bpm') {
      this._beatTimer += dt;
      const beatLen = 60 / this.bpm;
      while (this._beatTimer >= beatLen) {
        this._beatTimer -= beatLen;
        this._beatCount++;
        const isChordBeat = this._beatCount % this.beatsPerChord === 0;
        if (this.onBeat) this.onBeat(isChordBeat);
        if (isChordBeat) advance = true;
      }
    } else {
      this._timer += dt;
      if (this._timer >= this.clockMode) {
        this._timer = 0;
        advance = true;
      }
    }
    if (advance) {
      this.chordIndex = (this.chordIndex + 1) % this.suite.chords.length;
      this._apply(this.clockMode === 'bpm' ? Math.min(1.8, 30 / this.bpm) : 1.8);
    }
  }

  _apply(glide) {
    const root = this.audio.voices[0].freq * Math.pow(2, this.pitch / 12);
    const chord = this.suite.chords[this.chordIndex];
    const freqs = chord.offsets.map(o => root * Math.pow(2, o / 12));
    this.audio.setSuiteChord(freqs, glide);
    if (this.onChord) this.onChord(this.chordIndex, chord);
  }
}
