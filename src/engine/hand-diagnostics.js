// Staged diagnostics for the HANDMADE startup pipeline.
//
// Every meaningful boundary of the sensor's startup notes itself here, so a
// failure names its exact stage instead of hiding behind one generic message.
// The console receives the full structured record (including stacks) for
// engineering; the copyable report is restrained — stages, error names,
// concise messages — and never carries camera frames, hand landmarks,
// stack traces or personal filesystem paths.

const APP_LABEL = 'SOMA 0.2.0';
const MAX_EVENTS = 64;

// Strip anything that could identify the machine or its user from a message.
function sanitize(textValue) {
  return String(textValue ?? '')
    .replace(/\/Users\/[^\s"')]+/g, '[path]')
    .replace(/\/home\/[^\s"')]+/g, '[path]')
    .replace(/[A-Z]:\\\\?Users\\\\?[^\s"')]+/gi, '[path]')
    .slice(0, 300);
}

class HandDiagnostics {
  constructor() {
    this._events = [];
    this._requestId = 0;
  }

  // A new activation owns a fresh record; stale activations keep logging to
  // the console but no longer write the report.
  begin() {
    this._requestId++;
    this._events = [];
    return this._requestId;
  }

  get requestId() { return this._requestId; }

  note(stage, details = {}) {
    this._push({ stage, ok: true, ...this._concise(details) });
    console.info('[HANDMADE]', { stage, requestId: this._requestId, ...details });
  }

  fail(stage, error, details = {}) {
    this._push({
      stage, ok: false,
      name: sanitize(error?.name || (typeof error === 'string' ? 'Error' : 'UnknownError')),
      message: sanitize(error?.message || error),
      ...this._concise(details),
    });
    // the console keeps the complete error — the report never does
    console.error('[HANDMADE]', {
      stage, requestId: this._requestId,
      name: error?.name, message: error?.message, stack: error?.stack,
      ...details,
    });
  }

  _concise(details) {
    const out = {};
    for (const [k, v] of Object.entries(details)) {
      if (v == null) continue;
      out[k] = typeof v === 'string' ? sanitize(v) : v;
    }
    return out;
  }

  _push(event) {
    this._events.push({ t: Math.round(performance.now()), ...event });
    if (this._events.length > MAX_EVENTS) this._events.shift();
  }

  // The text behind COPY DIAGNOSTIC — safe to paste anywhere.
  report(extra = {}) {
    const lines = [
      `${APP_LABEL} · HANDMADE DIAGNOSTIC`,
      `engine: ${sanitize(navigator.userAgent)}`,
      `platform: ${sanitize(navigator.platform || 'unknown')}`,
      `taken: ${new Date().toISOString()}`,
    ];
    for (const [k, v] of Object.entries(extra)) lines.push(`${k}: ${sanitize(String(v))}`);
    lines.push('stages:');
    for (const e of this._events) {
      const head = `  ${String(e.t).padStart(7)}ms ${e.ok ? 'ok ' : 'FAIL'} ${e.stage}`;
      const tail = e.ok
        ? Object.entries(e).filter(([k]) => !['t', 'stage', 'ok'].includes(k))
            .map(([k, v]) => `${k}=${v}`).join(' ')
        : `${e.name}: ${e.message}`;
      lines.push(tail ? `${head} · ${tail}` : head);
    }
    return lines.join('\n');
  }
}

export const handDiagnostics = new HandDiagnostics();
