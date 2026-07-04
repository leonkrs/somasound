// Experiences — the one-tap door. Someone arrives, selects a preset, and
// the whole instrument configures itself around a binaural beat, a
// musical bed, and a room, then plays. Each is a complete deterministic
// setup (same tap → same instrument), so a plate reproduces it exactly.
//
// Honesty note: these are ENTRAINMENT-tier (see provenance.js). The band
// labels state the interaural beat plainly; the beat lives between the
// ears, so headphones are required. Named for what they are, never for
// what they promise.

export const EXPERIENCES = [
  {
    id: 'deep-delta', name: 'DEEP', band: 'Δ 2 Hz',
    beat: 2, carrier: 136.10, suiteId: 'berc-1', chamber: 'deep',
    pitch: -2, lens: 6, // BREATH
    note: 'delta beat over a rocking pedal — the slowest drift',
  },
  {
    id: 'theta', name: 'THETA', band: 'θ 6 Hz',
    beat: 6, carrier: 136.10, suiteId: 'noct-1', chamber: 'deep',
    pitch: -2, lens: 7, // SPECIMEN
    note: 'theta beat under the night piece',
  },
  {
    id: 'schumann', name: 'SCHUMANN', band: '7.83 Hz',
    beat: 7.83, carrier: 136.10, suiteId: 'organ-1', chamber: 'grain',
    pitch: 0, lens: 5, // MAGNETIC
    note: 'the Schumann resonance over stone arches',
  },
  {
    id: 'alpha', name: 'ALPHA', band: 'α 10 Hz',
    beat: 10, carrier: 141.27, suiteId: 'pedal-1', chamber: 'glass',
    pitch: 0, lens: 0, // FIELD
    note: 'alpha beat over a slow pair — quiet attention',
  },
  {
    id: 'focus-beta', name: 'FOCUS', band: 'β 20 Hz',
    beat: 20, carrier: 144.72, suiteId: 'etud-1', chamber: 'glass',
    pitch: 2, lens: 2, // ORBITAL
    note: 'beta beat over a quint-circle study',
  },
  {
    id: 'gamma-40', name: 'GAMMA', band: 'γ 40 Hz',
    beat: 40, carrier: 183.58, suiteId: 'etud-5', chamber: 'shimmer',
    pitch: 3, lens: 4, // NEURAL
    note: '40 Hz beat — the most-studied sensory line (GENUS lineage); prometteur, non prouvé',
  },
];
