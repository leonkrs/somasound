import { featureEnabled } from './features.js';
import { MoodAudio } from './engine/mood-audio.js';
import {
  COPPER_COAST, parseRoom, roomFingerprint, serializeRoom,
} from './engine/room.js';
import {
  isDesktop, normaliseNativeError, openFileDialog, readBinaryDocument,
  readTextDocument, saveFileDialog, saveTextDocument,
} from './platform.js';

const byId = id => document.getElementById(id);
const audio = new MoodAudio(COPPER_COAST);
const statusEl = byId('mood-status');
const engageButton = byId('mood-engage');
const bedButton = byId('mood-bed');
const materialName = byId('material-name');
const roomHandles = byId('room-handles');
const canvas = byId('mood-field');
const context = canvas.getContext('2d');
let statusTimer = 0;

function status(message, kind = 'neutral', hold = 0) {
  statusEl.textContent = message;
  statusEl.dataset.kind = kind;
  clearTimeout(statusTimer);
  if (hold) statusTimer = setTimeout(() => {
    statusEl.textContent = audio.engaged ? 'IN THE ROOM' : 'SILENCE · ENGAGE TO ENTER';
    statusEl.dataset.kind = 'neutral';
  }, hold);
}

function leafName(source) {
  if (typeof source !== 'string') return source?.name || 'material';
  return source.split(/[\\/]/).pop() || 'material';
}

function renderRoom() {
  byId('room-name').textContent = audio.room.name;
  byId('room-image').textContent = audio.room.image;
  byId('room-intention').textContent = audio.room.intention;
  byId('room-fingerprint').textContent = roomFingerprint(audio.room).toUpperCase();
  byId('bed-name').textContent = audio.room.bed.label;
  roomHandles.replaceChildren();
  for (const handle of audio.room.handles) {
    const row = document.createElement('label');
    row.className = 'mood-handle';
    const heading = document.createElement('span');
    heading.className = 'mood-handle-name';
    heading.textContent = handle.label;
    const output = document.createElement('output');
    output.textContent = String(Math.round(audio.handles[handle.id] * 100));
    output.htmlFor = `handle-${handle.id}`;
    const range = document.createElement('input');
    range.type = 'range';
    range.id = `handle-${handle.id}`;
    range.min = String(handle.min);
    range.max = String(handle.max);
    range.step = '0.001';
    range.value = String(audio.handles[handle.id]);
    range.addEventListener('input', () => {
      const value = audio.setHandle(handle.id, range.value);
      output.textContent = String(Math.round(value * 100));
    });
    heading.append(output);
    row.append(heading, range);
    roomHandles.append(row);
  }
  bedButton.textContent = audio.bedEnabled ? 'BED · PRESENT' : 'BED · SILENT';
  bedButton.setAttribute('aria-pressed', String(audio.bedEnabled));
}

async function withStatus(action, working) {
  try {
    status(working, 'working');
    return await action();
  } catch (error) {
    const native = normaliseNativeError(error, error?.message || 'The operation failed.');
    status(native.message.toUpperCase(), 'error');
    throw error;
  }
}

engageButton.addEventListener('click', async () => {
  if (audio.engaged) {
    audio.disengage();
    engageButton.textContent = 'ENTER MOOD';
    engageButton.dataset.state = 'standby';
    status('SILENCE · ROOM HELD', 'neutral');
    return;
  }
  await withStatus(async () => {
    await audio.engage();
    engageButton.textContent = 'LEAVE SOUND';
    engageButton.dataset.state = 'engaged';
    status('IN THE ROOM', 'ready');
  }, 'OPENING THE ROOM');
});

const masterFader = byId('master-fader');
const masterOut = byId('master-out');
if (masterFader) masterFader.addEventListener('input', () => {
  const v = audio.setMaster(masterFader.value);
  if (masterOut) masterOut.textContent = String(Math.round(v * 100));
});

// leaving is graceful: the room settles before the page turns, so the return
// never chops the tail (a hard nav would kill the context mid-sound)
const backLink = document.querySelector('.mood-back');
if (backLink) backLink.addEventListener('click', event => {
  if (!audio.nodes) return;                 // nothing sounding — let it navigate at once
  event.preventDefault();
  audio.disengage(0.35);                     // settle the tail, then turn the page
  status('SETTLING · RETURNING TO THE BENCH', 'neutral');
  setTimeout(() => { window.location.href = backLink.href; }, 1300);
});

for (const button of document.querySelectorAll('[data-route]')) {
  button.addEventListener('click', () => {
    const route = button.dataset.route;
    audio.setRoute(route);
    for (const peer of document.querySelectorAll('[data-route]')) {
      const active = peer === button;
      peer.classList.toggle('active', active);
      peer.setAttribute('aria-pressed', String(active));
    }
    status(route === 'ring'
      ? 'RING IT · INPUT THROUGH BODY AND SPACE'
      : 'PLACE IT · INPUT THROUGH SPACE', 'ready', 2600);
  });
}

bedButton.addEventListener('click', async () => {
  await withStatus(async () => {
    await audio.setBed(!audio.bedEnabled);
    renderRoom();
    status(audio.bedEnabled ? 'BED PRESENT' : 'BED SILENT', 'ready', 1800);
  }, 'MOVING THE BED');
});

byId('open-material').addEventListener('click', async () => {
  await withStatus(async () => {
    const picked = await openFileDialog([{ name: 'Audio', extensions: ['wav', 'mp3', 'ogg', 'flac', 'm4a', 'aac'] }]);
    if (!picked.length) { status('NO SOUND CHOSEN'); return; }
    const source = picked[0];
    const bytes = await readBinaryDocument(source);
    const loaded = await audio.loadMaterial(bytes, leafName(source));
    materialName.textContent = `${loaded.name} · ${loaded.duration.toFixed(1)} S`;
    engageButton.textContent = 'LEAVE SOUND';
    engageButton.dataset.state = 'engaged';
    status(`POURED IN · ${loaded.name}`.toUpperCase(), 'ready', 2800);
  }, 'READING FROM DISK');
});

byId('open-live').addEventListener('click', async () => {
  await withStatus(async () => {
    await audio.useLiveInput();
    materialName.textContent = 'LIVE INPUT';
    engageButton.textContent = 'LEAVE SOUND';
    engageButton.dataset.state = 'engaged';
    status('LIVE INPUT IN THE ROOM', 'ready', 2600);
  }, 'ASKING FOR MICROPHONE');
});

byId('stop-material').addEventListener('click', () => {
  audio.stopMaterial();
  materialName.textContent = 'NO INPUT · BED OR SILENCE';
  status('INPUT RELEASED', 'neutral', 1800);
});

byId('open-room').addEventListener('click', async () => {
  await withStatus(async () => {
    const picked = await openFileDialog([{ name: 'SOMA room', extensions: ['room'] }]);
    if (!picked.length) { status('NO ROOM CHOSEN'); return; }
    const room = parseRoom(await readTextDocument(picked[0]));
    await audio.replaceRoom(room);
    renderRoom();
    status(`ENTERED · ${room.name}`, 'ready', 2600);
  }, 'READING THE ROOM');
});

byId('save-room').addEventListener('click', async () => {
  await withStatus(async () => {
    const name = `${audio.room.id}.room`;
    if (isDesktop()) {
      const path = await saveFileDialog(name, [{ name: 'SOMA room', extensions: ['room'] }]);
      if (!path) { status('ROOM NOT FILED'); return; }
      await saveTextDocument({ path, overwrite: true }, serializeRoom(audio.room), { name, type: 'application/x-soma-room' });
    } else {
      await saveTextDocument({ name }, serializeRoom(audio.room), { name, type: 'application/x-soma-room' });
    }
    status(`FILED · ${name}`, 'ready', 2600);
  }, 'FILING THE ROOM');
});

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.floor(rect.width * ratio));
  canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}

// damped visual state — nothing snaps (the physics constitution, §05)
const V_BANDS = 9;
const bandSm = new Float32Array(V_BANDS);
let ampSm = 0;
let coastPhase = 0;

function strokeArc(x, y, r, a0, a1, stroke, lw = 1) {
  if (r <= 0) return;
  context.beginPath();
  context.arc(x, y, r, a0, a1);
  context.strokeStyle = stroke;
  context.lineWidth = lw;
  context.stroke();
}

// The room made visible: the live spectrum drives the FDN's reflections as
// damped rings, the material blooms as phosphor at the focus (dark in silence),
// a copper dome arcs overhead and a wind-driven coast drifts below. Every
// moving quantity traces to the analyser — no faked data (§10.7).
function draw(time) {
  // a hidden tab paints nothing and reads no meter — no work while unseen
  if (document.hidden) { requestAnimationFrame(draw); return; }
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const brightness = audio.handles.brightness ?? 0.5;
  const wind = audio.handles.wind ?? 0.4;
  const energy = audio.meter();
  const spec = audio.spectrum();
  ampSm += (energy - ampSm) * 0.1;                       // damped amplitude

  // a handful of bands from the low/mid spectrum — where a room lives
  for (let i = 0; i < V_BANDS; i++) {
    let v = 0;
    if (spec) {
      const span = spec.length * 0.5;
      const lo = Math.floor((i / V_BANDS) * span);
      const hi = Math.floor(((i + 1) / V_BANDS) * span);
      let s = 0;
      for (let k = lo; k < hi; k++) s += spec[k];
      v = s / Math.max(1, hi - lo) / 255;
    }
    bandSm[i] += (v - bandSm[i]) * 0.12;                 // damped per band
  }

  context.clearRect(0, 0, w, h);
  const cx = w * 0.5;
  const cy = h * 0.58;
  const R = Math.min(w * 0.46, h * 0.62);

  // the copper dome — the great faint arc the room sits beneath
  strokeArc(cx, cy + h * 0.14, R * 1.18, Math.PI, Math.PI * 2,
    `rgba(230,225,211,${0.045 + brightness * 0.05})`, 1);

  // the core — the material made light; silence is dark (the phosphor law)
  const coreR = 8 + ampSm * 120;
  const bloom = context.createRadialGradient(cx, cy, 0, cx, cy, coreR + 60);
  bloom.addColorStop(0, `rgba(226,168,110,${0.06 + ampSm * 0.55})`);
  bloom.addColorStop(0.5, `rgba(198,123,75,${0.03 + ampSm * 0.22})`);
  bloom.addColorStop(1, 'rgba(8,12,14,0)');
  context.fillStyle = bloom;
  context.beginPath();
  context.arc(cx, cy, coreR + 60, 0, 6.2832);
  context.fill();

  // the space — FDN reflections as damped rings, radius and glow from the live
  // spectrum, each fainter as it recedes: the room's decay made visible
  for (let i = 0; i < V_BANDS; i++) {
    const base = R * (0.18 + i * (0.82 / V_BANDS));
    const r = base + bandSm[i] * 30;
    const recede = 1 - i / V_BANDS;
    const glow = (0.035 + bandSm[i] * 0.55) * recede;
    strokeArc(cx, cy, r, Math.PI * 0.9, Math.PI * 2.1,
      `rgba(200,150,96,${glow})`, i === 0 ? 1.4 : 0.8);
  }

  // the coast — a horizon carried by the wind and the lowest band
  coastPhase += 0.0016 + wind * 0.0042;
  const hy = h * 0.82;
  const amp = 2 + wind * 9 + bandSm[0] * 12;
  context.beginPath();
  context.moveTo(0, hy);
  for (let x = 0; x <= w; x += 8)
    context.lineTo(x, hy + Math.sin(x * 0.014 + coastPhase) * amp
                        + Math.sin(x * 0.045 - coastPhase * 1.7) * 2);
  context.strokeStyle = `rgba(150,170,160,${0.09 + wind * 0.16})`;
  context.lineWidth = 1;
  context.stroke();

  requestAnimationFrame(draw);
}

if (!featureEnabled('mood')) {
  document.body.classList.add('feature-disabled');
  status('MOOD IS NOT PRINTED IN THIS BUILD', 'error');
  document.querySelectorAll('button, input').forEach(element => { element.disabled = true; });
} else {
  renderRoom();
  resizeCanvas();
  addEventListener('resize', resizeCanvas);
  requestAnimationFrame(draw);
}

addEventListener('beforeunload', () => { void audio.close(); });
