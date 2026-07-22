// Presentation-only interpolation for MediaPipe landmarks.
//
// The protocol and audio engine consume real observations immediately. The
// canvas renders one camera frame behind so it can move continuously between
// two observed samples without inventing gesture state.

const clonePoint = point => ({
  x: Number(point?.x) || 0,
  y: Number(point?.y) || 0,
  z: Number(point?.z) || 0,
  visibility: Number.isFinite(point?.visibility) ? point.visibility : undefined,
});

const cloneHands = hands => (hands || []).map(hand => hand.map(clonePoint));
const clamp01 = value => Math.max(0, Math.min(1, value));

export class HandLandmarkInterpolator {
  constructor({ delayMs = 1000 / 30 } = {}) {
    this.delayMs = Math.max(0, Number(delayMs) || 0);
    this.reset();
  }

  reset() {
    this.previous = null;
    this.current = null;
  }

  push(hands, atMs) {
    const nextHands = cloneHands(hands);
    if (!nextHands.length) {
      this.reset();
      return;
    }
    const sample = { at: Number(atMs) || 0, hands: nextHands };
    if (!this.current || this.current.hands.length !== nextHands.length || sample.at <= this.current.at) {
      this.previous = sample;
      this.current = sample;
      return;
    }
    this.previous = this.current;
    this.current = sample;
  }

  sample(nowMs) {
    if (!this.current) return [];
    if (!this.previous || this.previous === this.current) return cloneHands(this.current.hands);
    const duration = Math.max(1, this.current.at - this.previous.at);
    const renderAt = (Number(nowMs) || 0) - this.delayMs;
    const t = clamp01((renderAt - this.previous.at) / duration);
    return this.current.hands.map((hand, handIndex) =>
      hand.map((point, pointIndex) => {
        const from = this.previous.hands[handIndex]?.[pointIndex] || point;
        return {
          x: from.x + (point.x - from.x) * t,
          y: from.y + (point.y - from.y) * t,
          z: from.z + (point.z - from.z) * t,
          visibility: point.visibility,
        };
      }));
  }
}
