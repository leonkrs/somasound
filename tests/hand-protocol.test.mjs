import test from 'node:test';
import assert from 'node:assert/strict';
import { HandProtocol, inferMudra } from '../src/engine/hand-protocol.js';

function audioDouble() {
  const calls = [];
  const audio = {
    calls,
    voices: [
      { freq: 110, level: 0.5 },
      { freq: 165, level: 0.2 },
      { freq: 220, level: 0.14 },
    ],
  };
  for (const name of [
    'setCutoff', 'setResonance', 'setDrive', 'setChamber', 'setEcho',
    'setSuiteSpread', 'setBeatMode', 'setBeat', 'setVoice', 'setSculpt',
  ]) {
    audio[name] = (...args) => calls.push([name, ...args]);
  }
  return audio;
}

function hand({ x = 0.5, y = 0.5, pinch = 0, openness = 1.2 } = {}) {
  return { m: { sx: x, py: y, pinch, openness }, ext: [0.8, 1.2, 1.2, 1.2, 1.2] };
}

test('uncertain pinch previews without changing audio', () => {
  const audio = audioDouble();
  const protocol = new HandProtocol();
  protocol.bind(audio);
  protocol.enterStation(0);
  const primary = hand({ x: 0.7, y: 0.3, pinch: 0.45 });
  protocol.observed = [primary];
  protocol.pose = 'open';
  protocol._now = 1;
  protocol._updatePlaying(primary);
  assert.equal(audio.calls.length, 0);
  assert.match(protocol.intention, /PREVIEW/);
});

test('relational stations require two hands before entry dwell begins', () => {
  const protocol = new HandProtocol();
  const primary = hand({ x: 0.50, y: 0.19 });
  protocol.observed = [primary];
  protocol._now = 1;
  protocol._updateHome(primary);
  protocol._now = 2;
  protocol._updateHome(primary);
  assert.equal(protocol.phase, 'home');
  assert.equal(protocol.hoverProgress, 0);
  assert.match(protocol.intention, /2 HANDS REQUIRED/);

  protocol.observed = [hand({ x: 0.42, y: 0.24 }), primary];
  protocol._updateHome(primary);
  protocol._now = 2.71;
  protocol._updateHome(primary);
  assert.equal(protocol.phase, 'playing');
  assert.equal(protocol.station.id, 'space');
});

test('aperture grab changes only aperture-owned parameters', () => {
  const audio = audioDouble();
  const protocol = new HandProtocol();
  protocol.bind(audio);
  protocol.enterStation(0);
  const primary = hand({ x: 0.7, y: 0.2, pinch: 0.92 });
  protocol.observed = [primary];
  protocol.pose = 'open';
  protocol._now = 1;
  protocol._updatePlaying(primary);
  assert.deepEqual(audio.calls.map(call => call[0]), ['setCutoff', 'setResonance', 'setDrive']);
});

test('held fist freezes one persistent layer', () => {
  const protocol = new HandProtocol();
  protocol.enterStation(0);
  const primary = hand({ x: 0.6, y: 0.4 });
  protocol.pose = 'fist';
  protocol._now = 1;
  protocol._updateFreeze(primary);
  protocol._now = 1.7;
  protocol._updateFreeze(primary);
  protocol._now = 2;
  protocol._updateFreeze(primary);
  assert.equal(protocol.frozen.length, 1);
  assert.equal(protocol.frozen[0].station, 'aperture');
});

test('released horizontal swipe navigates without clearing frozen layers', () => {
  const protocol = new HandProtocol();
  protocol.enterStation(0);
  protocol.frozen.push({ station: 'aperture' });
  protocol.pose = 'open';
  protocol._now = 1.1;
  protocol._lastPalm = { x: 0.2, y: 0.5, t: 1 };
  const moved = protocol._updateSwipe(hand({ x: 0.5, y: 0.5 }));
  assert.equal(moved, true);
  assert.equal(protocol.station.id, 'space');
  assert.equal(protocol.frozen.length, 1);
});

test('master requires two confident pinches', () => {
  const audio = audioDouble();
  const protocol = new HandProtocol();
  protocol.bind(audio);
  protocol.enterStation(5);
  protocol.pose = 'open';
  protocol._now = 1;
  const one = hand({ x: 0.6, y: 0.3, pinch: 0.92 });
  protocol.observed = [one];
  protocol._updatePlaying(one);
  assert.equal(audio.calls.length, 0);
  const two = hand({ x: 0.4, y: 0.3, pinch: 0.90 });
  protocol.observed = [two, one];
  protocol._now = 2;
  protocol._updatePlaying(one);
  assert.equal(audio.calls.filter(call => call[0] === 'setVoice').length, 3);
  assert.equal(protocol.values.master.armed, true);
});

test('M-01 is contact plus three extended fingers, not a finger count alone', () => {
  const contact = hand({ pinch: 0.92 });
  contact.ext = [0.7, 0.7, 1.2, 1.2, 1.2];
  const mudra = inferMudra([contact]);
  assert.equal(mudra.code, 'M-01');
  assert.ok(mudra.confidence > 0.6);
  contact.m.pinch = 0.1;
  assert.equal(inferMudra([contact]).code, null);
});
