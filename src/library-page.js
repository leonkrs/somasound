// The library page — the repertoire as its own surface, not a side rail.
// Browse sessions, open one (which boots the instrument locked to it), or
// retire an operator save. Built-ins can't be deleted.

import { BUILTIN_SESSIONS, savedSessions, deleteSession, isBuiltin } from './library.js';

const grid = document.getElementById('lib-grid');
const count = document.getElementById('ro-count');
const emptySaved = document.getElementById('lib-empty-saved');

function open(id) {
  location.href = `index.html?session=${encodeURIComponent(id)}`;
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
    <div class="lib-tier tier-${s.tier}">${s.tier}</div>
    <div class="lib-note">${s.note || ''}</div>
    <div class="lib-card-foot">
      <span class="lib-template">${s.template || ''}</span>
      ${isBuiltin(s.id) ? '' : '<button class="lib-del" title="retire this saved session">RETIRE</button>'}
    </div>`;
  el.addEventListener('click', () => open(s.id));
  el.addEventListener('keydown', e => { if (e.key === 'Enter') open(s.id); });
  const del = el.querySelector('.lib-del');
  if (del) del.addEventListener('click', e => {
    e.stopPropagation();
    deleteSession(s.id);
    render();
  });
  return el;
}

function sectionLabel(text) {
  const d = document.createElement('div');
  d.className = 'lib-group-label ctl-section-label';
  d.textContent = text;
  return d;
}

function render() {
  grid.innerHTML = '';
  const saved = savedSessions();
  count.textContent = String(BUILTIN_SESSIONS.length + saved.length);

  grid.appendChild(sectionLabel('SAVED'));
  if (saved.length) {
    saved.forEach(s => grid.appendChild(card(s)));
    emptySaved.hidden = true;
  } else {
    emptySaved.hidden = false;
    grid.appendChild(emptySaved);
  }

  grid.appendChild(sectionLabel('BUILT-IN'));
  BUILTIN_SESSIONS.forEach(s => grid.appendChild(card(s)));
}

render();
