// THE STORAGE ADAPTER — contract §11. Session A is the only writer.
//
// Persistence hides behind this interface so the rest of SOMA never touches
// localStorage directly. Every key is namespaced under `soma:` and must fall
// in one of the four contract shelves; a write outside them is refused, so the
// adapter can never quietly scribble on a foreign key. The backend is pluggable
// (localStorage in the browser, an in-memory Map under Node) which keeps the
// whole layer testable without a DOM.

const NAMESPACE = 'soma:';
const SHELVES = ['protocols', 'sessions', 'specimens', 'bank']; // soma:<shelf>:*

function validKey(key) {
  if (typeof key !== 'string' || !key.startsWith(NAMESPACE)) return false;
  const shelf = key.slice(NAMESPACE.length).split(':')[0];
  return SHELVES.includes(shelf);
}

// an in-memory backend with the localStorage shape — the test/Node fallback
function memoryBackend() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    key: i => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
}

function defaultBackend() {
  try {
    if (typeof localStorage !== 'undefined') {
      const t = NAMESPACE + '__probe__';
      localStorage.setItem(t, '1'); localStorage.removeItem(t);
      return localStorage;
    }
  } catch { /* denied / unavailable → memory */ }
  return memoryBackend();
}

export class Storage {
  constructor(backend = defaultBackend()) {
    this.backend = backend;
  }

  // read + JSON-parse a key; null if absent or unreadable
  get(key) {
    if (!validKey(key)) { console.warn(`[storage] refused read of foreign key "${key}"`); return null; }
    try { const raw = this.backend.getItem(key); return raw == null ? null : JSON.parse(raw); }
    catch { return null; }
  }

  // write a JSON-serialisable value. Returns true on success, false if the key
  // is foreign or the backend is full — never throws.
  set(key, value) {
    if (!validKey(key)) { console.warn(`[storage] refused write to foreign key "${key}"`); return false; }
    try { this.backend.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }

  remove(key) {
    if (!validKey(key)) return false;
    try { this.backend.removeItem(key); return true; } catch { return false; }
  }

  // list [key, value] pairs on a shelf, e.g. list('sessions')
  list(shelf) {
    const prefix = NAMESPACE + shelf + ':';
    const out = [];
    for (let i = 0; i < this.backend.length; i++) {
      const k = this.backend.key(i);
      if (k && k.startsWith(prefix)) out.push([k, this.get(k)]);
    }
    return out;
  }

  // compose a namespaced key: key('sessions','usr-1') → 'soma:sessions:usr-1'
  static key(shelf, id) { return `${NAMESPACE}${shelf}:${id}`; }
}

export const storage = new Storage();
