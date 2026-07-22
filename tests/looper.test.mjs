// The LOOPER: stack live takes as independent layers. Node has no Web Audio, so
// a compact mock context stands in — enough to run the REAL AudioEngine looper
// methods and observe the graph they build. The key guarantees under test:
//   1. arm toggles between capturing and idle;
//   2. banking a non-empty capture yields a looping BufferSource that plays
//      DIRECT to ctx.destination (bypassing the limiter/analyser on purpose);
//   3. layers are independent — a fresh capture taps only the limiter, never
//      the loops already running (so they aren't cumulatively re-recorded);
//   4. an empty capture banks nothing; clear stops every layer.

import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../src/engine/audio.js';

// a node that remembers what it connected to, so routing can be asserted
function mkNode(kind, edges) {
  const node = {
    kind,
    gain: { value: 0 },
    connections: [],
    connect(dest) { node.connections.push(dest); edges.push([node, dest]); return dest; },
    disconnect() { node.connections = []; },
    start() { node.started = true; },
    stop() { node.stopped = true; },
  };
  return node;
}

class MockCtx {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 48000;
    this.edges = [];
    this.scripts = [];   // every ScriptProcessor made, so a test can pump PCM
    this.sources = [];   // every BufferSource made (the banked loops)
    this.destination = mkNode('destination', this.edges);
  }
  createScriptProcessor() {
    const n = mkNode('script', this.edges);
    n.onaudioprocess = null;
    this.scripts.push(n);
    return n;
  }
  createGain() { return mkNode('gain', this.edges); }
  createBufferSource() {
    const n = mkNode('bufferSource', this.edges);
    n.loop = false; n.buffer = null;
    this.sources.push(n);
    return n;
  }
  createBuffer(chans, length, sr) {
    const data = Array.from({ length: chans }, () => new Float32Array(length));
    return { numberOfChannels: chans, length, sampleRate: sr, getChannelData: c => data[c] };
  }
}

// build an engine wired to the mock, bypassing the heavy real _build()
function rig() {
  const audio = new AudioEngine();
  const ctx = new MockCtx();
  audio.ctx = ctx;
  audio.nodes = { limiter: mkNode('limiter', ctx.edges) };
  return { audio, ctx };
}

// feed one block of PCM through a capture's ScriptProcessor
function pump(proc, frames = 4096, chans = 2, fill = 0.3) {
  const chan = Array.from({ length: chans }, () => Float32Array.from({ length: frames }, () => fill));
  proc.onaudioprocess({ inputBuffer: { getChannelData: c => chan[c] } });
}

test('arm starts a capture that taps the limiter; nothing is banked yet', () => {
  const { audio, ctx } = rig();
  assert.equal(audio.looperRecording, false);
  assert.equal(audio.looperCount, 0);
  audio.looperArm();
  assert.equal(audio.looperRecording, true);
  assert.equal(audio.looperCount, 0);
  const proc = ctx.scripts[0];
  assert.ok(ctx.edges.some(([a, b]) => a === audio.nodes.limiter && b === proc),
    'the capture taps the limiter output');
});

test('banking a captured take yields a looping source straight to destination', () => {
  const { audio, ctx } = rig();
  audio.looperArm();
  const proc = ctx.scripts[0];
  pump(proc); pump(proc);
  const count = audio.looperArm();
  assert.equal(count, 1);
  assert.equal(audio.looperRecording, false);
  assert.equal(audio.looperCount, 1);

  const src = ctx.sources[0];
  assert.equal(src.loop, true, 'the loop repeats');
  assert.equal(src.started, true, 'the loop is playing');
  const gain = src.connections[0];
  assert.equal(gain.kind, 'gain');
  assert.ok(gain.connections.includes(ctx.destination),
    'the loop routes DIRECT to ctx.destination');
  assert.ok(!gain.connections.includes(audio.nodes.limiter),
    'the loop bypasses the limiter — it never feeds back into the take');
});

test('layers are independent — a fresh capture never taps the running loops', () => {
  const { audio, ctx } = rig();
  audio.looperArm();
  pump(ctx.scripts[0]);
  audio.looperArm();               // bank layer 1
  const loop1 = ctx.sources[0];

  audio.looperArm();               // start capturing layer 2
  const proc2 = ctx.scripts[1];
  assert.ok(ctx.edges.some(([a, b]) => a === audio.nodes.limiter && b === proc2),
    'the second capture taps the limiter');
  assert.ok(!loop1.connections.includes(proc2),
    'the running loop is NOT re-recorded into the new capture');
  pump(proc2);
  assert.equal(audio.looperArm(), 2, 'a second independent layer banks');
});

test('an empty capture banks nothing', () => {
  const { audio } = rig();
  audio.looperArm();               // start
  const count = audio.looperArm(); // bank with no PCM pumped
  assert.equal(count, 0);
  assert.equal(audio.looperCount, 0);
  assert.equal(audio.looperRecording, false);
});

test('clear stops every layer and abandons any capture in progress', () => {
  const { audio, ctx } = rig();
  audio.looperArm(); pump(ctx.scripts[0]); audio.looperArm(); // layer 1
  audio.looperArm(); pump(ctx.scripts[1]); audio.looperArm(); // layer 2
  assert.equal(audio.looperCount, 2);
  audio.looperArm();               // a third capture, mid-record
  assert.equal(audio.looperRecording, true);

  audio.looperClear();
  assert.equal(audio.looperCount, 0);
  assert.equal(audio.looperRecording, false);
  assert.ok(ctx.sources.every(s => s.stopped), 'every banked source is stopped');
});
