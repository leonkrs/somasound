// L·04 CYMATICS — the geometry of the standing field. Revision B.
// A circular plate now, after the photographs: sand jumps where the plate
// moves and rests where it is still, so the grains pile onto the nodal lines.
// Each sounding voice contributes its own mode — a readable approximation of
// the circular-membrane figure:
//   Φ(r,θ) = Σ_v  w_v · cos(k_v·π·r) · cos(m_v·θ)
// k (the ring count) is read from the voice's pitch; m (the petal count) from
// its ratio against the strongest voice — a lone carrier settles into pure
// concentric rings, a fifth grows a web, and every chord change reorganises
// the figure instead of blending into one averaged plate. Angular modes
// crossfade (~0.8s) so the plate rearranges without ever tearing. Amber
// grains on void; settled grains burn brighter than grains still in flight.
// Physics tier — deterministic geometry, no claim about the body.

import { PIG, wash, dissolve } from './common.js';
import { rand } from '../util/noise.js';

const N = 5600;
const FMIN = 40, FMAX = 1600;
const LOGR = Math.log(FMAX / FMIN);
const VOICES = 3;            // the strongest three voices shape the plate
const SETTLED = 0.12;        // |Φ| under this counts as "on the node"

export default {
  id: 'L·04',
  name: 'CYMATICS',
  measure: 'observing the geometry of the standing field',
  provenance: 'physics',
  _px: new Float32Array(N),
  _py: new Float32Array(N),
  _lit: new Int32Array(N),   // grains found resting on a nodal line this frame
  _slots: [],                // per-voice smoothed modes {w, k, m, mPrev, mix}
  _drive: 0,

  init() {
    for (let i = 0; i < N; i++) this._respawn(i, rand(i, 1), rand(i, 2));
    this._slots = Array.from({ length: VOICES }, () => ({ w: 0, k: 3, m: 0, mPrev: 0, mix: 1 }));
  },

  _respawn(i, u1, u2) { // uniform over the disc
    const r = Math.sqrt(u1), a = u2 * 6.2832;
    this._px[i] = Math.cos(a) * r;
    this._py[i] = Math.sin(a) * r;
  },

  // read the plate's modes from what actually sounds
  _readModes(s, dt) {
    const live = s.voices
      .filter(v => v.on && v.level > 0.001)
      .sort((a, b) => b.level - a.level)
      .slice(0, VOICES);
    const carrier = live.length ? live[0].freq : 136.10;
    const wsum = live.reduce((a, v) => a + v.level, 0) || 1;
    this._slots.forEach((sl, i) => {
      const v = live[i];
      if (!v) { sl.w += (0 - sl.w) * 0.1; return; }
      const u = Math.log(Math.min(FMAX, Math.max(FMIN, v.freq)) / FMIN) / LOGR;
      const kT = 1.2 + 5.3 * u;                                  // pitch → rings
      const mT = Math.min(9, Math.max(0, Math.round((v.freq / carrier - 1) * 4))); // ratio → petals
      sl.freq = v.freq;
      sl.w += (v.level / wsum - sl.w) * 0.1;
      sl.k += (kT - sl.k) * 0.1;                // rings glide with the pitch
      if (mT !== sl.m) { sl.mPrev = sl.m; sl.m = mT; sl.mix = 0; } // petals crossfade
      sl.mix = Math.min(1, sl.mix + dt / 0.8);
    });
    return live.length > 0;
  },

  _field(x, y) {
    const r = Math.sqrt(x * x + y * y);
    const th = Math.atan2(y, x);
    let s = 0;
    for (const sl of this._slots) {
      if (sl.w < 0.005) continue;
      const ang = sl.mix >= 1 ? Math.cos(sl.m * th)
        : (1 - sl.mix) * Math.cos(sl.mPrev * th) + sl.mix * Math.cos(sl.m * th);
      s += sl.w * Math.cos(sl.k * Math.PI * r) * ang;
    }
    return s;
  },

  render(ctx, w, h, s) {
    dissolve(ctx, w, h, 0.22);
    const hasField = this._readModes(s, s.dt);

    // drive: the analyser is the only truth — grains jump only for what sounds
    const target = hasField ? Math.min(1, s.amp * 3.2 * (0.85 + 0.3 * s.breath.value)) : 0;
    this._drive += (target - this._drive) * 0.12;
    const drive = this._drive;

    const R = Math.min(w, h) * 0.44;
    const cx = w / 2, cy = h / 2;
    const gsz = Math.max(1, R / 190);
    const eps = 0.008;
    const pull = 0.0007 * drive;   // descent toward the node
    const shake = 0.0026 * drive;  // stochastic loosening ∝ plate displacement

    // grains in flight — dim amber, the plate still moving under them
    ctx.fillStyle = wash(PIG.amber, 0.45);
    let lit = 0;
    for (let i = 0; i < N; i++) {
      let x = this._px[i], y = this._py[i];
      let z0 = 1;
      if (hasField && drive > 0.01) {
        z0 = this._field(x, y);
        const gx = (this._field(x + eps, y) - z0) / eps;
        const gy = (this._field(x, y + eps) - z0) / eps;
        x -= z0 * gx * pull;          // descend Φ² — settle where the plate is still
        y -= z0 * gy * pull;
        const j = shake * Math.abs(z0);
        x += (Math.random() - 0.5) * 2 * j;
        y += (Math.random() - 0.5) * 2 * j;
      } else {
        x += (Math.random() - 0.5) * 0.0012; // silence: a slow loosening
        y += (Math.random() - 0.5) * 0.0012;
      }
      if (x * x + y * y > 1) { this._respawn(i, Math.random(), Math.random()); x = this._px[i]; y = this._py[i]; }
      this._px[i] = x; this._py[i] = y;
      if (hasField && Math.abs(z0) < SETTLED) { this._lit[lit++] = i; continue; }
      ctx.fillRect(cx + x * R, cy + y * R, gsz, gsz);
    }
    // grains at rest on the nodal lines — the figure itself, burning brighter
    ctx.fillStyle = wash(PIG.amber, 0.55 + 0.4 * drive);
    for (let j = 0; j < lit; j++) {
      const i = this._lit[j];
      ctx.fillRect(cx + this._px[i] * R, cy + this._py[i] * R, gsz, gsz);
    }

    // pokes shake the plate locally — grains scatter around the tap
    for (const p of s.pokes) {
      const pxu = (p.x - cx) / R, pyu = (p.y - cy) / R;
      const f = Math.exp(-p.age * 2) * 0.02;
      if (f < 0.0005) continue;
      for (let i = 0; i < N; i += 3) {
        const dx = this._px[i] - pxu, dy = this._py[i] - pyu;
        if (dx * dx + dy * dy < 0.06) {
          this._px[i] += (Math.random() - 0.5) * f;
          this._py[i] += (Math.random() - 0.5) * f;
        }
      }
    }

    // the exciter — a single point of drive at the plate's centre
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, R * 0.014), 0, 6.2832);
    ctx.fillStyle = wash(PIG.iron, 0.10 + drive * 0.7);
    ctx.fill();

    // the plate edge — a specimen boundary, not a card
    ctx.strokeStyle = wash(PIG.ash, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, 6.2832);
    ctx.stroke();

    // every mode shows its quantities — right edge, clear of the lens caption
    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.font = '9px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    let line = 0;
    for (const sl of this._slots) {
      if (sl.w < 0.02 || !sl.freq) continue;
      ctx.fillText(`${sl.freq.toFixed(2)} Hz → k ${sl.k.toFixed(1)} · m ${sl.m}`,
        w - 16, h - 16 - 14 * line++);
    }
    if (!line) ctx.fillText('the plate waits — engage the field', w - 16, h - 16);
    ctx.textAlign = 'left';
  },
};
