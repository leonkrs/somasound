// Shared vocabulary for all lenses. Each lens observes the SAME state:
// { t, dt, amp, breath, voices, engaged, pokes[] } — none keeps private truth.

export const PIG = {
  void:   '#141218',
  ivory:  '#e6e1d3',
  ivoryDim: '#a39e91',
  ash:    '#6c675f',
  copper: '#6fa08c',
  dust:   '#7e94ad',
  amber:  '#c4a06a',
  sage:   '#98a683',
  smoke:  '#8d7d9d',
  iron:   '#a35f4d',
};

// pigment at alpha — lenses paint thin washes, not solids
export function wash(hex, a) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

// Real Hz is invisible; map a frequency to a slow visible rate.
// Carrier default (136.10) lands near 1 visual Hz; scales gently with pitch.
export function visualHz(freq) {
  return 0.4 + (freq / 136.10) * 0.6;
}

// critically-damped approach — the only easing in the instrument
export function approach(current, target, k) {
  return current + (target - current) * k;
}

// dissolve a lens's own canvas toward the void without hard clearing
export function dissolve(ctx, w, h, a = 0.08) {
  ctx.fillStyle = wash(PIG.void, a);
  ctx.fillRect(0, 0, w, h);
}

// a node is a star, not a circle (Manifesto L·01)
export function star(ctx, x, y, r, color, brightness) {
  const b = Math.max(0, Math.min(1, brightness));
  if (b <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
  g.addColorStop(0, wash(color, 0.5 * b));
  g.addColorStop(1, wash(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);

  ctx.strokeStyle = wash(color, 0.9 * b);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
  ctx.stroke();
  ctx.strokeStyle = wash(color, 0.35 * b);
  const d = r * 0.55;
  ctx.beginPath();
  ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d);
  ctx.moveTo(x - d, y + d); ctx.lineTo(x + d, y - d);
  ctx.stroke();
}

// faint reference reticle common to several lenses
export function reticle(ctx, w, h) {
  ctx.strokeStyle = wash(PIG.ash, 0.10);
  ctx.lineWidth = 1;
  const cx = w / 2, cy = h / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy);
  ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8);
  ctx.stroke();
}
