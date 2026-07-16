// SPECIMEN live renderer — Session B territory (contract §3 L·08, §8, §12).
// SEAM ONLY. Recipe derivation + seal are A's (../specimen.js + engine/moment).
//
// B consumes a SpecimenRecipe (from A) plus the live `audio/spectrum` and
// deforms one continuous body — limbs = voices, tension = consonance, scars =
// transients, colour = centroid, idle breath = breath clock. Deformation is
// continuous: the specimen breathes, it never pops or regenerates.
//
// v1.1.0 refuse-on-mismatch: a recipe whose engine.hash differs from the
// running engine renders an explicit REFUSAL, never a best-effort divergent
// body. A hands B the mismatch decision; B shows it. `reproducibleHere` is the
// read-only check the seam exposes so the refusal surface is single-sourced.

import { ENGINE } from '../../engine/moment.js';

export const LENS_ID = 'L·08';

// does this recipe reproduce on the running engine? (contract §8)
export function reproducibleHere(recipe) {
  return !!(recipe && recipe.engine && recipe.engine.hash === ENGINE.hash);
}

// the seam B implements: a continuous renderer + a refusal state
export class SpecimenRenderer {
  constructor() { this.recipe = null; this.refused = false; }

  load(recipe) {
    this.recipe = recipe || null;
    this.refused = recipe ? !reproducibleHere(recipe) : false;
    return !this.refused;
  }

  // B: draw the living body from recipe + live spectrum, OR the refusal card
  render(/* ctx, W, H, spectrum */) { /* Session B implements */ }
}
