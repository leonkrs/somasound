// L·09 CONSOLE — the operator's bench.
// The other lenses observe; this one shapes. To see is good, to shape
// is better: the aperture becomes the instrument's workbench —
// a spectrum sculptor (draw the partials of the SCULPT wave with your
// hand), two XY fields (aperture × drive, chamber × echo), and the
// live analyser trace underneath so what you shape is always compared
// against what actually sounds. Still a laboratory: every control
// shows its quantity, and the only truth on screen is measured.

import { PIG, wash, star } from './common.js';

const N_PARTIALS = 16;
const VOICE_PIGS = [PIG.amber, PIG.copper, PIG.dust];

export default {
  id: 'L·09',
  name: 'CONSOLE',
  measure: 'shaping the field directly',
  provenance: 'physics',
  _audio: null,
  _drag: null, // 'sculpt' | 'xy1' | 'xy2'
  _zones: null,

  // the console needs hands on the engine — bound once at boot
  bind(audio, onVoicesChanged) {
    this._audio = audio;
    this._onVoices = onVoicesChanged;
  },

  init() {},

  _layout(w, h) {
    const m = 40;
    if (w < 760) {
      // narrow bench: everything stacks
      const half = (w - m * 3) / 2;
      return {
        sculpt: { x: m, y: m + 18, w: w - m * 2, h: h * 0.24 },
        xy1: { x: m, y: h * 0.38, w: half, h: h * 0.16 },
        xy2: { x: m * 2 + half, y: h * 0.38, w: half, h: h * 0.16 },
        mix: { x: m, y: h * 0.60, w: w - m * 2, h: h * 0.12 },
        trace: { x: m, y: h * 0.79, w: w - m * 2, h: h * 0.13 },
      };
    }
    const colW = (w - m * 3) / 2;
    return {
      sculpt: { x: m, y: m + 24, w: colW, h: h * 0.40 },
      xy1: { x: m * 2 + colW, y: m + 24, w: colW * 0.46, h: h * 0.40 },
      xy2: { x: m * 2 + colW + colW * 0.54, y: m + 24, w: colW * 0.46, h: h * 0.40 },
      mix: { x: m, y: h * 0.56, w: w - m * 2, h: h * 0.14 },
      trace: { x: m, y: h * 0.78, w: w - m * 2, h: h * 0.14 },
    };
  },

  render(ctx, w, h, s) {
    ctx.fillStyle = PIG.void;
    ctx.fillRect(0, 0, w, h);
    if (!this._audio) return;
    const a = this._audio;
    const Z = this._zones = this._layout(w, h);
    ctx.font = '9px "IBM Plex Mono", monospace';

    // ---- spectrum sculptor ----
    const sc = Z.sculpt;
    this._label(ctx, sc.x, sc.y - 10, 'SPECTRUM SCULPTOR · SCP');
    ctx.strokeStyle = wash(PIG.rule || PIG.ash, 0.25);
    ctx.strokeRect(sc.x, sc.y, sc.w, sc.h);
    const bw = sc.w / N_PARTIALS;
    for (let i = 0; i < N_PARTIALS; i++) {
      const v = a.sculpt[i] || 0;
      const bx = sc.x + i * bw;
      const bh2 = v * (sc.h - 8);
      // the partial: a thin luminous column, not a bar chart
      ctx.fillStyle = wash(PIG.amber, 0.16 + 0.4 * v);
      ctx.fillRect(bx + bw * 0.32, sc.y + sc.h - 4 - bh2, bw * 0.36, bh2);
      ctx.strokeStyle = wash(PIG.ivory, 0.5 + 0.3 * v);
      ctx.beginPath();
      ctx.moveTo(bx + bw * 0.25, sc.y + sc.h - 4 - bh2);
      ctx.lineTo(bx + bw * 0.75, sc.y + sc.h - 4 - bh2);
      ctx.stroke();
      ctx.fillStyle = wash(PIG.ash, i % 4 === 0 ? 0.55 : 0.25);
      ctx.fillText(String(i + 1), bx + bw * 0.34, sc.y + sc.h + 12);
    }

    // ---- XY 1: the aperture (cutoff × drive) ----
    this._xyField(ctx, Z.xy1, 'APERTURE',
      Math.log(a.cutoff / 200) / Math.log(40),
      (a.drive - 1) / 1.5,
      `${a.cutoff >= 1000 ? (a.cutoff / 1000).toFixed(1) + 'k' : a.cutoff} Hz · ${a.drive.toFixed(2)}`);

    // ---- XY 2: the space (chamber × echo) ----
    this._xyField(ctx, Z.xy2, 'SPACE',
      a.chamber, a.echo / 0.6,
      `CH ${a.chamber.toFixed(2)} · EC ${a.echo.toFixed(2)}`);

    // ---- MIX: the voices as bodies in the field (pan × level) ----
    const mx = Z.mix;
    this._label(ctx, mx.x, mx.y - 8, 'MIX · THE VOICES IN THE FIELD · pan ↔ · level ↕');
    ctx.strokeStyle = wash(PIG.ash, 0.25);
    ctx.strokeRect(mx.x, mx.y, mx.w, mx.h);
    ctx.strokeStyle = wash(PIG.ash, 0.12);
    ctx.beginPath();
    ctx.moveTo(mx.x + mx.w / 2, mx.y);
    ctx.lineTo(mx.x + mx.w / 2, mx.y + mx.h);
    ctx.stroke();
    ctx.fillStyle = wash(PIG.ash, 0.4);
    ctx.fillText('L', mx.x + 4, mx.y + mx.h - 4);
    ctx.fillText('R', mx.x + mx.w - 10, mx.y + mx.h - 4);
    const readouts = [];
    a.voices.forEach((v, i) => {
      const px = mx.x + ((v.pan + 1) / 2) * mx.w;
      const py = mx.y + (1 - v.level) * (mx.h - 10) + 5;
      star(ctx, px, py, 4, VOICE_PIGS[i], v.on ? 0.45 + 0.4 * v.level : 0.12);
      ctx.fillStyle = wash(v.on ? PIG.ivory : PIG.ash, v.on ? 0.6 : 0.3);
      ctx.fillText(v.id, px + 7, py + 3);
      readouts.push(`${v.id} ${v.on ? '' : '·muted '}${fmtPan(v.pan)} ${v.level.toFixed(2)}`);
    });
    ctx.fillStyle = wash(PIG.ivory, 0.45);
    ctx.fillText(readouts.join('   ·   '), mx.x + 4, mx.y + mx.h + 14);

    // ---- the truth: live spectrum under everything ----
    const tr = Z.trace;
    this._label(ctx, tr.x, tr.y - 8, 'ANALYSER · WHAT ACTUALLY SOUNDS');
    ctx.strokeStyle = wash(PIG.ash, 0.2);
    ctx.strokeRect(tr.x, tr.y, tr.w, tr.h);
    const spec = a.getSpectrum();
    if (spec) {
      ctx.strokeStyle = wash(PIG.copper, 0.75);
      ctx.lineWidth = 1;
      ctx.beginPath();
      const bins = 320; // the musical bottom of the spectrum
      for (let i = 0; i < bins; i++) {
        const x = tr.x + (i / (bins - 1)) * tr.w;
        const y = tr.y + tr.h - (spec[i] / 255) * (tr.h - 4) - 2;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = wash(PIG.ash, 0.5);
      ctx.fillText('STANDBY — ENGAGE to measure', tr.x + 10, tr.y + tr.h / 2);
    }

    ctx.fillStyle = wash(PIG.ash, 0.5);
    ctx.fillText('draw with the hand · select SCP as a VOICE or OSC waveform to hear it', Z.sculpt.x, h - 14);
  },

  _xyField(ctx, z, title, xv, yv, readout) {
    this._label(ctx, z.x, z.y - 10, title);
    ctx.strokeStyle = wash(PIG.ash, 0.25);
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.strokeStyle = wash(PIG.ash, 0.10);
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      ctx.moveTo(z.x + (z.w * i) / 4, z.y); ctx.lineTo(z.x + (z.w * i) / 4, z.y + z.h);
      ctx.moveTo(z.x, z.y + (z.h * i) / 4); ctx.lineTo(z.x + z.w, z.y + (z.h * i) / 4);
    }
    ctx.stroke();
    const px = z.x + Math.min(1, Math.max(0, xv)) * z.w;
    const py = z.y + (1 - Math.min(1, Math.max(0, yv))) * z.h;
    ctx.strokeStyle = wash(PIG.dust, 0.8);
    ctx.beginPath();
    ctx.moveTo(px - 6, py); ctx.lineTo(px + 6, py);
    ctx.moveTo(px, py - 6); ctx.lineTo(px, py + 6);
    ctx.stroke();
    ctx.fillStyle = wash(PIG.ivory, 0.55);
    ctx.fillText(readout, z.x + 4, z.y + z.h + 14);
  },

  _label(ctx, x, y, text) {
    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.fillText(text, x, y);
  },

  // the hand on the bench — returns true when the console consumed it
  onPointer(type, x, y) {
    if (!this._audio || !this._zones) return false;
    const a = this._audio;
    const Z = this._zones;
    const inZone = z => x >= z.x - 6 && x <= z.x + z.w + 6 && y >= z.y - 6 && y <= z.y + z.h + 6;

    if (type === 'down') {
      if (inZone(Z.sculpt)) this._drag = 'sculpt';
      else if (inZone(Z.xy1)) this._drag = 'xy1';
      else if (inZone(Z.xy2)) this._drag = 'xy2';
      else if (inZone(Z.mix)) {
        // take hold of the nearest voice star
        const mx = Z.mix;
        let best = 0, bestD = Infinity;
        a.voices.forEach((v, i) => {
          const px = mx.x + ((v.pan + 1) / 2) * mx.w;
          const py = mx.y + (1 - v.level) * (mx.h - 10) + 5;
          const d = Math.hypot(x - px, y - py);
          if (d < bestD) { bestD = d; best = i; }
        });
        this._drag = `mix${best}`;
      } else { this._drag = null; return false; }
    }
    if (type === 'up') { this._drag = null; return true; }
    if (!this._drag) return false;

    if (this._drag === 'sculpt') {
      const z = Z.sculpt;
      const i = Math.min(N_PARTIALS - 1, Math.max(0, Math.floor((x - z.x) / (z.w / N_PARTIALS))));
      const v = Math.min(1, Math.max(0, 1 - (y - z.y) / z.h));
      const next = [...a.sculpt];
      next[i] = v;
      a.setSculpt(next);
    } else if (this._drag === 'xy1') {
      const z = Z.xy1;
      const xv = Math.min(1, Math.max(0, (x - z.x) / z.w));
      const yv = Math.min(1, Math.max(0, 1 - (y - z.y) / z.h));
      a.setCutoff(Math.round(200 * Math.pow(40, xv)));
      a.setDrive(1 + yv * 1.5);
    } else if (this._drag === 'xy2') {
      const z = Z.xy2;
      const xv = Math.min(1, Math.max(0, (x - z.x) / z.w));
      const yv = Math.min(1, Math.max(0, 1 - (y - z.y) / z.h));
      a.setChamber(xv);
      a.setEcho(yv * 0.6);
    } else if (this._drag.startsWith('mix')) {
      const i = Number(this._drag.slice(3));
      const z = Z.mix;
      const pan = Math.min(1, Math.max(-1, ((x - z.x) / z.w) * 2 - 1));
      const level = Math.min(1, Math.max(0, 1 - (y - z.y - 5) / (z.h - 10)));
      a.setVoice(i, { pan, level });
      if (this._onVoices) this._onVoices();
    }
    return true;
  },
};

function fmtPan(p) {
  if (Math.abs(p) < 0.005) return 'C';
  return (p < 0 ? 'L' : 'R') + Math.abs(p).toFixed(2);
}
