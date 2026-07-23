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
    start(when, offset = 0) {
      node.started = true; node.startedAt = when; node.offset = offset;
    },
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
    n.loop = false; n.buffer = null; n.playbackRate = { value: 1 };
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
  const playGain = mkNode('playGain', ctx.edges);
  const fieldGate = mkNode('fieldGate', ctx.edges);
  const shimmerGate = mkNode('shimmerGate', ctx.edges);
  liveBus.connect(master);
  freezeBus.connect(master);
  audio.nodes = {
    limiter: mkNode('limiter', ctx.edges), master, liveBus, freezeBus,
    playGain, fieldGate, shimmerGate,
  };
  return { audio, ctx, master, liveBus, freezeBus, playGain, fieldGate };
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

// advance the mock clock in real block-sized steps, feeding PCM as it goes —
// a locked capture closes itself from inside onaudioprocess when its window ends
function pumpFor(ctx, proc, seconds) {
  const blockSec = 4096 / ctx.sampleRate;
  for (let t = 0; t < seconds; t += blockSec) {
    ctx.currentTime += blockSec;
    if (!proc.onaudioprocess) break;   // it closed itself
    pump(proc);
  }
}

test('LOCK arms for the next bar line and closes on one — never rounds after', () => {
  const { audio, ctx } = rig();
  audio.setFreezeMode('lock', 1);        // a one-second bar
  ctx.currentTime = 0;
  audio.looperArm();
  const rec = ctx.scripts[0];
  assert.equal(audio.freezeArmed, true, 'armed — the take has not begun yet');

  pumpFor(ctx, rec, 1.5);                // through the count-in bar, into the take
  assert.equal(audio.looperCount, 0, 'still capturing');
  audio.looperArm();                     // ask to stop
  assert.equal(audio.freezePendingStop, true, 'stop is requested, not immediate');
  assert.equal(audio.looperCount, 0, 'the press did not end it');

  pumpFor(ctx, rec, 0.8);                // cross the bar line at t=2
  assert.equal(audio.looperCount, 1, 'the take closed itself on the bar line');
  const [layer] = audio.looperLayers();
  assert.ok(Math.abs(layer.duration - 1) < 0.01, `exactly one bar (got ${layer.duration})`);
  assert.equal(audio.freezeCycleBars, 1, 'the first locked layer set the cycle');
});

test('later locked layers take exactly one cycle and share its phase', () => {
  const { audio, ctx } = rig();
  audio.setFreezeMode('lock', 1);
  ctx.currentTime = 0;
  audio.looperArm();
  pumpFor(ctx, ctx.scripts[0], 1.5);
  audio.looperArm();
  pumpFor(ctx, ctx.scripts[0], 0.8);
  assert.equal(audio.looperCount, 1);

  audio.looperArm();                     // a second locked layer
  const rec2 = ctx.scripts[1];
  assert.equal(audio.freezePendingStop, true, 'its window is known in advance');
  pumpFor(ctx, rec2, 3);
  assert.equal(audio.looperCount, 2);
  const ls = audio.looperLayers();
  assert.ok(Math.abs(ls[1].duration - ls[0].duration) < 0.01, 'the same cycle length');
  // it begins on a cycle boundary, so the layers stay in phase
  const src2 = ctx.sources[1];
  const k = (src2.startedAt - 1) / 1;     // cycleOrigin = 1, cycleLen = 1
  assert.ok(Math.abs(k - Math.round(k)) < 1e-9, 'starts on a whole cycle boundary');
});

test('LOCK without a defined bar falls back to FREE', () => {
  const { audio, ctx } = rig();
  audio.setFreezeMode('lock');           // no bar length available
  audio.looperArm();
  assert.equal(audio.freezeArmed, false, 'no count-in — it behaves as FREE');
  pump(ctx.scripts[0]);
  assert.equal(audio.looperArm(), 1, 'and banks immediately on the second press');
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

test('LOOP PLAYED taps only PLAYED and banks exactly four bars', () => {
  const { audio, ctx, playGain, liveBus } = rig();
  const bar = 0.1;
  assert.equal(audio.looperArmPlayed(bar, 4, 0.05), true);
  const proc = ctx.scripts[0];
  assert.equal(audio.looperCaptureSource, 'played');
  assert.ok(ctx.edges.some(([from, to]) => from === playGain && to === proc));
  assert.ok(!ctx.edges.some(([from, to]) => from === liveBus && to === proc),
    'the Field/live mix is not part of LOOP PLAYED');
  pumpFor(ctx, proc, 0.6);
  assert.equal(audio.looperCount, 1);
  const layer = audio.looperLayers()[0];
  assert.ok(Math.abs(layer.duration - bar * 4) < 1 / ctx.sampleRate,
    'the kept buffer is exactly four bars');
  assert.equal(audio._loops[0].source, 'played');
  assert.equal(audio._loops[0].bars, 4);
});

test('LOOP PLAYED banks exactly eight bars from its declared boundary', () => {
  const { audio, ctx } = rig();
  const bar = 0.08;
  assert.equal(audio.looperArmPlayed(bar, 8, 0.03), true);
  pumpFor(ctx, ctx.scripts[0], 0.8);
  assert.equal(audio.looperCount, 1);
  assert.ok(Math.abs(audio.looperLayers()[0].duration - bar * 8) < 1 / ctx.sampleRate);
  assert.equal(audio._loops[0].startedAt, 0.03 + bar * 8,
    'phase origin is the exact end bar boundary');
});

test('OVER hears live and frozen while FROZEN ONLY restores live only for capture', () => {
  const { audio, ctx, liveBus } = rig();
  audio.looperArm(); pump(ctx.scripts[0]); audio.looperArm();
  assert.equal(audio.setFreezeMonitor('over'), 'over');
  assert.equal(liveBus.gain.value, 1, 'OVER leaves live monitoring open');

  assert.equal(audio.setFreezeMonitor('frozen'), 'frozen');
  assert.equal(liveBus.gain.value, 0, 'after banking, only frozen layers remain');

  audio.looperArm();
  assert.equal(liveBus.gain.value, 1, 'the capture source is audible while recording');
  pump(ctx.scripts[1]);
  audio.looperArm();
  assert.equal(liveBus.gain.value, 0, 'banking returns to frozen-only listening');

  audio.looperUndo();
  assert.equal(liveBus.gain.value, 0, 'one frozen layer still holds frozen-only');
  audio.looperUndo();
  assert.equal(liveBus.gain.value, 1, 'with no frozen layer, live is available again');
});

test('FROZEN ONLY monitors only PLAYED during a PLAYED capture', () => {
  const { audio, ctx, fieldGate, liveBus } = rig();
  audio.playMode = 'field';
  audio.looperArm(); pump(ctx.scripts[0]); audio.looperArm();
  audio.setFreezeMonitor('frozen');
  assert.equal(liveBus.gain.value, 0);
  audio.looperArmPlayed(0.1, 4, 0.05);
  assert.equal(liveBus.gain.value, 1, 'selected source is monitored');
  assert.equal(fieldGate.gain.value, 0, 'background Field stays out of the monitor');
});

test('TAPE PITCH / SPEED moves every layer together and preserves phase/count', () => {
  const { audio, ctx } = rig();
  audio.looperArm(); pump(ctx.scripts[0]); audio.looperArm();
  audio.looperArm(); pump(ctx.scripts[1]); audio.looperArm();
  assert.equal(audio.looperCount, 2);
  const neutralDuration = audio.looperLayers()[0].duration;
  ctx.currentTime += neutralDuration / 2;
  const result = audio.setFreezeTapeSemitones(12);
  assert.equal(result.ok, true);
  assert.equal(audio.freezeTapeRate, 2);
  assert.equal(audio.looperCount, 2);
  assert.ok(audio._loops.every(layer => layer.rate === 2));
  assert.ok(audio._loops.every(layer => layer.src.playbackRate.value === 2));
  assert.ok(Math.abs(audio.looperLayers()[0].duration - neutralDuration / 2) < 1e-12,
    'tape-up shortens duration as it raises pitch');
  assert.ok(Math.abs(audio.looperLayers()[0].phase - 0.5) < 1e-9,
    'the restart keeps the layer at the same phase');
});

test('TAPE PITCH / SPEED is guarded in LOCK and entering LOCK restores neutral time', () => {
  const { audio, ctx } = rig();
  audio.looperArm(); pump(ctx.scripts[0]); audio.looperArm();
  assert.equal(audio.setFreezeTapeSemitones(-7).ok, true);
  audio.setFreezeMode('lock', 1);
  assert.equal(audio.freezeTapeSemitones, 0, 'LOCK restores neutral speed');
  const refused = audio.setFreezeTapeSemitones(5);
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /AVAILABLE IN FREE/);
  assert.equal(audio.freezeTapeSemitones, 0);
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
