// The handmade room — a measurement of the SYNTH impulse (buildImpulse). The
// audit found the reverb ~80% too weak: no pre-delay to seat the room, a short
// centre-collapsed tail, no life. This test locks the properties that make the
// room read as a place with depth and movement:
//   1. it is stereo and DECORRELATED across the ears (a wide room, not a centre
//      halo);
//   2. it opens with a PRE-DELAY gap (quiet at the very start), so the room is a
//      space the sound enters, not a skin glued to the source;
//   3. it has a LONG, still-audible tail (the animated body the "woo" rides on).
// buildImpulse only needs sampleRate + createBuffer, so a tiny fake ctx suffices.

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildImpulse } from '../src/engine/chamber.js';
import { AudioEngine, wetGain } from '../src/engine/audio.js';

const SR = 48000;

function fakeCtx(sampleRate = SR) {
  return {
    sampleRate,
    createBuffer(channels, length) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, getChannelData: ch => data[ch] };
    },
  };
}

function rms(arr, from = 0, to = arr.length) {
  let s = 0; for (let i = from; i < to; i++) s += arr[i] * arr[i];
  return Math.sqrt(s / Math.max(1, to - from));
}
function pearson(a, b, from, to) {
  let ma = 0, mb = 0, n = to - from;
  for (let i = from; i < to; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = from; i < to; i++) {
    const xa = a[i] - ma, xb = b[i] - mb;
    num += xa * xb; da += xa * xa; db += xb * xb;
  }
  return num / (Math.sqrt(da * db) || 1);
}

test('applyPerf and setChamber share the equal-power wet-gain law', () => {
  const parameter = () => ({
    value: 0,
    cancelScheduledValues() {},
    setTargetAtTime(value) { this.value = value; },
  });
  const audio = new AudioEngine();
  audio.ctx = { currentTime: 0 };
  audio.nodes = {
    chamberGain: { gain: parameter() },
    dryGain: { gain: parameter() },
    sum: { gain: parameter() },
    echoGain: { gain: parameter() },
    shimmerGain: { gain: parameter() },
    filter: { frequency: parameter() },
    shaper: { curve: null },
  };

  audio.setChamber(0.42);
  const expected = wetGain(0.42);
  assert.ok(Math.abs(audio.nodes.chamberGain.gain.value - expected) < 1e-12);

  audio.nodes.chamberGain.gain.value = -1;
  audio.applyPerf(null);
  assert.ok(Math.abs(audio.nodes.chamberGain.gain.value - expected) < 1e-12,
    'releasing CYCLE restores the same curved wet value');

  audio.applyPerf({
    stutter: false, cutoffMul: 1, echoAdd: 0, chamberAdd: 0,
    shimmerAdd: 0, driveDelta: 0,
  });
  assert.ok(Math.abs(audio.nodes.chamberGain.gain.value - expected) < 1e-12,
    'a neutral CYCLE step keeps the equal-power value');
});

test('the room is stereo and long enough to be a place', () => {
  const buf = buildImpulse(fakeCtx());
  assert.equal(buf.numberOfChannels, 2, 'the room must be stereo');
  // a real room, not a slap: at least ~4.5 s of impulse
  assert.ok(buf.length >= 4.5 * SR, `impulse too short: ${(buf.length / SR).toFixed(2)} s (want ≥ 4.5 s)`);
});

test('the two ears are decorrelated — a wide room, not a centre halo', () => {
  const buf = buildImpulse(fakeCtx());
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  // over the diffuse tail the walls must be independent
  const corr = Math.abs(pearson(L, R, Math.floor(0.2 * SR), Math.floor(2.0 * SR)));
  assert.ok(corr < 0.3, `channels too correlated (${corr.toFixed(3)}): the room would collapse to the centre`);
});

test('a pre-delay gap seats the room — quiet at the very onset', () => {
  const buf = buildImpulse(fakeCtx());
  const L = buf.getChannelData(0);
  const onset = rms(L, 0, Math.floor(0.008 * SR));     // first 8 ms — inside the pre-delay
  const body = rms(L, Math.floor(0.05 * SR), Math.floor(0.30 * SR)); // the early room
  assert.ok(onset < body * 0.4,
    `no pre-delay gap: onset RMS ${onset.toExponential(2)} vs body ${body.toExponential(2)}`);
});

test('the tail is long and still alive near the end (the animated body)', () => {
  const buf = buildImpulse(fakeCtx());
  const L = buf.getChannelData(0);
  const tail = rms(L, Math.floor(3.5 * SR), Math.floor(4.5 * SR));
  const body = rms(L, Math.floor(0.05 * SR), Math.floor(0.30 * SR));
  assert.ok(tail > 0, 'the tail has died — no sustain');
  // audible but far below the body — a long decay, not a drone
  assert.ok(tail < body, 'the tail is not decaying');
  assert.ok(tail > body * 1e-4, `the tail vanishes too fast: ${tail.toExponential(2)} vs body ${body.toExponential(2)}`);
});
