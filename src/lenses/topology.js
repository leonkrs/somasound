// L·02 TOPOLOGY — pressure and standing waves.
// The aperture becomes a living contour map. Each active frequency is a
// source deforming the height-field; the body is implied, never drawn.
// Marching squares over a coarse grid. Dust-blue.

import { PIG, wash, visualHz } from './common.js';
import { fbm3 } from '../util/noise.js';

const GX = 96, GY = 64;          // grid resolution
const LEVELS = 12;               // contour levels

export default {
  id: 'L·02',
  name: 'TOPOLOGY',
  measure: 'observing pressure and standing waves',
  provenance: 'physics',
  _field: new Float32Array(GX * GY),
  _sources: [],

  init() {
    // three slowly drifting source anchors (one per voice slot)
    this._sources = [
      { x: 0.42, y: 0.38 }, { x: 0.60, y: 0.55 }, { x: 0.48, y: 0.70 },
    ];
  },

  render(ctx, w, h, s) {
    ctx.fillStyle = PIG.void;
    ctx.fillRect(0, 0, w, h);

    const voices = s.voices.filter(v => v.on);
    const breath = s.breath.value;
    const f = this._field;

    // sources drift on the noise field, slowly
    for (let i = 0; i < this._sources.length; i++) {
      const src = this._sources[i];
      src.x = 0.5 + fbm3(i * 3.1, 0, s.t * 0.015) * 0.28;
      src.y = 0.5 + fbm3(0, i * 4.7, s.t * 0.012) * 0.30;
    }

    // ---- height field: base terrain + one radial wave per voice + pokes ----
    for (let gy = 0; gy < GY; gy++) {
      for (let gx = 0; gx < GX; gx++) {
        const nx = gx / (GX - 1), ny = gy / (GY - 1);
        let z = fbm3(nx * 2.4, ny * 2.4, s.t * 0.02) * (0.55 + 0.25 * breath);
        for (let i = 0; i < voices.length; i++) {
          const v = voices[i];
          const src = this._sources[i % this._sources.length];
          const dx = (nx - src.x) * (w / h), dy = ny - src.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          const k = 14 + (v.freq / 136.10) * 10;      // spatial frequency
          const wv = visualHz(v.freq) * Math.PI * 2;   // temporal
          z += Math.sin(d * k * Math.PI - s.t * wv) *
               Math.exp(-d * 2.2) * v.level * (1.2 + 2.0 * s.amp);
        }
        for (const p of s.pokes) {
          const dx = nx - p.x / w, dy = ny - p.y / h;
          const d = Math.sqrt(dx * dx + dy * dy);
          const age = p.age;
          z += Math.sin(d * 40 - age * 6) * Math.exp(-d * 6 - age * 1.2) * 0.8;
        }
        f[gy * GX + gx] = z;
      }
    }

    // ---- contours by marching squares ----
    const cw = w / (GX - 1), ch = h / (GY - 1);
    for (let li = 0; li < LEVELS; li++) {
      const level = -1.1 + (2.2 * li) / (LEVELS - 1);
      const major = li % 4 === 0;
      ctx.strokeStyle = wash(PIG.dust, major ? 0.42 : 0.20);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gy = 0; gy < GY - 1; gy++) {
        for (let gx = 0; gx < GX - 1; gx++) {
          const a = f[gy * GX + gx],       b = f[gy * GX + gx + 1];
          const c = f[(gy + 1) * GX + gx + 1], d = f[(gy + 1) * GX + gx];
          let idx = 0;
          if (a > level) idx |= 8;
          if (b > level) idx |= 4;
          if (c > level) idx |= 2;
          if (d > level) idx |= 1;
          if (idx === 0 || idx === 15) continue;
          const x0 = gx * cw, y0 = gy * ch;
          const t = (p, q) => (level - p) / (q - p);
          // edge points: top, right, bottom, left
          const T = [x0 + t(a, b) * cw, y0];
          const R = [x0 + cw, y0 + t(b, c) * ch];
          const B = [x0 + t(d, c) * cw, y0 + ch];
          const L = [x0, y0 + t(a, d) * ch];
          const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
          switch (idx) {
            case 1: case 14: seg(L, B); break;
            case 2: case 13: seg(B, R); break;
            case 3: case 12: seg(L, R); break;
            case 4: case 11: seg(T, R); break;
            case 5:  seg(L, T); seg(B, R); break;
            case 6: case 9:  seg(T, B); break;
            case 7: case 8:  seg(L, T); break;
            case 10: seg(T, R); seg(L, B); break;
          }
        }
      }
      ctx.stroke();
    }

    // survey grid + spot elevations, like a magnetic survey plate
    ctx.strokeStyle = wash(PIG.ash, 0.07);
    ctx.beginPath();
    for (let i = 1; i < 8; i++) {
      ctx.moveTo((w * i) / 8, 0); ctx.lineTo((w * i) / 8, h);
      ctx.moveTo(0, (h * i) / 6); ctx.lineTo(w, (h * i) / 6);
    }
    ctx.stroke();
    ctx.fillStyle = wash(PIG.dust, 0.5);
    ctx.font = '9px "IBM Plex Mono", monospace';
    for (let i = 0; i < this._sources.length && i < voices.length; i++) {
      const src = this._sources[i];
      ctx.fillText(voices[i].freq.toFixed(1), src.x * w + 6, src.y * h - 6);
      ctx.fillRect(src.x * w - 1, src.y * h - 1, 2, 2);
    }
  },
};
