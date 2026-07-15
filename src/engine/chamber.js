// The chamber — the room the instrument exists in.
// Two kinds of air: SYNTH, a deterministically synthesized impulse
// (seeded noise, early reflections, a darkening tail), and four rooms
// made of sound itself — Sound-IP pads and textures used as
// convolution impulses, so the instrument rings inside another
// instrument's voice. Each is truncated to six seconds and faded so
// the room answers, then lets go.

export const CHAMBERS = [
  { id: 'synth',   label: 'SYNTH',   file: null },
  { id: 'glass',   label: 'GLASS',   file: 'assets/chambers/glass.mp3' },
  { id: 'deep',    label: 'DEEP',    file: 'assets/chambers/deep.mp3' },
  { id: 'grain',   label: 'GRAIN',   file: 'assets/chambers/grain.mp3' },
  { id: 'shimmer', label: 'SHIMMER', file: 'assets/chambers/shimmer.mp3' },
];

const IR_SECONDS = 6;
const _rawCache = new Map(); // url → ArrayBuffer (decode is per-context)

export function buildImpulse(ctx, { seconds = 3.6, decay = 2.2 } = {}) {
  const rate = ctx.sampleRate;
  const len = Math.floor(seconds * rate);
  const buffer = ctx.createBuffer(2, len, rate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    // INDEPENDENT noise per ear (not one seed offset) — the two walls decorrelate,
    // so the room opens wide across the head instead of collapsing to the centre
    let seed = ch === 0 ? 0x51ab3 : 0x2f9c7d;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = seed / 0x3fffffff - 1;
      // the tail darkens: the lowpass closes as the room dies
      const alpha = 1 - 0.88 * (i / len);
      lp += (n - lp) * alpha;
      const t = i / rate;
      const fadeIn = t < 0.005 ? t / 0.005 : 1; // no direct spike
      data[i] = lp * Math.exp(-t * decay) * fadeIn;
    }
    // early reflections: a denser, decorrelated pattern per ear deepens the room
    const taps = ch === 0
      ? [0.009, 0.019, 0.031, 0.047, 0.067]
      : [0.013, 0.026, 0.039, 0.058, 0.079];
    taps.forEach((tap, k) => {
      const idx = Math.floor(tap * rate);
      if (idx < len) data[idx] += 0.45 * Math.exp(-tap * 12) * (k % 2 ? -1 : 1) * (ch === 0 ? 1 : -1);
    });
  }
  return buffer;
}

// resolve any chamber id to an AudioBuffer valid for `ctx`
export async function getImpulse(ctx, id) {
  const chamber = CHAMBERS.find(c => c.id === id) || CHAMBERS[0];
  if (!chamber.file) return buildImpulse(ctx);

  let raw = _rawCache.get(chamber.file);
  if (!raw) {
    const res = await fetch(chamber.file);
    if (!res.ok) return buildImpulse(ctx); // absent room → the synth one
    raw = await res.arrayBuffer();
    _rawCache.set(chamber.file, raw);
  }
  // decodeAudioData consumes its buffer in some engines — hand it a copy
  const decoded = await ctx.decodeAudioData(raw.slice(0));
  return shapeImpulse(ctx, decoded);
}

// truncate + shape any decoded audio into a usable IR: it must arrive
// at once, die politely, and never be as loud as a mastered pad
export function shapeImpulse(ctx, decoded) {
  const rate = decoded.sampleRate;
  const len = Math.min(decoded.length, Math.floor(IR_SECONDS * rate));
  const chans = Math.min(2, decoded.numberOfChannels);
  const out = ctx.createBuffer(2, len, rate);
  let peak = 1e-9;
  for (let ch = 0; ch < 2; ch++) {
    const src = decoded.getChannelData(ch % chans);
    const dst = out.getChannelData(ch);
    const fadeLen = Math.floor(len * 0.35);
    for (let i = 0; i < len; i++) {
      const fadeIn = i < 64 ? i / 64 : 1;
      const fadeOut = i > len - fadeLen ? (len - i) / fadeLen : 1;
      dst[i] = src[i] * fadeIn * fadeOut * fadeOut;
      peak = Math.max(peak, Math.abs(dst[i]));
    }
  }
  const norm = 0.5 / peak;
  for (let ch = 0; ch < 2; ch++) {
    const dst = out.getChannelData(ch);
    for (let i = 0; i < len; i++) dst[i] *= norm;
  }
  return out;
}
