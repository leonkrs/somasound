// The arranger — one recipe, several densities, and a figuration the
// operator can shape. COMPLEXITY gates the stems; the ARPEGGIATOR
// section shapes the figure itself. Everything stays deterministic so
// a filed plate (and the offline renderer) reproduces the arrangement
// note for note.
//
//   C1  field pad alone
//   C2  + bass following the chord root
//   C3+ + the figuration (shaped by the arpeggiator controls)
//
// Figuration takes its pulse from the BPM regardless of the chord
// clock — a measured left hand under a breathing pad.

export const ARP_DIRS = ['UP', 'DOWN', 'UP·DN', 'DRAW'];
export const ARP_RATES = [
  { label: '1/4',  subdiv: 1 },
  { label: '1/8',  subdiv: 2 },
  { label: '1/8T', subdiv: 3 },
  { label: '1/16', subdiv: 4 },
];

export const DEFAULT_ARP = { dir: 'UP·DN', subdiv: 2, span: 1, gate: 0.9 };

// deterministic steps for one chord: [toneIndex, octaveUp][]
// DRAW shuffles, but seeded by the chord index — same plate, same draw
export function arpSteps(nTones, { dir, span }, chordIndex = 0) {
  const base = [];
  for (let oct = 0; oct < span; oct++)
    for (let i = 0; i < nTones; i++) base.push([i, oct]);
  if (dir === 'UP') return base;
  if (dir === 'DOWN') return base.slice().reverse();
  if (dir === 'UP·DN') {
    const down = base.slice(1, -1).reverse();
    return [...base, ...down];
  }
  // DRAW: seeded shuffle
  const steps = base.slice();
  let seed = 0x9e37 + chordIndex * 7919;
  for (let i = steps.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const j = seed % (i + 1);
    [steps[i], steps[j]] = [steps[j], steps[i]];
  }
  return steps;
}

// the bass doubles the chord's lowest voice, dropped an octave only
// while that keeps it above the audible floor (~34 Hz)
export function bassRegister(f0) {
  return f0 >= 90 ? f0 / 2 : f0;
}

export class Arranger {
  constructor(audio, suiteEngine) {
    this.audio = audio;
    this.suite = suiteEngine;
    this.complexity = 3;
    this.arp = { ...DEFAULT_ARP };
    this._step = 0;
    this._timer = 0;
  }

  setComplexity(c) {
    this.complexity = Math.min(5, Math.max(1, Math.round(c)));
    this._step = 0;
    this._applyBass();
  }

  setArp(patch) {
    Object.assign(this.arp, patch);
    this._step = 0;
  }

  // called from the suite's onChord — the bass takes the new root
  chordChanged() {
    this._step = 0;
    this._applyBass();
  }

  _applyBass() {
    const wantBass = this.complexity >= 2 && this.audio.suiteActive &&
      this.audio.suiteFreqs.length;
    this.audio.setBassNote(wantBass ? bassRegister(this.audio.suiteFreqs[0]) : null);
  }

  update(dt) {
    if (this.complexity < 3 || !this.audio.suiteActive || !this.audio.engaged) return;
    const tones = this.audio.suiteFreqs;
    if (!tones.length) return;
    const steps = arpSteps(tones.length, this.arp, this.suite.chordIndex);
    const interval = 60 / this.suite.bpm / this.arp.subdiv;
    this._timer += dt;
    while (this._timer >= interval) {
      this._timer -= interval;
      const [idx, oct] = steps[this._step % steps.length];
      const f = tones[Math.min(idx, tones.length - 1)] * Math.pow(2, oct);
      // the arc leans into the beat: first step of the pattern is fuller
      const level = this._step % steps.length === 0 ? 1 : 0.72;
      this.audio.figureNote(f, interval * 2 * this.arp.gate, level);
      this._step++;
    }
  }
}
