// Calibration references, not content (Manifesto §07).
// Planetary series after Cousto's orbital-period octavation.
// Meridian series: a laboratory tuning ladder over the twelve channels.

export const PLANETARY = [
  { id: 'SOL',        label: 'SOL',          freq: 126.22 },
  { id: 'LUNA',       label: 'LUNA',         freq: 210.42 },
  { id: 'TERRA_DIES', label: 'TERRA·DIES',   freq: 194.18 },
  { id: 'TERRA_ANNUM',label: 'TERRA·ANNUM',  freq: 136.10 },
  { id: 'MERCURIUS',  label: 'MERCURIUS',    freq: 141.27 },
  { id: 'VENUS',      label: 'VENUS',        freq: 221.23 },
  { id: 'MARS',       label: 'MARS',         freq: 144.72 },
  { id: 'IUPITER',    label: 'IUPITER',      freq: 183.58 },
  { id: 'SATURNUS',   label: 'SATURNUS',     freq: 147.85 },
];

// The solfeggio ladder — the lingua franca of the sound-healing world.
// TRADITION tier: these are traditional reference tones, generated live
// by the engine like every other series; the numbers carry no verified
// bodily claim and the instrument never pretends otherwise.
export const SOLFEGGIO = [
  { id: 'S174', label: '174',      freq: 174.00 },
  { id: 'S285', label: '285',      freq: 285.00 },
  { id: 'S396', label: 'UT · 396', freq: 396.00 },
  { id: 'S417', label: 'RE · 417', freq: 417.00 },
  { id: 'S528', label: 'MI · 528', freq: 528.00 },
  { id: 'S639', label: 'FA · 639', freq: 639.00 },
  { id: 'S741', label: 'SOL · 741', freq: 741.00 },
  { id: 'S852', label: 'LA · 852', freq: 852.00 },
  { id: 'S963', label: '963',      freq: 963.00 },
];

export const MERIDIAN = [
  { id: 'LU', label: 'LU · PULMO',       freq: 110.00 },
  { id: 'LI', label: 'LI · INT·CRASSUM', freq: 117.33 },
  { id: 'ST', label: 'ST · VENTRICULUS', freq: 123.75 },
  { id: 'SP', label: 'SP · LIEN',        freq: 132.00 },
  { id: 'HT', label: 'HT · COR',         freq: 141.17 },
  { id: 'SI', label: 'SI · INT·TENUE',   freq: 146.83 },
  { id: 'BL', label: 'BL · VESICA',      freq: 156.44 },
  { id: 'KI', label: 'KI · REN',         freq: 165.00 },
  { id: 'PC', label: 'PC · PERICARDIUM', freq: 176.00 },
  { id: 'TE', label: 'TE · TRIPLEX',     freq: 187.69 },
  { id: 'GB', label: 'GB · FEL',         freq: 198.00 },
  { id: 'LR', label: 'LR · HEPAR',       freq: 211.73 },
];

// Loading a reference tunes the bank: carrier at f, a fifth above it
// quiet, an octave above quieter still.
export function applyPreset(audio, freq) {
  audio.setVoice(0, { on: true, freq: round2(freq), level: 0.5 });
  audio.setVoice(1, { on: true, freq: round2(freq * 1.5), level: 0.22 });
  audio.setVoice(2, { freq: round2(freq * 2) });
}

function round2(x) { return Math.round(x * 100) / 100; }

export const BREATH_RATIOS = [
  { label: '4:6',   inhale: 4, hold: 0, exhale: 6 },
  { label: '4:4',   inhale: 4, hold: 0, exhale: 4 },
  { label: '4:7:8', inhale: 4, hold: 7, exhale: 8 },
  { label: '6:9',   inhale: 6, hold: 0, exhale: 9 },
];
