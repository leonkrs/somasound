// GESTURE — Session B territory (contract §9, §12). SEAM ONLY.
//
// Session A carves this directory and defines the boundary; Session B fills it
// with MediaPipe tracking, the eight-glyph recogniser, and the tutor. The one
// rule the seam encodes and A enforces: B NEVER writes FieldState. It publishes
// `gesture/frame` and `gesture/recognized` (its own topics) and influences the
// sound only by emitting `intent/param` — which the store applies. There is no
// import of the store here, by design.

import { bus, WRITERS } from '../core/bus.js';

// the recognised glyphs of Grammar 1.0 (contract §9) — the vocabulary B will
// implement recognition for. Listed here so the seam is self-describing.
export const GLYPHS = Object.freeze(['MOVE', 'PINCH', 'FIST', 'OPEN', 'SWIPE', 'TURN', 'UNION', 'DIVIDE']);

// the interface B implements. `start()` opens the camera and begins publishing
// frames; `stop()` releases it. This stub publishes nothing until B wires
// MediaPipe — but the publish paths below are the ONLY sanctioned ones.
export class GestureSource {
  constructor({ eventBus = bus } = {}) { this.bus = eventBus; this.tracking = false; }

  start() { this.tracking = true; /* B: open MediaPipe Hands, drive _frame() */ }
  stop()  { this.tracking = false; }

  // B calls this per tracked frame
  _frame(hand, landmarks, ts) {
    this.bus.publish('gesture/frame', { hand, landmarks, ts }, WRITERS.B);
  }

  // B calls this when a glyph crosses its confidence + hysteresis threshold.
  // The binding (target/param/value) rides along so the shell can turn a
  // recognised glyph into an `intent/param` — A decides, B never writes state.
  _recognized(glyph, confidence, target, param, value) {
    this.bus.publish('gesture/recognized', { glyph, confidence, target, param, value }, WRITERS.B);
  }

  // the sanctioned influence path: an intent the store will apply
  emitIntent(target, param, value) {
    this.bus.publish('intent/param', { target, param, value, source: 'gesture' }, WRITERS.B);
  }
}
