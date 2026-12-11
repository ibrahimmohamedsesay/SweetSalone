// Geography: projection (with a magnified Freetown), land/sea/river grids and the terrain height function.
import { GEO } from './geodata.js';
import { PL } from './places.js';
import { clamp, lerp, sstep, fbm, vn, edt, tick } from './util.js';

const LON0 = -11.8, LAT0 = 8.45;
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110600;
const LS = PL.lens;
const toM = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
const [LCX, LCZ] = toM(LS.lon, LS.lat);
const hf = x => (x <= 1 ? x : 1 + LS.w * Math.tanh((x - 1) / LS.w));
const hd = x => (x <= 1 ? 1 : 1 / Math.cosh((x - 1) / LS.w) ** 2);
const Rr = r => LS.s1 * r + (LS.s0 - LS.s1) * LS.r0 * hf(r / LS.r0);
const OX = LCX * LS.s1, OZ = LCZ * LS.s1;

// real lon/lat -> world metres. Freetown is drawn at about 1:3, the rest of the country at about 1:40.
export function project(lon, lat) {
  const [x, z] = toM(lon, lat), dx = x - LCX, dz = z - LCZ, r = Math.hypot(dx, dz);
  if (r < 1e-6) return [OX, OZ];
  const k = Rr(r) / r; return [OX + dx * k, OZ + dz * k];
}
function realR(R) { let lo = 0, hi = R / LS.s1 + 10; for (let i = 0; i < 44; i++) { const m = (lo + hi) / 2; if (Rr(m) < R) lo = m; else hi = m; } return (lo + hi) / 2; }
export function unproject(x, z) {
  const ox = x - OX, oz = z - OZ, R = Math.hypot(ox, oz);
  if (R < 1e-6) return [LS.lon, LS.lat];
  const r = realR(R), mx = LCX + ox / R * r, mz = LCZ + oz / R * r;
  return [mx / KX + LON0, -mz / KZ + LAT0];
}
// horizontal scale (world metres per real metre) at a real location
export function scaleLL(lon, lat) {
  const [x, z] = toM(lon, lat), r = Math.hypot(x - LCX, z - LCZ);
  if (r < 1) return LS.s0;
  const radial = LS.s1 + (LS.s0 - LS.s1) * hd(r / LS.r0), tang = Rr(r) / r;
  return Math.sqrt(radial * tang);
}
export const lensWeightOfScale = s => clamp((s - LS.s1) / (LS.s0 - LS.s1), 0, 1);
export const vScaleOfLW = lw => lerp(1 / 12, 1 / 3, lw);

function densify(ring, maxDeg) {
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]; out.push(a);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(d / maxDeg);
    for (let k = 1; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}
function smoothLine(pts, step) { // centripetal-ish Catmull-Rom in lon/lat, then densify
  if (pts.length < 3) { const out = []; const [a, b] = pts; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); return out; }
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
export const smoothLL = smoothLine;

// ---------- projected data ----------
const SLR = GEO.sl.map(r => densify(r, 0.006).map(p => project(p[0], p[1])));
const NBR = GEO.nb.map(n => densify(n.p, 0.01).map(p => project(p[0], p[1])));
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (const r of SLR) for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
const MARGIN = 1400, CELL = 16;
x0 = Math.floor((x0 - MARGIN) / 256) * 256; z0 = Math.floor((z0 - MARGIN) / 256) * 256;
x1 = Math.ceil((x1 + MARGIN) / 256) * 256; z1 = Math.ceil((z1 + MARGIN) / 256) * 256;
export const WORLD = { x0, z0, x1, z1, cell: CELL, W: Math.round((x1 - x0) / CELL), H: Math.round((z1 - z0) / CELL) };

function withScale(lon, lat) { const s = scaleLL(lon, lat), lw = lensWeightOfScale(s); return { s, lw, vs: vScaleOfLW(lw) }; }
export const HOODS = PL.hoods.map(([name, lon, lat, r, zone]) => { const [x, z] = project(lon, lat), sc = withScale(lon, lat); return { name, lon, lat, x, z, r: r * sc.s, zone, kind: 'hood' }; });
export const TOWNS = PL.towns.map(([name, lon, lat, r]) => { const [x, z] = project(lon, lat); return { name, lon, lat, x, z, r, zone: 'town', kind: 'town', h: 0 }; });
export const LANDMARKS = PL.landmarks.map(([name, lon, lat, type]) => { const [x, z] = project(lon, lat); return { name, lon, lat, x, z, type, kind: 'landmark' }; });
const MOUNTS = PL.mounts.map(([name, lon, lat, r, h]) => { const [x, z] = project(lon, lat), sc = withScale(lon, lat), rr = r * sc.s; return { name, x, z, r2: rr * rr, h: h * sc.vs }; });
export const RIVERS = [];
for (const line of GEO.rokel) RIVERS.push({ name: 'Rokel', w: 30, pts: smoothLine(line, 0.01).map(p => project(p[0], p[1])) });
for (const [name, w, pts] of PL.rivers) RIVERS.push({ name, w, pts: smoothLine(pts, name === 'Aberdeen Creek' ? 0.0004 : 0.01).map(p => project(p[0], p[1])) });

// ---------- grids ----------
const { W, H } = WORLD;
export const G = { H: null, SEA: null, RIV: null, SLM: null, URB: null, LW: null, LAT: null };
const toPx = (x, z) => [(x - x0) / CELL, (z - z0) / CELL];

function rasterRings(rings, fill = '#fff') {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = fill;
  for (const r of rings) { c.beginPath(); r.forEach((p, i) => { const [px, pz] = toPx(p[0], p[1]); i ? c.lineTo(px, pz) : c.moveTo(px, pz); }); c.closePath(); c.fill(); }
  return c;
}
function maskOf(ctx) { const d = ctx.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = d[i * 4] > 127 ? 1 : 0; return m; }

export async function buildGeo(progress) {
  await progress('Tracing the coastline of Salone…', 0);
  const landC = rasterRings([...SLR, ...NBR]); const land = maskOf(landC);
  const slC = rasterRings(SLR); G.SLM = maskOf(slC);
  // signed distance to the coast (positive at sea)
  const fa = new Float32Array(W * H), fb = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { fa[i] = land[i] ? 0 : 1e20; fb[i] = land[i] ? 1e20 : 0; }
  edt(fa, W, H); await progress('Tracing the coastline of Salone…', .08); edt(fb, W, H);
  G.SEA = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) G.SEA[i] = land[i] ? -(Math.sqrt(fb[i]) - .5) * CELL : (Math.sqrt(fa[i]) - .5) * CELL;
  await progress('Drawing the rivers…', .16);
  // rivers
  const rc = document.createElement('canvas'); rc.width = W; rc.height = H; const r2 = rc.getContext('2d');
  r2.fillStyle = '#000'; r2.fillRect(0, 0, W, H); r2.strokeStyle = '#fff'; r2.lineCap = 'round'; r2.lineJoin = 'round';
  for (const rv of RIVERS) { r2.lineWidth = Math.max(1, rv.w / CELL); r2.beginPath(); rv.pts.forEach((p, i) => { const [px, pz] = toPx(p[0], p[1]); i ? r2.lineTo(px, pz) : r2.moveTo(px, pz); }); r2.stroke(); }
  const rm = maskOf(r2); const fr = new Float32Array(W * H); for (let i = 0; i < W * H; i++) fr[i] = rm[i] ? 0 : 1e20; edt(fr, W, H);
  G.RIV = new Float32Array(W * H); for (let i = 0; i < W * H; i++) G.RIV[i] = rm[i] ? 0 : Math.sqrt(fr[i]) * CELL;
  await progress('Measuring hills and plains…', .22);
  // lens weight and latitude on a coarse grid
  const AW = 128, AH = Math.round(128 * H / W); G.LW = new Float32Array(AW * AH); G.LAT = new Float32Array(AW * AH); G.AW = AW; G.AH = AH;
  for (let j = 0; j < AH; j++) for (let i = 0; i < AW; i++) {
    const x = x0 + (i + .5) / AW * (x1 - x0), z = z0 + (j + .5) / AH * (z1 - z0), [lon, lat] = unproject(x, z);
    G.LW[j * AW + i] = lensWeightOfScale(scaleLL(lon, lat)); G.LAT[j * AW + i] = lat;
  }
  for (const t of TOWNS) t.h = 0;
  // heights
  G.H = new Float32Array(W * H); G.URB = new Uint8Array(W * H);
  const urbanFeatures = [...HOODS.map(h => ({ x: h.x, z: h.z, r: h.r * 1.15, k: h.zone === 'village' ? .55 : h.zone === 'resid' ? .7 : 1 })), ...TOWNS.map(t => ({ x: t.x, z: t.z, r: t.r * 1.1, k: 1 }))];
  for (const t of TOWNS) t.h = Math.max(baseH(t.x, t.z, true), 3);
  for (let j = 0; j < H; j++) {
    const z = z0 + (j + .5) * CELL;
    for (let i = 0; i < W; i++) {
      const x = x0 + (i + .5) * CELL, k = j * W + i;
      G.H[k] = baseH(x, z, false, k);
      let u = 0; for (const f of urbanFeatures) { const dx = x - f.x, dz = z - f.z; if (Math.abs(dx) > f.r || Math.abs(dz) > f.r) continue; const d = Math.hypot(dx, dz); if (d < f.r) u = Math.max(u, f.k * sstep(f.r, f.r * .55, d + (vn(x / 90, z / 90) - .5) * f.r * .3)); }
      G.URB[k] = Math.round(u * 255);
    }
    if (j % 64 === 0) await progress('Measuring hills and plains…', .22 + .5 * j / H);
  }
}
function auxAt(A, x, z) { const fx = clamp((x - x0) / (x1 - x0) * G.AW - .5, 0, G.AW - 1.001), fz = clamp((z - z0) / (z1 - z0) * G.AH - .5, 0, G.AH - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * G.AW + i; return lerp(lerp(A[k], A[k + 1], u), lerp(A[k + G.AW], A[k + G.AW + 1], u), v); }
export const lensW = (x, z) => auxAt(G.LW, x, z);
export const latAt = (x, z) => auxAt(G.LAT, x, z);

function gridAt(A, x, z) { const fx = clamp((x - x0) / CELL - .5, 0, W - 1.001), fz = clamp((z - z0) / CELL - .5, 0, H - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * W + i; return lerp(lerp(A[k], A[k + 1], u), lerp(A[k + W], A[k + W + 1], u), v); }
export const seaAt = (x, z) => gridAt(G.SEA, x, z);
export const riverAt = (x, z) => gridAt(G.RIV, x, z);
export const urbanAt = (x, z) => gridAt(G.URB, x, z) / 255;
export function inSL(x, z) { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); if (i < 0 || j < 0 || i >= W || j >= H) return false; return G.SLM[j * W + i] === 1; }

function baseH(x, z, noTown, k) {
  const s = k !== undefined ? G.SEA[k] : seaAt(x, z);
  if (s > 0) return lerp(.2, -13, sstep(0, 220, s));
  const ld = -s, lw = lensW(x, z);
  const far = 6 + fbm(x / 1500 + 7, z / 1500 - 3) * 40 + fbm(x / 320, z / 320) * 7 + clamp((x + 1000) / 9000, 0, 1) * 30 + clamp(-z / 7000, 0, 1) * 22;
  const near = 3 + fbm(x / 700 + 2, z / 700 + 5) * 14 + fbm(x / 170, z / 170) * 3;
  const inland = lerp(far, near, lw);
  let h = lerp(.5 + ld * .012, inland, sstep(12, lerp(280, 80, lw), ld));
  let m = 0;
  for (const mt of MOUNTS) { const dx = x - mt.x, dz = z - mt.z, q = (dx * dx + dz * dz) / mt.r2; if (q < 8) m += mt.h * Math.exp(-q) * (.72 + .56 * vn(x / 170 + mt.x * .01, z / 170)); }
  h += m * sstep(0, 70, ld);
  if (!noTown) for (const t of TOWNS) { const dx = x - t.x, dz = z - t.z, R1 = t.r * 1.7; if (Math.abs(dx) > R1 || Math.abs(dz) > R1) continue; const d = Math.hypot(dx, dz); if (d < R1) h = lerp(h, t.h, sstep(R1, t.r * .6, d) * .8); }
  const rd = k !== undefined ? G.RIV[k] : riverAt(x, z);
  if (rd < 260) { const kv = sstep(240, 30, rd); h = lerp(h, Math.min(h, 2.2 + h * .25), kv * .8); const kc = 1 - sstep(0, 7, rd); if (kc > 0) h = lerp(h, -2.6, kc); }
  return h;
}

// bicubic terrain height from the grid plus fine noise
function cub(a, b, c, d, t) { return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
export function terrainH(x, z) {
  const fx = (x - x0) / CELL - .5, fz = (z - z0) / CELL - .5;
  let i = Math.floor(fx), j = Math.floor(fz); const u = fx - i, v = fz - j;
  i = clamp(i, 1, W - 3); j = clamp(j, 1, H - 3);
  const A = G.H, r = (jj) => { const k = jj * W + i; return cub(A[k - 1], A[k], A[k + 1], A[k + 2], u); };
  let h = cub(r(j - 1), r(j), r(j + 1), r(j + 2), v);
  if (h > .6) h += (vn(x / 21, z / 21) - .5) * .9 * sstep(.6, 3, h);
  return h;
}
export function province(x, z) {
  const [lo, la] = unproject(x, z);
  if (!inSL(x, z)) return (lo > -10.5 && la > 8.45) || la > 8.6 ? 'Guinea' : 'Liberia';
  if (lo < -12.95 && la < 8.62) return 'Western Area'; if (lo > -11.45) return 'Eastern Province'; if (la < 8.3) return 'Southern Province'; if (lo < -12.3) return 'North West Province'; return 'Northern Province';
}
export function nearestHood(x, z) {
  let best = null, bs = 1e9;
  for (const h of HOODS) { const d = Math.hypot(h.x - x, h.z - z) / h.r; if (d < bs) { bs = d; best = h; } }
  for (const t of TOWNS) { const d = Math.hypot(t.x - x, t.z - z) / (t.r * 1.2); if (d < bs) { bs = d; best = t; } }
  return { place: best, d: bs };
}
export const SL_RINGS = SLR, NB_RINGS = NBR;
