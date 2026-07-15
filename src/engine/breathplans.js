// The BREATH planet — a set of real practices the field paces you through.
// Honest to the tier: the slow ones are well-supported research; the fast ones
// are traditional/experiential and carry a plain safety note (which is respect,
// not medical advice). The product never claims the breath heals you — it holds
// the room while you do the practice.

export const BREATH_PLANS = [
  {
    id: 'coherence', name: 'COHERENCE', pattern: '5.5 in · 5.5 out', tier: 'research',
    line: 'Equal, slow breathing near six a minute — the resonance rate where heart-rate variability peaks and the nervous system settles.',
    source: 'Zaccaro 2018 · Laborde meta-analysis 2022',
    breath: { inhale: 5.5, hold: 0, exhale: 5.5 },
    field: { carrier: 136.10, suiteId: 'nappe-4', chamber: 'glass', cutoff: 2400, spread: 0.7 },
  },
  {
    id: 'long-exhale', name: 'LONG EXHALE', pattern: '4 in · 8 out', tier: 'research',
    line: 'A long exhale tips the balance toward rest — the parasympathetic bridge, and the way down toward sleep.',
    source: 'slow-breathing / vagal literature',
    breath: { inhale: 4, hold: 0, exhale: 8 },
    field: { carrier: 98.00, suiteId: 'drift-1', chamber: 'deep', cutoff: 1400, spread: 0.5 },
  },
  {
    id: 'box', name: 'BOX', pattern: '4 in · 4 hold · 4 out', tier: 'practice',
    line: 'An even count with a hold at the top — steadiness and focus; the square the calm keep.',
    source: 'practice · steadiness under pressure',
    breath: { inhale: 4, hold: 4, exhale: 4 },
    field: { carrier: 146.83, suiteId: 'nappe-1', chamber: 'glass', cutoff: 2800, spread: 0.7 },
  },
  {
    id: 'vortex', name: 'VORTEX', pattern: 'fast · connected', tier: 'tradition · experiential',
    line: 'Fast, connected breathing that lowers CO₂ toward altered, cathartic states. A traditional practice, not a medical protocol.',
    source: 'circular-breathwork / CO₂ literature 2024',
    caution: 'Sit or lie down. Not in water, not while driving. Skip if pregnant or with heart, seizure or glaucoma history. Stop if you feel tingling or spasm.',
    breath: { inhale: 1.6, hold: 0, exhale: 1.6 },
    field: { carrier: 130.81, suiteId: 'drift-6', chamber: 'grain', cutoff: 3200, spread: 0.85 },
  },
  {
    id: 'retention', name: 'RETENTION', pattern: 'rounds · fast, then hold', tier: 'research · advanced',
    line: 'Rounds of fast breaths, then a long hold — voluntary autonomic activation. Real effects, real caution; best with a guide.',
    source: 'Kox 2014, PNAS',
    caution: 'Sit or lie down. Never in or near water. Skip if pregnant or with heart, seizure or glaucoma history. Keep the hold gentle — never force it.',
    breath: { inhale: 1.8, hold: 0, exhale: 1.8 },
    field: { carrier: 110.00, suiteId: 'nappe-8', chamber: 'deep', cutoff: 2000, spread: 0.6 },
  },
];
