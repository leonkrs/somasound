// THE MIDDLE DEPTH — the active lens surfacing its own few controls.
// PERFORMANCE → INSTRUMENT → BENCH; this module is the middle word.
//
// Seven rules, in force here:
//  1 selection precedes action, and the selection is always visible
//  2 a control is caught, not clicked — catching never jumps the value
//  3 one increment vocabulary: a full-track drag traverses the full range,
//    an arrow moves 1%, a shift-arrow 0.1% — identical on every control
//  4 the lens's controls are here, not down the rail
//  5 the drawn bar IS the handle
//  6 nothing reflows mid-gesture; a held row is never overwritten
//  7 return develops: the selection is remembered per lens, in its own
//    store — never in FOLD_KEY, which belongs to the operator's bench

import { bus, WRITERS } from '../core/bus.js';
import { PROVENANCE } from '../provenance.js';

export const INSTRUMENT_CONTROL_META = Object.freeze({
  carrier:  { label: 'CARRIER', provenance: 'physics' },
  amplitude:{ label: 'AMPLITUDE', provenance: 'physics' },
  cutoff:   { label: 'APERTURE', provenance: 'physics' },
  q:        { label: 'RESONANCE', provenance: 'physics' },
  drive:    { label: 'DRIVE', provenance: 'physics' },
  chamber:  { label: 'CHAMBER', provenance: 'physics' },
  echo:     { label: 'ECHO', provenance: 'physics' },
  spread:   { label: 'SPREAD', provenance: 'physics' },
  beat:     { label: 'BEAT', provenance: 'entrainment' },
  inhale:   { label: 'INHALE', provenance: 'orientation' },
  hold:     { label: 'HOLD', provenance: 'orientation' },
  exhale:   { label: 'EXHALE', provenance: 'orientation' },
});

const PLANS = Object.freeze({
  FIELD: ['carrier', 'amplitude', 'cutoff', 'spread'],
  TOPOLOGY: ['carrier', 'cutoff', 'q', 'spread'],
  ORBITAL: ['carrier', 'beat', 'spread', 'amplitude'],
  CYMATICS: ['amplitude', 'cutoff', 'q', 'drive'],
  NEURAL: ['beat', 'amplitude', 'cutoff', 'spread'],
  BREATH: ['inhale', 'hold', 'exhale', 'cutoff'],
  SPECIMEN: ['amplitude', 'drive', 'cutoff', 'chamber'],
  CONSOLE: ['carrier', 'amplitude', 'cutoff', 'q', 'drive'],
  CYCLE: ['amplitude', 'spread', 'chamber', 'echo'],
  CHAIN: ['cutoff', 'q', 'drive', 'chamber', 'echo'],
  SPATIAL: ['spread', 'chamber', 'echo', 'amplitude'],
  HANDMADE: ['cutoff', 'q', 'spread'],
});

const HANDMADE_PLANS = Object.freeze({
  aperture: ['cutoff', 'q', 'drive'],
  space: ['chamber', 'echo', 'spread'],
  binaural: ['carrier', 'beat', 'spread'],
  spectrum: ['carrier', 'drive', 'cutoff'],
  nodes: ['carrier', 'amplitude', 'spread'],
  master: ['amplitude', 'drive', 'chamber'],
});

export function instrumentControlKeys(lensName, stationId = null) {
  const source = lensName === 'HANDMADE' && HANDMADE_PLANS[stationId]
    ? HANDMADE_PLANS[stationId]
    : PLANS[lensName] || PLANS.FIELD;
  return source.slice();
}

// ---- the increment vocabulary (rule 3) — pure, one voice everywhere ----
// All movement happens in normalised space (0..1 over the control's travel).
export const NUDGE = 0.01;       // one arrow press
export const NUDGE_FINE = 0.001; // one shift-arrow press

// a catch: the value is taken where it stands; dragging moves it by the
// fraction of the track travelled. dx = 0 → exactly the caught value (rule 2).
export function catchDrag(startNorm, dxPx, trackPx) {
  const travel = trackPx > 0 ? dxPx / trackPx : 0;
  return Math.min(1, Math.max(0, startNorm + travel));
}

export function nudgeNorm(norm, dir, fine = false) {
  return Math.min(1, Math.max(0, norm + dir * (fine ? NUDGE_FINE : NUDGE)));
}

// ---- selection memory (rule 7) — its own store, never FOLD_KEY ----
export const SELECTION_KEY = 'somatone.instrumentSelection';

export function recallSelection(map, context, keys) {
  const wanted = map && map[context];
  return keys.includes(wanted) ? wanted : keys[0];
}

function readSelections() {
  try { return JSON.parse(localStorage.getItem(SELECTION_KEY)) || {}; }
  catch { return {}; }
}
function writeSelection(context, key) {
  const map = readSelections();
  map[context] = key;
  try { localStorage.setItem(SELECTION_KEY, JSON.stringify(map)); }
  catch { /* private storage — the selection still holds for this run */ }
}

const emit = (target, param, value) =>
  bus.publish('intent/param', { target, param, value, source: 'instrument-depth' }, WRITERS.SHELL);

const identity = value => value;
const range = (min, max, unit, read, write, fmt, toInput = identity, fromInput = identity) =>
  ({ min, max, unit, read, write, fmt, toInput, fromInput });
const cutoffToInput = value => Math.log(Math.max(200, value) / 200) / Math.log(40) * 100;
const inputToCutoff = value => 200 * Math.pow(40, value / 100);

function bindings(audio, breath, onCarrierChange) {
  const setBreath = (part, value) => {
    const next = {
      inhale: breath.inhale,
      hold: breath.hold,
      exhale: breath.exhale,
      [part]: value,
    };
    breath.setRatio(next.inhale, next.hold, next.exhale);
  };
  return {
    carrier: range(30, 2000, 'HZ', () => audio.voices[0].freq,
      value => { emit('carrier', 'freqHz', value); onCarrierChange?.(); }, value => value.toFixed(1)),
    amplitude: range(0, 1, '', () => audio.voices[0].level,
      value => emit('carrier', 'amplitude', value), value => value.toFixed(2)),
    cutoff: range(0, 100, 'HZ', () => audio.cutoff,
      value => emit('chain', 'filterHz', value), value => String(Math.round(value)),
      cutoffToInput, inputToCutoff),
    q: range(0.5, 10, 'Q', () => audio.resonance,
      value => emit('chain', 'q', value), value => value.toFixed(1)),
    drive: range(1, 2.5, '×', () => audio.drive,
      value => emit('chain', 'drive', value), value => value.toFixed(2)),
    chamber: range(0, 1, 'WET', () => audio.chamber,
      value => emit('chain', 'chamberWet', value), value => value.toFixed(2)),
    echo: range(0, 0.6, '', () => audio.echo,
      value => emit('chain', 'echo', value), value => value.toFixed(2)),
    spread: range(0, 1, '', () => audio.suiteSpread,
      value => emit('spatial', 'spread', value), value => value.toFixed(2)),
    beat: range(0, 40, 'HZ', () => audio.beat,
      value => audio.setBeat(value), value => value.toFixed(1)),
    inhale: range(1, 12, 'S', () => breath.inhale,
      value => setBreath('inhale', value), value => value.toFixed(1)),
    hold: range(0, 8, 'S', () => breath.hold,
      value => setBreath('hold', value), value => value.toFixed(1)),
    exhale: range(1, 16, 'S', () => breath.exhale,
      value => setBreath('exhale', value), value => value.toFixed(1)),
  };
}

const element = (tag, className) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
};

export function buildInstrumentDepth(root, audio, breath, onCarrierChange) {
  const controlBindings = bindings(audio, breath, onCarrierChange);
  let currentLens = null;
  let currentStation = null;
  let contextKey = null;
  let rows = [];
  let selected = null;   // the one selected row (rule 1)
  let drag = null;       // { row, x0, norm0 } while a control is caught
  let sel = { name: null, value: null, unit: null, tier: null };

  const norm = binding => {
    const input = binding.toInput(binding.read());
    return Math.min(1, Math.max(0, (input - binding.min) / (binding.max - binding.min)));
  };
  const writeNorm = (binding, u) =>
    binding.write(binding.fromInput(binding.min + u * (binding.max - binding.min)));

  function select(row, remember = true) {
    if (selected === row) { syncSelected(); return; }
    selected = row;
    rows.forEach(r => r.el.classList.toggle('selected', r === row));
    if (remember && contextKey) writeSelection(contextKey, row.key);
    syncSelected();
  }

  // the selection readout — name, value, unit, and the caveat it can
  // never be separated from (its provenance chip rides the selection)
  function syncSelected() {
    if (!selected || !sel.name) return;
    const b = selected.binding;
    setText(sel.name, selected.meta.label);
    setText(sel.value, b.fmt(b.read()));
    setText(sel.unit, b.unit);
    const p = PROVENANCE[selected.meta.provenance];
    setText(sel.tier, p ? p.tag : selected.meta.provenance);
    sel.tier.title = p ? p.caveat : '';
  }

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function setContext(lens, stationId = null) {
    const lensName = lens?.name || 'FIELD';
    const nextStation = lensName === 'HANDMADE' ? stationId : null;
    if (currentLens === lensName && currentStation === nextStation) return;
    currentLens = lensName;
    currentStation = nextStation;
    contextKey = nextStation ? `${lensName}:${nextStation}` : lensName;
    rows = [];
    selected = null;
    drag = null;
    root.innerHTML = '';

    const head = element('div', 'instrument-depth-head');
    const title = element('div', 'instrument-depth-title');
    title.textContent = lensName === 'HANDMADE' && nextStation
      ? lensName + ' · ' + nextStation.toUpperCase()
      : lensName;
    const note = element('div', 'annotation');
    note.textContent = lens?.measure || 'the controls nearest this optic';
    head.append(title, note);
    root.appendChild(head);

    // the selection readout (rule 1) — one control, name · value · unit
    const selBox = element('div', 'id-selected');
    sel.name = element('span', 'id-sel-name');
    const valueRow = element('div', 'id-sel-valuerow');
    sel.value = element('span', 'id-sel-value');
    sel.unit = element('span', 'id-sel-unit');
    sel.tier = element('span', 'tier-tag');
    valueRow.append(sel.value, sel.unit);
    selBox.append(sel.name, valueRow, sel.tier);
    root.appendChild(selBox);

    const keys = instrumentControlKeys(lensName, nextStation);
    keys.forEach(key => {
      const meta = INSTRUMENT_CONTROL_META[key];
      const binding = controlBindings[key];
      const el = element('div', 'id-row');
      el.tabIndex = 0;
      el.setAttribute('role', 'slider');
      el.setAttribute('aria-label', meta.label);
      el.setAttribute('aria-valuemin', '0');
      el.setAttribute('aria-valuemax', '1');
      const p = PROVENANCE[meta.provenance];
      if (p) el.title = `${p.tag} — ${p.caveat}`;
      const label = element('span', 'id-label');
      label.textContent = meta.label;
      const track = element('div', 'id-track');
      const fill = element('div', 'id-fill');
      const mark = element('div', 'id-mark');
      track.append(fill, mark);
      const value = element('span', 'id-val');
      el.append(label, track, value);
      root.appendChild(el);
      const row = { key, meta, binding, el, track, fill, mark, value };
      rows.push(row);

      // catch, don't click (rule 2): a press selects and takes the value
      // where it stands; only travel moves it; release leaves it there
      el.addEventListener('pointerdown', e => {
        select(row);
        drag = { row, x0: e.clientX, norm0: norm(binding), width: track.getBoundingClientRect().width };
        el.classList.add('caught');
        try { el.setPointerCapture(e.pointerId); } catch { /* capture is a nicety */ }
        e.preventDefault();
      });
      el.addEventListener('pointermove', e => {
        if (!drag || drag.row !== row) return;
        writeNorm(binding, catchDrag(drag.norm0, e.clientX - drag.x0, drag.width));
        paint(row);
        syncSelected();
      });
      const release = e => {
        if (drag && drag.row === row) drag = null;
        el.classList.remove('caught');
        try { el.releasePointerCapture(e.pointerId); } catch { /* same */ }
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('focus', () => select(row));
      el.addEventListener('keydown', e => {
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1
          : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        select(row);
        writeNorm(binding, nudgeNorm(norm(binding), dir, e.shiftKey));
        paint(row);
        syncSelected();
      });
    });

    const foot = element('div', 'annotation id-foot');
    foot.textContent = 'press-drag catches · arrows nudge 1% · the full bench waits behind OPEN BENCH';
    root.appendChild(foot);

    // return develops (rule 7): the remembered control is selected again
    const wanted = recallSelection(readSelections(), contextKey, keys);
    const start = rows.find(r => r.key === wanted) || rows[0];
    if (start) select(start, false);
    refresh();
  }

  function paint(row) {
    const u = norm(row.binding);
    const pct = (u * 100).toFixed(1) + '%';
    if (row.fill.style.width !== pct) row.fill.style.width = pct;
    if (row.mark.style.left !== pct) row.mark.style.left = pct;
    setText(row.value, `${row.binding.fmt(row.binding.read())}${row.binding.unit ? ' ' + row.binding.unit : ''}`);
    row.el.setAttribute('aria-valuenow', u.toFixed(3));
    row.el.setAttribute('aria-valuetext', `${row.binding.fmt(row.binding.read())} ${row.binding.unit}`.trim());
  }

  function refresh() {
    rows.forEach(row => {
      if (drag && drag.row === row) return; // a held row is never overwritten (rule 6)
      paint(row);
    });
    if (!drag) syncSelected();
  }

  return { setContext, refresh };
}
