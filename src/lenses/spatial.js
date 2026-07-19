// L·12 SPATIAL — the field as a room around the head.
// Top-down and head-centred: every sounding voice is a source placed by its
// interaural balance (azimuth, ±60° in front) and its level (proximity — the
// louder, the closer, as physics would have it). The chord pool fans by
// SPREAD; non-carrier bank voices drift in the stereo field at their true
// rate and depth (0.27 Hz, ±0.14 — audio.js); an interaural beat is engraved
// between the ears. Drag a voice to place it: pan and SPREAD are part of the
// recipe, so a plate reproduces the placement exactly. The DSP is untouched —
// this lens only reads the field and sets what the rail could already set.

import { PIG, wash, dissolve, star } from './common.js';

const AZ = Math.PI / 3;   // pan ±1 → azimuth ±60°
const GRAB = 26;          // how near a press must land to grab a voice

export default {
  id: 'L·12',
  name: 'SPATIAL',
  measure: 'where each voice sits around the head',
  provenance: 'physics',
  _a: null,
  _geo: null,
  _spots: [],
  _drag: null,
  _sm: {},   // damped screen positions, keyed kind:idx — placement has inertia

  bind(audio) { this._a = audio; },
  init() {},

  // compose the spatial reading from live engine state — read-only
  _sources(s) {
    const a = this._a;
    const out = [];
    const duck = a.suiteActive ? 0.3 : 1;
    const bankOn = a.voices.filter(v => v.on);
    bankOn.forEach(v => {
      const i = a.voices.indexOf(v);
      const drift = i > 0 ? 0.14 * Math.sin(s.t * 2 * Math.PI * (0.27 + i * 0.037)) : 0;
      out.push({ freq: v.freq, level: v.level * duck, pan: v.pan + drift,
                 panSet: v.pan, kind: 'bank', idx: i,
                 col: i === 0 ? PIG.amber : PIG.copper });
    });
    a.suiteFreqs.forEach((f, i) => {
      const sv = s.voices[bankOn.length + i];
      out.push({ freq: f, level: sv ? sv.level : 0.2,
                 pan: a.suiteSpread * ((i / 4) * 2 - 1),
                 kind: 'suite', idx: i, col: PIG.dust });
    });
    // anything beyond bank + suite is a played note (MIDI / keys) — centre field
    for (let i = bankOn.length + a.suiteFreqs.length; i < s.voices.length; i++) {
      const sv = s.voices[i];
      out.push({ freq: sv.freq, level: sv.level, pan: 0, kind: 'note', idx: i, col: PIG.sage });
    }
    return out;
  },

  _place(src, geo) {
    const az = Math.min(1, Math.max(-1, src.pan)) * AZ;
    const d = geo.R * (0.18 + 0.82 * Math.pow(1 - Math.min(1, src.level * 1.5), 0.8));
    return { x: geo.cx + Math.sin(az) * d, y: geo.cy - Math.cos(az) * d, d };
  },

  render(ctx, w, h, s) {
    if (!this._a) return;
    const a = this._a;
    dissolve(ctx, w, h, 0.13);

    const cx = w / 2, cy = h * 0.60, R = Math.min(w * 0.44, h * 0.46);
    this._geo = { cx, cy, R };
    const glow = Math.min(1, s.amp * 2.8); // phosphor follows the analyser only

    ctx.lineWidth = 1;
    ctx.font = '9px "IBM Plex Mono", monospace';

    // the room the sources sit in — the chamber made a place. The wall's ink
    // IS the wet level (a dry field has almost no wall), and the room is
    // named by its impulse. Anticipates rooms; draws only what sounds.
    if (a.chamber > 0.01) {
      const room = { x: 16, y: 16, w: w - 32, h: h - 52 };
      const wallInk = 0.04 + 0.22 * a.chamber;
      ctx.strokeStyle = wash(PIG.smoke, wallInk);
      ctx.strokeRect(room.x, room.y, room.w, room.h);
      // a wall too narrow to carry its engraving is left bare
      ctx.fillStyle = wash(PIG.smoke, Math.min(0.6, wallInk + 0.18));
      ctx.textAlign = 'right';
      const roomLabel = `${(a.chamberIR || 'synth').toUpperCase()} ROOM · WET ${a.chamber.toFixed(2)}`;
      if (ctx.measureText(roomLabel).width < room.w - 20)
        ctx.fillText(roomLabel, room.x + room.w - 10, room.y + 14);
      if (a.echo > 0.01) {
        const echoLabel = `ECHO ${a.echo.toFixed(2)} · ${Math.round(a.echoTime * 1000)} MS`;
        if (ctx.measureText(echoLabel).width < room.w - 20)
          ctx.fillText(echoLabel, room.x + room.w - 10, room.y + room.h - 8);
      }
    }

    // depth rings — equal-proximity contours, swelling faintly with breath
    for (let k = 1; k <= 3; k++) {
      const rr = R * (k / 3) + s.breath.value * 2.5;
      ctx.strokeStyle = wash(PIG.ash, 0.10 - k * 0.02);
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 6.2832); ctx.stroke();
    }

    // the interaural axis — the one line the whole lens hangs from
    ctx.strokeStyle = wash(PIG.ash, 0.22);
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke();
    ctx.fillStyle = wash(PIG.ash, 0.55);
    ctx.textAlign = 'right'; ctx.fillText('L', cx - R - 8, cy + 3);
    ctx.textAlign = 'left';  ctx.fillText('R', cx + R + 8, cy + 3);
    ctx.fillStyle = wash(PIG.ash, 0.3);
    ctx.textAlign = 'center'; ctx.fillText('FRONT', cx, cy - R - 10);

    // the listener — a head in plan, facing front
    ctx.strokeStyle = wash(PIG.ivory, 0.25);
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, 6.2832); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx, cy - 14); ctx.stroke();
    ctx.strokeStyle = wash(PIG.ivory, 0.35);
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 3); ctx.lineTo(cx - 12, cy + 3);
    ctx.moveTo(cx + 12, cy - 3); ctx.lineTo(cx + 12, cy + 3);
    ctx.stroke();

    const sources = this._sources(s);
    this._spots = [];

    sources.forEach(src => {
      const key = src.kind + ':' + src.idx;
      const target = this._place(src, this._geo);
      const sm = this._sm[key] || (this._sm[key] = { x: target.x, y: target.y });
      sm.x += (target.x - sm.x) * 0.12;             // critically-damped placement
      sm.y += (target.y - sm.y) * 0.12;
      // register shimmer — the source trembles at its visible rate
      const tremble = Math.sin(s.t * 6.2832 * (0.4 + (src.freq / 136.10) * 0.6)) * 1.2;
      const x = sm.x, y = sm.y + tremble;

      // measurement ray, ear to source — ink, not phosphor
      ctx.strokeStyle = wash(src.col, 0.05 + 0.10 * Math.min(1, src.level * 1.5) * glow);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();

      // the control handle is ink (always operable) …
      ctx.strokeStyle = wash(src.col, 0.30);
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 6.2832); ctx.stroke();
      // … the glow is phosphor (only what sounds may bloom)
      const size = 2.5 + 2.5 * Math.min(1, Math.max(0, (420 - src.freq) / 380));
      star(ctx, x, y, size, src.col,
        (0.25 + 0.75 * Math.min(1, src.level * 1.6)) * glow);

      // the echo: each return is the same source, later and darker, further
      // down its own ray — the spacing is the delay, the decay the feedback
      if (a.echo > 0.01 && src.level > 0.02) {
        const dxu = x - cx, dyu = y - cy;
        const dl = Math.hypot(dxu, dyu) || 1;
        const step = 26 * (a.echoTime / 0.375);
        for (let k = 1; k <= 2; k++) {
          const fade = Math.pow(a.echo / 0.6, 0.7) * Math.pow(0.55, k - 1) * 0.5;
          star(ctx, x + (dxu / dl) * step * k, y + (dyu / dl) * step * k,
            size * 0.7, src.col,
            (0.2 + 0.6 * Math.min(1, src.level * 1.5)) * glow * fade);
        }
      }

      if (sources.length <= 8 && (src.kind !== 'suite' || a.suiteActive)) {
        const p = src.kind === 'bank' ? src.panSet : src.pan;
        const pl = Math.abs(p) < 0.05 ? 'C' : (p < 0 ? 'L' : 'R') + Math.abs(p).toFixed(2).slice(1);
        ctx.fillStyle = wash(src.col, 0.35 + 0.3 * glow);
        ctx.textAlign = 'left';
        ctx.fillText(`${src.freq.toFixed(2)} · ${pl}`, x + 10, y - 8);
      }
      if (src.kind !== 'note')
        this._spots.push({ x, y, kind: src.kind, idx: src.idx, d: target.d });
    });

    // the interaural beat — it lives between the ears, so it is written there
    if (a.beat > 0 && a.beatMode === 'binaural') {
      star(ctx, cx - R, cy, 2.5, PIG.amber, 0.35 + 0.45 * glow);
      star(ctx, cx + R, cy, 2.5, PIG.amber, 0.35 + 0.45 * glow);
      ctx.fillStyle = wash(PIG.amber, 0.5);
      ctx.textAlign = 'center';
      ctx.fillText(`Δ ${a.beat} Hz between the ears`, cx, cy + 16);
    }

    // quantities at the foot — every control shows its number
    ctx.textAlign = 'center';
    if (a.suiteActive) {
      ctx.fillStyle = wash(PIG.dust, 0.55);
      ctx.fillText(`SPREAD ${a.suiteSpread.toFixed(2)}`, cx, cy + R * 0.5 + 26);
    }
    ctx.fillStyle = wash(PIG.ash, 0.5);
    ctx.fillText('drag a voice to place it · pan and spread live in the recipe', cx, h - 18);
    ctx.textAlign = 'left';
  },

  onPointer(type, x, y) {
    if (!this._a || !this._geo) return false;
    if (type === 'up') { const had = !!this._drag; this._drag = null; return had; }
    if (type === 'down') {
      this._drag = this._spots.find(z => (z.x - x) ** 2 + (z.y - y) ** 2 < GRAB * GRAB) || null;
      if (!this._drag) return false;
    }
    if (!this._drag) return false;
    const z = this._drag, g = this._geo;
    const u = Math.min(1, Math.max(-1, (x - g.cx) / Math.max(40, z.d)));
    const pan = Math.round(Math.min(1, Math.max(-1, Math.asin(u) / AZ)) * 100) / 100;
    if (z.kind === 'bank') {
      this._a.setVoice(z.idx, { pan });
    } else {
      const coef = (z.idx / 4) * 2 - 1;
      if (Math.abs(coef) > 0.1)
        this._a.setSuiteSpread(Math.round(Math.min(1, Math.max(0, pan / coef)) * 100) / 100);
    }
    return true;
  },
};
