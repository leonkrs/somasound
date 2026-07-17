// FOLLOW — a phrase replayed as an exercise (the challenge arm of GHOST mode).
//
// A ghost leads along an inscribed phrase at its recorded tempo; you follow it
// with your hand. Following well recreates the phrase's sound (your own hand
// plays the bed — the ghost is only the target), and a good trace DEVELOPS the
// phrase (law 8, earned). This is a somatic exercise, not a rhythm game: no
// misses, no combos — a calm accuracy meter and a quiet verdict.
//
// Pure and clock-injected (the caller passes `now` in seconds), so a run scores
// deterministically in a test.

import { sampleAt } from './hand-phrase.js';

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

const VERDICT_HOLD = 2.6;   // seconds the verdict card lingers before it clears

export class HandFollow {
  constructor({ tolerance = 0.16, passMark = 0.55 } = {}) {
    this.tolerance = tolerance;     // how near the hand must be to count as on-path
    this.passMark = passMark;       // fraction of the phrase on-path to pass
    this.active = false;
    this.phrase = null;
    this.startedAt = 0;
    this.onPath = 0;
    this.elapsed = 0;
    this.accuracy = 0;
    this.closeness = 0;             // smoothed live nearness, for the visuals
    this.progress = 0;
    this.target = { x: 0.5, y: 0.5 };
    this.verdict = null;            // 'traced' | 'drifted' | null
    this.pendingReward = false;     // set once on a pass, consumed by the caller
    this._last = 0;
    this._finishedAt = 0;
  }

  get running() { return this.active; }

  start(phrase, now) {
    if (!phrase || !phrase.points || !phrase.points.length) return false;
    this.active = true;
    this.phrase = phrase;
    this.startedAt = now;
    this._last = now;
    this.onPath = 0;
    this.elapsed = 0;
    this.accuracy = 0;
    this.closeness = 0;
    this.progress = 0;
    this.verdict = null;
    this.pendingReward = false;
    return true;
  }

  stop() { this.active = false; this.verdict = null; this.pendingReward = false; }

  // read the hand, move the target, score. Returns the frame (for the visuals)
  // or null when idle. `now` in seconds.
  update(protocol, now) {
    if (!this.active) {
      if (this.verdict) {
        if (now - this._finishedAt > VERDICT_HOLD) { this.stop(); return null; }
        return { active: false, verdict: this.verdict, accuracy: this.accuracy, phrase: this.phrase, target: this.target, closeness: 0, progress: 1 };
      }
      return null;
    }
    const dur = this.phrase.duration || 1;
    const t = now - this.startedAt;
    const at = sampleAt(this.phrase.points, Math.min(t, dur));
    this.target = { x: at.x, y: at.y };
    const dt = Math.max(0, Math.min(0.1, now - this._last));
    this._last = now;
    const primary = protocol && protocol.primary;
    if (primary) {
      const d = Math.hypot(primary.m.sx - at.x, primary.m.py - at.y);
      const near = d <= this.tolerance;
      this.closeness = lerp(this.closeness, near ? 1 : clamp(1 - (d - this.tolerance) / 0.26), 0.25);
      if (near) this.onPath += dt;
    } else {
      this.closeness = lerp(this.closeness, 0, 0.25);
    }
    this.elapsed += dt;
    this.accuracy = this.elapsed > 0 ? this.onPath / this.elapsed : 0;
    this.progress = clamp(t / dur);
    if (t >= dur) this._finish(now);
    return { active: this.active, target: this.target, closeness: this.closeness, accuracy: this.accuracy, progress: this.progress, verdict: this.verdict, phrase: this.phrase };
  }

  _finish(now) {
    this.verdict = this.accuracy >= this.passMark ? 'traced' : 'drifted';
    this.pendingReward = this.verdict === 'traced';
    this.active = false;
    this._finishedAt = now;
  }
}
