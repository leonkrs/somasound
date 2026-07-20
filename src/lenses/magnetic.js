// L·06 MAGNETIC — the field around the disturbance.
// Force lines of a dipole wrap the aperture; the implied body is merely
// the disturbance in the field. Frequency bends curvature, amplitude
// compresses spacing, breath rotates the dipole axis. Smoke violet.

import { PIG, wash, visualHz } from './common.js';

export default {
  id: 'L·06',
  name: 'MAGNETIC',
  measure: 'observing the field around the disturbance',
  provenance: 'physics',
  _axis: 0,

  init() {},

  render(ctx, w, h, s) {
    ctx.fillStyle = PIG.void;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2, cy = h / 2;
    const voices = s.voices.filter(v => v.on);
    const breath = s.breath.value;

    // breath slowly rotates the dipole axis (inertia: approach, no snap)
    const targetAxis = -0.25 + breath * 0.5;
    this._axis += (targetAxis - this._axis) * 0.02;
    const axis = this._axis;

    // amplitude compresses line spacing: more lines when louder
    const nLines = 14 + Math.round(s.amp * 14);
    const R = Math.min(w, h) * 0.055; // dipole half-separation
    const scale = Math.min(w, h);

    // dipole field direction at point p (unit space), poles at ±R along axis
    const ax = Math.cos(axis + Math.PI / 2), ay = Math.sin(axis + Math.PI / 2);
    const p1 = { x: cx + ax * R, y: cy + ay * R };   // +
    const p2 = { x: cx - ax * R, y: cy - ay * R };   // −
    const fieldAt = (x, y) => {
      let fx = 0, fy = 0;
      let dx = x - p1.x, dy = y - p1.y;
      let d2 = dx * dx + dy * dy + 40;
      fx += dx / d2; fy += dy / d2;
      dx = x - p2.x; dy = y - p2.y;
      d2 = dx * dx + dy * dy + 40;
      fx -= dx / d2; fy -= dy / d2;
      return [fx, fy];
    };

    ctx.lineWidth = 1;
    const step = scale * 0.008;

    for (let li = 0; li < nLines; li++) {
      // seed points fan out of the + pole
      const a0 = axis + Math.PI / 2 + ((li + 0.5) / nLines - 0.5) * Math.PI * 1.9;
      let x = p1.x + Math.cos(a0) * R * 0.4;
      let y = p1.y + Math.sin(a0) * R * 0.4;

      const major = li % 3 === 0;
      ctx.strokeStyle = wash(PIG.smoke, (major ? 0.40 : 0.22) + 0.2 * s.amp);
      ctx.beginPath();
      ctx.moveTo(x, y);

      for (let i = 0; i < 260; i++) {
        let [fx, fy] = fieldAt(x, y);
        const mag = Math.hypot(fx, fy) || 1e-9;
        fx /= mag; fy /= mag;

        // frequency bends the line: perpendicular ripple per voice
        let px = -fy, py = fx;
        let bend = 0;
        const arc = i * 0.11;
        for (let vi = 0; vi < voices.length; vi++) {
          const v = voices[vi];
          bend += Math.sin(arc * (2 + vi) + s.t * visualHz(v.freq) * Math.PI * 2 + li)
                * v.level * s.amp * 2.6;
        }
        // pokes disturb the field locally
        for (const k of s.pokes) {
          const dx = x - k.x, dy = y - k.y;
          const d = Math.hypot(dx, dy);
          if (d < scale * 0.2) {
            bend += Math.sin(d * 0.1 - k.age * 8) *
                    Math.exp(-k.age * 1.5) * (1 - d / (scale * 0.2)) * 4;
          }
        }

        x += (fx + px * bend * 0.15) * step;
        y += (fy + py * bend * 0.15) * step;
        ctx.lineTo(x, y);

        // line terminates at the − pole or off-plate
        const ddx = x - p2.x, ddy = y - p2.y;
        if (ddx * ddx + ddy * ddy < R * R * 0.2) break;
        if (x < -w * 0.2 || x > w * 1.2 || y < -h * 0.2 || y > h * 1.2) break;
      }
      ctx.stroke();
    }

    // the poles: measured, annotated
    ctx.fillStyle = wash(PIG.ivory, 0.5);
    ctx.fillRect(p1.x - 1, p1.y - 1, 2, 2);
    ctx.fillRect(p2.x - 1, p2.y - 1, 2, 2);
    ctx.font = '9px "IBM Plex Mono", monospace';
    ctx.fillStyle = wash(PIG.ash, 0.7);
    ctx.fillText('N', p1.x + 6, p1.y + 3);
    ctx.fillText('S', p2.x + 6, p2.y + 3);
    ctx.fillText(`AXIS ${(axis * 57.2958).toFixed(1)}° · LINES ${nLines}`, 16, h - 14);
  },
};
