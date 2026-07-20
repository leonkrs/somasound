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
    statusEl.textContent = audio.engaged ? 'IN THE ROOM' : 'SILENCE ? ENGAGE TO ENTER';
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
  bedButton.textContent = audio.bedEnabled ? 'BED ? PRESENT' : 'BED ? SILENT';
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
    status('SILENCE ? ROOM HELD', 'neutral');
    return;
  }
  await withStatus(async () => {
    await audio.engage();
    engageButton.textContent = 'LEAVE SOUND';
    engageButton.dataset.state = 'engaged';
    status('IN THE ROOM', 'ready');
  }, 'OPENING THE ROOM');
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
      ? 'RING IT ? INPUT THROUGH BODY AND SPACE'
      : 'PLACE IT ? INPUT THROUGH SPACE', 'ready', 2600);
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
    materialName.textContent = `${loaded.name} ? ${loaded.duration.toFixed(1)} S`;
    engageButton.textContent = 'LEAVE SOUND';
    engageButton.dataset.state = 'engaged';
    status(`POURED IN ? ${loaded.name}`.toUpperCase(), 'ready', 2800);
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
  materialName.textContent = 'NO INPUT ? BED OR SILENCE';
  status('INPUT RELEASED', 'neutral', 1800);
});

byId('open-room').addEventListener('click', async () => {
  await withStatus(async () => {
    const picked = await openFileDialog([{ name: 'SOMA room', extensions: ['room'] }]);
    if (!picked.length) { status('NO ROOM CHOSEN'); return; }
    const room = parseRoom(await readTextDocument(picked[0]));
    await audio.replaceRoom(room);
    renderRoom();
    status(`ENTERED ? ${room.name}`, 'ready', 2600);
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
    status(`FILED ? ${name}`, 'ready', 2600);
  }, 'FILING THE ROOM');
});

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.floor(rect.width * ratio));
  canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function draw(time) {
  // a hidden tab paints nothing and reads no meter — no work while unseen
  if (document.hidden) { requestAnimationFrame(draw); return; }
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const brightness = audio.handles.brightness ?? 0.5;
  const wind = audio.handles.wind ?? 0.4;
  const energy = audio.meter();
  context.clearRect(0, 0, width, height);
  const glow = context.createRadialGradient(width * 0.5, height * 0.44, 0, width * 0.5, height * 0.48, width * 0.58);
  glow.addColorStop(0, `rgba(189, 111, 58, ${0.12 + brightness * 0.16 + energy * 0.16})`);
  glow.addColorStop(0.48, `rgba(61, 77, 71, ${0.10 + energy * 0.08})`);
  glow.addColorStop(1, 'rgba(8, 12, 14, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
  context.save();
  context.translate(width / 2, height * 0.57);
  const sway = Math.sin(time * 0.00029) * wind * 18;
  for (let index = 0; index < 7; index++) {
    const spread = 0.22 + index * 0.105;
    context.beginPath();
    context.ellipse(sway * (index / 7), -index * 4, width * spread, height * (0.12 + index * 0.055), 0, Math.PI, Math.PI * 2);
    context.strokeStyle = `rgba(205, ${116 + index * 8}, 72, ${0.08 + (7 - index) * 0.035 + energy * 0.12})`;
    context.lineWidth = index === 0 ? 1.5 : 0.75;
    context.stroke();
  }
  context.restore();
  const horizon = height * 0.72;
  context.beginPath();
  context.moveTo(0, horizon);
  for (let x = 0; x <= width; x += 12) {
    const y = horizon + Math.sin(x * 0.018 + time * 0.00018) * (2 + wind * 7) + Math.sin(x * 0.051) * 2;
    context.lineTo(x, y);
  }
  context.strokeStyle = `rgba(154, 174, 164, ${0.12 + wind * 0.2})`;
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
