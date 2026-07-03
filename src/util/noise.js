// Small deterministic value-noise field. Enough organic drift for the
// lenses; not a graphics library.

function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

// 2D value noise in [0,1]
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = smooth(xf), v = smooth(yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// 3D-ish noise: two 2D slices blended along z (good enough for slow time)
export function noise3(x, y, z) {
  const zi = Math.floor(z), zf = smooth(z - zi);
  const n0 = noise2(x + zi * 17.13, y + zi * 9.71);
  const n1 = noise2(x + (zi + 1) * 17.13, y + (zi + 1) * 9.71);
  return n0 + (n1 - n0) * zf;
}

// fractal sum, 3 octaves, in [-1,1]
export function fbm3(x, y, z) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < 3; i++) {
    s += amp * (noise3(x * f, y * f, z * f) * 2 - 1);
    amp *= 0.5;
    f *= 2.03;
  }
  return s;
}

// deterministic per-index random in [0,1] — for session-stable variety
export function rand(i, salt = 0) {
  return hash2(i * 12.9898, salt * 78.233 + 4.1414);
}
