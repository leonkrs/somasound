import { featureEnabled } from './features.js';
import { MoodAudio } from './engine/mood-audio.js';
import specimen from './lenses/specimen.js';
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

// ---- MOOD's lens IS the SPECIMEN — the forged harmonic sphere (L.08) ----
// The room is a place, and its window holds the impossible object turning: a
// spherical-harmonic body forged in Blender, ivory wireframe, amber phosphor,
// squash-and-stretch physics. It is driven here by the ROOM's own sound -- the
// live spectrum becomes the voices that ripple the body, the meter its
// amplitude -- so the instrument's own creature breathes to whatever the room
// holds. No new visual invented; the same one the bench observes (Manifesto 06).
specimen._form = 1;                       // FORM I . TURNTABLE -- the turning sphere

// the room's spectrum, read as SPECIMEN voices: fixed musical rates carry the
// jelly waves, the live bands decide which sing and how loud (never faked)
const PSEUDO_FREQS = [92, 148, 232, 352];
const voiceSm = new Float32Array(PSEUDO_FREQS.length);
let lastT = 0;
let breathPhase = 0;

function draw(now) {
  // a hidden tab paints nothing and reads no meter -- no work while unseen
  if (document.hidden) { requestAnimationFrame(draw); return; }
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const t = now / 1000;
  const dt = Math.min(0.05, lastT ? t - lastT : 0.016);
  lastT = t;

  const amp = audio.meter();
  const spec = audio.spectrum();
  for (let i = 0; i < PSEUDO_FREQS.length; i++) {
    let v = 0;
    if (spec) {
      const span = spec.length * 0.5;
      const lo = Math.floor((i / PSEUDO_FREQS.length) * span);
      const hi = Math.floor(((i + 1) / PSEUDO_FREQS.length) * span);
      let sum = 0;
      for (let k = lo; k < hi; k++) sum += spec[k];
      v = sum / Math.max(1, hi - lo) / 255;
    }
    voiceSm[i] += (v - voiceSm[i]) * 0.14;
  }
  breathPhase += dt * 0.16;                          // a slow, patient respiration
  const brightness = audio.handles.brightness ?? 0.5;

  const voices = PSEUDO_FREQS.map((f, i) => ({
    on: voiceSm[i] > 0.02 || amp > 0.03,
    freq: f * (0.82 + brightness * 0.5),             // COPPER LIGHT tilts the register
    level: 0.18 + voiceSm[i] * 0.9,
  }));

  specimen.render(context, w, h, {
    t, dt, amp,
    breath: { value: 0.5 + 0.5 * Math.sin(breathPhase) },
    voices,
    engaged: audio.engaged,
    pokes: [],
  });

  requestAnimationFrame(draw);
}

// press 8, as on the bench, to alternate FORM I (turntable) / FORM II (metamorph)
addEventListener('keydown', event => { if (event.key === '8') specimen.alternate(); });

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
