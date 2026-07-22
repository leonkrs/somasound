// L·10 CYCLE — the painted loop.
// A performance surface: sixteen steps × six effect lanes, painted with
// the hand. Each cell is a cluster of micro-dots whose density is the
// intensity — a dot-matrix, not a block grid. The playhead sweeps at
// eighth-note rate from the BPM; what is painted presses on the
// instrument (stutter, aperture, echo, chamber, drive, shimmer) and
// releases the moment it is unpainted. The loop travels in the plate.

import { PIG, wash } from './common.js';
import { CYCLE_ROWS, CYCLE_STEPS } from '../engine/cycle.js';

const ROW_PIGS = [PIG.iron, PIG.dust, PIG.copper, PIG.smoke, PIG.amber, PIG.ivory];

export default {
  id: 'L·10',
  name: 'CYCLE',
  measure: 'performing the field as a painted loop',
  provenance: 'physics',
  _cycle: null,
  _zones: null,
  _paint: null, // { value } while dragging

  bind(cycleEngine) {
    this._cycle = cycleEngine;
  },

  init() {},

  _layout(w, h) {
    const m = 42;
    const labelW = Math.min(120, w * 0.16);
    const gridX = m + labelW;
    const gridW = w - gridX - m;
    const gridY = m + 44;
    const gridH = h - gridY - m - 30;
    return {
      run: { x: m, y: m, w: 74, h: 26 },
      clearBtn: { x: m + 82, y: m, w: 74, h: 26 },
      grid: { x: gridX, y: gridY, w: gridW, h: gridH, labelW },
    };
  },

  render(ctx, w, h, s) {
    ctx.fillStyle = PIG.void;
    ctx.fillRect(0, 0, w, h);
    if (!this._cycle) return;
    const cy = this._cycle;
    const Z = this._zones = this._layout(w, h);
    ctx.font = '9px "IBM Plex Mono", monospace';

    // ---- transport ----
    ctx.strokeStyle = wash(cy.on ? PIG.amber : PIG.ash, cy.on ? 0.9 : 0.4);
    ctx.strokeRect(Z.run.x, Z.run.y, Z.run.w, Z.run.h);
    ctx.fillStyle = wash(cy.on ? PIG.amber : PIG.ash, cy.on ? 0.9 : 0.6);
    ctx.fillText(cy.on ? 'RUNNING' : 'RUN', Z.run.x + 12, Z.run.y + 17);
    ctx.strokeStyle = wash(PIG.ash, 0.4);
    ctx.strokeRect(Z.clearBtn.x, Z.clearBtn.y, Z.clearBtn.w, Z.clearBtn.h);
    ctx.fillStyle = wash(PIG.ash, 0.6);
    ctx.fillText('CLEAR', Z.clearBtn.x + 16, Z.clearBtn.y + 17);
    ctx.fillStyle = wash(PIG.ash, 0.55);
    ctx.fillText(
      `16 STEPS · 1/8 @ ${this._cycle.suite.bpm} BPM · paint with the hand — height is intensity`,
      Z.clearBtn.x + Z.clearBtn.w + 14, Z.run.y + 17);

    // ---- the grid: dot-matrix cells ----
    const G = Z.grid;
    const cw = G.w / CYCLE_STEPS;
    const rh = G.h / CYCLE_ROWS.length;
    for (let r = 0; r < CYCLE_ROWS.length; r++) {
      const py = G.y + r * rh;
      // lane label — click clears the lane
      ctx.fillStyle = wash(ROW_PIGS[r], 0.55);
      ctx.fillText(CYCLE_ROWS[r].label, Z.run.x, py + rh / 2 + 3);
      for (let c = 0; c < CYCLE_STEPS; c++) {
        const px = G.x + c * cw;
        const v = cy.cell(r, c);
        const isPlay = cy.on && c === cy.step;
        this._cellDots(ctx, px, py, cw, rh, v, ROW_PIGS[r], isPlay);
      }
    }
    // beat ticks under the grid (every 2 steps = one beat)
    ctx.strokeStyle = wash(PIG.ash, 0.25);
    ctx.beginPath();
    for (let c = 0; c <= CYCLE_STEPS; c += 2) {
      const x = G.x + c * cw;
      ctx.moveTo(x, G.y + G.h + 4);
      ctx.lineTo(x, G.y + G.h + (c % 4 === 0 ? 12 : 8));
    }
    ctx.stroke();

    // playhead column wash
    if (cy.on && cy.step >= 0) {
      ctx.fillStyle = wash(PIG.dust, 0.06);
      ctx.fillRect(G.x + cy.step * cw, G.y, cw, G.h);
    }
  },

  // one cell: a 4×3 lattice of micro-dots; intensity lights them densely
  // from the bottom up — the forked dot-gradient
  _cellDots(ctx, px, py, cw, rh, v, pig, isPlay) {
    const cols = 4, rows = 3;
    const gapX = cw / (cols + 1), gapY = rh / (rows + 1);
    const lit = Math.round(v * cols * rows);
    let k = 0;
    for (let dr = rows - 1; dr >= 0; dr--) {
      for (let dc = 0; dc < cols; dc++) {
        const x = px + gapX * (dc + 1);
        const y = py + gapY * (dr + 1);
        const on = k < lit;
        const a = on ? (0.35 + 0.55 * v) * (isPlay ? 1.25 : 1)
                     : (isPlay ? 0.22 : 0.10);
        ctx.fillStyle = wash(on ? pig : PIG.ash, Math.min(1, a));
        const r = on ? 1.6 + v * 0.8 : 1;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        k++;
      }
    }
  },

  onPointer(type, x, y, w, h) {
    if (!this._cycle) return false;
    if (!this._zones && w && h) this._zones = this._layout(w, h);
    if (!this._zones) return false;
    const cy = this._cycle;
    const Z = this._zones;
    const inZ = z => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;

    if (type === 'down') {
      if (inZ(Z.run)) { cy.setOn(!cy.on); return true; }
      if (inZ(Z.clearBtn)) { cy.clear(); return true; }
      // lane label strip: clear that lane
      if (x < Z.grid.x && y >= Z.grid.y && y <= Z.grid.y + Z.grid.h) {
        const r = Math.floor((y - Z.grid.y) / (Z.grid.h / CYCLE_ROWS.length));
        if (r >= 0 && r < CYCLE_ROWS.length) { cy.clearRow(r); return true; }
      }
    }
    if (!inZ(Z.grid)) { if (type === 'up') this._paint = null; return type !== 'move' ? false : !!this._paint; }

    const cw = Z.grid.w / CYCLE_STEPS;
    const rh = Z.grid.h / CYCLE_ROWS.length;
    const c = Math.min(CYCLE_STEPS - 1, Math.max(0, Math.floor((x - Z.grid.x) / cw)));
    const r = Math.min(CYCLE_ROWS.length - 1, Math.max(0, Math.floor((y - Z.grid.y) / rh)));

    if (type === 'down') {
      // height within the cell is the intensity; a filled cell erases
      const frac = 1 - ((y - Z.grid.y) - r * rh) / rh;
      const val = cy.cell(r, c) > 0 ? 0 : Math.max(0.34, Math.round(frac * 3) / 3);
      this._paint = { value: val };
      cy.setCell(r, c, val);
      return true;
    }
    if (type === 'move' && this._paint) {
      cy.setCell(r, c, this._paint.value);
      return true;
    }
    if (type === 'up') { this._paint = null; return true; }
    return false;
  },
};
