// CYMATICS lens — Session B territory (contract §3 L·04, §10, §12). SEAM ONLY.
//
// The mode laboratory: REFERENCE (MODELED plate), LIVE (MEASURED mic peaks
// through the model), COMPARE (both). The working lens ships today as
// ../cymatics.js (CYMATICS rev B on main). Session B rebuilds the three modes
// and the mic-capture module here; the mic module is the ONLY publisher of
// `audio/mic-spectrum`. The plate is never the source of truth — the measured
// spectrum is (contract §10).

import { CYMATICS_MODES, statusesFor } from '../../ui/truth/footer.js';

export const LENS_ID = 'L·04';
export const MODES = Object.freeze(['REFERENCE', 'LIVE', 'COMPARE']);

// truth status per mode — the footer the shell shows follows the active mode
export function truth(mode) { return statusesFor(LENS_ID, mode); }

// the modes' status map, re-exported so a B build stays single-sourced on §10
export { CYMATICS_MODES };
