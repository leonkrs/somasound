// THE PLAYED INSTRUMENT — what your hands are on.
//
// SOMA has always been able to answer this; it has never been able to SAY it.
// The carrier's waveform lived in a VOICES panel and the Prophet A/B lived in
// a different one, so a player arriving with a MIDI keyboard had to go looking
// through two surfaces to learn what they were about to play.
//
// This module is the single answer, and deliberately the single ACTION. The
// spine cell reads it, and `SOMA.play.set()` is the one named entry point that
// changes it — so MIDI learn, hardware, or a plugin parameter can drive the
// same path later without any of them reaching into a DOM node. Nothing here
// touches the FIELD: choosing what you play never disturbs what is playing
// under you.

import { MATERIALS } from './engine/material.js';

// ---------------------------------------------------------------------------
// What is genuinely playable TODAY, and what is honestly not yet.
//
// `pending` entries are shown and are NOT selectable. That is on purpose. A
// recipe under grammar v1 records the played instrument as `voices[0].wave`
// plus the boolean `prophetReal` — it has no way to say "PROPHET II". Offering
// it would mean either a silent divergence when the moment is reopened, or an
// ENGINE_VERSION bump smuggled in behind a UI change. Both are worse than a
// greyed row that says what it is waiting for. They become selectable at 2.4.0,
// when `material` legitimately enters the recipe, and this list is the only
// thing that has to change.
// ---------------------------------------------------------------------------

export const PLAYED = [
  { id: 'sine',     label: 'SINE',     short: 'SIN', kind: 'synth', wave: 'sine',
    note: 'the bare tone — no harmonics above the fundamental' },
  { id: 'triangle', label: 'TRIANGLE', short: 'TRI', kind: 'synth', wave: 'triangle',
    note: 'odd harmonics, steeply rolled off — soft but present' },
  { id: 'sawtooth', label: 'SAW',      short: 'SAW', kind: 'synth', wave: 'sawtooth',
    note: 'every harmonic — the brightest of the four' },
  { id: 'square',   label: 'SQUARE',   short: 'SQR', kind: 'synth', wave: 'square',
    note: 'odd harmonics, hollow — reads as a woodwind' },

  { id: 'prophet1', label: 'PROPHET I', short: 'P I', kind: 'real',
    note: 'the owned Prophet-5 recording, pitched to the carrier — chorus and drift a wavetable cannot carry' },

  { id: 'prophet2', label: 'PROPHET II', short: 'P II', kind: 'material',
    material: 'prophet2', pending: '2.4.0',
    note: 'registered and measured — playable once a material may be sealed into a moment' },
  { id: 'steinway', label: 'STEINWAY LITE', short: 'STW', kind: 'material',
    material: 'steinway', pending: '2.4.0',
    note: 'registered and measured — development only until its rights are confirmed' },
];

export const playable = () => PLAYED.filter(p => !p.pending);

export const byId = (id) => PLAYED.find(p => p.id === id) || null;

/**
 * What is being played right now, read from the engine rather than remembered.
 * There is no separate stored selection to drift out of sync: the engine's own
 * state IS the selection, so a recipe load or a session recall reports
 * correctly without this module being told.
 */
export function current(audio) {
  if (audio?.prophetReal) return byId('prophet1');
  const wave = audio?.voices?.[0]?.wave ?? 'sine';
  return PLAYED.find(p => p.kind === 'synth' && p.wave === wave) ?? byId('sine');
}

/**
 * Change the played instrument. The one action — UI, MIDI, hardware and any
 * future plugin surface all come through here.
 *
 * Returns `{ ok, id, reason }` rather than throwing: a controller sending an
 * out-of-range value is a normal event, not an exception.
 */
export function set(audio, id) {
  const inst = byId(id);
  if (!inst) return { ok: false, id: null, reason: 'unknown instrument' };
  if (inst.pending)
    return { ok: false, id, reason: `${inst.label} arrives at engine ${inst.pending}` };
  if (!audio) return { ok: false, id, reason: 'no engine' };

  if (inst.kind === 'real') {
    audio.setProphetReal(true);
  } else {
    // leave the real pad first, or the carrier stays ducked under it
    if (audio.prophetReal) audio.setProphetReal(false);
    // a wave-only patch: level, pan, freq and on-ness are the player's, not ours
    audio.setVoice(0, { wave: inst.wave });
  }
  return { ok: true, id, reason: null };
}

/** The collapsed spine reading, at two widths. */
export const labelFor = (inst, compact = false) =>
  compact ? (inst?.short ?? '—') : (inst?.label ?? '—');

/**
 * Which registered materials exist but cannot be played yet, and why. The
 * drawer states this rather than hiding it, so the gap is legible instead of
 * looking like a missing feature.
 */
export const pendingMaterials = () =>
  PLAYED.filter(p => p.pending).map(p => ({
    ...p, registered: !!MATERIALS[p.material],
  }));
