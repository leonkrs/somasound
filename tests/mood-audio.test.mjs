// MoodAudio graph guarantees that a pure room-spec test cannot reach: the live
// signal path, engage lifecycle, and safety limiter. Node has no Web Audio, so
// a compact mock AudioContext stands in — enough to build the graph and observe
// the parameters and the getUserMedia constraints the engine actually requests.

import test from 'node:test';
import assert from 'node:assert/strict';

import { MoodAudio } from '../src/engine/mood-audio.js';
import { COPPER_COAST } from '../src/engine/room.js';

// ---- a minimal Web Audio mock ----
function mockParam() {
  return { value: 0, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {} };
}
function mockNode() {
  return new Proxy({}, {
    get(target, prop) {
      if (typeof prop === 'symbol') return undefined;
      if (prop in target) return target[prop];
      if (prop === 'connect') return dest => dest;          // chainable
      if (['disconnect', 'start', 'stop'].includes(prop)) return () => {};
      target[prop] = mockParam();                            // any AudioParam
      return target[prop];
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
}
class MockCtx {
  constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.destination = mockNode(); }
  createGain() { return mockNode(); }
  createAnalyser() { const n = mockNode(); n.fftSize = 1024; return n; }
  createDynamicsCompressor() { return mockNode(); }
  createBiquadFilter() { return mockNode(); }
  createDelay() { return mockNode(); }
  createStereoPanner() { return mockNode(); }
  createOscillator() { return mockNode(); }
  createBufferSource() { return mockNode(); }
  createMediaStreamSource() { return mockNode(); }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
  async decodeAudioData() { return { duration: 1, numberOfChannels: 2 }; }
}

function withAudioEnv({ fetchImpl, getUserMedia } = {}) {
  const saved = {
    AudioContext: Object.getOwnPropertyDescriptor(globalThis, 'AudioContext'),
    fetch: Object.getOwnPropertyDescriptor(globalThis, 'fetch'),
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
  };
  Object.defineProperty(globalThis, 'AudioContext', { value: MockCtx, configurable: true, writable: true });
  if (fetchImpl) Object.defineProperty(globalThis, 'fetch', { value: fetchImpl, configurable: true, writable: true });
  if (getUserMedia) Object.defineProperty(globalThis, 'navigator',
    { value: { mediaDevices: { getUserMedia } }, configurable: true, writable: true });
  return () => {
    for (const [key, desc] of Object.entries(saved)) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  };
}

test('MOOD live input refuses the browser voice-DSP (music, not a phone call)', async () => {
  let captured = null;
  const restore = withAudioEnv({
    fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    getUserMedia: async constraints => { captured = constraints; return { getTracks: () => [] }; },
  });
  const audio = new MoodAudio(COPPER_COAST);
  try {
    await audio.useLiveInput();
    assert.equal(captured.audio.echoCancellation, false, 'echo cancellation must be off');
    assert.equal(captured.audio.noiseSuppression, false, 'noise suppression must be off');
    assert.equal(captured.audio.autoGainControl, false, 'auto gain must be off');
    assert.equal(captured.audio.channelCount, 2, 'stereo capture');
  } finally {
    await audio.close();
    restore();
  }
});

test('a failed bed load does not strand the room — engage still succeeds', async () => {
  const restore = withAudioEnv({ fetchImpl: async () => { throw new Error('offline'); } });
  const audio = new MoodAudio(COPPER_COAST);
  try {
    await audio.engage();                       // must resolve despite the bed fetch throwing
    assert.equal(audio.engaged, true, 'the room is engaged');
    assert.ok(audio.nodes, 'the graph is intact, not torn down');
    assert.match(audio.bedError || '', /offline|bed/i, 'the bed failure is recorded, not thrown');
  } finally {
    await audio.close();
    restore();
  }
});

test('the master chain ends in a true safety limiter (ceiling under 0 dBFS)', async () => {
  const restore = withAudioEnv({ fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
  const audio = new MoodAudio(COPPER_COAST);
  try {
    await audio.engage();
    const lim = audio.nodes.limiter;
    assert.ok(lim.threshold.value <= -1, `limiter ceiling too high: ${lim.threshold.value} dB`);
    assert.ok(lim.ratio.value >= 20, `limiter ratio too soft: ${lim.ratio.value}:1`);
    assert.ok(lim.attack.value <= 0.003, 'limiter attack must be fast');
  } finally {
    await audio.close();
    restore();
  }
});
