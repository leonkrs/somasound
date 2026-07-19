// L·03 ORBITAL — harmonic relationships as celestial mechanics.
// Each oscillator is a body orbiting an invisible barycenter. Radius maps
// to frequency ratio; simple ratios synchronize and draw resonance
// chords; others precess and drift. Breath modulates orbital velocity.
// Ivory with smoke. Nothing resembles astrology.

import { PIG, wash, star, dissolve, reticle } from './common.js';

export default {
  id: 'L·03',
  name: 'ORBITAL',
  measure: 'observing harmonic relationships as celestial mechanics',
  provenance: 'physics',
  _theta: [],
  _precession: [],

  init() {},

  render(ctx, w, h, s) {
    // persistence: trails dissolve, never clear
    dissolve(ctx, w, h, 0.045);
    reticle(ctx, w, h);

    const cx = w / 2, cy = h / 2;
    const voices = s.voices;
    if (!voices.length) return; // nothing reaches the air, nothing orbits
    while (this._theta.length < voices.length) {
      this._theta.push(this._theta.length * 2.1);
      this._precession.push(0);
    }
    const carrier = voices[0].freq;
    const breathVel = 0.6 + 0.8 * s.breath.value; // inhale accelerates
    const maxR = Math.min(w, h) * 0.40;

    // barycenter: the carrier itself, a quiet star
    star(ctx, cx, cy, 4, PIG.ivory, 0.25 + 0.5 * s.amp);

    const bodies = [];
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      const ratio = v.freq / carrier;
      // log-radius: unison at 0.18·maxR, each octave adds a ring
      const r = maxR * (0.18 + 0.5 * Math.min(1.6, Math.abs(Math.log2(ratio)) + (i === 0 ? 0 : 0.12)));
      // angular velocity ∝ frequency ratio, modulated by breath
      this._theta[i] += s.dt * 0.5 * ratio * breathVel;

      // rational ratios lock; irrational ones precess
      const { err } = bestRational(ratio);
      this._precession[i] += s.dt * err * 3.5;
      const ellA = r, ellB = r * (0.94 - 0.05 * Math.sin(i * 2.4));
      const rot = this._precession[i] + i * 0.7;

      const th = this._theta[i];
      const ex = Math.cos(th) * ellA, ey = Math.sin(th) * ellB;
      const x = cx + ex * Math.cos(rot) - ey * Math.sin(rot);
      const y = cy + ex * Math.sin(rot) + ey * Math.cos(rot);

      // orbit trace, faint
      ctx.strokeStyle = wash(PIG.smoke, 0.14);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, ellA, ellB, rot, 0, Math.PI * 2);
      ctx.stroke();

      bodies.push({ x, y, v, ratio, err });
      star(ctx, x, y, 3.5, i === 0 ? PIG.ivory : PIG.smoke,
           0.35 + 0.55 * s.amp * v.level * 2);

      // frequency annotation rides with the body — only while the
      // system is small enough to read (a chord labels itself as noise)
      if (voices.length <= 4) {
        ctx.fillStyle = wash(PIG.ash, 0.7);
        ctx.font = '9px "IBM Plex Mono", monospace';
        ctx.fillText(`${v.freq.toFixed(2)} Hz`, x + 8, y - 6);
      }
    }

    // resonance chords between synchronized bodies
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const rr = bodies[i].v.freq / bodies[j].v.freq;
        const { p, q, err } = bestRational(rr < 1 ? 1 / rr : rr);
        if (err < 0.01 && q <= 6) {
          const lock = 1 - err * 100;
          ctx.strokeStyle = wash(PIG.ivory, 0.10 + 0.20 * lock * s.amp);
          ctx.beginPath();
          ctx.moveTo(bodies[i].x, bodies[i].y);
          ctx.lineTo(bodies[j].x, bodies[j].y);
          ctx.stroke();
          if (bodies.length <= 4) {
            const mx = (bodies[i].x + bodies[j].x) / 2;
            const my = (bodies[i].y + bodies[j].y) / 2;
            ctx.fillStyle = wash(PIG.ivory, 0.45);
            ctx.font = '9px "IBM Plex Mono", monospace';
            ctx.fillText(`${p}:${q}`, mx + 5, my - 4);
          }
        }
      }
    }
  },
};

function bestRational(r) {
  let best = { p: 1, q: 1, err: Infinity };
  for (let q = 1; q <= 8; q++) {
    const p = Math.round(r * q);
    if (p < 1) continue;
    const err = Math.abs(r - p / q) / r;
    if (err < best.err) best = { p, q, err };
  }
  return best;
}
