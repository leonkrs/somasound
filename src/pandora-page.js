// PANDORA — an instrument to itself. Not a bench panel, not a lens: the wander.
//
// The engine (engine/pandora.js) is a coordinate system — (bank, seed) fixes a
// deterministic FIELD; INTENTION only moves a threshold over it. This surface
// makes that literally the body: the seed grows a ridge of terrain (its
// signature, same seed → same ridge forever), and the operator drags a horizon
// up and down across it. What rises above the horizon is in the sound —
// cutoff, spread, movement, presence retune live, with zero re-derive. A
// horizontal flick lets the field go and mints a new seed. KEEP files the
// exact coordinate in the library; OPEN AS ROOM enters it as a Chamber.
//
// It borrows only the soul: the pandora generator and the one audio path.
// Same engine contract as the bench — everything kept here reproduces there.

import { AudioEngine } from './engine/audio.js';
import { BreathClock } from './engine/breath.js';
import { SuiteEngine } from './engine/suites.js';
import { BANKS, BANK_ORDER, derive, resolve, mintSeed, mulberry32, toHex } from './engine/pandora.js';
import { materialAllowed } from './web-demo.js';
import { saveSession } from './library.js';
import { PIG, wash } from './lenses/common.js';

const audio = new AudioEngine();
const breath = new BreathClock();
const suite = new SuiteEngine(audio);
const r2 = f => Math.round(f * 100) / 100;

// each state wanders under its own pigment — meaning by register, never mood
const BANK_PIG = { repos: PIG.copper, derive: PIG.dust, clarte: PIG.amber, rituel: PIG.smoke, vaste: PIG.sage };

// ---------- state ----------
let bank = null;         // chosen state id, or null before the first choice
let seed = 0;
let d = null;            // the derived field (bank, seed)
let intent = 50;         // the threshold, 0..100
let terrain = null;      // heights grown from the seed
let oldTerrain = null;   // the field being let go of, dissolving
let morph = 1;           // 0 → 1 while a new field grows in

// ---------- the sound (mirrors the bench's pandora panel exactly) ----------
function applyField() {
  const r = resolve(d, intent);
  audio.setMasterTune(0);
  audio.setVoice(0, { on: r.droneLevel > 0, freq: r2(r.carrier), wave: 'prophet', level: r.droneLevel });
  audio.setVoice(1, { on: false });
  audio.setVoice(2, { on: false });
  audio.setSuiteWave('prophet');
  suite.setPitch(0);
  suite.setClock(r.clock);
  suite.select(r.suiteId);
  audio.setCutoff(r.cutoff);
  audio.setSuiteSpread(r.spread);
  audio.setChamberIR(r.chamber);
  audio.ambienceClear();
  // Web demo: a seed may derive a layer whose material is desktop-only — that
  // layer stays cleanly silent (drone and suite still sound), never a 404.
  if (materialAllowed(d.layer.id))
    audio.ambienceAdd(d.layer.id, `assets/bank/${d.layer.file}`, r.layerLevel);
}
function tune() { // the horizon moved: threshold the same field, no re-derive
  const r = resolve(d, intent);
  audio.setCutoff(r.cutoff);
  audio.setSuiteSpread(r.spread);
  suite.setClock(r.clock);
  if (materialAllowed(d.layer.id))
    audio.ambienceSetLevel(d.layer.id, r.layerLevel);
  audio.setVoice(0, { on: r.droneLevel > 0, level: r.droneLevel });
}

// ---------- the terrain: the seed's signature, grown once per field ----------
function grow() {
  const rnd = mulberry32(d.seed);
  const n = 96;
  const raw = Array.from({ length: n }, () => rnd());
  const h = raw.map((_, i) => { // smoothed — terrain, not noise
    let s = 0, c = 0;
    for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < n) { s += raw[j]; c++; } }
    return s / c;
  });
  const far = h.map((v, i) => 0.32 + 0.3 * h[(i + 29) % n]); // the same signature, further off
  return { h, far, drift: rnd() * 2 - 1 };
}

function setBank(id) {
  bank = id; intent = BANKS[id].intention;
  vary(false);
  bankBtns.forEach(b => b.classList.toggle('active', b.dataset.id === bank));
}
function vary(reseed = true) {
  if (reseed && !d) return;
  seed = mintSeed();
  d = derive(bank, seed);
  oldTerrain = terrain; morph = 0;
  terrain = grow();
  applyField();
  status('');
}

// ---------- keeping: the coordinate, filed where every room lives ----------
function keepSession() {
  if (!d) return null;
  const r = resolve(d, intent);
  const b = BANKS[bank];
  const sess = {
    id: `pan-${bank}-${d.seedHex}`, kind: 'compose',
    code: `PAN·${d.seedHex.slice(0, 4).toUpperCase()}`,
    name: `PANDORA ${b.label}`, meta: `#${d.seedHex}`, rev: '1.0',
    tier: 'orientation · seeded field, reproducible',
    note: `${b.note} — ${d.progression} · intention ${Math.round(intent)}`,
    config: {
      carrier: r2(r.carrier), drone: false, suiteWave: 'prophet', suiteId: r.suiteId,
      chamber: r.chamber, spread: r.spread, cutoff: r.cutoff,
      ambience: [{ id: d.layer.id, file: d.layer.file, level: r.layerLevel }],
    },
  };
  saveSession(sess);
  return sess;
}

// ---------- surface ----------
const cv = document.getElementById('wander');
const ctx = cv.getContext('2d');
const statusEl = document.getElementById('pd-status');
let W = 0, H = 0, DPR = 1;
let statusTimer = 0;

function status(msg, hold = 2600) {
  statusEl.textContent = msg;
  clearTimeout(statusTimer);
  if (msg && hold) statusTimer = setTimeout(() => { statusEl.textContent = ''; }, hold);
}
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
addEventListener('resize', resize);
resize();

// terrain zone: between the header and the bar
const zone = () => ({ top: H * 0.24, bottom: H * 0.78 });
// the horizon is a water level: intention drains it, and what rises above
// the line is in the sound — intent 0 submerges the field, 100 reveals it
const horizonY = () => { const z = zone(); return z.top + (intent / 100) * (z.bottom - z.top); };

let pullX = 0; // elastic lateral pull while a flick is being considered

function ridgePath(hs, base, amp, dx) {
  ctx.beginPath();
  const z = zone();
  hs.forEach((v, i) => {
    const x = (i / (hs.length - 1)) * W + dx;
    const y = z.bottom - v * amp - base;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
}

function drawField(t, dt) {
  ctx.fillStyle = PIG.void;
  ctx.fillRect(0, 0, W, H);
  if (!d) { // before the first choice: the invitation, nothing else
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = wash(PIG.ivoryDim, 0.5 + 0.2 * breath.value);
    ctx.fillText('choose a state below — then touch the field to begin', W / 2, H / 2);
    ctx.fillStyle = wash(PIG.ash, 0.45);
    ctx.fillText('drag up and down to move the horizon · flick sideways to let the field go', W / 2, H / 2 + 22);
    ctx.textAlign = 'left';
    return;
  }
  if (morph < 1) morph = Math.min(1, morph + dt / 1.8);
  const pig = BANK_PIG[bank] || PIG.dust;
  const z = zone();
  const span = z.bottom - z.top;
  const swell = breath.value * 4;
  const glow = Math.min(1, audio.amp * 2.6);
  const hy = horizonY();

  ctx.lineWidth = 1;
  ctx.font = '9px "IBM Plex Mono", monospace';

  // the field being let go of — it dissolves, it is not cleared
  if (oldTerrain && morph < 1) {
    ctx.strokeStyle = wash(PIG.ash, 0.18 * (1 - morph));
    ridgePath(oldTerrain.h, 0, span * 0.72 + swell, pullX * 0.3 - (1 - morph) * 60 * (oldTerrain.drift || 1));
    ctx.stroke();
  }

  // the far signature — the same seed, further off
  ctx.strokeStyle = wash(pig, (0.10 + 0.08 * glow) * morph);
  ridgePath(terrain.far, span * 0.18, span * 0.5 + swell * 0.5, pullX * 0.5 + terrain.drift * 14);
  ctx.stroke();

  // the near ridge: ink below the horizon, phosphor above it
  ctx.save();
  ctx.beginPath(); ctx.rect(0, hy, W, H - hy); ctx.clip();
  ctx.strokeStyle = wash(PIG.ivory, 0.14 * morph);
  ridgePath(terrain.h, 0, span * 0.72 + swell, pullX);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, hy); ctx.clip();
  ctx.strokeStyle = wash(pig, (0.30 + 0.55 * glow) * morph);
  ridgePath(terrain.h, 0, span * 0.72 + swell, pullX);
  ctx.stroke();
  ctx.restore();

  // chord stations along the ridge — the progression is real, the lit one sounds
  const chords = suite.suite ? suite.suite.chords : [];
  chords.forEach((c, i) => {
    const u = (i + 0.5) / chords.length;
    const ti = Math.round(u * (terrain.h.length - 1));
    const x = u * W + pullX;
    const y = z.bottom - terrain.h[ti] * (span * 0.72 + swell);
    const above = y < hy;
    const now = i === suite.chordIndex;
    const a = (now ? 0.5 + 0.5 * glow : above ? 0.38 : 0.22) * morph;
    ctx.fillStyle = wash(now ? pig : PIG.ivory, a);
    ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.fillStyle = wash(now ? pig : PIG.ash, a * 0.9);
    ctx.textAlign = 'center';
    ctx.fillText(c.label, x, y - 10);
  });

  // the horizon — the intention threshold, the one operator line
  ctx.strokeStyle = wash(PIG.ivory, 0.26);
  ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(W, hy); ctx.stroke();
  const r = resolve(d, intent);
  const quantities = `CUTOFF ${r.cutoff} Hz · SPREAD ${r.spread.toFixed(2)} · CLOCK ${r.clock.toFixed(1)} s`
    + (r.droneLevel > 0 ? ` · PEDAL ${r.droneLevel.toFixed(2)}` : '');
  ctx.textAlign = 'left';
  ctx.fillStyle = wash(PIG.ivory, 0.6);
  ctx.fillText(`INTENTION ${String(Math.round(intent)).padStart(3)}`, 20, hy - 8);
  ctx.fillStyle = wash(PIG.ash, 0.75);
  if (W > 720) { // wide bench: quantities ride the horizon's right end
    ctx.textAlign = 'right';
    ctx.fillText(quantities, W - 20, hy - 8);
  } else {       // narrow bench: they file under the label instead
    ctx.fillText(quantities, 20, hy + 16);
  }

  // the field's papers, top left — who this is, exactly
  ctx.textAlign = 'left';
  ctx.fillStyle = wash(pig, 0.65);
  ctx.fillText(`${BANKS[bank].label} · #${d.seedHex}`, 20, z.top - 44);
  ctx.fillStyle = wash(PIG.ivoryDim, 0.55);
  ctx.fillText(`${d.suiteName} · ${d.progression}`, 20, z.top - 30);
  ctx.fillStyle = wash(PIG.ash, 0.5);
  ctx.fillText(`${r2(d.carrier).toFixed(2)} Hz · ${d.chamber.toUpperCase()} CHAMBER · ${d.layer.id}`, 20, z.top - 16);

  if (!audio.engaged) {
    ctx.textAlign = 'center';
    ctx.fillStyle = wash(PIG.ivoryDim, 0.35 + 0.25 * breath.value);
    ctx.fillText('touch the field to begin', W / 2, hy + 24);
  }
  ctx.textAlign = 'left';
}

// ---------- gestures: wander, threshold, let go ----------
let drag = null;
function engageByGesture() {
  if (audio.engaged) return;
  audio.engage(2.6);
  syncEngage();
}
cv.addEventListener('pointerdown', e => {
  if (!d) { if (bank) return; setBank('derive'); return; } // a touch with no state chooses the drift
  try { cv.setPointerCapture(e.pointerId); } catch { /* capture is a nicety */ }
  drag = { y0: e.clientY, x0: e.clientX, i0: intent, moved: 0, t0: performance.now() };
  engageByGesture();
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const dy = e.clientY - drag.y0, dx = e.clientX - drag.x0;
  drag.moved = Math.max(drag.moved, Math.abs(dy), Math.abs(dx));
  const z = zone();
  // direct manipulation: the horizon goes where the hand puts it
  intent = Math.max(0, Math.min(100, ((e.clientY - z.top) / (z.bottom - z.top)) * 100));
  pullX += (dx * 0.22 - pullX) * 0.2;
  tune();
});
cv.addEventListener('pointerup', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x0, dy = drag.y0 - e.clientY;
  const dt = performance.now() - drag.t0;
  drag = null;
  // a flick sideways lets the field go — fast, decisive, mostly horizontal
  if (Math.abs(dx) > 90 && Math.abs(dx) > 2.2 * Math.abs(dy) && dt < 600) vary();
});

// ---------- the strip ----------
const bankBtns = BANK_ORDER.map(id => {
  const b = document.createElement('button');
  b.className = 'pd-btn'; b.dataset.id = id;
  b.textContent = BANKS[id].label;
  b.title = BANKS[id].note;
  b.addEventListener('click', () => setBank(id));
  document.getElementById('pd-banks').appendChild(b);
  return b;
});
const standbyBtn = document.getElementById('pd-standby');
function syncEngage() {
  standbyBtn.textContent = audio.engaged ? 'STANDBY' : 'ENGAGE';
  standbyBtn.classList.toggle('on', audio.engaged);
}
standbyBtn.addEventListener('click', () => {
  if (!d) { setBank('derive'); }
  if (audio.engaged) audio.standby(2.4); else audio.engage(2.6);
  setTimeout(syncEngage, 30);
});
document.getElementById('pd-vary').addEventListener('click', () => { if (d) vary(); else setBank('derive'); });
document.getElementById('pd-keep').addEventListener('click', () => {
  const s = keepSession();
  if (s) status(`KEPT · ${s.code} — filed in the library, reproducible by its seed`, 3600);
});
document.getElementById('pd-room').addEventListener('click', () => {
  const s = keepSession();
  if (s) location.href = `index.html?session=${s.id}`;
});

// keys are first-class: arrows move the horizon, V lets go, K keeps, 1–5 choose
addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); standbyBtn.click(); return; }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= BANK_ORDER.length) { setBank(BANK_ORDER[n - 1]); return; }
  if (!d) return;
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    intent = Math.max(0, Math.min(100, intent + (e.key === 'ArrowUp' ? 2 : -2)));
    tune();
  } else if (e.key === 'v' || e.key === 'V') vary();
  else if (e.key === 'k' || e.key === 'K') document.getElementById('pd-keep').click();
});

// operator console access — the laboratory notebook's back door
window.PANDORA = {
  audio, suite, breath,
  get field() { return d; },
  get intention() { return intent; },
};

// ---------- the loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  breath.update(dt);
  audio.update();
  audio.setBreath(breath.value);
  suite.update(dt, breath);
  if (!drag) pullX += (0 - pullX) * 0.08; // the pull relaxes; nothing snaps
  drawField(now / 1000, dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
