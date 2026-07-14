// L·04 CYMATICS — the geometry of the standing field.
// A free-plate Chladni figure: sand jumps where the plate moves and rests
// where it is still, so the grains pile onto the nodal lines themselves.
//   Φ(x,y) = cos(nπx)cos(mπy) − cos(mπx)cos(nπy)   on [-1,1]²
// The mode pair (m,n) is read continuously from the field's pitch — the
// amplitude-weighted mean of the sounding voices — so as the field glides
// the figure morphs rather than snapping. Amber grains on void; a single
// red exciter at the centre carries the drive. Physics tier — deterministic
// geometry, no claim about the body.

import { PIG, wash, dissolve } from './common.js';
import { rand } from '../util/noise.js';

const N = 5200;
const FMIN = 40, FMAX = 1600;
const LOGR = Math.log(FMAX / FMIN);

export default {
  id: 'L·04',
  name: 'CYMATICS',
  measure: 'observing the geometry of the standing field',
  provenance: 'physics',
  _px: new Float32Array(N),
  _py: new Float32Array(N),
  _m: 3, _n: 5,          // current (smoothed) mode pair
  _drive: 0,

  init() {
    for (let i = 0; i < N; i++) {
      this._px[i] = rand(i, 1) * 2 - 1;
      this._py[i] = rand(i, 2) * 2 - 1;
    }
  },

  render(ctx, w, h, s) {
    dissolve(ctx, w, h, 0.22);

    // the field's pitch: amplitude-weighted mean over log frequency, so a
    // chord resolves to one continuous plate rather than a muddy sum
    let wsum = 0, usum = 0;
    for (const v of s.voices) {
      if (!v.on || v.level <= 0) continue;
      const u = Math.log(Math.min(FMAX, Math.max(FMIN, v.freq)) / FMIN) / LOGR;
      usum += u * v.level; wsum += v.level;
    }
    const hasField = wsum > 0.0001;
    const u = hasField ? usum / wsum : 0.35;
    // keep the mode pair in the range that reads as a clean Chladni figure —
    // low, widely-spaced nodal lines rather than a dense wash
    const mT = 2 + u * 5;
    const nT = 3 + u * 7;
    this._m += (mT - this._m) * 0.04;
    this._n += (nT - this._n) * 0.04;

    // drive: the live amplitude, lifted a little by the breath. Grains jump
    // in proportion to how much the plate moves under them.
    const target = hasField ? Math.min(1, s.amp * 3.2 * (0.85 + 0.3 * s.breath.value)) : 0;
    this._drive += (target - this._drive) * 0.12;
    const drive = this._drive;

    const side = Math.min(w, h) * 0.86;
    const ox = (w - side) / 2, oy = (h - side) / 2;
    const pm = Math.PI * this._m, pn = Math.PI * this._n;
    const gsz = Math.max(1, side / 360);
    const eps = 0.006;
    // |Φ|'s gradient is steep at these modes, so the descent step must be
    // tiny or grains overshoot the plate — this scale settles them in ~1s
    const pull = 0.0006 * drive;  // descent toward the node
    const shake = 0.0025 * drive; // stochastic loosening ∝ displacement
    const phiAbs = (x, y) => Math.abs(Math.cos(pn * x) * Math.cos(pm * y)
                                    - Math.cos(pm * x) * Math.cos(pn * y));

    ctx.fillStyle = wash(PIG.amber, 0.85);
    for (let i = 0; i < N; i++) {
      let x = this._px[i], y = this._py[i];
      if (hasField && drive > 0.01) {
        // grains descend the gradient of |Φ| toward the nearest nodal line,
        // and jitter in proportion to how much the plate still moves under
        // them — so they slide onto the nodes and settle there
        const z0 = phiAbs(x, y);
        const gx = (phiAbs(x + eps, y) - z0) / eps;
        const gy = (phiAbs(x, y + eps) - z0) / eps;
        x -= gx * pull;
        y -= gy * pull;
        const j = shake * z0;
        x += (Math.random() - 0.5) * 2 * j;
        y += (Math.random() - 0.5) * 2 * j;
      } else {
        x += (Math.random() - 0.5) * 0.0012; // silence: a slow loosening
        y += (Math.random() - 0.5) * 0.0012;
      }
      if (x < -1 || x > 1 || y < -1 || y > 1) { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; }
      this._px[i] = x; this._py[i] = y;
      ctx.fillRect(ox + (x + 1) * side * 0.5, oy + (y + 1) * side * 0.5, gsz, gsz);
    }

    // pokes shake the plate locally — grains scatter around the tap
    for (const p of s.pokes) {
      const cxp = ((p.x - ox) / side) * 2 - 1, cyp = ((p.y - oy) / side) * 2 - 1;
      const f = Math.exp(-p.age * 2) * 0.02;
      if (f < 0.0005) continue;
      for (let i = 0; i < N; i += 3) {
        const dx = this._px[i] - cxp, dy = this._py[i] - cyp;
        if (dx * dx + dy * dy < 0.06) {
          this._px[i] += (Math.random() - 0.5) * f;
          this._py[i] += (Math.random() - 0.5) * f;
        }
      }
    }

    // the exciter — a single point of drive at the plate's centre
    const r = Math.max(2, side * 0.012);
    ctx.beginPath();
    ctx.arc(ox + side / 2, oy + side / 2, r, 0, 6.2832);
    ctx.fillStyle = wash(PIG.iron, 0.10 + drive * 0.7);
    ctx.fill();

    // the plate edge — a specimen boundary, not a card
    ctx.strokeStyle = wash(PIG.ash, 0.25);
    ctx.lineWidth = 1;
    ctx.strokeRect(ox, oy, side, side);
    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.font = '9px "IBM Plex Mono", monospace';
    ctx.fillText(`MODE ${this._m.toFixed(1)} / ${this._n.toFixed(1)}`, ox + 8, oy + side - 8);
  },
};
