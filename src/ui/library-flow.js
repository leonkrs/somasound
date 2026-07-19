// Pure presentation rules for the catalogue doorway.
// The catalogue object remains the reproducible base; this module only names
// whether it is waiting for a gesture, sounding, or resting in the instrument.

export function catalogueFieldPresentation({ session, pending = false, engaged = false, adapted = false } = {}) {
  if (!session) return Object.freeze({ visible: false, phase: 'FREE', guidance: '', name: '', meta: '' });
  const phase = pending ? 'STAGED' : engaged ? 'LIVE' : 'STANDBY';
  const guidance = engaged
    ? `${adapted ? 'SHAPED FROM BASE' : 'BASE FIELD'} · ALL LENSES OPEN`
    : 'ENGAGE TO HEAR';
  const meta = [session.code, session.meta].filter(Boolean).join(' · ');
  return Object.freeze({
    visible: true,
    phase,
    guidance,
    name: session.name || 'UNTITLED FIELD',
    meta,
  });
}

export function clampRailWidth(value, min, max, fallback) {
  if (value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function initialShelfOpen(category, hasSaved = false) {
  return category === 'SIGNALS' || (category === 'SAVED' && hasSaved);
}
