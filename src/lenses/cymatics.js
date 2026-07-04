// L·04 CYMATICS — the geometry of the standing field.
// Grains migrate toward the nodal lines of a vibrating plate (Chladni).
// Pattern forms while the tone sounds; dissolves when it stops. Symmetry
// emerges from the wave equation or not at all. Amber grains on void.

import { PIG, wash, dissolve } from './common.js';
import { rand } from '../util/noise.js';

const N = 3200;

export default {
  id: 'L·04',
  name: 'CYMATICS',
  measure: 'observing the geometry of the standing field',
  provenance: 'physics',
  _px: new Float32Array(N),
  _py: new Float32Array(N),

  init() {
    for (let i = 0; i < N; i++) {
      this._px[i] = rand(i, 1);
      this._py[i] = rand(i, 2);
    }
  },

  // plate displacement at (x,y) in [0,1]² — sum of modal patterns,
  // mode numbers derived from each voice's pitch class
  _plate(x, y, modes) {
    let z = 0;
    for (const m of modes) {
      z += m.level * (
        Math.sin(m.n * Math.PI * x) * Math.sin(m.m * Math.PI * y) +
        Math.sin(m.m * Math.PI * x) * Math.sin(m.n * Math.PI * y) * m.sign
      );
    }
    return z;
  },

  render(ctx, w, h, s) {
    dissolve(ctx, w, h, 0.16);

    // cap the modal sum — beyond five modes the plate reads as noise
    const voices = s.voices.filter(v => v.on).slice(0, 5);
    const modes = voices.map((v, i) => {
      const semis = Math.round(12 * Math.log2(v.freq / 65.41)); // from C2
      return {
        n: 2 + (semis % 5),
        m: 3 + (semis % 7) % 5,
        level: v.level,
        sign: i % 2 === 0 ? -1 : 1, // alternate node/antinode symmetry
      };
    });

    const drive = s.amp * (0.9 + 0.3 * s.breath.value); // agitation
    const side = Math.min(w, h) * 0.86;
    const ox = (w - side) / 2, oy = (h - side) / 2;
    const eps = 0.004;

    ctx.fillStyle = wash(PIG.amber, 0.55);

    for (let i = 0; i < N; i++) {
      let x = this._px[i], y = this._py[i];

      if (modes.length && drive > 0.01) {
        // grains flee displacement: descend the gradient of |z|
        const z0 = Math.abs(this._plate(x, y, modes));
        const zx = Math.abs(this._plate(x + eps, y, modes));
        const zy = Math.abs(this._plate(x, y + eps, modes));
        const gx = (zx - z0) / eps, gy = (zy - z0) / eps;
        const step = 0.00045 * drive;
        x -= gx * step;
        y -= gy * step;
        // agitation ∝ local displacement — grains on antinodes jump
        const jump = z0 * drive * 0.004;
        x += (rand(i, s.t | 0) - 0.5) * jump + (Math.random() - 0.5) * 0.0006 * drive;
        y += (rand(i, (s.t | 0) + 9) - 0.5) * jump + (Math.random() - 0.5) * 0.0006 * drive;
      } else {
        // silence: slow random walk — the pattern dissolves naturally
        x += (Math.random() - 0.5) * 0.0012;
        y += (Math.random() - 0.5) * 0.0012;
      }

      // pokes shake the plate locally
      for (const p of s.pokes) {
        const dx = x - (p.x - ox) / side, dy = y - (p.y - oy) / side;
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.02) {
          const f = Math.exp(-p.age * 2) * 0.004;
          x += (Math.random() - 0.5) * f;
          y += (Math.random() - 0.5) * f;
        }
      }

      // grains stay on the plate
      x = Math.min(0.998, Math.max(0.002, x));
      y = Math.min(0.998, Math.max(0.002, y));
      this._px[i] = x; this._py[i] = y;

      ctx.fillRect(ox + x * side, oy + y * side, 1, 1);
    }

    // the plate edge — a specimen boundary, not a card
    ctx.strokeStyle = wash(PIG.ash, 0.25);
    ctx.lineWidth = 1;
    ctx.strokeRect(ox, oy, side, side);
    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.font = '9px "IBM Plex Mono", monospace';
    if (modes.length) {
      const label = modes.map(m => `(${m.n},${m.m})`).join(' ');
      ctx.fillText(`MODES ${label}`, ox + 8, oy + side - 8);
    }
  },
};
