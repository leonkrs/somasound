// The Reading — the instrument's organ of perception.
// For ~24 seconds the camera observes the operator and the room, and
// what it takes is a MEASUREMENT, never a diagnosis: motility (how
// much the body moves), lux (how much light the room holds), warmth
// (the color temperature of that light), the hour — and respiration,
// estimated from the slow periodicity of the body's motion, the one
// biometric a camera can honestly claim. Every value is shown as it is
// measured; nothing is inferred about the person that the pixels do
// not contain. The reading becomes the seed of a séance.

const SAMPLE_W = 96, SAMPLE_H = 72;
const SAMPLE_MS = 66;

export class Reading {
  // canvas: where to draw the processed observation (instrument-styled)
  // onStatus(text): live readout line
  // returns the vector; throws if the camera is refused or absent
  async take({ canvas, seconds = 24, onStatus, isCancelled = () => false } = {}) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 320 }, facingMode: 'user' },
      audio: false,
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();

    const work = document.createElement('canvas');
    work.width = SAMPLE_W; work.height = SAMPLE_H;
    const wctx = work.getContext('2d', { willReadFrequently: true });

    const motion = [];   // { t, diff }
    let lumSum = 0, warmSum = 0, samples = 0;
    let prev = null;
    const t0 = performance.now();

    try {
      while (true) {
        if (isCancelled()) throw new Error('reading cancelled');
        const elapsed = (performance.now() - t0) / 1000;
        if (elapsed >= seconds) break;

        wctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
        const px = wctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
        const luma = new Float32Array(SAMPLE_W * SAMPLE_H);
        let lum = 0, warm = 0;
        for (let i = 0; i < luma.length; i++) {
          const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
          luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
          lum += luma[i];
          warm += r - b;
        }
        lum /= luma.length;
        warm /= luma.length;
        lumSum += lum; warmSum += warm; samples++;

        let diff = 0;
        if (prev) {
          for (let i = 0; i < luma.length; i++) diff += Math.abs(luma[i] - prev[i]);
          diff /= luma.length;
          motion.push({ t: elapsed, diff });
        }
        prev = luma;

        if (canvas) this._draw(canvas, work, motion, elapsed, seconds);
        if (onStatus) onStatus(
          `OBSERVING · ${(seconds - elapsed).toFixed(0)}s · ` +
          `LUX ${(lum / 255).toFixed(2)} · MOT ${Math.min(1, diff / 10).toFixed(2)}`);

        await new Promise(r => setTimeout(r, SAMPLE_MS));
      }
    } finally {
      stream.getTracks().forEach(tr => tr.stop());
    }

    const resp = estimateRespiration(motion);
    const now = new Date();
    return {
      motility: Math.min(1, (motion.reduce((a, m) => a + m.diff, 0) / Math.max(1, motion.length)) / 10),
      lux: lumSum / Math.max(1, samples) / 255,
      warmth: Math.max(-1, Math.min(1, warmSum / Math.max(1, samples) / 48)),
      respiration: resp.perMin,          // breaths per minute, or null
      respConfidence: resp.confidence,   // 0..1
      hour: now.getHours() + now.getMinutes() / 60,
      takenAt: now.toISOString(),
    };
  }

  // STREAM — the same organ, kept open. For the closed loop: hold the
  // camera on and emit a rolling feature vector (~1/s) from a trailing
  // window, until stopped. Same honest fields as take(); nothing stored,
  // nothing leaves the machine. Returns a stop handle.
  async stream({ window = 14, everyMs = 1000, onFeatures, onStatus, isCancelled = () => false } = {}) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 320 }, facingMode: 'user' }, audio: false,
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();

    const work = document.createElement('canvas');
    work.width = SAMPLE_W; work.height = SAMPLE_H;
    const wctx = work.getContext('2d', { willReadFrequently: true });

    let stopped = false;
    const motion = [];      // rolling { t, diff }
    let prev = null;
    const t0 = performance.now();
    let lastEmit = 0;

    const tick = async () => {
      while (!stopped && !isCancelled()) {
        const elapsed = (performance.now() - t0) / 1000;
        wctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
        const px = wctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
        const luma = new Float32Array(SAMPLE_W * SAMPLE_H);
        let lum = 0, warm = 0;
        for (let i = 0; i < luma.length; i++) {
          const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
          luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
          lum += luma[i]; warm += r - b;
        }
        lum /= luma.length; warm /= luma.length;

        if (prev) {
          let diff = 0;
          for (let i = 0; i < luma.length; i++) diff += Math.abs(luma[i] - prev[i]);
          motion.push({ t: elapsed, diff: diff / luma.length });
        }
        prev = luma;
        // trailing window only — the loop lives in the present
        while (motion.length && motion[0].t < elapsed - window) motion.shift();

        if (performance.now() - lastEmit >= everyMs && motion.length > 30) {
          lastEmit = performance.now();
          const rebased = motion.map(m => ({ t: m.t - motion[0].t, diff: m.diff }));
          const resp = estimateRespiration(rebased);
          const feat = {
            motility: Math.min(1, (motion.reduce((a, m) => a + m.diff, 0) / motion.length) / 10),
            lux: lum / 255,
            warmth: Math.max(-1, Math.min(1, warm / 48)),
            respiration: resp.perMin,
            respConfidence: resp.confidence,
          };
          if (onFeatures) onFeatures(feat);
          if (onStatus) onStatus(`STATE ENGINE · listening · MOT ${feat.motility.toFixed(2)}`
            + (resp.perMin ? ` · ${resp.perMin}/min` : ' · resp unresolved'));
        }
        await new Promise(r => setTimeout(r, SAMPLE_MS));
      }
      stream.getTracks().forEach(tr => tr.stop());
    };
    tick();
    return { stop() { stopped = true; } };
  }

  // the observation drawn as an instrument would draw it: a dim
  // contour of the scene in dust-blue, the motion trace beneath
  _draw(canvas, work, motion, elapsed, seconds) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#141218';
    ctx.fillRect(0, 0, w, h);

    // the scene, posterized and dim — a plate, not a mirror
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.filter = 'grayscale(1) contrast(1.6) brightness(0.55)';
    const vh = h * 0.66;
    const vw = vh * (SAMPLE_W / SAMPLE_H);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(work, (w - vw) / 2, 14, vw, vh);
    ctx.restore();
    // dust-blue wash over the scene
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(126,148,173,0.85)';
    ctx.fillRect((w - vw) / 2, 14, vw, vh);
    ctx.restore();

    // motion trace: the body's slow signal, the respiration candidate
    const ty = h * 0.78, th = h * 0.15;
    ctx.strokeStyle = 'rgba(126,148,173,0.30)';
    ctx.strokeRect(14, ty, w - 28, th);
    if (motion.length > 2) {
      ctx.strokeStyle = 'rgba(126,148,173,0.85)';
      ctx.beginPath();
      const maxD = Math.max(2, ...motion.map(m => m.diff));
      motion.forEach((m, i) => {
        const x = 14 + (m.t / seconds) * (w - 28);
        const y = ty + th - (m.diff / maxD) * (th - 4) - 2;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    // progress rule
    ctx.fillStyle = 'rgba(196,160,106,0.8)';
    ctx.fillRect(14, ty + th + 6, (elapsed / seconds) * (w - 28), 2);
  }
}

// respiration from the motion series: detrend, autocorrelate, accept a
// period only if its correlation peak stands clear of the noise
function estimateRespiration(motion) {
  if (motion.length < 60) return { perMin: null, confidence: 0 };
  const dt = motion[motion.length - 1].t / motion.length;
  const raw = motion.map(m => m.diff);
  // detrend with a moving mean
  const win = Math.max(3, Math.round(1.2 / dt));
  const series = raw.map((v, i) => {
    let s = 0, n = 0;
    for (let j = Math.max(0, i - win); j < Math.min(raw.length, i + win); j++) { s += raw[j]; n++; }
    return v - s / n;
  });
  const mean = series.reduce((a, b) => a + b, 0) / series.length;
  const varr = series.reduce((a, b) => a + (b - mean) ** 2, 0) / series.length;
  if (varr < 1e-6) return { perMin: null, confidence: 0 };

  let bestLag = 0, bestR = -1;
  const minLag = Math.round(2.0 / dt), maxLag = Math.min(Math.round(10.0 / dt), series.length - 10);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let r = 0, n = 0;
    for (let i = 0; i + lag < series.length; i++) { r += series[i] * series[i + lag]; n++; }
    r /= n * varr;
    if (r > bestR) { bestR = r; bestLag = lag; }
  }
  if (bestR < 0.25 || !bestLag) return { perMin: null, confidence: Math.max(0, bestR) };
  const period = bestLag * dt;
  return {
    perMin: Math.round((60 / period) * 10) / 10,
    confidence: Math.min(1, bestR),
  };
}
