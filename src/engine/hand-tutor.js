// THE TUTOR — HANDMADE learns you the grammar (contract §9 progression).
//
// A guided loop for the three load-bearing gestures — PINCH, FIST, OPEN — each
// taught the same way: DEMONSTRATE (a ghost hand performs it) → PRACTICE (you
// copy it, and SOMA confirms) → EXERCISE (one sonic task) → DONE, then the next
// étude. A newcomer completes É·01–É·03 unassisted, and the four-layer readout
// confirms every stage as it happens.
//
// This is a pure state machine: it READS the live protocol each frame and
// advances; it never mutates the field itself (the student's own hand does that
// through the ordinary grammar). Progress is kept locally — a future migration
// reports it via `intent` for the store to persist (contract §12: B never
// writes storage); it is not persisted here, by design.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

// the first three glyphs, in the order a hand learns them. `hold` (seconds) is
// the sustained-within-tolerance target of the étude's exercise.
export const ETUDES = Object.freeze([
  {
    id: 'e01', glyph: 'pinch', name: 'PINCH', title: 'SHAPE THE IRIS',
    demo: 'a pinch shapes one object with precision',
    task: 'ENTER APERTURE, THEN PINCH TO SHAPE IT',
    hold: 6,
  },
  {
    id: 'e02', glyph: 'fist', name: 'FIST', title: 'HOLD AND MARK',
    demo: 'a closed fist holds the sound and files a state mark',
    task: 'CLOSE A FIST TO HOLD THE SOUND',
  },
  {
    id: 'e03', glyph: 'home', name: 'OPEN', title: 'RELEASE AT HOME',
    demo: 'an open palm over HOME lets the sound go',
    task: 'ENTER A STATION, THEN OPEN YOUR HAND OVER HOME',
  },
]);

const DEMO_SEC = 5;      // the ghost performs for this long before your turn
const DONE_SEC = 2.2;    // a beat to read COMPLETE before the next étude

export class HandTutor {
  constructor() {
    this.active = false;
    this.index = 0;
    this.stage = 'idle';       // idle · demonstrate · practice · exercise · done · complete
    this.progress = 0;         // 0..1 within the current stage
    this.instruction = '';
    this.demoAmt = 0;          // 0 open … 1 full gesture — drives the ghost hand
    this.completed = new Set();
    this._stageSince = 0;
    this._holdAcc = 0;
    this._marksAt = -1;
    this._lastNow = 0;
  }

  get etude() { return ETUDES[this.index] || null; }
  get total() { return ETUDES.length; }

  start(now = 0) { this.active = true; this.index = 0; this.completed = new Set(); this._enter('demonstrate', now); }
  stop() { this.active = false; this.stage = 'idle'; this.progress = 0; }
  toggle(now = 0) { if (this.active) this.stop(); else this.start(now); }

  _enter(stage, now) {
    this.stage = stage;
    this._stageSince = now;
    this._lastNow = now;
    this.progress = 0;
    if (stage === 'exercise') { this._holdAcc = 0; this._marksAt = -1; }
  }

  _advance(now) {
    if (this.index < ETUDES.length - 1) { this.index++; this._enter('demonstrate', now); }
    else this._enter('complete', now);
  }

  // read the protocol, advance the machine. `now` in seconds.
  update(protocol, now) {
    if (!this.active) return;
    const e = this.etude;
    switch (this.stage) {
      case 'demonstrate': {
        const phase = ((now - this._stageSince) / 1.6) % 1;   // the ghost loops ~1.6s
        this.demoAmt = 1 - Math.abs(1 - 2 * phase);           // open → gesture → open
        this.progress = clamp((now - this._stageSince) / DEMO_SEC);
        this.instruction = e.demo;
        if (now - this._stageSince >= DEMO_SEC) this._enter('practice', now);
        break;
      }
      case 'practice':
        this.demoAmt = 0.35;                                  // a faint reference under your hand
        this.instruction = e.task;
        if (this._recognized(protocol, e)) this._enter('exercise', now);
        break;
      case 'exercise':
        this.demoAmt = 0;
        this._exercise(protocol, e, now);
        break;
      case 'done':
        this.instruction = `${e.name} — COMPLETE`;
        this.progress = 1;
        if (now - this._stageSince >= DONE_SEC) this._advance(now);
        break;
      case 'complete':
        this.instruction = 'TUTOR COMPLETE — THE GRAMMAR IS YOURS';
        this.progress = 1;
        break;
    }
    this._lastNow = now;
  }

  // the student has performed the étude's gesture at all (demo → exercise)
  _recognized(p, e) {
    if (e.glyph === 'pinch') return p.grabbed === true;               // a pinch that engaged in a station
    if (e.glyph === 'fist')  return p.held === true || p.pose === 'fist';
    if (e.glyph === 'home')  return p.phase === 'playing';            // in a station, ready to release home
    return false;
  }

  // the sonic task — sets progress, completes the étude when met
  _exercise(p, e, now) {
    const dt = Math.max(0, Math.min(0.1, now - this._lastNow));
    if (e.glyph === 'pinch') {
      const inAperture = !!(p.station && p.station.id === 'aperture' && p.grabbed);
      const v = p.values.aperture;
      const near = inAperture && Math.abs(v.cutoff - 2600) < 450 && Math.abs(v.resonance - 1.4) < 0.7;
      this._holdAcc = near ? this._holdAcc + dt : Math.max(0, this._holdAcc - dt * 0.5);
      this.progress = clamp(this._holdAcc / e.hold);
      this.instruction = inAperture
        ? `HOLD NEAR 2600 HZ · Q 1.4 — ${Math.round(this.progress * 100)}%`
        : 'ENTER APERTURE AND PINCH TO SHAPE THE IRIS';
      if (this.progress >= 1) this._complete(now);
    } else if (e.glyph === 'fist') {
      if (this._marksAt < 0) this._marksAt = p.marks.length;
      const filed = p.marks.length > this._marksAt;
      this.progress = filed ? 1 : (p.held ? clamp((now - this._stageSince) / 0.65) : 0);
      this.instruction = filed ? 'A MARK IS FILED' : 'KEEP THE FIST CLOSED TO FILE A MARK';
      if (filed) this._complete(now);
    } else if (e.glyph === 'home') {
      const released = p.phase === 'home';
      this.progress = released ? 1 : (p._releasing ? clamp((now - (p._homeSince || now)) / 0.80) : 0);
      this.instruction = released ? 'THE SOUND IS RELEASED' : 'OPEN YOUR HAND OVER HOME TO RELEASE';
      if (released) this._complete(now);
    }
  }

  _complete(now) { this.completed.add(this.etude.id); this._enter('done', now); }
}
