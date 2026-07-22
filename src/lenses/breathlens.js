// L·07 BREATH — temporal coherence.
// Almost empty. One luminous ribbon that swells on the inhale and
// settles on the exhale; tiny harmonic ripples travel its length.
// Dust-blue at whisper alpha. The instrument's null lens.

import { PIG, wash, visualHz } from './common.js';
import { fbm3 } from '../util/noise.js';

export default {
  id: 'L·07',
  name: 'BREATH',
  measure: 'observing temporal coherence',
  provenance: 'orientation',
  _envelope: 0,

  init() {},

  render(ctx, w, h, s) {
    ctx.fillStyle = PIG.void;
    ctx.fillRect(0, 0, w, h);

    const cy = h / 2;
    const voices = s.voices.filter(v => v.on);

    // the ribbon's tension follows breath with inertia
    this._envelope += (s.breath.value - this._envelope) * 0.06;
    const swell = h * (0.04 + 0.16 * this._envelope);

    const N = 220;
    const strands = 5;

    for (let st = 0; st < strands; st++) {
      const off = (st - (strands - 1) / 2) / ((strands - 1) / 2); // -1..1
      const alpha = 0.06 + 0.18 * (1 - Math.abs(off)) + 0.12 * s.amp;
      ctx.strokeStyle = wash(PIG.dust, alpha);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const x = u * w;
        // slow body of the ribbon: breath envelope, widest mid-span
        const body = Math.sin(u * Math.PI) * swell * off;
        // drift: the ribbon is a fluid, not a graph
        const drift = fbm3(u * 2.2 + st * 0.4, st * 1.3, s.t * 0.05) * h * 0.03;
        // harmonic ripples travel along the ribbon
        let ripple = 0;
        for (let vi = 0; vi < voices.length; vi++) {
          const v = voices[vi];
          ripple += Math.sin(u * (14 + vi * 9) * Math.PI - s.t * visualHz(v.freq) * Math.PI * 2)
                  * v.level * s.amp * h * 0.012;
        }
        // pokes send a wave down the ribbon
        for (const k of s.pokes) {
          const du = u - k.x / w;
          ripple += Math.sin(du * 40 - k.age * 7) *
                    Math.exp(-Math.abs(du) * 8 - k.age * 1.5) * h * 0.02;
        }
        const y = cy + body + drift + ripple;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // phase ticks at the span — an oscilloscope's honesty
    ctx.strokeStyle = wash(PIG.ash, 0.2);
    ctx.beginPath();
    for (let i = 1; i < 10; i++) {
      const x = (w * i) / 10;
      ctx.moveTo(x, cy - 4); ctx.lineTo(x, cy + 4);
    }
    ctx.stroke();

    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.font = '9px "IBM Plex Mono", monospace';
    const b = s.breath;
    ctx.fillText(
      `${b.phase} · ${b.inhale}:${b.hold ? b.hold + ':' : ''}${b.exhale} · φ ${b.cyclePhase.toFixed(2)}`,
      16, h - 14,
    );
  },
};
