// L·01 FIELD — the body's resonant topology. Revision F.
// The figure is drawn after the anatomical plates: classical 8-head
// canon, fine ink contours retraced in three passes with a hand's
// tremor, over a Vitruvian reticle — the circle at the navel, the
// square of the span, the module rulings. The figure is a measurement
// before it is a picture. Nodes are stars; meridian paths breathe.
//
// Coordinates are in stature units: x from the axis, y crown → soles,
// both as fractions of total height H.

import { PIG, wash, star, visualHz, dissolve } from './common.js';
import { noise2, fbm3 } from '../util/noise.js';

// ---- the figure: right-side contours, mirrored for the left ----

const HEAD = { cx: 0, cy: 0.062, rx: 0.042, ry: 0.060 };

const CONTOURS = [
  // jaw, from the head's side to the chin (closed by mirror)
  { pts: [[0.038, 0.085], [0.030, 0.105], [0.016, 0.119], [0, 0.123]] },
  // neck → trapezius → shoulder → outer arm (slightly abducted) → wrist
  { pts: [
    [0.024, 0.112], [0.030, 0.132], [0.034, 0.150], [0.058, 0.158],
    [0.092, 0.163], [0.116, 0.172], [0.132, 0.198], [0.146, 0.243],
    [0.157, 0.293], [0.171, 0.348], [0.187, 0.404], [0.201, 0.449],
    [0.211, 0.474],
  ] },
  // the hand, wrist to fingertips and back to the inner wrist
  { pts: [
    [0.211, 0.474], [0.219, 0.489], [0.216, 0.501], [0.203, 0.504],
    [0.190, 0.492], [0.180, 0.468],
  ] },
  // inner arm, armpit → inner elbow → inner wrist
  { pts: [
    [0.093, 0.213], [0.109, 0.252], [0.124, 0.301], [0.140, 0.352],
    [0.157, 0.403], [0.170, 0.442], [0.180, 0.468],
  ] },
  // torso side: armpit → ribs → waist → hip
  { pts: [
    [0.093, 0.213], [0.089, 0.252], [0.079, 0.300], [0.071, 0.340],
    [0.076, 0.382], [0.089, 0.422], [0.097, 0.455],
  ] },
  // outer leg: hip → thigh → knee → calf → ankle
  { pts: [
    [0.097, 0.455], [0.099, 0.502], [0.091, 0.560], [0.076, 0.640],
    [0.064, 0.708], [0.059, 0.748], [0.064, 0.798], [0.056, 0.858],
    [0.047, 0.918], [0.045, 0.944],
  ] },
  // inner leg: pubis → knee → ankle
  { pts: [
    [0.013, 0.508], [0.031, 0.560], [0.039, 0.622], [0.031, 0.700],
    [0.027, 0.742], [0.031, 0.798], [0.025, 0.870], [0.023, 0.940],
  ] },
  // the foot
  { pts: [
    [0.045, 0.944], [0.054, 0.964], [0.078, 0.978], [0.072, 0.986],
    [0.032, 0.987], [0.023, 0.960], [0.023, 0.940],
  ] },
  // interior study lines, single fainter pass
  { pts: [[0.014, 0.168], [0.064, 0.175], [0.108, 0.170]], faint: true },  // clavicle
  { pts: [[0.016, 0.238], [0.058, 0.256], [0.090, 0.244]], faint: true },  // chest
  { pts: [[0.008, 0.340], [0.038, 0.346]], faint: true },                  // waist study
];

// resonance nodes in stature space (stars, not circles)
const NODES = [
  { x: 0,      y: 0.008 },  // crown
  { x: 0,      y: 0.072 },  // brow
  { x: 0,      y: 0.143 },  // throat
  { x: 0,      y: 0.268 },  // heart center
  { x: 0,      y: 0.358 },  // solar node
  { x: 0,      y: 0.448 },  // lower center
  { x: 0,      y: 0.512 },  // root of the trunk
  { x: -0.116, y: 0.172 },  // l shoulder
  { x: 0.116,  y: 0.172 },  // r shoulder
  { x: -0.203, y: 0.492 },  // l palm
  { x: 0.203,  y: 0.492 },  // r palm
  { x: -0.048, y: 0.965 },  // l sole
  { x: 0.048,  y: 0.965 },  // r sole
];

const PATHS = [
  [0, 1, 2, 3, 4, 5, 6],          // central channel
  [2, 7, 9],                      // l arm channel
  [2, 8, 10],                     // r arm channel
  [6, 11],                        // l leg channel
  [6, 12],                        // r leg channel
  [1, 7, 3],                      // l collateral
  [1, 8, 3],                      // r collateral
];

export default {
  id: 'L·01',
  name: 'FIELD',
  measure: 'observing the body’s resonant topology',
  provenance: 'tradition',
  _phase: [],

  init() {
    this._phase = NODES.map((_, i) => i * 1.7);
  },

  // stature space → screen; breath swells the figure imperceptibly
  _map(w, h, breath) {
    const bh = h * 0.82 * (1 + 0.006 * breath);
    const oy = h * 0.075;
    const cx = w / 2;
    const navelY = oy + 0.375 * bh;
    return {
      bh, cx, oy, navelY,
      pt: (x, y) => [cx + x * bh, oy + y * bh],
    };
  },

  render(ctx, w, h, s) {
    dissolve(ctx, w, h, 0.35);
    const breath = s.breath.value;
    const M = this._map(w, h, breath);

    this._reticle(ctx, w, h, M, s);
    this._figure(ctx, M, s);
    this._meridians(ctx, M, s, breath);
    this._nodes(ctx, M, s, breath);

    // pokes: a measurement touch briefly ignites a local star
    for (const k of s.pokes) {
      const fade = Math.max(0, 1 - k.age / 1.6);
      star(ctx, k.x, k.y, 5 + k.age * 10, PIG.amber, 0.6 * fade);
    }
  },

  // ---- the Vitruvian reticle: measurement before picture ----
  _reticle(ctx, w, h, M, s) {
    const { bh, cx, oy, navelY } = M;
    ctx.lineWidth = 1;

    // the circle, centered at the navel
    ctx.strokeStyle = wash(PIG.ash, 0.10);
    ctx.beginPath();
    ctx.arc(cx, navelY, bh * 0.302, 0, Math.PI * 2);
    ctx.stroke();

    // the square of the span (homo ad quadratum) — only when the
    // aperture can hold it
    if (w > bh + 32) {
      ctx.strokeStyle = wash(PIG.ash, 0.07);
      ctx.strokeRect(cx - bh * 0.5, oy, bh, bh);
    }

    // module rulings: the eight-head canon, on a rule beside the figure
    const rx = Math.max(18, cx - bh * 0.335);
    ctx.strokeStyle = wash(PIG.ash, 0.12);
    ctx.beginPath();
    ctx.moveTo(rx, oy); ctx.lineTo(rx, oy + bh);
    ctx.stroke();
    ctx.fillStyle = wash(PIG.ash, 0.45);
    ctx.font = '9px "IBM Plex Mono", monospace';
    for (let k = 0; k <= 8; k++) {
      const y = oy + (k / 8) * bh;
      ctx.beginPath();
      ctx.moveTo(rx - 5, y); ctx.lineTo(rx + 5, y);
      ctx.stroke();
      if (k > 0 && k < 8) ctx.fillText(`M·${k}`, rx - 36, y + 3);
    }
    ctx.fillText('CANON 1/8 · SPAN = STATURA', rx - 36, oy - 8);
    // the navel, marked as the center it is
    ctx.strokeStyle = wash(PIG.ash, 0.25);
    ctx.beginPath();
    ctx.moveTo(cx - 4, navelY); ctx.lineTo(cx + 4, navelY);
    ctx.moveTo(cx, navelY - 4); ctx.lineTo(cx, navelY + 4);
    ctx.stroke();
  },

  // ---- the figure, as retraced ink ----
  _figure(ctx, M, s) {
    // three passes: a pen returning to its line, never twice the same
    const passes = [
      { alpha: 0.20, seed: 0.0, pig: PIG.ivory },
      { alpha: 0.11, seed: 3.7, pig: PIG.ivory },
      { alpha: 0.07, seed: 8.1, pig: PIG.amber }, // the chalk under-line
    ];
    for (const side of [1, -1]) {
      for (const c of CONTOURS) {
        for (const p of (c.faint ? passes.slice(0, 1) : passes)) {
          this._ink(ctx, M, c.pts, side, p.pig,
                    c.faint ? p.alpha * 0.55 : p.alpha, p.seed, s.t);
        }
      }
    }
    // the head: an ellipse retraced like the rest
    for (const p of passes) {
      ctx.strokeStyle = wash(p.pig, p.alpha);
      ctx.lineWidth = 1;
      ctx.beginPath();
      const j = noise2(p.seed * 2.3, s.t * 0.03) * 0.0018 * M.bh;
      const [hx, hy] = M.pt(HEAD.cx, HEAD.cy);
      ctx.ellipse(hx + j, hy - j, HEAD.rx * M.bh, HEAD.ry * M.bh, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  },

  // one ink pass over one contour: fine line with a hand's tremor
  _ink(ctx, M, pts, side, pig, alpha, seed, t) {
    ctx.strokeStyle = wash(pig, alpha);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const jit = (i, ax) =>
      (noise2(i * 0.83 + seed + ax * 11.7, t * 0.03 + seed) - 0.5) * 0.0036 * M.bh;
    const P = pts.map((p, i) => {
      const [x, y] = M.pt(p[0] * side, p[1]);
      return [x + jit(i, 0), y + jit(i, 1)];
    });
    ctx.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i < P.length - 1; i++) {
      const mx = (P[i][0] + P[i + 1][0]) / 2;
      const my = (P[i][1] + P[i + 1][1]) / 2;
      ctx.quadraticCurveTo(P[i][0], P[i][1], mx, my);
    }
    const last = P[P.length - 1];
    ctx.lineTo(last[0], last[1]);
    ctx.stroke();
  },

  // ---- meridian paths: they breathe ----
  _meridians(ctx, M, s, breath) {
    for (let p = 0; p < PATHS.length; p++) {
      const path = PATHS[p];
      ctx.strokeStyle = wash(PIG.copper, 0.15 + 0.13 * breath + 0.25 * s.amp);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < path.length; i++) {
        const n = NODES[path[i]];
        const drift = 0.010 + 0.014 * breath;
        const jx = fbm3(n.x * 2 + p, n.y * 3, s.t * 0.08 + p) * drift;
        const jy = fbm3(n.y * 2 - p, n.x * 3, s.t * 0.06 - p) * drift;
        const [x, y] = M.pt(n.x + jx, n.y + jy);
        if (i === 0) ctx.moveTo(x, y);
        else {
          const [px, py] = M.pt(NODES[path[i - 1]].x, NODES[path[i - 1]].y);
          const mx = (px + x) / 2 + fbm3(i + p * 7, s.t * 0.05, p) * 10 * (0.5 + breath);
          ctx.quadraticCurveTo(mx, (py + y) / 2, x, y);
        }
      }
      ctx.stroke();
    }
  },

  // ---- nodes: stars pulsing with the signal ----
  _nodes(ctx, M, s, breath) {
    const voices = s.voices.filter(v => v.on);
    for (let i = 0; i < NODES.length; i++) {
      const v = voices[i % Math.max(1, voices.length)];
      const rate = v ? visualHz(v.freq) : 0.5;
      const pulse = 0.5 + 0.5 * Math.sin(s.t * rate * Math.PI * 2 + this._phase[i]);
      const brightness = 0.12 + 0.22 * breath + s.amp * (0.35 + 0.5 * pulse);
      const [x, y] = M.pt(NODES[i].x, NODES[i].y);
      const r = 3 + 2.5 * s.amp * pulse + (i < 7 ? 1 : 0);
      star(ctx, x, y, r, i < 7 ? PIG.amber : PIG.copper, brightness);
    }
  },
};
