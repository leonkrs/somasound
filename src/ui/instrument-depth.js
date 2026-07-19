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

const emit = (target, param, value) =>
  bus.publish('intent/param', { target, param, value, source: 'instrument-depth' }, WRITERS.SHELL);

const identity = value => value;
const range = (min, max, step, read, write, format, toInput = identity, fromInput = identity) =>
  ({ min, max, step, read, write, format, toInput, fromInput });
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
    carrier: range(30, 2000, 0.1, () => audio.voices[0].freq,
      value => { emit('carrier', 'freqHz', value); onCarrierChange?.(); }, value => value.toFixed(1) + ' HZ'),
    amplitude: range(0, 1, 0.01, () => audio.voices[0].level,
      value => emit('carrier', 'amplitude', value), value => value.toFixed(2)),
    cutoff: range(0, 100, 0.1, () => audio.cutoff,
      value => emit('chain', 'filterHz', value), value => Math.round(value) + ' HZ',
      cutoffToInput, inputToCutoff),
    q: range(0.5, 10, 0.1, () => audio.resonance,
      value => emit('chain', 'q', value), value => value.toFixed(1)),
    drive: range(1, 2.5, 0.01, () => audio.drive,
      value => emit('chain', 'drive', value), value => value.toFixed(2)),
    chamber: range(0, 1, 0.01, () => audio.chamber,
      value => emit('chain', 'chamberWet', value), value => value.toFixed(2)),
    echo: range(0, 0.6, 0.01, () => audio.echo,
      value => emit('chain', 'echo', value), value => value.toFixed(2)),
    spread: range(0, 1, 0.01, () => audio.suiteSpread,
      value => emit('spatial', 'spread', value), value => value.toFixed(2)),
    beat: range(0, 40, 0.1, () => audio.beat,
      value => audio.setBeat(value), value => value.toFixed(1) + ' HZ'),
    inhale: range(1, 12, 0.5, () => breath.inhale,
      value => setBreath('inhale', value), value => value.toFixed(1)),
    hold: range(0, 8, 0.5, () => breath.hold,
      value => setBreath('hold', value), value => value.toFixed(1)),
    exhale: range(1, 16, 0.5, () => breath.exhale,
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
  let rows = [];

  function setContext(lens, stationId = null) {
    const lensName = lens?.name || 'FIELD';
    const nextStation = lensName === 'HANDMADE' ? stationId : null;
    if (currentLens === lensName && currentStation === nextStation) return;
    currentLens = lensName;
    currentStation = nextStation;
    rows = [];
    root.innerHTML = '';

    const head = element('div', 'instrument-depth-head');
    const title = element('div', 'instrument-depth-title');
    title.textContent = lensName === 'HANDMADE' && nextStation
      ? lensName + ' · ' + nextStation.toUpperCase()
      : lensName;
    const chips = element('div', 'instrument-depth-chips');
    const keys = instrumentControlKeys(lensName, nextStation);
    const tiers = [...new Set(keys.map(key => INSTRUMENT_CONTROL_META[key].provenance))];
    tiers.forEach(tier => {
      const chip = element('span', 'tier-tag');
      chip.textContent = PROVENANCE[tier]?.tag || tier;
      chip.title = PROVENANCE[tier]?.caveat || '';
      chips.appendChild(chip);
    });
    const note = element('div', 'annotation');
    note.textContent = lens?.measure || 'the controls nearest this optic';
    head.append(title, chips, note);
    root.appendChild(head);

    keys.forEach(key => {
      const meta = INSTRUMENT_CONTROL_META[key];
      const binding = controlBindings[key];
      const row = element('label', 'slider-row instrument-depth-row');
      const label = element('span', 'slider-label');
      label.textContent = meta.label;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(binding.min);
      input.max = String(binding.max);
      input.step = String(binding.step);
      const value = element('span', 'slider-val');
      input.addEventListener('input', () => {
        const next = binding.fromInput(Number(input.value));
        binding.write(next);
        value.textContent = binding.format(next);
      });
      row.append(label, input, value);
      root.appendChild(row);
      rows.push({ input, value, binding });
    });
    refresh();
  }

  function refresh() {
    rows.forEach(({ input, value, binding }) => {
      const next = binding.read();
      if (document.activeElement !== input) input.value = String(binding.toInput(next));
      value.textContent = binding.format(next);
    });
  }

  return { setContext, refresh };
}
