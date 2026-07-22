import test from 'node:test';
import assert from 'node:assert/strict';
import {
  catalogueFieldPresentation,
  clampRailWidth,
  initialShelfOpen,
} from '../src/ui/library-flow.js';

const session = { name: 'MANIFESTATION', code: 'SIG-08', meta: 'MI · 528 HZ' };

test('catalogue fields distinguish free, staged, live, and standby states', () => {
  assert.equal(catalogueFieldPresentation().visible, false);
  assert.deepEqual(catalogueFieldPresentation({ session, pending: true }), {
    visible: true,
    phase: 'STAGED',
    guidance: 'ENGAGE TO HEAR',
    name: 'MANIFESTATION',
    meta: 'SIG-08 · MI · 528 HZ',
  });
  assert.equal(catalogueFieldPresentation({ session, engaged: true }).phase, 'LIVE');
  assert.equal(catalogueFieldPresentation({ session, engaged: true }).guidance, 'BASE FIELD · ALL LENSES OPEN');
  assert.equal(catalogueFieldPresentation({ session, engaged: true, adapted: true }).guidance,
    'SHAPED FROM BASE · ALL LENSES OPEN');
  assert.equal(catalogueFieldPresentation({ session }).phase, 'STANDBY');
});

test('rail widths stay bounded and recover from invalid storage', () => {
  assert.equal(clampRailWidth(80, 128, 360, 168), 128);
  assert.equal(clampRailWidth(240, 128, 360, 168), 240);
  assert.equal(clampRailWidth(900, 128, 360, 168), 360);
  assert.equal(clampRailWidth('unreadable', 128, 360, 168), 168);
  assert.equal(clampRailWidth(null, 128, 360, 168), 168);
});

test('the quick-listening and saved shelves are the only initial openings', () => {
  assert.equal(initialShelfOpen('SIGNALS'), true);
  assert.equal(initialShelfOpen('SAVED', true), true);
  assert.equal(initialShelfOpen('SAVED', false), false);
  assert.equal(initialShelfOpen('RESEARCH'), false);
});
