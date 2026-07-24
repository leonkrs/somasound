// Visual language for HANDMADE V2. The camera image is never drawn.
// Only inferred hands, explicit objects, and the protocol state enter the room.

import { PIG, wash, star } from './common.js';
import {
  GRAMMAR_CODEX,
  HAND_CONNECTIONS,
  HAND_GRAMMAR_VERSION,
  STATIONS,
  STATION_FINGER,
  TAU,
  clamp,
  lerp,
  handMetrics,
} from '../engine/hand-protocol.js';
import { ETUDES } from '../engine/hand-tutor.js';
import { handStationStripRects } from '../engine/hand-navigation.js';

const COLORS = {
  aperture: PIG.amber,
  space: PIG.copper,
  spectrum: PIG.sage,
  nodes: PIG.ivory,
};

// NODES voices are addressed by finger, not aimed at (NODE_FINGER in the engine)
const NODE_FINGER_LABEL = ['INDEX', 'MIDDLE', 'RING'];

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

// ---- the camera onset — a threshold you cross, never a silent activation ----
// The sensor has a clear ritual (open the iris, present your hand, the reticle
// locks) and a persistent lamp so you always know the eye is on.
function sensorState(status, hasHand) {
  if (status === 'OBSERVING') return hasHand
    ? { label: 'TRACKING', color: PIG.copper, live: true }
    : { label: 'SEARCHING', color: PIG.amber, live: false };
  if (status === 'CALIBRATING') return { label: 'OPENING', color: PIG.amber, live: false };
  if (status === 'UNAVAILABLE') return { label: 'NO CAMERA', color: PIG.iron, live: false };
  if (status === 'CAMERA CLOSED') return { label: 'CLOSED', color: PIG.iron, live: false };
  return { label: 'OFF', color: PIG.ash, live: false };
}

// the breadcrumb — always states where you are, and is the consistent way back:
// tapping it steps out one level. One rule everywhere, no per-mode escape.
export function breadcrumbRect() { return { x: 14, y: 38, w: 280, h: 16 }; }
function crumbPath(protocol, ui) {
  const parts = ['HANDMADE'];
  if (ui.fullscreen) parts.push('FULL');
  if (ui.ghostOn) parts.push('GHOST');
  if (ui.tutor && ui.tutor.active) parts.push('TUTOR');
  if (ui.codexOpen) parts.push('CODEX');
  if (protocol.phase === 'playing' && protocol.station) {
    parts.push(protocol.station.label + (protocol._gripFinger ? ` · ${protocol._gripFinger.toUpperCase()}` : ''));
  }
  return parts;
}
function drawBreadcrumb(ctx, w, protocol, ui) {
  const parts = crumbPath(protocol, ui);
  const hasBack = parts.length > 1;
  text(ctx, (hasBack ? '‹ ' : '') + parts.join(' › '), 24, 47,
    hasBack ? PIG.ivory : PIG.ash, hasBack ? 0.82 : 0.45, 'left', '9px monospace');
  if (hasBack) text(ctx, 'TAP TO STEP BACK', 24, 57, PIG.amber, 0.42, 'left', '9px monospace');
}
export function crumbHasBack(protocol, ui) { return crumbPath(protocol, ui).length > 1; }

function drawSensorLamp(ctx, w, status, hasHand, t) {
  const st = sensorState(status, hasHand);
  const x = 24, y = 26;
  const pulse = (st.label === 'OPENING' || st.label === 'SEARCHING') ? 0.5 + 0.5 * Math.sin(t * 4) : 1;
  star(ctx, x, y, 3, st.color, (st.live ? 0.95 : 0.6) * pulse);
  ring(ctx, x, y, 6, st.color, 0.3 * pulse);
  text(ctx, `SENSOR · ${st.label}`, x + 14, y + 3, st.color, 0.82, 'left', '9px monospace');
}

function drawSensorOnset(ctx, w, h, status, hasHand, t) {
  const observing = status === 'OBSERVING';
  if (observing && hasHand) return;                       // playing — the field is the feedback
  const idle = status === 'IDLE';
  const calibrating = status === 'CALIBRATING';
  const searching = observing && !hasHand;
  // every stage-specific failure closes the iris and names its stage
  const closed = !idle && !calibrating && !observing
    && /FAILED|CLOSED|ENDED|UNAVAILABLE/.test(status);
  ctx.fillStyle = wash(PIG.void, (idle || closed) ? 0.6 : 0.32);
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.44;
  const R = Math.min(w, h) * 0.13;
  // the iris — closed at idle, breathing open while calibrating, wide when searching
  const open = idle ? 0.1
    : calibrating ? 0.1 + 0.5 * (0.5 + 0.5 * Math.sin(t * 3))
    : searching ? 0.6 : 0.3;
  ring(ctx, cx, cy, R, PIG.amber, 0.5);
  const blades = 8;
  for (let i = 0; i < blades; i++) {
    const a = i * TAU / blades + t * 0.05;
    const inner = R * (0.2 + open * 0.6);
    line(ctx, cx + Math.cos(a) * inner, cy + Math.sin(a) * inner,
      cx + Math.cos(a + 0.5) * R, cy + Math.sin(a + 0.5) * R, PIG.amber, 0.32);
  }
  ring(ctx, cx, cy, R * (0.2 + open * 0.6), PIG.amber, 0.72);
  if (searching) {
    line(ctx, cx - R * 0.4, cy, cx + R * 0.4, cy, PIG.copper, 0.5);
    line(ctx, cx, cy - R * 0.4, cx, cy + R * 0.4, PIG.copper, 0.5);
  }
  // a failure names its exact stage — the code IS the title
  const stageCode = closed && status !== 'UNAVAILABLE' && status !== 'CAMERA CLOSED';
  const title = idle ? 'OPEN THE HAND SENSOR'
    : calibrating ? 'OPENING THE LENS'
    : searching ? 'PRESENT YOUR HAND'
    : status === 'UNAVAILABLE' ? 'NO CAMERA ON THIS DEVICE'
    : stageCode ? status : 'THE SENSOR IS CLOSED';
  text(ctx, title, cx, cy + R + 36, PIG.ivory, 0.92, 'center',
    stageCode ? fitFont(ctx, title, w - 48) : BIG_FONT);
  const sub = idle ? 'A LOCAL SENSOR · FRAMES NEVER LEAVE THIS MACHINE · TAP TO OPEN'
    : calibrating ? 'THE CAMERA STAYS ON THIS DEVICE'
    : searching ? 'HOLD A HAND IN VIEW — △ TUTOR TEACHES THE GRAMMAR'
    : closed ? 'TAP TO TRY AGAIN' : '';
  text(ctx, sub, cx, cy + R + 54, PIG.ash, 0.62, 'center');
  if (closed) {
    // COPY DIAGNOSTIC — the restrained action an external tester can reach
    // without developer tools; drawn only while the sensor is failed
    const r = diagButtonRect(w, h);
    ctx.fillStyle = wash(PIG.void, 0.85);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = wash(PIG.ash, 0.5);
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    text(ctx, '⎘ COPY DIAGNOSTIC', r.x + r.w / 2, r.y + 15, PIG.ivoryDim, 0.85,
      'center', '10px monospace');
  }
  if (closed && status !== 'UNAVAILABLE' && status !== 'CAMERA CLOSED') {
    // the exact failed stage, in the sensor's own voice — what the external
    // tester reads aloud (or copies) instead of opening developer tools
    text(ctx, status, cx, cy + R + 72, PIG.copper, 0.85, 'center');
  }
  if (closed) {
    const r = diagButtonRect(w, h);
    ctx.fillStyle = wash(PIG.void, 0.85);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = wash(PIG.ash, 0.5);
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    text(ctx, 'COPY DIAGNOSTIC', r.x + r.w / 2, r.y + 15, PIG.ivoryDim, 0.85, 'center', '10px monospace');
  }
  if (idle) {
    const verbs = 'HOME HOLDS · ENTER SELECTS · MOVE PLAYS · PINCH SHAPES';
    const manual = '△ TUTOR DEMONSTRATES · ⌗ CODEX IS THE MANUAL';
    text(ctx, verbs, cx, cy + R + 72, PIG.ivoryDim, 0.66, 'center', fitFont(ctx, verbs, w - 48));
    text(ctx, manual, cx, cy + R + 88, PIG.amber, 0.66, 'center', fitFont(ctx, manual, w - 48));
  }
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

function homeTarget(ctx, w, h, protocol) {
  const x = w * 0.085;
  const y = h * 0.105;
  const active = protocol.phase === 'playing';
  ring(ctx, x, y, 20, active ? PIG.ivory : PIG.ash, active ? 0.38 : 0.14);
  line(ctx, x - 7, y, x + 7, y, PIG.ivory, active ? 0.42 : 0.18);
  line(ctx, x, y - 7, x, y + 7, PIG.ivory, active ? 0.42 : 0.18);
  text(ctx, 'HOME', x, y + 34, PIG.ash, active ? 0.64 : 0.28, 'center');
  // in the play, the HOME mark is an accelerator — the swipe works anywhere
  if (active) text(ctx, 'PINKY TO THUMB · OR TAP HERE', x, y + 46, PIG.amber, 0.5, 'center');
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
  text(ctx, 'CHOOSE ONE SOUND OBJECT', w / 2, mobile ? 52 : 66, PIG.ivory, 0.92, 'center', BIG_FONT);
  text(ctx, 'FIELD HOLDS · FOUR OBJECTS · SHIFT 1–4 SELECTS', w / 2, mobile ? 72 : 88, PIG.ash, 0.66, 'center');
  STATIONS.forEach((station, index) => {
    const x = w * station.x;
    const y = h * station.y;
    const hover = index === protocol.hoverIndex;
    const gripped = protocol.phase === 'playing' && protocol.stationIndex === index;
    const lit = hover || gripped;
    const radius = mobile ? 28 : 36;
    stationGlyph(ctx, station, x, y, radius * 0.62, lit ? 0.86 : 0.34);
    ring(ctx, x, y, radius, COLORS[station.id], lit ? 0.62 : 0.16, lit ? 1.5 : 1);
    if (hover) ring(ctx, x, y, radius + 6, COLORS[station.id], 0.92, 2, -Math.PI / 2, -Math.PI / 2 + TAU * protocol.hoverProgress);
    text(ctx, (index + 1) + ' · ' + station.label, x, y + radius + 17, lit ? COLORS[station.id] : PIG.ivory, lit ? 0.95 : 0.62, 'center');
    // the finger that addresses this facet — engraved plainly, the legend for
    // the instrument (an abstraction, never an emoji)
    const finger = STATION_FINGER[station.id];
    if (finger && (!mobile || lit)) text(ctx, 'PINCH ' + finger, x, y + radius + 31, COLORS[station.id], lit ? 0.8 : 0.44, 'center');
  });
}

function drawStationStrip(ctx, w, h, protocol) {
  const mobile = w < 650;
  handStationStripRects(w, h).forEach(rect => {
    const active = rect.index === protocol.stationIndex;
    const color = COLORS[rect.station.id];
    ctx.fillStyle = wash(PIG.void, 0.78);
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = wash(active ? color : PIG.ash, active ? 0.82 : 0.24);
    ctx.lineWidth = active ? 1.5 : 1;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    const finger = STATION_FINGER[rect.station.id];
    const label = mobile ? String(rect.index + 1) : (rect.index + 1) + ' ' + rect.station.label + ' · ' + finger;
    text(ctx, label, rect.x + rect.w / 2, rect.y + 16,
      active ? color : PIG.ivoryDim, active ? 0.95 : 0.56, 'center', '9px monospace');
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
    // the finger that addresses this voice — the same legend the stations carry,
    // so the constellation is read rather than aimed at
    const finger = NODE_FINGER_LABEL[index];
    if (finger) text(ctx, 'PINCH ' + finger, x, y + 47, selected ? PIG.amber : PIG.ash, selected ? 0.7 : 0.4, 'center');
  });
  if (protocol.observed.length >= 2) {
    text(ctx, 'BINAURAL · ' + protocol.values.nodes.beat.toFixed(1) + ' HZ DIFFERENCE',
      w * 0.55, h * 0.78, PIG.dust, 0.68, 'center');
  }
}

function activeObject(ctx, w, h, protocol, s) {
  if (!protocol.station) return;
  if (protocol.station.id === 'aperture') drawAperture(ctx, w, h, protocol, s);
  else if (protocol.station.id === 'space') drawSpace(ctx, w, h, protocol);
  else if (protocol.station.id === 'spectrum') drawSpectrum(ctx, w, h, protocol);
  else if (protocol.station.id === 'nodes') drawNodes(ctx, w, h, protocol);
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

function hands(ctx, w, h, protocol, presentationHands = protocol.hands) {
  presentationHands.forEach((lm, index) => {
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

// the second hand's relationship, drawn as the bridge between the two hands
// (law 7): MIRROR a symmetric span, COUNTERPOINT two lanes, BIND a locked link
function relationBridge(ctx, w, h, protocol, presentationHands = protocol.hands) {
  if (protocol.relation === 'SOLO' || presentationHands.length < 2) return;
  const primaryIndex = protocol.primaryIndex;
  const otherIndex = primaryIndex === 0 ? 1 : 0;
  const p = handMetrics(presentationHands[primaryIndex]);
  const o = handMetrics(presentationHands[otherIndex]);
  const x1 = p.sx * w, y1 = p.py * h, x2 = o.sx * w, y2 = o.py * h;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const col = protocol.relation === 'MIRROR' ? PIG.dust
    : protocol.relation === 'COUNTERPOINT' ? PIG.sage : PIG.iron;
  if (protocol.relation === 'MIRROR') {
    line(ctx, x1, y1, x2, y2, col, 0.42);
    line(ctx, x1, y1 - 5, x2, y2 - 5, col, 0.16);
    line(ctx, x1, y1 + 5, x2, y2 + 5, col, 0.16);
  } else if (protocol.relation === 'COUNTERPOINT') {
    ctx.strokeStyle = wash(col, 0.42); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my - 34, x2, y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my + 34, x2, y2); ctx.stroke();
  } else {
    line(ctx, x1, y1, x2, y2, col, 0.55, 2);
    ring(ctx, mx, my, 7, col, 0.72);
  }
  text(ctx, protocol.relation, mx, my - 12, col, 0.85, 'center', '10px monospace');
}

function header(ctx, w, protocol) {
  const station = protocol.station?.label || 'HOME';
  const shortcut = protocol.station ? ' · SHIFT ' + (protocol.stationIndex + 1) : '';
  text(ctx, 'L·13 / ' + station + shortcut, w / 2, 28, protocol.station ? COLORS[protocol.station.id] : PIG.ivory, 0.88, 'center');
  const modifiers = [protocol.focused ? 'M-01 FOCUS' : '', protocol.united ? 'M-02 UNION' : ''].filter(Boolean).join(' + ');
  if (modifiers) text(ctx, modifiers, w / 2, 45, PIG.amber, 0.72, 'center');
}

// shrink the readout font until the canonical line fits the aperture width —
// the four layers stay on one line, tabular, never wrapped
function fitFont(ctx, value, maxW, maxPx = 15, minPx = 10) {
  let px = maxPx;
  do { ctx.font = `${px}px monospace`; } while (px-- > minPx && ctx.measureText(value).width > maxW);
  return `${px + 1}px monospace`;
}

function footer(ctx, w, h, protocol, status, detail) {
  const f = protocol.feedback;
  const line = protocol.readout();
  const uncertain = f && f.uncertain;
  const strong = f && !uncertain && f.confidence >= 0.68 && f.gesture !== 'NO HAND';
  // LAYER 2–4: the canonical readout — believed gesture · selected object ·
  // changing parameter. The tracked hand (layer 1) is the skeleton above.
  // The stack sits ABOVE the DOM truth chips (bottom 34px) and the lens caption
  // (bottom 24px) — canvas ink and shell ink never overlap.
  const color = uncertain ? PIG.iron : strong ? PIG.copper : PIG.amber;
  const readoutFont = fitFont(ctx, line, w - 48);
  text(ctx, line, w / 2, h - 102, color, 0.94, 'center', readoutFont);
  // the guidance line — what to do next, in prose
  text(ctx, protocol.phrase, w / 2, h - 82, PIG.ivory, 0.66, 'center');
  // provenance + inference + the door to the manual
  const confidence = Math.round(protocol.confidence * 100);
  const handCount = f?.hands === 1 ? '1 HAND' : `${f?.hands || 0} HANDS`;
  const continuity = protocol.relationGrace ? ' · RELATION HOLD' : '';
  text(ctx, `${status} · ${handCount}${continuity} · GRAMMAR ${HAND_GRAMMAR_VERSION} · INFERENCE ${confidence}%`,
    w / 2, h - 66, status === 'OBSERVING' ? PIG.copper : PIG.amber, 0.6, 'center');
  text(ctx, detail, w / 2, h - 52, PIG.ash, 0.52, 'center');
}

// ---- THE CODEX — the grammar dictionary as a manual plate ----
// One tap away (contract §9). Reads the same GRAMMAR_CODEX the engine defines,
// so the manual can never drift from the instrument. The row for whatever the
// operator is doing right now glows amber — the manual points at itself.

// the toggle tab, top-right of the aperture; its rect is hit-tested by the lens
export function codexButtonRect(w) {
  const bw = 96, bh = 22, pad = 14;
  return { x: w - bw - pad, y: 12, w: bw, h: bh };
}

// COPY DIAGNOSTIC — under the closed iris, only drawn in a failure state
export function diagButtonRect(w, h) {
  const bw = 150, bh = 22;
  const cy = h * 0.44, R = Math.min(w, h) * 0.13;
  return { x: w / 2 - bw / 2, y: cy + R + 84, w: bw, h: bh };
}

function drawCodexTab(ctx, w, open) {
  const r = codexButtonRect(w);
  ctx.fillStyle = wash(PIG.void, 0.85);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = wash(open ? PIG.amber : PIG.ash, open ? 0.85 : 0.45);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  text(ctx, open ? '⌗ CLOSE' : '⌗ CODEX', r.x + r.w / 2, r.y + 15,
    open ? PIG.amber : PIG.ivoryDim, 0.9, 'center', '10px monospace');
}

// a small chevron pointing along (dx,dy)
function arrowHead(ctx, x, y, dx, dy, s, color, alpha) {
  const a = Math.atan2(dy, dx);
  ctx.strokeStyle = wash(color, alpha);
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a - 0.5) * s, y - Math.sin(a - 0.5) * s);
  ctx.lineTo(x, y);
  ctx.lineTo(x - Math.cos(a + 0.5) * s, y - Math.sin(a + 0.5) * s);
  ctx.stroke();
}

// ---- the codex draws HANDS, not only symbols — "make this shape" ----
// A pinch to a chosen finger, generated from the open pose by drawing the thumb
// and that fingertip together.
function pinchPose(tip) {
  const pose = GHOST_OPEN.map(p => p.slice());
  const thumb = pose[4], ftip = pose[tip];
  const mx = (thumb[0] + ftip[0]) / 2, my = (thumb[1] + ftip[1]) / 2;
  pose[4] = [lerp(thumb[0], mx, 0.9), lerp(thumb[1], my, 0.9)];
  pose[tip] = [lerp(ftip[0], mx, 0.9), lerp(ftip[1], my, 0.9)];
  const dip = tip - 1;
  pose[dip] = [lerp(pose[dip][0], mx, 0.5), lerp(pose[dip][1], my, 0.5)];
  return pose;
}
const FINGER_TIP = { index: 8, middle: 12, ring: 16, pinky: 20 };
function handPointsFor(pose) {
  if (pose === 'fist') return GHOST_FIST;
  if (pose === 'pinch' || pose === 'm01') return GHOST_PINCH;
  if (FINGER_TIP[pose] !== undefined) return pinchPose(FINGER_TIP[pose]);
  return GHOST_OPEN;
}
function drawMiniHand(ctx, cx, cy, size, pose, color, alpha) {
  const pts = handPointsFor(pose).map(([x, y]) => [cx + (x - 0.5) * size, cy + (y - 0.5) * size]);
  ctx.strokeStyle = wash(color, alpha * 0.85);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) { ctx.moveTo(pts[a][0], pts[a][1]); ctx.lineTo(pts[b][0], pts[b][1]); }
  ctx.stroke();
  const tip = pose === 'm01' ? 8 : FINGER_TIP[pose];
  if (tip !== undefined || pose === 'pinch') {
    const t = pts[tip ?? 8], th = pts[4];
    star(ctx, (t[0] + th[0]) / 2, (t[1] + th[1]) / 2, 2, PIG.amber, alpha);
  }
}
// two-hand relations: [left pose, right pose]
const CODEX_TWO = { mirror: ['open', 'open'], counterpoint: ['open', 'pinch'], bind: ['open', 'fist'], m02: ['open', 'open'], twohand: ['open', 'open'] };
// single-hand shapes
const CODEX_ONE = { pinch: 'pinch', fist: 'fist', home: 'open', m01: 'm01' };
function codexHand(ctx, cx, cy, size, kind, color, alpha) {
  if (CODEX_TWO[kind]) {
    const [l, r] = CODEX_TWO[kind];
    drawMiniHand(ctx, cx - size * 0.32, cy, size * 0.6, l, color, alpha);
    drawMiniHand(ctx, cx + size * 0.32, cy, size * 0.6, r, color, alpha);
    return;
  }
  drawMiniHand(ctx, cx, cy, size, CODEX_ONE[kind] || 'open', color, alpha);
}
const CODEX_HAND = new Set(['pinch', 'fist', 'home', 'm01', 'mirror', 'counterpoint', 'bind', 'm02', 'twohand']);

// the small icon for one codex row — a HAND where the shape is the gesture, a
// schematic mark where the motion is the gesture
function codexGlyph(ctx, kind, x, y, r, color, alpha) {
  ctx.lineWidth = 1.2;
  if (kind.startsWith('station:')) {
    const st = STATIONS.find(s => s.id === kind.slice(8));
    if (st) stationGlyph(ctx, st, x, y, r, alpha);
    return;
  }
  if (CODEX_HAND.has(kind)) { codexHand(ctx, x, y, r * 2.6, kind, color, alpha); return; }
  switch (kind) {
    case 'move':
      line(ctx, x - r, y, x + r, y, color, alpha);
      line(ctx, x, y - r, x, y + r, color, alpha);
      arrowHead(ctx, x + r, y, 1, 0, 3, color, alpha);
      arrowHead(ctx, x, y - r, 0, -1, 3, color, alpha);
      break;
    case 'size':
      ring(ctx, x, y, r, color, alpha);
      ring(ctx, x, y, r * 0.5, color, alpha * 0.8);
      break;
    case 'pinch':
      ctx.strokeStyle = wash(color, alpha);
      ctx.beginPath(); ctx.arc(x - 2, y, r * 0.7, -0.7, 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 2, y, r * 0.7, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
      star(ctx, x, y, 2, color, alpha);
      break;
    case 'twohand':
      ring(ctx, x - r * 0.5, y, r * 0.55, color, alpha);
      ring(ctx, x + r * 0.5, y, r * 0.55, color, alpha);
      line(ctx, x - r * 0.1, y, x + r * 0.1, y, color, alpha);
      break;
    case 'motion':
      line(ctx, x - r, y + r * 0.5, x + r * 0.6, y - r * 0.5, color, alpha);
      star(ctx, x + r * 0.6, y - r * 0.5, 3, color, alpha);
      break;
    case 'pose':
      star(ctx, x, y + r * 0.4, 2, color, alpha);
      for (const dx of [-0.5, 0, 0.5]) line(ctx, x + dx * r, y + r * 0.3, x + dx * r, y - r * 0.7, color, alpha);
      break;
    case 'enter':
      ring(ctx, x, y, r, color, alpha);
      arrowHead(ctx, x, y - r * 0.15, 0, 1, 3.5, color, alpha);
      break;
    case 'fist':
      ctx.fillStyle = wash(color, alpha * 0.55);
      ctx.strokeStyle = wash(color, alpha);
      ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    case 'swipe':
      line(ctx, x - r, y, x + r, y, color, alpha);
      arrowHead(ctx, x + r, y, 1, 0, 3.5, color, alpha);
      break;
    case 'home':
      ring(ctx, x, y, r * 0.9, color, alpha);
      line(ctx, x - 4, y, x + 4, y, color, alpha);
      line(ctx, x, y - 4, x, y + 4, color, alpha);
      break;
    case 'm01':
      star(ctx, x - r * 0.4, y, 2, color, alpha);
      for (const dy of [-0.5, 0, 0.5]) line(ctx, x, y + dy * r, x + r, y + dy * r, color, alpha);
      break;
    case 'm02':
      arrowHead(ctx, x - 1, y, 1, 0, 4, color, alpha);
      arrowHead(ctx, x + 1, y, -1, 0, 4, color, alpha);
      break;
    case 'mirror':
      line(ctx, x, y - r, x, y + r, color, alpha * 0.6);         // the axis
      star(ctx, x - r * 0.7, y, 2, color, alpha);
      star(ctx, x + r * 0.7, y, 2, color, alpha);
      line(ctx, x - r * 0.7, y - r * 0.3, x - r * 0.3, y, color, alpha);
      line(ctx, x + r * 0.7, y - r * 0.3, x + r * 0.3, y, color, alpha);  // symmetric
      break;
    case 'counterpoint':
      ctx.strokeStyle = wash(color, alpha); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.5); ctx.quadraticCurveTo(x, y - r, x + r, y - r * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.5); ctx.quadraticCurveTo(x, y + r, x + r, y + r * 0.2); ctx.stroke();
      break;
    case 'bind':
      ring(ctx, x - r * 0.4, y, r * 0.5, color, alpha);
      ring(ctx, x + r * 0.4, y, r * 0.5, color, alpha);         // two interlocked links
      line(ctx, x - r * 0.4, y, x + r * 0.4, y, color, alpha);
      break;
    default:
      ring(ctx, x, y, r * 0.7, color, alpha);
  }
}

// which codex rows are lit right now, from the live protocol state
function activeCodexKeys(protocol) {
  const keys = new Set();
  if (protocol.station) keys.add(`station:${protocol.station.id}`);
  const g = protocol.feedback && protocol.feedback.gesture;
  if (g === 'MOVE') keys.add('move');
  else if (g === 'ENTER') keys.add('enter');
  else if (g === 'PINCH') keys.add('pinch');
  else if (g === 'HOLD') keys.add('fist');
  else if (g === 'RELEASE') keys.add('home');
  if (protocol.focused) keys.add('m01');
  if (protocol.united) keys.add('m02');
  return keys;
}

const CODEX_ROW_STEP = 26;
const CODEX_SECTION_HEAD = 36;
function sectionHeight(sec) { return CODEX_SECTION_HEAD + sec.rows.length * CODEX_ROW_STEP; }

function drawCodexSection(ctx, sec, x0, y, colW, active) {
  text(ctx, sec.title, x0, y, PIG.amber, 0.85, 'left', '11px monospace');
  text(ctx, sec.note, x0, y + 12, PIG.ash, 0.55);
  line(ctx, x0, y + 19, x0 + colW, y + 19, PIG.ash, 0.14);
  let ry = y + CODEX_SECTION_HEAD;
  for (const row of sec.rows) {
    const on = active.has(row.glyph);
    codexGlyph(ctx, row.glyph, x0 + 12, ry - 2, 8, on ? PIG.amber : PIG.ivoryDim, on ? 0.95 : 0.6);
    if (on) ring(ctx, x0 + 12, ry - 2, 12, PIG.amber, 0.4);
    text(ctx, row.name, x0 + 30, ry, on ? PIG.amber : PIG.ivory, on ? 0.95 : 0.82, 'left', '10px monospace');
    text(ctx, row.meaning, x0 + 30, ry + 11, PIG.ash, on ? 0.75 : 0.5, 'left');
    ry += CODEX_ROW_STEP;
  }
  return ry;
}

function drawCodex(ctx, w, h, protocol) {
  ctx.fillStyle = wash(PIG.void, 0.9);
  ctx.fillRect(0, 0, w, h);
  const active = activeCodexKeys(protocol);
  const twoCol = w >= 720;
  const columns = twoCol
    ? [[GRAMMAR_CODEX[0], GRAMMAR_CODEX[1]], [GRAMMAR_CODEX[2], GRAMMAR_CODEX[3]]]
    : [GRAMMAR_CODEX];
  const plateW = Math.min(w - 48, twoCol ? 760 : 440);
  const gap = 40;
  const colW = twoCol ? (plateW - gap) / 2 : plateW;
  const colHeights = columns.map(secs => secs.reduce((sum, sec) => sum + sectionHeight(sec) + 16, 0));
  const bodyH = Math.max(...colHeights);
  const titleH = 52;
  const px = (w - plateW) / 2;
  const top = Math.max(56, (h - (bodyH + titleH)) / 2 - 6);

  // the plate — bolted to the void, a 1px rule, registration ticks at the corners
  ctx.fillStyle = wash('#1c1922', 0.74);
  ctx.fillRect(px - 22, top - 20, plateW + 44, bodyH + titleH + 24);
  ctx.strokeStyle = wash(PIG.ash, 0.22);
  ctx.lineWidth = 1;
  ctx.strokeRect(px - 22, top - 20, plateW + 44, bodyH + titleH + 24);
  const bottom = top + bodyH + titleH + 4;
  for (const [cx, cy] of [[px - 22, top - 20], [px + plateW + 22, top - 20], [px - 22, bottom], [px + plateW + 22, bottom]]) {
    line(ctx, cx - 4, cy, cx + 4, cy, PIG.ash, 0.4);
    line(ctx, cx, cy - 4, cx, cy + 4, PIG.ash, 0.4);
  }

  text(ctx, 'HAND GRAMMAR · CODEX', w / 2, top + 6, PIG.ivory, 0.95, 'center', BIG_FONT);
  text(ctx, `v${HAND_GRAMMAR_VERSION} · the language the field answers to`, w / 2, top + 24, PIG.ash, 0.6, 'center');

  columns.forEach((secs, ci) => {
    let y = top + titleH;
    const x0 = px + ci * (colW + gap);
    for (const sec of secs) { y = drawCodexSection(ctx, sec, x0, y, colW, active); y += 16; }
  });
}

// ---- THE TUTOR — a ghost hand teaches the grammar (contract §9 progression) ----
// The ghost is a drawn hand skeleton (the camera image is never shown). Three
// canonical poses; the demonstration interpolates open → gesture → open so the
// ghost visibly performs. The student's own hand draws over it, and the
// four-layer readout confirms each stage.

const GHOST_OPEN = [
  [0.50, 0.95],
  [0.38, 0.85], [0.30, 0.75], [0.25, 0.66], [0.21, 0.58], // thumb
  [0.44, 0.62], [0.43, 0.48], [0.42, 0.38], [0.42, 0.30], // index
  [0.52, 0.60], [0.53, 0.44], [0.53, 0.33], [0.53, 0.25], // middle
  [0.60, 0.62], [0.62, 0.47], [0.63, 0.37], [0.63, 0.30], // ring
  [0.67, 0.66], [0.70, 0.54], [0.72, 0.46], [0.73, 0.40], // pinky
];
const GHOST_FIST = [
  [0.50, 0.95],
  [0.40, 0.84], [0.36, 0.76], [0.40, 0.70], [0.46, 0.66],
  [0.44, 0.62], [0.45, 0.54], [0.47, 0.60], [0.47, 0.66],
  [0.52, 0.60], [0.53, 0.52], [0.54, 0.60], [0.53, 0.67],
  [0.60, 0.62], [0.61, 0.54], [0.60, 0.61], [0.59, 0.67],
  [0.66, 0.65], [0.68, 0.58], [0.66, 0.63], [0.64, 0.68],
];
const GHOST_PINCH = [
  [0.50, 0.95],
  [0.40, 0.85], [0.34, 0.76], [0.34, 0.66], [0.40, 0.56],
  [0.46, 0.62], [0.44, 0.52], [0.42, 0.46], [0.40, 0.55],
  [0.54, 0.60], [0.55, 0.44], [0.55, 0.33], [0.55, 0.26],
  [0.61, 0.62], [0.63, 0.47], [0.64, 0.37], [0.64, 0.30],
  [0.67, 0.66], [0.70, 0.54], [0.72, 0.46], [0.73, 0.40],
];

function ghostPose(kind, amt) {
  const target = kind === 'fist' ? GHOST_FIST : kind === 'pinch' ? GHOST_PINCH : GHOST_OPEN;
  return GHOST_OPEN.map((p, i) => [lerp(p[0], target[i][0], amt), lerp(p[1], target[i][1], amt)]);
}

function drawGhostHand(ctx, cx, cy, size, kind, amt, alpha) {
  const pts = ghostPose(kind, amt).map(([x, y]) => [cx + (x - 0.5) * size, cy + (y - 0.55) * size]);
  ctx.strokeStyle = wash(PIG.ivory, alpha * 0.7);
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) { ctx.moveTo(pts[a][0], pts[a][1]); ctx.lineTo(pts[b][0], pts[b][1]); }
  ctx.stroke();
  ctx.setLineDash([]);
  for (const p of pts) star(ctx, p[0], p[1], 2, PIG.ivory, alpha * 0.55);
  if (kind === 'pinch') {
    const mx = (pts[4][0] + pts[8][0]) / 2, my = (pts[4][1] + pts[8][1]) / 2;
    star(ctx, mx, my, 4, PIG.amber, alpha);
  } else if (kind === 'home') {
    ring(ctx, cx, cy - size * 0.55, 10, PIG.ivory, alpha * 0.6);   // the HOME mark the palm opens over
  }
  text(ctx, 'GHOST', cx, cy - size * 0.5 - 8, PIG.ash, alpha * 0.7, 'center');
}

const TUTOR_STAGE = { demonstrate: 'WATCH', practice: 'YOUR TURN', exercise: 'EXERCISE', done: 'DONE', complete: 'COMPLETE' };

export function tutorButtonRect(w) {
  const bw = 86, bh = 22, gap = 8;
  const codex = codexButtonRect(w);
  return { x: codex.x - gap - bw, y: 12, w: bw, h: bh };
}

// the full-screen door: the aperture becomes the whole glass — the grammar,
// the codex and the tutor all remain consultable inside it
export function fullButtonRect(w) {
  const bw = 74, bh = 22, gap = 8;
  const tutor = tutorButtonRect(w);
  return { x: tutor.x - gap - bw, y: 12, w: bw, h: bh };
}

function drawFullTab(ctx, w, on) {
  const r = fullButtonRect(w);
  ctx.fillStyle = wash(PIG.void, 0.85);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = wash(on ? PIG.amber : PIG.ash, on ? 0.85 : 0.45);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  text(ctx, on ? '□ EXIT' : '□ FULL', r.x + r.w / 2, r.y + 15,
    on ? PIG.amber : PIG.ivoryDim, 0.9, 'center', '10px monospace');
}

function drawTutorTab(ctx, w, active, attention = false) {
  const r = tutorButtonRect(w);
  ctx.fillStyle = wash(PIG.void, 0.85);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const lit = active || attention;
  ctx.strokeStyle = wash(lit ? PIG.amber : PIG.ash, lit ? 0.85 : 0.45);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  text(ctx, active ? '△ EXIT' : '△ TUTOR', r.x + r.w / 2, r.y + 15,
    lit ? PIG.amber : PIG.ivoryDim, 0.9, 'center', '10px monospace');
}

function drawTutorScene(ctx, w, h, tutor, protocol) {
  ctx.fillStyle = wash(PIG.void, 0.45);
  ctx.fillRect(0, 0, w, h);
  const e = tutor.etude;
  if (e && (tutor.stage === 'demonstrate' || tutor.stage === 'practice')) {
    const alpha = tutor.stage === 'demonstrate' ? 0.72 : 0.20;
    drawGhostHand(ctx, w * 0.5, h * 0.48, Math.min(w, h) * 0.32, e.glyph, tutor.demoAmt, alpha);
  }

  const pw = Math.min(w - 120, 560);
  const px = (w - pw) / 2, py = 52, ph = 96;
  ctx.fillStyle = wash('#1c1922', 0.82);
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = wash(PIG.amber, 0.42);
  ctx.lineWidth = 1;
  ctx.strokeRect(px, py, pw, ph);

  if (tutor.stage === 'complete') {
    text(ctx, 'TUTOR', px + pw / 2, py + 38, PIG.amber, 0.92, 'center', BIG_FONT);
    text(ctx, tutor.instruction, px + pw / 2, py + 60, PIG.ivory, 0.8, 'center');
  } else if (e) {
    codexGlyph(ctx, e.glyph, px + 22, py + 24, 9, PIG.amber, 0.95);
    text(ctx, `ÉTUDE ${String(tutor.index + 1).padStart(2, '0')} / ${String(tutor.total).padStart(2, '0')} · ${e.name}`,
      px + 42, py + 20, PIG.ivory, 0.92, 'left', '11px monospace');
    text(ctx, e.title, px + 42, py + 34, PIG.ash, 0.6, 'left');
    text(ctx, TUTOR_STAGE[tutor.stage] || '', px + pw - 14, py + 20, PIG.copper, 0.8, 'right', '10px monospace');
    text(ctx, tutor.instruction, px + pw / 2, py + 60, PIG.ivory, 0.82, 'center');
    const bx = px + 22, by = py + 78, bw = pw - 44;
    line(ctx, bx, by, bx + bw, by, PIG.ash, 0.2, 2);
    line(ctx, bx, by, bx + bw * clamp(tutor.progress), by, PIG.amber, 0.85, 2);
  }

  // the three-étude spine: a filled star for done, a ring for the current one
  ETUDES.forEach((et, i) => {
    const dx = px + pw / 2 + (i - (ETUDES.length - 1) / 2) * 26;
    const dy = py + ph + 16;
    const done = tutor.completed.has(et.id);
    if (done) star(ctx, dx, dy, 4, PIG.amber, 0.9);
    else ring(ctx, dx, dy, 4, i === tutor.index ? PIG.amber : PIG.ash, i === tutor.index ? 0.8 : 0.4);
  });
}

// ---- GHOST MODE — the performance becomes a visible, replayable score ----
// The invisible hand leaves an inscription: MOVE draws the trajectory, NEAR/FAR
// scales it, PINCH tightens it, the FIST plants a seal. A held fist writes the
// trajectory as a phrase; the afterimage keeps the phrases you inscribed; REPLAY
// lets a ghost retrace one — the sound retraces itself. Ritual notation, not a
// rhythm game: every line is a force.

function stationColor(id) { return COLORS[id] || PIG.amber; }

// the live handprint — the recent trajectory, fading like phosphor
function drawTrace(ctx, w, h, protocol) {
  const rec = protocol.recorder;
  const pts = rec.trace;
  if (pts.length < 2) return;
  const now = pts[pts.length - 1].t;
  const span = rec.maxSeconds;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const fade = clamp(1 - (now - b.t) / span);          // dissipation, never a hard clear
    const col = stationColor(b.station);
    const tight = b.pinch > 0.55;                          // a pinch constricts the line
    const wgt = tight ? Math.max(1, 0.9 + b.intensity * 1.2) : 0.9 + (b.intensity || 0) * 2.6;
    line(ctx, a.x * w, a.y * h, b.x * w, b.y * h, col, 0.08 + fade * 0.5, wgt);
    if (tight && i % 4 === 0) star(ctx, b.x * w, b.y * h, 2, col, fade * 0.55);
  }
  // the live head, and the seals the fist planted
  const head = pts[pts.length - 1];
  star(ctx, head.x * w, head.y * h, 4, stationColor(head.station), 0.9);
  for (const m of protocol.marks) star(ctx, m.x * w, m.y * h, 5, PIG.iron, 0.5);
}

// the afterimage — the phrases already inscribed, held faint as a memory field
function drawAfterimage(ctx, w, h, protocol) {
  for (const [idx, ph] of protocol.recorder.phrases.entries()) {
    if (!ph.points.length) continue;
    const col = stationColor(ph.station);
    const a = idx === 0 ? 0.2 : 0.11;
    ctx.strokeStyle = wash(col, a);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ph.points.forEach((p, i) => { const X = p.x * w, Y = p.y * h; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.stroke();
    const s0 = ph.points[0], e0 = ph.points[ph.points.length - 1];
    star(ctx, s0.x * w, s0.y * h, 2, col, a * 2.4);
    star(ctx, e0.x * w, e0.y * h, 3, PIG.iron, a * 2.4);
    if (ph.generations > 1) text(ctx, `×${ph.generations}`, e0.x * w + 9, e0.y * h + 3, col, 0.5);
  }
}

// a ghost retracing an inscribed phrase — the sound retraces with it
function drawReplay(ctx, w, h, protocol, frame) {
  const ph = protocol.recorder.replaying && protocol.recorder.replaying.phrase;
  if (!ph) return;
  const col = stationColor(ph.station);
  ctx.strokeStyle = wash(col, 0.42);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ph.points.forEach((p, i) => { const X = p.x * w, Y = p.y * h; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
  ctx.stroke();
  const gx = frame.x * w, gy = frame.y * h;
  ring(ctx, gx, gy, 10 + (frame.intensity || 0) * 22, PIG.ivory, 0.5);
  star(ctx, gx, gy, 5, PIG.ivory, 0.92);
  text(ctx, `GHOST · RETRACING ${Math.round(frame.progress * 100)}%`, w / 2, 46, PIG.ivory, 0.82, 'center');
}

export function ghostButtonRect(w) {
  const bw = 80, gap = 8;
  const full = fullButtonRect(w);
  return { x: full.x - gap - bw, y: 12, w: bw, h: 22 };
}

function drawGhostTab(ctx, w, on) {
  const r = ghostButtonRect(w);
  ctx.fillStyle = wash(PIG.void, 0.85);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = wash(on ? PIG.amber : PIG.ash, on ? 0.85 : 0.45);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  text(ctx, on ? '◈ GHOST' : '◈ GHOST', r.x + r.w / 2, r.y + 15, on ? PIG.amber : PIG.ivoryDim, 0.9, 'center', '10px monospace');
}

// the REPLAY control, shown under the tab row while a phrase exists in GHOST mode
export function replayButtonRect(w) {
  const g = ghostButtonRect(w);
  return { x: g.x - 44, y: g.y + g.h + 8, w: 124, h: 22 };
}

function drawReplayButton(ctx, w, protocol) {
  const has = !!protocol.recorder.lastPhrase;
  if (!has) return;
  const r = replayButtonRect(w);
  const replaying = protocol.recorder.isReplaying;
  ctx.fillStyle = wash(PIG.void, 0.85);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = wash(replaying ? PIG.iron : PIG.amber, 0.7);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  text(ctx, replaying ? '■ STOP GHOST' : '▷ REPLAY PHRASE', r.x + r.w / 2, r.y + 15,
    replaying ? PIG.iron : PIG.amber, 0.9, 'center', '10px monospace');
}

// FOLLOW — chase the ghost. Stacked under REPLAY, live only with a phrase.
export function followButtonRect(w) {
  const r = replayButtonRect(w);
  return { x: r.x, y: r.y + r.h + 8, w: r.w, h: r.h };
}

function drawFollowButton(ctx, w, protocol, following) {
  if (!protocol.recorder.lastPhrase) return;
  const r = followButtonRect(w);
  ctx.fillStyle = wash(PIG.void, 0.85);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = wash(following ? PIG.iron : PIG.sage, 0.7);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  text(ctx, following ? '■ STOP FOLLOW' : '▷▷ FOLLOW PHRASE', r.x + r.w / 2, r.y + 15,
    following ? PIG.iron : PIG.sage, 0.9, 'center', '10px monospace');
}

// The current live handprint can be dismissed without erasing memory.
export function clearTraceButtonRect(w) {
  const r = followButtonRect(w);
  return { x: r.x, y: r.y + r.h + 8, w: r.w, h: r.h };
}

function drawClearTraceButton(ctx, w, protocol) {
  if (protocol.recorder.trace.length < 2) return;
  const r = clearTraceButtonRect(w);
  ctx.fillStyle = wash(PIG.void, 0.85);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = wash(PIG.iron, 0.62);
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  text(ctx, '× CLEAR TRACE', r.x + r.w / 2, r.y + 15,
    PIG.ivoryDim, 0.86, 'center', '10px monospace');
}

// the exercise scene: the path to trace, the moving target you chase, a lock
// line from your hand that brightens as you close, an accuracy meter, a verdict
function drawFollow(ctx, w, h, protocol, frame, presentationHands = protocol.hands) {
  const ph = frame && frame.phrase;
  if (!ph || !ph.points.length) return;
  const col = stationColor(ph.station);

  // the score — the path to trace, drawn steady
  ctx.strokeStyle = wash(col, 0.3);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ph.points.forEach((p, i) => { const X = p.x * w, Y = p.y * h; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
  ctx.stroke();

  if (frame.active) {
    const tx = frame.target.x * w, ty = frame.target.y * h;
    const glow = 0.35 + frame.closeness * 0.55;
    // the moving target — a tightening ring as you close on it
    ring(ctx, tx, ty, 20 - frame.closeness * 8, PIG.ivory, glow);
    star(ctx, tx, ty, 5, col, glow);
    // the lock line from the hand — every line is a force
    const presented = presentationHands[protocol.primaryIndex];
    const p = presented ? handMetrics(presented) : protocol.primary?.m;
    if (p) line(ctx, p.sx * w, p.py * h, tx, ty, frame.closeness > 0.5 ? col : PIG.ash, 0.14 + frame.closeness * 0.6, 1);
    // header + accuracy meter
    text(ctx, `FOLLOW · ${ph.station.toUpperCase()} · TRACE ${Math.round(frame.accuracy * 100)}%`,
      w / 2, 46, frame.closeness > 0.5 ? col : PIG.amber, 0.85, 'center');
    const bx = w / 2 - 120, by = 62, bw = 240;
    line(ctx, bx, by, bx + bw, by, PIG.ash, 0.18, 2);                    // the track
    line(ctx, bx, by, bx + bw * frame.progress, by, PIG.ash, 0.3, 2);    // how far through
    line(ctx, bx, by, bx + bw * frame.accuracy, by, col, 0.85, 2);       // how well traced
  } else if (frame.verdict) {
    const traced = frame.verdict === 'traced';
    text(ctx, traced ? 'TRACED · THE PHRASE DEEPENS' : 'DRIFTED · FOLLOW AGAIN',
      w / 2, h * 0.5, traced ? col : PIG.iron, 0.92, 'center', BIG_FONT);
    text(ctx, `TRACE ${Math.round(frame.accuracy * 100)}%`, w / 2, h * 0.5 + 20, PIG.ash, 0.6, 'center');
  }
}

export function renderHandmade(ctx, w, h, s, protocol, status, detail, ui = {}) {
  const { codexOpen, tutor, fullscreen, ghostOn, replayFrame, followFrame, presentationHands = protocol.hands } = ui;
  const following = !!(followFrame && followFrame.active);
  background(ctx, w, h, s);
  homeTarget(ctx, w, h, protocol);
  stateMarks(ctx, w, h, protocol);
  if (ghostOn) drawAfterimage(ctx, w, h, protocol);
  if (protocol.phase === 'home') stationHome(ctx, w, h, protocol);
  else activeObject(ctx, w, h, protocol, s);
  if (protocol.phase === 'playing' && !codexOpen && !(tutor && tutor.active)) {
    drawStationStrip(ctx, w, h, protocol);
  }
  if (ghostOn) drawTrace(ctx, w, h, protocol);
  if (ghostOn && replayFrame) drawReplay(ctx, w, h, protocol, replayFrame);
  if (ghostOn && followFrame) drawFollow(ctx, w, h, protocol, followFrame, presentationHands);
  if (tutor && tutor.active) drawTutorScene(ctx, w, h, tutor, protocol);
  hands(ctx, w, h, protocol, presentationHands);
  relationBridge(ctx, w, h, protocol, presentationHands);
  header(ctx, w, protocol);
  footer(ctx, w, h, protocol, status, detail);
  // the camera ritual: a clear onset overlay when not yet tracking, and a
  // persistent lamp so the operator always knows the eye is open
  drawSensorOnset(ctx, w, h, status, protocol.observed.length > 0, s.t);
  drawSensorLamp(ctx, w, status, protocol.observed.length > 0, s.t);
  drawBreadcrumb(ctx, w, protocol, ui);
  if (codexOpen) drawCodex(ctx, w, h, protocol);
  drawGhostTab(ctx, w, !!ghostOn);
  drawFullTab(ctx, w, !!fullscreen);
  drawTutorTab(ctx, w, !!(tutor && tutor.active), status === 'IDLE');
  drawCodexTab(ctx, w, codexOpen);
  if (ghostOn) {
    drawReplayButton(ctx, w, protocol);
    drawFollowButton(ctx, w, protocol, following);
    drawClearTraceButton(ctx, w, protocol);
  }
  ctx.textAlign = 'left';
}
