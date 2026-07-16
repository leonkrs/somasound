// Visual language for HANDMADE V2. The camera image is never drawn.
// Only inferred hands, explicit objects, and the protocol state enter the room.

import { PIG, wash, star } from './common.js';
import {
  HAND_CONNECTIONS,
  HAND_GRAMMAR_VERSION,
  STATIONS,
  TAU,
  clamp,
  handMetrics,
} from '../engine/hand-protocol.js';

const COLORS = {
  aperture: PIG.amber,
  space: PIG.copper,
  binaural: PIG.dust,
  spectrum: PIG.sage,
  nodes: PIG.ivory,
  master: PIG.iron,
};

const FONT = '9px monospace';
const BIG_FONT = '16px monospace';

function text(ctx, value, x, y, color = PIG.ivory, alpha = 0.72, align = 'left', font = FONT) {
  ctx.textAlign = align;
  ctx.font = font;
  ctx.fillStyle = wash(color, alpha);
  ctx.fillText(value, x, y);
}

function line(ctx, x1, y1, x2, y2, color = PIG.ash, alpha = 0.25, width = 1) {
  ctx.strokeStyle = wash(color, alpha);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function ring(ctx, x, y, radius, color, alpha = 0.35, width = 1, start = 0, end = TAU) {
  ctx.strokeStyle = wash(color, alpha);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, start, end);
  ctx.stroke();
}

function background(ctx, w, h, s) {
  ctx.fillStyle = PIG.void;
  ctx.fillRect(0, 0, w, h);
  const step = Math.max(46, Math.round(w / 15));
  ctx.strokeStyle = wash(PIG.ash, 0.065);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  const phase = (s.t * 17) % step;
  line(ctx, 0, h * 0.5 + phase * 0.05, w, h * 0.5 - phase * 0.05, PIG.amber, 0.07 + s.amp * 0.12);
}

function protocolSpine(ctx, w, h, protocol) {
  if (w < 720) return;
  const x = 24;
  const y = h * 0.35;
  text(ctx, `GRAMMAR ${HAND_GRAMMAR_VERSION}`, x, y - 18, PIG.ash, 0.62);
  const rows = [
    ['MOVE', 'PITCH / BRIGHT / BODY'],
    ['PINCH', 'SHAPE ONE OBJECT'],
    ['FIST', 'HOLD -> MARK STATE'],
    ['SWIPE', 'PREVIOUS / NEXT'],
    ['OPEN @ HOME', 'RELEASE'],
    ['M-01 / M-02', 'FOCUS / UNION'],
  ];
  rows.forEach((row, index) => {
    const yy = y + index * 24;
    const active = (row[0] === 'M-01' && protocol.focused) || (row[0] === 'M-02' && protocol.united);
    text(ctx, row[0], x, yy, active ? PIG.amber : PIG.ivory, active ? 0.92 : 0.66);
    text(ctx, row[1], x + 92, yy, PIG.ash, 0.52);
  });
}

function homeTarget(ctx, w, h, protocol) {
  const x = w * 0.085;
  const y = h * 0.105;
  const active = protocol.phase === 'playing';
  ring(ctx, x, y, 20, active ? PIG.ivory : PIG.ash, active ? 0.38 : 0.14);
  line(ctx, x - 7, y, x + 7, y, PIG.ivory, active ? 0.42 : 0.18);
  line(ctx, x, y - 7, x, y + 7, PIG.ivory, active ? 0.42 : 0.18);
  text(ctx, 'HOME', x, y + 34, PIG.ash, active ? 0.64 : 0.28, 'center');
}

function stationGlyph(ctx, station, x, y, radius, alpha) {
  const color = COLORS[station.id];
  if (station.id === 'aperture') {
    ring(ctx, x, y, radius, color, alpha);
    ring(ctx, x, y, radius * 0.48, color, alpha * 0.8);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      line(ctx, x + Math.cos(a) * radius * 0.48, y + Math.sin(a) * radius * 0.48,
        x + Math.cos(a + 0.42) * radius, y + Math.sin(a + 0.42) * radius, color, alpha * 0.7);
    }
  } else if (station.id === 'space') {
    const r = radius * 0.82;
    ctx.strokeStyle = wash(color, alpha);
    ctx.strokeRect(x - r, y - r * 0.62, r * 2, r * 1.24);
    ctx.strokeRect(x - r * 0.55, y - r * 0.34, r * 1.1, r * 0.68);
  } else if (station.id === 'binaural') {
    ring(ctx, x - radius * 0.48, y, radius * 0.55, color, alpha);
    ring(ctx, x + radius * 0.48, y, radius * 0.55, color, alpha);
    line(ctx, x - radius * 0.15, y, x + radius * 0.15, y, color, alpha);
  } else if (station.id === 'spectrum') {
    for (let i = 0; i < 7; i++) {
      const bh = radius * (0.35 + (i % 3) * 0.26);
      line(ctx, x - radius + i * radius / 3, y + radius * 0.65, x - radius + i * radius / 3, y + radius * 0.65 - bh, color, alpha);
    }
  } else if (station.id === 'nodes') {
    const points = [[-0.7, 0.5], [0, -0.65], [0.72, 0.36]];
    points.forEach((p, i) => {
      const next = points[(i + 1) % points.length];
      line(ctx, x + p[0] * radius, y + p[1] * radius, x + next[0] * radius, y + next[1] * radius, color, alpha * 0.65);
      star(ctx, x + p[0] * radius, y + p[1] * radius, 3, color, alpha);
    });
  } else {
    ring(ctx, x, y, radius, color, alpha);
    line(ctx, x, y - radius * 0.72, x, y + radius * 0.72, color, alpha, 2);
    ring(ctx, x, y, radius * 0.32, color, alpha * 0.75);
  }
}

function stationHome(ctx, w, h, protocol) {
  const mobile = w < 650;
  text(ctx, 'HAND GRAMMAR', w / 2, mobile ? 52 : 66, PIG.ivory, 0.92, 'center', BIG_FONT);
  text(ctx, 'YOUR HAND ALREADY PLAYS - ENTER A STATION TO SHAPE ONE THING', w / 2, mobile ? 72 : 88, PIG.ash, 0.66, 'center');
  STATIONS.forEach((station, index) => {
    const x = w * station.x;
    const y = h * station.y;
    const hover = index === protocol.hoverIndex;
    const radius = mobile ? 28 : 36;
    stationGlyph(ctx, station, x, y, radius * 0.62, hover ? 0.86 : 0.34);
    ring(ctx, x, y, radius, COLORS[station.id], hover ? 0.62 : 0.16, hover ? 1.5 : 1);
    if (hover) ring(ctx, x, y, radius + 6, COLORS[station.id], 0.92, 2, -Math.PI / 2, -Math.PI / 2 + TAU * protocol.hoverProgress);
    text(ctx, station.label, x, y + radius + 17, hover ? COLORS[station.id] : PIG.ivory, hover ? 0.95 : 0.62, 'center');
    if (!mobile) text(ctx, `${station.hands}H / ${station.depth}`, x, y + radius + 31, PIG.ash, 0.46, 'center');
  });
}

function drawAperture(ctx, w, h, protocol, s) {
  const value = protocol.values.aperture;
  const cx = w * 0.55, cy = h * 0.46;
  const normalized = clamp(Math.log(value.cutoff / 220) / Math.log(34));
  const outer = Math.min(w, h) * (0.11 + normalized * 0.08);
  const blades = 8;
  ring(ctx, cx, cy, outer, PIG.amber, 0.42, 1.5);
  ring(ctx, cx, cy, outer * (0.18 + normalized * 0.42), PIG.amber, 0.78, protocol.grabbed ? 2 : 1);
  for (let i = 0; i < blades; i++) {
    const a = i * TAU / blades + s.t * 0.025;
    const inner = outer * (0.18 + normalized * 0.42);
    line(ctx, cx + Math.cos(a) * inner, cy + Math.sin(a) * inner,
      cx + Math.cos(a + 0.48) * outer, cy + Math.sin(a + 0.48) * outer, PIG.amber, 0.32);
  }
  text(ctx, `${value.cutoff} HZ`, cx, cy + 4, PIG.ivory, 0.86, 'center');
  text(ctx, `Q ${value.resonance}`, cx, cy + 23, PIG.ash, 0.62, 'center');
}

function drawSpace(ctx, w, h, protocol) {
  const value = protocol.values.space;
  const cx = w * 0.55, cy = h * 0.46;
  const depth = 40 + value.chamber * Math.min(w, h) * 0.18;
  for (let i = 0; i < 5; i++) {
    const f = i / 4;
    const rw = 80 + depth * f;
    const rh = 45 + depth * f * 0.62;
    ctx.strokeStyle = wash(PIG.copper, 0.14 + f * 0.12);
    ctx.strokeRect(cx - rw, cy - rh, rw * 2, rh * 2);
  }
  const left = cx - depth * value.spread;
  const right = cx + depth * value.spread;
  star(ctx, left, cy, 5, PIG.copper, 0.72);
  star(ctx, right, cy, 5, PIG.copper, 0.72);
  line(ctx, left, cy, right, cy, PIG.copper, 0.42);
  text(ctx, `ROOM ${Math.round(value.chamber * 100)} / ECHO ${Math.round(value.echo * 100)}`, cx, cy + depth * 0.72 + 32, PIG.ivory, 0.72, 'center');
}

function drawBinaural(ctx, w, h, protocol, s) {
  const value = protocol.values.binaural;
  const cx = w * 0.55, cy = h * 0.46;
  const separation = 55 + value.beat * 4.5;
  const pulse = 4 + Math.sin(s.t * value.beat * TAU) * 3;
  ring(ctx, cx - separation, cy, 48 + pulse, PIG.dust, 0.42, 1.5);
  ring(ctx, cx + separation, cy, 48 - pulse, PIG.dust, 0.42, 1.5);
  star(ctx, cx - separation, cy, 6, PIG.dust, 0.85);
  star(ctx, cx + separation, cy, 6, PIG.dust, 0.85);
  line(ctx, cx - separation + 50, cy, cx + separation - 50, cy, PIG.dust, 0.36);
  ring(ctx, cx, cy, 12 + Math.abs(pulse), PIG.ivory, 0.32);
  text(ctx, `${value.beat.toFixed(1)} HZ DIFFERENCE`, cx, cy + 82, PIG.ivory, 0.78, 'center');
  text(ctx, `${value.carrier.toFixed(1)} HZ CARRIER / HEADPHONES`, cx, cy + 100, PIG.ash, 0.58, 'center');
}

function drawSpectrum(ctx, w, h, protocol) {
  const cx = w * 0.55, base = h * 0.61;
  const width = Math.min(w * 0.50, 540);
  const gap = width / protocol.sculpt.length;
  const selected = protocol.values.spectrum.partial - 1;
  protocol.sculpt.forEach((amplitude, index) => {
    const x = cx - width / 2 + gap * (index + 0.5);
    const height = 18 + amplitude * h * 0.25;
    const active = index === selected;
    line(ctx, x, base, x, base - height, active ? PIG.sage : PIG.ash, active ? 0.92 : 0.38, active ? 3 : 1);
    if (active) star(ctx, x, base - height, 4, PIG.sage, 0.9);
    text(ctx, String(index + 1), x, base + 18, active ? PIG.sage : PIG.ash, active ? 0.8 : 0.4, 'center');
  });
}

function drawNodes(ctx, w, h, protocol) {
  const nodes = protocol.nodes;
  if (!nodes.length) return;
  nodes.forEach((node, index) => {
    const next = nodes[(index + 1) % nodes.length];
    line(ctx, node.x * w, node.y * h, next.x * w, next.y * h, PIG.ivory, 0.14);
  });
  nodes.forEach((node, index) => {
    const x = node.x * w, y = node.y * h;
    const selected = index === protocol.selectedNode;
    ring(ctx, x, y, 14 + node.level * 24, selected ? PIG.amber : PIG.ivory, selected ? 0.72 : 0.28, selected ? 2 : 1);
    star(ctx, x, y, selected ? 7 : 5, selected ? PIG.amber : PIG.ivory, selected ? 0.95 : 0.66);
    text(ctx, `N${index + 1} ${node.freq.toFixed(1)}`, x, y + 35, selected ? PIG.amber : PIG.ash, selected ? 0.82 : 0.52, 'center');
  });
}

function drawMaster(ctx, w, h, protocol, s) {
  const value = protocol.values.master;
  const cx = w * 0.55, cy = h * 0.46;
  const radius = 54 + value.level * 92;
  ring(ctx, cx, cy, radius, value.armed ? PIG.iron : PIG.ash, value.armed ? 0.68 : 0.24, value.armed ? 2 : 1);
  ring(ctx, cx, cy, radius * 0.62, PIG.iron, value.armed ? 0.38 : 0.16);
  line(ctx, cx, cy + radius * 0.65, cx, cy - radius * 0.65, PIG.iron, value.armed ? 0.74 : 0.26, 3);
  star(ctx, cx, cy, 8 + s.amp * 12, PIG.iron, value.armed ? 0.92 : 0.38);
  text(ctx, value.armed ? `MASTER ${Math.round(value.level * 100)}` : 'GUARDED', cx, cy + radius + 30, value.armed ? PIG.iron : PIG.ash, 0.76, 'center');
}

function activeObject(ctx, w, h, protocol, s) {
  if (!protocol.station) return;
  if (protocol.station.id === 'aperture') drawAperture(ctx, w, h, protocol, s);
  else if (protocol.station.id === 'space') drawSpace(ctx, w, h, protocol);
  else if (protocol.station.id === 'binaural') drawBinaural(ctx, w, h, protocol, s);
  else if (protocol.station.id === 'spectrum') drawSpectrum(ctx, w, h, protocol);
  else if (protocol.station.id === 'nodes') drawNodes(ctx, w, h, protocol);
  else drawMaster(ctx, w, h, protocol, s);
}

function stateMarks(ctx, w, h, protocol) {
  protocol.marks.forEach((item, index) => {
    const angle = -Math.PI * 0.55 + index * 0.34;
    const x = w * 0.55 + Math.cos(angle) * Math.min(w, h) * 0.34;
    const y = h * 0.47 + Math.sin(angle) * Math.min(w, h) * 0.30;
    const station = STATIONS.find(entry => entry.id === item.station);
    if (!station) return;
    stationGlyph(ctx, station, x, y, 13, 0.32);
    text(ctx, `◆${index + 1}`, x, y + 25, COLORS[item.station], 0.46, 'center');
  });
}

function hands(ctx, w, h, protocol) {
  protocol.hands.forEach((lm, index) => {
    const m = handMetrics(lm);
    const primary = index === protocol.primaryIndex;
    const color = primary ? PIG.amber : PIG.copper;
    ctx.strokeStyle = wash(color, primary && protocol.grabbed ? 0.92 : 0.58);
    ctx.lineWidth = primary && protocol.grabbed ? 1.8 : 1.1;
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
      ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
    }
    ctx.stroke();
    lm.forEach(point => star(ctx, (1 - point.x) * w, point.y * h, 2, color, primary ? 0.66 : 0.48));
    const x = m.sx * w, y = m.py * h;
    ring(ctx, x, y, Math.max(17, m.size * h * 0.40), color, protocol.grabbed && primary ? 0.62 : 0.28);
    text(ctx, primary ? 'INTENT' : 'RELATION', x + 13, y - 12, color, 0.62);
  });
}

function header(ctx, w, protocol) {
  const station = protocol.station?.label || 'HOME';
  text(ctx, `L·13 / ${station}`, w / 2, 28, protocol.station ? COLORS[protocol.station.id] : PIG.ivory, 0.88, 'center');
  const modifiers = [protocol.focused ? 'M-01 FOCUS' : '', protocol.united ? 'M-02 UNION' : ''].filter(Boolean).join(' + ');
  if (modifiers) text(ctx, modifiers, w / 2, 45, PIG.amber, 0.72, 'center');
}

function footer(ctx, w, h, protocol, status, detail) {
  const confidence = Math.round(protocol.confidence * 100);
  const statusColor = protocol.confidence >= 0.68 ? PIG.copper : PIG.amber;
  text(ctx, protocol.intention, w / 2, h - 66, statusColor, 0.88, 'center');
  text(ctx, protocol.phrase, w / 2, h - 48, PIG.ivory, 0.72, 'center');
  text(ctx, `${status} / INFERENCE ${confidence}%`, w / 2, h - 29, status === 'OBSERVING' ? PIG.copper : PIG.amber, 0.66, 'center');
  text(ctx, detail, w / 2, h - 13, PIG.ash, 0.58, 'center');
}

export function renderHandmade(ctx, w, h, s, protocol, status, detail) {
  background(ctx, w, h, s);
  homeTarget(ctx, w, h, protocol);
  stateMarks(ctx, w, h, protocol);
  if (protocol.phase === 'home') stationHome(ctx, w, h, protocol);
  else activeObject(ctx, w, h, protocol, s);
  protocolSpine(ctx, w, h, protocol);
  hands(ctx, w, h, protocol);
  header(ctx, w, protocol);
  footer(ctx, w, h, protocol, status, detail);
  ctx.textAlign = 'left';
}
