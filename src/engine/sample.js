// Sample analysis — the ear that turns a recording into an instrument.
// extractPartials finds the fundamental of a recorded tone by
// autocorrelation, averages eight consecutive cycles into one clean
// cycle, and measures its harmonic fingerprint by direct DFT. That
// fingerprint becomes a PeriodicWave — the recorded synth's timbre,
// playable live at any pitch, deterministic, lens-visible. A Moog
// becomes a wavetable; the sample itself never plays.

export function extractPartials(buffer, nPartials = 16) {
  const sr = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  if (data.length < sr * 0.6) return null; // too short to trust

  // analyse a half-second window from the middle of the recording,
  // where the note has settled
  const start = Math.floor(data.length / 2);
  const win = Math.min(Math.floor(sr * 0.5), data.length - start - 1);
  const seg = data.subarray(start, start + win);

  let energy = 0;
  for (let i = 0; i < seg.length; i++) energy += seg[i] * seg[i];
  if (energy / seg.length < 1e-7) return null; // silence has no timbre

  // fundamental via normalized autocorrelation, 50–1000 Hz.
  // Honesty first: a pad, a chord, or noise has no single fundamental —
  // better to return null than to invent one.
  const minLag = Math.floor(sr / 1000);
  const maxLag = Math.min(Math.floor(sr / 50), seg.length - 2);
  const span = Math.min(seg.length - maxLag, Math.floor(sr * 0.25));
  let r0 = 0;
  for (let i = 0; i < span; i++) r0 += seg[i] * seg[i];
  if (r0 < 1e-9) return null;
  const corr = new Float32Array(maxLag + 1);
  let bestLag = 0, bestR = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let r = 0;
    for (let i = 0; i < span; i++) r += seg[i] * seg[i + lag];
    corr[lag] = r / r0;
    if (corr[lag] > bestR) { bestR = corr[lag]; bestLag = lag; }
  }
  // reject the boundary (a clamp is a failure wearing a number) and
  // weak periodicity (polyphonic or noisy material)
  if (!bestLag || bestLag <= minLag + 2 || bestLag >= maxLag - 2 || bestR < 0.5) return null;

  // octave refinement: autocorrelation loves subharmonics — accept a
  // shorter lag only if it is a genuine local peak nearly as strong
  for (let div = 4; div >= 2; div--) {
    const cand = Math.round(bestLag / div);
    if (cand <= minLag + 2) continue;
    const isPeak = corr[cand] >= corr[cand - 1] && corr[cand] >= corr[cand + 1];
    if (isPeak && corr[cand] > bestR * 0.97) { bestLag = cand; break; }
  }

  const period = bestLag;
  // average consecutive cycles into one — noise cancels, timbre stays
  const cycles = Math.min(8, Math.floor(seg.length / period) - 1);
  if (cycles < 2) return null;
  const cyc = new Float32Array(period);
  for (let c = 0; c < cycles; c++)
    for (let i = 0; i < period; i++) cyc[i] += seg[c * period + i];
  for (let i = 0; i < period; i++) cyc[i] /= cycles;

  // harmonic magnitudes by direct DFT (a few hundred samples — cheap)
  const partials = [];
  let peak = 1e-9;
  for (let k = 1; k <= nPartials; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < period; i++) {
      const ph = (2 * Math.PI * k * i) / period;
      re += cyc[i] * Math.cos(ph);
      im -= cyc[i] * Math.sin(ph);
    }
    const mag = Math.hypot(re, im);
    partials.push(mag);
    peak = Math.max(peak, mag);
  }
  let norm = partials.map(p => p / peak);
  let freq = sr / period;

  // subharmonic fold: if every odd harmonic is silent, the "fundamental"
  // was an octave low — the spectrum says so; believe the spectrum.
  for (let fold = 0; fold < 2; fold++) {
    let odd = 0, even = 0;
    for (let k = 0; k < norm.length; k++) {
      if (k % 2 === 0) odd = Math.max(odd, norm[k]);   // k=0 is harmonic 1
      else even = Math.max(even, norm[k]);
    }
    if (odd < even * 0.06) {
      norm = norm.filter((_, k) => k % 2 === 1); // keep harmonics 2,4,6… → 1,2,3…
      const p2 = Math.max(...norm, 1e-9);
      norm = norm.map(v => v / p2);
      freq *= 2;
    } else break;
  }

  return {
    partials: norm.map(v => Math.round(v * 1000) / 1000),
    freq: Math.round(freq * 100) / 100,
  };
}
