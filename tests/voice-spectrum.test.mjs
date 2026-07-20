// Voice identity — a repeatable, blind-A/B-style measurement of whether the
// four standard oscillators stay DISTINCT after the resting signal path
// (makeup → breath-coupled lowpass → tanh soft-clip). The Manifesto's promise
// (§08) is that saw, square, triangle and sine are "immediately distinguishable
// while remaining part of the same SOMA world." This test models that exact
// path in pure JS (no Web Audio in Node) using the ENGINE's own soft-clip curve
// and aperture constant, so the guarantee cannot silently regress.
//
// Two independent guarantees:
//   1. TIMBRE is distinct — the rendered harmonic spectra of the four waves are
//      pairwise separated (cosine distance) and monotonically ordered in
//      brightness (spectral centroid).
//   2. LOUDNESS is matched — WAVE_MAKEUP equalises the four so an A/B reveals
//      voice, not level (the "switching is cosmetic" complaint).

import test from 'node:test';
import assert from 'node:assert/strict';

import { APERTURE, WAVE_MAKEUP, waveMakeup, softClipCurve,
         shimmerHz, SHIMMER_RATIOS, SHIMMER_MIN, SHIMMER_MAX } from '../src/engine/audio.js';

const SR = 48000;
const PERIOD = 350;             // integer samples/period → leakage-free DFT
const F0 = SR / PERIOD;         // ~137.14 Hz, the resting carrier register
const CUTOFF = 2600;            // default aperture (Hz)
const Q = 0.8;                  // default resonance
const DRIVE = 1.15;             // default soft-clip drive
const WAVES = ['sine', 'triangle', 'sawtooth', 'square'];

// ideal (Fourier) harmonic magnitudes per standard oscillator
function harmonics(wave, maxN) {
  const h = new Array(maxN).fill(0);
  for (let n = 1; n <= maxN; n++) {
    if (wave === 'sine') h[n - 1] = n === 1 ? 1 : 0;
    else if (wave === 'sawtooth') h[n - 1] = 1 / n;
    else if (wave === 'square') h[n - 1] = n % 2 ? 1 / n : 0;
    else if (wave === 'triangle') h[n - 1] = n % 2 ? 1 / (n * n) : 0;
  }
  return h;
}

function synth(wave, maxN, N) {
  const h = harmonics(wave, maxN);
  const buf = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let n = 1; n <= maxN; n++) if (h[n - 1]) s += h[n - 1] * Math.sin(2 * Math.PI * F0 * n * i / SR);
    buf[i] = s;
  }
  return buf;
}

// RBJ biquad lowpass, single pass; transient is discarded by the DFT window
function lowpass(buf, fc, q) {
  const w0 = 2 * Math.PI * fc / SR, cos = Math.cos(w0), sin = Math.sin(w0);
  const alpha = sin / (2 * q);
  const a0 = 1 + alpha;
  const B0 = ((1 - cos) / 2) / a0, B1 = (1 - cos) / a0, B2 = ((1 - cos) / 2) / a0;
  const A1 = (-2 * cos) / a0, A2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = B0 * x + B1 * x1 + B2 * x2 - A1 * y1 - A2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    buf[i] = y;
  }
}

// the ENGINE's real soft-clip, applied as a lookup with linear interpolation
function softclip(buf, drive) {
  const curve = softClipCurve(drive), n = curve.length;
  for (let i = 0; i < buf.length; i++) {
    const x = Math.max(-1, Math.min(1, buf[i]));
    const idx = (x + 1) / 2 * (n - 1);
    const lo = Math.floor(idx), hi = Math.min(n - 1, lo + 1), fr = idx - lo;
    buf[i] = curve[lo] * (1 - fr) + curve[hi] * fr;
  }
}

// harmonic magnitude spectrum over the steady-state window (integer periods)
function spectrum(buf, maxN) {
  const start = PERIOD * 8, N = buf.length - start;
  const mags = new Array(maxN);
  for (let k = 1; k <= maxN; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) {
      const ph = 2 * Math.PI * F0 * k * i / SR;
      re += buf[start + i] * Math.cos(ph); im += buf[start + i] * Math.sin(ph);
    }
    mags[k - 1] = Math.hypot(re, im) / N;
  }
  return mags;
}

const MAXN = 20;
const NYQ_N = Math.floor(SR / 2 / F0);
const LEN = PERIOD * 24;

// timbre render: each wave pushed to the SAME peak before the clip, so the
// nonlinearity acts comparably and only spectral SHAPE separates them
function renderTimbre(wave) {
  const buf = synth(wave, NYQ_N, LEN);
  let pk = 1e-9; for (const x of buf) pk = Math.max(pk, Math.abs(x));
  for (let i = 0; i < buf.length; i++) buf[i] = (buf[i] / pk) * 0.9;
  lowpass(buf, CUTOFF * APERTURE.floor, Q);
  softclip(buf, DRIVE);
  return spectrum(buf, MAXN);
}

// loudness render: each wave at unit amplitude with its real makeup, so RMS
// reflects what the operator actually hears when switching waveform
function renderLoudness(wave) {
  const buf = synth(wave, NYQ_N, LEN);
  const mk = waveMakeup(wave);
  for (let i = 0; i < buf.length; i++) buf[i] *= mk;
  lowpass(buf, CUTOFF * APERTURE.floor, Q);
  softclip(buf, DRIVE);
  const start = PERIOD * 8;
  let s = 0; for (let i = start; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / (buf.length - start));
}

function unit(v) { const m = Math.hypot(...v) || 1; return v.map(x => x / m); }
function cosSim(a, b) { const ua = unit(a), ub = unit(b); return ua.reduce((s, x, i) => s + x * ub[i], 0); }
function centroid(mags) {
  let num = 0, den = 0;
  mags.forEach((m, i) => { num += (i + 1) * F0 * m; den += m; });
  return den ? num / den : 0;
}
// harmonic richness — the fraction of energy above the fundamental. This is
// where voice identity lives: a sine is ~all fundamental, a saw is dense
// overtones. It separates even the genuinely sine-like triangle from a sine,
// without pretending two similar shapes are different (Manifesto §10.7 — no
// faked data).
function richness(mags) {
  let total = 0, over = 0;
  mags.forEach((m, i) => { const e = m * m; total += e; if (i > 0) over += e; });
  return total ? over / total : 0;
}

test('saw and square are clearly distinct after the path (the flagged pair)', () => {
  const saw = renderTimbre('sawtooth'), sq = renderTimbre('square');
  // saw carries every harmonic; square only the odd ones — the even harmonics
  // (272, 544, 816 Hz …) sit well inside the resting aperture, so the two must
  // never collapse onto one voice through the lowpass + soft-clip
  const sim = cosSim(saw, sq);
  assert.ok(sim < 0.9, `saw vs square not distinct enough: cosine similarity ${sim.toFixed(3)} (want < 0.9)`);
});

test('harmonic richness is a strict ladder: sine < triangle < square < saw', () => {
  const r = Object.fromEntries(WAVES.map(w => [w, richness(renderTimbre(w))]));
  const show = JSON.stringify(Object.fromEntries(WAVES.map(w => [w, +r[w].toFixed(3)])));
  // each voice must carry meaningfully more overtone energy than the last — the
  // guarantee that every waveform choice is an audibly different voice, not a
  // cosmetic relabel
  // triangle is only modestly richer than a sine (its 3rd harmonic is 1/9) —
  // an honest, small step; the bright voices step up hard
  assert.ok(r.triangle > r.sine + 0.015, `triangle not richer than sine — ${show}`);
  assert.ok(r.square > r.triangle + 0.08, `square not richer than triangle — ${show}`);
  assert.ok(r.sawtooth > r.square + 0.08, `saw not richer than square — ${show}`);
});

test('brightness is monotonic: sine dark, saw brightest — a legible ladder', () => {
  const c = Object.fromEntries(WAVES.map(w => [w, centroid(renderTimbre(w))]));
  // sine is the darkest voice; the harmonic-rich voices are all brighter, each
  // by an audible margin (> 30 Hz of centroid)
  assert.ok(c.triangle > c.sine + 30, `triangle not brighter than sine (${c.sine.toFixed(0)} → ${c.triangle.toFixed(0)} Hz)`);
  assert.ok(c.square > c.triangle + 30, `square not brighter than triangle (${c.triangle.toFixed(0)} → ${c.square.toFixed(0)} Hz)`);
  assert.ok(c.sawtooth > c.square + 30, `saw not brighter than square (${c.square.toFixed(0)} → ${c.sawtooth.toFixed(0)} Hz)`);
});

test('the AIGU shimmer is carrier-locked, consonant, and never piercing', () => {
  // it must NOT be a fixed inharmonic cluster (the old 5.2–9.5 kHz screech)
  for (const carrier of [65.41, 136.1, 220, 261.63]) {
    const freqs = shimmerHz(carrier);
    assert.equal(freqs.length, SHIMMER_RATIOS.length);
    for (const f of freqs) {
      // stays in an airy, non-fatiguing band whatever the carrier
      assert.ok(f >= SHIMMER_MIN - 1e-6 && f <= SHIMMER_MAX + 1e-6,
        `shimmer ${f.toFixed(0)} Hz outside the airy band for carrier ${carrier}`);
    }
    // where unclamped, every voice is an exact harmonic of the carrier — so it
    // is always consonant with the tonal root, not a static dissonance
    freqs.forEach((f, i) => {
      const ideal = carrier * SHIMMER_RATIOS[i];
      if (ideal >= SHIMMER_MIN && ideal <= SHIMMER_MAX)
        assert.ok(Math.abs(f / carrier - SHIMMER_RATIOS[i]) < 1e-6,
          `shimmer voice ${i} is not a clean harmonic of the carrier`);
    });
  }
  // it moves with the carrier — an octave up on the carrier lifts the shimmer
  const low = shimmerHz(110), high = shimmerHz(220);
  assert.ok(high[0] > low[0] || high[0] === SHIMMER_MAX,
    'shimmer does not follow the carrier upward');
});

test('WAVE_MAKEUP equal-loudnesses the four voices (A/B reveals timbre, not level)', () => {
  const rms = Object.fromEntries(WAVES.map(w => [w, renderLoudness(w)]));
  const vals = Object.values(rms);
  const spread = Math.max(...vals) / Math.min(...vals);
  assert.ok(spread < 1.6,
    `loudness spread across waveforms too wide: ${spread.toFixed(2)}× (want < 1.6×) — ${JSON.stringify(
      Object.fromEntries(WAVES.map(w => [w, +rms[w].toFixed(4)])))}`);
  // makeup table is defined for exactly the four standard voices
  assert.deepEqual(Object.keys(WAVE_MAKEUP).sort(), [...WAVES].sort());
});
