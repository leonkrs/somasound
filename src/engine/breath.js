// The breath clock. Runs whether or not audio is engaged — the
// instrument respires at standby. All ambient motion in the lenses is
// subordinated to this clock (Manifesto §05).

export class BreathClock {
  constructor() {
    this.inhale = 4;   // seconds
    this.hold = 0;
    this.exhale = 6;
    this.t = 0;        // seconds into current cycle
    this.value = 0;    // 0 = fully exhaled, 1 = fully inhaled (smoothed)
    this.phase = 'EX'; // IN | HOLD | EX
    this.cyclePhase = 0; // 0..1 through the whole cycle
  }

  setRatio(inhale, hold, exhale) {
    this.inhale = inhale;
    this.hold = hold;
    this.exhale = exhale;
    this.t = this.t % this.total();
  }

  total() { return this.inhale + this.hold + this.exhale; }

  update(dt) {
    const T = this.total();
    this.t = (this.t + dt) % T;
    this.cyclePhase = this.t / T;

    let raw;
    if (this.t < this.inhale) {
      this.phase = 'IN';
      raw = this.t / this.inhale;
    } else if (this.t < this.inhale + this.hold) {
      this.phase = 'HOLD';
      raw = 1;
    } else {
      this.phase = 'EX';
      raw = 1 - (this.t - this.inhale - this.hold) / this.exhale;
    }
    // lungs are not linear — smooth the turnarounds
    this.value = raw * raw * (3 - 2 * raw);
  }
}
