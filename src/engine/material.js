// MATERIAL — sonic matter, the first layer of the TEMPORAL KERNEL
// (docs/FIGURE_KERNEL.md). A material is a set of recorded anchors plus the law
// for choosing between them and shifting one to a wanted pitch.
//
// This module is pure and holds no audio. It answers one question — "to sound
// this frequency in this material, which file, at what rate, at what trim?" —
// and both consumers the kernel calls for (the live lookahead scheduler and the
// offline renderer) can ask it without touching an AudioContext.
//
// NOTHING HERE ENTERS `captureRecipe()`. Under docs/VERSION_CONTRACT.md the
// ENGINE_VERSION bump to 2.4.0 is triggered by the first sealed moment that can
// carry a material — not by materials existing. The engine stays SM-01 2.3.0.

// ---------------------------------------------------------------------------
// Why some anchors are declared and others measured
//
// Prophet I's anchors carry IDEALISED frequencies. They are faithful to the
// shipping instrument and reproduce every moment already sealed against them;
// they are correct as they stand and must not be re-measured.
//
// Prophet II and the Steinway carry MEASURED frequencies. Both run off ideal —
// analog drift in the synth, inharmonicity and voicing in the piano — so
// storing what the recording actually does lets `playbackRate = target /
// measured` correct the error instead of baking it into every note.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Why pads carry an explicit loopSeconds — and why Prophet I does not
//
// Vorbis decoders hand back a few hundred samples more than were encoded (960
// on one of these files). Looping the whole decoded buffer therefore runs off
// the end of the material and into that padding, which is where the seam
// audibly breaks: measured over the full buffer the wrap sat at the 75th
// percentile of ordinary sample motion, and at the 22nd when clamped to exactly
// 60 s. Consumers must set `loopEnd` from this number rather than trusting
// `buffer.duration`.
//
// That applies to materials introduced from here on. It does NOT apply to
// Prophet I, which carries `loopSecondsDeferred` instead. Prophet I is the
// material that existing sealed moments reproduce, and correcting its loop —
// however genuine the defect — would change how already-sealed work sounds. A
// bug fix that alters existing reproduction is still an alteration. It waits
// for an engine-version boundary where the change is declared rather than
// slipped in. `tests/material.test.mjs` pins both halves of this split.
//
// The 60 s pads themselves are built per register by whichever loop
// construction measured better — a straight cut where the take already wraps in
// phase, an equal-power crossfade where it does not. Every seam now steps less
// than 3x the local sample motion around it, against 17x at worst before.
// ---------------------------------------------------------------------------

/** @typedef {{ id: string, freq: number, trimDb?: number }} Anchor */

export const MATERIALS = {
  prophet1: {
    id: 'prophet1',
    label: 'PROPHET I',
    kind: 'pad',                  // sustained, looped
    // NOT `loopSeconds` — deliberately. Prophet I is reproduced by moments
    // sealed under SM-01 2.3.0, which loop the whole decoded buffer including
    // the Vorbis padding. Clamping it is a valid bug fix AND an audible change
    // to existing material, so it waits for an engine boundary. The corrected
    // value is recorded here so the fix is ready, not so it can be applied.
    loopSecondsDeferred: 60,
    tuning: 'declared',
    origin: 'instrument · Prophet-5 · owned recording',
    note: 'the shipping instrument — warm, reedy, narrow',
    anchors: [
      { id: 'prophet_sub',   freq: 32.70 },
      { id: 'prophet_grave', freq: 65.41 },
      { id: 'prophet_bas',   freq: 130.81 },
      { id: 'prophet_haut',  freq: 261.63 },
      { id: 'prophet_aigu',  freq: 523.25 },
    ],
  },

  prophet1Strike: {
    id: 'prophet1Strike',
    label: 'PROPHET I · STRIKE',
    kind: 'struck',               // one-shot, never looped
    tuning: 'declared',
    origin: 'instrument · Prophet-5 · owned recording',
    note: 'the struck take — no C4 anchor has ever existed here',
    anchors: [
      { id: 'prophet_strike_sub',   freq: 32.70 },
      { id: 'prophet_strike_grave', freq: 65.41 },
      { id: 'prophet_strike_med',   freq: 130.81 },
      { id: 'prophet_strike_aigu',  freq: 523.25 },
    ],
  },

  // The BRIGHT family, chosen over DARK by the operator on 2026-07-22.
  //
  // HAUTMED2 is here, and that corrects the record. It was previously read as
  // C3 and the family was believed to have no C4 anchor. It has one: the file
  // carries -83.5 dB at 131 Hz (nothing) and -1.2 dB at 262 Hz, and a
  // range-constrained autocorrelation returns 261.80 Hz at confidence 0.99.
  // The earlier reading was an octave error — BRIGHT is bright enough that the
  // second harmonic slightly exceeds the fundamental, so the period correlates
  // just as well at 2T. This matters: without C4 every pitch between C3 and C5
  // is stretched up to a full octave, which is exactly the artifact the DARK
  // sweep measured at 4.2% of energy landing in 1.2-3.5 kHz.
  //
  // Unlike DARK, BRIGHT is essentially in tune: 0 to +2 cents across the family.
  prophet2: {
    id: 'prophet2',
    label: 'PROPHET II',
    kind: 'pad',
    loopSeconds: 60,
    tuning: 'measured',
    origin: 'instrument · Prophet-5 · owned recording',
    note: 'brighter, wider, the second harmonic carries — the singing family',
    anchors: [
      { id: 'prophet2_sub',     freq: 32.70 },
      { id: 'prophet2_basse',   freq: 65.46 },
      { id: 'prophet2_basmed',  freq: 130.83 },
      { id: 'prophet2_hautmed', freq: 261.80 },
      { id: 'prophet2_aigu',    freq: 523.88 },
    ],
  },

  // C2-C5 per the kernel spec. C6 is deliberately absent: the measured gain was
  // stretch artifact 1.7% -> 0.7%, which does not earn a fifth file.
  //
  // The trims are onset-aligned, never whole-file RMS — a piano's whole-file
  // energy is dominated by how long it rings, so matching RMS would flatten the
  // register decay that makes it a piano. Each trim is 60% of the measured
  // onset delta, so the natural ~13 dB decay across the registers survives.
  // C5 is the register that disappears: lowest onset, fastest decay.
  steinway: {
    id: 'steinway',
    label: 'STEINWAY LITE',
    kind: 'struck',
    tuning: 'measured',
    origin: 'University of Iowa Electronic Music Studios',
    note: 'struck and left to ring — the attack is the point',
    anchors: [
      { id: 'steinway_c2', freq: 65.65,  trimDb: -1.9 },
      { id: 'steinway_c3', freq: 131.19, trimDb: -2.2 },
      { id: 'steinway_c4', freq: 262.46, trimDb: 0 },
      { id: 'steinway_c5', freq: 524.30, trimDb: +2.2 },
    ],
  },
};

/** Every material id, for iteration and for the Library surface later. */
export const MATERIAL_IDS = Object.keys(MATERIALS);

export function getMaterial(material) {
  const m = typeof material === 'string' ? MATERIALS[material] : material;
  if (!m || !Array.isArray(m.anchors) || !m.anchors.length)
    throw new Error(`unknown material: ${String(material?.id ?? material)}`);
  return m;
}

/**
 * The nearest anchor in octave (log-2) distance, which is the only distance
 * that matters here: a shift is heard as a proportion of pitch, not as a
 * number of hertz. Ties resolve to the lower anchor — shifting a recording UP
 * thins it, shifting DOWN thickens it, and the thickened version keeps more of
 * the instrument's body.
 */
export function nearestAnchor(material, hz) {
  const { anchors } = getMaterial(material);
  let best = anchors[0], bd = Infinity;
  for (const a of anchors) {
    const d = Math.abs(Math.log2(hz / a.freq));
    if (d < bd - 1e-12) { bd = d; best = a; }
  }
  return best;
}

/** How far this pitch has to be dragged from its anchor, in semitones. */
export function stretchSemitones(material, hz) {
  const a = nearestAnchor(material, hz);
  return 12 * Math.log2(hz / a.freq);
}

/**
 * Everything a consumer needs to sound one pitch in one material.
 *
 * `rate` is `target / measured`, so a material whose recording sits sharp
 * corrects itself rather than carrying the error into every note. `trimDb` is
 * the anchor's own loudness compensation and is left as dB — the caller owns
 * the conversion, because the live path and the offline renderer apply gain at
 * different points in their chains.
 */
export function resolve(material, hz) {
  const m = getMaterial(material);
  const anchor = nearestAnchor(m, hz);
  return {
    material: m.id,
    anchor: anchor.id,
    file: `${anchor.id}.ogg`,
    rate: hz / anchor.freq,
    trimDb: anchor.trimDb ?? 0,
    loop: m.kind === 'pad',
    // clamp the loop to the encoded length, never to buffer.duration
    loopSeconds: m.loopSeconds ?? 0,
    stretchSemitones: 12 * Math.log2(hz / anchor.freq),
  };
}

/** dB -> linear gain, for callers that want the trim as a multiplier. */
export const trimGain = (db) => Math.pow(10, db / 20);
