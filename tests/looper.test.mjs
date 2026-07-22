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
    gain: { value: 0, setTargetAtTime(v) { this.value = v; } },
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
    return {
      numberOfChannels: chans, length, sampleRate: sr,
      duration: length / sr, getChannelData: c => data[c],
    };
  }
}

// build an engine wired to the mock, bypassing the heavy real _build()
function rig() {
  const audio = new AudioEngine();
  const ctx = new MockCtx();
  audio.ctx = ctx;
  // the graph as _build() wires it: the live signal collects on liveBus, frozen
  // playback returns on freezeBus, and BOTH rejoin at master (so OUTPUT, the
  // global engage/standby gain and the limiter govern live and frozen alike)
  const master = mkNode('master', ctx.edges);
  const liveBus = mkNode('liveBus', ctx.edges);
  const freezeBus = mkNode('freezeBus', ctx.edges);
  liveBus.connect(master);
  freezeBus.connect(master);
  audio.nodes = { limiter: mkNode('limiter', ctx.edges), master, liveBus, freezeBus };
  return { audio, ctx, master, liveBus, freezeBus };
}

// feed one block of PCM through a capture's ScriptProcessor
function pump(proc, frames = 4096, chans = 2, fill = 0.3) {
  const chan = Array.from({ length: chans }, () => Float32Array.from({ length: frames }, () => fill));
  proc.onaudioprocess({ inputBuffer: { getChannelData: c => chan[c] } });
}

test('arm starts a capture that taps the LIVE bus; nothing is banked yet', () => {
  const { audio, ctx, liveBus } = rig();
  assert.equal(audio.looperRecording, false);
  assert.equal(audio.looperCount, 0);
  audio.looperArm();
  assert.equal(audio.looperRecording, true);
  assert.equal(audio.looperCount, 0);
  const proc = ctx.scripts[0];
  assert.ok(ctx.edges.some(([a, b]) => a === liveBus && b === proc),
    'the capture taps liveBus — the live signal only');
});

test('a banked take returns on freezeBus and rejoins the master path', () => {
  const { audio, ctx, freezeBus, master, liveBus } = rig();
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
  assert.ok(gain.connections.includes(freezeBus),
    'the loop returns on freezeBus, never straight to the destination');
  assert.ok(!gain.connections.includes(ctx.destination),
    'the loop does NOT bypass the master path');
  assert.ok(freezeBus.connections.includes(master),
    'freezeBus rejoins master, so OUTPUT/mute/limiting govern frozen layers too');
  assert.ok(!gain.connections.includes(liveBus),
    'frozen playback never re-enters the capture tap');
});

test('layers are independent — a fresh capture never taps the running loops', () => {
  const { audio, ctx } = rig();
  audio.looperArm();
  pump(ctx.scripts[0]);
  audio.looperArm();               // bank layer 1
  const loop1 = ctx.sources[0];

  audio.looperArm();               // start capturing layer 2
  const proc2 = ctx.scripts[1];
  assert.ok(ctx.edges.some(([a, b]) => a === audio.nodes.liveBus && b === proc2),
    'the second capture taps liveBus');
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

test('undo releases only the most recent layer', () => {
  const { audio, ctx } = rig();
  audio.looperArm(); pump(ctx.scripts[0]); audio.looperArm(); // layer 1
  audio.looperArm(); pump(ctx.scripts[1]); audio.looperArm(); // layer 2
  assert.equal(audio.looperCount, 2);

  const [first, second] = ctx.sources;
  assert.equal(audio.looperUndo(), 1, 'one layer remains');
  assert.equal(second.stopped, true, 'the newest layer is released');
  assert.ok(!first.stopped, 'the earlier layer keeps running');

  assert.equal(audio.looperUndo(), 0);
  assert.equal(audio.looperUndo(), 0, 'undo on an empty stack is harmless');
});

test('FREEZE LEVEL is one global level, clamped', () => {
  const { audio, freezeBus } = rig();
  assert.equal(audio.setFreezeLevel(0.5), 0.5);
  assert.equal(freezeBus.gain.value, 0.5, 'the whole freeze bus moves at once');
  assert.equal(audio.setFreezeLevel(-1), 0, 'clamped at silence');
  assert.equal(audio.setFreezeLevel(9), 1.5, 'clamped at the ceiling');
});

test('layers report duration and phase for the CAPTURE block', () => {
  const { audio, ctx } = rig();
  audio.looperArm(); pump(ctx.scripts[0]); audio.looperArm();
  const [layer] = audio.looperLayers();
  assert.equal(layer.duration, 4096 / ctx.sampleRate, 'its own captured length');
  assert.equal(layer.phase, 0, 'at the head of its cycle');

  ctx.currentTime += layer.duration / 2;       // halfway round
  assert.ok(Math.abs(audio.looperLayers()[0].phase - 0.5) < 1e-9, 'phase advances');
  ctx.currentTime += layer.duration / 2;       // full cycle
  assert.ok(audio.looperLayers()[0].phase < 1e-9, 'phase wraps');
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
