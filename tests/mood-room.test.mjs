import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COPPER_COAST, ROOM_FORMAT, boundHandleValues, cloneRoom, compileRoom,
  normaliseRoom, parseRoom, roomFingerprint, serializeRoom,
} from '../src/engine/room.js';
import { MoodAudio } from '../src/engine/mood-audio.js';
import { featureEnabled, mountFeatureLinks } from '../src/features.js';
import { readBinaryDocument } from '../src/platform.js';

test('the authored room round-trips without changing its identity', () => {
  const serialized = serializeRoom(COPPER_COAST);
  const reopened = parseRoom(serialized);
  assert.deepEqual(reopened, normaliseRoom(COPPER_COAST));
  assert.equal(roomFingerprint(reopened), roomFingerprint(COPPER_COAST));
  assert.match(serialized, /A copper dome above a dry coast/);
  assert.match(serialized, /imagined place/i);
});

test('same room and same handles compile to the exact same graph', () => {
  const handles = { brightness: 0.62, wind: 0.31 };
  const first = compileRoom(COPPER_COAST, handles);
  const second = compileRoom(parseRoom(serializeRoom(COPPER_COAST)), handles);
  assert.deepEqual(second, first);
  assert.equal(first.body.modes.length, 7);
  assert.equal(first.space.delaysMs.length, 4);
});

test('the seed is causal and all authored variation is deterministic', () => {
  const changed = cloneRoom(COPPER_COAST);
  changed.seed += 1;
  const original = compileRoom(COPPER_COAST);
  const variant = compileRoom(changed);
  assert.notDeepEqual(variant.body.modes, original.body.modes);
  assert.notDeepEqual(variant.space.delaysMs, original.space.delaysMs);
  assert.notEqual(variant.fingerprint, original.fingerprint);
});

test('player handles cannot escape the author stance', () => {
  const bounded = boundHandleValues(COPPER_COAST, { brightness: 9, wind: -4, hidden: 1 });
  assert.deepEqual(Object.keys(bounded), ['brightness', 'wind']);
  assert.equal(bounded.brightness, 0.82);
  assert.equal(bounded.wind, 0.08);
  const dark = compileRoom(COPPER_COAST, { brightness: 0.18, wind: 0.08 });
  const bright = compileRoom(COPPER_COAST, { brightness: 0.82, wind: 0.78 });
  assert.ok(bright.space.dampingHz > dark.space.dampingHz);
  assert.ok(bright.bed.gain > dark.bed.gain);
});

test('room stages state BODY, SPACE and BED without an audible synth stage', () => {
  const room = normaliseRoom(COPPER_COAST);
  assert.equal(room.format, ROOM_FORMAT);
  assert.equal(room.body.kind, 'modal');
  assert.equal(room.space.kind, 'fdn');
  assert.equal(room.bed.kind, 'loop');
  assert.equal(room.handles.length, 2);
  assert.equal(JSON.stringify(room).toLowerCase().includes('oscillator'), false);
  assert.equal(JSON.stringify(room).toLowerCase().includes('synth'), false);
});

test('invalid room files refuse instead of silently changing meaning', () => {
  assert.throws(() => parseRoom('{bad json'), /not valid JSON/);
  assert.throws(() => normaliseRoom({ format: 'preset', version: 1 }), /not a SOMA room/);
  const invalid = cloneRoom(COPPER_COAST);
  invalid.space.delaysMs = [40, 50];
  assert.throws(() => normaliseRoom(invalid), /four FDN delay lines/);
});

test('MOOD ships dark by default; one runtime flag can light it', () => {
  assert.equal(featureEnabled('mood', {}), false);                                   // paused — dark by default
  assert.equal(featureEnabled('mood', { __SOMA_FEATURES__: { mood: true } }), true); // the flag lights it
  const elements = [
    { dataset: { feature: 'mood' }, hidden: false, setAttribute(name, value) { this[name] = value; } },
  ];
  mountFeatureLinks({ querySelectorAll: () => elements }, {});
  assert.equal(elements[0].hidden, true);                                            // hidden by default
  mountFeatureLinks({ querySelectorAll: () => elements }, { __SOMA_FEATURES__: { mood: true } });
  assert.equal(elements[0].hidden, false);                                           // lit by the flag
  assert.equal(elements[0]['aria-hidden'], 'false');
});

test('desktop audio reads use the raw binary command and preserve bytes', async () => {
  const calls = [];
  const bytes = new Uint8Array([3, 1, 4, 1, 5]);
  const runtime = { window: { __TAURI__: { core: { invoke: async (name, args) => {
    calls.push([name, args]);
    return bytes;
  } } } } };
  const buffer = await readBinaryDocument('C:\\sound\\field.wav', runtime);
  assert.deepEqual([...new Uint8Array(buffer)], [...bytes]);
  assert.deepEqual(calls, [['read_binary_document', { path: 'C:\\sound\\field.wav' }]]);
});

test('browser audio reads remain a File operation', async () => {
  const expected = new Uint8Array([8, 9]).buffer;
  const result = await readBinaryDocument({ arrayBuffer: async () => expected }, {});
  assert.equal(result, expected);
});

test('releasing material forgets it instead of resurrecting it on a room swap', () => {
  const audio = new MoodAudio(COPPER_COAST);
  audio._materialBytes = new Uint8Array([1, 2, 3]).buffer;
  audio.materialName = 'released.wav';
  audio.stopMaterial();
  assert.equal(audio._materialBytes, null);
  assert.equal(audio.materialName, null);
});
