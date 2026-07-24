// SOMA.TONE · SM-01 — the instrument loop.
// One phenomenon, seven lenses. The field persists; only the optics
// change. Lens switches crossfade (~900ms) with full state inherited
// mid-flight (Manifesto §05, Law 5).

import { AudioEngine } from './engine/audio.js';
import { AudioInputController } from './audio-input.js';
import { BreathClock } from './engine/breath.js';
import { SuiteEngine, SUITES } from './engine/suites.js';
import { Arranger } from './engine/arrange.js';
import { renderMix, renderStems, loopDuration } from './engine/render.js';
import { markWebDemo, webDemoActive, webAvailableInstruments, materialAllowed } from './web-demo.js';
import { initMidi } from './engine/midi.js';
import { Reading } from './engine/scan.js';
import { composeSeance, SeanceEngine, UNREAD } from './engine/seance.js';
import { EXPERIENCES } from './experiences.js';
import { PROVENANCE } from './provenance.js';
import { encodeWav } from './util/wav.js';
import { makeZip } from './util/zip.js';
import { decodeToken, filePlate } from './engine/record.js';
import {
  sealMoment, openMoment, EngineMismatch, momentLink, momentTokenFromURL,
  ENGINE, RECIPE_VERSION, normalizeLegacyRecipe,
} from './engine/moment.js';
import { BANKS as PANDORA_BANKS, derive as pandoraDerive, resolve as pandoraResolve, mintSeed as pandoraSeed } from './engine/pandora.js';
import { BREATH_PLANS } from './engine/breathplans.js';
import { getSession, saveSession } from './library.js';
import { buildControls } from './ui/controls.js';
import { buildInstrumentDepth } from './ui/instrument-depth.js';
import { mountSpine } from './ui/spine.js';
import {
  PLAYED as PLAYED_INSTRUMENTS, PLAY_MODES, PlayController,
  current as playedCurrent, validateLoopPlayed,
} from './played.js';
import { catalogueFieldPresentation, clampRailWidth } from './ui/library-flow.js';
import { PIG, wash } from './lenses/common.js';

import field from './lenses/field.js';
import topology from './lenses/topology.js';
import orbital from './lenses/orbital.js';
import cymatics from './lenses/cymatics.js';
import neural from './lenses/neural.js';
import magnetic from './lenses/magnetic.js';
import breathlens from './lenses/breathlens.js';
import specimen from './lenses/specimen.js';
import consolelens from './lenses/console.js';
import cyclelens from './lenses/cyclelens.js';
import chainlens from './lenses/chainlens.js';
import spatiallens from './lenses/spatial.js';
import handmadelens, { handProtocol } from './lenses/handmade.js';
import { CycleEngine } from './engine/cycle.js';
import { StateEngine } from './engine/state.js';
import { bus, WRITERS } from './core/bus.js';
import { FieldStore } from './core/store.js';
import { mountFooter } from './ui/truth/footer.js';
import { mountEntrance } from './entrance/entrance.js';
import {
  deliver, getLaunchDocument, isDesktop, listenForOpenDocument,
  normaliseNativeError, revealInFileManager,
} from './platform.js';
import { LaunchDocumentDeduper, SomaDocumentService } from './documents.js';
import { RecentSessions } from './recent.js';
import { RecoveryService, recoveryDecision } from './recovery.js';
import { mountFeatureLinks } from './features.js';

const LENSES = [
  field, topology, orbital, cymatics, neural, magnetic, breathlens,
  specimen, consolelens, cyclelens, chainlens, spatiallens, handmadelens,
];

mountFeatureLinks();

// ---------- state ----------
const audio = new AudioEngine();
const inputController = new AudioInputController(audio);
const breath = new BreathClock();
const suite = new SuiteEngine(audio);
const play = new PlayController(audio, {
  chordOffsets: () => suite.suite?.chords?.[suite.chordIndex]?.offsets
    ?? SUITES[0].chords[0].offsets,
  armPlayedLoop: bars => loopPlayedArm(bars),
  voiceCeiling: 24,
});
const arranger = new Arranger(audio, suite);
const seance = new SeanceEngine({ audio, suite, arranger, breath });
const cycle = new CycleEngine(audio, suite);
const stateEngine = new StateEngine(); // the closed loop — off until ADAPTIVE
const pokes = []; // { x, y, age } in aperture pixels
const recentSessions = new RecentSessions();
const launchDeduper = new LaunchDocumentDeduper();
let documentService = null;
let recoveryService = null;
let instrumentUi = null;

function showDesktopStatus(message, kind = 'info', hold = 4200, action = null) {
  const status = document.getElementById('desktop-status');
  if (!status) return;
  status.textContent = '';
  const span = document.createElement('span');
  span.textContent = message;
  status.appendChild(span);
  // an optional affordance — e.g. SHOW IN FOLDER on a filed take
  if (action?.label) {
    const btn = document.createElement('button');
    btn.className = 'ds-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => { try { action.onClick?.(); } catch { /* the affordance is best-effort */ } });
    status.appendChild(btn);
  }
  status.dataset.kind = kind;
  status.hidden = false;
  clearTimeout(showDesktopStatus.timer);
  if (hold) showDesktopStatus.timer = setTimeout(() => { status.hidden = true; }, hold);
}

function showOperationError(error, fallback) {
  const normal = normaliseNativeError(error, fallback);
  showDesktopStatus(normal.message || fallback, 'error', 7000);
}

// ---------- the FieldState store: single writer, the contract's spine ----------
// The store owns FieldState; anything that would shape a parameter publishes an
// `intent/param` and the store applies it (validated, clamped) to both the
// canonical state AND the live engine. This is the additive seam — legacy
// direct-drive paths still run (see contract/MIGRATION_AUDIT.md); they flip
// onto this store site-by-site. Any module may publish an intent; only the
// store writes `field/updated`.
const store = new FieldStore().bindAudio(audio);
bus.subscribe('intent/param', (intent) => store.applyIntent(intent));

// the séance desk: protocol, duration, and the reading that seeds it
const seanceCtl = {
  engine: seance,
  state: { protocolId: 'descente', minutes: 20, vector: null },
  async takeReading() {
    const drawer = document.getElementById('scan-drawer');
    const status = document.getElementById('scan-status');
    const canvas = document.getElementById('scan-canvas');
    drawer.hidden = false;
    status.textContent = 'requesting the camera…';
    let cancelled = false;
    const cancelBtn = document.getElementById('scan-cancel');
    const onCancel = () => { cancelled = true; };
    cancelBtn.addEventListener('click', onCancel, { once: true });
    try {
      const vector = await new Reading().take({
        canvas,
        seconds: 24,
        onStatus: t => { status.textContent = t; },
        isCancelled: () => cancelled || drawer.hidden,
      });
      seanceCtl.state.vector = vector;
      status.textContent =
        `READ · MOT ${vector.motility.toFixed(2)} · LUX ${vector.lux.toFixed(2)} · ` +
        (vector.respiration
          ? `RESP ${vector.respiration}/min (conf ${vector.respConfidence.toFixed(2)})`
          : 'RESP unresolved');
      setTimeout(() => { drawer.hidden = true; rebuildControls(); }, 1600);
    } catch (e) {
      status.textContent = cancelled
        ? 'READING DISMISSED'
        : 'CAMERA REFUSED — the séance will run on the neutral vector';
      setTimeout(() => { drawer.hidden = true; }, 1800);
    }
  },
  toggle() {
    if (seance.active) {
      seance.end();
    } else {
      seance.begin(composeSeance(
        seanceCtl.state.protocolId, seanceCtl.state.minutes,
        seanceCtl.state.vector || UNREAD));
      markSessionStart();
    }
    engageBtn.dataset.state = audio.engaged ? 'engaged' : 'standby';
    engageLabel.textContent = audio.engaged ? 'STANDBY' : 'ENGAGE';
  },
};

document.getElementById('scan-cancel').addEventListener('click', () => {
  document.getElementById('scan-drawer').hidden = true;
});

// a chord change is a disturbance — the field answers in every lens,
// and the arrangement takes the new root
suite.onChord = (idx) => {
  arranger.chordChanged();
  pokes.push({
    x: W * (0.30 + 0.40 * ((idx * 0.37 + 0.13) % 1)),
    y: H * (0.30 + 0.40 * ((idx * 0.61 + 0.29) % 1)),
    age: 0,
  });
};

// the beat: lamp always, tick only when the operator asked for it
suite.onBeat = (accent) => {
  ui.flashBeat(accent);
  if (suite.click) audio.clickTick(accent);
};

let active = 0;
let previous = -1;
let fade = 1; // 0 → 1 while crossfading into `active`

// ---------- canvases ----------
const aperture = document.getElementById('aperture');
const apctx = aperture.getContext('2d');
const scope = document.getElementById('scope');
const scopectx = scope.getContext('2d');

// each lens draws on its own persistent canvas (trails, dissolution)
const layers = LENSES.map(() => {
  const c = document.createElement('canvas');
  return { canvas: c, ctx: c.getContext('2d') };
});

let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  const r = aperture.getBoundingClientRect();
  W = Math.max(1, Math.round(r.width));
  H = Math.max(1, Math.round(r.height));
  aperture.width = W * DPR;
  aperture.height = H * DPR;
  for (const l of layers) {
    l.canvas.width = W * DPR;
    l.canvas.height = H * DPR;
    l.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    l.ctx.fillStyle = PIG.void;
    l.ctx.fillRect(0, 0, W, H);
  }
  const sr = scope.getBoundingClientRect();
  scope.width = Math.max(1, Math.round(sr.width)) * DPR;
  scope.height = Math.max(1, Math.round(sr.height)) * DPR;
  scopectx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);

// ---------- the rail grip: drag to give the bench more room ----------
{
  const grip = document.getElementById('rail-grip');
  const rail = document.getElementById('control-rail');
  const saved = Number(localStorage.getItem('somatone.railWidth'));
  if (saved >= 220 && saved <= 640) rail.style.flexBasis = `${saved}px`;
  let dragging = false;
  grip.addEventListener('pointerdown', e => {
    dragging = true;
    grip.classList.add('dragging');
    try { grip.setPointerCapture(e.pointerId); } catch { /* capture is a nicety */ }
  });
  grip.addEventListener('pointermove', e => {
    if (!dragging) return;
    const w = Math.min(640, Math.max(220, window.innerWidth - e.clientX));
    rail.style.flexBasis = `${w}px`;
    resize(); // the aperture inherits whatever the bench releases
  });
  grip.addEventListener('pointerup', e => {
    dragging = false;
    grip.classList.remove('dragging');
    localStorage.setItem('somatone.railWidth', String(Math.round(rail.getBoundingClientRect().width)));
    try { grip.releasePointerCapture(e.pointerId); } catch { /* same */ }
  });
}

// The left rail is a reading instrument too: let long lens names breathe without
// taking permanent space from the aperture. Width is local presentation state.
{
  const grip = document.getElementById('lens-grip');
  const rail = document.getElementById('lens-rail');
  const key = 'somatone.lensRailWidth';
  const min = 128, max = 360, fallback = 168;
  let saved = fallback;
  try { saved = clampRailWidth(localStorage.getItem(key), min, max, fallback); } catch { /* use fallback */ }
  rail.style.flexBasis = `${saved}px`;
  let dragging = false;
  const apply = value => {
    rail.style.flexBasis = `${clampRailWidth(value, min, max, fallback)}px`;
    resize();
  };
  const storeWidth = () => {
    try { localStorage.setItem(key, String(Math.round(rail.getBoundingClientRect().width))); }
    catch { /* the rail still resizes for this run */ }
  };
  grip.addEventListener('pointerdown', e => {
    dragging = true;
    grip.classList.add('dragging');
    try { grip.setPointerCapture(e.pointerId); } catch { /* capture is a nicety */ }
  });
  grip.addEventListener('pointermove', e => { if (dragging) apply(e.clientX); });
  grip.addEventListener('pointerup', e => {
    dragging = false;
    grip.classList.remove('dragging');
    storeWidth();
    try { grip.releasePointerCapture(e.pointerId); } catch { /* same */ }
  });
  grip.addEventListener('dblclick', () => { apply(fallback); storeWidth(); });
  grip.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const delta = e.key === 'ArrowLeft' ? -16 : 16;
    apply(rail.getBoundingClientRect().width + delta);
    storeWidth();
  });
}

// ---------- lens rail ----------
const lensList = document.getElementById('lens-list');
// L·06 MAGNETIC is folded into ORBITAL as POLARITY (contract §3) — it keeps its
// array slot so every hardcoded lens index (experiences, library, recipes)
// stays valid, but it gets no rail button and no keyboard door. Twelve doors.
const HIDDEN_LENS = 'L·06';
const lensBtns = LENSES.map((l, i) => {
  if (l.id === HIDDEN_LENS) return null; // folded — no door
  const b = document.createElement('button');
  b.className = 'lens-item' + (i === 0 ? ' active' : '')
    + (l.id === 'L·09' ? ' lens-console' : '');
  b.innerHTML = `<span class="li-id">${l.id}</span><span class="li-name">${l.name}</span>`;
  b.addEventListener('click', () => setLens(i));
  lensList.appendChild(b);
  return b;
});

function setLens(i) {
  if (i === active) {
    // asking for the same lens again rotates its form, if it has one
    if (LENSES[i].alternate) LENSES[i].alternate();
    return;
  }
  // A sensing lens owns its sensor only while it is the active optic.
  // The HANDMADE camera therefore closes as soon as the turret turns away.
  if (LENSES[active].deactivate) LENSES[active].deactivate();
  previous = active;
  active = i;
  fade = 0;
  lensBtns.forEach((b, bi) => b && b.classList.toggle('active', bi === active));
  document.getElementById('lens-caption-id').textContent = LENSES[i].id;
  document.getElementById('lens-caption-name').textContent = LENSES[i].name;
  // a lens may declare its epistemic tier — appended to the measure line
  const prov = LENSES[i].provenance ? ` · ${PROVENANCE[LENSES[i].provenance].tag}` : '';
  document.getElementById('lens-caption-measure').textContent = LENSES[i].measure + prov;
  // an observe-only lens states it (a poke still excites; nothing here shapes)
  document.getElementById('lens-caption-observed').hidden =
    typeof LENSES[i].onPointer === 'function';
  truthFooter.set(LENSES[i].id);        // the epistemic footer follows the lens
  polarityStub.hidden = LENSES[i].id !== 'L·03'; // POLARITY lives inside ORBITAL
  instrumentUi?.setContext(LENSES[i], LENSES[i].instrumentContext);
}

// ---------- the truth-status footer (contract §1) ----------
// One component, mounted once over the aperture; every lens carries its
// epistemic footer. setLens keeps it current.
const truthFooter = mountFooter(document.getElementById('aperture-frame'));

// ---------- POLARITY: the ORBITAL fold of the retired L·06 MAGNETIC ----------
// A stub — a toggle + two poles + a coupling slider, wired to the store's
// polarity mechanism (attraction/repulsion between voice poles). Shown only
// while ORBITAL is the active lens.
const polarityStub = document.createElement('div');
polarityStub.id = 'polarity-stub';
polarityStub.hidden = true;
polarityStub.innerHTML =
  '<div class="pol-label">POLARITY <span class="pol-sub">A ↔ B</span></div>' +
  '<label class="pol-toggle"><input type="checkbox" id="pol-enable"> couple poles</label>' +
  '<label class="pol-couple">repel<input type="range" id="pol-coupling" min="-1" max="1" step="0.01" value="0">attract</label>';
document.getElementById('aperture-frame').appendChild(polarityStub);
polarityStub.querySelector('#pol-enable').addEventListener('change', (e) => {
  bus.publish('intent/param', { target: 'orbital', param: 'polarity.enabled', value: e.target.checked, source: 'polarity-ui' }, WRITERS.SHELL);
});
polarityStub.querySelector('#pol-coupling').addEventListener('input', (e) => {
  bus.publish('intent/param', { target: 'orbital', param: 'polarity.coupling', value: +e.target.value, source: 'polarity-ui' }, WRITERS.SHELL);
});

// ---------- transport ----------
const engageBtn = document.getElementById('engage');
const engageLabel = document.getElementById('engage-label');
let pendingSession = null; // a session armed by a library link, run on first ENGAGE
// STANDBY wipes the record of a performance that is no longer sounding: the
// state marks, the handprint, and the pokes. The camera and the selected object
// are left alone — the operator did not ask to leave HANDMADE, only to stop.
function clearPerformanceTrace() {
  try {
    handProtocol.marks.length = 0;
    handProtocol.recorder.clearTrace();
    handProtocol.resetPresence();
  } catch { /* the lens may never have been opened */ }
  pokes.length = 0;
}

function toggleEngage() {
  // arriving from the library: the first ENGAGE is the gesture that both
  // resumes audio and launches the session, all at once
  if (pendingSession && !audio.engaged) {
    const s = pendingSession;
    pendingSession = null;
    launchSession(s);
    return;
  }
  if (audio.engaged) {
    if (seance.active) seance.end();
    audio.standby();
    engageBtn.dataset.state = 'standby';
    engageLabel.textContent = 'STANDBY';   // the STATE block reads status, not a verb
    sessionStart = null;
    // standby returns the glass to a virgin state: the marks and the handprint
    // of the last performance are the record of a sounding field, and there is
    // no sounding field any more.
    clearPerformanceTrace();
  } else {
    audio.engage();
    engageBtn.dataset.state = 'engaged';
    engageLabel.textContent = 'PLAYING';
    markSessionStart();
  }
  refreshCatalogueFieldState();
}
engageBtn.addEventListener('click', toggleEngage);

// a played note IS the gesture — bring the instrument up on the first key/MIDI
// note and reflect it in the transport, so no one has to arm STANDBY to play.
function ensureEngaged() {
  if (audio.engaged) return;
  if (pendingSession) { toggleEngage(); return; }   // a staged session launches instead
  audio.engage();
  engageBtn.dataset.state = 'engaged';
  engageLabel.textContent = 'PLAYING';
  markSessionStart();
  refreshCatalogueFieldState();
}

// ---------- the one-tap door ----------
// an experience configures the whole instrument around a binaural beat
// and plays. Reuses existing setters only; deterministic, plate-able.
function startExperience(exp, catalogueSession = null) {
  if (seance.active) seance.end();
  setMode('session', catalogueSession || getSession(`xp-${exp.id}`) || {
    name: exp.name, code: 'EXPERIENCE', meta: `${exp.band} · ${exp.carrier} HZ`, kind: 'experience', ref: exp.id,
  });
  resetBench(exp.carrier);             // a preset sounds the same wherever the bench was left
  audio.setBeat(exp.beat);
  audio.setShimmer(0);                 // cold ground — no airy top at the threshold
  suite.setPitch(exp.pitch || 0);
  suite.setClock('breath');
  suite.select(exp.suiteId);
  audio.setChamberIR(exp.chamber);
  ceremonialStart();
  // shimmer starts at zero, always. The airy top only creeps in far later,
  // once the cold field is long established — never at the beginning.
  audio.bloomShimmer(exp.shimmer || 0, 14, 14);
  setLens(Number.isInteger(exp.lens) ? exp.lens : 0);
  rebuildControls();
  updateCarrierReadout();
}

// the onset: no announcement. The field simply comes on — the tone swells
// up under its own envelope, nothing struck, nothing declared. Just the
// change.
function ceremonialStart() {
  audio.engage(2.6);
  engageBtn.dataset.state = 'engaged';
  engageLabel.textContent = 'PLAYING';
  markSessionStart();
  refreshCatalogueFieldState();
}

// the solemn close: a low tone, a slow fade — the field is let go
function ceremonialStop() {
  audio.bell(196.00, 0, 0.12);
  audio.standby(2.4);
  engageBtn.dataset.state = 'standby';
  engageLabel.textContent = 'STANDBY';
  sessionStart = null;
  refreshCatalogueFieldState();
}

// the session clock — mm:ss since the current session opened
let sessionStart = null;
const roSession = document.getElementById('ro-session');
function markSessionStart() { sessionStart = performance.now(); }
function tickSessionClock() {
  if (!audio.engaged || sessionStart == null) {
    // an armed-but-not-engaged session keeps its name showing; otherwise dash
    if (mode !== 'session' && roSession.textContent !== '—') roSession.textContent = '—';
    return;
  }
  const s = (performance.now() - sessionStart) / 1000;
  roSession.textContent =
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

// ---------- MODES: free instrument vs named catalogue field ----------
// A catalogue field is a reproducible base, not a prison. Its name and state
// remain visible while every observational lens stays available.
const sessionBadge = document.getElementById('session-badge');
const sessionBadgeName = document.getElementById('session-badge-name');
const sessionBadgeMeta = document.getElementById('session-badge-meta');
const sessionBadgeState = document.getElementById('session-badge-state');
const exitSessionBtn = document.getElementById('exit-session');
let mode = 'instrument';
let activeCatalogueSession = null;
let catalogueAdapted = false;
let freeInstrumentSnapshot = null;

// The ribbon is a label, not a mode: hiding it never touches the field. The
// choice is remembered, so an operator who wants the glass clear keeps it clear.
const badgeHideBtn = document.getElementById('session-badge-hide');
const badgeShowBtn = document.getElementById('session-badge-show');
const RIBBON_KEY = 'somatone.fieldRibbonHidden';
let ribbonHidden = localStorage.getItem(RIBBON_KEY) === '1';
function setRibbonHidden(hidden) {
  ribbonHidden = hidden;
  try { localStorage.setItem(RIBBON_KEY, hidden ? '1' : '0'); } catch { /* private mode */ }
  refreshCatalogueFieldState();
}
badgeHideBtn?.addEventListener('click', () => setRibbonHidden(true));
badgeShowBtn?.addEventListener('click', () => setRibbonHidden(false));

function refreshCatalogueFieldState() {
  const state = catalogueFieldPresentation({
    session: activeCatalogueSession,
    pending: !!pendingSession,
    engaged: !!audio.engaged,
    adapted: catalogueAdapted,
  });
  sessionBadge.hidden = !state.visible || ribbonHidden;
  exitSessionBtn.hidden = !state.visible;
  if (badgeShowBtn) badgeShowBtn.hidden = !state.visible || !ribbonHidden;
  if (!state.visible) return;
  sessionBadgeName.textContent = state.name;
  sessionBadgeMeta.textContent = state.meta ? ` · ${state.meta}` : '';
  sessionBadgeState.textContent = `${state.phase} · ${state.guidance}`;
  sessionBadgeState.dataset.phase = state.phase.toLowerCase();
}

function setMode(next, session = null) {
  const previousMode = mode;
  mode = next;
  const catalogue = next === 'session';
  if (catalogue && previousMode !== 'session') freeInstrumentSnapshot = captureRecipe();
  if (!catalogue || session) catalogueAdapted = false;
  activeCatalogueSession = catalogue
    ? (typeof session === 'string' ? { name: session } : session || activeCatalogueSession)
    : null;
  document.body.classList.toggle('catalogue-field', catalogue);
  refreshCatalogueFieldState();
}

// Shaping never mutates the catalogue object. It creates a visibly declared
// departure from that reproducible base; future sealing can encode the delta.
bus.subscribe('field/updated', () => {
  if (mode !== 'session' || pendingSession || !activeCatalogueSession) return;
  catalogueAdapted = true;
  refreshCatalogueFieldState();
});

// a session must sound identical every time, on every machine — whatever
// the bench was doing before (waves, extra voices, figuration, the painted
// cycle, a transposed master) is not part of the piece. Voices retune to
// the session's carrier: B a fifth above, C the octave, both sine.
function resetBench(carrier = 136.10) {
  const r2 = f => Math.round(f * 100) / 100;
  audio.setMasterTune(0); // clear any transpose FIRST — it rescales voice freqs
  // all sine — the "aigu square voice" under PEDAL was a bright wave left
  // on a bank voice; a fifth and octave in sine only warm the drone
  audio.setVoice(0, { on: true, freq: r2(carrier), wave: 'sine', level: 0.5, pan: 0 });
  audio.setVoice(1, { on: true, freq: r2(carrier * 1.5), wave: 'sine', level: 0.20, pan: 0 });
  audio.setVoice(2, { on: false, freq: r2(carrier * 2), wave: 'sine', level: 0.14, pan: 0 });
  audio.setDetune(8);
  audio.setDrive(1.15);
  audio.setCutoff(2600);
  audio.setSuiteWave('harmonic');
  for (const [k, v] of Object.entries({ pedal: 1, field: 1, bass: 0.85, figure: 0.8, air: 1 }))
    audio.setStemVolume(k, v);
  arranger.setComplexity(2); // pad + bass — no figuration unless the piece asks
  cycle.setOn(false);
}

// configure the engine for a session and engage — always called inside a
// user gesture (first ENGAGE), so the audio context resumes with it.
// The session keeps its own suggested face, but every lens stays reachable.
function launchSession(session) {
  setMode('session', session);
  if (session.kind === 'experience') {
    const exp = EXPERIENCES.find(e => e.id === session.ref);
    if (exp) startExperience(exp, session); // configures + engages + sets its lens
  } else if (session.kind === 'seance') {
    if (seance.active) seance.end();
    seanceCtl.state.protocolId = session.ref;
    seanceCtl.state.minutes = session.minutes || 20;
    audio.engage(2.6);
    seance.begin(composeSeance(session.ref, session.minutes || 20,
      seanceCtl.state.vector || UNREAD));
    markSessionStart();
  } else if (session.kind === 'compose' && session.config) {
    // a composed field: drone + suite + stacked ambient layers
    const c = session.config;
    if (seance.active) seance.end();
    resetBench(c.carrier || 136.10);
    // an instrument-voiced session: the bank wears a measured timbre (e.g.
    // the Prophet-5 fingerprint) instead of the default sine drone
    if (c.wave) [0, 1, 2].forEach(i => audio.setVoice(i, { wave: c.wave }));
    // a pure-field session (noise mask) runs drone-off — only the layers sound
    if (c.drone === false) [0, 1, 2].forEach(i => audio.setVoice(i, { on: false }));
    audio.setBeatMode(c.beatMode || 'binaural');
    audio.setBeat(c.beat || 0);
    audio.setShimmer(0);
    suite.setPitch(c.pitch || 0);
    suite.setClock('breath');
    suite.select(c.suiteId || '');
    // the chord pool can wear its own timbre (a DRIFT field voiced by the
    // Prophet); the filter aperture and stereo spread shape the character —
    // some fields sit closed and dark, others open and airy
    if (c.suiteWave) audio.setSuiteWave(c.suiteWave);
    if (c.cutoff) audio.setCutoff(c.cutoff);
    if (typeof c.spread === 'number') audio.setSuiteSpread(c.spread);
    audio.setChamberIR(c.chamber || 'synth');
    audio.ambienceClear();
    for (const a of (c.ambience || []))
      if (materialAllowed(a.id)) // web demo: desktop-only material stays silent, never 404s
        audio.ambienceAdd(a.id, `assets/bank/${a.file}`, a.level);
    ceremonialStart();
    if (c.shimmer) audio.bloomShimmer(c.shimmer, 14, 14);
    if (Number.isInteger(c.lens)) setLens(c.lens);
  } else if (session.kind === 'recipe' && session.recipe) {
    applyRecipe(session.recipe);
    ceremonialStart();
  }
  rebuildControls();
  engageBtn.dataset.state = 'engaged';
  engageLabel.textContent = 'STANDBY';
  refreshCatalogueFieldState();
}

// Arm a field from the Library without starting sound. The name arrives first;
// ENGAGE is still the explicit gesture that lets the field sound.
function armSession(session) {
  pendingSession = session;
  setMode('session', session);
  roSession.textContent = session.name;
  const veil = document.createElement('div');
  veil.id = 'arrival';
  veil.innerHTML = `<div class="th-name">${session.name}</div>
    <div class="th-line">ENGAGE when ready</div>`;
  document.body.appendChild(veil);
  requestAnimationFrame(() => veil.classList.add('off'));
  setTimeout(() => veil.remove(), 4200);
}

function exitSession() {
  const restore = freeInstrumentSnapshot;
  pendingSession = null;
  if (seance.active) seance.end();
  audio.standby();
  exitChamber();
  setMode('instrument');
  if (restore) applyRecipe(restore);
  freeInstrumentSnapshot = null;
  engageBtn.dataset.state = 'standby';
  engageLabel.textContent = 'ENGAGE';
  sessionStart = null;
}
exitSessionBtn.addEventListener('click', exitSession);
document.getElementById('session-release').addEventListener('click', exitSession);

// ---------- CHAMBER MODE: the doorway ----------
// The field alone. Only what a listener needs: ENGAGE, the timer, one
// forgiving shaping gesture (the VEIL — the aperture of the field), SEAL &
// SHARE (mint a reproducible moment link), and OPEN BENCH back to the rig.
const chamberBar = document.getElementById('chamber-bar');
const chamberName = document.getElementById('chamber-name');
const chamberClock = document.getElementById('chamber-clock');
const chamberEngageBtn = document.getElementById('chamber-engage');
const chamberVeil = document.getElementById('chamber-veil');
const chamberSeal = document.getElementById('chamber-seal');
const chamberBenchBtn = document.getElementById('chamber-bench');
const enterChamberBtn = document.getElementById('enter-chamber');
const refusalEl = document.getElementById('chamber-refusal');
const refusalMsg = document.getElementById('chamber-refusal-msg');
let inChamber = false, chamberStart = 0;

// VEIL: closeness/brightness via the lowpass — 0 close & dark, 100 open & airy.
// Log-mapped over the musical range; a listener can shape without the rack.
function veilToCutoff(v) { return Math.round(500 * Math.pow(5000 / 500, v / 100)); }
function cutoffToVeil(c) {
  return Math.min(100, Math.max(0, 100 * Math.log(Math.max(500, c) / 500) / Math.log(5000 / 500)));
}

const stanceInstrumentBtn = document.getElementById('stance-instrument');
function syncStance(observing) {
  enterChamberBtn.classList.toggle('active', observing);
  enterChamberBtn.setAttribute('aria-pressed', String(observing));
  stanceInstrumentBtn?.classList.toggle('active', !observing);
  stanceInstrumentBtn?.setAttribute('aria-pressed', String(!observing));
}
function enterChamber(name) {
  inChamber = true;
  document.body.classList.add('chamber');
  syncStance(true);
  chamberBar.hidden = false;
  if (name) chamberName.textContent = name;
  chamberVeil.value = String(Math.round(cutoffToVeil(audio.cutoff)));
  syncChamber();
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}
function exitChamber() {
  inChamber = false;
  document.body.classList.remove('chamber');
  syncStance(false);
  chamberBar.hidden = true;
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}
function syncChamber() {
  const engaged = audio.engaged;
  chamberEngageBtn.textContent = engaged ? 'END' : 'ENGAGE';
  chamberEngageBtn.classList.toggle('on', engaged);
}
// ROUTE (migration audit): the VEIL no longer touches the engine directly — it
// publishes an intent the store applies. User gesture → intent/param → store →
// FieldState + engine. The first legacy writer flipped onto the single-writer seam.
chamberVeil.addEventListener('input', e =>
  bus.publish('intent/param',
    { target: 'chain', param: 'filterHz', value: veilToCutoff(+e.target.value), source: 'chamber-veil' },
    WRITERS.SHELL));
chamberEngageBtn.addEventListener('click', () => { engageBtn.click(); setTimeout(syncChamber, 30); });
chamberBenchBtn.addEventListener('click', exitChamber);
// the stance switch near the world: INSTRUMENT returns to the bench, OBSERVE holds it
stanceInstrumentBtn?.addEventListener('click', () => { if (inChamber) exitChamber(); });
enterChamberBtn.addEventListener('click', () => {
  if (inChamber) { exitChamber(); return; }
  enterChamber(mode === 'session'
    ? sessionBadgeName.textContent
    : `${LENSES[active].id} · ${LENSES[active].name}`);
});
chamberSeal.addEventListener('click', async () => {
  const r = captureRecipe();
  r.name = chamberName.textContent || 'SEALED MOMENT';
  const link = momentLink(sealMoment(r, { sealed: Date.now(), space: { width: audio.suiteSpread } }));
  try { await navigator.clipboard.writeText(link); chamberSeal.textContent = 'LINK COPIED'; }
  catch { chamberSeal.textContent = 'LINK READY'; window.prompt('Copy this moment link', link); }
  setTimeout(() => { chamberSeal.textContent = 'SEAL & SHARE'; }, 1800);
});
setInterval(() => {
  if (!inChamber) return;
  syncChamber();
  if (audio.engaged) {
    if (!chamberStart) chamberStart = performance.now();
    const s = Math.floor((performance.now() - chamberStart) / 1000);
    chamberClock.textContent =
      `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  } else { chamberStart = 0; chamberClock.textContent = '00:00'; }
}, 500);

// the version pin made visible: a moment sealed on another engine is refused,
// never silently reproduced. The listener can still open it on the bench,
// clearly warned that it may differ.
function showRefusal(token, err) {
  document.body.classList.add('chamber');
  chamberBar.hidden = false;
  chamberName.textContent = 'REFUSED';
  const sv = err.sealed && err.sealed.version, cv = err.current && err.current.version;
  refusalMsg.textContent =
    `This room was sealed on a different instrument (${sv || '?'}) and cannot be reproduced exactly `
    + `here (${cv}). Ask the author to re-seal — or open it on the bench, where it may differ.`;
  refusalEl.hidden = false;
  document.getElementById('chamber-refusal-bench').onclick = () => {
    try { applyRecipe(openMoment(token, { strict: false })); } catch { /* malformed */ }
    refusalEl.hidden = true; exitChamber();
  };
  document.getElementById('chamber-refusal-dismiss').onclick = () => { refusalEl.hidden = true; };
}

// ---------- GENERATION — Pandora as the seeker's doorway ----------
// The beauty of Pandora is the generation. Here it is not a bench panel but
// the door: a seeker chooses a state, a fresh field is composed over the whole
// library (intention × seed), and it opens as a room. Deterministic underneath
// — once composed, it captures as an ordinary reproducible moment the seeker
// can mark or seal.
function applyPandoraField(r) {
  resetBench(r.carrier);
  [0, 1, 2].forEach(i => audio.setVoice(i, { on: r.droneLevel > 0, level: r.droneLevel, wave: 'prophet' }));
  audio.setSuiteWave('prophet');
  audio.setBeat(0);
  suite.setPitch(0);
  suite.setClock(r.clock);
  suite.select(r.suiteId);
  audio.setCutoff(r.cutoff);
  audio.setSuiteSpread(r.spread);
  audio.setChamberIR(r.chamber);
  audio.ambienceClear();
  if (r.layer && materialAllowed(r.layer.id))
    audio.ambienceAdd(r.layer.id, `assets/bank/${r.layer.file}`, r.layerLevel);
}
function generateRoom(intention) {
  const bank = PANDORA_BANKS[intention];
  if (!bank) return false;
  setMode('session', { name: bank.label, code: 'GENERATED FIELD', meta: intention.toUpperCase() });
  const d = pandoraDerive(intention, pandoraSeed());
  applyPandoraField(pandoraResolve(d, bank.intention));
  roSession.textContent = bank.label;
  enterChamber(`${bank.label} · ${d.seedHex.slice(0, 4)}`);
  return true;
}

// ---------- the BREATH planet: the field paces you through a practice ----------
function startBreath(id) {
  const p = BREATH_PLANS.find(x => x.id === id);
  if (!p) return false;
  setMode('session', { name: p.name, code: 'BREATH FIELD', meta: p.breath.label || '' });
  const f = p.field;
  resetBench(f.carrier);
  [0, 1, 2].forEach(i => audio.setVoice(i, { on: false, wave: 'prophet' }));
  audio.setSuiteWave('prophet');
  audio.setBeat(0);
  suite.setPitch(0);
  suite.setClock('breath');
  suite.select(f.suiteId);
  audio.setCutoff(f.cutoff);
  audio.setSuiteSpread(f.spread);
  audio.setChamberIR(f.chamber);
  audio.ambienceClear();
  breath.setRatio(p.breath.inhale, p.breath.hold, p.breath.exhale);
  setLens(6); // L·07 BREATH — the visual pacer leads the practice
  roSession.textContent = p.name;
  enterChamber(`BREATH · ${p.name}`);
  return true;
}

// SAVE SESSION — the current state becomes an operator session in the library
const sessionDrawer = document.getElementById('session-drawer');
const sessionNameInput = document.getElementById('session-name');
const sessionSaveStatus = document.getElementById('session-save-status');
document.getElementById('save-session').addEventListener('click', () => {
  sessionSaveStatus.textContent = '';
  sessionNameInput.value = documentService?.current?.title || '';
  sessionDrawer.hidden = false;
  renderRecentSessions();
  sessionNameInput.focus();
});
document.getElementById('session-save-cancel').addEventListener('click', () => {
  sessionDrawer.hidden = true;
});
async function doSaveSession(saveAs = false) {
  const name = sessionNameInput.value.trim();
  if (!name) { sessionSaveStatus.textContent = 'a session needs a name'; return; }
  sessionSaveStatus.textContent = 'filing the session…';
  try {
    const result = saveAs ? await documentService.saveAs(name) : await documentService.save(name);
    if (result.cancelled) {
      sessionSaveStatus.textContent = 'SAVE DISMISSED';
      return;
    }
    const libraryId = `usr-${Date.now()}`;
    saveSession({
      id: libraryId, kind: 'recipe', name,
      tier: 'operator', template: 'operator state', meta: '',
      note: '', recipe: captureRecipe(), created: new Date().toISOString(),
    });
    recoveryService.successfulSave(documentService.lastExplicitSavedAt);
    const actual = result.saved.name || name;
    if (!isDesktop()) {
      recentSessions.remove(actual);
      recentSessions.record({
        title: name, reference: `library:${libraryId}`, name: actual,
        lastOpened: Date.now(), lastSaved: documentService.lastExplicitSavedAt,
      });
    }
    showDesktopStatus(result.saved.renamed ? `FILED AS ${actual} — THE NAME WAS ALREADY IN USE` : `FILED · ${actual}`, 'ok');
    sessionDrawer.hidden = true;
    sessionSaveStatus.textContent = '';
  } catch (error) {
    sessionSaveStatus.textContent = normaliseNativeError(error, 'The session could not be saved.').message;
    showOperationError(error, 'The session could not be saved.');
  }
}
document.getElementById('session-save-ok').addEventListener('click', () => void doSaveSession(false));
document.getElementById('session-save-as').addEventListener('click', () => void doSaveSession(true));
sessionNameInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') void doSaveSession(false);
  e.stopPropagation();
});

function renderRecentSessions() {
  const root = document.getElementById('recent-sessions');
  root.innerHTML = '';
  for (const item of recentSessions.list()) {
    const row = document.createElement('div');
    row.className = 'recent-session';
    row.dataset.missing = String(!!item.missing);
    const open = document.createElement('button');
    open.className = 'plate-btn';
    open.textContent = item.missing ? `${item.title} · MISSING` : item.title;
    open.addEventListener('click', async () => {
      try {
        if (item.reference?.startsWith('library:')) {
          const session = getSession(item.reference.slice(8));
          if (!session?.recipe) throw { code: 'not-found', message: 'This local session is no longer available.' };
          applyRecipe(session.recipe);
        } else if (item.reference) {
          await documentService.loadSource(item.reference, { shelf: true });
        } else {
          throw { code: 'not-found', message: 'This browser session has no reusable file reference.' };
        }
        sessionDrawer.hidden = true;
        showDesktopStatus(`OPENED · ${item.title}`, 'ok');
      } catch (error) {
        recentSessions.markMissing(item.reference || item.name);
        sessionSaveStatus.textContent = normaliseNativeError(error, 'The recent session is missing.').message;
        renderRecentSessions();
      }
    });
    row.appendChild(open);
    if (item.missing) {
      const forget = document.createElement('button');
      forget.className = 'plate-btn';
      forget.textContent = 'FORGET';
      forget.addEventListener('click', () => {
        if (forget.dataset.confirm !== '1') {
          forget.dataset.confirm = '1';
          forget.textContent = 'CONFIRM';
          return;
        }
        recentSessions.remove(item.reference || item.name);
        renderRecentSessions();
      });
      row.appendChild(forget);
    }
    root.appendChild(row);
  }
  const reveal = document.getElementById('session-reveal');
  reveal.hidden = !isDesktop() || !documentService?.current?.reference;
}

document.getElementById('session-open').addEventListener('click', async () => {
  sessionSaveStatus.textContent = 'opening…';
  try {
    const result = await documentService.open();
    if (result.cancelled) { sessionSaveStatus.textContent = 'OPEN DISMISSED'; return; }
    sessionDrawer.hidden = true;
    showDesktopStatus(`OPENED · ${documentService.current.title}`, 'ok');
  } catch (error) {
    sessionSaveStatus.textContent = normaliseNativeError(error, 'The SOMA document could not be opened.').message;
    showOperationError(error, 'The SOMA document could not be opened.');
  }
});

document.getElementById('session-reveal').addEventListener('click', async () => {
  try { await revealInFileManager(documentService.current.reference); }
  catch (error) { showOperationError(error, 'The file could not be shown in its folder.'); }
});

// ---------- THE BANK — marked fields as reproducible tracks ----------
// A mark is NOT a recording (that is TAPE). It is a MOMENT — the engine
// re-grows it. The bank is a shelf of these tracks, each a few hundred bytes;
// replay any, export it as a .soma file, or upload one in. The blueprint is
// the data; the front-end IS the reader that regrows the sound (one day a
// hardware reader on the same engine contract could regrow it just the same).
const BANK_KEY = 'somatone.bank.v1';
const bankDrawer = document.getElementById('bank-drawer');
const bankListEl = document.getElementById('bank-list');
const bankStatus = document.getElementById('bank-status');
const bankFileInput = document.getElementById('bank-file');

function readBank() {
  try { const v = JSON.parse(localStorage.getItem(BANK_KEY)); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function writeBank(list) {
  try { localStorage.setItem(BANK_KEY, JSON.stringify(list.slice(0, 64))); } catch { /* storage full */ }
}
function currentFieldName() {
  if (mode === 'session') return sessionBadgeName.textContent || 'FIELD';
  if (suite.suite) return suite.suite.name;
  return 'FIELD';
}
function markMoment(name) {
  const at = Date.now();
  const r = captureRecipe();
  r.name = name || currentFieldName();
  const token = sealMoment(r, { sealed: at, space: { width: audio.suiteSpread } });
  const list = readBank();
  list.unshift({ id: `mk-${at}`, name: r.name, at, token });
  writeBank(list);
  return r.name;
}
function fmtTime(at) {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} · ${d.toLocaleDateString()}`;
}
function recallMoment(token) {
  try { applyRecipe(openMoment(token)); bankDrawer.hidden = true; }
  catch (e) {
    bankStatus.textContent = e instanceof EngineMismatch
      ? 'this track was sealed on another engine version — it would differ, so it is refused'
      : 'unreadable track';
  }
}
async function exportSoma(entry) {
  const doc = { format: 'soma.moment', v: 1, name: entry.name, sealed: entry.at, engine: ENGINE, token: entry.token };
  const name = `${String(entry.name).replace(/[^\w-]+/g, '_')}-${entry.id}.soma`;
  try {
    const saved = await deliver(JSON.stringify(doc, null, 2), name, 'application/x-soma', 'banks');
    bankStatus.textContent = saved.renamed ? `FILED AS ${saved.name}` : `FILED · ${saved.name}`;
  } catch (error) {
    bankStatus.textContent = normaliseNativeError(error, 'The moment could not be filed.').message;
  }
}
function extractToken(text) {
  text = text.trim();
  const m = text.match(/[?&]m=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  try { const j = JSON.parse(text); if (j && typeof j.token === 'string') return j.token; } catch { /* not json */ }
  return /^[A-Za-z0-9_-]{16,}$/.test(text) ? text : null;
}
function addToken(token) {
  try {
    const r = openMoment(token, { strict: false }); // inspect to name it; the pin is enforced on RECALL
    const at = Date.now();
    const list = readBank();
    list.unshift({ id: `mk-${at}`, name: r.name || 'UPLOAD', at, token });
    writeBank(list); renderBank();
    bankStatus.textContent = 'track added to the bank';
  } catch { bankStatus.textContent = 'not a moment'; }
}
function renderBank() {
  const list = readBank();
  bankListEl.innerHTML = '';
  if (!list.length) {
    bankListEl.innerHTML = '<div class="annotation">no marks yet — press ◆ MARK to bank the field you are in</div>';
    return;
  }
  for (const e of list) {
    const row = document.createElement('div');
    row.className = 'bank-row';
    const meta = document.createElement('div');
    meta.className = 'bank-meta';
    meta.innerHTML = `<span class="bank-name">${e.name}</span><span class="bank-time">${fmtTime(e.at)}</span>`;
    const acts = document.createElement('div');
    acts.className = 'bank-row-acts';
    const play = document.createElement('button'); play.className = 'plate-btn'; play.textContent = 'RECALL';
    play.onclick = () => recallMoment(e.token);
    const del = document.createElement('button'); del.className = 'plate-btn'; del.textContent = '✕';
    del.onclick = () => { writeBank(readBank().filter(x => x.id !== e.id)); renderBank(); };
    if (webDemoActive()) {
      acts.append(play, del); // the web demo files nothing to disk
    } else {
      const exp = document.createElement('button'); exp.className = 'plate-btn'; exp.textContent = '.SOMA';
      exp.onclick = () => void exportSoma(e);
      acts.append(play, exp, del);
    }
    row.append(meta, acts);
    bankListEl.appendChild(row);
  }
}
const markBtn = document.getElementById('mark');
markBtn.addEventListener('click', () => {
  const nm = markMoment();
  markBtn.textContent = `◆ ${String(nm).slice(0, 10)}`;
  markBtn.classList.add('confirm');
  setTimeout(() => { markBtn.textContent = '◆ MARK'; markBtn.classList.remove('confirm'); }, 1500);
});
document.getElementById('bank').addEventListener('click', () => {
  bankStatus.textContent = ''; renderBank(); bankDrawer.hidden = false;
});
document.getElementById('bank-close').addEventListener('click', () => { bankDrawer.hidden = true; });
document.getElementById('bank-import').addEventListener('click', () => bankFileInput.click());
bankFileInput.addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const t = extractToken(await f.text());
    if (t) addToken(t); else bankStatus.textContent = 'not a .soma moment';
  } catch { bankStatus.textContent = 'unreadable file'; }
  e.target.value = '';
});
document.getElementById('bank-paste').addEventListener('click', () => {
  const text = window.prompt('Paste a moment link or a .soma token');
  if (!text) return;
  const t = extractToken(text);
  if (t) addToken(t); else bankStatus.textContent = 'not a moment link';
});
document.getElementById('chamber-mark').addEventListener('click', () => {
  markMoment(chamberName.textContent);
  const b = document.getElementById('chamber-mark');
  b.textContent = '◆ MARKED';
  setTimeout(() => { b.textContent = '◆ MARK'; }, 1400);
});

// ---------- THE STATE ENGINE — the closed loop ----------
// SENSORS → FEATURES → STATE → RESPONSE. The interface never says "webcam":
// it says ADAPTIVE. Consent-based (the camera opens only on the gesture),
// on-device, non-diagnostic — nothing is stored, nothing leaves the machine.
// PASSIVE = deterministic (today). ADAPTIVE = the room steers to your state.
// RESEARCH = it observes and shows its indices, but does not steer.
const adaptiveBtn = document.getElementById('adaptive');
const stateStrip = document.getElementById('state-strip');
const roDepth = document.getElementById('ro-depth');
const roDrift = document.getElementById('ro-drift');
const roStateConf = document.getElementById('ro-state');
const roSteer = document.getElementById('ro-steer');

// the STATE ENGINE readout floats over the world — let the operator drag it
// anywhere and remember where they set it. Drag from the strip's chrome, not
// its numbers; the position persists across sessions on this machine.
makeStripDraggable(stateStrip, 'somatone.stateStripPos');
function makeStripDraggable(strip, storeKey) {
  if (!strip) return;
  strip.classList.add('draggable');
  try {
    const p = JSON.parse(localStorage.getItem(storeKey));
    if (p && Number.isFinite(p.left) && Number.isFinite(p.top)) placeStrip(p.left, p.top);
  } catch { /* no saved place — it keeps its default corner */ }
  function placeStrip(left, top) {
    const w = strip.offsetWidth, h = strip.offsetHeight;
    const L = Math.max(4, Math.min(window.innerWidth - w - 4, left));
    const T = Math.max(4, Math.min(window.innerHeight - h - 4, top));
    strip.style.left = `${L}px`;
    strip.style.top = `${T}px`;
    strip.style.right = 'auto';
  }
  let dragging = false, dx = 0, dy = 0;
  strip.addEventListener('pointerdown', (e) => {
    dragging = true;
    const r = strip.getBoundingClientRect();
    dx = e.clientX - r.left; dy = e.clientY - r.top;
    strip.setPointerCapture(e.pointerId);
    strip.classList.add('dragging');
  });
  strip.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    placeStrip(e.clientX - dx, e.clientY - dy);
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    strip.classList.remove('dragging');
    try { localStorage.setItem(storeKey, JSON.stringify({ left: parseFloat(strip.style.left), top: parseFloat(strip.style.top) })); }
    catch { /* position simply isn't remembered */ }
  };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);
}
let sensor = null;         // the live camera stream handle, when sensing
let sensorStarting = false; // guards the getUserMedia await against a fast toggle

async function startSensor() {
  if (sensor || sensorStarting) return;
  sensorStarting = true;
  try {
    const handle = await new Reading().stream({
      onFeatures: f => stateEngine.pushSensor(f),
      onStatus: t => { if (roStateConf) roStateConf.title = t; },
      isCancelled: () => !stateEngine.on,
    });
    // if the loop was turned off during the camera prompt, stop immediately
    if (stateEngine.on) sensor = handle; else handle.stop();
  } catch {
    // consent refused or no camera — fall back to audio-only sensing
    stateEngine.sensorLost();
    if (roStateConf) roStateConf.title = 'camera refused — sensing from the field only';
  } finally {
    sensorStarting = false;
  }
}
function stopSensor() {
  if (sensor) { sensor.stop(); sensor = null; }
  stateEngine.sensorLost();
}

function syncAdaptive() {
  const m = stateEngine.mode;
  adaptiveBtn.textContent = `ADAPTIVE · ${m === 'passive' ? 'OFF' : m.toUpperCase()}`;
  adaptiveBtn.classList.toggle('confirm', m === 'adaptive');
  adaptiveBtn.classList.toggle('watching', m === 'research');
  document.body.classList.toggle('state-on', stateEngine.on);
  if (stateStrip) stateStrip.hidden = !stateEngine.on;
  // only ADAPTIVE steers — passive AND research leave the field untouched,
  // so releasing 'adaptive' must always restore the room to identity
  if (stateEngine.mode !== 'adaptive') {
    audio.setAdaptiveGain(1); audio.setAdaptiveAperture(1); seance.setBias(null);
  }
}

adaptiveBtn.addEventListener('click', () => {
  const m = stateEngine.cycleMode();
  if (stateEngine.on) startSensor(); else stopSensor();
  syncAdaptive();
});

let _breathNudge = 0; // throttle for the non-séance breath sync
function driveStateEngine(dt) {
  if (!stateEngine.on) return; // passive costs nothing
  stateEngine.pushAudio({
    amp: audio.amp,
    coherence: audio.coherence().coherence,
    engaged: audio.engaged,
  });
  const bias = stateEngine.update(dt);
  if (stateEngine.adapting) {
    audio.setAdaptiveGain(bias.gain);
    // the aperture follows the reading in the free instrument too — arousal
    // eases the lowpass shut, calm opens it. This is what makes the STATE
    // ENGINE's numbers felt: the whole field brightens and darkens with state.
    audio.setAdaptiveAperture(bias.cutoffMul);
    if (seance.active) {
      seance.setBias({ exhaleMul: bias.exhaleMul, cutoffMul: bias.cutoffMul });
    } else if (bias.targetCycle) {
      // no scored breath to bias — nudge the clock toward the measured breath
      _breathNudge += dt;
      if (_breathNudge >= 3) {
        _breathNudge = 0;
        const tgt = bias.targetCycle;
        const li = breath.inhale + (tgt * 0.4 - breath.inhale) * 0.25;
        const le = breath.exhale + (tgt * 0.6 - breath.exhale) * 0.25;
        breath.setRatio(li, breath.hold, le);
      }
    }
  }
}

function refreshStateReadout() {
  if (!stateEngine.on || !stateStrip) return;
  const r = stateEngine.readout();
  roDepth.textContent = String(r.depth);
  roDrift.textContent = String(r.drift);
  roStateConf.textContent = `${r.confidence}%`;
  // STEER makes the loop legible: RESEARCH observes (—), ADAPTIVE shows how
  // hard the field is being moved right now
  if (roSteer) roSteer.textContent = stateEngine.adapting ? `${r.steer}%` : 'OBSERVE';
}

// ---------- direct excitation & the console's hand ----------
// lenses that shape (the console) consume the pointer; the rest of the
// instrument treats a touch as a measurement poke
function forwardPointer(type, e) {
  const r = aperture.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  const lens = LENSES[active];
  if (lens.onPointer && lens.onPointer(type, x, y, r.width, r.height)) return true;
  if (type === 'down') pokes.push({ x, y, age: 0 });
  return false;
}
aperture.addEventListener('pointerdown', e => {
  aperture.setPointerCapture(e.pointerId);
  forwardPointer('down', e);
  forwardPointer('move', e); // a press already shapes
});
aperture.addEventListener('pointermove', e => {
  if (e.buttons) forwardPointer('move', e);
});
aperture.addEventListener('pointerup', e => forwardPointer('up', e));

// drop a recording anywhere on the aperture: it becomes a BED
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', async e => {
  e.preventDefault();
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (!f) return;
  if (f.name?.toLowerCase().endsWith('.soma')) {
    try {
      await documentService.loadSource(f);
      showDesktopStatus(`OPENED · ${documentService.current.title}`, 'ok');
    } catch (error) {
      showOperationError(error, 'The dropped SOMA document could not be opened.');
    }
    return;
  }
  if (!f.type.startsWith('audio')) return;
  try {
    await audio.loadBed(await f.arrayBuffer(), f.name);
    if (!audio.engaged) toggleEngage();
    rebuildControls();
  } catch { /* an unreadable recording simply doesn't land */ }
});

// ---------- keyboard: operators use keys ----------
// the bottom drawers must be dismissable at a moment, not only via their own
// button — Escape closes whichever is open (bank, plate, save form). The
// recovery panel is deliberately NOT here: PREVIOUS FIELD FOUND is a decision,
// and Escape must neither discard it silently nor choose START FRESH.
function closeAnyDrawer() {
  let closed = false;
  for (const id of ['bank-drawer', 'plate-drawer', 'session-drawer']) {
    const d = document.getElementById(id);
    if (d && !d.hidden) { d.hidden = true; closed = true; }
  }
  if (spine.closeDrawers()) closed = true;   // the upward spine drawers too
  return closed;
}

// THE SAFE BACK — one internal step out, never browser history, never a
// reload, never the field: topmost layer first (the active lens gets first
// refusal — HANDMADE steps its own overlays, stations and fullscreen), then
// open drawers, then CHAMBER/OBSERVE back to the bench, then a catalogue
// session surface back one layer. When nothing applies, it does nothing.
function safeBack() {
  const fakeEscape = { code: 'Escape', key: 'Escape', preventDefault: () => {} };
  if (LENSES[active].onKey?.(fakeEscape)) return true;
  if (closeAnyDrawer()) return true;
  if (inChamber) { exitChamber(); return true; }
  if (mode === 'session') { exitSession(); return true; }
  return false;
}

window.addEventListener('keydown', e => {
  if (e.target.matches?.('input, textarea, select, [contenteditable]')) return;
  // Command+[ — the macOS step-out chord, same safe action as Escape
  if (e.metaKey && e.key === '[') {
    if (safeBack()) { e.preventDefault(); }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (LENSES[active].onKey?.(e)) { e.preventDefault(); return; }
  if (e.key === 'Escape' && safeBack()) { e.preventDefault(); return; }
  // SPACE (engage) and every lens remain available inside a catalogue field.
  if (e.code === 'Space') { e.preventDefault(); toggleEngage(); return; }
  // OBSERVE holds one surface for an audience; shaping stays on its quiet bar.
  if (inChamber) return;
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= LENSES.length && LENSES[n - 1].id !== HIDDEN_LENS) setLens(n - 1);
  else if (e.key === '0' && LENSES.length >= 10) setLens(9);
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (e.shiftKey) { shiftPlayOctave(e.key === 'ArrowUp' ? 1 : -1); return; }
    const d = e.key === 'ArrowUp' ? 0.5 : -0.5;
    // ROUTE (migration audit): the carrier nudge flows through the store
    bus.publish('intent/param',
      { target: 'carrier', param: 'freqHz', value: Math.round((audio.voices[0].freq + d) * 100) / 100, source: 'keyboard' },
      WRITERS.SHELL);
    ui.refreshVoices();
    updateCarrierReadout();
  }
});

// PLAY OCTAVE — Shift+Up/Down lifts or drops the letter-key register, so the
// pentatonic ladder reaches beyond its home span. Hardware MIDI is unaffected.
let playOctave = 0;
function shiftPlayOctave(d) {
  playOctave = Math.max(-3, Math.min(3, playOctave + d));
  showDesktopStatus(`PLAY OCTAVE ${playOctave > 0 ? '+' : ''}${playOctave}`, 'info', 1600);
}

// ---------- KEYBOARD PLAY — a language you can't play wrong ----------
// The AZERTY letter keys play the field. The scale is locked to a no-third
// pentatonic rooted at the carrier (0·2·5·7·9 — root, second, fourth, fifth,
// sixth): it has no third, so it fits every field, major or minor. Notes are
// real voices in the field (they sound through the whole chain, in the
// current suite timbre) and they excite the plate — you see what you play.
// The home row is the lower octaves, the row above is higher: up is up.
const PLAY_KEYS = ['q', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm',
                   'a', 'z', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const PLAY_SCALE = [0, 2, 5, 7, 9]; // no third — consonant over any field
const heldPlayKeys = new Map();     // key → midi note
let keyboardPlay = false;           // ARMED, not always-on — so the console
                                    // and mouse shaping stay smooth by default
const playLadder = i => 12 * Math.floor(i / PLAY_SCALE.length) + PLAY_SCALE[i % PLAY_SCALE.length];
function setKeyboardPlay(on) {
  keyboardPlay = on;
  const b = document.getElementById('play-keys');
  if (b) { b.classList.toggle('confirm', on); b.textContent = on ? '▸ PLAYING' : '▸ PLAY'; }
  const c = document.getElementById('chamber-play');
  if (c) c.classList.toggle('on', on);
  if (!on) {
    for (const k of heldPlayKeys.keys()) play.noteOff('kbd:' + k);
    heldPlayKeys.clear();
  }
}
window.addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const k = e.key.toLowerCase();
  const idx = PLAY_KEYS.indexOf(k);
  if (idx < 0) return;
  if (!keyboardPlay) return; // not armed — let the key pass through untouched
  e.preventDefault();
  if (!audio.engaged) ensureEngaged();  // playing brings the field up
  // root the scale where the field actually sings: the carrier PLUS the suite's
  // transposition — so the keys stay in key with the running harmony, not just
  // the drone. (Hardware MIDI keyboards still play their literal notes.)
  const rootMidi = Math.round(69 + 12 * Math.log2(audio.voices[0].freq / 440)) + suite.pitch;
  const note = rootMidi + playLadder(idx) + 12 * playOctave;
  play.noteOn('kbd:' + k, note, 0.7);
  heldPlayKeys.set(k, note);
  pokes.push({ x: W * (0.14 + 0.72 * (idx / PLAY_KEYS.length)), y: H * 0.5, age: 0 });
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (heldPlayKeys.has(k)) {
    play.noteOff('kbd:' + k);
    heldPlayKeys.delete(k);
  }
});
document.getElementById('play-keys').addEventListener('click', () => setKeyboardPlay(!keyboardPlay));
document.getElementById('chamber-play')?.addEventListener('click', () => setKeyboardPlay(!keyboardPlay));

// ---------- controls + readouts ----------
const roCarrier = document.getElementById('ro-carrier');
const roAmp = document.getElementById('ro-amp');
const roCoh = document.getElementById('ro-coherence');
const roBreath = document.getElementById('ro-breath');
const roPhase = document.getElementById('ro-phase');
const roRatio = document.getElementById('ro-ratio');

function updateCarrierReadout() {
  roCarrier.textContent = `${audio.voices[0].freq.toFixed(2)} Hz`;
  suite.retranspose(); // the suite follows the carrier
}
let ui;
function rebuildControls() {
  ui = buildControls(document.getElementById('controls'),
                     audio, breath, suite, arranger, seanceCtl, startExperience,
                     updateCarrierReadout, inputController);
}
rebuildControls();
instrumentUi = buildInstrumentDepth(
  document.getElementById('instrument-controls'), audio, breath, updateCarrierReadout,
);
instrumentUi.setContext(LENSES[active], LENSES[active].instrumentContext);

const DEPTH_KEY = 'somatone.workspaceDepth';
const instrumentDepthBtn = document.createElement('button');
instrumentDepthBtn.id = 'instrument-depth';
instrumentDepthBtn.className = 'plate-btn';
instrumentDepthBtn.title = 'Show only the controls nearest the active lens';
// the depth toggle shapes the rack, so it now rides at the top of the rail —
// enter-chamber moved out of the bottom bar into the centre stance switch.
document.getElementById('control-rail').prepend(instrumentDepthBtn);
function setInstrumentDepth(on, remember = true) {
  document.body.classList.toggle('instrument', on);
  instrumentDepthBtn.classList.toggle('confirm', on);
  instrumentDepthBtn.setAttribute('aria-pressed', String(on));
  instrumentDepthBtn.textContent = on ? 'OPEN BENCH' : 'INSTRUMENT';
  instrumentDepthBtn.title = on
    ? 'Reveal the complete laboratory bench'
    : 'Show only the controls nearest the active lens';
  if (remember) {
    try { localStorage.setItem(DEPTH_KEY, on ? 'instrument' : 'bench'); }
    catch { /* private storage can fail; the current depth still works */ }
  }
  instrumentUi.setContext(LENSES[active], LENSES[active].instrumentContext);
  requestAnimationFrame(resize);
}
instrumentDepthBtn.addEventListener('click', () =>
  setInstrumentDepth(!document.body.classList.contains('instrument')));
let savedDepth = 'bench';
try { savedDepth = localStorage.getItem(DEPTH_KEY) || 'bench'; } catch { /* use bench */ }
setInstrumentDepth(savedDepth === 'instrument', false);
updateCarrierReadout();

// ---------- THE SPINE — the persistent operator console ----------
// PULSE/TUNE/MIX drawers reach the same engine setters the scattered rack used;
// nothing new in the engine, only a single place to reach it.
function nudgeCarrier(d) {
  bus.publish('intent/param',
    { target: 'carrier', param: 'freqHz',
      value: Math.round((audio.voices[0].freq + d) * 100) / 100, source: 'spine' },
    WRITERS.SHELL);
  ui.refreshVoices();
  updateCarrierReadout();
}
function applyTune(total) {          // the whole bank shifts together
  audio.setMasterTune(total);
  ui.refreshVoices();
  updateCarrierReadout();
}
function setCarrier(hz) {            // an absolute carrier set (quick-tunings)
  bus.publish('intent/param',
    { target: 'carrier', param: 'freqHz', value: Math.round(hz * 100) / 100, source: 'spine' },
    WRITERS.SHELL);
  ui.refreshVoices();
  updateCarrierReadout();
}
const spine = mountSpine({
  audio, suite, play, nudgeCarrier, applyTune, setCarrier, updateCarrierReadout,
});

// ---------- observation plates ----------
// the current state IS a recipe: capture, sign, reproduce (Manifesto §07 —
// presets are calibration references; plates are filed observations)

function captureRecipe() {
  const instrument = playedCurrent(audio);
  return {
    v: RECIPE_VERSION,
    material: instrument.kind === 'material' ? instrument.material : 'none',
    figure: 'STILL',
    played: {
      instrument: instrument.id,
      mode: play.mode(),
      chord: suite.suite ? {
        suite: suite.suite.id,
        index: suite.chordIndex,
      } : null,
    },
    voices: audio.voices.map(v => ({ on: v.on, freq: v.freq, wave: v.wave, level: v.level, pan: v.pan })),
    suiteSpread: audio.suiteSpread,
    beat: audio.beat,
    beatMode: audio.beatMode,
    ambience: audio.ambienceList(),
    detune: audio.detune,
    drive: audio.drive,
    cutoff: audio.cutoff,
    resonance: audio.resonance,
    chamber: audio.chamber,
    chamberIR: audio.chamberIR,
    echo: audio.echo,
    echoTime: audio.echoTime,
    shimmer: audio.shimmer,
    masterTune: audio.masterTune,
    bedLevel: audio.bedLevel,
    inputLevel: audio.inputLevel,
    cycle: cycle.serialize(),
    sculpt: [...audio.sculpt],
    arp: { ...arranger.arp },
    suite: suite.suite ? {
      id: suite.suite.id, clock: suite.clockMode, chord: suite.chordIndex,
    } : null,
    bpm: suite.bpm,
    pitch: suite.pitch,
    click: suite.click,
    complexity: arranger.complexity,
    stems: { ...audio.stems },
    suiteWave: audio.suiteWave,
    prophetReal: audio.prophetReal, // the A/B carrier — a versioned engine asset, so reproducible
    seance: {
      protocol: seanceCtl.state.protocolId,
      minutes: seanceCtl.state.minutes,
      vector: seanceCtl.state.vector,
    },
    breath: { inhale: breath.inhale, hold: breath.hold, exhale: breath.exhale },
    lens: active,
  };
}

function applyRecipe(r) {
  if (r?.v === 1) r = normalizeLegacyRecipe(r);
  r.voices.slice(0, audio.voices.length).forEach((v, i) => audio.setVoice(i, {
    on: !!v.on,
    freq: Math.min(2000, Math.max(30, Number(v.freq) || 136.10)),
    wave: ['sine', 'triangle', 'sawtooth', 'square', 'harmonic', 'glass', 'vox', 'prophet', 'sculpt']
      .includes(v.wave) ? v.wave : 'sine',
    level: Math.min(1, Math.max(0, Number(v.level) || 0)),
    pan: Math.min(1, Math.max(-1, Number(v.pan) || 0)),
  }));
  if (Number.isFinite(Number(r.suiteSpread)))
    audio.setSuiteSpread(Math.min(1, Math.max(0, Number(r.suiteSpread))));
  audio.setBeat(Math.min(40, Math.max(0, Number(r.beat) || 0)));
  const det = Number(r.detune);
  audio.setDetune(Number.isFinite(det) ? Math.min(20, Math.max(0, det)) : 8);
  audio.setDrive(Math.min(2.5, Math.max(1, Number(r.drive) || 1.15)));
  if (Number.isFinite(Number(r.cutoff)))
    audio.setCutoff(Math.min(8000, Math.max(200, Number(r.cutoff))));
  if (Number.isFinite(Number(r.resonance)))
    audio.setResonance(Math.min(10, Math.max(0.5, Number(r.resonance))));
  if (Number.isFinite(Number(r.chamber)))
    audio.setChamber(Math.min(1, Math.max(0, Number(r.chamber))));
  if (Number.isFinite(Number(r.shimmer)))
    audio.setShimmer(Math.min(1, Math.max(0, Number(r.shimmer))));
  // the voices already carry their tuned frequencies — restore the tune
  // value for display without re-transposing them
  if (Number.isFinite(Number(r.masterTune)))
    audio.masterTune = Math.min(24, Math.max(-24, Number(r.masterTune)));
  if (['binaural', 'monaural', 'isochronic'].includes(r.beatMode))
    audio.setBeatMode(r.beatMode);
  audio.ambienceClear();
  if (Array.isArray(r.ambience))
    for (const a of r.ambience.slice(0, 8))
      if (a && typeof a.url === 'string' && a.url.startsWith('assets/bank/')
          && materialAllowed(String(a.id))) // web demo: desktop-only material stays silent
        audio.ambienceAdd(String(a.id), a.url,
          Math.min(1, Math.max(0, Number(a.level) || 0.5)));
  if (Number.isFinite(Number(r.echo)))
    audio.setEcho(Math.min(0.6, Math.max(0, Number(r.echo))));
  if (typeof r.chamberIR === 'string') audio.setChamberIR(r.chamberIR);
  if (Array.isArray(r.sculpt)) audio.setSculpt(r.sculpt.map(Number));
  if (r.cycle) cycle.load(r.cycle);
  if (Number.isFinite(Number(r.bedLevel)))
    audio.setBedLevel(Math.min(1, Math.max(0, Number(r.bedLevel))));
  if (Number.isFinite(Number(r.inputLevel))) {
    const inputLevel = Math.min(1.5, Math.max(0, Number(r.inputLevel)));
    inputController.monitorLevel = inputLevel;
    audio.setInputLevel(inputController.armed && !inputController.monitoring ? 0 : inputLevel);
    if (inputController.armed && !inputController.monitoring) audio.inputLevel = inputLevel;
  }
  if (Number.isFinite(Number(r.echoTime)))
    audio.setEchoTime(Math.min(2, Math.max(0.05, Number(r.echoTime))));
  if (r.arp) arranger.setArp({
    dir: ['UP', 'DOWN', 'UP·DN', 'DRAW'].includes(r.arp.dir) ? r.arp.dir : 'UP·DN',
    subdiv: [1, 2, 3, 4].includes(r.arp.subdiv) ? r.arp.subdiv : 2,
    span: [1, 2].includes(r.arp.span) ? r.arp.span : 1,
    gate: Number.isFinite(Number(r.arp.gate))
      ? Math.min(1.5, Math.max(0.2, Number(r.arp.gate))) : 0.9,
  });
  if (['harmonic', 'glass', 'vox', 'prophet', 'sine', 'sculpt'].includes(r.suiteWave))
    audio.setSuiteWave(r.suiteWave);
  if (r.breath) breath.setRatio(r.breath.inhale || 4, r.breath.hold || 0, r.breath.exhale || 6);
  if (Number.isFinite(Number(r.bpm))) suite.setBpm(Number(r.bpm));
  if (Number.isFinite(Number(r.pitch))) suite.setPitch(Number(r.pitch));
  suite.click = !!r.click;
  if (Number.isFinite(Number(r.complexity))) arranger.setComplexity(Number(r.complexity));
  if (r.stems) for (const k of Object.keys(audio.stems)) {
    const v = Number(r.stems[k]);
    if (Number.isFinite(v)) audio.setStemVolume(k, Math.min(1, Math.max(0, v)));
  }
  if (r.suite && SUITES.some(s => s.id === r.suite.id)) {
    const c = r.suite.clock;
    // v1 plates stored seconds (0 = breath); v2 stores the mode itself
    suite.setClock(c === 0 ? 'breath'
      : ['breath', 'bpm'].includes(c) ? c
      : Number.isFinite(Number(c)) && Number(c) > 0 ? Number(c) : 'breath');
    suite.select(r.suite.id);
    const chordIndex = Number.isInteger(r.suite.chord)
      ? r.suite.chord : r.played?.chord?.index;
    if (Number.isInteger(chordIndex) && suite.suite?.chords?.length) {
      suite.chordIndex = Math.max(0,
        Math.min(suite.suite.chords.length - 1, chordIndex));
      suite.retranspose();
    }
  } else {
    suite.select(null);
  }
  if (r.seance) {
    if (['descente', 'immobile', 'aube', 'continuum', 'sommeil', 'genus'].includes(r.seance.protocol))
      seanceCtl.state.protocolId = r.seance.protocol;
    if ([10, 20, 30, 45].includes(r.seance.minutes)) seanceCtl.state.minutes = r.seance.minutes;
    if (r.seance.vector && Number.isFinite(Number(r.seance.vector.motility)))
      seanceCtl.state.vector = r.seance.vector;
  }
  if (Number.isInteger(r.lens) && r.lens >= 0 && r.lens < LENSES.length) setLens(r.lens);
  // the A/B real-pad carrier — reproduce it only when engaged, so opening a
  // moment at standby never prematurely builds the audio context
  if (audio.nodes) audio.setProphetReal(!!r.prophetReal);
  else audio.prophetReal = !!r.prophetReal;

  const instrumentId = r.played?.instrument;
  if (webAvailableInstruments(PLAYED_INSTRUMENTS).some(instrument => instrument.id === instrumentId))
    play.setInstrument(instrumentId);
  const playMode = r.played?.mode;
  if (Object.values(PLAY_MODES).includes(playMode))
    play.setMode(playMode);

  rebuildControls();
  updateCarrierReadout();
}

documentService = new SomaDocumentService({
  capture: captureRecipe,
  apply: async state => applyRecipe(state),
  recent: recentSessions,
  engine: ENGINE,
});
recoveryService = new RecoveryService({
  capture: captureRecipe,
  title: () => documentService.current?.title || currentFieldName(),
  onError: error => showOperationError(error, 'Recovery could not be written.'),
});
const previousSessionWasClean = recoveryService.startSession();
let recoveryCandidate = null;
let removeOpenDocumentListener = () => {};

async function openLifecycleDocument(source) {
  if (!launchDeduper.take(source)) return false;
  try {
    await documentService.loadSource(source);
    showDesktopStatus(`OPENED · ${documentService.current.title}`, 'ok');
    return true;
  } catch (error) {
    showOperationError(error, 'The SOMA document could not be opened.');
    return false;
  }
}

async function initialiseDocumentLifecycle() {
  try {
    removeOpenDocumentListener = await listenForOpenDocument(path => void openLifecycleDocument(path));
    const launch = isDesktop() ? await getLaunchDocument() : null;
    const openedLaunch = launch ? await openLifecycleDocument(launch) : false;
    if (!openedLaunch) {
      recoveryCandidate = await recoveryService.candidate();
      const decision = recoveryDecision(
        recoveryCandidate, recoveryService.lastSavedAt(), previousSessionWasClean);
      if (decision === 'offer-newer' || decision === 'offer-unclean') {
        document.getElementById('recovery-drawer').hidden = false;
      }
    }
  } catch (error) {
    showOperationError(error, 'Desktop document recovery could not start.');
  }
}

document.getElementById('recovery-restore').addEventListener('click', () => {
  try {
    if (!recoveryCandidate?.document) return;
    applyRecipe(recoveryCandidate.document.state);
    documentService.markDirty();
    document.getElementById('recovery-drawer').hidden = true;
    showDesktopStatus('FIELD RESUMED', 'ok');
  } catch (error) {
    document.getElementById('recovery-status').textContent =
      normaliseNativeError(error, 'Recovery could not be restored.').message;
  }
});
document.getElementById('recovery-dismiss').addEventListener('click', () => {
  document.getElementById('recovery-drawer').hidden = true;
  recoveryCandidate = null; // the stored candidate itself is left untouched
  showDesktopStatus('STARTING FRESH', 'info');
});

void initialiseDocumentLifecycle();

const plateFileBtn = document.getElementById('plate-file');
const plateDrawer = document.getElementById('plate-drawer');
const plateInput = document.getElementById('plate-input');
const plateStatus = document.getElementById('plate-status');

plateFileBtn.addEventListener('click', async () => {
  try {
    const plate = await filePlate(captureRecipe());
    const name = `somatone-plate-${plate.issued.replace(/[:.]/g, '-').slice(0, 19)}.json`;
    const saved = await deliver(JSON.stringify(plate, null, 2), name, 'application/json', 'roomPrints');
    try { await navigator.clipboard.writeText(plate.token); } catch { /* clipboard denied */ }
    plateFileBtn.textContent = saved.renamed ? saved.name : 'PLATE FILED';
    plateFileBtn.classList.add('confirm');
    setTimeout(() => {
      plateFileBtn.textContent = 'FILE PLATE';
      plateFileBtn.classList.remove('confirm');
    }, 2200);
  } catch (error) {
    showOperationError(error, 'The observation plate could not be filed.');
  }
});

document.getElementById('plate-load').addEventListener('click', () => {
  plateStatus.textContent = '';
  plateInput.value = '';
  plateDrawer.hidden = false;
  plateInput.focus();
});
document.getElementById('plate-cancel').addEventListener('click', () => {
  plateDrawer.hidden = true;
});
document.getElementById('plate-apply').addEventListener('click', applyPlateToken);
plateInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') applyPlateToken();
  e.stopPropagation();
});

function applyPlateToken() {
  let raw = plateInput.value.trim();
  try {
    // accept a bare token or a whole pasted certificate JSON
    if (raw.startsWith('{')) raw = JSON.parse(raw).token;
    applyRecipe(decodeToken(raw));
    plateDrawer.hidden = true;
  } catch {
    plateStatus.textContent = 'NOT A PLATE — token unreadable';
  }
}

// ---------- the tape machine ----------
// SAVE prints one loop of the arrangement; STEMS prints each layer to
// its own tape, filed together with the signed plate.

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

async function withRenderLock(btn, fn) {
  if (btn.dataset.busy) return;
  const label = btn.textContent;
  btn.dataset.busy = '1';
  btn.textContent = 'PRINTING…';
  try {
    await fn();
    btn.textContent = 'PRINTED';
    setTimeout(() => { btn.textContent = label; delete btn.dataset.busy; }, 2200);
  } catch (e) {
    console.error('render failed:', e);
    showOperationError(e, 'The rendered file could not be delivered.');
    btn.textContent = 'FAILED';
    setTimeout(() => { btn.textContent = label; delete btn.dataset.busy; }, 2200);
  }
}

const saveMixBtn = document.getElementById('save-mix');
const saveStemsBtn = document.getElementById('save-stems');

saveMixBtn.addEventListener('click', () => withRenderLock(saveMixBtn, async () => {
  const recipe = captureRecipe();
  const buffer = await renderMix(recipe);
  const name = `somatone-mix-${stamp()}.wav`;
  const saved = await deliver(encodeWav(buffer), name, 'audio/wav', 'exports');
  showDesktopStatus(saved.renamed ? `FILED AS ${saved.name}` : `FILED · ${saved.name}`, 'ok');
}));

// TAPE: the live take — pokes, drifts, and all; unrepeatable by design.
// Recorded straight to PCM and exported as WAV, like the mix and stems.
const tapeBtn = document.getElementById('tape');
tapeBtn.addEventListener('click', async () => {
  if (tapeBtn.dataset.busy) return;
  if (audio.taping) {
    const buf = audio.stopTape();
    tapeBtn.classList.remove('taping');
    if (!buf) {
      tapeBtn.textContent = 'EMPTY';
      showDesktopStatus('NO TAPE WAS CAPTURED', 'info', 5000);
      setTimeout(() => { tapeBtn.textContent = 'TAPE'; }, 2600);
      return;
    }
    tapeBtn.dataset.busy = '1';
    tapeBtn.textContent = 'FILING…';
    try {
      const name = `somatone-take-${stamp()}.wav`;
      const saved = await deliver(encodeWav(buf), name, 'audio/wav', 'recordings');
      const receipt = saved.renamed ? `FILED AS ${saved.name}` : `FILED · ${saved.name}`;
      tapeBtn.textContent = 'FILED';
      // the take must be findable: on the desktop, name the folder and offer to
      // reveal it in the file manager; in a browser, it lands in Downloads.
      if (isDesktop() && saved.path) {
        showDesktopStatus(`${receipt} · RECORDINGS`, 'ok', 10000, {
          label: 'SHOW IN FOLDER',
          onClick: () => void revealInFileManager(saved.path)
            .catch(e => showOperationError(e, 'The recordings folder could not be opened.')),
        });
      } else {
        showDesktopStatus(`SAVED · ${saved.name} → YOUR DOWNLOADS FOLDER`, 'ok', 8000);
      }
    } catch (error) {
      tapeBtn.textContent = 'FAILED';
      showOperationError(error, 'The lossless tape could not be delivered.');
    } finally {
      setTimeout(() => {
        tapeBtn.textContent = 'TAPE';
        delete tapeBtn.dataset.busy;
      }, 3200);
    }
    return;
  }
  if (!audio.nodes) audio.engage(); // the tape needs a signal path
  if (!audio.startTape()) {
    showDesktopStatus('THE TAPE HEAD IS ALREADY IN USE', 'error');
    return;
  }
  tapeBtn.textContent = 'TAPING';
  tapeBtn.classList.add('taping');
});

// ---------- FREEZE — the looper as held layers (capture-never-edit) ----------
// One button banks the sound you're making into a looping layer and starts the
// next; play over it, freeze again, stack them. Not a timeline — a bed you
// build on. The engine keeps each layer independent (direct-to-destination),
// so a fresh freeze never re-records the ones already running.
const loopBtn = document.getElementById('loop');
const loopUndoBtn = document.getElementById('loop-undo');
const loopClearBtn = document.getElementById('loop-clear');
const loopCountEl = document.getElementById('loop-count');
const freezeLevelEl = document.getElementById('freeze-level');
const freezeLevelVal = document.getElementById('freeze-level-v');
const freezeTapePitchEl = document.getElementById('freeze-tape-pitch');
const freezeTapePitchVal = document.getElementById('freeze-tape-pitch-v');
const freezeTapeLaw = document.getElementById('freeze-tape-law');
const freezeRings = document.getElementById('freeze-rings');
const captureDrawer = document.getElementById('capture-drawer');

const freezeFreeBtn = document.getElementById('freeze-free');
const freezeLockBtn = document.getElementById('freeze-lock');
const freezeModeVal = document.getElementById('freeze-mode-v');
const freezeOverBtn = document.getElementById('freeze-over');
const freezeOnlyBtn = document.getElementById('freeze-only');

// LOCK needs a pulse to lock TO: either the suite runs on the clock, or the
// free metronome is ticking. Without one, the bar line is meaningless.
const pulseDefined = () => suite.clockMode === 'bpm' || suite.click;
const barLength = () => 60 / suite.bpm * 4;   // four beats to the bar

function refreshLoopUi() {
  if (!loopBtn) return;
  const rec = audio.looperRecording;
  const n = audio.looperCount;
  const armed = audio.freezeArmed;
  loopBtn.textContent = armed ? '◷ ARMED'
    : rec ? (audio.freezePendingStop ? '● CLOSING' : '● CAPTURING')
    : (n > 0 ? '◉ FREEZE +' : '◉ FREEZE');
  loopBtn.classList.toggle('taping', rec && !armed);  // the pulsing capture lamp
  loopUndoBtn.disabled = n === 0;
  loopClearBtn.disabled = n === 0 && !rec;
  loopCountEl.textContent = n > 0 ? `${n} LAYER${n > 1 ? 'S' : ''} HELD` : '';

  const lock = audio.freezeMode === 'lock';
  freezeFreeBtn?.classList.toggle('active', !lock);
  freezeLockBtn?.classList.toggle('active', lock);
  freezeOverBtn?.classList.toggle('active', audio.freezeMonitor === 'over');
  freezeOnlyBtn?.classList.toggle('active', audio.freezeMonitor === 'frozen');
  // LOCK stays clickable even without a pulse: a dead button explains nothing,
  // and the pulse can appear at any moment. Engaging it without one says why.
  freezeLockBtn?.classList.toggle('unavailable', !pulseDefined() && !lock);
  if (freezeModeVal) {
    const bars = audio.freezeCycleBars;
    freezeModeVal.textContent = lock
      ? `FREEZE · LOCK${bars ? ` ${bars}B` : ''}`
      : 'FREEZE · FREE';
  }
  if (freezeTapePitchEl) {
    freezeTapePitchEl.value = String(audio.freezeTapeSemitones);
    freezeTapePitchEl.disabled = lock;
  }
  if (freezeTapePitchVal) {
    const semitones = audio.freezeTapeSemitones;
    freezeTapePitchVal.textContent = lock
      ? 'AVAILABLE IN FREE - LOCK HOLDS TIME'
      : (semitones > 0 ? '+' : '') + semitones + ' ST / '
        + audio.freezeTapeRate.toFixed(2) + 'x';
  }
  if (freezeTapeLaw)
    freezeTapeLaw.textContent = lock
      ? 'AVAILABLE IN FREE - LOCK HOLDS TIME'
      : 'changes pitch and loop duration together - like tape';
}
audio.onLooperChange = refreshLoopUi;   // a locked take closes on a bar line, not a press

// the performance actions, named so a MIDI footswitch calls the very same entry
// points later (no UI coupling inside the action itself)
function freezeArm() {
  if (!audio.engaged) ensureEngaged();       // freezing needs a live signal
  if (audio.freezeMode === 'lock' && pulseDefined()) audio.looperArm(barLength());
  else audio.looperArm();
  refreshLoopUi();
}

function loopPlayedArm(bars) {
  const request = validateLoopPlayed(suite.clockMode, bars);
  if (!request.ok) {
    showDesktopStatus(request.reason, 'info', 4200);
    return request;
  }
  if (audio.looperRecording) {
    showDesktopStatus('A FREEZE CAPTURE IS ALREADY IN PROGRESS', 'info', 3200);
    return { ok: false, bars, reason: 'capture already in progress' };
  }
  if (!audio.engaged) ensureEngaged();
  const delay = suite.secondsUntilNextBar();
  const ok = audio.looperArmPlayed(suite.barLength(), bars, delay);
  if (ok) {
    showDesktopStatus('LOOP PLAYED ARMED - ' + bars + ' BARS', 'ok', 2600);
    refreshLoopUi();
    spine.refresh();
  }
  return { ok, bars, reason: ok ? null : 'unable to arm capture' };
}
function freezeUndo() { audio.looperUndo(); refreshLoopUi(); }
function freezeClear() { audio.looperClear(); refreshLoopUi(); }
function setFreezeMode(mode) {
  if (mode === 'lock' && !pulseDefined()) {
    showDesktopStatus('LOCK NEEDS A PULSE — SET PULSE TO CLOCKED, OR TURN THE CLICK ON', 'info', 5000);
    return;
  }
  audio.setFreezeMode(mode, barLength());
  refreshLoopUi();
}

// CLEAR ALL erases the performance, so it must be HELD — never a stray tap or
// keydown. The fill on the button IS the confirmation; letting go cancels.
function setFreezeMonitor(mode) {
  audio.setFreezeMonitor(mode);
  refreshLoopUi();
  spine.refresh();
  return mode;
}

function setFreezeTapePitch(semitones) {
  const result = audio.setFreezeTapeSemitones(semitones);
  if (!result.ok)
    showDesktopStatus(result.reason, 'info', 3200);
  refreshLoopUi();
  spine.refresh();
  return result;
}

const CLEAR_HOLD_MS = 900;
let clearHoldTimer = null;
function startClearHold() {
  if (clearHoldTimer || (audio.looperCount === 0 && !audio.looperRecording)) return;
  loopClearBtn?.classList.add('holding');
  showDesktopStatus('HOLD TO CLEAR ALL LAYERS…', 'info', CLEAR_HOLD_MS + 400);
  clearHoldTimer = setTimeout(() => {
    clearHoldTimer = null;
    loopClearBtn?.classList.remove('holding');
    freezeClear();
    showDesktopStatus('ALL LAYERS CLEARED', 'ok', 2200);
  }, CLEAR_HOLD_MS);
}
function cancelClearHold() {
  if (!clearHoldTimer) return;
  clearTimeout(clearHoldTimer);
  clearHoldTimer = null;
  loopClearBtn?.classList.remove('holding');
  showDesktopStatus('CLEAR CANCELLED', 'info', 1400);
}

loopBtn?.addEventListener('click', freezeArm);
loopUndoBtn?.addEventListener('click', freezeUndo);
freezeFreeBtn?.addEventListener('click', () => setFreezeMode('free'));
freezeLockBtn?.addEventListener('click', () => setFreezeMode('lock'));
freezeOverBtn?.addEventListener('click', () => setFreezeMonitor('over'));
freezeOnlyBtn?.addEventListener('click', () => setFreezeMonitor('frozen'));
loopClearBtn?.addEventListener('pointerdown', startClearHold);
loopClearBtn?.addEventListener('pointerup', cancelClearHold);
loopClearBtn?.addEventListener('pointerleave', cancelClearHold);
loopClearBtn?.addEventListener('pointercancel', cancelClearHold);
freezeLevelEl?.addEventListener('input', () => {
  const v = Number(freezeLevelEl.value);
  audio.setFreezeLevel(v / 100);
  freezeLevelVal.textContent = `${v}%`;
});
freezeTapePitchEl?.addEventListener('input', () => {
  setFreezeTapePitch(Number(freezeTapePitchEl.value));
});

// FOOTSWITCH KEYS — W freezes, X releases the last layer, Shift+X clears all.
// Chosen because the AZERTY play row and the lens digits are already spoken
// for, and Enter/Space would fire whatever control has focus.
window.addEventListener('keydown', e => {
  // autorepeat must never duplicate a performance action, and no shortcut may
  // fire while a field has focus (the FREEZE LEVEL slider is an input too)
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches?.('input, textarea, select, [contenteditable]')) return;
  const k = e.key.toLowerCase();
  if (k === 'w') { e.preventDefault(); freezeArm(); }
  else if (k === 'x') {
    e.preventDefault();
    // Shift+X does NOT clear on keydown — it begins the same guarded hold the
    // button uses. Releasing the key cancels it.
    if (e.shiftKey) startClearHold(); else freezeUndo();
  }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'x' || k === 'shift') cancelClearHold();
});
window.addEventListener('blur', cancelClearHold);   // focus loss never clears

// the expanded cycles: one ring per layer, a travelling mark at its phase.
// Duration and phase are the performance facts — no waveform, no track.
function drawFreezeRings() {
  if (!freezeRings || captureDrawer?.hidden) return;
  const g = freezeRings.getContext('2d');
  const w = freezeRings.width, h = freezeRings.height;
  g.clearRect(0, 0, w, h);
  const layers = audio.looperLayers();
  const cx = w / 2, cy = h / 2;
  const outer = Math.min(w, h) / 2 - 6;
  if (!layers.length) {
    g.fillStyle = wash(PIG.ash, 0.5);
    g.font = '9px "IBM Plex Mono", monospace';
    g.textAlign = 'center';
    g.fillText(audio.looperRecording ? 'CAPTURING…' : 'NO LAYERS HELD', cx, cy + 3);
    return;
  }
  const gap = layers.length > 1 ? (outer - 8) / (layers.length - 1) : 0;
  layers.forEach((l, i) => {
    const r = outer - i * gap;
    g.strokeStyle = wash(PIG.ash, 0.45);
    g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    // the elapsed arc, then the travelling mark
    const a = -Math.PI / 2 + l.phase * Math.PI * 2;
    g.strokeStyle = wash(PIG.amber, 0.85);
    g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, a); g.stroke();
    g.fillStyle = PIG.amber;
    g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2, 0, Math.PI * 2); g.fill();
  });
  g.fillStyle = wash(PIG.ivory, 0.7);
  g.font = '9px "IBM Plex Mono", monospace';
  g.textAlign = 'center';
  g.fillText(`${layers.length}`, cx, cy + 3);
}
refreshLoopUi();

saveStemsBtn.addEventListener('click', () => withRenderLock(saveStemsBtn, async () => {
  const recipe = captureRecipe();
  const [stems, mix, plate] = [await renderStems(recipe), await renderMix(recipe),
                               await filePlate(recipe)];
  const files = [
    { name: 'mix.wav', data: encodeWav(mix) },
    ...Object.entries(stems).map(([name, buf]) =>
      ({ name: `stems/${name}.wav`, data: encodeWav(buf) })),
    { name: 'plate.json', data: new TextEncoder().encode(JSON.stringify(plate, null, 2)) },
  ];
  const name = `somatone-stems-${stamp()}.zip`;
  const saved = await deliver(makeZip(files), name, 'application/zip', 'exports');
  showDesktopStatus(saved.renamed ? `FILED AS ${saved.name}` : `FILED · ${saved.name}`, 'ok');
}));

// ---------- init lenses ----------
consolelens.bind(audio, () => ui.refreshVoices()); // the bench needs hands on the engine
cyclelens.bind(cycle);                             // the loop needs its engine
chainlens.bind(audio);                             // the signal path, shaped directly
spatiallens.bind(audio);                           // the room around the head
handmadelens.bind(audio, () => ui.refreshVoices());// hand dialogue writes the same engine
for (const l of LENSES) l.init();

// ---------- the loop ----------
let last = performance.now();
let frame = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  breath.update(dt);
  audio.update();
  audio.setBreath(breath.value);
  suite.update(dt, breath);
  arranger.update(dt);
  seance.update(dt);
  cycle.update(dt);
  driveStateEngine(dt); // the closed loop: observe → estimate → adapt

  for (let i = pokes.length - 1; i >= 0; i--) {
    pokes[i].age += dt;
    if (pokes[i].age > 2.5) pokes.splice(i, 1);
  }

  const state = {
    t, dt,
    amp: audio.amp, // the analyser is the only truth — silence is dark
    breath,
    voices: audio.visualVoices(), // bank + live chord: what reaches the air
    engaged: audio.engaged,
    pokes,
  };

  // render active lens (and outgoing lens while crossfading)
  if (fade < 1) fade = Math.min(1, fade + dt / 0.9);
  LENSES[active].render(layers[active].ctx, W, H, state);
  if (fade < 1 && previous >= 0)
    LENSES[previous].render(layers[previous].ctx, W, H, state);

  // composite to the aperture
  apctx.setTransform(1, 0, 0, 1, 0, 0);
  apctx.fillStyle = PIG.void;
  apctx.fillRect(0, 0, aperture.width, aperture.height);
  if (fade < 1 && previous >= 0) {
    apctx.globalAlpha = 1 - fade;
    apctx.drawImage(layers[previous].canvas, 0, 0);
  }
  apctx.globalAlpha = fade;
  apctx.drawImage(layers[active].canvas, 0, 0);
  apctx.globalAlpha = 1;

  // readouts (throttled — readouts breathe, they don't flicker)
  if (frame % 6 === 0) {
    roAmp.textContent = audio.amp.toFixed(3);
    roBreath.textContent = `${breath.phase} ${breath.value.toFixed(2)}`;
    roPhase.textContent = breath.cyclePhase.toFixed(2);
    const { ratio, coherence } = audio.coherence();
    roRatio.textContent = ratio ?? '—';
    roCoh.textContent = coherence === null ? '—' : coherence.toFixed(2);
    spine.refresh();
    refreshLoopUi();   // keeps LOCK availability and the cycle label live
    refreshStateReadout();
    tickSessionClock();
    ui.tick();
    instrumentUi.setContext(LENSES[active], LENSES[active].instrumentContext);
    instrumentUi.refresh();
  }

  drawScope();
  drawFreezeRings();   // early-returns unless the CAPTURE drawer is open
  frame++;
  requestAnimationFrame(loop);
}

// footer oscilloscope: the signal itself, or a resting line at standby
function drawScope() {
  const sw = scope.width / DPR, sh = scope.height / DPR;
  scopectx.fillStyle = PIG.void;
  scopectx.fillRect(0, 0, sw, sh);
  scopectx.strokeStyle = wash(PIG.amber, 0.7);
  scopectx.lineWidth = 1;
  scopectx.beginPath();
  const wave = audio.getWaveform();
  if (wave) {
    const n = 512;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * sw;
      const y = sh / 2 - wave[(i * 2) | 0] * sh * 0.42;
      if (i === 0) scopectx.moveTo(x, y); else scopectx.lineTo(x, y);
    }
  } else {
    // standby: a quiet line that breathes
    for (let i = 0; i < 64; i++) {
      const x = (i / 63) * sw;
      const y = sh / 2 + Math.sin(i * 0.5 + last / 900) * breath.value * 1.5;
      if (i === 0) scopectx.moveTo(x, y); else scopectx.lineTo(x, y);
    }
  }
  scopectx.stroke();
}

// modules booted — flag it (so the fallback timer stands down) and dismiss
// the not-served warning
window.__somatoneBooted = true;
document.getElementById('boot-plate')?.remove(); // operational — the plate leaves at once
document.getElementById('boot-warning')?.remove();

// ---------- the bench remembers ----------
// the full recipe autosaves; a reload restores the setup at standby
// (ENGAGE is always a fresh gesture — the browser demands it anyway)
const SESSION_KEY = 'somatone.session';
try {
  const saved = JSON.parse(localStorage.getItem(SESSION_KEY));
  if (saved && Array.isArray(saved.voices)) applyRecipe(saved);
} catch { /* an unreadable memory is no memory */ }

// arriving from the door with a state to generate (index.html?generate=<bank>):
// Pandora composes a fresh room over the whole library and opens it.
let didGenerate = false;
try {
  const params = new URLSearchParams(location.search);
  const wantGenerate = params.get('generate');
  const wantBreath = params.get('breath');
  if (wantBreath) didGenerate = startBreath(wantBreath);
  else if (wantGenerate) didGenerate = generateRoom(wantGenerate);
} catch { /* a bad state just opens the free instrument */ }

// arriving from a shared moment (index.html?m=<token>): open it as a room.
// The version pin decides — a foreign engine is refused, not silently played.
try {
  const mToken = didGenerate ? null : momentTokenFromURL();
  if (mToken) {
    try {
      const r = openMoment(mToken);        // throws EngineMismatch on drift
      applyRecipe(r);
      enterChamber(r.name || 'A SEALED MOMENT');
    } catch (e) {
      if (e instanceof EngineMismatch) showRefusal(mToken, e);
      // any other malformed link just falls through to the free instrument
    }
  }
} catch { /* bad link → free instrument */ }

// arriving from the library (index.html?session=<id>): arm it — the
// instrument opens named and staged, and the first ENGAGE launches it
try {
  const wantedSession = new URLSearchParams(location.search).get('session');
  if (wantedSession) {
    const s = getSession(wantedSession);
    if (s) armSession(s);
  }
} catch { /* a bad link just opens the free instrument */ }
let browserSessionTimer = null;
function markMeaningfulChange() {
  documentService?.markDirty();
  recoveryService?.markChanged();
  clearTimeout(browserSessionTimer);
  browserSessionTimer = setTimeout(() => {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(captureRecipe())); }
    catch { /* storage full or denied — the session simply isn't kept */ }
  }, 1800);
}
bus.subscribe('field/updated', markMeaningfulChange);
document.addEventListener('change', markMeaningfulChange);
document.addEventListener('input', markMeaningfulChange);
document.addEventListener('click', event => {
  if (event.target.closest('button') && !event.target.closest('.plate-panel')) markMeaningfulChange();
});
aperture.addEventListener('pointerup', markMeaningfulChange);
window.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(captureRecipe())); }
    catch { /* same */ }
    void recoveryService?.flush().catch(error =>
      showOperationError(error, 'Recovery could not be written.'));
  }
});

window.addEventListener('beforeunload', () => {
  try { removeOpenDocumentListener(); } catch { /* already released */ }
  try { inputController.teardown(); } catch { /* no live input */ }
  try { handmadelens.deactivate(); } catch { /* no camera */ }
  try { stopSensor(); } catch { /* no adaptive sensor */ }
  void recoveryService?.flush();
  recoveryService?.markClean();
});

// MIDI: notes excite the field where a hand would
const roMidi = document.getElementById('ro-midi');
initMidi(audio, {
  onNoteOn: (note, velocity, channel) =>
    play.noteOn('midi:' + channel + ':' + note, note, velocity),
  onNoteOff: (note, channel) =>
    play.noteOff('midi:' + channel + ':' + note),
  onNote: (note) => {
    pokes.push({
      x: W * (0.2 + 0.6 * Math.min(1, Math.max(0, (note - 36) / 48))),
      y: H * 0.5,
      age: 0,
    });
  },
  onState: (count) => {
    roMidi.textContent = count > 0 ? `${count} IN` : '—';
  },
  onEngage: ensureEngaged,   // a MIDI note brings the instrument up
}).then(m => { if (!m.supported) roMidi.textContent = 'N/A'; });

// ---------- the entrance: intention groups as the front door (contract §2) ----------
// The lens rail stays as secondary navigation; the entrance is the way in. It
// shows once per machine (a returning listener drops straight to the bench),
// and can be reopened from the wordmark.
const lensIndexById = (id) => LENSES.findIndex(l => l.id === id);
const entrance = mountEntrance(document.body, {
  choose: (lensId) => { const i = lensIndexById(lensId); if (i >= 0) setLens(i); },
  onEnter: () => { try { localStorage.setItem('somatone.entered', '1'); } catch { /* ignore */ } },
});
try { if (!localStorage.getItem('somatone.entered')) entrance.open(); else entrance.close(); }
catch { entrance.close(); }
document.querySelector('#masthead .wordmark')?.addEventListener('click', () => entrance.open());

truthFooter.set(LENSES[active].id); // seed the footer for the opening lens
document.getElementById('lens-caption-observed').hidden =
  typeof LENSES[active].onPointer === 'function';

// operator console access — the laboratory notebook's back door
window.SOMA = {
  audio, breath, suite, arranger, seance, seanceCtl, composeSeance, cycle, setLens,
  captureRecipe, applyRecipe, filePlate, renderMix, renderStems, loopDuration,
  store, bus, // the single-writer store + the event bus — publish intent/param to shape the field
  spine,      // the bottom console — spine.refresh() redraws its readouts
  // the FREEZE performance actions — the same entry points a MIDI footswitch
  // will call once pedal mapping arrives
  freeze: {
    arm: freezeArm, undo: freezeUndo, clear: freezeClear,
    setMonitor: setFreezeMonitor,
    setTapePitchSpeed: setFreezeTapePitch,
  },
  // THE PLAYED INSTRUMENT — one named action, so MIDI learn, a hardware
  // controller and a future plugin parameter all drive the same path instead
  // of each reaching for the spine's DOM node. `set` returns {ok, id, reason}
  // rather than throwing: an out-of-range value from a controller is an
  // ordinary event. `get` reads the engine, so it stays true across a recipe
  // load without anyone republishing it.
  play: {
    list: () => webAvailableInstruments(PLAYED_INSTRUMENTS).map(p => ({
      id: p.id, label: p.label, playable: true,
    })),
    get: () => ({ instrument: playedCurrent(audio).id, mode: play.mode() }),
    setInstrument: id => {
      // web demo: an existing-but-excluded instrument's material is not deployed
      if (webDemoActive()
          && PLAYED_INSTRUMENTS.some(p => p.id === id)
          && !webAvailableInstruments(PLAYED_INSTRUMENTS).some(p => p.id === id))
        return { ok: false, id, reason: 'this instrument lives in the desktop build' };
      const result = play.setInstrument(id);
      if (result.ok) spine.refresh();
      return result;
    },
    setMode: mode => {
      const result = play.setMode(mode);
      if (result.ok) spine.refresh();
      return result;
    },
    loopBars: bars => {
      const result = play.loopBars(bars);
      if (result.ok) spine.refresh();
      return result;
    },
    armLoop: () => play.armLoop(),
    noteOn: (owner, note, velocity) => play.noteOn(owner, note, velocity),
    noteOff: owner => play.noteOff(owner),
    releaseAll: () => play.releaseAll(),
    // Compatibility with the pre-2.4 console action.
    set: id => window.SOMA.play.setInstrument(id),
    modes: { ...PLAY_MODES },
  },
};

// ---------- THE WEB DEMO BOUNDARY (src/web-demo.js) ----------
// One block, applied last so every surface above already exists. Inside the
// desktop shell `markWebDemo` is a no-op and none of this runs.
if (markWebDemo()) {
  // Exports and downloadable captures stay on the desktop instrument. The
  // buttons disappear; platform.downloadBytes refuses as the second wall.
  for (const id of ['tape', 'save-stems', 'save-mix', 'plate-file']) {
    const btn = document.getElementById(id);
    if (btn) { btn.hidden = true; btn.setAttribute('aria-hidden', 'true'); }
  }

  // Small screens get an honest word before the bench: SOMA is a desktop
  // surface. The visitor may still step through — nothing pretends.
  const narrow = window.matchMedia('(max-width: 760px)').matches;
  if (narrow) {
    const notice = document.createElement('div');
    notice.id = 'web-demo-mobile-notice';
    notice.style.cssText =
      'position:fixed;inset:0;z-index:98;background:#141218;color:#e6e1d3;' +
      'display:flex;align-items:center;justify-content:center;text-align:center;' +
      "padding:24px;font-family:'IBM Plex Mono',monospace;";
    notice.innerHTML =
      '<div style="max-width:34ch;font-size:12px;line-height:2.1;">' +
      '<div style="letter-spacing:0.4em;text-indent:0.4em;margin-bottom:18px;">SOMA</div>' +
      '<div style="color:#a39e91;">The field wants a desk — SOMA is played ' +
      'with a keyboard, in a desktop browser. This screen can look, but it ' +
      'cannot comfortably play.</div>' +
      '<button id="web-demo-mobile-continue" style="margin-top:26px;background:none;' +
      "border:1px solid #2b2733;color:#a39e91;font-family:'IBM Plex Mono',monospace;" +
      'font-size:11px;letter-spacing:0.25em;text-indent:0.25em;padding:12px 22px;">' +
      'LOOK ANYWAY</button></div>';
    document.body.appendChild(notice);
    document.getElementById('web-demo-mobile-continue')
      .addEventListener('click', () => notice.remove());
  }
}

resize();
requestAnimationFrame(loop);
