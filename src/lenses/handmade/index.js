// HANDMADE lens — Session B territory (contract §3 L·13, §12). SEAM ONLY.
//
// The performative gesture language: MEASURED (hand) + COMPOSED (grammar). The
// working lens ships today as ../handmade.js (direct-drive, the HANDMADE hybrid
// on main). Session B rebuilds it here onto the store — consuming FieldState,
// influencing sound only through `intent/param` and the gesture pipeline. This
// seam names the contract A guarantees: the shared read-state and the truth
// footer, both provided by A.

import { statusesFor } from '../../ui/truth/footer.js';

export const LENS_ID = 'L·13';

// the read-only shape a HANDMADE build consumes from A's store (contract §4)
export const CONSUMES = Object.freeze(['carrier', 'voices', 'breath', 'spectrum', 'chain']);

// B implements render(ctx, W, H, state); the seam exposes the lens identity
// and its truth status so the shell can register it without B touching A.
export function truth() { return statusesFor(LENS_ID); }
