import test from 'node:test';
import assert from 'node:assert/strict';
import { HandProtocol, inferMudra, GRAMMAR_CODEX, STATIONS } from '../src/engine/hand-protocol.js';

function audioDouble() {
  const calls = [];
  const audio = {
    calls,
    engaged: false,
    voices: [
      { freq: 110, level: 0.5 },
      { freq: 165, level: 0.2 },
      { freq: 220, level: 0.14 },
    ],
    strike: () => Promise.resolve(),
  };
  for (const name of [
    'setCutoff', 'setResonance', 'setDrive', 'setChamber', 'setEcho',
    'setSuiteSpread', 'setShimmer', 'setBeatMode', 'setBeat', 'setVoice', 'setSculpt',
  ]) {
    audio[name] = (...args) => calls.push([name, ...args]);
  }
  return audio;
}

function hand({ x = 0.5, y = 0.5, pinch = 0, openness = 1.2, size = 0.16 } = {}) {
  return { m: { sx: x, py: y, pinch, openness, size }, ext: [0.8, 1.2, 1.2, 1.2, 1.2], lm: null, pose: 'open' };
}

const baseSignals = () => ({ pitch: 0.5, brightness: 0.5, intensity: 0.5, pinch: 0, span: 0.18, motion: 0, relation: 'SOLO' });

// build real 21-point landmarks with the thumb tip near a chosen fingertip, so
// _readFinger detects that finger (index 8 / middle 12 / ring 16 / pinky 20)
const FTIP = { index: 8, middle: 12, ring: 16, pinky: 20 };
function lmPinch(tip) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  const spots = { 8: [0.40, 0.30], 12: [0.50, 0.28], 16: [0.60, 0.30], 20: [0.68, 0.34] };
  for (const t of [8, 12, 16, 20]) lm[t] = { x: spots[t][0], y: spots[t][1] };
  lm[4] = { x: spots[tip][0] + 0.01, y: spots[tip][1] + 0.01 };   // thumb meets that finger
  return lm;
}
function fingerHand(finger, x = 0.5, y = 0.5) {
  return { m: { sx: x, py: y, pinch: 0.9, size: 0.16, openness: 1.2 }, ext: [], lm: lmPinch(FTIP[finger]), pose: 'open' };
}

test('HOME is an acoustically neutral menu while its signals remain readable', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.pose = 'open';
  p.observed = [hand({ x: 0.7, y: 0.3 })];
  p.primaryIndex = 0;
  p.signals = { ...baseSignals(), pitch: 0.7, brightness: 0.3, intensity: 0.6 };
  p._applyContinuous();
  assert.equal(audio.calls.length, 0, 'searching the menu never changes the sounding field');
  assert.equal(p.phase, 'home');
  const searching = hand({ x: 0.05, y: 0.95 });
  p._updateHome(searching);
  assert.equal(p.intention, 'THE FIELD HOLDS WHILE YOU CHOOSE');
});

test('entering APERTURE gives movement only the filter iris', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(0);
  p.pose = 'open';
  p.observed = [hand({ x: 0.7, y: 0.3 })];
  p.primaryIndex = 0;
  p.signals = { ...baseSignals(), pitch: 0.7, brightness: 0.3, intensity: 0.6 };
  p._applyContinuous();
  assert.deepEqual(audio.calls.map(call => call[0]), ['setCutoff', 'setResonance']);
});

test('the four menu objects own disjoint acoustic surfaces', () => {
  const cases = [
    { index: 0, hands: [hand({ x: 0.7, y: 0.3 })], calls: ['setCutoff', 'setResonance'] },
    { index: 1, hands: [hand({ x: 0.3, y: 0.4 }), hand({ x: 0.7, y: 0.4 })], calls: ['setChamber', 'setEcho', 'setSuiteSpread'] },
    { index: 2, hands: [hand({ x: 0.7, y: 0.3 })], calls: ['setSculpt', 'setVoice'] },
    { index: 3, hands: [hand({ x: 0.7, y: 0.3 })], calls: ['setVoice', 'setVoice', 'setVoice'] },
  ];
  for (const entry of cases) {
    const audio = audioDouble();
    const p = new HandProtocol();
    p.bind(audio);
    p.enterStation(entry.index);
    p.pose = 'open';
    p.observed = entry.hands;
    p.primaryIndex = 0;
    p.signals = { ...baseSignals(), pitch: 0.7, brightness: 0.7, intensity: 0.6, span: 0.55 };
    p._applyContinuous();
    assert.deepEqual(audio.calls.map(call => call[0]), entry.calls, p.station.id);
    if (p.station.id !== 'nodes') {
      const retunes = audio.calls.filter(call => call[0] === 'setVoice' && Number.isFinite(call[2]?.freq));
      assert.equal(retunes.length, 0, p.station.id + ' never changes pitch');
    }
  }
});

test('changing menu feature transfers ownership without leaking the previous mapping', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.pose = 'open';
  p.signals = { ...baseSignals(), pitch: 0.6, brightness: 0.8, intensity: 0.5, span: 0.5 };

  p.enterStation(3); // NODES
  p.observed = [hand({ x: 0.6, y: 0.3 })];
  p.primaryIndex = 0;
  p._applyContinuous();
  assert.ok(audio.calls.some(call => call[0] === 'setVoice' && Number.isFinite(call[2]?.freq)));

  audio.calls.length = 0;
  p.enterStation(1); // SPACE
  p.observed = [hand({ x: 0.3, y: 0.4 }), hand({ x: 0.7, y: 0.4 })];
  p.primaryIndex = 0;
  p._applyContinuous();
  assert.deepEqual(audio.calls.map(call => call[0]), ['setChamber', 'setEcho', 'setSuiteSpread']);

  audio.calls.length = 0;
  p.enterStation(0); // APERTURE
  p.observed = [hand({ x: 0.6, y: 0.3 })];
  p.primaryIndex = 0;
  p._applyContinuous();
  assert.deepEqual(audio.calls.map(call => call[0]), ['setCutoff', 'setResonance']);
});

test('two hands create binaural difference only inside NODES', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.pose = 'open';
  p.signals = { ...baseSignals(), pitch: 0.55, intensity: 0.5, span: 0.5 };
  p.observed = [hand({ x: 0.3, y: 0.4 }), hand({ x: 0.7, y: 0.4 })];
  p.primaryIndex = 0;

  p.enterStation(3); // NODES
  p._applyContinuous();
  assert.ok(audio.calls.some(call => call[0] === 'setBeatMode' && call[1] === 'binaural'));
  assert.ok(audio.calls.some(call => call[0] === 'setBeat'));
  assert.equal(Number.isFinite(p.values.nodes.beat), true);

  audio.calls.length = 0;
  p.enterStation(0); // APERTURE
  p._applyContinuous();
  assert.equal(audio.calls.some(call => call[0] === 'setBeat'), false);
  assert.equal(audio.calls.some(call => call[0] === 'setVoice' && Number.isFinite(call[2]?.freq)), false);
});

test('signals smooth toward the hand instead of snapping', () => {
  const p = new HandProtocol();
  p.signals.pitch = 0;
  const h = hand({ x: 1, y: 0.5 });
  p.observed = [h];
  p.primaryIndex = 0;
  p._lastPalm = null;
  p._readSignals(h, 1);
  const first = p.signals.pitch;
  assert.ok(first > 0 && first < 1, 'a single frame moves partway, not all the way');
  p._readSignals(h, 1.05);
  assert.ok(p.signals.pitch > first && p.signals.pitch < 1, 'it keeps gliding toward the target');
});

test('grab latches with pinch hysteresis (0.68 on, 0.55 off)', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(0);
  p.pose = 'open';
  const grab = pinch => {
    p._now += 0.1;
    const h = hand({ x: 0.6, y: 0.3, pinch });
    p.observed = [h];
    p.primaryIndex = 0;
    p._updatePlaying(h);
    return p.grabbed;
  };
  assert.equal(grab(0.50), false, 'below the engage threshold');
  assert.equal(grab(0.70), true, 'engages above 0.68');
  assert.equal(grab(0.60), true, 'holds inside the hysteresis band');
  assert.equal(grab(0.50), false, 'releases below 0.55');
});

test('one hand enters every station, including relational ones', () => {
  const p = new HandProtocol();
  const h = hand({ x: 0.50, y: 0.19 }); // the SPACE position (declared 2-hand)
  p.observed = [h];
  p.primaryIndex = 0;
  p._now = 1;
  p._updateHome(h);
  p._now = 1.8;
  p._updateHome(h);
  assert.equal(p.phase, 'playing', 'a single hand enters after the dwell');
  assert.equal(p.station.id, 'space');
  assert.doesNotMatch(p.intention, /HANDS REQUIRED/, 'entry never demands a second hand');
});

// GRAMMAR 2.10: a selected object may never be silent. SPACE used to refuse one
// hand entirely, which made it selectable but unplayable; now one hand already
// sets the room and the second hand ADDS echo and width.
test('a relational station shapes the room with one hand and deepens with a second', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(1); // space
  p.pose = 'open';
  const one = hand({ x: 0.6, y: 0.3, pinch: 0.9 });
  p.observed = [one];
  p.primaryIndex = 0;
  p._now = 1;
  p._updatePlaying(one);
  assert.equal(p.grabbed, true, 'one hand already owns the room');
  assert.ok(audio.calls.map(c => c[0]).includes('setChamber'), 'one hand moves the room');
  assert.match(p.phrase, /SECOND HAND/, 'the second hand is offered, not required');
  const two = hand({ x: 0.4, y: 0.3, pinch: 0.9 });
  p.observed = [two, one];
  p.primaryIndex = 1;
  p._now = 2;
  p._updatePlaying(one);
  assert.ok(audio.calls.map(c => c[0]).includes('setChamber'), 'two hands set the room');
});

test('a fist holds the sound and files a state mark, not a sounding layer', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(0);
  p.pose = 'fist';
  p.signals = baseSignals();
  p._applyContinuous();
  assert.equal(audio.calls.length, 0, 'a fist holds: the continuous bed does not move the sound');
  const h = hand({ x: 0.6, y: 0.4 });
  p.observed = [h];
  p.primaryIndex = 0;
  p._now = 1;
  p._updateFreeze(h);
  assert.equal(p.held, true, 'the fist holds immediately');
  p._now = 1.7;
  p._updateFreeze(h);
  assert.equal(p.marks.length, 1, 'the dwell files exactly one mark');
  assert.equal(p.phrase, 'A MARK FILED FROM THIS STATE', 'the readout does not promise recall before recall exists');
  assert.equal(p.marks[0].station, 'aperture');
  assert.match(p.intention, /MARKED/);
  assert.doesNotMatch(p.phrase, /LAYER/i, 'never claims an independent sounding layer');
});

test('losing the hand resets the transient timers', () => {
  const p = new HandProtocol();
  p._fistSince = 5;
  p._hoverSince = 5;
  p._homeSince = 5;
  p._grabLatch = true;
  p.held = true;
  p._primaryAnchor = { x: 0.5, y: 0.5 };
  p.ingest([], 6000, 1); // tracking lost
  assert.equal(p._fistSince, 0);
  assert.equal(p._hoverSince, 0);
  assert.equal(p._homeSince, 0);
  assert.equal(p._grabLatch, false);
  assert.equal(p.held, false);
  assert.equal(p._primaryAnchor, null);
});

test('a focused aperture grab shapes only the iris parameters', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(0);
  const primary = hand({ x: 0.7, y: 0.2, pinch: 0.92 });
  p.observed = [primary];
  p.primaryIndex = 0;
  p.pose = 'open';
  p._now = 1;
  p._updatePlaying(primary); // station refine only - the bed lives in ingest()
  assert.deepEqual(audio.calls.map(c => c[0]), ['setCutoff', 'setResonance']);
});

test('a released horizontal swipe navigates without clearing marks', () => {
  const p = new HandProtocol();
  p.enterStation(0);
  p.marks.push({ station: 'aperture' });
  p.pose = 'open';
  p._now = 1.1;
  p._lastPalm = { x: 0.2, y: 0.5, t: 1 };
  const moved = p._updateSwipe(hand({ x: 0.5, y: 0.5 }));
  assert.equal(moved, true);
  assert.equal(p.station.id, 'space');
  assert.equal(p.marks.length, 1);
});

// ---- the four-layer feedback (contract §9) ----

test('a present hand at HOME reads a neutral selection state', () => {
  const p = new HandProtocol();
  p.observed = [hand({ x: 0.6, y: 0.4 })];
  p.primaryIndex = 0;
  p.hoverIndex = -1;
  p.confidence = 0.5;
  p._composeFeedback();
  assert.equal(p.feedback.gesture, 'READY');
  const line = p.readout();
  assert.match(line, /^READY \d+% — FIELD HOLDS — ENTER A STATION$/, 'HOME states its neutral boundary');
});

test('hovering a station reads ENTER with the station and its hold progress', () => {
  const p = new HandProtocol();
  p.observed = [hand({ x: 0.24, y: 0.28 })];
  p.primaryIndex = 0;
  p.hoverIndex = 0;            // APERTURE
  p.hoverProgress = 0.5;
  p._composeFeedback();
  assert.equal(p.feedback.gesture, 'ENTER');
  assert.match(p.readout(), /ENTER \d+% — APERTURE · FILTER IRIS — HOLD 50%/);
});

test('a grabbed aperture reads PINCH with the live iris parameter', () => {
  const p = new HandProtocol();
  p.enterStation(0);          // APERTURE
  p.observed = [hand({ x: 0.7, y: 0.2, pinch: 0.9 })];
  p.primaryIndex = 0;
  p.grabbed = true;
  p.confidence = 0.82;
  p._composeFeedback();
  assert.equal(p.feedback.gesture, 'PINCH');
  assert.match(p.readout(), /PINCH 82% — APERTURE · FILTER IRIS — IRIS \d+ HZ · Q [\d.]+/);
});

test('a borderline pinch reads UNCERTAIN rather than guessing a glyph', () => {
  const p = new HandProtocol();
  p.enterStation(0);
  p.observed = [hand({ x: 0.6, y: 0.3, pinch: 0.55 })];
  p.primaryIndex = 0;
  p.grabbed = false;
  p.grabConfidence = 0.55;    // inside the hysteresis band
  p.confidence = 0.55;
  p._composeFeedback();
  assert.equal(p.feedback.uncertain, true);
  assert.equal(p.readout(), 'UNCERTAIN 55% — HOLD THE SHAPE');
});

test('a lost hand keeps the readout line — it never disappears', () => {
  const p = new HandProtocol();
  p.observed = [];
  p._composeFeedback();
  assert.equal(p.feedback.gesture, 'NO HAND');
  assert.equal(p.readout(), 'NO HAND — THE LAST STATE HOLDS');
});

// ---- finger-addressable facets (the instrument reframe) ----

test('a finger-pinch addresses its facet: index/middle/ring/pinky', () => {
  // space is relational (two hands to shape), so a solo pinch selects it but
  // cannot grip it — the other three grip one-handed
  for (const [finger, facet, oneHand] of [['index', 'aperture', true], ['middle', 'space', false], ['ring', 'spectrum', true], ['pinky', 'nodes', true]]) {
    const audio = audioDouble();
    const p = new HandProtocol();
    p.bind(audio);
    const h = fingerHand(finger);
    p.observed = [h]; p.primaryIndex = 0; p._now = 1;
    const owned = p._updateFingerFacet(h);
    assert.equal(owned, true, `${finger} owns the frame`);
    assert.equal(p.station.id, facet, `${finger} addresses ${facet}`);
    assert.equal(p._gripFinger, finger, `${finger} is the grip finger`);
    assert.equal(p.phase, 'playing', `${facet} is entered`);
    if (oneHand) assert.equal(p.grabbed, true, `${facet} grips one-handed`);
  }
});

test('opening releases the finger grip without leaving the selected station', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  const h = fingerHand('index');
  p.observed = [h]; p.primaryIndex = 0; p._now = 1;
  p._updateFingerFacet(h);
  assert.equal(p.phase, 'playing', 'a finger-pinch entered the facet');
  const open = { m: { sx: 0.5, py: 0.5, pinch: 0, size: 0.16 }, lm: lmPinch(8), pose: 'open' };
  open.lm[4] = { x: 0.15, y: 0.62 };                 // thumb far from every fingertip
  const owned = p._updateFingerFacet(open);
  assert.equal(owned, false, 'an open hand yields the frame to the bed');
  assert.equal(p.phase, 'playing', 'opening releases the grip without leaving the selected station');
  assert.equal(p.station.id, 'aperture', 'the selected object remains stable');
  assert.equal(p._gripFinger, null, 'the finger address is released');
});

test('inside a station every finger pinch shapes the selected object instead of re-addressing', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(2, 'SHORTCUT'); // SPECTRUM
  p.pose = 'open';
  const indexPinch = fingerHand('index', 0.7, 0.25); // would address APERTURE at HOME
  p.observed = [indexPinch]; p.primaryIndex = 0; p._now = 1;
  assert.equal(p._updateFingerFacet(indexPinch), false, 'finger addressing is HOME-only');
  p._updatePlaying(indexPinch);
  assert.equal(p.station.id, 'spectrum', 'the pinned station owns the pinch');
  assert.ok(audio.calls.some(call => call[0] === 'setSculpt'), 'the selected station is shaped');
});

test('an open palm away from HOME stays inside the selected station', () => {
  const p = new HandProtocol();
  p.enterStation(2); // SPECTRUM
  p.pose = 'open';
  const open = hand({ x: 0.55, y: 0.55, pinch: 0 });
  p.observed = [open]; p.primaryIndex = 0; p._now = 1;
  p._updatePlaying(open);
  assert.equal(p.phase, 'playing');
  assert.equal(p.station.id, 'spectrum');
});

test('a test stub with no landmarks never triggers a finger grip', () => {
  const p = new HandProtocol();
  const owned = p._updateFingerFacet(hand({ pinch: 0.9 }));  // lm: null
  assert.equal(owned, false, 'no landmarks -> the spatial fallback still owns it');
});

// ---- law 7: two-hand relations (MIRROR / COUNTERPOINT / BIND) ----

test('the second hand\'s pose names the relation', () => {
  const p = new HandProtocol();
  p.primaryIndex = 0;
  const mk = (pose, pinch) => ({ m: { sx: 0.6, py: 0.5, pinch }, ext: [], lm: null, pose });
  // primary is index 0, the relation hand is index 1
  p.observed = [mk('open', 0.1), mk('open', 0.1)];
  p._now = 1;
  p._readRelation();
  assert.equal(p.relation, 'MIRROR', 'an open second hand is a mirror');
  p.observed = [mk('open', 0.1), mk('open', 0.8)];
  p._now = 1.2;
  p._readRelation();
  p._now = 1.4;
  p._readRelation();
  assert.equal(p.relation, 'COUNTERPOINT', 'a pinched second hand is counterpoint');
  p.observed = [mk('open', 0.1), mk('fist', 0.1)];
  p._now = 1.6;
  p._readRelation();
  p._now = 1.8;
  p._readRelation();
  assert.equal(p.relation, 'BIND', 'a fisted second hand binds');
  p.observed = [mk('open', 0.1)];
  p._now = 2.2;
  p._readRelation();
  assert.equal(p.relation, 'SOLO', 'one hand is solo');
});

test('a relation survives one brief missed second-hand observation', () => {
  const p = new HandProtocol();
  const mk = x => ({ m: { sx: x, py: 0.5, pinch: 0.1 }, ext: [], lm: null, pose: 'open' });
  p.primaryIndex = 0;
  p.observed = [mk(0.4), mk(0.7)];
  p._now = 1;
  p._readRelation();
  assert.equal(p.relation, 'MIRROR');
  p.observed = [mk(0.4)];
  p._now = 1.1;
  p._readRelation();
  assert.equal(p.relation, 'MIRROR', 'a short tracking miss does not flicker to solo');
  p._now = 1.4;
  p._readRelation();
  assert.equal(p.relation, 'SOLO', 'a sustained loss honestly returns to solo');
});

test('COUNTERPOINT drives an independent partner voice from the second hand', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.note = { midi: 57, freq: 220, word: 'VOICE' };
  p.relation = 'COUNTERPOINT';
  p.relationHand = { m: { sx: 0.9, py: 0.2, pinch: 0.8 } }; // high + bright
  p._applyPartner(audio);
  const partner = audio.calls.filter(c => c[0] === 'setVoice' && c[1] === audio.voices.length - 1);
  assert.ok(partner.length, 'the last voice is driven as the partner');
  assert.ok(partner[0][2].freq > 0 && partner[0][2].on === true);
});

test('BIND captures the interval once, then tracks the primary in parallel', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.relation = 'BIND';
  p.relationHand = { m: { sx: 0.7, py: 0.3, pinch: 0.1 } };
  p.note = { midi: 57, freq: 200, word: 'VOICE' };
  p._applyPartner(audio);
  const ratio = p._bindRatio;
  assert.ok(ratio > 0, 'an interval ratio is captured');
  // the primary moves; the partner should follow at the SAME ratio
  p.note = { midi: 60, freq: 400, word: 'VOICE' };
  audio.calls.length = 0;
  p._applyPartner(audio);
  assert.equal(p._bindRatio, ratio, 'the ratio is not recaptured while bound');
  const partner = audio.calls.find(c => c[0] === 'setVoice' && c[1] === audio.voices.length - 1);
  assert.ok(Math.abs(partner[2].freq - 400 * ratio) < 1, 'the partner tracks the primary in parallel');
});

// ---- the grammar dictionary (codex) ----

test('the codex documents every station and stays well-formed', () => {
  assert.ok(Array.isArray(GRAMMAR_CODEX) && GRAMMAR_CODEX.length >= 3);
  const stationSection = GRAMMAR_CODEX.find(s => s.title.startsWith('STATIONS'));
  assert.ok(stationSection, 'the codex has a STATIONS section');
  const glyphs = stationSection.rows.map(r => r.glyph);
  for (const st of STATIONS) assert.ok(glyphs.includes(`station:${st.id}`), `${st.id} is in the codex`);
  for (const sec of GRAMMAR_CODEX)
    for (const row of sec.rows) {
      assert.equal(typeof row.glyph, 'string');
      assert.ok(row.name && row.meaning, 'every row names a glyph and its meaning');
    }
});

test('M-01 is contact plus three extended fingers, not a finger count alone', () => {
  const contact = hand({ pinch: 0.92 });
  contact.ext = [0.7, 0.7, 1.2, 1.2, 1.2];
  const mudra = inferMudra([contact]);
  assert.equal(mudra.code, 'M-01');
  assert.ok(mudra.confidence > 0.6);
  contact.m.pinch = 0.1;
  assert.equal(inferMudra([contact]).code, null);
});

// ---- RETURN: a still pinch lets go (grammar 2.11) ----
// A pinch means "hold this". Moving while pinched shapes; holding it still asks
// nothing, so the instrument lets go back to the constellation. Vertical flicks
// cannot carry the return because every object reads vertical movement.

function inStation(p, station = 0) {
  p.enterStation(station);
  p._now = 10;
  p.pose = 'open';
  p.primaryIndex = 0;
  return p;
}

// hold a still pinch for `seconds`, one frame per 0.1s, returning the protocol
function holdStillPinch(p, seconds, motion = 0) {
  const primary = hand({ x: 0.5, y: 0.5, pinch: 0.9 });
  p.observed = [primary];
  p._grabLatch = true;
  for (let t = 0; t <= seconds; t += 0.1) {
    p._now = 10 + t;
    p.signals = { ...baseSignals(), motion };
    p.grabbed = true;
    if (p._updateReturn()) { if (p.phase === 'home') return p; }
  }
  return p;
}

test('a pinch held still returns to the menu', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  inStation(p, 0);
  p._returnArmed = true;              // already shaped or released once
  holdStillPinch(p, 1.0);
  assert.equal(p.phase, 'home', 'stillness lets go');
  assert.equal(p.stationIndex, -1);
});

test('the pinch that entered cannot be the pinch that leaves', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  inStation(p, 0);                    // enterStation disarms the return
  holdStillPinch(p, 1.5);
  assert.equal(p.phase, 'playing', 'entering then holding still does not eject');
});

test('moving while pinched shapes and never returns', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  inStation(p, 0);
  p._returnArmed = true;
  holdStillPinch(p, 2.0, 0.4);        // clearly moving
  assert.equal(p.phase, 'playing', 'shaping always wins');
  assert.equal(p.returnProgress, 0, 'no return is ever previewed while moving');
});

test('releasing the pinch arms the return and cancels any progress', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  inStation(p, 0);
  p.grabbed = false;
  p.signals = { ...baseSignals(), motion: 0 };
  assert.equal(p._updateReturn(), false, 'an open hand is not returning');
  assert.equal(p._returnArmed, true, 'releasing arms the next still pinch');
  assert.equal(p.returnProgress, 0);
});

test('the return is previewed as a percentage before it commits', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  inStation(p, 0);
  p._returnArmed = true;
  const primary = hand({ x: 0.5, y: 0.5, pinch: 0.9 });
  p.observed = [primary];
  p.grabbed = true;
  p.signals = { ...baseSignals(), motion: 0 };
  p._now = 10; p._updateReturn();
  p._now = 10.4; p._updateReturn();
  assert.match(p.intention, /^RETURN \d+%$/, 'the operator sees it coming');
  assert.ok(p.returnProgress > 0 && p.returnProgress < 1, 'mid-commit, not yet home');
  assert.equal(p.phase, 'playing');
});

test('a vertical flick is not a verb — every object reads vertical', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  p.enterStation(0);
  p.pose = 'open';
  p._now = 10;
  p._lastSwipe = -Infinity;
  p._lastPalm = { x: 0.5, y: 0.5, t: 9.9 };
  const primary = hand({ x: 0.5, y: 0.8 });   // fast downward
  p.observed = [primary];
  p.primaryIndex = 0;
  assert.equal(p._updateSwipe(primary), false, 'down does not navigate');
  assert.equal(p.phase, 'playing');
});

test('a sideways swipe still traverses objects', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  p.enterStation(0);
  p.pose = 'open';
  p._now = 10;
  p._lastSwipe = -Infinity;
  p._lastPalm = { x: 0.5, y: 0.5, t: 9.9 };
  const primary = hand({ x: 0.8, y: 0.5 });
  p.observed = [primary];
  p.primaryIndex = 0;
  assert.equal(p._updateSwipe(primary), true);
  assert.equal(p.stationIndex, 1, 'moved to the next object');
});

test('returning with the hand still closed does not re-enter an object', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  p.enterStation(0);
  p.releaseHome();
  p._now = 11;
  const closed = fingerHand('index');
  p.observed = [closed];
  p.primaryIndex = 0;
  assert.equal(p._updateFingerFacet(closed), false, 'a closed hand cannot choose');
  assert.equal(p.phase, 'home', 'the constellation holds');
  const open = hand({ x: 0.5, y: 0.5 });
  open.lm = null;
  p.observed = [open];
  p._updateFingerFacet(open);
  p.observed = [closed];
  assert.equal(p._updateFingerFacet(closed), true, 'after opening, addressing works');
  assert.equal(p.phase, 'playing');
});

// ---- SPACE: one hand already moves the room ----

test('one hand moves the room, and never the pitch', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(1);                       // SPACE
  const primary = hand({ x: 0.5, y: 0.2 });
  p.observed = [primary];
  p.primaryIndex = 0;
  p._applySpace();
  const names = audio.calls.map(c => c[0]);
  assert.ok(names.includes('setChamber'), 'the room answers one hand');
  assert.ok(!names.includes('setVoice'), 'SPACE never retunes');
  assert.ok(!names.includes('setBeat'), 'SPACE never beats');
  assert.ok(!names.includes('setSculpt'), 'SPACE never touches partials');
});

test('the second hand adds echo and width rather than enabling the room', () => {
  const audio = audioDouble();
  const p = new HandProtocol();
  p.bind(audio);
  p.enterStation(1);
  p.observed = [hand({ x: 0.35, y: 0.4 }), hand({ x: 0.65, y: 0.4 })];
  p.primaryIndex = 0;
  p._applySpace();
  const names = audio.calls.map(c => c[0]);
  assert.ok(names.includes('setChamber'));
  assert.ok(names.includes('setEcho'), 'echo arrives with the second hand');
  assert.ok(names.includes('setSuiteSpread'), 'width arrives with the second hand');
});

// ---- two hands are a relation, never a return (2.11.1) ----

test('a two-hand stretch never triggers the return', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  p.enterStation(1);                 // SPACE
  p._returnArmed = true;
  p._now = 10;
  // the anchor hand is pinched and still; the other pulls. Motion is read from
  // the primary alone, so without the two-hand guard this would eject.
  p.observed = [hand({ x: 0.35, y: 0.5, pinch: 0.9 }), hand({ x: 0.75, y: 0.5, pinch: 0.9 })];
  p.primaryIndex = 0;
  p.grabbed = true;
  for (let t = 0; t <= 1.5; t += 0.1) {
    p._now = 10 + t;
    p.signals = { ...baseSignals(), motion: 0 };
    p._updateReturn();
  }
  assert.equal(p.phase, 'playing', 'the stretch survives');
  assert.equal(p.returnProgress, 0, 'no return is previewed with two hands');
});

test('dropping the second hand restores the return', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  p.enterStation(1);
  p._returnArmed = true;
  p.observed = [hand({ x: 0.5, y: 0.5, pinch: 0.9 })];
  p.primaryIndex = 0;
  p.grabbed = true;
  for (let t = 0; t <= 1.0; t += 0.1) {
    p._now = 10 + t;
    p.signals = { ...baseSignals(), motion: 0 };
    if (p._updateReturn() && p.phase === 'home') break;
  }
  assert.equal(p.phase, 'home', 'one hand, still and pinched, still leaves');
});

// ---- NODES stay addressable (2.11.1) ----

test('nodes start far enough apart to be told apart by hand', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  p.enterStation(3);
  p._ensureNodes();
  for (let i = 0; i < p.nodes.length; i++) {
    for (let j = i + 1; j < p.nodes.length; j++) {
      const d = Math.hypot(p.nodes[i].x - p.nodes[j].x, p.nodes[i].y - p.nodes[j].y);
      assert.ok(d > 0.25, `nodes ${i} and ${j} are ${d.toFixed(2)} apart`);
    }
  }
});

test('a held node keeps its claim unless another is clearly nearer', () => {
  const p = new HandProtocol();
  p.bind(audioDouble());
  p.enterStation(3);
  p._ensureNodes();
  p.nodes[0].x = 0.40; p.nodes[0].y = 0.50;
  p.nodes[1].x = 0.46; p.nodes[1].y = 0.50;   // drifted close together
  p.selectedNode = 0;
  p._wasGrabbed = false;
  // hand sits between them, near the midpoint — node 0 keeps its claim
  const near = hand({ x: 0.43, y: 0.50, pinch: 0.9 });
  p.observed = [near];
  p.primaryIndex = 0;
  p._applyNodes(near);
  assert.equal(p.values.nodes.selected, 0, 'jitter does not trade the selection');

  // decisively nearer node 1 — now it may steal
  p.nodes[0].x = 0.40; p.nodes[0].y = 0.50;
  p.nodes[1].x = 0.46; p.nodes[1].y = 0.50;
  p.selectedNode = 0;
  p._wasGrabbed = false;
  const clear = hand({ x: 0.45, y: 0.50, pinch: 0.9 });
  p.observed = [clear];
  p._applyNodes(clear);
  assert.equal(p.values.nodes.selected, 1, 'a clear intention still switches');
});
