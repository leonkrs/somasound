// L·08 SPECIMEN — the impossible object, alive.
// A harmonic form forged in Blender — Y(3,2)+Y(4,0)+Y(5,3) as a
// wireframe lattice, shipped clean and ivory as a seamless turntable.
// Everything alive happens here, and everything follows the physics
// constitution (§05): the carrier turns it with inertia, amplitude is
// its phosphor AND its agitation, chord changes startle it through a
// damped spring (squash and stretch, never a snap), the active voices
// send jelly waves through its body, and resonance ghosts shiver
// around it when the field is loud. The specimen is a creature under
// observation, not a spinning asset.

import { PIG, wash, visualHz } from './common.js';

const FRAMES = 60;
// Fixed across machines and captures: SPECIMEN never changes its truth-bearing
// geometry in response to frame time. This is the budget the Windows beta must
// hold, not an adaptive quality tier.
export const SPECIMEN_RENDER_BUDGET = Object.freeze({
  bands: 44,
  voices: 4,
  ghosts: 2,
});

export function specimenTintKey(formDirectory, frameIndex, amplitude) {
  return [formDirectory, frameIndex, amplitude > 0.85 ? 'iron' : 'amber'].join(':');
}

// two forged forms: the METAMORPH flows through harmonic mixtures
// (constant movement — never twice the same silhouette); the
// TURNTABLE holds one mixture and revolves. Press 8 again to alternate.
const FORMS = [
  { dir: 'specimen2', label: 'FORM II · METAMORPH',
    recipe: 'Y(3,2)·Y(5,3)·Y(6,4)·Y(4,0) phase-flow' },
  { dir: 'specimen', label: 'FORM I · TURNTABLE',
    recipe: 'Y(3,2) + Y(4,0) + Y(5,3)' },
];

export default {
  id: 'L·08',
  name: 'SPECIMEN',
  measure: 'observing the harmonic form itself',
  provenance: 'physics',
  _form: 0,
  _sets: {}, // dir → { frames, loaded, missing }
  _tint: null,
  _tintCtx: null,
  _tintKey: null,
  _bloom: null,
  _bloomCtx: null,
  _bloomKey: null,
  _pokeOffsets: new Float32Array(44),
  // physics state
  _rot: 0,
  _rotV: 0,
  _sq: 1, _sqV: 0,       // squash spring (y-scale; x compensates)
  _ampPrev: 0,
  _pokeSeen: 0,

  init() {},

  // the operator asked for the same lens again: rotate the form
  alternate() {
    this._form = (this._form + 1) % FORMS.length;
  },

  _beginLoad(dir) {
    if (this._sets[dir]) return this._sets[dir];
    const set = { frames: new Array(FRAMES), loaded: 0, missing: false };
    const path = i => `assets/${dir}/frame_${String(i + 1).padStart(4, '0')}.webp`;
    for (let i = 0; i < FRAMES; i++) {
      const img = new Image();
      let retries = 0;
      img.onload = () => { set.loaded++; };
      img.onerror = () => {
        // the forge may still be printing — ask again before giving up
        if (retries++ < 3) setTimeout(() => { img.src = `${path(i)}?r=${retries}`; }, 2000);
        else set.missing = true;
      };
      img.src = path(i);
      set.frames[i] = img;
    }
    if (!this._tint) {
      this._tint = document.createElement('canvas');
      this._tintCtx = this._tint.getContext('2d');
    }
    if (!this._bloom) {
      this._bloom = document.createElement('canvas');
      this._bloomCtx = this._bloom.getContext('2d');
    }
    this._sets[dir] = set;
    return set;
  },

  render(ctx, w, h, s) {
    ctx.fillStyle = PIG.void;
    ctx.fillRect(0, 0, w, h);
    const form = FORMS[this._form];
    const set = this._beginLoad(form.dir);

    if (set.missing) {
      this._caption(ctx, w, h,
        `SPECIMEN ABSENT — run blender/${form.dir}.py to forge it`);
      return;
    }
    if (set.loaded < FRAMES) {
      this._caption(ctx, w, h, `RECEIVING ${form.label} · ${set.loaded}/${FRAMES}`);
      return;
    }

    const breath = s.breath.value;
    const voices = s.voices.filter(v => v.on);
    const carrier = voices[0] ? voices[0].freq : 136.10;

    // ---- physics ----
    // rotation: driven by the carrier and the amplitude, with inertia
    const rotTarget = 0.04 + visualHz(carrier) * 0.045 + s.amp * 0.16;
    this._rotV += (rotTarget - this._rotV) * 0.04;
    this._rot += this._rotV * s.dt;

    // startle: a rising amplitude edge or a fresh poke kicks the spring
    const ampRise = Math.max(0, s.amp - this._ampPrev);
    this._ampPrev = s.amp;
    if (ampRise > 0.012) this._sqV -= ampRise * 2.2;
    for (const k of s.pokes) {
      if (k.age < s.dt * 2.5) this._sqV -= 0.55;
    }
    // critically-damped spring back to rest
    const springA = -(this._sq - 1) * 34 - this._sqV * 7.5;
    this._sqV += springA * s.dt;
    this._sq += this._sqV * s.dt;
    const sy = Math.max(0.7, Math.min(1.3, this._sq));
    const sx = 1 + (1 - sy) * 0.9; // volume roughly conserved

    const idx = ((Math.floor(this._rot * FRAMES) % FRAMES) + FRAMES) % FRAMES;
    const img = set.frames[idx];

    // ---- pigment wash, off-screen ----
    const size = Math.min(w, h) * (0.60 + 0.05 * breath);
    const tc = this._tint;
    if (tc.width !== img.width || tc.height !== img.height) {
      tc.width = img.width;
      tc.height = img.height;
      this._tintKey = null;
    }
    const tctx = this._tintCtx;
    const tintKey = specimenTintKey(form.dir, idx, s.amp);
    if (tintKey !== this._tintKey) {
      tctx.clearRect(0, 0, tc.width, tc.height);
      tctx.globalCompositeOperation = 'source-over';
      tctx.drawImage(img, 0, 0);
      tctx.globalCompositeOperation = 'source-atop';
      tctx.fillStyle = s.amp > 0.85 ? wash(PIG.iron, 0.45) : wash(PIG.amber, 0.38);
      tctx.fillRect(0, 0, tc.width, tc.height);
      this._tintKey = tintKey;
    }

    // The canvas filter is the dominant SPECIMEN cost. Rebuild its source only
    // when the observed frame or pigment changes, then composite it cheaply at
    // display rate with amplitude controlling only the final opacity.
    const bloom = this._bloom;
    if (bloom.width !== img.width || bloom.height !== img.height) {
      bloom.width = img.width;
      bloom.height = img.height;
      this._bloomKey = null;
    }
    if (tintKey !== this._bloomKey) {
      const bctx = this._bloomCtx;
      bctx.clearRect(0, 0, bloom.width, bloom.height);
      bctx.globalAlpha = 1;
      bctx.filter = 'blur(10px)';
      bctx.drawImage(tc, 0, 0);
      bctx.filter = 'none';
      this._bloomKey = tintKey;
    }

    const cx = w / 2, cy = h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);

    // ---- phosphor bloom: amplitude is light ----
    ctx.globalAlpha = 0.14 + 0.5 * s.amp;
    ctx.drawImage(bloom, -size / 2, -size / 2, size, size);

    // ---- resonance ghosts: the creature shivers when the field is loud ----
    const ghost = Math.min(0.3, s.amp * 0.35);
    if (ghost > 0.03) {
      for (let ghostIndex = 0; ghostIndex < SPECIMEN_RENDER_BUDGET.ghosts; ghostIndex++) {
        const dir = ghostIndex === 0 ? -1 : 1;
        ctx.save();
        ctx.rotate(dir * (0.02 + 0.03 * Math.sin(s.t * visualHz(carrier) * Math.PI * 2)));
        ctx.globalAlpha = ghost;
        ctx.drawImage(tc, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }

    // ---- the body, in jelly bands: each voice sends a wave through it ----
    ctx.globalAlpha = 0.5 + 0.45 * s.amp + 0.05 * breath;
    const bandH = size / SPECIMEN_RENDER_BUDGET.bands;
    const srcBandH = img.height / SPECIMEN_RENDER_BUDGET.bands;
    const pokeOffsets = this._pokeOffsets;
    pokeOffsets.fill(0);
    for (const k of s.pokes) {
      const strength = Math.exp(-k.age * 2.2) * size * 0.01;
      for (let b = 0; b < SPECIMEN_RENDER_BUDGET.bands; b++) {
        const dy = b / SPECIMEN_RENDER_BUDGET.bands - 0.5;
        pokeOffsets[b] += Math.sin(dy * 22 - k.age * 9) * strength;
      }
    }
    for (let b = 0; b < SPECIMEN_RENDER_BUDGET.bands; b++) {
      const yf = b / SPECIMEN_RENDER_BUDGET.bands;
      let off = 0;
      for (let vi = 0; vi < Math.min(SPECIMEN_RENDER_BUDGET.voices, voices.length); vi++) {
        const v = voices[vi];
        off += Math.sin(yf * (2.5 + vi * 1.5) * Math.PI * 2
                        - s.t * visualHz(v.freq) * Math.PI * 2 + vi * 1.3)
             * v.level;
      }
      // waves ride the amplitude; a silent specimen holds still
      off *= size * 0.016 * s.amp;
      // pokes send a sharper ripple down the body
      off += pokeOffsets[b];
      ctx.drawImage(tc,
        0, b * srcBandH, img.width, srcBandH,
        -size / 2 + off, -size / 2 + b * bandH, size, bandH + 0.6);
    }

    ctx.restore();

    this._caption(ctx, w, h,
      `${form.label} · ${form.recipe} · ${idx + 1}/${FRAMES} · FORGED IN BLENDER · press 8 to alternate`);
  },

  _caption(ctx, w, h, text) {
    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.font = '9px "IBM Plex Mono", monospace';
    ctx.fillText(text, 16, h - 14);
  },
};
