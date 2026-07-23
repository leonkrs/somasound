// The MOMENT — SOMA.TONE's atom of exchange, and its version contract.
//
// THE THEORY. The instrument is not a synth with presets; it is a coordinate
// system of resonant moments. A MOMENT is one point in that space: the full
// deterministic field (voices, suite, chamber, layers), a SPACE coordinate,
// and a TIME anchor. Because the engine is deterministic, a moment re-grows
// the identical session on any machine from a few hundred bytes.
//
// THE COLLISION, RESOLVED. The source is a real Prophet-5 (megabytes, analog —
// non-reproducible if it rode in the payload). So the samples are the ENGINE,
// not the blueprint. A moment references `engine@version + hash`; the frozen
// Prophet material ships with the app. A moment opened against a different
// engine is REFUSED, never silently diverged — the version is the contract, or
// there is no contract (the same rule as a verified handover).
//
// THE SECURITY. A moment token is a valid plate (record.js): sign it with the
// Ed25519 key that never leaves the machine and the practitioner's identity IS
// their public key. The bytes are copyable; the SIGNATURE (who sealed it) and
// the SYNCHRONISED MOMENT (we were here together, at this instant) are not.
// That, not the file, is what an economy can attach to.

import { SUITES } from './suites.js';
import { encodeToken, decodeToken } from './record.js';

export const ENGINE_NAME = 'SM-01';
// BUMP THIS on any reproduction-affecting change the material hash does not
// already cover (wavetable fingerprints, chamber IRs, preset tables, the
// applyRecipe clamps). The hash below auto-covers the suite library.
export const ENGINE_VERSION = '2.4.0'; // 2.3.0: audible identity — the handmade room gains pre-delay, a moving wet stage and a longer tail; the aperture floor lifts and per-waveform makeup makes SIN/TRI/SAW/SQR distinct voices; the AIGU shimmer retunes to the carrier's harmonics (was a fixed inharmonic 5–9.5 kHz cluster)

// deterministic, isomorphic string hash (FNV-1a, 32-bit). NOT cryptographic —
// the Ed25519 signature is the security layer. This only guards against a
// field silently reproducing against a different engine.
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// the reproduction-critical material of the suite library, canonicalised so
// key/order noise never moves the hash — only real content changes do
export function suiteMaterial(suites) {
  return suites
    .map(s => `${s.id}=${s.chords.map(c => c.offsets.join(',')).join('|')}#${s.bloom ? 1 : 0}@${(s.dwell || []).join('.')}`)
    .sort()
    .join(';');
}

export function computeEngineHash(suites, version = ENGINE_VERSION) {
  return fnv1a(version + '::' + suiteMaterial(suites));
}

export const ENGINE = {
  name: ENGINE_NAME,
  version: ENGINE_VERSION,
  hash: computeEngineHash(SUITES),
};

export const RECIPE_VERSION = 2;
export const LEGACY_ENGINE_HASH = 'ec828b4d';
const LEGACY_FORBIDDEN = [
  'material', 'figure', 'body', 'room', 'form', 'played', 'playMode',
];

export function isGenuineV1Recipe(recipe) {
  return recipe?.v === 1
    && LEGACY_FORBIDDEN.every(key =>
      !Object.prototype.hasOwnProperty.call(recipe, key));
}

function legacyInstrument(recipe) {
  if (recipe?.prophetReal) return 'prophet1';
  const wave = recipe?.voices?.[0]?.wave;
  return ['sine', 'triangle', 'sawtooth', 'square'].includes(wave)
    ? wave : 'sine';
}

export function normalizeLegacyRecipe(recipe) {
  if (!isGenuineV1Recipe(recipe))
    throw new EngineMismatch('legacy hash requires a genuine inert v1 recipe');
  return {
    ...recipe,
    material: 'none',
    figure: 'STILL',
    played: {
      instrument: legacyInstrument(recipe),
      mode: 'field',
      chord: null,
    },
    _legacyV1: true,
  };
}

export class EngineMismatch extends Error {
  constructor(msg, sealed, current) {
    super(msg);
    this.name = 'EngineMismatch';
    this.sealed = sealed || null;
    this.current = current || null;
  }
}

// seal a captured recipe into a moment: stamps the engine contract, the SPACE
// coordinate and the TIME anchor. Pass Date.now() as `sealed` from the app —
// this module stays clock-pure so a moment round-trips bit-for-bit in tests.
export function sealMoment(recipe, { sealed = 0, space = null, by = null } = {}) {
  if (recipe?.v !== RECIPE_VERSION)
    throw new EngineMismatch('this engine seals recipe v' + RECIPE_VERSION + ' only');
  const m = {
    engine: { name: ENGINE.name, version: ENGINE.version, hash: ENGINE.hash },
    sealed,
    space: space || { width: Number.isFinite(recipe.suiteSpread) ? recipe.suiteSpread : 0.5 },
    by, // the practitioner's public key — the signer fills this
  };
  return encodeToken({ ...recipe, m });
}

// open a moment token → recipe. Invalid-by-default outside its engine: a
// version/hash mismatch REFUSES rather than playing a field that would drift.
// Pass {strict:false} only to inspect a moment, never to sound it.
export function openMoment(token, { strict = true } = {}) {
  const recipe = decodeToken(token, { allowFuture: true });
  if (!strict) return recipe;

  const sealed = recipe.m?.engine;
  const current = {
    name: ENGINE.name, version: ENGINE.version, hash: ENGINE.hash,
  };
  if (!sealed)
    throw new EngineMismatch('this token carries no engine contract - refuse');

  if (sealed.hash === ENGINE.hash) {
    if (recipe.v !== RECIPE_VERSION)
      throw new EngineMismatch(
        'SM-01 2.4.0 requires recipe v2; unknown or mismatched recipe refused',
        sealed, current);
    return recipe;
  }

  if (sealed.hash === LEGACY_ENGINE_HASH) {
    if (!isGenuineV1Recipe(recipe))
      throw new EngineMismatch(
        'legacy hash is accepted only for a genuine v1 recipe with no v2 state',
        sealed, current);
    return normalizeLegacyRecipe(recipe);
  }

  throw new EngineMismatch(
    'sealed against ' + sealed.name + '@' + sealed.version + ' (' + sealed.hash
      + '); this engine is ' + ENGINE.version + ' (' + ENGINE.hash + ') - refuse',
    sealed, current);
}

export const MOMENT_PARAM = 'm';
export function momentLink(token) {
  const path = location.pathname.replace(/[^/]*$/, 'index.html');
  return `${location.origin}${path}?${MOMENT_PARAM}=${token}`;
}
export function momentTokenFromURL() {
  try { return new URLSearchParams(location.search).get(MOMENT_PARAM); }
  catch { return null; }
}
