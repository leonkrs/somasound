// L·11 CHAIN — the signal path, made a surface you shape.
// The other lenses observe the field; the console shapes it as XY; this one
// lays the whole chain out left → right the way a bench does — VOICES into
// FILTER into DRIVE into CHAMBER into ECHO into OUT — each stage a fader you
// drag, the signal a live line flowing through them, pulsing with what
// actually sounds. Physics tier: every stage shows its quantity.

import { PIG, wash, dissolve } from './common.js';

export default {
  id: 'L·11',
  name: 'CHAIN',
  measure: 'the signal path, laid out and shaped',
  provenance: 'physics',
  _a: null,
  _zones: null,
  _drag: null,

  bind(audio) { this._a = audio; },
  init() {},

  _stages() {
    const a = this._a;
    return [
      { label: 'FILTER', unit: 'Hz', get: () => a.cutoff, set: v => a.setCutoff(v), lo: 200, hi: 8000, log: true,
        fmt: v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : String(Math.round(v)) },
      { label: 'RESONANCE', unit: 'Q', get: () => a.resonance, set: v => a.setResonance(v), lo: 0.5, hi: 10,
        fmt: v => v.toFixed(1) },
      { label: 'DRIVE', unit: '×', get: () => a.drive, set: v => a.setDrive(v), lo: 1, hi: 2.5,
        fmt: v => v.toFixed(2) },
      { label: 'CHAMBER', unit: 'wet', get: () => a.chamber, set: v => a.setChamber(v), lo: 0, hi: 1,
        fmt: v => v.toFixed(2) },
      { label: 'ECHO', unit: '', get: () => a.echo, set: v => a.setEcho(v), lo: 0, hi: 0.6,
        fmt: v => v.toFixed(2) },
    ];
  },
  _norm(st) {
    const v = st.get();
    return st.log
      ? Math.log(Math.max(st.lo, v) / st.lo) / Math.log(st.hi / st.lo)
      : (v - st.lo) / (st.hi - st.lo);
  },

  render(ctx, w, h, s) {
    if (!this._a) return;
    dissolve(ctx, w, h, 0.22);
    const stages = this._stages();
    const pad = Math.min(w, h) * 0.12;
    const top = pad, bottom = h - pad * 1.3;
    const trackH = bottom - top;
    const spineY = (top + bottom) / 2;
    const nCols = stages.length + 2;              // VOICES · stages · OUT
    const colW = (w - pad * 2) / nCols;
    const amp = Math.min(1, s.amp * 2.2);

    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';

    // the signal spine — brighter and thicker with what actually sounds
    ctx.strokeStyle = wash(PIG.copper, 0.18 + 0.5 * amp);
    ctx.lineWidth = 1 + amp * 2;
    ctx.beginPath();
    ctx.moveTo(pad, spineY); ctx.lineTo(w - pad, spineY);
    ctx.stroke();
    ctx.lineWidth = 1;
    // signal moving through, L → R
    const flow = ((s.t * (0.15 + amp * 0.5)) % 1);
    ctx.fillStyle = wash(PIG.amber, 0.35 + 0.5 * amp);
    for (let d = 0; d < 8; d++) {
      const fx = pad + (((flow + d / 8) % 1) * (w - pad * 2));
      ctx.beginPath(); ctx.arc(fx, spineY, 1.6 + amp * 1.4, 0, 6.2832); ctx.fill();
    }

    // source + sink
    ctx.fillStyle = wash(PIG.ash, 0.7);
    ctx.fillText('VOICES', pad, spineY - 12);
    ctx.textAlign = 'right';
    ctx.fillText('OUT', w - pad, spineY - 12);
    ctx.textAlign = 'left';

    // the stages, each a fader on the spine
    this._zones = [];
    stages.forEach((st, i) => {
      const cx = pad + colW * (i + 1.5);
      const u = Math.min(1, Math.max(0, this._norm(st)));
      const hy = top + (1 - u) * trackH;
      // track
      ctx.strokeStyle = wash(PIG.ash, 0.22);
      ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, bottom); ctx.stroke();
      // fill to the handle
      ctx.strokeStyle = wash(PIG.amber, 0.5);
      ctx.beginPath(); ctx.moveTo(cx, bottom); ctx.lineTo(cx, hy); ctx.stroke();
      // handle
      ctx.strokeStyle = wash(PIG.ivory, 0.85);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx - 14, hy); ctx.lineTo(cx + 14, hy); ctx.stroke();
      ctx.lineWidth = 1;
      // label + value
      ctx.fillStyle = wash(PIG.ash, 0.75);
      ctx.textAlign = 'center';
      ctx.fillText(st.label, cx, top - 12);
      ctx.fillStyle = wash(PIG.ivory, 0.7);
      ctx.fillText(`${st.fmt(st.get())} ${st.unit}`.trim(), cx, bottom + 20);
      ctx.textAlign = 'left';
      this._zones.push({ st, cx, top, trackH });
    });

    ctx.fillStyle = wash(PIG.ash, 0.5);
    ctx.textAlign = 'center';
    ctx.fillText('drag a stage · the signal flows left to right', w / 2, bottom + 44);
    ctx.textAlign = 'left';
  },

  onPointer(type, x, y) {
    if (!this._a || !this._zones) return false;
    if (type === 'up') { this._drag = null; return true; }
    if (type === 'down') {
      this._drag = this._zones.find(z => Math.abs(x - z.cx) < colHit) || null;
      if (!this._drag) return false;
    }
    if (!this._drag) return false;
    const z = this._drag;
    const u = 1 - Math.min(1, Math.max(0, (y - z.top) / z.trackH));
    const st = z.st;
    st.set(st.log ? st.lo * Math.pow(st.hi / st.lo, u) : st.lo + (st.hi - st.lo) * u);
    return true;
  },
};

const colHit = 46; // how near a stage a press must land to grab it
