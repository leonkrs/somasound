// Laboratory controls (Manifesto §07). Every control shows its quantity.
// Builds the right rail: oscillator bank, breath clock, calibration
// references. Talks only to the audio engine and breath clock.

import { PLANETARY, MERIDIAN, SOLFEGGIO, BREATH_RATIOS, applyPreset } from '../presets.js';
import { SUITES, SUITE_CLOCKS, FAMILIES } from '../engine/suites.js';
import { ARP_DIRS, ARP_RATES } from '../engine/arrange.js';
import { CHAMBERS } from '../engine/chamber.js';
import { PROTOCOLS } from '../engine/seance.js';
import { EXPERIENCES } from '../experiences.js';
import { PROVENANCE } from '../provenance.js';
import { BANKS, BANK_ORDER, derive, resolve, mintSeed } from '../engine/pandora.js';
import { saveSession } from '../library.js';
import { bus, WRITERS } from '../core/bus.js';

// ROUTE (migration audit): shaping controls no longer call audio.set* directly —
// they publish an intent the single-writer store applies (→ FieldState + engine).
// The store runs synchronously inside publish(), so a following refresh() reads
// the updated engine. Params with no §4 home stay tagged `// DIRECT-WRITE:`.
function emit(target, param, value) {
  bus.publish('intent/param', { target, param, value, source: 'controls' }, WRITERS.SHELL);
}
// a setVoice patch expressed as store intents — voice 0's freq/level ARE the carrier
function voiceEmit(i, id, patch) {
  const carrier = i === 0;
  if (patch.on !== undefined)    emit(`voice:${id}`, 'muted', !patch.on);
  if (patch.freq !== undefined)  emit(carrier ? 'carrier' : `voice:${id}`, 'freqHz', patch.freq);
  if (patch.level !== undefined) emit(carrier ? 'carrier' : `voice:${id}`, carrier ? 'amplitude' : 'level', patch.level);
  if (patch.pan !== undefined)   emit(`voice:${id}`, 'pan', patch.pan);
  if (patch.wave !== undefined)  emit(`voice:${id}`, 'waveform', patch.wave);
}

const WAVES = [
  { id: 'sine', label: 'SIN' },
  { id: 'triangle', label: 'TRI' },
  { id: 'sawtooth', label: 'SAW' },
  { id: 'square', label: 'SQR' },
  { id: 'harmonic', label: 'HRM' },
  { id: 'glass', label: 'GLS' },
  { id: 'vox', label: 'VOX' },
  { id: 'prophet', label: 'PRO' },
  { id: 'sculpt', label: 'SCP' },
];

let BANK = null; // the field-library manifest, fetched once

// ---------- the paged bench ----------
// The full bench is sixteen sections; stacked in one scroll they all compete
// all the time. Five pages give each family its own surface. The page choice
// persists in its own key (never FOLD_KEY — the fold layout is the
// operator's own bench, and a page turn must not rewrite it).
export const BENCH_PAGES = Object.freeze([
  { id: 'play',   label: 'PLAY',   note: 'experiences · séance · pandora · breath' },
  { id: 'voices', label: 'VOICES', note: 'the oscillator bank · beat · transpose' },
  { id: 'chain',  label: 'CHAIN',  note: 'timbre · rooms · sources' },
  { id: 'field',  label: 'FIELD',  note: 'suites · arrangement · layers' },
  { id: 'bank',   label: 'BANK',   note: 'calibration references' },
]);
const PAGE_KEY = 'somatone.benchPage';

export function clampBenchPage(id) {
  return BENCH_PAGES.some(p => p.id === id) ? id : BENCH_PAGES[0].id;
}
function readBenchPage() {
  try { return clampBenchPage(localStorage.getItem(PAGE_KEY)); }
  catch { return BENCH_PAGES[0].id; }
}

const BEAT_BANDS = [
  { label: 'OFF',      beat: 0 },
  { label: 'Δ 2.00',   beat: 2 },
  { label: 'θ 6.00',   beat: 6 },
  { label: 'SCHU 7.83', beat: 7.83 },
  { label: 'α 10.00',  beat: 10 },
  { label: 'β 20.00',  beat: 20 },
  { label: 'γ 40.00',  beat: 40 },
];

export function buildControls(
  root, audio, breathClock, suiteEngine, arranger, seanceCtl,
  startExperience, onCarrierChange, inputController,
) {
  // the panel rebuilds on every experience start — retire any meter loop
  // from the previous build so intervals never stack up on detached nodes
  if (audio._meterTimer) { clearInterval(audio._meterTimer); audio._meterTimer = null; }
  root.innerHTML = '';

  // ---------- the page bar: five surfaces, not one scroll ----------
  root.dataset.page = readBenchPage();
  const pageBar = el('div', 'bench-pages');
  const pageNote = el('div', 'bench-page-note annotation');
  const pageBtns = BENCH_PAGES.map(p => {
    const b = el('button', 'bench-page');
    b.textContent = p.label;
    b.title = p.note;
    b.addEventListener('click', () => {
      root.dataset.page = p.id;
      try { localStorage.setItem(PAGE_KEY, p.id); } catch { /* the page still turns */ }
      syncPages();
    });
    pageBar.appendChild(b);
    return b;
  });
  const syncPages = () => {
    pageBtns.forEach((b, i) => b.classList.toggle('active', BENCH_PAGES[i].id === root.dataset.page));
    const page = BENCH_PAGES.find(p => p.id === root.dataset.page);
    pageNote.textContent = page ? page.note : '';
  };
  root.appendChild(pageBar);
  root.appendChild(pageNote);
  syncPages();

  // ---------- EXPERIENCES ----------
  // the one-tap door: pick a binaural preset and the instrument
  // configures itself and plays. ENTRAINMENT-tier — headphones required.
  const expSec = section(root, 'EXPERIENCES', 'play');
  const expGrid = el('div', 'beat-grid experience-grid');
  // a preview bench under the grid: hover or focus a card and it reports
  // what that experience is for, before the one tap commits
  const expPrev = el('div', 'xp-preview');
  expPrev.innerHTML =
    '<span class="xp-prev-head">—</span><span class="xp-prev-note">hover an experience to read what it does</span>';
  const prevHead = expPrev.querySelector('.xp-prev-head');
  const prevNote = expPrev.querySelector('.xp-prev-note');
  const showPrev = exp => {
    prevHead.textContent = `${exp.name} · ${exp.band} · ${exp.carrier} Hz`;
    prevNote.textContent = exp.note;
  };
  EXPERIENCES.forEach(exp => {
    const b = el('button', 'experience-btn');
    b.innerHTML = `<span class="xp-name">${exp.name}</span><span class="xp-band">${exp.band}</span>`;
    b.title = exp.note;
    b.addEventListener('mouseenter', () => showPrev(exp));
    b.addEventListener('focus', () => showPrev(exp));
    b.addEventListener('click', () => { showPrev(exp); startExperience(exp); });
    expGrid.appendChild(b);
  });
  expSec.appendChild(expGrid);
  expSec.appendChild(expPrev);
  const expNote = el('div', 'annotation');
  expNote.textContent = 'selecting enters the field · every lens remains available · headphones required for binaural beats';
  expSec.appendChild(expNote);
  const catalogueLink = el('a', 'plate-btn xp-catalogue-link');
  catalogueLink.href = 'library.html';
  catalogueLink.textContent = 'OPEN THE WHOLE CATALOGUE →';
  catalogueLink.title = 'Natural fields, signals, research, expeditions, instruments, drifts, nappes and compositions';
  expSec.appendChild(catalogueLink);

  // ---------- SÉANCE ----------
  // a scored program: protocol × duration × reading → one deterministic
  // piece. The reading is the seed; the seed is you, now.
  const seSec = section(root, 'SÉANCE', 'play', 'orientation');
  const protoRow = el('div', 'beat-grid');
  const protoBtns = PROTOCOLS.map(p => {
    const b = el('button', 'ratio-btn');
    b.textContent = p.name;
    b.title = p.note;
    b.addEventListener('click', () => { seanceCtl.state.protocolId = p.id; syncSeance(); });
    protoRow.appendChild(b);
    return b;
  });
  seSec.appendChild(protoRow);
  const durRow = el('div', 'ratio-row');
  const durBtns = [10, 20, 30, 45].map(m => {
    const b = el('button', 'ratio-btn');
    b.textContent = `${m} MIN`;
    b.addEventListener('click', () => { seanceCtl.state.minutes = m; syncSeance(); });
    durRow.appendChild(b);
    return b;
  });
  seSec.appendChild(durRow);
  const readRow = el('div', 'plate-actions');
  const readBtn = el('button', 'plate-btn');
  readBtn.textContent = 'TAKE READING';
  readBtn.title = 'the camera measures the operator and the room — the séance is seeded by it';
  readBtn.addEventListener('click', () => seanceCtl.takeReading());
  const beginBtn = el('button', 'plate-btn seance-btn');
  beginBtn.addEventListener('click', () => { seanceCtl.toggle(); syncSeance(); });
  readRow.append(readBtn, beginBtn);
  seSec.appendChild(readRow);
  const readingLine = el('div', 'annotation');
  seSec.appendChild(readingLine);
  const seanceReadout = el('div', 'suite-readout');
  seanceReadout.textContent = '—';
  seSec.appendChild(seanceReadout);

  function syncSeance() {
    protoBtns.forEach((b, i) =>
      b.classList.toggle('active', PROTOCOLS[i].id === seanceCtl.state.protocolId));
    durBtns.forEach((b, i) =>
      b.classList.toggle('active', [10, 20, 30][i] === seanceCtl.state.minutes));
    const active = seanceCtl.engine.active;
    beginBtn.textContent = active ? 'END SÉANCE' : 'BEGIN';
    beginBtn.dataset.on = String(active);
    const v = seanceCtl.state.vector;
    readingLine.textContent = v
      ? `READ ${v.takenAt ? v.takenAt.slice(11, 16) : ''} · MOT ${v.motility.toFixed(2)} · ` +
        `LUX ${v.lux.toFixed(2)} · ` +
        (v.respiration ? `RESP ${v.respiration}/min` : 'RESP unresolved')
      : 'UNREAD — the séance will use the neutral vector';
  }
  syncSeance();

  // ---------- HARMONIC SUITES ----------
  // ~100 loopable chord fields across eleven families, transposed to
  // carrier + PITCH; advancing per breath, per BPM (4 beats a field),
  // or on a fixed clock
  const suiteSec = section(root, 'HARMONIC SUITES', 'field');

  let family = suiteEngine.suite ? suiteEngine.suite.family : 'noct';
  const famGrid = el('div', 'beat-grid fam-grid');
  const famBtns = FAMILIES.map(f => {
    const b = el('button', 'ratio-btn');
    b.textContent = f.label;
    b.addEventListener('click', () => { family = f.id; renderList(); syncFamilies(); });
    famGrid.appendChild(b);
    return b;
  });
  suiteSec.appendChild(famGrid);

  const actionRow = el('div', 'ratio-row');
  const offBtn = el('button', 'ratio-btn');
  offBtn.textContent = 'OFF';
  offBtn.addEventListener('click', () => { suiteEngine.select(null); syncSuites(); });
  const drawBtn = el('button', 'ratio-btn');
  drawBtn.textContent = 'DRAW';
  drawBtn.title = 'draw a random suite from the whole library';
  drawBtn.addEventListener('click', () => {
    const pick = suiteEngine.draw();
    family = pick.family;
    renderList();
    syncFamilies();
    syncSuites();
  });
  actionRow.append(offBtn, drawBtn);
  suiteSec.appendChild(actionRow);

  const suiteList = el('div', 'preset-list suite-list');
  suiteSec.appendChild(suiteList);
  let suiteBtns = [];
  function renderList() {
    suiteList.innerHTML = '';
    suiteBtns = SUITES.filter(s => s.family === family).map(s => {
      const b = el('button', 'preset-btn');
      b.innerHTML = `<span>${s.name}</span><span class="pf">${s.chords.length} · ${s.note}</span>`;
      b.addEventListener('click', () => { suiteEngine.select(s.id); syncSuites(); });
      suiteList.appendChild(b);
      return b;
    });
    syncSuites();
  }

  const clockRow = el('div', 'ratio-row');
  const clockBtns = SUITE_CLOCKS.map(c => {
    const b = el('button', 'ratio-btn');
    b.textContent = c.label;
    b.addEventListener('click', () => { suiteEngine.setClock(c.mode); syncClocks(); });
    clockRow.appendChild(b);
    return b;
  });
  suiteSec.appendChild(clockRow);

  // BPM: steppers + TAP (the lamp blinks the beat when BPM drives)
  const bpmRow = el('div', 'freq-row');
  const bpmLabel = el('span', 'slider-label');
  bpmLabel.textContent = 'BPM';
  const bpmMinus = stepBtn('−', () => { suiteEngine.setBpm(suiteEngine.bpm - 2); syncBpm(); });
  const bpmVal = el('span', 'freq-value');
  const bpmPlus = stepBtn('+', () => { suiteEngine.setBpm(suiteEngine.bpm + 2); syncBpm(); });
  const tapBtn = el('button', 'ratio-btn tap-btn');
  tapBtn.textContent = 'TAP';
  tapBtn.title = 'tap the tempo';
  tapBtn.addEventListener('click', () => { suiteEngine.tap(); syncBpm(); });
  bpmRow.append(bpmLabel, bpmMinus, bpmVal, bpmPlus, tapBtn);
  suiteSec.appendChild(bpmRow);

  // CLICK + PITCH share a row of laboratory space
  const cpRow = el('div', 'freq-row');
  const clickBtn = el('button', 'toggle');
  clickBtn.addEventListener('click', () => {
    suiteEngine.click = !suiteEngine.click;
    syncClick();
  });
  const pitchLabel = el('span', 'slider-label');
  pitchLabel.textContent = 'PITCH';
  const pitchMinus = stepBtn('−', () => { suiteEngine.setPitch(suiteEngine.pitch - 1); syncPitch(); });
  const pitchVal = el('span', 'freq-value pitch-value');
  const pitchPlus = stepBtn('+', () => { suiteEngine.setPitch(suiteEngine.pitch + 1); syncPitch(); });
  cpRow.append(clickBtn, pitchLabel, pitchMinus, pitchVal, pitchPlus);
  suiteSec.appendChild(cpRow);

  const suiteWaveRow = el('div', 'slider-row');
  const swLabel = el('span', 'slider-label');
  swLabel.textContent = 'VOICE';
  const swBtns = el('div', 'wave-grid suite-waves');
  ['harmonic', 'glass', 'vox', 'prophet', 'sine', 'sculpt'].forEach(w => {
    const b = el('button', 'wave-btn');
    b.textContent = WAVES.find(x => x.id === w).label;
    b.addEventListener('click', () => { audio.setSuiteWave(w); syncSuiteWave(); });
    swBtns.appendChild(b);
  });
  suiteWaveRow.append(swLabel, swBtns);
  suiteSec.appendChild(suiteWaveRow);
  // how wide the five chord voices sit across the stereo field
  sliderRow(suiteSec, 'SPREAD', 0, 100, Math.round(audio.suiteSpread * 100),
            v => emit('spatial', 'spread', v / 100), v => (v / 100).toFixed(2));
  const suiteReadout = el('div', 'suite-readout');
  suiteReadout.textContent = '—';
  suiteSec.appendChild(suiteReadout);

  function syncFamilies() {
    famBtns.forEach((b, i) => b.classList.toggle('active', FAMILIES[i].id === family));
  }
  function syncSuites() {
    offBtn.classList.toggle('active', !suiteEngine.suite);
    const visible = SUITES.filter(s => s.family === family);
    suiteBtns.forEach((b, i) =>
      b.classList.toggle('active', suiteEngine.suite === visible[i]));
  }
  function syncClocks() {
    clockBtns.forEach((b, i) =>
      b.classList.toggle('active', SUITE_CLOCKS[i].mode === suiteEngine.clockMode));
  }
  function syncBpm() { bpmVal.textContent = String(suiteEngine.bpm); }
  function syncClick() {
    clickBtn.textContent = 'CLICK';
    clickBtn.dataset.on = String(suiteEngine.click);
  }
  function syncPitch() {
    const p = suiteEngine.pitch;
    pitchVal.textContent = `${p > 0 ? '+' : ''}${p} ST`;
  }
  function syncSuiteWave() {
    [...swBtns.children].forEach(b => {
      const w = WAVES.find(x => x.label === b.textContent);
      b.classList.toggle('active', w && w.id === audio.suiteWave);
    });
  }
  renderList();
  syncFamilies(); syncClocks(); syncBpm(); syncClick(); syncPitch(); syncSuiteWave();

  // ---------- ARRANGEMENT ----------
  // complexity gates the stems; the sliders are the operator's desk
  const arr = section(root, 'ARRANGEMENT', 'field');
  const cxRow = el('div', 'ratio-row');
  const cxBtns = [1, 2, 3, 4, 5].map(c => {
    const b = el('button', 'ratio-btn');
    b.textContent = `C${c}`;
    b.title = ['field pad alone', '+ bass root', '+ figuration (quarters)',
               'figuration in eighths', 'figuration in triplets'][c - 1];
    b.addEventListener('click', () => { arranger.setComplexity(c); syncComplexity(); });
    cxRow.appendChild(b);
    return b;
  });
  arr.appendChild(cxRow);
  const STEM_ROWS = [
    ['field',  'FIELD'],
    ['bass',   'BASS'],
    ['figure', 'FIGURE'],
    ['pedal',  'PEDAL'],
    ['air',    'AIR'],
  ];
  for (const [key, label] of STEM_ROWS) {
    sliderRow(arr, label, 0, 100, Math.round(audio.stems[key] * 100),
              v => audio.setStemVolume(key, v / 100),
              v => (v / 100).toFixed(2));
  }
  function syncComplexity() {
    cxBtns.forEach((b, i) => b.classList.toggle('active', i + 1 === arranger.complexity));
  }
  syncComplexity();

  // ---------- ARPEGGIATOR ----------
  // the figure, shaped: direction, rate, span, gate
  const arpSec = section(root, 'ARPEGGIATOR', 'field');
  const dirRow = el('div', 'ratio-row');
  const dirBtns = ARP_DIRS.map(d => {
    const b = el('button', 'ratio-btn');
    b.textContent = d;
    b.addEventListener('click', () => { arranger.setArp({ dir: d }); syncArp(); });
    dirRow.appendChild(b);
    return b;
  });
  arpSec.appendChild(dirRow);
  const rateRow = el('div', 'ratio-row');
  const rateBtns = ARP_RATES.map(r => {
    const b = el('button', 'ratio-btn');
    b.textContent = r.label;
    b.addEventListener('click', () => { arranger.setArp({ subdiv: r.subdiv }); syncArp(); });
    rateRow.appendChild(b);
    return b;
  });
  arpSec.appendChild(rateRow);
  const spanRow = el('div', 'ratio-row');
  const spanBtns = [1, 2].map(sp => {
    const b = el('button', 'ratio-btn');
    b.textContent = `${sp} OCT`;
    b.addEventListener('click', () => { arranger.setArp({ span: sp }); syncArp(); });
    spanRow.appendChild(b);
    return b;
  });
  arpSec.appendChild(spanRow);
  sliderRow(arpSec, 'GATE', 20, 150, Math.round(arranger.arp.gate * 100),
            v => arranger.setArp({ gate: v / 100 }), v => (v / 100).toFixed(2));
  const arpNote = el('div', 'annotation');
  arpNote.textContent = 'sounds from complexity C3 · pulsed by the BPM';
  arpSec.appendChild(arpNote);
  function syncArp() {
    dirBtns.forEach((b, i) => b.classList.toggle('active', ARP_DIRS[i] === arranger.arp.dir));
    rateBtns.forEach((b, i) => b.classList.toggle('active', ARP_RATES[i].subdiv === arranger.arp.subdiv));
    spanBtns.forEach((b, i) => b.classList.toggle('active', i + 1 === arranger.arp.span));
  }
  syncArp();

  // ---------- PANDORA ----------
  // an intention, seeded into a field. Pick an intention, turn the INTENTION
  // knob, and a seed composes a coherent field from the instrument's own
  // parts — a healing carrier, a suite progression, the Prophet voice, a
  // chamber, one field layer. The knob thresholds the field live (brightness,
  // spread, movement, presence) without re-deriving; VARY mints a new seed;
  // KEEP files the exact field in the library, reproducible by its seed.
  const r2 = f => Math.round(f * 100) / 100;
  let panBank = 'derive';
  let panSeed = null;
  let panD = null;
  let panIntent = BANKS.derive.intention;

  const pan = section(root, 'PANDORA', 'play', 'orientation');
  const panBankRow = el('div', 'ratio-row');
  const panBankBtns = BANK_ORDER.map(id => {
    const b = el('button', 'ratio-btn');
    b.textContent = BANKS[id].label;
    b.title = BANKS[id].note;
    b.addEventListener('click', () => panSetBank(id));
    panBankRow.appendChild(b);
    return b;
  });
  pan.appendChild(panBankRow);
  sliderRow(pan, 'INTENTION', 0, 100, Math.round(panIntent),
            v => { panIntent = v; if (panD) panTune(); },
            v => String(Math.round(v)));
  const panActions = el('div', 'plate-actions');
  const varyBtn = el('button', 'plate-btn');
  varyBtn.textContent = 'VARY';
  varyBtn.title = 'mint a new seed — a different field, same intention';
  varyBtn.addEventListener('click', () => { if (panD) panVary(); else panSetBank(panBank); });
  const keepBtn = el('button', 'plate-btn');
  keepBtn.textContent = 'KEEP';
  keepBtn.title = 'file this exact field in the library, reproducible by its seed';
  keepBtn.addEventListener('click', panKeep);
  panActions.append(varyBtn, keepBtn);
  pan.appendChild(panActions);
  const panRead = el('div', 'annotation');
  pan.appendChild(panRead);

  function panSync() {
    panBankBtns.forEach((b, i) => b.classList.toggle('active', BANK_ORDER[i] === panBank));
    panRead.textContent = panD
      ? `${BANKS[panBank].label} · #${panD.seedHex} · ${panD.suiteName} · ${panD.progression}`
      : BANKS[panBank].note;
  }
  // DIRECT-WRITE: bulk field composition (Pandora) → recipe/seal pipeline (P3),
  // not incremental intents — sets many params at once to lay down a whole field
  function panApplyField() {
    const r = resolve(panD, panIntent);
    audio.setMasterTune(0);
    audio.setVoice(0, { on: r.droneLevel > 0, freq: r2(r.carrier), wave: 'prophet', level: r.droneLevel });
    audio.setVoice(1, { on: false });
    audio.setVoice(2, { on: false });
    audio.setSuiteWave('prophet');
    suiteEngine.setPitch(0);
    suiteEngine.setClock(r.clock);
    suiteEngine.select(r.suiteId);
    audio.setCutoff(r.cutoff);
    audio.setSuiteSpread(r.spread);
    audio.setChamberIR(r.chamber);
    audio.ambienceClear();
    audio.ambienceAdd(panD.layer.id, `assets/bank/${panD.layer.file}`, r.layerLevel);
    panSync();
  }
  // DIRECT-WRITE: bulk field re-threshold (Pandora INTENTION knob), P3 class
  function panTune() { // the INTENTION knob: threshold the field live, no re-derive
    const r = resolve(panD, panIntent);
    audio.setCutoff(r.cutoff);
    audio.setSuiteSpread(r.spread);
    suiteEngine.setClock(r.clock);
    audio.ambienceSetLevel(panD.layer.id, r.layerLevel);
    audio.setVoice(0, { on: r.droneLevel > 0, level: r.droneLevel });
  }
  function panVary() { panSeed = mintSeed(); panD = derive(panBank, panSeed); panApplyField(); }
  function panSetBank(id) {
    panBank = id; panIntent = BANKS[id].intention;
    panSeed = mintSeed(); panD = derive(id, panSeed); panApplyField();
  }
  function panKeep() {
    if (!panD) return;
    const r = resolve(panD, panIntent);
    const b = BANKS[panBank];
    const sess = {
      id: `pan-${panBank}-${panD.seedHex}`, kind: 'compose',
      code: `PAN·${panD.seedHex.slice(0, 4).toUpperCase()}`,
      name: `PANDORA ${b.label}`, meta: `#${panD.seedHex}`, rev: '1.0',
      tier: 'orientation · seeded field, reproducible',
      note: `${b.note} — ${panD.progression} · intention ${Math.round(panIntent)}`,
      config: {
        carrier: r2(r.carrier), drone: false, suiteWave: 'prophet', suiteId: r.suiteId,
        chamber: r.chamber, spread: r.spread, cutoff: r.cutoff,
        ambience: [{ id: panD.layer.id, file: panD.layer.file, level: r.layerLevel }],
      },
    };
    saveSession(sess);
    panRead.textContent = `KEPT · ${sess.code} — filed in the library under SAVED`;
  }
  panSync();

  // ---------- OSCILLATOR BANK ----------
  const bank = section(root, 'OSCILLATOR BANK', 'voices');
  const voiceEls = audio.voices.map((v, i) => buildVoice(bank, audio, i, onCarrierChange));

  // PROPHET A/B — the real recording against the synthesis. REAL swaps the
  // carrier for the actual Prophet-5 pad, pitched to the same note (the
  // chorus and drift the wavetable cannot hold); STRIKE fires one real note.
  const proRow = el('div', 'plate-actions');
  const abBtn = el('button', 'plate-btn');
  const setAbLabel = () => {
    abBtn.textContent = audio.prophetReal ? 'CARRIER · REAL' : 'CARRIER · SYNTH';
    abBtn.classList.toggle('active', audio.prophetReal);
  };
  setAbLabel();
  abBtn.title = 'A/B the carrier — SYNTH is the oscillator bank, REAL is the actual Prophet-5 pad pitched to the same note. Live only, never saved to a recipe.';
  abBtn.addEventListener('click', async () => {
    abBtn.disabled = true;
    try { await audio.setProphetReal(!audio.prophetReal); } finally { abBtn.disabled = false; }
    setAbLabel();
  });
  const strikeBtn = el('button', 'plate-btn');
  strikeBtn.textContent = 'STRIKE';
  strikeBtn.title = 'strike one real Prophet-5 note at the carrier’s pitch — a manual gesture, never automatic, so the field still arrives in silence';
  strikeBtn.addEventListener('click', () => audio.strike());
  proRow.append(abBtn, strikeBtn);
  bank.appendChild(proRow);
  const proNote = el('div', 'annotation');
  proNote.textContent = 'the owned Prophet-5, against itself: REAL swaps the carrier for the recording (live, not plate); STRIKE fires one struck note.';
  bank.appendChild(proNote);

  // ---------- THE BEAT ----------
  // three ways the beat reaches the body: BIN (one tone per ear, made in
  // the head — headphones), MONO (both tones in the air), ISO (one tone
  // gated at the beat rate — the strongest evoked response of the three)
  const beatSec = section(root, 'BEAT', 'voices', 'entrainment');
  const beatRow = el('div', 'beat-grid');
  const beatBtns = BEAT_BANDS.map(b => {
    const btn = el('button', 'ratio-btn');
    btn.textContent = b.label;
    btn.addEventListener('click', () => {
      audio.setBeat(b.beat);
      syncBeat();
    });
    beatRow.appendChild(btn);
    return btn;
  });
  beatSec.appendChild(beatRow);
  const modeRow = el('div', 'ratio-row');
  const BEAT_MODES = [
    ['binaural', 'BIN', 'one tone per ear — the beat made in the head; headphones required'],
    ['monaural', 'MONO', 'both tones in the air — the beat is physical; speakers suffice'],
    ['isochronic', 'ISO', 'one tone switched at the beat rate — strongest evoked response; no headphones needed'],
  ];
  const modeBtns = BEAT_MODES.map(([id, label, tip]) => {
    const btn = el('button', 'ratio-btn');
    btn.textContent = label;
    btn.title = tip;
    btn.addEventListener('click', () => {
      audio.setBeatMode(id);
      syncBeat();
    });
    modeRow.appendChild(btn);
    return btn;
  });
  beatSec.appendChild(modeRow);
  const beatNote = el('div', 'annotation');
  beatSec.appendChild(beatNote);
  function syncBeat() {
    beatBtns.forEach((btn, bi) =>
      btn.classList.toggle('active', Math.abs(BEAT_BANDS[bi].beat - audio.beat) < 0.005));
    modeBtns.forEach((btn, mi) =>
      btn.classList.toggle('active', BEAT_MODES[mi][0] === audio.beatMode));
    beatNote.textContent = audio.beatMode === 'binaural'
      ? 'carrier R = carrier + beat · headphones required'
      : audio.beatMode === 'monaural'
        ? 'both tones, both ears — the beat lives in the air'
        : 'the carrier gated at the beat rate — audible on any speaker';
  }
  syncBeat();

  // ---------- TIMBRE ----------
  const timbre = section(root, 'TIMBRE', 'chain');
  // DIRECT-WRITE: unison detune has no §4 field yet (CONTRACT-GAP)
  sliderRow(timbre, 'UNISON', 0, 20, audio.detune, v => audio.setDetune(v),
            v => `${v.toFixed(0)}¢`);
  sliderRow(timbre, 'DRIVE', 100, 250, audio.drive * 100, v => emit('chain', 'drive', v / 100),
            v => (v / 100).toFixed(2));
  // lowpass aperture — logarithmic; breath opens it
  sliderRow(timbre, 'CUTOFF', 0, 100, cutoffToSlider(audio.cutoff),
            v => emit('chain', 'filterHz', sliderToCutoff(v)),
            v => fmtHz(sliderToCutoff(v)));
  sliderRow(timbre, 'RES', 5, 100, audio.resonance * 10,
            v => emit('chain', 'q', v / 10), v => (v / 10).toFixed(1));
  sliderRow(timbre, 'CHAMBER', 0, 100, Math.round(audio.chamber * 100),
            v => emit('chain', 'chamberWet', v / 100), v => (v / 100).toFixed(2));
  // DIRECT-WRITE: the AIGU shimmer has no §4 field yet (CONTRACT-GAP)
  sliderRow(timbre, 'SHIMMER', 0, 100, Math.round(audio.shimmer * 100),
            v => audio.setShimmer(v / 100), v => (v / 100).toFixed(2));
  // ---------- TRANSPOSE — the master pitch, made visible ----------
  // the whole bank shifted at once, read like a pitch-shifter: semitones
  // and cents in, the interval, the ratio, and source → destination Hz out
  // MASTER — the instrument's final body: an output trim over the general pitch
  const xpose = section(root, 'MASTER', 'voices');
  sliderRow(xpose, 'OUTPUT', 0, 100, Math.round(audio.masterLevel * 100),
    v => audio.setMasterLevel(v / 100), v => (v / 100).toFixed(2));
  // BALANCE — the synthesised instrument against the recorded / field material
  sliderRow(xpose, 'BALANCE', -100, 100, Math.round(audio.balance * 100),
    v => audio.setBalance(v / 100),
    v => v === 0 ? 'CENTER' : (v < 0 ? `SYNTH ${-v}` : `SOURCE ${v}`));
  let semInt = Math.trunc(audio.masterTune);
  let centsInt = Math.round((audio.masterTune - semInt) * 100);
  const xVals = {};
  const xReadout = (k, label) => {
    const row = el('div', 'xpose-kv');
    const kEl = el('span', 'xpose-k'); kEl.textContent = label;
    const vEl = el('span', 'xpose-v'); xVals[k] = vEl;
    row.append(kEl, vEl);
    return row;
  };
  const syncXpose = () => {
    const total = semInt + centsInt / 100;
    const ratio = Math.pow(2, total / 12);
    const dest = audio.voices[0].freq;      // the sounding carrier (tuned)
    const source = dest / ratio;            // where it sits at unison
    xVals.sem.textContent = `${semInt > 0 ? '+' : ''}${semInt} ST`;
    xVals.cents.textContent = `${centsInt > 0 ? '+' : ''}${centsInt} ¢`;
    xVals.interval.textContent = intervalName(semInt);
    xVals.ratio.textContent = ratio.toFixed(4);
    xVals.source.textContent = `${source.toFixed(2)} Hz`;
    xVals.dest.textContent = `${dest.toFixed(2)} Hz`;
  };
  const applyTune = () => {
    audio.setMasterTune(semInt + centsInt / 100);
    voiceEls.forEach(r => r());
    onCarrierChange();
    syncXpose();
  };
  const stepControl = (label, unit, get, set, dn, up, lo, hi) => {
    const row = el('div', 'freq-row');
    const lab = el('span', 'xpose-label'); lab.textContent = label;
    const val = el('span', 'freq-value pitch-value'); xVals[unit] = val;
    const minus = stepBtn('−', () => { set(Math.max(lo, get() - dn)); applyTune(); });
    const plus = stepBtn('+', () => { set(Math.min(hi, get() + up)); applyTune(); });
    row.append(lab, minus, val, plus);
    return row;
  };
  xpose.appendChild(stepControl('SEMITONES', 'sem',
    () => semInt, v => { semInt = v; }, 1, 1, -24, 24));
  xpose.appendChild(stepControl('CENTS', 'cents',
    () => centsInt, v => { centsInt = v; }, 5, 5, -50, 50));
  const xGrid = el('div', 'xpose-grid');
  xGrid.append(
    xReadout('interval', 'INTERVAL'),
    xReadout('ratio', 'RATIO'),
    xReadout('source', 'SOURCE'),
    xReadout('dest', 'DEST'),
  );
  xpose.appendChild(xGrid);
  const xReset = el('button', 'plate-btn');
  xReset.textContent = 'UNISON';
  xReset.title = 'return the master to concert pitch — 0 ST, 0 ¢';
  xReset.addEventListener('click', () => { semInt = 0; centsInt = 0; applyTune(); });
  xpose.appendChild(xReset);
  const xNote = el('div', 'annotation');
  xNote.textContent = 'the whole bank shifts together · destination is what sounds';
  xpose.appendChild(xNote);
  syncXpose();
  // which room: the synthesized impulse, or a Sound-IP voice as space
  const roomRow = el('div', 'beat-grid');
  const roomBtns = CHAMBERS.map(c => {
    const b = el('button', 'ratio-btn');
    b.textContent = c.label;
    b.addEventListener('click', () => {
      audio.setChamberIR(c.id);
      roomBtns.forEach((x, xi) => x.classList.toggle('active', CHAMBERS[xi].id === c.id));
    });
    if (audio.chamberIR === c.id) b.classList.add('active');
    roomRow.appendChild(b);
    return b;
  });
  timbre.appendChild(roomRow);
  sliderRow(timbre, 'ECHO', 0, 60, Math.round(audio.echo * 100),
            v => emit('chain', 'echo', v / 100), v => (v / 100).toFixed(2));
  const echoRow = el('div', 'ratio-row');
  const echoBtns = [250, 375, 500].map(ms => {
    const b = el('button', 'ratio-btn');
    b.textContent = `${ms} MS`;
    b.addEventListener('click', () => {
      audio.setEchoTime(ms / 1000);
      echoBtns.forEach(x => x.classList.toggle('active', x === b));
    });
    if (Math.round(audio.echoTime * 1000) === ms) b.classList.add('active');
    echoRow.appendChild(b);
    return b;
  });
  timbre.appendChild(echoRow);

  // ---------- SOURCES — the studio door ----------
  // the engine as processor: a live line-in and loaded recordings run
  // through the whole chain (aperture, drive, breath, chamber, echo,
  // the CYCLE), and a recording can become the SCP wave or the room
  const src = section(root, 'SOURCES', 'chain');
  const pickFile = (accept, cb) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = accept;
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (f) cb(await f.arrayBuffer(), f.name);
    });
    inp.click();
  };
  const srcStatus = el('div', 'annotation');
  const setStatus = t => { srcStatus.textContent = t; };

  // the captured buffer (from CAPTURE). When present, AS WAVE / AS ROOM /
  // AS BED act on it directly; when absent, they open a file. So the synth
  // never has to leave the instrument to become part of it.
  let srcBuf = null;

  // ---- the input meter: what actually arrives, live ----
  const meterWrap = el('div', 'in-meter');
  const meterFill = el('div', 'in-meter-fill');
  const meterDb = el('span', 'in-meter-db');
  meterDb.textContent = '—';
  meterWrap.appendChild(meterFill);
  meterWrap.appendChild(meterDb);
  const paintMeter = () => {
    const rms = audio.inputMeter();
    meterFill.style.width = `${Math.min(100, rms * 300).toFixed(0)}%`;
    meterFill.style.background = rms > 0.5 ? 'var(--iron)' : 'var(--amber)';
    meterDb.textContent = rms > 1e-4 ? `${Math.round(20 * Math.log10(rms))} dB` : '—';
  };
  const stopMeter = () => {
    if (audio._meterTimer) { clearInterval(audio._meterTimer); audio._meterTimer = null; }
    meterFill.style.width = '0'; meterDb.textContent = '—';
  };
  const startMeter = () => {
    if (audio._meterTimer) clearInterval(audio._meterTimer);
    audio._meterTimer = setInterval(paintMeter, 60);
  };

  const deviceSelect = el('select', 'input-device');
  deviceSelect.setAttribute('aria-label', 'Audio input device');
  const lineRow = el('div', 'plate-actions');
  const lineBtn = el('button', 'plate-btn');
  const monitorBtn = el('button', 'plate-btn');
  const recordBtn = el('button', 'plate-btn');
  const stopBtn = el('button', 'plate-btn');
  const capBtn = el('button', 'plate-btn confirm');
  const syncLine = state => {
    const current = state || inputController.snapshot();
    const selected = current.selectedDeviceId;
    deviceSelect.innerHTML = '';
    const fallback = el('option');
    fallback.value = '';
    fallback.textContent = current.devices.length ? 'SYSTEM DEFAULT INPUT' : 'ARM TO READ INPUT DEVICES';
    deviceSelect.appendChild(fallback);
    current.devices.forEach((device, index) => {
      const option = el('option');
      option.value = device.deviceId;
      option.textContent = device.label || `INPUT ${index + 1}`;
      deviceSelect.appendChild(option);
    });
    deviceSelect.value = current.devices.some(device => device.deviceId === selected) ? selected : '';
    deviceSelect.disabled = current.busy || current.recording;
    lineBtn.textContent = current.armed ? 'DISARM' : 'ARM';
    lineBtn.classList.toggle('confirm', current.armed);
    lineBtn.disabled = current.busy || current.recording;
    monitorBtn.textContent = current.monitoring ? 'MONITOR · ON' : 'MONITOR · OFF';
    monitorBtn.classList.toggle('confirm', current.monitoring);
    monitorBtn.disabled = !current.armed || current.recording || current.busy;
    recordBtn.textContent = current.recording ? 'RECORDING' : 'RECORD';
    recordBtn.classList.toggle('taping', current.recording);
    recordBtn.disabled = !current.armed || current.recording || current.busy;
    stopBtn.disabled = !current.recording || current.busy;
    setStatus(current.status);
    if (current.armed) startMeter(); else stopMeter();
  };
  inputController.setListener(syncLine);
  deviceSelect.addEventListener('change', () => {
    void inputController.selectDevice(deviceSelect.value).catch(() =>
      setStatus('INPUT DEVICE COULD NOT OPEN'));
  });
  lineBtn.title = 'arm the chosen input through the whole SOMA chain';
  lineBtn.addEventListener('click', async () => {
    try {
      if (inputController.armed) inputController.disarm();
      else await inputController.arm();
    } catch { /* the controller supplies the visible error */ }
  });
  monitorBtn.title = 'headphones required — live monitoring can feed back';
  monitorBtn.addEventListener('click', () => {
    try { inputController.toggleMonitor(); }
    catch (error) { setStatus(error.message); }
  });
  recordBtn.addEventListener('click', () => {
    try { inputController.record(); }
    catch (error) { setStatus(error.message); }
  });
  stopBtn.textContent = 'STOP';
  stopBtn.addEventListener('click', () => {
    void inputController.stop().catch(() => setStatus('WAV DELIVERY FAILED'));
  });

  // CAPTURE — the visible recording button. Record a few seconds of the
  // live input, then send it to WAVE / ROOM / BED with one tap.
  capBtn.textContent = '● CAPTURE 3s';
  capBtn.title = 'record 3s of the live input, then turn it into a wave, a room, or a bed — no file needed';
  capBtn.addEventListener('click', async () => {
    if (capBtn.disabled) return;
    capBtn.disabled = true;
    try {
      if (!inputController.armed) await inputController.arm();
      setStatus('CAPTURING 3s — hold the sound…');
      startMeter();
      let left = 3; capBtn.textContent = `● ${left}…`;
      const tick = setInterval(() => { if (--left > 0) capBtn.textContent = `● ${left}…`; }, 1000);
      srcBuf = await audio.captureInput(3);
      clearInterval(tick);
      setStatus('CAPTURED · ready → AS WAVE · AS ROOM · AS BED');
    } catch { setStatus('CAPTURE REFUSED — no device or permission'); }
    capBtn.textContent = '● CAPTURE 3s';
    capBtn.disabled = false;
    syncLine();
  });
  lineRow.append(lineBtn, monitorBtn, recordBtn, stopBtn, capBtn);
  src.appendChild(deviceSelect);
  src.appendChild(lineRow);
  src.appendChild(meterWrap);
  sliderRow(src, 'INPUT', 0, 150, Math.round(audio.inputLevel * 100),
            v => {
              inputController.monitorLevel = v / 100;
              if (inputController.monitoring) audio.setInputLevel(v / 100);
            }, v => (v / 100).toFixed(2));
  sliderRow(src, 'BED', 0, 100, Math.round(audio.bedLevel * 100),
            v => audio.setBedLevel(v / 100), v => (v / 100).toFixed(2));

  // WAVE / ROOM / BED — act on the capture if there is one, else a file.
  const useSource = (onBuffer, onFile) => {
    if (srcBuf) onBuffer(srcBuf);
    else pickFile('audio/*', onFile);
  };
  const extractRow = el('div', 'plate-actions');
  const waveBtn2 = el('button', 'plate-btn');
  waveBtn2.textContent = 'AS WAVE';
  waveBtn2.title = 'extract the harmonic fingerprint into the SCP wave — the timbre, live at any pitch. Capture ONE held, dry note.';
  waveBtn2.addEventListener('click', () => useSource(
    buf => {
      const res = audio.waveFromBuffer(buf);
      setStatus(res ? `SCP ← capture · fundamental ${res.freq} Hz` : 'no stable pitch — capture ONE held note, dry (no reverb)');
    },
    async (ab, name) => {
      try {
        const res = await audio.waveFromRecording(ab);
        setStatus(res ? `SCP ← ${name} · fundamental ${res.freq} Hz` : 'no stable pitch found — hold one note when recording');
      } catch { setStatus('unreadable recording'); }
    }));
  const roomBtn = el('button', 'plate-btn');
  roomBtn.textContent = 'AS ROOM';
  roomBtn.title = 'the sound becomes the chamber’s impulse — the instrument rings inside it';
  roomBtn.addEventListener('click', () => useSource(
    buf => { audio.chamberFromBuffer(buf); setStatus('ROOM ← capture'); },
    async (ab, name) => {
      try { await audio.chamberFromRecording(ab); setStatus(`ROOM ← ${name}`); }
      catch { setStatus('unreadable recording'); }
    }));
  const bedBtn = el('button', 'plate-btn');
  bedBtn.textContent = 'AS BED';
  bedBtn.title = 'the sound loops through the chain as a layer';
  bedBtn.addEventListener('click', () => useSource(
    buf => { audio.bedFromBuffer(buf, 'capture'); setStatus('BED ← capture'); },
    async (ab, name) => {
      try { await audio.loadBed(ab, name); setStatus(`BED · ${name}`); }
      catch { setStatus('unreadable recording'); }
    }));
  extractRow.append(waveBtn2, roomBtn, bedBtn);
  src.appendChild(extractRow);
  src.appendChild(srcStatus);
  const srcNote = el('div', 'annotation');
  srcNote.textContent = 'CAPTURE the live synth, then AS WAVE / ROOM / BED — or those buttons open a file. Beds & line-in ride the TAPE, not the plate.';
  src.appendChild(srcNote);
  syncLine();
  if (!audio.inputOpen) setStatus(audio.bedActive ? `BED · ${audio.bedName}` : '—');

  // ---------- THE FIELD LIBRARY — stacked ambient layers ----------
  // real recorded ground (Yellowstone, the ocean, Mars) and generated
  // noise, layered under the drone. Layers stack; each has its own hand.
  const fieldSec = section(root, 'FIELD LIBRARY', 'field');
  const fieldWrap = el('div', 'field-wrap');
  fieldSec.appendChild(fieldWrap);
  const renderField = () => {
    if (!BANK) { fieldWrap.textContent = ''; return; }
    fieldWrap.innerHTML = '';
    const groups = [...new Set(BANK.layers.map(l => l.group))];
    for (const g of groups) {
      const gl = el('div', 'field-group-label');
      gl.textContent = g;
      fieldWrap.appendChild(gl);
      const row = el('div', 'beat-grid field-grid');
      for (const layer of BANK.layers.filter(l => l.group === g)) {
        const btn = el('button', 'ratio-btn field-btn');
        btn.textContent = layer.label;
        btn.title = `${layer.note} · ${layer.origin}`;
        const active = audio._amb.has(layer.id);
        btn.classList.toggle('active', active);
        btn.addEventListener('click', () => {
          if (audio._amb.has(layer.id)) audio.ambienceRemove(layer.id);
          else audio.ambienceAdd(layer.id, `assets/bank/${layer.file}`, 0.5);
          renderField();
        });
        row.appendChild(btn);
      }
      fieldWrap.appendChild(row);
    }
    // one fader per active layer
    const activeLayers = audio.ambienceList();
    if (activeLayers.length) {
      const faders = el('div', 'field-faders');
      for (const a of activeLayers) {
        const meta = BANK.layers.find(l => l.id === a.id);
        sliderRow(faders, meta ? meta.label : a.id, 0, 100, Math.round(a.level * 100),
                  v => audio.ambienceSetLevel(a.id, v / 100), v => (v / 100).toFixed(2));
      }
      fieldWrap.appendChild(faders);
    }
    const fn = el('div', 'annotation');
    fn.textContent = 'layers stack · every entry names its origin · they ride the TAPE, not the plate loop';
    fieldWrap.appendChild(fn);
  };
  if (BANK) renderField();
  else fetch('assets/bank/manifest.json').then(r => r.json())
    .then(m => { BANK = m; renderField(); })
    .catch(() => { fieldWrap.textContent = ''; });
  const filterNote = el('div', 'annotation');
  filterNote.textContent = 'the aperture follows breath — inhale opens it';
  timbre.appendChild(filterNote);

  // ---------- BREATH CLOCK ----------
  const breath = section(root, 'BREATH CLOCK', 'play');
  const ratioRow = el('div', 'ratio-row');
  const ratioBtns = BREATH_RATIOS.map(r => {
    const b = el('button', 'ratio-btn');
    b.textContent = r.label;
    if (r.inhale === breathClock.inhale && r.hold === breathClock.hold &&
        r.exhale === breathClock.exhale) b.classList.add('active');
    b.addEventListener('click', () => {
      breathClock.setRatio(r.inhale, r.hold, r.exhale);
      ratioBtns.forEach(x => x.classList.remove('active'));
      b.classList.add('active');
    });
    ratioRow.appendChild(b);
    return b;
  });
  breath.appendChild(ratioRow);
  const meter = el('div', 'breath-meter');
  const fill = el('div', 'breath-meter-fill');
  meter.appendChild(fill);
  breath.appendChild(meter);

  // ---------- CALIBRATION REFERENCES ----------
  const plan = section(root, 'PLANETARY SERIES', 'bank', 'provenance');
  const planList = el('div', 'preset-list');
  plan.appendChild(planList);
  const planBtns = PLANETARY.map(p => presetButton(planList, p));

  const meri = section(root, 'MERIDIAN SERIES', 'bank', 'tradition');
  const meriList = el('div', 'preset-list');
  meri.appendChild(meriList);
  const meriBtns = MERIDIAN.map(p => presetButton(meriList, p));

  const solf = section(root, 'SOLFEGGIO SERIES', 'bank', 'tradition');
  const solfList = el('div', 'preset-list');
  solf.appendChild(solfList);
  const solfBtns = SOLFEGGIO.map(p => presetButton(solfList, p));

  const allPresetBtns = [...planBtns, ...meriBtns, ...solfBtns];
  function presetButton(list, p) {
    const b = el('button', 'preset-btn');
    b.innerHTML = `<span>${p.label}</span><span class="pf">${p.freq.toFixed(2)} Hz</span>`;
    b.addEventListener('click', () => {
      applyPreset(audio, p.freq);
      allPresetBtns.forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      voiceEls.forEach(refresh => refresh());
      onCarrierChange();
    });
    list.appendChild(b);
    return b;
  }

  // per-frame UI update
  return {
    tick() {
      fill.style.transform = `scaleX(${breathClock.value.toFixed(3)})`;
      const label = suiteEngine.currentLabel();
      const txt = label ?? '—';
      if (suiteReadout.textContent !== txt) suiteReadout.textContent = txt;
      const st = seanceCtl.engine.status() ?? '—';
      if (seanceReadout.textContent !== st) {
        seanceReadout.textContent = st;
        syncSeance(); // BEGIN/END and reading line stay honest
      }
    },
    flashBeat(accent) {
      tapBtn.classList.remove('beat', 'beat-accent');
      void tapBtn.offsetWidth; // restart the lamp
      tapBtn.classList.add(accent ? 'beat-accent' : 'beat');
    },
    refreshVoices() { voiceEls.forEach(r => r()); },
  };
}

// log mapping for the lowpass aperture: slider 0..100 ↔ 200..8000 Hz
function sliderToCutoff(v) {
  return Math.round(200 * Math.pow(40, v / 100));
}
function cutoffToSlider(hz) {
  return (Math.log(hz / 200) / Math.log(40)) * 100;
}
function fmtHz(hz) {
  return hz >= 1000 ? (hz / 1000).toFixed(1) + 'k' : String(hz);
}

function fmtPan(p) {
  if (Math.abs(p) < 0.005) return 'C';
  return (p < 0 ? 'L' : 'R') + Math.abs(p).toFixed(2);
}

function buildVoice(parent, audio, i, onCarrierChange) {
  const v = audio.voices[i];
  const box = el('div', 'voice');

  const head = el('div', 'voice-head');
  const id = el('span', 'voice-id');
  id.textContent = `OSC·${v.id}${i === 0 ? ' · CARRIER' : ''}`;
  const tog = el('button', 'toggle');
  tog.addEventListener('click', () => {
    voiceEmit(i, v.id, { on: !audio.voices[i].on });
    refresh();
    onCarrierChange();
  });
  head.append(id, tog);
  box.appendChild(head);

  const freqRow = el('div', 'freq-row');
  const minus = stepBtn('−', () => nudge(-1));
  const val = el('span', 'freq-value');
  const unit = el('span', 'freq-unit');
  unit.textContent = 'Hz';
  const plus = stepBtn('+', () => nudge(1));
  freqRow.append(minus, val, unit, plus);
  box.appendChild(freqRow);

  function nudge(dir) {
    const f = Math.round((audio.voices[i].freq + dir * 0.5) * 100) / 100;
    voiceEmit(i, v.id, { freq: Math.min(880, Math.max(30, f)) });
    refresh();
    onCarrierChange();
  }

  const waveRow = el('div', 'wave-grid');
  const waveBtns = WAVES.map(wv => {
    const b = el('button', 'wave-btn');
    b.textContent = wv.label;
    b.addEventListener('click', () => {
      voiceEmit(i, v.id, { wave: wv.id });
      refresh();
    });
    waveRow.appendChild(b);
    return b;
  });
  box.appendChild(waveRow);

  const levRow = el('div', 'slider-row');
  const levLabel = el('span', 'slider-label');
  levLabel.textContent = 'LEVEL';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0'; slider.max = '100';
  const levVal = el('span', 'slider-val');
  slider.addEventListener('input', () => {
    voiceEmit(i, v.id, { level: slider.value / 100 });
    levVal.textContent = (slider.value / 100).toFixed(2);
  });
  levRow.append(levLabel, slider, levVal);
  box.appendChild(levRow);

  const panRow = el('div', 'slider-row');
  const panLabel = el('span', 'slider-label');
  panLabel.textContent = 'PAN';
  const panSlider = document.createElement('input');
  panSlider.type = 'range';
  panSlider.min = '-100'; panSlider.max = '100';
  const panVal = el('span', 'slider-val');
  panSlider.addEventListener('input', () => {
    voiceEmit(i, v.id, { pan: panSlider.value / 100 });
    panVal.textContent = fmtPan(panSlider.value / 100);
  });
  panRow.append(panLabel, panSlider, panVal);
  box.appendChild(panRow);

  parent.appendChild(box);

  function refresh() {
    const cur = audio.voices[i];
    tog.textContent = cur.on ? 'ACTIVE' : 'MUTED';
    tog.dataset.on = String(cur.on);
    val.textContent = cur.freq.toFixed(2);
    slider.value = String(Math.round(cur.level * 100));
    levVal.textContent = cur.level.toFixed(2);
    panSlider.value = String(Math.round((cur.pan || 0) * 100));
    panVal.textContent = fmtPan(cur.pan || 0);
    waveBtns.forEach((b, wi) => b.classList.toggle('active', WAVES[wi].id === cur.wave));
  }
  refresh();
  return refresh;
}

const FOLD_KEY = 'somatone.folded';
function foldedSet() {
  try { return new Set(JSON.parse(localStorage.getItem(FOLD_KEY)) || []); }
  catch { return new Set(); }
}

function section(root, label, page, provKey) {
  const s = el('div', 'ctl-section');
  s.dataset.page = clampBenchPage(page);
  const l = el('div', 'ctl-section-label');
  const name = el('span');
  const mark = el('span', 'fold-mark');
  const folded = foldedSet();
  const setMark = () => { mark.textContent = s.classList.contains('collapsed') ? '▸' : '▾'; };
  name.append(mark, document.createTextNode(label));
  l.appendChild(name);
  if (provKey) {
    const chip = tierChip(provKey);
    chip.addEventListener('click', e => e.stopPropagation()); // the caveat, not the fold
    l.appendChild(chip);
  }
  if (folded.has(label)) s.classList.add('collapsed');
  setMark();
  l.addEventListener('click', () => {
    s.classList.toggle('collapsed');
    setMark();
    const set = foldedSet();
    if (s.classList.contains('collapsed')) set.add(label); else set.delete(label);
    localStorage.setItem(FOLD_KEY, JSON.stringify([...set]));
  });
  s.appendChild(l);
  root.appendChild(s);
  return s;
}

// a provenance chip: the word is the caveat, the tooltip is the full one
function tierChip(key) {
  const p = PROVENANCE[key];
  const chip = el('span', 'tier-tag');
  chip.textContent = p ? p.tag : key;
  if (p) chip.title = p.caveat;
  return chip;
}

function stepBtn(txt, fn) {
  const b = el('button', 'stepper');
  b.textContent = txt;
  b.addEventListener('click', fn);
  return b;
}

function sliderRow(parent, label, min, max, value, onInput, fmt) {
  const row = el('div', 'slider-row');
  const l = el('span', 'slider-label');
  l.textContent = label;
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = String(min);
  slider.max = String(max);
  slider.value = String(value);
  const val = el('span', 'slider-val');
  val.textContent = fmt(Number(value));
  slider.addEventListener('input', () => {
    onInput(Number(slider.value));
    val.textContent = fmt(Number(slider.value));
  });
  row.append(l, slider, val);
  parent.appendChild(row);
  return row;
}

function el(tag, cls) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
}

// a semitone count → its interval name, in the lab's short register
const INTERVAL_NAMES = ['UNISON', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7'];
function intervalName(st) {
  if (st === 0) return 'UNISON';
  const sign = st < 0 ? '−' : '+';
  const a = Math.abs(st);
  const oct = Math.floor(a / 12);
  const rem = a % 12;
  if (oct && !rem) return `${sign} ${oct === 1 ? 'OCTAVE' : oct + ' OCTAVES'}`;
  const parts = [];
  if (oct) parts.push(oct === 1 ? 'OCT' : `${oct}OCT`);
  parts.push(INTERVAL_NAMES[rem]);
  return `${sign} ${parts.join(' ')}`;
}
