// THE TRUTH-STATUS FOOTER — contract §1, SOMA's epistemic signature.
//
// Every lens carries a visible status footer stating what KIND of claim it is
// making, on the five-way gradient below. Built once, consumed by all twelve
// doors. No lens ships without one; nothing here ever renders TRADITION or
// COMPOSED as if it were MEASURED. Composite statuses render as ordered chips
// (`COMPOSED + TRADITION + MEASURED`), each carrying its caveat as a tooltip.

// Each tier names the RELATIONSHIP the surface has to the sound, in the same
// affirmative register as PROVENANCE: an interpretation is already not a
// measurement, so no tier denies a claim in order to state its weight.
export const TRUTH = Object.freeze({
  MEASURED:  { tag: 'MEASURED',  caveat: 'derived from mic, MIDI, camera, or sensor input' },
  MODELED:   { tag: 'MODELED',   caveat: 'a calculated representation — plate model, standing-wave estimate, ratios' },
  TRADITION: { tag: 'TRADITION', caveat: 'an interpretation of a practitioner or historical correspondence, credited' },
  COMPOSED:  { tag: 'COMPOSED',  caveat: 'an artistic mapping authored by SOMA or a practitioner' },
  FELT:      { tag: 'FELT',      caveat: 'reported by the participant, in their own words' },
});

// the twelve doors (contract §3). L·06 MAGNETIC is folded into ORBITAL as
// POLARITY and has no door. Each entry is the ORDERED chip list; overlay
// statuses (arrivals, breath curve) come last, matching the contract's
// "primary (+overlay)" notation.
export const LENS_TRUTH = Object.freeze({
  'L·01': ['COMPOSED', 'TRADITION', 'MEASURED'], // FIELD · +MEASURED/FELT arrivals
  'L·02': ['MODELED'],                           // TOPOLOGY
  'L·03': ['MODELED'],                           // ORBITAL (+POLARITY)
  'L·04': ['MODELED'],                           // CYMATICS · mode-dependent (see modeStatuses)
  'L·05': ['MODELED'],                           // NEURAL · STIMULUS, not brain
  'L·07': ['COMPOSED', 'MEASURED'],              // BREATH · +MEASURED breath curve
  'L·08': ['COMPOSED'],                          // SPECIMEN · deterministic from recipe
  'L·09': ['MEASURED'],                          // CONSOLE
  'L·10': ['COMPOSED'],                          // CYCLE
  'L·11': ['MODELED'],                           // CHAIN
  'L·12': ['MODELED'],                           // SPATIAL
  'L·13': ['MEASURED', 'COMPOSED'],              // HANDMADE · hand + grammar
});

// CYMATICS is the one lens whose truth changes with its mode (contract §10):
// REFERENCE is a model, LIVE is measured spectrum through a model, COMPARE both.
export const CYMATICS_MODES = Object.freeze({
  REFERENCE: ['MODELED'],
  LIVE:      ['MEASURED', 'MODELED'],
  COMPARE:   ['MEASURED', 'MODELED'],
});

// resolve the ordered status keys for a lens (+ optional mode override for
// CYMATICS). Pure — the unit test drives this directly.
export function statusesFor(lensId, mode) {
  if (lensId === 'L·04' && mode && CYMATICS_MODES[mode]) return CYMATICS_MODES[mode];
  return LENS_TRUTH[lensId] || [];
}

// ---- the DOM component ----
// mount once into a container; call `.set(lensId, { mode })` on every lens
// change. Returns { set, el }.
export function mountFooter(container) {
  const el = document.createElement('div');
  el.className = 'truth-footer';
  el.setAttribute('aria-label', 'truth status');
  container.appendChild(el);

  function set(lensId, opts = {}) {
    const keys = statusesFor(lensId, opts.mode);
    el.innerHTML = '';
    if (!keys.length) { el.hidden = true; return; }
    el.hidden = false;
    keys.forEach((k, i) => {
      const t = TRUTH[k];
      if (!t) return;
      if (i > 0) {
        const plus = document.createElement('span');
        plus.className = 'truth-plus';
        plus.textContent = '+';
        el.appendChild(plus);
      }
      const chip = document.createElement('span');
      chip.className = `truth-chip truth-${k.toLowerCase()}`;
      chip.textContent = t.tag;
      chip.title = t.caveat;
      el.appendChild(chip);
    });
  }

  return { set, el };
}
