// MOOD rooms are authored acoustic stances, not measurements or synth presets.
// This module is pure: a room and handle stance compile identically every time.
export const ROOM_FORMAT = 'soma-room';
export const ROOM_VERSION = 1;        // the .room FILE schema
// The COMPILER's acoustic mapping (mode tilt, FDN feedback scaling, bed and
// damping curves). BUMP THIS whenever compileRoom changes how a spec becomes a
// graph: it is folded into the fingerprint, so a tuning change is VISIBLE — a
// filed .room reports a new stance instead of silently drifting. This is the
// determinism contract for MOOD, the way ENGINE_VERSION is for plates.
export const ROOM_COMPILE_VERSION = 1;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const text = (v, fallback = '') => typeof v === 'string' && v.trim() ? v.trim() : fallback;

// FNV-1a 32-bit. Kept local to room.js on purpose — the room format's
// determinism must not drift when unrelated engine code changes its own hash.
function fnv1a32(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function freezeDeep(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(freezeDeep);
  return Object.freeze(value);
}

function seedFrom(value) {
  if (Number.isInteger(Number(value)) && Number(value) >= 0) return Number(value) >>> 0;
  return fnv1a32(String(value || 'soma-room'));
}

function rngFrom(seed) {
  let state = seedFrom(seed) || 0x6d2b79f5;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export const COPPER_COAST = freezeDeep({
  format: ROOM_FORMAT,
  version: ROOM_VERSION,
  id: 'copper-coast',
  name: 'COPPER COAST',
  image: 'A copper dome above a dry coast. Wind arrives from the front; the horizon returns it as a curved, bright tail.',
  intention: 'An imagined place: metallic without becoming sharp, wide without claiming a measured location.',
  seed: 0x43a91e27,
  body: {
    kind: 'modal', rootHz: 173, mix: 0.86,
    modes: [
      { ratio: 1, gain: 0.72, decay: 1.8 },
      { ratio: 1.37, gain: 0.56, decay: 1.55 },
      { ratio: 2.11, gain: 0.45, decay: 1.42 },
      { ratio: 2.78, gain: 0.36, decay: 1.28 },
      { ratio: 4.09, gain: 0.28, decay: 1.08 },
      { ratio: 5.43, gain: 0.20, decay: 0.92 },
      { ratio: 7.16, gain: 0.14, decay: 0.76 },
    ],
  },
  space: {
    kind: 'fdn', preDelayMs: 24, decay: 0.79, diffusion: 0.72,
    dampingHz: 6400, wet: 0.66, dry: 0.54,
    delaysMs: [43.7, 53.1, 61.7, 71.9],
  },
  bed: {
    kind: 'loop', asset: 'assets/bank/wind_trees.ogg', label: 'FRONT WIND',
    gain: 0.30, filterHz: 3100, enabled: true,
  },
  spatial: { width: 0.82, motionHz: 0.047, motionDepth: 0.58 },
  handles: [
    { id: 'brightness', label: 'COPPER LIGHT', min: 0.18, max: 0.82, default: 0.56 },
    { id: 'wind', label: 'WIND FRONT', min: 0.08, max: 0.78, default: 0.42 },
  ],
});

export function normaliseRoom(candidate) {
  if (!candidate || typeof candidate !== 'object') throw new TypeError('A room must be an object.');
  if (candidate.format !== ROOM_FORMAT) throw new Error('This is not a SOMA room.');
  if (Number(candidate.version) !== ROOM_VERSION) throw new Error(`Unsupported room version: ${candidate.version}`);
  const modes = Array.isArray(candidate.body?.modes) ? candidate.body.modes.slice(0, 12) : [];
  const delays = Array.isArray(candidate.space?.delaysMs) ? candidate.space.delaysMs.slice(0, 8) : [];
  const handles = Array.isArray(candidate.handles) ? candidate.handles.slice(0, 3) : [];
  if (candidate.body?.kind !== 'modal' || modes.length < 3) throw new Error('A room BODY needs at least three modal resonances.');
  if (candidate.space?.kind !== 'fdn' || delays.length !== 4) throw new Error('A room SPACE needs four FDN delay lines.');
  if (handles.length < 2) throw new Error('A room needs two or three exposed handles.');

  const seen = new Set();
  const boundedHandles = handles.map((handle, index) => {
    const id = text(handle?.id, `handle-${index + 1}`).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (seen.has(id)) throw new Error(`Duplicate room handle: ${id}`);
    seen.add(id);
    const min = clamp(finite(handle?.min, 0));
    const max = clamp(finite(handle?.max, 1), min, 1);
    return { id, label: text(handle?.label, id.toUpperCase()), min, max,
      default: clamp(finite(handle?.default, (min + max) / 2), min, max) };
  });

  return {
    format: ROOM_FORMAT, version: ROOM_VERSION,
    id: text(candidate.id, 'untitled-room').toLowerCase().replace(/[^a-z0-9-]/g, '-'),
    name: text(candidate.name, 'UNTITLED ROOM').toUpperCase(),
    image: text(candidate.image, 'An authored place.'),
    intention: text(candidate.intention, 'This is an imagined acoustic stance, not a measurement.'),
    seed: seedFrom(candidate.seed),
    body: {
      kind: 'modal', rootHz: clamp(finite(candidate.body.rootHz, 180), 30, 1200),
      mix: clamp(finite(candidate.body.mix, 0.8)),
      modes: modes.map(mode => ({
        ratio: clamp(finite(mode?.ratio, 1), 0.25, 32),
        gain: clamp(finite(mode?.gain, 0.25), 0, 1.5),
        decay: clamp(finite(mode?.decay, 1), 0.08, 8),
      })),
    },
    space: {
      kind: 'fdn', preDelayMs: clamp(finite(candidate.space.preDelayMs, 20), 0, 160),
      decay: clamp(finite(candidate.space.decay, 0.74), 0.05, 0.94),
      diffusion: clamp(finite(candidate.space.diffusion, 0.68), 0.1, 0.92),
      dampingHz: clamp(finite(candidate.space.dampingHz, 5200), 500, 16000),
      wet: clamp(finite(candidate.space.wet, 0.6)), dry: clamp(finite(candidate.space.dry, 0.55)),
      delaysMs: delays.map(delay => clamp(finite(delay, 50), 17, 120)),
    },
    bed: {
      kind: 'loop', asset: text(candidate.bed?.asset, ''),
      label: text(candidate.bed?.label, 'AMBIENCE').toUpperCase(),
      gain: clamp(finite(candidate.bed?.gain, 0.25)),
      filterHz: clamp(finite(candidate.bed?.filterHz, 3200), 300, 16000),
      enabled: candidate.bed?.enabled !== false,
    },
    spatial: {
      width: clamp(finite(candidate.spatial?.width, 0.7)),
      motionHz: clamp(finite(candidate.spatial?.motionHz, 0.04), 0, 0.3),
      motionDepth: clamp(finite(candidate.spatial?.motionDepth, 0.4)),
    },
    handles: boundedHandles,
  };
}

export function defaultHandleValues(room = COPPER_COAST) {
  const canonical = normaliseRoom(room);
  return Object.fromEntries(canonical.handles.map(handle => [handle.id, handle.default]));
}

export function boundHandleValues(room, values = {}) {
  const canonical = normaliseRoom(room);
  return Object.fromEntries(canonical.handles.map(handle => [
    handle.id, clamp(finite(values[handle.id], handle.default), handle.min, handle.max),
  ]));
}

export function compileRoom(room, values = {}) {
  const canonical = normaliseRoom(room);
  const handles = boundHandleValues(canonical, values);
  const brightness = handles.brightness ?? canonical.handles[0].default;
  const wind = handles.wind ?? canonical.handles[1].default;
  const random = rngFrom(canonical.seed);
  const modes = canonical.body.modes.map(mode => {
    const frequency = canonical.body.rootHz * mode.ratio * (0.985 + random() * 0.03);
    const tilt = Math.pow(Math.max(0.2, frequency / canonical.body.rootHz), (brightness - 0.5) * 0.72);
    return {
      frequency: Math.min(15000, Math.round(frequency * 1000) / 1000),
      gain: Math.round(mode.gain * tilt * 10000) / 10000,
      q: Math.round(clamp(5 + mode.decay * 18, 3, 52) * 1000) / 1000,
    };
  });
  const delaysMs = canonical.space.delaysMs.map(delay =>
    Math.round(delay * (0.992 + random() * 0.016) * 1000) / 1000);
  return {
    seed: canonical.seed, fingerprint: roomFingerprint(canonical), handles,
    body: { mix: canonical.body.mix, modes },
    space: {
      preDelayMs: canonical.space.preDelayMs,
      feedback: Math.round(canonical.space.decay * 10000) / 10000,
      diffusion: canonical.space.diffusion,
      dampingHz: Math.round(clamp(canonical.space.dampingHz * (0.58 + brightness * 0.76), 700, 16000)),
      wet: canonical.space.wet, dry: canonical.space.dry, delaysMs,
    },
    bed: {
      ...canonical.bed,
      gain: Math.round(canonical.bed.gain * (0.18 + wind * 1.28) * 10000) / 10000,
      filterHz: Math.round(clamp(canonical.bed.filterHz * (0.68 + brightness * 0.68), 300, 16000)),
    },
    spatial: {
      width: canonical.spatial.width, motionHz: canonical.spatial.motionHz,
      motionDepth: Math.round(canonical.spatial.motionDepth * (0.25 + wind * 0.75) * 10000) / 10000,
    },
  };
}

export function serializeRoom(room) {
  return `${JSON.stringify(normaliseRoom(room), null, 2)}\n`;
}

export function parseRoom(contents) {
  let parsed;
  try { parsed = JSON.parse(String(contents)); }
  catch (error) { throw new Error(`The room file is not valid JSON: ${error.message}`); }
  return normaliseRoom(parsed);
}

export function roomFingerprint(room) {
  // the compiler version is part of the identity — a mapping change reprints it
  const canonical = `c${ROOM_COMPILE_VERSION}:${JSON.stringify(normaliseRoom(room))}`;
  return `room-${fnv1a32(canonical).toString(16).padStart(8, '0')}`;
}

export function cloneRoom(room = COPPER_COAST) {
  return JSON.parse(JSON.stringify(normaliseRoom(room)));
}
