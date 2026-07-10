// The repertoire — the instrument's own page of sessions.
//
// A SESSION is a saved instrument state plus a little metadata: a name, a
// template it came from, its evidence tier, a note. It plays two ways —
// but always the same way to the operator: the session reproduces the
// state, SESSION mode locks the rig to it, and only the console stays live.
//
// Built-in sessions are generated from the instrument's own deterministic
// configs (experiences, séance protocols) so the repertoire never drifts
// from the engine. The operator's own saves are full recipes, kept in
// localStorage, on the same machine — a filed record, never a share.

import { EXPERIENCES } from './experiences.js';
import { PROTOCOLS } from './engine/seance.js';

export const LIB_KEY = 'somatone.library.v1';

// kind 'experience' → runs the one-tap config; 'seance' → composes a
// scored program; 'recipe' → reproduces a full saved state.
export const BUILTIN_SESSIONS = [
  ...EXPERIENCES.map(e => ({
    id: `xp-${e.id}`, kind: 'experience', ref: e.id,
    name: e.name, meta: e.band, tier: 'entrainment',
    template: 'binaural preset', note: e.note,
  })),
  ...PROTOCOLS.map(p => ({
    id: `se-${p.id}`, kind: 'seance', ref: p.id, minutes: 20,
    name: p.name, meta: '20 MIN', tier: 'orientation',
    template: 'séance protocol', note: p.note || '',
  })),
];

export function savedSessions() {
  try {
    const v = JSON.parse(localStorage.getItem(LIB_KEY));
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

export function allSessions() {
  return [...BUILTIN_SESSIONS, ...savedSessions()];
}

export function getSession(id) {
  return allSessions().find(s => s.id === id) || null;
}

export function isBuiltin(id) {
  return BUILTIN_SESSIONS.some(s => s.id === id);
}

// upsert an operator session (newest first); returns it
export function saveSession(session) {
  const list = savedSessions();
  const i = list.findIndex(s => s.id === session.id);
  if (i >= 0) list[i] = session; else list.unshift(session);
  localStorage.setItem(LIB_KEY, JSON.stringify(list));
  return session;
}

export function deleteSession(id) {
  localStorage.setItem(LIB_KEY,
    JSON.stringify(savedSessions().filter(s => s.id !== id)));
}
