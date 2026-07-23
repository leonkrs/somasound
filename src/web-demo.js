// THE WEB DEMO BOUNDARY — one flag, one curated list, one place.
//
// The deployed browser version of SOMA is a limited instrument: a fixed,
// curated selection of the material bank, no exports, no downloads. This
// module is the single source of truth for that boundary. Everything here is
// scoped by `webDemoActive()`, which is false inside the desktop shell — the
// desktop instrument never takes any of these branches, and nothing below
// reaches into the audio engine itself.
//
// The allowlist is deliberate curation, never sampling: it keeps every bank
// group audible except PROPHET II (desktop-reserved), all PLAYED instruments
// except prophet2, and enough of the field library that the catalogue's
// composed sessions remain honest — a session whose material is not deployed
// is hidden, not broken (see `composeAvailable`).
//
// The same list drives .vercelignore: excluded materials are not merely
// hidden, their files are absent from the deployment.

import { isDesktop } from './platform.js';

export const WEB_DEMO = true;

export const WEB_DEMO_MATERIAL_ALLOWLIST = Object.freeze([
  // NOISE — the three reached-for masks
  'pink-soft', 'brown-smooth', 'breath-swell',
  // TERRAIN — the distinctive places
  'dawn-chorus', 'lake-lapping', 'wind-trees', 'singing-ice',
  'water-trickle', 'thunder-rain',
  // OCEAN / ELSEWHERE — the far voices (marsquake keeps the door's MARS room alive)
  'blue-whale', 'mars-wind', 'marsquake',
  // PROPHET I — the signature instrument, whole (PLAYED depends on it)
  'prophet-sub', 'prophet-grave', 'prophet-bas', 'prophet-haut',
  'prophet-aigu', 'prophet-noise',
  // STEINWAY — the played piano, whole (its four anchors pitch the register)
  'steinway-c2', 'steinway-c3', 'steinway-c4', 'steinway-c5',
]);

// PLAYED instruments whose material bank is not deployed on the web.
export const WEB_DEMO_PLAYED_EXCLUDED = Object.freeze(['prophet2']);

const ALLOWED = new Set(WEB_DEMO_MATERIAL_ALLOWLIST);

export function webDemoActive(runtime = globalThis) {
  // Active only in a genuine browser page: never inside the desktop shell,
  // and never in Node test runs (no document there).
  const doc = runtime?.window?.document ?? runtime?.document;
  return WEB_DEMO && !!doc && !isDesktop(runtime);
}

// Announce the demo on the runtime so modules without an import path here
// (platform.js's download choke point) can honour the boundary without a
// circular dependency.
export function markWebDemo(runtime = globalThis) {
  if (webDemoActive(runtime)) runtime.__SOMA_WEB_DEMO__ = true;
  return webDemoActive(runtime);
}

export function materialAllowed(id, runtime = globalThis) {
  if (!webDemoActive(runtime)) return true;
  return ALLOWED.has(id);
}

// A composed catalogue entry is available only when every material it pours
// is deployed. Deterministic: derived from the allowlist, never per-visitor.
export function composeAvailable(entry, runtime = globalThis) {
  if (!webDemoActive(runtime)) return true;
  const layers = entry?.config?.ambience;
  if (!Array.isArray(layers)) return true;
  return layers.every(layer => ALLOWED.has(layer.id));
}

export function webAvailableInstruments(list, runtime = globalThis) {
  if (!webDemoActive(runtime)) return list;
  return list.filter(p => !WEB_DEMO_PLAYED_EXCLUDED.includes(p.id));
}
