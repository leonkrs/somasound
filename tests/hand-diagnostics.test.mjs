import test from 'node:test';
import assert from 'node:assert/strict';
import { handDiagnostics } from '../src/engine/hand-diagnostics.js';

test('a new activation resets the record and increments the request id', () => {
  const first = handDiagnostics.begin();
  handDiagnostics.note('ACTIVATION REQUESTED');
  const second = handDiagnostics.begin();
  assert.equal(second, first + 1);
  assert.ok(!handDiagnostics.report().includes('ACTIVATION REQUESTED'));
});

test('stages appear in order in the copyable report', () => {
  handDiagnostics.begin();
  handDiagnostics.note('CAMERA STREAM OPEN');
  handDiagnostics.note('VIDEO PLAYING');
  const report = handDiagnostics.report();
  const a = report.indexOf('CAMERA STREAM OPEN');
  const b = report.indexOf('VIDEO PLAYING');
  assert.ok(a >= 0 && b > a);
});

test('a failure keeps its name and concise message', () => {
  handDiagnostics.begin();
  handDiagnostics.fail('GPU DELEGATE FAILED', { name: 'WebGLError', message: 'context lost' });
  const report = handDiagnostics.report();
  assert.match(report, /FAIL GPU DELEGATE FAILED/);
  assert.match(report, /WebGLError: context lost/);
});

test('personal filesystem paths never reach the report', () => {
  handDiagnostics.begin();
  handDiagnostics.fail('MODEL FETCHED', {
    name: 'Error',
    message: 'could not open /Users/someone/Secret Folder/model.task at all',
  });
  const report = handDiagnostics.report();
  assert.ok(!report.includes('/Users/'));
  assert.match(report, /\[path\]/);
});

test('extra context lines join the report head', () => {
  handDiagnostics.begin();
  handDiagnostics.note('OBSERVING');
  const report = handDiagnostics.report({ status: 'OBSERVING' });
  assert.match(report, /status: OBSERVING/);
});
