// THE ENTRANCE — contract §2. Intention, not a lens rail.
//
// The rail (L·01–L·13) stays available as secondary navigation, but it is no
// longer the front door. A newcomer arrives here and chooses by intention —
// what they came to do — not by lens number. Five groups; each door names a
// lens. Data-driven so the strategy table can re-shelve a door without code.

// group → ordered doors { name, lensId }. Order and membership are contract §2.
export const ENTRANCE_GROUPS = Object.freeze([
  { key: 'PRACTICE', hint: 'settle, breathe, attend',
    doors: [
      { name: 'BREATH',  lensId: 'L·07' },
      { name: 'FIELD',   lensId: 'L·01' },
      { name: 'NEURAL',  lensId: 'L·05' },
    ] },
  { key: 'PLAY', hint: 'perform the field by hand',
    doors: [
      { name: 'HANDMADE', lensId: 'L·13' },
      { name: 'ORBITAL',  lensId: 'L·03' },
      { name: 'CYCLE',    lensId: 'L·10' },
    ] },
  { key: 'SHAPE', hint: 'shape the signal directly',
    doors: [
      { name: 'CONSOLE', lensId: 'L·09' },
      { name: 'CHAIN',   lensId: 'L·11' },
      { name: 'SPATIAL', lensId: 'L·12' },
    ] },
  { key: 'OBSERVE', hint: 'watch the sound become geometry',
    doors: [
      { name: 'CYMATICS', lensId: 'L·04' },
      { name: 'TOPOLOGY', lensId: 'L·02' },
    ] },
  { key: 'SEAL', hint: 'keep a living fingerprint',
    doors: [
      { name: 'SPECIMEN', lensId: 'L·08' },
    ] },
]);

// mount the front door. `choose(lensId)` navigates; `onEnter()` fires once the
// listener steps through (so the shell can reveal the bench). Returns
// { el, open, close }.
export function mountEntrance(container, { choose, onEnter } = {}) {
  const el = document.createElement('div');
  el.id = 'entrance';
  el.className = 'entrance';

  const head = document.createElement('div');
  head.className = 'entrance-head';
  head.innerHTML =
    '<div class="entrance-mark">SOMA·TONE</div>' +
    '<div class="entrance-sub">one instrument, seen through lenses — enter by intention</div>';
  el.appendChild(head);

  const grid = document.createElement('div');
  grid.className = 'entrance-grid';
  for (const g of ENTRANCE_GROUPS) {
    const col = document.createElement('div');
    col.className = 'entrance-group';
    const label = document.createElement('div');
    label.className = 'entrance-group-label';
    label.innerHTML = `<span class="eg-key">${g.key}</span><span class="eg-hint">${g.hint}</span>`;
    col.appendChild(label);
    for (const d of g.doors) {
      const b = document.createElement('button');
      b.className = 'entrance-door';
      b.textContent = d.name;
      b.dataset.lens = d.lensId;
      b.addEventListener('click', () => {
        if (choose) choose(d.lensId);
        close();
        if (onEnter) onEnter(d.lensId);
      });
      col.appendChild(b);
    }
    grid.appendChild(col);
  }
  el.appendChild(grid);

  const foot = document.createElement('button');
  foot.className = 'entrance-bench';
  foot.textContent = 'straight to the bench →';
  foot.addEventListener('click', () => { close(); if (onEnter) onEnter(null); });
  el.appendChild(foot);

  container.appendChild(el);

  function open() { el.hidden = false; document.body.classList.add('entrance-open'); }
  function close() { el.hidden = true; document.body.classList.remove('entrance-open'); }

  return { el, open, close };
}
