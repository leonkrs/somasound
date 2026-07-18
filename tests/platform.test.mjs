import test from 'node:test';
import assert from 'node:assert/strict';
import { BINARY_CHUNK_BYTES, base64FromBytes, deliver, isDesktop, invokeNative } from '../src/platform.js';

test('platform selection requires the exact core invoke bridge', () => {
  assert.equal(isDesktop({}), false);
  assert.equal(isDesktop({ window: { __TAURI__: {} } }), false);
  assert.equal(isDesktop({ window: { __TAURI__: { core: { invoke() {} } } } }), true);
});

test('invokeNative uses the documented command and argument shape', async () => {
  const calls = [];
  const runtime = { window: { __TAURI__: { core: { invoke: async (...args) => { calls.push(args); return 7; } } } } };
  assert.equal(await invokeNative('read_text_document', { path: 'é space.soma' }, runtime), 7);
  assert.deepEqual(calls, [['read_text_document', { path: 'é space.soma' }]]);
});

test('chunked base64 round-trips a multi-megabyte non-aligned payload', () => {
  const bytes = new Uint8Array(BINARY_CHUNK_BYTES * 800 + 17);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37 + 11) & 0xff;
  const decoded = Buffer.from(base64FromBytes(bytes), 'base64');
  assert.equal(decoded.length, bytes.length);
  assert.deepEqual(decoded, Buffer.from(bytes));
});

test('native delivery prepares base64 without a JSON number array', async () => {
  let call;
  const runtime = { window: { __TAURI__: { core: { invoke: async (name, args) => {
    call = { name, args };
    return { path: 'C:/SOMA/Exports/take.wav', name: 'take.wav', renamed: false };
  } } } } };
  const bytes = Uint8Array.from([0, 1, 2, 253, 254, 255]);
  const saved = await deliver(bytes, 'take.wav', 'audio/wav', 'exports', { runtime });
  assert.equal(call.name, 'save_binary_document');
  assert.deepEqual(call.args.target, { dir: 'exports', name: 'take.wav' });
  assert.equal(typeof call.args.contents, 'string');
  assert.deepEqual(Buffer.from(call.args.contents, 'base64'), Buffer.from(bytes));
  assert.equal(saved.name, 'take.wav');
});
