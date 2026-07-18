// Timing seam between camera inference and the visual render loop.
//
// MediaPipe's VIDEO API is synchronous. Keeping its cadence here means the
// lens can paint at display rate without also deciding when inference runs.

export const DEFAULT_HAND_TRACKING_FPS = 30;

const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;

export function handObservationEnabled(search = globalThis.location?.search || '') {
  return new URLSearchParams(search).get('observe') === 'performance';
}

export function formatHandTrackingMetrics(metrics) {
  const round = value => Math.round(finite(value, 0));
  const inference = finite(metrics?.inferenceMs, 0).toFixed(1);
  const age = metrics?.resultAgeMs === null ? '--' : round(metrics?.resultAgeMs);
  return 'OBSERVE · RENDER ' + round(metrics?.renderFps) + ' FPS · SENSOR '
    + round(metrics?.sampleFps) + ' FPS · INFERENCE ' + inference + ' MS · AGE ' + age + ' MS';
}

export function timeAdjustedAlpha(referenceAlpha, elapsedMs, referenceFps = DEFAULT_HAND_TRACKING_FPS) {
  const alpha = Math.max(0, Math.min(1, finite(referenceAlpha, 0)));
  const fps = Math.max(1, finite(referenceFps, DEFAULT_HAND_TRACKING_FPS));
  const frameMs = 1000 / fps;
  const elapsed = Math.max(0, finite(elapsedMs, frameMs));
  return 1 - Math.pow(1 - alpha, elapsed / frameMs);
}

export class HandTrackingClock {
  constructor({ maxFps = DEFAULT_HAND_TRACKING_FPS } = {}) {
    this.maxFps = Math.max(1, finite(maxFps, DEFAULT_HAND_TRACKING_FPS));
    this.minIntervalMs = 1000 / this.maxFps;
    this.reset();
  }

  reset() {
    this.lastSampleAt = -Infinity;
    this.lastVideoTime = -1;
    this.lastResultAt = -Infinity;
    this.sampleFps = 0;
    this.renderFps = 0;
    this.inferenceMs = 0;
    this.samples = 0;
    this._lastRenderAt = -Infinity;
  }

  shouldSample(nowMs, videoTime) {
    if (!Number.isFinite(nowMs) || !Number.isFinite(videoTime)) return false;
    if (videoTime === this.lastVideoTime) return false;
    // Camera callbacks jitter around their nominal cadence. A small tolerance
    // avoids accidentally reducing a 30 fps camera to 15 fps.
    if (nowMs - this.lastSampleAt + 1 < this.minIntervalMs) return false;
    if (Number.isFinite(this.lastSampleAt)) {
      const instantaneous = 1000 / Math.max(1, nowMs - this.lastSampleAt);
      this.sampleFps = this.sampleFps ? this.sampleFps * 0.82 + instantaneous * 0.18 : instantaneous;
    }
    this.lastSampleAt = nowMs;
    this.lastVideoTime = videoTime;
    this.samples += 1;
    return true;
  }

  noteInference(durationMs, completedAt) {
    const duration = Math.max(0, finite(durationMs, 0));
    this.inferenceMs = this.inferenceMs ? this.inferenceMs * 0.82 + duration * 0.18 : duration;
    this.lastResultAt = finite(completedAt, this.lastSampleAt + duration);
  }

  noteRender(nowMs) {
    if (!Number.isFinite(nowMs)) return;
    if (Number.isFinite(this._lastRenderAt)) {
      const instantaneous = 1000 / Math.max(1, nowMs - this._lastRenderAt);
      this.renderFps = this.renderFps ? this.renderFps * 0.9 + instantaneous * 0.1 : instantaneous;
    }
    this._lastRenderAt = nowMs;
  }

  snapshot(nowMs) {
    const now = finite(nowMs, this.lastResultAt);
    return Object.freeze({
      targetFps: this.maxFps,
      sampleFps: this.sampleFps,
      renderFps: this.renderFps,
      inferenceMs: this.inferenceMs,
      resultAgeMs: Number.isFinite(this.lastResultAt) ? Math.max(0, now - this.lastResultAt) : null,
      samples: this.samples,
    });
  }
}
