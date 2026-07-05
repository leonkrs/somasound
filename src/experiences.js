// Experiences — the one-tap door. Someone arrives, selects a preset, and
// the whole instrument configures itself around a binaural beat, a bed,
// a room, and (for the high presets) the AIGU shimmer register, then
// plays with a solemn onset. Each is a complete deterministic setup
// (same tap → same instrument), so a plate reproduces it exactly.
//
// Honesty: the beat bands are named plainly by their beat; the beat
// lives between the ears, so headphones are required. Named for what
// they are, never for what they promise — the notes say so, and where a
// name is pure tradition (MANIFESTATION), the note says that too.

export const EXPERIENCES = [
  {
    id: 'deep-delta', name: 'DEEP', band: 'Δ 2 Hz',
    beat: 2, carrier: 136.10, suiteId: 'berc-1', chamber: 'deep',
    pitch: -2, shimmer: 0, lens: 6,
    note: 'delta beat over a rocking pedal — the slowest drift',
  },
  {
    id: 'theta', name: 'THETA', band: 'θ 6 Hz',
    beat: 6, carrier: 136.10, suiteId: 'noct-1', chamber: 'deep',
    pitch: -2, shimmer: 0, lens: 7,
    note: 'theta beat under the night piece',
  },
  {
    id: 'flow', name: 'FLOW', band: 'α·θ 8 Hz',
    beat: 8, carrier: 141.27, suiteId: 'valse-1', chamber: 'glass',
    pitch: 0, shimmer: 0.2, lens: 2,
    note: 'the alpha–theta border, a gentle waltz — a state named, not promised',
  },
  {
    id: 'schumann', name: 'SCHUMANN', band: '7.83 Hz',
    beat: 7.83, carrier: 136.10, suiteId: 'organ-1', chamber: 'grain',
    pitch: 0, shimmer: 0.15, lens: 5,
    note: 'the Schumann resonance over stone arches',
  },
  {
    id: 'concentration', name: 'CONCENTRATION', band: 'β 14 Hz',
    beat: 14, carrier: 144.72, suiteId: 'etud-1', chamber: 'glass',
    pitch: 1, shimmer: 0.3, lens: 2,
    note: 'a low-beta beat over a quint-circle study — the attention band',
  },
  {
    id: 'alpha', name: 'ALPHA', band: 'α 10 Hz',
    beat: 10, carrier: 141.27, suiteId: 'pedal-1', chamber: 'glass',
    pitch: 0, shimmer: 0.15, lens: 0,
    note: 'alpha beat over a slow pair — quiet attention',
  },
  {
    id: 'focus-beta', name: 'FOCUS', band: 'β 20 Hz',
    beat: 20, carrier: 144.72, suiteId: 'etud-1', chamber: 'glass',
    pitch: 2, shimmer: 0.35, lens: 2,
    note: 'beta beat over a quint-circle study',
  },
  {
    id: 'gamma-40', name: 'GAMMA', band: 'γ 40 Hz',
    beat: 40, carrier: 183.58, suiteId: 'etud-5', chamber: 'shimmer',
    pitch: 3, shimmer: 0.45, lens: 4,
    note: '40 Hz — the most-studied sensory line (GENUS lineage); a binaural analog, promising, not proven',
  },
  {
    id: 'aigu', name: 'AIGU', band: '✧ shimmer',
    beat: 6, carrier: 136.10, suiteId: 'organ-1', chamber: 'shimmer',
    pitch: 0, shimmer: 0.8, lens: 3,
    note: 'the high airy register — some feel a tingling settle; a sensation, not a mechanism. gentle, level-limited.',
  },
  {
    id: 'manifestation', name: 'MANIFESTATION', band: 'MI 528',
    beat: 6, carrier: 528.00, suiteId: 'berc-1', chamber: 'grain',
    pitch: 0, shimmer: 0.25, lens: 0,
    note: 'a traditional intention over the 528 tone — folklore, not a mechanism; named because the practice names it',
  },
];
