import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioInputController, INPUT_DEVICE_KEY } from '../src/audio-input.js';

function storage() {
  const map = new Map();
  return {
    getItem: key => map.get(key) || null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}

function buffer() {
  const channels = [Float32Array.from([0, 0.25, -0.25]), Float32Array.from([0, 0.5, -0.5])];
  return {
    numberOfChannels: 2, sampleRate: 48000, length: 3,
    getChannelData: channel => channels[channel],
  };
}

function audioDouble() {
  const calls = [];
  let tape = false;
  return {
    calls, inputLevel: 0.6, inputOpen: false,
    get taping() { return tape; },
    setInputLevel(value) { this.inputLevel = value; calls.push(['level', value]); },
    async openInput(deviceId) { this.inputOpen = true; calls.push(['open', deviceId]); },
    closeInput() { this.inputOpen = false; calls.push(['close']); },
    async listInputDevices() {
      return [{ kind: 'audioinput', deviceId: 'mic-a', label: 'Studio Mic' }];
    },
    startTape() { tape = true; calls.push(['record']); return true; },
    stopTape() { tape = false; calls.push(['stop']); return buffer(); },
  };
}

test('input permission and device enumeration start only after ARM', async () => {
  const audio = audioDouble();
  const ctl = new AudioInputController(audio, { storage: storage(), mediaDevices: {} });
  assert.equal(audio.calls.length, 0);
  await ctl.arm();
  assert.deepEqual(audio.calls[0], ['level', 0]);
  assert.deepEqual(audio.calls[1], ['open', undefined]);
  assert.equal(ctl.armed, true);
  assert.equal(ctl.monitoring, false);
  assert.equal(ctl.devices[0].label, 'Studio Mic');
  assert.equal(audio.inputLevel, 0.6, 'saved monitor level is retained while gain remains off');
});

test('selected device persists and reopens without duplicate streams', async () => {
  const saved = storage();
  const audio = audioDouble();
  const ctl = new AudioInputController(audio, { storage: saved, mediaDevices: {} });
  await ctl.selectDevice('mic-a');
  assert.equal(saved.getItem(INPUT_DEVICE_KEY), 'mic-a');
  await ctl.arm();
  await ctl.arm();
  assert.equal(audio.calls.filter(call => call[0] === 'open').length, 1);
  assert.deepEqual(audio.calls.find(call => call[0] === 'open'), ['open', 'mic-a']);
});

test('monitoring is explicit and disarm releases every input track', async () => {
  const audio = audioDouble();
  const ctl = new AudioInputController(audio, { storage: storage(), mediaDevices: {} });
  await ctl.arm();
  ctl.toggleMonitor();
  assert.equal(ctl.monitoring, true);
  assert.equal(audio.calls.at(-1)[1], 0.6);
  ctl.toggleMonitor();
  assert.equal(ctl.monitoring, false);
  assert.equal(audio.calls.at(-1)[1], 0);
  ctl.disarm();
  assert.equal(audio.inputOpen, false);
  assert.ok(audio.calls.some(call => call[0] === 'close'));
});

test('processed recording stays PCM WAV and releases recorder buffers', async () => {
  const audio = audioDouble();
  let delivered = null;
  const ctl = new AudioInputController(audio, {
    storage: storage(), mediaDevices: {},
    now: () => new Date('2026-07-18T12:34:56.000Z'),
    deliver: async (bytes, name) => {
      delivered = { bytes, name };
      return { name, path: 'C:/SOMA/Recordings/' + name, renamed: false };
    },
  });
  await ctl.arm();
  ctl.record();
  const saved = await ctl.stop();
  assert.equal(ctl.recording, false);
  assert.equal(audio.taping, false);
  assert.equal(delivered.name, 'somatone-input-2026-07-18T12-34-56.wav');
  assert.equal(String.fromCharCode(...delivered.bytes.slice(0, 4)), 'RIFF');
  assert.equal(saved.renamed, false);
});

test('device removal and teardown move to a released idle state', async () => {
  let changed;
  const mediaDevices = {
    addEventListener: (_name, callback) => { changed = callback; },
    removeEventListener: () => {},
  };
  const audio = audioDouble();
  const ctl = new AudioInputController(audio, { storage: storage(), mediaDevices });
  await ctl.selectDevice('mic-a');
  await ctl.arm();
  audio.listInputDevices = async () => [];
  await changed();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(ctl.armed, false);
  assert.equal(ctl.error, 'selected-device-removed');
  ctl.teardown();
  assert.equal(audio.inputOpen, false);
});

test('repeated processed record and stop cycles leave no active tape state', async () => {
  const audio = audioDouble();
  let deliveries = 0;
  const ctl = new AudioInputController(audio, {
    storage: storage(), mediaDevices: {},
    deliver: async (_bytes, name) => {
      deliveries++;
      return { name, path: name, renamed: false };
    },
  });
  await ctl.arm();
  for (let cycle = 0; cycle < 20; cycle++) {
    ctl.record();
    await ctl.stop();
    assert.equal(audio.taping, false);
    assert.equal(ctl.recording, false);
  }
  assert.equal(deliveries, 20);
  assert.equal(audio.calls.filter(call => call[0] === 'record').length, 20);
  assert.equal(audio.calls.filter(call => call[0] === 'stop').length, 20);
});
