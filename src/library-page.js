// The Protocol Library page — an antechamber, not a menu.
// Protocols are grouped by category (what kind of thing they are), each
// card a small spec sheet: designation, name, revision, and the
// reproducible parameters. RESEARCH protocols carry a literature you can
// open. Choosing one closes the room around its name, then the instrument
// arrives out of the void.

import {
  BUILTIN_SESSIONS, savedSessions, deleteSession, isBuiltin,
  CATEGORIES, LIBRARY_REVISION,
} from './library.js';

const grid = document.getElementById('lib-grid');
const count = document.getElementById('ro-count');
const revEl = document.getElementById('ro-rev');
if (revEl) revEl.textContent = `REV ${LIBRARY_REVISION}`;

function enter(s) {
  const veil = document.createElement('div');
  veil.id = 'threshold';
  veil.innerHTML = `<div class="th-code">${s.code || 'PROTOCOL'}</div>
    <div class="th-name">${s.name}</div>
    <div class="th-line">loading protocol</div>`;
  document.body.appendChild(veil);
  requestAnimationFrame(() => veil.classList.add('on'));
  setTimeout(() => { location.href = `index.html?session=${encodeURIComponent(s.id)}`; }, 1400);
}

function specSheet(spec) {
  if (!spec) return '';
  const rows = Object.entries(spec)
    .map(([k, v]) => `<div class="ps-row"><span class="ps-k">${k}</span><span class="ps-v">${v}</span></div>`)
    .join('');
  return `<div class="proto-spec">${rows}</div>`;
}

function card(s) {
  const el = document.createElement('div');
  el.className = 'proto-card';
  el.tabIndex = 0;
  const hasSrc = Array.isArray(s.sources) && s.sources.length;
  el.innerHTML = `
    <div class="proto-head">
      <span class="proto-code">${s.code || ''}</span>
      <span class="proto-rev">rev ${s.rev || '1.0'}</span>
    </div>
    <div class="proto-title">
      <span class="proto-name">${s.name}</span>
      <span class="proto-meta">${s.meta || ''}</span>
    </div>
    <div class="proto-note">${s.note || ''}</div>
    ${specSheet(s.spec)}
    <div class="proto-foot">
      <span class="proto-tier">${s.tier || ''}</span>
      ${hasSrc ? '<button class="proto-src-btn">SOURCES ↓</button>' : ''}
      ${isBuiltin(s.id) ? '' : '<button class="lib-del" title="retire this saved protocol">RETIRE</button>'}
    </div>
    ${hasSrc ? `<div class="proto-src" hidden>${s.sources.map(x => `<div class="proto-src-line">${x}</div>`).join('')}</div>` : ''}`;
  el.addEventListener('click', () => enter(s));
  el.addEventListener('keydown', e => { if (e.key === 'Enter') enter(s); });
  const srcBtn = el.querySelector('.proto-src-btn');
  if (srcBtn) srcBtn.addEventListener('click', e => {
    e.stopPropagation();
    const box = el.querySelector('.proto-src');
    box.hidden = !box.hidden;
    srcBtn.textContent = box.hidden ? 'SOURCES ↓' : 'SOURCES ↑';
  });
  const del = el.querySelector('.lib-del');
  if (del) del.addEventListener('click', e => { e.stopPropagation(); deleteSession(s.id); render(); });
  return el;
}

function categoryHeader(n, title, sub) {
  const d = document.createElement('div');
  d.className = 'proto-cat';
  d.innerHTML = `<span class="proto-cat-n">CATEGORY ${String(n).padStart(2, '0')}</span>
    <span class="proto-cat-name">${title}</span>
    <span class="proto-cat-sub">${sub}</span>`;
  return d;
}

function render() {
  grid.innerHTML = '';
  const saved = savedSessions();
  count.textContent = String(BUILTIN_SESSIONS.length + saved.length);

  if (saved.length) {
    grid.appendChild(categoryHeader('—', 'SAVED', 'your own protocols, filed on this machine'));
    saved.forEach(s => grid.appendChild(card(s)));
  }
  CATEGORIES.forEach(([title, sub], i) => {
    const items = BUILTIN_SESSIONS.filter(s => s.category === title);
    if (!items.length) return;
    grid.appendChild(categoryHeader(i + 1, title, sub));
    items.forEach(s => grid.appendChild(card(s)));
  });
  if (!saved.length) {
    const hint = document.createElement('div');
    hint.className = 'annotation lib-hint';
    hint.textContent = 'build a state in the instrument and SAVE SESSION — it files itself here as your protocol';
    grid.appendChild(hint);
  }
}

render();
