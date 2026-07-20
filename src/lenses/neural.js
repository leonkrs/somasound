// L·05 NEURAL — propagation through a living network.
// One soma; a dendritic arbor grown at init (unique per session).
// Oscillations launch pulses that travel the arbor with conduction
// delay; branches glow where signal passes, darken as it dissipates.
// Sage. Organic, not decorative.

import { PIG, wash, star, dissolve } from './common.js';
import { rand } from '../util/noise.js';

export default {
  id: 'L·05',
  name: 'NEURAL',
  measure: 'observing propagation through a living network',
  provenance: 'physics',
  _paths: [],       // polylines from soma to each terminal
  _pulses: [],      // { path, dist, speed, energy }
  _emitAccum: 0,
  _seed: 0,

  init() {
    this._seed = (performance.now() | 0) % 1000;
    this._grow();
  },

  _grow() {
    // recursive branching in unit space centered on (0,0)
    this._paths = [];
    const seed = this._seed;
    let counter = 0;
    const branch = (x, y, angle, len, depth, trail) => {
      const steps = 6;
      const pts = trail.slice();
      let a = angle;
      for (let i = 0; i < steps; i++) {
        a += (rand(counter++, seed) - 0.5) * 0.55;
        x += Math.cos(a) * (len / steps);
        y += Math.sin(a) * (len / steps);
        pts.push([x, y]);
      }
      if (depth >= 5 || len < 0.03) {
        this._paths.push(pts);
        return;
      }
      const kids = 2 + (rand(counter++, seed) > 0.72 ? 1 : 0);
      for (let k = 0; k < kids; k++) {
        const spread = 0.5 + rand(counter++, seed) * 0.5;
        branch(x, y, a + (k - (kids - 1) / 2) * spread,
               len * (0.62 + rand(counter++, seed) * 0.16), depth + 1, pts);
      }
    };
    const trunks = 7;
    for (let t = 0; t < trunks; t++) {
      const a = (t / trunks) * Math.PI * 2 + rand(t, seed) * 0.7;
      branch(0, 0, a, 0.16 + rand(t + 40, seed) * 0.06, 0, [[0, 0]]);
    }
    // precompute cumulative lengths
    for (const p of this._paths) {
      p.cum = [0];
      for (let i = 1; i < p.length; i++) {
        const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1];
        p.cum.push(p.cum[i - 1] + Math.hypot(dx, dy));
      }
      p.total = p.cum[p.cum.length - 1];
    }
  },

  _at(path, dist) {
    const cum = path.cum;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < dist) lo = mid; else hi = mid;
    }
    const seg = cum[hi] - cum[lo] || 1e-6;
    const t = (dist - cum[lo]) / seg;
    return [
      path[lo][0] + (path[hi][0] - path[lo][0]) * t,
      path[lo][1] + (path[hi][1] - path[lo][1]) * t,
    ];
  },

  render(ctx, w, h, s) {
    dissolve(ctx, w, h, 0.10);
    const cx = w / 2, cy = h / 2;
    const scale = Math.min(w, h) * 0.92;
    const X = p => cx + p[0] * scale;
    const Y = p => cy + p[1] * scale;
    const breath = s.breath.value;

    // resting arbor — phase-contrast grey-green, barely alive
    ctx.strokeStyle = wash(PIG.sage, 0.10 + 0.05 * breath);
    ctx.lineWidth = 1;
    for (const path of this._paths) {
      ctx.beginPath();
      ctx.moveTo(X(path[0]), Y(path[0]));
      for (let i = 1; i < path.length; i++) ctx.lineTo(X(path[i]), Y(path[i]));
      ctx.stroke();
    }

    // firing rate follows amplitude and carrier pitch
    const voices = s.voices.filter(v => v.on);
    const rate = voices.length
      ? s.amp * (2 + (voices[0].freq / 136.10) * 3) * (0.6 + 0.6 * breath)
      : 0;
    this._emitAccum += rate * s.dt;
    while (this._emitAccum > 1) {
      this._emitAccum -= 1;
      const path = this._paths[(Math.random() * this._paths.length) | 0];
      this._pulses.push({ path, dist: 0, speed: 0.10 + Math.random() * 0.06, energy: 1 });
    }
    // pokes inject a pulse near the click: choose path whose terminal is closest
    for (const p of s.pokes) {
      if (!p.consumedNeural) {
        p.consumedNeural = true;
        const path = this._paths[(Math.random() * this._paths.length) | 0];
        this._pulses.push({ path, dist: 0, speed: 0.18, energy: 1 });
      }
    }

    // propagate + draw pulses with wakes
    for (let i = this._pulses.length - 1; i >= 0; i--) {
      const pu = this._pulses[i];
      pu.dist += pu.speed * s.dt;
      pu.energy *= Math.pow(0.35, s.dt); // dissipation
      if (pu.dist > pu.path.total || pu.energy < 0.03) {
        this._pulses.splice(i, 1);
        continue;
      }
      // wake: glow the segment behind the pulse head
      const wake = 0.05;
      const back = Math.max(0, pu.dist - wake);
      ctx.strokeStyle = wash(PIG.sage, 0.7 * pu.energy);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const p0 = this._at(pu.path, back);
      ctx.moveTo(X(p0), Y(p0));
      const steps = 5;
      for (let k = 1; k <= steps; k++) {
        const pk = this._at(pu.path, back + (pu.dist - back) * (k / steps));
        ctx.lineTo(X(pk), Y(pk));
      }
      ctx.stroke();
      const head = this._at(pu.path, pu.dist);
      star(ctx, X(head), Y(head), 2.5, PIG.sage, pu.energy);
    }

    // the soma
    star(ctx, cx, cy, 6 + 3 * breath, PIG.sage, 0.3 + 0.6 * s.amp);
    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.font = '9px "IBM Plex Mono", monospace';
    ctx.fillText(`ARBOR ${this._paths.length} · PULSES ${this._pulses.length}`, 16, h - 14);
  },
};
