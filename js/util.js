// Small shared helpers: maths, random numbers, noise, storage, distance transforms.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const angD = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export class Rng {
  constructor(seed) { this.f = mulberry(seed); }
  next() { return this.f(); }
  r(a, b) { return a + (b - a) * this.f(); }
  i(a, b) { return Math.floor(a + (b - a + 1) * this.f()); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  wpick(arr, wf) { let t = 0; for (const a of arr) t += wf(a); let r = this.f() * t; for (const a of arr) { r -= wf(a); if (r <= 0) return a; } return arr[arr.length - 1]; }
}
export const rng = new Rng(9061961);

export function h2(i, j) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function h1(i) { return h2(i, i * 31 + 7); }
export function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) { let s = 0, a = .5, n = 0; for (let k = 0; k < oct; k++) { s += a * vn(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s / n; }
// tileable value noise (period p in cells)
export function tvn(x, y, p) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const m = k => ((k % p) + p) % p;
  const a = h2(m(i), m(j)), b = h2(m(i + 1), m(j)), c = h2(m(i), m(j + 1)), d = h2(m(i + 1), m(j + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function tfbm(x, y, p, oct = 4) { let s = 0, a = .5, n = 0, f = 1; for (let k = 0; k < oct; k++) { s += a * tvn(x * f, y * f, p * f); n += a; f *= 2; a *= .5; } return s / n; }

export const store = {
  get(k, d) { try { const v = localStorage.getItem('sweetsalone2.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sweetsalone2.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
};

// Exact squared Euclidean distance transform (Felzenszwalb & Huttenlocher). f: Float32Array with 0 at sites, INF elsewhere.
export function edt(f, W, H) {
  const INF = 1e20, n = Math.max(W, H), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
  const pass = (len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + g[v[k]]; }
  };
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) g[y] = f[y * W + x]; pass(H); for (let y = 0; y < H; y++) f[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) g[x] = f[y * W + x]; pass(W); for (let x = 0; x < W; x++) f[y * W + x] = d[x]; }
  return f;
}
export const tick = () => new Promise(r => setTimeout(r, 0));

// point-segment distance squared + param
export function segD2(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = ax + dx * t - px, z = az + dz * t - pz; return x * x + z * z; }
export function segT(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0; return t < 0 ? 0 : t > 1 ? 1 : t; }

// simple spatial hash of arbitrary items keyed by cell
export class SpatialHash {
  constructor(cell) { this.cell = cell; this.m = new Map(); }
  key(i, j) { return (i + 4096) * 8192 + (j + 4096); }
  addBox(item, x0, z0, x1, z1) {
    const c = this.cell;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) {
      const k = this.key(i, j); let L = this.m.get(k); if (!L) { L = []; this.m.set(k, L); } L.push(item);
    }
  }
  at(x, z) { return this.m.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))); }
  near(x, z, r, out = []) {
    const c = this.cell, seen = new Set();
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      const L = this.m.get(this.key(i, j)); if (!L) continue; for (const it of L) if (!seen.has(it)) { seen.add(it); out.push(it); }
    }
    return out;
  }
}
