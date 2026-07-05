// CYCLE — the painted loop. A step sequencer for effects, not notes:
// sixteen steps swept at eighth-note rate from the BPM, six effect
// lanes painted with intensity. What is painted MODULATES the operator's
// base settings and releases them when unpainted — the sequencer
// performs the instrument, it never rewrites it. Deterministic: the
// grid travels in the plate.

export const CYCLE_STEPS = 16;

export const CYCLE_ROWS = [
  { id: 'stutter',  label: 'STUTTER'  }, // rhythmic gain dips, sidechain-like
  { id: 'aperture', label: 'APERTURE' }, // the lowpass dips shut
  { id: 'echo',     label: 'ECHO'     }, // the delayed answer swells
  { id: 'chamber',  label: 'CHAMBER'  }, // the room grows
  { id: 'drive',    label: 'DRIVE'    }, // saturation leans in
  { id: 'shimmer',  label: 'SHIMMER'  }, // the high register breathes up
];

export class CycleEngine {
  constructor(audio, suite) {
    this.audio = audio;
    this.suite = suite;
    this.grid = new Float32Array(CYCLE_ROWS.length * CYCLE_STEPS);
    this.on = false;
    this.step = -1;
    this._t = 0;
    this._applied = false;
  }

  cell(r, c) { return this.grid[r * CYCLE_STEPS + c]; }
  setCell(r, c, v) { this.grid[r * CYCLE_STEPS + c] = Math.min(1, Math.max(0, v)); }
  clearRow(r) { for (let c = 0; c < CYCLE_STEPS; c++) this.setCell(r, c, 0); }
  clear() { this.grid.fill(0); }

  setOn(on) {
    this.on = on;
    if (!on) {
      this.step = -1;
      this._t = 0;
      this._release();
    }
  }

  // one step = an eighth note; the loop = eight beats
  stepDur() { return 60 / this.suite.bpm / 2; }

  update(dt) {
    if (!this.on || !this.audio.engaged || !this.audio.nodes) {
      if (this._applied) this._release();
      return;
    }
    this._t += dt;
    const dur = this.stepDur();
    while (this._t >= dur) {
      this._t -= dur;
      this.step = (this.step + 1) % CYCLE_STEPS;
      this._apply(dur);
    }
  }

  _apply(dur) {
    const v = r => this.grid[r * CYCLE_STEPS + this.step];
    this.audio.applyPerf({
      gateDip:    v(0),
      cutoffMul:  1 - v(1) * 0.82,
      echoAdd:    v(2) * 0.35,
      chamberAdd: v(3) * 0.40,
      driveDelta: v(4) * 0.9,
      shimmerAdd: v(5) * 0.55,
    }, dur);
    this._applied = true;
  }

  _release() {
    this._applied = false;
    this.audio.applyPerf(null, 0);
  }

  serialize() { return { on: this.on, grid: [...this.grid].map(x => Math.round(x * 100) / 100) }; }

  load(data) {
    if (!data) return;
    if (Array.isArray(data.grid) && data.grid.length === this.grid.length)
      data.grid.forEach((x, i) => { this.grid[i] = Math.min(1, Math.max(0, Number(x) || 0)); });
    this.setOn(!!data.on);
  }
}
