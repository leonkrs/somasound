// The library — the repertoire as its own room. Not a menu: an
// antechamber. Cards are plates on a dark wall; choosing one is a
// threshold — the wall fades to void, the name stays, then the
// instrument opens around it.

import { BUILTIN_SESSIONS, savedSessions, deleteSession, isBuiltin } from './library.js';

const grid = document.getElementById('lib-grid');
const count = document.getElementById('ro-count');

// the threshold: fade the room to void around the chosen name, then cross
function enter(s) {
  const veil = document.createElement('div');
  veil.id = 'threshold';
  veil.innerHTML = `
    <div class="th-name">${s.name}</div>
    <div class="th-line">the instrument is being prepared</div>`;
  document.body.appendChild(veil);
  requestAnimationFrame(() => veil.classList.add('on'));
  setTimeout(() => {
    location.href = `index.html?session=${encodeURIComponent(s.id)}`;
  }, 1400);
}

function card(s) {
  const el = document.createElement('div');
  el.className = 'lib-card';
  el.tabIndex = 0;
  el.innerHTML = `
    <div class="lib-card-head">
      <span class="lib-name">${s.name}</span>
      <span class="lib-meta">${s.meta || ''}</span>
    </div>
    <div class="lib-note">${s.note || ''}</div>
    <div class="lib-card-foot">
      <span class="lib-tier">${s.tier || ''}</span>
      ${isBuiltin(s.id) ? '' : '<button class="lib-del" title="retire this saved session">RETIRE</button>'}
    </div>`;
  el.addEventListener('click', () => enter(s));
  el.addEventListener('keydown', e => { if (e.key === 'Enter') enter(s); });
  const del = el.querySelector('.lib-del');
  if (del) del.addEventListener('click', e => {
    e.stopPropagation();
    deleteSession(s.id);
    render();
  });
  return el;
}

function groupLabel(text, sub) {
  const d = document.createElement('div');
  d.className = 'lib-group';
  d.innerHTML = `<span class="lib-group-name">${text}</span>${sub ? `<span class="lib-group-sub">${sub}</span>` : ''}`;
  return d;
}

const GROUPS = [
  ['FIELDS', 'recorded ground · another planet, the ocean, the woods, pure noise'],
  ['MASKS', 'broadband masks and the felt low end — brown, pink, white, sub'],
  ['BEATS', 'the beat bands — one tap, the instrument configures itself'],
  ['PROGRAMMES', 'scored séances — protocol × duration × reading'],
];

function render() {
  grid.innerHTML = '';
  const saved = savedSessions();
  count.textContent = String(BUILTIN_SESSIONS.length + saved.length);

  if (saved.length) {
    grid.appendChild(groupLabel('SAVED', 'your own states, filed on this machine'));
    saved.forEach(s => grid.appendChild(card(s)));
  }
  for (const [g, sub] of GROUPS) {
    const items = BUILTIN_SESSIONS.filter(s => s.group === g);
    if (!items.length) continue;
    grid.appendChild(groupLabel(g, sub));
    items.forEach(s => grid.appendChild(card(s)));
  }
  if (!saved.length) {
    const hint = document.createElement('div');
    hint.className = 'annotation lib-hint';
    hint.textContent = 'build a state in the instrument and SAVE SESSION — it files itself here';
    grid.appendChild(hint);
  }
}

render();
