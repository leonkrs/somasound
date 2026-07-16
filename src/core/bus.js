// THE EVENT BUS — contract §5, made real.
//
// Every cross-module signal in SOMA travels one of the named topics below,
// and every topic has WRITER RIGHTS. This is the spine that lets Session A
// (the store, the engine, the protocols) and Session B (gesture, cymatics,
// the specimen renderer) share one field without colliding: B never writes
// `field/*`, `session/*`, `arrival/*`, or persistence — it publishes intents
// and A decides. Violating a writer right is a review-blocking defect, so in
// DEV the bus THROWS the instant a module publishes outside its rights; in
// production it degrades to a logged warning rather than taking the field down.
//
// Writer identity is a coarse FAMILY tag — 'A' | 'B' | 'shell' — because the
// only invariant worth enforcing at runtime is "which SESSION may touch this
// topic." Sub-roles (A-store vs A-engine vs A-protocol) are a discipline the
// contract keeps in prose; the bus keeps the session boundary.

export const WRITERS = Object.freeze({ A: 'A', B: 'B', SHELL: 'shell', ANY: '*' });

// topic → the writer families allowed to publish it (contract §5).
// '*' means any session may publish (the intent + navigation channels).
export const TOPICS = Object.freeze({
  'field/updated':      ['A'],        // store → all · full or partial FieldState
  'intent/param':       ['*'],        // any → store · B publishes, A applies
  'intent/lens':        ['*'],        // any → shell · navigation
  'gesture/frame':      ['B'],        // B → all · raw tracking
  'gesture/recognized': ['B'],        // B → all · a recognised glyph
  'audio/spectrum':     ['A'],        // A engine → all · analyser frame
  'audio/mic-spectrum': ['B'],        // B capture → all · mic analyser frame
  'breath/phase':       ['A'],        // A protocol engine → all
  'session/mark':       ['A'],        // A only
  'session/sealed':     ['A'],        // A only
  'arrival/*':          ['A'],        // A only (wildcard family)
});

// dev vs prod: enforcement THROWS in dev, WARNS in prod. Node (tests, tooling)
// has no `location` → treat as dev so a rights violation fails a test loudly.
function detectDev() {
  try {
    const h = location.hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '' || location.protocol === 'file:';
  } catch {
    return true; // no DOM → Node → dev
  }
}

// resolve a concrete topic (e.g. 'arrival/sternum') to its rights entry,
// honouring the single 'prefix/*' wildcard the contract uses for arrivals.
function rightsFor(topic) {
  if (Object.prototype.hasOwnProperty.call(TOPICS, topic)) return TOPICS[topic];
  const slash = topic.indexOf('/');
  if (slash > 0) {
    const wild = topic.slice(0, slash) + '/*';
    if (Object.prototype.hasOwnProperty.call(TOPICS, wild)) return TOPICS[wild];
  }
  return null; // unknown topic
}

export class EventBus {
  constructor({ dev = detectDev() } = {}) {
    this.dev = dev;
    this._subs = new Map();   // topic → Set<fn>
    this._wild = new Map();   // prefix → Set<fn> for 'prefix/*' subscriptions
  }

  // publish a payload on a topic AS a writer family. Enforces rights, then
  // fans out to exact-topic subscribers and any matching 'prefix/*' listeners.
  publish(topic, payload, writer) {
    const rights = rightsFor(topic);
    if (!rights) return this._violation(`unknown topic "${topic}"`);
    if (!writer) return this._violation(`publish to "${topic}" with no writer identity`);
    if (!rights.includes('*') && !rights.includes(writer))
      return this._violation(
        `writer "${writer}" may not publish "${topic}" (allowed: ${rights.join(', ')})`);

    const exact = this._subs.get(topic);
    if (exact) for (const fn of exact) this._safe(fn, payload, topic);
    const slash = topic.indexOf('/');
    if (slash > 0) {
      const wild = this._wild.get(topic.slice(0, slash));
      if (wild) for (const fn of wild) this._safe(fn, payload, topic);
    }
    return true;
  }

  // subscribe to an exact topic, or to a whole family via 'prefix/*'.
  // returns an unsubscribe function.
  subscribe(topic, fn) {
    if (topic.endsWith('/*')) {
      const prefix = topic.slice(0, -2);
      if (!this._wild.has(prefix)) this._wild.set(prefix, new Set());
      this._wild.get(prefix).add(fn);
      return () => this._wild.get(prefix)?.delete(fn);
    }
    if (!this._subs.has(topic)) this._subs.set(topic, new Set());
    this._subs.get(topic).add(fn);
    return () => this._subs.get(topic)?.delete(fn);
  }

  _safe(fn, payload, topic) {
    try { fn(payload, topic); }
    catch (e) { console.error(`[bus] subscriber of "${topic}" threw`, e); }
  }

  _violation(msg) {
    const full = `[bus] writer-rights violation: ${msg}`;
    if (this.dev) throw new Error(full);
    console.warn(full);
    return false;
  }
}

// the process-wide bus — one field, one spine
export const bus = new EventBus();
