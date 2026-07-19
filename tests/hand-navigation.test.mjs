import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS } from '../src/engine/hand-protocol.js';
import {
  handStationAtPoint,
  handStationShortcutIndex,
  handStationStripHit,
  handStationStripRects,
} from '../src/engine/hand-navigation.js';
import {
  replayButtonRect,
  followButtonRect,
  clearTraceButtonRect,
} from '../src/lenses/handmade-visuals.js';

test('the menu exposes exactly the four finger-addressable acoustic objects', () => {
  assert.deepEqual(STATIONS.map(station => station.id), ['aperture', 'space', 'spectrum', 'nodes']);
});

test('Shift+1 through Shift+4 map directly to the four playable objects', () => {
  STATIONS.forEach((station, index) => {
    assert.equal(handStationShortcutIndex({ shiftKey: true, code: 'Digit' + (index + 1) }), index, station.id);
  });
  assert.equal(handStationShortcutIndex({ shiftKey: false, code: 'Digit1' }), -1);
  assert.equal(handStationShortcutIndex({ shiftKey: true, code: 'Digit5' }), -1);
  assert.equal(handStationShortcutIndex({ shiftKey: true, code: 'Digit6' }), -1);
});

test('the visible home constellation has deterministic touch targets', () => {
  const width = 1000, height = 700;
  STATIONS.forEach((station, index) => {
    assert.equal(handStationAtPoint(width * station.x, height * station.y, width, height), index);
  });
  assert.equal(handStationAtPoint(width / 2, height / 2, width, height), -1);
});

test('the play strip is bounded, non-overlapping, and hit-testable', () => {
  const width = 1000, height = 700;
  const rects = handStationStripRects(width, height);
  assert.equal(rects.length, STATIONS.length);
  rects.forEach((rect, index) => {
    assert.ok(rect.x >= 0 && rect.x + rect.w <= width);
    assert.equal(handStationStripHit(rect.x + rect.w / 2, rect.y + rect.h / 2, width, height), index);
    if (index) assert.ok(rects[index - 1].x + rects[index - 1].w < rect.x);
  });
  assert.equal(handStationStripHit(width / 2, height / 2, width, height), -1);
});

test('GHOST replay, follow, and clear controls remain separate and reachable', () => {
  const width = 800;
  const controls = [replayButtonRect(width), followButtonRect(width), clearTraceButtonRect(width)];
  controls.forEach(rect => {
    assert.ok(rect.x >= 0 && rect.x + rect.w <= width);
    assert.ok(rect.y >= 0);
  });
  assert.ok(controls[0].y + controls[0].h < controls[1].y);
  assert.ok(controls[1].y + controls[1].h < controls[2].y);
});
