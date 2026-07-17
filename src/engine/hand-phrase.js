// THE PHRASE — HANDMADE's compositional unit (STATE → PHRASE → RELATION).
//
// A state is where you left the field. A PHRASE is the trajectory that got it
// there: a short sequence of movement, focus and commitment read as one musical
// object. This recorder keeps a rolling trace of the sounding hand — the
// handprint — and, when the fist inscribes, freezes the preceding trajectory
// into a Phrase that can be seen, replayed, and developed.
//
// The eighth law lives here: returning to a phrase DEVELOPS it, it does not
// reset it. Inscribing over an existing station's phrase deepens it (a new
// generation) rather than filing a duplicate.
//
// Pure and clock-injected — the caller passes `now` (seconds); nothing here
// reads a clock, so a phrase round-trips bit-for-bit in a test.

function lerp(a, b, t) { return a + (b - a) * t; }

// linear-interpolate the recorded trajectory at local time t (seconds from 0)
export function sampleAt(points, t) {
  if (!points.length) return null;
  if (t <= points[0].t) return points[0];
  const last = points[points.length - 1];
  if (t >= last.t) return last;
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) lo = mid; else hi = mid;
  }
  const a = points[lo], b = points[hi];
  const span = b.t - a.t || 1;
  const k = (t - a.t) / span;
  const p = a.params, q = b.params;
  return {
    t,
    x: lerp(a.x, b.x, k),
    y: lerp(a.y, b.y, k),
    pinch: lerp(a.pinch, b.pinch, k),
    intensity: lerp(a.intensity, b.intensity, k),
    station: k < 0.5 ? a.station : b.station,
    pose: k < 0.5 ? a.pose : b.pose,
    event: b.event || null,
    params: {
      cutoff: lerp(p.cutoff, q.cutoff, k),
      resonance: lerp(p.resonance, q.resonance, k),
      drive: lerp(p.drive, q.drive, k),
      chamber: lerp(p.chamber, q.chamber, k),
      echo: lerp(p.echo, q.echo, k),
      spread: lerp(p.spread, q.spread, k),
    },
  };
}

export class PhraseRecorder {
  constructor({ maxSeconds = 14, maxPhrases = 6, minPoints = 4 } = {}) {
    this.maxSeconds = maxSeconds;
    this.maxPhrases = maxPhrases;
    this.minPoints = minPoints;
    this.trace = [];          // rolling recent samples — the live handprint
    this.phrases = [];        // inscribed phrases, most recent first
    this.replaying = null;    // { phrase, startedAt } while a ghost retraces
    this._segmentStart = 0;   // where the current phrase began (last enter/release)
  }

  // one trace sample per frame while a hand is sounding
  sample(s) {
    this.trace.push(s);
    const cutoff = s.t - this.maxSeconds;
    let i = 0;
    while (i < this.trace.length && this.trace[i].t < cutoff) i++;
    if (i) this.trace.splice(0, i);
  }

  // a new phrase segment begins — entering a station, or releasing home
  markSegment(t) { this._segmentStart = t; }

  clearTrace() { this.trace = []; }

  get lastPhrase() { return this.phrases[0] || null; }

  // inscribe the trajectory since the segment began into a Phrase (held fist).
  // Law 8: if this station already carries a phrase, DEVELOP it (a deeper
  // generation) instead of duplicating.
  inscribe(t, station) {
    const raw = this.trace.filter(p => p.t >= this._segmentStart);
    if (raw.length < this.minPoints) return null;
    const t0 = raw[0].t;
    const points = raw.map(p => ({ ...p, t: p.t - t0 }));
    const duration = points[points.length - 1].t;

    const prior = this.phrases.find(ph => ph.station === station);
    if (prior) {
      prior.generations += 1;
      prior.points = points;
      prior.duration = duration;
      // lift the developed phrase back to the front
      this.phrases = [prior, ...this.phrases.filter(ph => ph !== prior)];
      return prior;
    }
    const phrase = { id: `ph-${Math.round(t * 1000)}`, station, duration, generations: 1, points };
    this.phrases.unshift(phrase);
    if (this.phrases.length > this.maxPhrases) this.phrases.pop();
    return phrase;
  }

  // law 8, earned: following a phrase well deepens it a generation
  develop(phrase) {
    if (!phrase) return null;
    phrase.generations = (phrase.generations || 1) + 1;
    this.phrases = [phrase, ...this.phrases.filter(p => p !== phrase)];
    return phrase;
  }

  startReplay(phrase, now) {
    if (!phrase || !phrase.points.length) return false;
    this.replaying = { phrase, startedAt: now };
    return true;
  }

  stopReplay() { this.replaying = null; }
  get isReplaying() { return !!this.replaying; }

  // the interpolated replay frame, or null when the ghost has finished. When it
  // finishes it clears itself, so the caller can drive audio straight from this.
  replayState(now) {
    if (!this.replaying) return null;
    const { phrase, startedAt } = this.replaying;
    const t = now - startedAt;
    if (t > phrase.duration) { this.replaying = null; return null; }
    const at = sampleAt(phrase.points, t);
    return at && { ...at, progress: phrase.duration ? t / phrase.duration : 1 };
  }
}
