// ============================================================
// THE SPINE — the operator's console along the bottom.
// TOP measures (the masthead); the spine governs. Five always-visible
// blocks: STATE · PULSE · TUNE · MIX · CAPTURE. Each but STATE opens a
// small drawer UPWARD. No timeline, no tracks, no grid — the field is
// grown, never edited. This module owns only the SET controls that moved
// down out of the scattered rack; the engine setters are unchanged.
// ============================================================

import { PLAYED, current as currentPlayed, set as setPlayed, labelFor } from '../played.js';

// `.sb-v` ellipsizes on overflow, which silently eats the value: TUNE reads
// "136.10 Hz · …" and the transpose is simply gone. A cell must degrade
// SEMANTICALLY instead — drop the least load-bearing part and keep a complete
// reading. `fit` writes the fullest form that actually fits.
//
// It measures rather than guessing a breakpoint, because the breakpoint is not
// knowable from CSS width alone: under Windows display scaling at 125% or 150%
// the same physical window is a much narrower CSS viewport, and a media query
// written against CSS pixels reports everything is fine while the operator is
// looking at an ellipsis. Measuring is the only thing that survives that.
const fitCache = new WeakMap();
function fit(el, forms) {
  if (!el) return;
  // Key on the CELL, never on the value's own box. `.sb-v` shrinks to its
  // content, so once a compact form is written its own clientWidth stays
  // small - key on that and the cache never sees room reappear, leaving the
  // ladder ONE-WAY: it degrades when the window narrows and stays degraded
  // when the window is widened again. The cell is laid out by flex and is
  // the honest measure of how much room there actually is.
  const cell = el.closest('.spine-cell') || el.parentElement;
  const key = (cell ? cell.clientWidth : 0) + '|' + forms.join(' ');
  if (fitCache.get(el) === key) return;   // nothing moved; skip the reflow
  for (let i = 0; i < forms.length; i++) {
    el.textContent = forms[i];
    // the last form is the floor: something legible always survives
    if (i === forms.length - 1 || el.scrollWidth <= el.clientWidth + 1) break;
  }
  fitCache.set(el, key);
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

// a labelled ±stepper: LABEL  [−] value [+]
function stepRow(label, read, onStep) {
  const row = el('div', 'spine-step');
  const lab = el('span', 'spine-step-k', label);
  const minus = el('button', 'spine-step-btn', '−');
  const val = el('span', 'spine-step-v');
  const plus = el('button', 'spine-step-btn', '+');
  const sync = () => { val.textContent = read(); };
  minus.addEventListener('click', () => { onStep(-1); sync(); });
  plus.addEventListener('click', () => { onStep(1); sync(); });
  row.append(lab, minus, val, plus);
  sync();
  return { row, sync };
}

// a labelled slider: LABEL  |---o---|  reading
function sliderRow(label, min, max, value, onInput, fmt) {
  const row = el('div', 'spine-slider');
  const lab = el('span', 'spine-step-k', label);
  const input = el('input');
  input.type = 'range';
  input.min = String(min); input.max = String(max); input.value = String(value);
  const val = el('span', 'spine-step-v', fmt(value));
  input.addEventListener('input', () => {
    const v = Number(input.value);
    onInput(v);
    val.textContent = fmt(v);
  });
  row.append(lab, input, val);
  return { row, set: (v) => { input.value = String(v); val.textContent = fmt(v); } };
}

// a 2-state (or n-state) toggle group: LABEL  [A][B]
function toggleRow(label, opts, isActive, onPick) {
  const row = el('div', 'spine-toggle');
  const lab = el('span', 'spine-step-k', label);
  row.appendChild(lab);
  const btns = opts.map(o => {
    const b = el('button', 'spine-opt', o.label);
    b.addEventListener('click', () => { onPick(o.value); sync(); });
    row.appendChild(b);
    return b;
  });
  const sync = () => opts.forEach((o, i) => btns[i].classList.toggle('active', isActive(o.value)));
  sync();
  return { row, sync };
}

// a semitone count → its interval name, in the lab's short register
const INTERVALS = ['UNISON', 'MINOR 2ND', 'MAJOR 2ND', 'MINOR 3RD', 'MAJOR 3RD',
  'FOURTH', 'TRITONE', 'FIFTH', 'MINOR 6TH', 'MAJOR 6TH', 'MINOR 7TH', 'MAJOR 7TH', 'OCTAVE'];
const intervalName = (st) => {
  const a = Math.abs(st);
  const base = INTERVALS[a % 12] || `${a} ST`;
  const oct = Math.floor(a / 12);
  const tag = oct > 0 && a % 12 !== 0 ? `${base} +${oct}·8` : (a % 12 === 0 && oct > 0 ? `${oct}·OCTAVE` : base);
  return st < 0 ? `−${tag}` : tag;
};

// ---------------- the mount ----------------
// deps: { audio, suite, nudgeCarrier(dir), applyTune(), refreshVoices(),
//         updateCarrierReadout() }
export function mountSpine(deps) {
  const { audio, suite } = deps;

  const drawers = new Map(); // block → drawer element
  const syncers = [];        // drawer-content refreshers, run on open

  // ---- drawer toggling: one open at a time, opens UP, Escape/outside close ----
  const blocks = [...document.querySelectorAll('.spine-block[data-spine-drawer]')];
  for (const block of blocks) {
    const drawer = document.getElementById(block.dataset.spineDrawer);
    if (!drawer) continue;
    drawers.set(block, drawer);
    block.addEventListener('click', () => {
      const open = drawer.hidden;
      closeDrawers();
      if (open) { drawer.hidden = false; block.setAttribute('aria-expanded', 'true'); }
    });
  }

  function closeDrawers() {
    let closed = false;
    for (const [block, drawer] of drawers) {
      if (!drawer.hidden) { drawer.hidden = true; block.setAttribute('aria-expanded', 'false'); closed = true; }
    }
    return closed;
  }

  // a click outside the spine dismisses any open drawer
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('.spine-cell')) closeDrawers();
  });

  // ---------------- PULSE — the temporal clock ----------------
  {
    const d = document.getElementById('pulse-drawer');
    const clock = toggleRow('CLOCK',
      [{ label: 'FREE', value: 'breath' }, { label: 'CLOCKED', value: 'bpm' }],
      (v) => suite.clockMode === v,
      (v) => suite.setClock(v));
    const bpm = stepRow('BPM',
      () => `${suite.bpm}`,
      (dir) => suite.setBpm(suite.bpm + dir * 2));
    const click = toggleRow('CLICK',
      [{ label: 'OFF', value: false }, { label: 'ON', value: true }],
      (v) => suite.click === v,
      (v) => { suite.click = v; });
    const level = sliderRow('LEVEL', 0, 100, Math.round(audio.clickLevel * 100),
      (v) => audio.setClickLevel(v / 100), (v) => `${v}%`);
    const note = el('div', 'annotation', 'the temporal clock — free-running or on the grid, its metronome loud or tucked under. divisions, swing and loop length arrive with the looper.');
    d.append(clock.row, bpm.row, click.row, level.row, note);
    syncers.push(() => { clock.sync(); bpm.sync(); click.sync(); level.set(Math.round(audio.clickLevel * 100)); });
  }

  // ---------------- TUNE — the global pitch ----------------
  {
    const d = document.getElementById('tune-drawer');
    // fractional master tune → semis + cents, tracked here, applied together
    let semInt = Math.trunc(audio.masterTune);
    let centsInt = Math.round((audio.masterTune - semInt) * 100);
    const apply = () => { deps.applyTune(semInt + centsInt / 100); syncReadouts(); };

    const carrier = stepRow('CARRIER',
      () => `${audio.voices[0].freq.toFixed(2)} Hz`,
      (dir) => { deps.nudgeCarrier(dir * 0.5); });
    const semis = stepRow('TRANSPOSE',
      () => `${semInt > 0 ? '+' : ''}${semInt} ST`,
      (dir) => { semInt = Math.max(-24, Math.min(24, semInt + dir)); apply(); });
    const cents = stepRow('FINE',
      () => `${centsInt > 0 ? '+' : ''}${centsInt} ¢`,
      (dir) => { centsInt = Math.max(-50, Math.min(50, centsInt + dir * 5)); apply(); });

    const grid = el('div', 'spine-readout-grid');
    const kv = (k) => { const r = el('div', 'spine-kv'); r.append(el('span', 'spine-kv-k', k)); const v = el('span', 'spine-kv-v'); r.appendChild(v); grid.appendChild(r); return v; };
    const vInterval = kv('INTERVAL'), vRatio = kv('RATIO'), vDest = kv('DEST');

    // quick tunings: reset the transpose, or set a named carrier (432 Hz)
    const quick = el('div', 'spine-toggle');
    quick.append(el('span', 'spine-step-k', 'QUICK'));
    const reset = el('button', 'spine-opt', 'UNISON');
    reset.title = 'return the transpose to 0 ST, 0 ¢';
    reset.addEventListener('click', () => { semInt = 0; centsInt = 0; apply(); });
    const p432 = el('button', 'spine-opt', '432 Hz');
    p432.title = 'set the carrier to 432 Hz';
    p432.addEventListener('click', () => { deps.setCarrier?.(432); syncReadouts(); });
    quick.append(reset, p432);

    const note = el('div', 'annotation', 'the whole bank shifts together · destination is what sounds');
    d.append(carrier.row, semis.row, cents.row, grid, quick, note);

    function syncReadouts() {
      const total = semInt + centsInt / 100;
      vInterval.textContent = intervalName(semInt);
      vRatio.textContent = Math.pow(2, total / 12).toFixed(4);
      vDest.textContent = `${audio.voices[0].freq.toFixed(2)} Hz`;
      carrier.sync(); semis.sync(); cents.sync();
    }
    syncReadouts();
    // when the carrier moves from elsewhere (arrows, voices tab), refresh here
    syncers.push(() => {
      semInt = Math.trunc(audio.masterTune);
      centsInt = Math.round((audio.masterTune - semInt) * 100);
      syncReadouts();
    });
  }

  // ---------------- MIX — synth / source and the output body ----------------
  {
    const d = document.getElementById('mix-drawer');
    // BALANCE as a crossfade: −100 all SYNTH · 0 even · +100 all SOURCE
    const bal = sliderRow('BALANCE', -100, 100, Math.round(audio.balance * 100),
      (v) => audio.setBalance(v / 100),
      (v) => v === 0 ? 'CENTER' : (v < 0 ? `VOICE ${-v}` : `FIELD ${v}`));
    const play = sliderRow('PLAYED', 0, 150, Math.round(audio.playLevel * 100),
      (v) => audio.setPlayLevel(v / 100),
      (v) => `${v}%`);
    const out = sliderRow('OUTPUT', 0, 100, Math.round(audio.masterLevel * 100),
      (v) => audio.setMasterLevel(v / 100),
      (v) => `${v}%`);
    const note = el('div', 'annotation', 'VOICE (the instrument you play) against FIELD (the recorded material) · how loud your played notes sit · then the output');
    d.append(bal.row, play.row, out.row, note);
    syncers.push(() => {
      bal.set(Math.round(audio.balance * 100));
      play.set(Math.round(audio.playLevel * 100));
      out.set(Math.round(audio.masterLevel * 100));
    });
  }

  // when any drawer opens, re-sync its contents to the live engine
  for (const [block, drawer] of drawers) {
    block.addEventListener('click', () => { if (!drawer.hidden) syncers.forEach(fn => fn()); });
  }

  // ---------------- PLAYED — the instrument under your hands ----------------
  // One action, listed once. The rows that cannot be selected yet are shown
  // greyed with the engine version they wait for, because a missing row reads
  // as a missing feature while a greyed one reads as a schedule.
  const playedDrawer = document.getElementById('played-drawer');
  if (playedDrawer) {
    const lede = el('div', 'spine-drawer-row spine-drawer-lede');
    lede.append(el('span', 'spine-drawer-k', 'PLAYED'),
      el('span', 'spine-drawer-say',
        'What the keys, MIDI and the play row sound. Changing it leaves the FIELD untouched.'));
    playedDrawer.appendChild(lede);

    const row = el('div', 'spine-drawer-row');
    row.appendChild(el('span', 'spine-drawer-k', 'INSTRUMENT'));
    const grid = el('div', 'played-grid');
    const buttons = [];
    for (const inst of PLAYED) {
      const b = el('button', 'spine-opt played-opt', inst.label);
      b.title = inst.pending
        ? `${inst.note} · arrives at engine ${inst.pending}`
        : inst.note;
      if (inst.pending) { b.classList.add('pending'); b.disabled = true; }
      b.addEventListener('click', () => {
        const r = setPlayed(audio, inst.id);
        if (r.ok) { syncPlayed(); refresh(); }
      });
      buttons.push([inst, b]);
      grid.appendChild(b);
    }
    row.appendChild(grid);
    playedDrawer.appendChild(row);

    const foot = el('div', 'spine-drawer-row spine-drawer-lede');
    foot.append(el('span', 'spine-drawer-k', ''),
      el('span', 'spine-drawer-say',
        'PROPHET II and STEINWAY LITE are registered and measured. They become playable when a '
        + 'material can be sealed into a moment — offering them sooner would mean a moment that '
        + 'does not reproduce what you heard.'));
    playedDrawer.appendChild(foot);

    var syncPlayed = () => {
      const now = currentPlayed(audio);
      for (const [inst, b] of buttons) b.classList.toggle('active', inst.id === now.id);
    };
    syncPlayed();
    syncers.push(syncPlayed);
  }

  // ---------------- the readouts on the blocks themselves ----------------
  const roPlayed = document.getElementById('spine-played-v');
  const roPulse = document.getElementById('spine-pulse-v');
  const roTuneSt = document.getElementById('spine-tune-st');
  const roMix = document.getElementById('spine-mix-v');
  const roCap = document.getElementById('spine-capture-v');
  const captureBlock = document.getElementById('spine-capture');
  const capturePhase = document.getElementById('capture-phase');
  const capturePhaseFill = capturePhase?.querySelector('i');
  const tapeBtn = document.getElementById('tape');
  const freezeStateEl = document.getElementById('freeze-state-v');
  const loopBtn = document.getElementById('loop');
  const tuneVal = document.getElementById('spine-tune-v');
  const tuneRest = document.getElementById('spine-tune-rest');

  function refresh() {
    // PLAYED — read from the engine, never from a remembered selection, so a
    // recipe load or a session recall reports correctly without being told
    const nowPlayed = currentPlayed(audio);
    fit(roPlayed, [labelFor(nowPlayed), labelFor(nowPlayed, true)]);
    // PULSE — the tempo is the value; the unit and the click are decoration
    const clocked = suite.clockMode === 'bpm';
    const beat = suite.click ? ' · ♩' : '';
    fit(roPulse, clocked
      ? [`${suite.bpm} BPM${beat}`, `${suite.bpm}${beat}`, `${suite.bpm}`]
      : [`FREE${beat}`, 'FREE']);
    // TUNE (carrier Hz is set by updateCarrierReadout into #ro-carrier).
    // The carrier is the value you steer by, so the transpose yields first —
    // and it is HIDDEN rather than ellipsed, so what remains is still true.
    const st = Math.round(audio.masterTune);
    roTuneSt.textContent = `${st >= 0 ? '+' : ''}${st} ST`;
    if (tuneVal && tuneRest) {
      tuneRest.style.display = '';
      if (tuneVal.scrollWidth > tuneVal.clientWidth + 1) tuneRest.style.display = 'none';
    }
    // MIX — one language with the drawer's BALANCE slider: CENTER / FIELD n / VOICE n
    const b = Math.round(audio.balance * 100);
    const bal = b === 0 ? 'CENTER' : (b > 0 ? `FIELD ${b}` : `VOICE ${-b}`);
    const out = Math.round(audio.masterLevel * 100);
    fit(roMix, [`${bal} · OUT ${out}%`, `${bal} · ${out}%`, bal]);
    // CAPTURE — surface a live freeze/tape state so the block reads as active,
    // and pulse the whole block while recording so it's unmistakable anywhere
    const taping = tapeBtn?.classList.contains('taping');
    const recording = audio.looperRecording || taping;
    const n = audio.looperCount;
    // The cycle law only means something once a layer exists, so it is appended
    // rather than always shown: CAPTURE · 2 FROZEN · LOCK 1B tells you the count
    // AND the law in one reading, which is what you need mid-performance.
    const bars = audio.freezeCycleBars;
    const law = audio.freezeMode === 'lock'
      ? (bars > 0 ? `LOCK ${bars}B` : 'LOCK')
      : 'FREE';
    // the count and the law both matter mid-performance, so the WORD yields
    // before either of them does: 2 FROZEN · LOCK 1B → 2F · LOCK 1B → 2F
    fit(roCap, audio.looperRecording ? ['● RECORDING', '● REC']
      : n > 0 ? [`◉ ${n} FROZEN · ${law}`, `◉ ${n}F · ${law}`, `◉ ${n}F`]
      : taping ? ['● REC']
      : ['● READY']);
    captureBlock?.classList.toggle('recording', !!recording);
    // the same state, spelled out where there is room for words
    if (freezeStateEl) {
      freezeStateEl.textContent = audio.looperRecording ? 'CAPTURING'
        : n === 0 ? 'NO LAYERS'
        : n === 1 ? '1 FROZEN'
        : `${n} FROZEN`;
      freezeStateEl.classList.toggle('live', !!audio.looperRecording);
    }
    // the action names what it will do next, so the button is never ambiguous
    if (loopBtn) loopBtn.textContent = audio.looperRecording ? '■ STOP & FREEZE' : '◉ FREEZE LAYER';
    // the collapsed cycle: the oldest layer is the reference the ear follows
    if (capturePhase) {
      const layers = audio.looperLayers();
      capturePhase.hidden = layers.length === 0;
      if (layers.length && capturePhaseFill)
        capturePhaseFill.style.width = `${(layers[0].phase * 100).toFixed(1)}%`;
    }
  }
  refresh();

  return { refresh, closeDrawers };
}
