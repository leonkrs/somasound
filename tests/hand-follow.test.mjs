import test from 'node:test';
import assert from 'node:assert/strict';
import { HandFollow } from '../src/engine/hand-follow.js';

// a straight phrase from (0,0.5) to (1,0.5) over 2 seconds
function linePhrase() {
  const points = [];
  for (let t = 0; t <= 2.0001; t += 0.25) {
    points.push({ t, x: t / 2, y: 0.5, pinch: 0, intensity: 0.3, station: 'aperture', pose: 'open',
      params: { cutoff: 2000, resonance: 1.4, drive: 1.15, chamber: 0.3, echo: 0.1, spread: 0.4 } });
  }
  return { id: 'ph', station: 'aperture', duration: 2, generations: 1, points };
}

// a protocol stub whose primary hand sits at (hx, hy)
function protoAt(getHand) {
  return { get primary() { return getHand(); } };
}

test('a hand that tracks the target passes and earns a reward', () => {
  const f = new HandFollow();
  const ph = linePhrase();
  assert.ok(f.start(ph, 0));
  // step through the run with the hand exactly on the moving target
  for (let now = 0.05; now <= 2.05; now += 0.05) {
    const tx = Math.min(now, 2) / 2;
    const proto = protoAt(() => ({ m: { sx: tx, py: 0.5 } }));
    f.update(proto, now);
  }
  assert.equal(f.verdict, 'traced');
  assert.ok(f.accuracy > 0.8, 'a faithful trace scores high');
  assert.equal(f.pendingReward, true, 'a pass earns a generation');
});

test('a hand parked far from the path drifts and earns nothing', () => {
  const f = new HandFollow();
  const ph = linePhrase();
  f.start(ph, 0);
  for (let now = 0.05; now <= 2.05; now += 0.05) {
    const proto = protoAt(() => ({ m: { sx: 0.1, py: 0.95 } })); // nowhere near the line
    f.update(proto, now);
  }
  assert.equal(f.verdict, 'drifted');
  assert.ok(f.accuracy < 0.2);
  assert.equal(f.pendingReward, false);
});

test('the verdict lingers, then the run clears itself', () => {
  const f = new HandFollow();
  f.start(linePhrase(), 0);
  for (let now = 0.05; now <= 2.05; now += 0.05) f.update(protoAt(() => ({ m: { sx: now / 2, py: 0.5 } })), now);
  assert.ok(f.verdict);
  const held = f.update(protoAt(() => null), 3.0);      // within the linger window
  assert.ok(held && held.verdict, 'the verdict card still shows');
  const cleared = f.update(protoAt(() => null), 6.0);   // past it
  assert.equal(cleared, null, 'the run has cleared');
  assert.equal(f.verdict, null);
});

test('start refuses an empty phrase', () => {
  const f = new HandFollow();
  assert.equal(f.start(null, 0), false);
  assert.equal(f.start({ points: [] }, 0), false);
  assert.equal(f.active, false);
});
