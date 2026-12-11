// Road network: real main roads (hand-placed in Freetown, Natural Earth highways elsewhere) plus generated town streets.
// Builds textured carriageways, gutters, kerbs, pavements, bridges, poles with wires, street lights and street-name signs.
import * as THREE from 'three';
import { PL } from './places.js';
import { GEO } from './geodata.js';
import { project, smoothLL, HOODS, TOWNS, LANDMARKS, seaAt, riverAt, urbanAt, terrainH, inSL, WORLD } from './geo.js';
import { TEX, streetSignTex } from './tex.js';
import { clamp, lerp, sstep, vn, Rng, SpatialHash, segT, h1 } from './util.js';

export const roads = [];
export const ZONES = [];
const RH = new SpatialHash(40);
const R = new Rng(777);
// kind: carriageway width, pavement width, gutters, texture, priority
export const KIND = {
  hw: { w: 8, sw: 0, gut: false, tex: 'hw', pri: 3, speed: 22 },
  main: { w: 8.5, sw: 2.4, gut: true, tex: 'hw', pri: 3, speed: 15 },
  beach: { w: 7.5, sw: 3, gut: false, tex: 'hw', pri: 3, speed: 14 },
  mountain: { w: 6.5, sw: 0, gut: false, tex: 'street', pri: 2, speed: 11 },
  street: { w: 6.6, sw: 1.8, gut: true, tex: 'street', pri: 2, speed: 9 },
  quiet: { w: 6, sw: 1.4, gut: true, tex: 'street', pri: 2, speed: 8 },
  lane: { w: 4.4, sw: 0, gut: false, tex: 'dirt', pri: 1, speed: 6 },
  dirt: { w: 6.5, sw: 0, gut: false, tex: 'dirt', pri: 1, speed: 12 },
  runway: { w: 45, sw: 0, gut: false, tex: 'runway', pri: 4, speed: 30 },
};
const CBD_NAMES = ['Lightfoot Boston Street', 'Charlotte Street', 'Gloucester Street', 'Rawdon Street', 'Garrison Street', 'Howe Street', 'Pultney Street', 'Sanders Street', 'East Street', 'Wilberforce Street', 'Walpole Street', 'Oxford Street', 'Liverpool Street', 'Bathurst Street', 'Trelawney Street', 'Percival Street', 'Krootown Road', 'Fort Street', 'Circular Road', 'Campbell Street', 'Patton Street', 'Berry Street', 'Independence Avenue', 'Water Street', 'Little East Street'];
const GEN_NAMES = ['Main Road', 'Mosque Road', 'Church Street', 'Market Street', 'School Road', 'Hospital Road', 'Station Road', 'Old Railway Line', 'Back Street', 'Fisher Lane', 'Coconut Lane', 'Mango Street', 'Palm Street', 'Lorry Park Road', 'Court Road', 'Wharf Road', 'Bombay Street', 'Police Barracks Road', 'Cemetery Road', 'Spring Street'];
const TOWN_NAMES = { Bo: ['Dambara Road', 'Tikonko Road', 'Bojon Street', 'Fenton Road', 'Mahei Boima Road'], Kenema: ['Hangha Road', 'Dama Road', 'Blama Road'], Makeni: ['Azzolini Highway', 'Teko Road'] };

// ---------- helpers ----------
function addRoad(pts, kind, name, opt = {}) {
  if (pts.length < 2) return null;
  const k = KIND[kind];
  const r = { id: roads.length, kind, name, w: opt.w || k.w, sw: opt.sw ?? k.sw, gut: opt.gut ?? k.gut, tex: k.tex, pri: k.pri, speed: k.speed, zone: opt.zone || null, x: [], z: [], y: [], s: [], br: [], jn: [], n: 0, len: 0 };
  // resample at fixed spacing
  const step = opt.step || (kind === 'hw' || kind === 'dirt' && !opt.zone ? 10 : 6);
  let acc = 0, px = pts[0][0], pz = pts[0][1]; r.x.push(px); r.z.push(pz);
  for (let i = 1; i < pts.length; i++) {
    let [qx, qz] = pts[i]; let d = Math.hypot(qx - px, qz - pz);
    while (acc + d >= step) { const t = (step - acc) / d; px = px + (qx - px) * t; pz = pz + (qz - pz) * t; r.x.push(px); r.z.push(pz); d = Math.hypot(qx - px, qz - pz); acc = 0; }
    acc += d; px = qx; pz = qz;
  }
  if (acc > step * .3) { r.x.push(pts[pts.length - 1][0]); r.z.push(pts[pts.length - 1][1]); }
  r.n = r.x.length; if (r.n < 2) return null;
  // heights: follow terrain, smoothed; bridges over water
  const raw = r.x.map((x, i) => terrainH(x, r.z[i]));
  r.br = raw.map((h, i) => h < .9 || riverAt(r.x[i], r.z[i]) < 4);
  let y = raw.map((h, i) => r.br[i] ? Math.max(h, 2.6) : h);
  const passes = kind === 'hw' || kind === 'main' || kind === 'beach' ? 6 : 3;
  for (let p = 0; p < passes; p++) { const ny = y.slice(); for (let i = 1; i < r.n - 1; i++) ny[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4; y = ny; }
  // keep the road above water and not buried
  for (let i = 0; i < r.n; i++) { y[i] = Math.max(y[i], r.br[i] ? 2.4 : raw[i] - .35, .9); }
  r.y = y.map(v => v + .06);
  r.s = [0]; for (let i = 1; i < r.n; i++) r.s.push(r.s[i - 1] + Math.hypot(r.x[i] - r.x[i - 1], r.z[i] - r.z[i - 1])); r.len = r.s[r.n - 1];
  r.jn = new Array(r.n).fill(false);
  roads.push(r);
  for (let i = 0; i < r.n - 1; i++) { const m = r.w / 2 + r.sw + 8; RH.addBox([r, i], Math.min(r.x[i], r.x[i + 1]) - m, Math.min(r.z[i], r.z[i + 1]) - m, Math.max(r.x[i], r.x[i + 1]) + m, Math.max(r.z[i], r.z[i + 1]) + m); }
  return r;
}
export function nearestRoad(x, z, filter) {
  const L = RH.at(x, z); if (!L) return null;
  let bd = 1e18, br = null, bi = 0, bt = 0;
  for (const [r, i] of L) {
    if (filter && !filter(r)) continue;
    const ax = r.x[i], az = r.z[i], dx = r.x[i + 1] - ax, dz = r.z[i + 1] - az, l = dx * dx + dz * dz;
    let t = l ? ((x - ax) * dx + (z - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
    if (d < bd || (Math.abs(d - bd) < .5 && r.pri > br.pri)) { bd = d; br = r; bi = i; bt = t; }
  }
  if (!br) return null;
  const dx = br.x[bi + 1] - br.x[bi], dz = br.z[bi + 1] - br.z[bi], l = Math.hypot(dx, dz) || 1;
  const side = ((x - br.x[bi]) * dz - (z - br.z[bi]) * dx) / l; // + = right of travel direction
  return { r: br, i: bi, t: bt, d: Math.sqrt(bd), side, y: lerp(br.y[bi], br.y[bi + 1], bt), bridge: br.br[bi] || br.br[bi + 1], tx: dx / l, tz: dz / l };
}
// ground height including the flattened corridor around roads (what the terrain mesh shows)
export function groundH(x, z) {
  const t = terrainH(x, z), q = nearestRoad(x, z); if (!q) return t;
  const r = q.r, half = r.w / 2 + r.sw + (r.gut ? .6 : 0) + .4;
  if (q.bridge && t < q.y - 1.5) return t;
  const ry = q.y - .14, k = sstep(half + 8, half, q.d);
  return k > 0 ? lerp(t, ry, k) : t;
}
// walkable/drivable surface height
export function surfaceH(x, z) {
  const q = nearestRoad(x, z), g = groundH(x, z);
  if (!q) return g;
  const r = q.r;
  if (q.d <= r.w / 2 + .05) return Math.max(q.y, g);
  if (r.sw > 0 && !r.jn[q.i]) { const a = r.w / 2 + (r.gut ? .6 : 0); if (q.d > a && q.d < a + r.sw + .25) return q.y + .18; if (r.gut && q.d > r.w / 2 && q.d <= a) return q.y - .35; }
  return g;
}
export function onRoad(x, z) { const q = nearestRoad(x, z); return q && q.d < q.r.w / 2 + .3 ? q : null; }
function slopeAt(x, z) { const e = 5; return Math.hypot(terrainH(x + e, z) - terrainH(x - e, z), terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e); }

// ---------- network ----------
function curated() {
  for (const [name, kind, ll] of PL.roads) {
    const pts = smoothLL(ll, .00035).map(p => project(p[0], p[1]));
    if (kind === 'beach') {
      // dual carriageway with a palm median
      const off = (sgn) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0] - dz / l * sgn * 6, p[1] + dx / l * sgn * 6]; });
      const a = addRoad(off(1), 'beach', name, { sw: 0 }), b = addRoad(off(-1).reverse(), 'beach', name, { sw: 3.5 }); if (a) a.median = true;
    } else addRoad(pts, kind, name, { step: 6 });
  }
  // Natural Earth highways outside Freetown (one duplicate of the Freetown–Waterloo road is skipped)
  GEO.roads.forEach((rd, idx) => {
    if (idx === 44) return;
    const ll = smoothLL(rd.p, .004); const pts = ll.map(p => project(p[0], p[1]));
    if (pts.filter(p => seaAt(p[0], p[1]) > -4).length > pts.length * .2) return;
    const a = pts[0], b = pts[pts.length - 1];
    const near = p => { let best = null, bd = 1e9; for (const t of TOWNS) { const d = Math.hypot(t.x - p[0], t.z - p[1]); if (d < bd) { bd = d; best = t; } } return bd < 450 ? best.name : null; };
    const na = near(a), nb = near(b), name = na && nb && na !== nb ? `${na}–${nb} Highway` : na || nb ? `${na || nb} Road` : 'Bush road';
    addRoad(pts, rd.paved ? 'hw' : 'dirt', name, { step: 10 });
  });
  // links that Natural Earth misses
  const LINKS = [['Bo–Kenema Highway', 'hw', [[-11.739, 7.964], [-11.60, 7.93], [-11.45, 7.90], [-11.30, 7.88], [-11.19, 7.877]]], ['Kenema–Kailahun Road', 'hw', [[-11.19, 7.877], [-11.06, 7.95], [-10.95, 7.995], [-10.82, 8.06], [-10.69, 8.10], [-10.62, 8.20], [-10.574, 8.279]]], ['Waterloo Link', 'hw', [[-13.0710, 8.3380], [-13.0588, 8.3339]]], ['Lungi Road', 'main', [[-13.205, 8.650], [-13.2114, 8.6597]]], ['Airport Road', 'main', [[-13.205, 8.650], [-13.198, 8.630], [-13.19, 8.62]]], ['Bumbuna Road', 'dirt', [[-12.044, 8.886], [-11.90, 8.98], [-11.80, 9.03], [-11.74, 9.04]]], ['Bintumani Trail', 'dirt', [[-10.971, 8.644], [-11.03, 8.85], [-11.08, 9.05], [-11.12, 9.16]]], ['Tiwai Road', 'dirt', [[-11.739, 7.964], [-11.55, 7.75], [-11.40, 7.60], [-11.34, 7.535]]]];
  for (const [name, kind, ll] of LINKS) addRoad(smoothLL(ll, .003).map(p => project(p[0], p[1])), kind, name, { step: kind === 'main' ? 6 : 10 });
  // Lungi runway (real heading about 123 degrees)
  const ap = LANDMARKS.find(l => l.type === 'airport'), ang = (123 - 90) * Math.PI / 180, L = 1100;
  addRoad([[ap.x - Math.cos(ang) * L / 2, ap.z - Math.sin(ang) * L / 2], [ap.x + Math.cos(ang) * L / 2, ap.z + Math.sin(ang) * L / 2]], 'runway', 'Lungi Runway', { step: 12 });
}
const SPACING = { cbd: 50, mixed: 54, informal: 30, resid: 70, beach: 66, suburb: 62, village: 78, port: 72, campus: 80, town: 56 };
function streets() {
  for (const h of HOODS) ZONES.push({ ...h, R: h.r * 1.6 });
  for (const t of TOWNS) ZONES.push({ ...t, R: t.r });
  const owner = (x, z) => { let best = null, bs = 1; for (const zn of ZONES) { const dx = x - zn.x, dz = z - zn.z; if (Math.abs(dx) > zn.R || Math.abs(dz) > zn.R) continue; const s = Math.hypot(dx, dz) / zn.R; if (s < bs) { bs = s; best = zn; } } return best; };
  const mains = roads.slice();
  for (const zn of ZONES) {
    // orientation from the nearest main road
    let ang = h1(zn.name.length * 97) * Math.PI, bd = 1e9;
    for (const r of mains) { if (r.kind === 'runway') continue; for (let i = 0; i < r.n - 1; i += 2) { const d = Math.hypot(r.x[i] - zn.x, r.z[i] - zn.z); if (d < bd) { bd = d; ang = Math.atan2(r.z[i + 1] - r.z[i], r.x[i + 1] - r.x[i]); } } }
    const sp = SPACING[zn.zone] || 60, K = Math.ceil(zn.R / sp), names = zn.zone === 'cbd' ? CBD_NAMES : TOWN_NAMES[zn.name] || GEN_NAMES;
    const wob = zn.zone === 'informal' ? 6 : zn.zone === 'village' ? 9 : 2.5, maxSlope = zn.zone === 'informal' ? .42 : zn.zone === 'resid' ? .34 : .28;
    let nameI = 0;
    for (const a of [ang, ang + Math.PI / 2]) {
      const tx = Math.cos(a), tz = Math.sin(a), nx = -tz, nz = tx;
      for (let k = -K; k <= K; k++) {
        const off = k * sp + R.r(-4, 4); let run = [];
        const flush = () => {
          if (run.length >= 5) {
            const center = Math.hypot(run[run.length >> 1][0] - zn.x, run[run.length >> 1][1] - zn.z) / zn.R;
            let kind = zn.zone === 'cbd' || zn.zone === 'port' ? 'street' : zn.zone === 'mixed' ? (center < .7 ? 'street' : 'quiet') : zn.zone === 'informal' || zn.zone === 'village' ? 'lane' : zn.zone === 'town' ? (center < .45 ? 'street' : 'dirt') : (R.chance(.25) ? 'lane' : 'quiet');
            const nm = zn.zone === 'cbd' || zn.kind === 'town' && TOWN_NAMES[zn.name] ? names[nameI++ % names.length] : (R.chance(.35) ? `${zn.name} ${R.pick(['Road', 'Street', 'Lane'])}` : names[(nameI++ + zn.name.length) % names.length]);
            addRoad(run, kind, nm, { zone: zn, step: kind === 'lane' ? 7 : 6 });
          }
          run = [];
        };
        for (let s = -zn.R; s <= zn.R; s += 8) {
          let x = zn.x + nx * off + tx * s, z = zn.z + nz * off + tz * s;
          const w = (vn(x / 60, z / 60) - .5) * wob; x += nx * w; z += nz * w;
          let ok = owner(x, z) === zn && seaAt(x, z) < -6 && riverAt(x, z) > 10 && inSL(x, z) && (zn.kind === 'town' || urbanAt(x, z) > .12) && slopeAt(x, z) < maxSlope;
          if (ok) { const q = nearestRoad(x, z, r => r.pri >= 3 || r.kind === 'runway'); if (q && q.d < (q.r.kind === 'runway' ? 40 : 13)) { const dot = Math.abs(q.tx * tx + q.tz * tz); if (dot > .9 || q.r.kind === 'runway') ok = false; } }
          if (ok) run.push([x, z]); else flush();
        }
        flush();
      }
    }
  }
}
function markJunctions() {
  for (const r of roads) for (let i = 0; i < r.n; i++) {
    const L = RH.at(r.x[i], r.z[i]); if (!L) continue;
    for (const [o, j] of L) { if (o === r) continue; const t = segT(r.x[i], r.z[i], o.x[j], o.z[j], o.x[j + 1], o.z[j + 1]), ex = o.x[j] + (o.x[j + 1] - o.x[j]) * t - r.x[i], ez = o.z[j] + (o.z[j + 1] - o.z[j]) * t - r.z[i]; if (Math.hypot(ex, ez) < o.w / 2 + r.sw + (r.gut ? .6 : 0) + 2.5) { r.jn[i] = true; break; } }
  }
}
export function buildNetwork() { curated(); streets(); markJunctions(); }

// ---------- meshes ----------
const CHK = 512;
const ck = (x, z) => Math.floor((x - WORLD.x0) / CHK) * 1000 + Math.floor((z - WORLD.z0) / CHK);
class Buf { constructor() { this.p = []; this.n = []; this.u = []; this.i = []; } v(x, y, z, nx, ny, nz, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); return this.p.length / 3 - 1; } quad(a, b, c, d) { this.i.push(a, b, c, b, d, c); } geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }
export const roadMeshes = [];
export function buildRoadMeshes(scene) {
  const mats = {
    hw: new THREE.MeshStandardMaterial({ map: TEX.roadHW, roughness: .88 }), street: new THREE.MeshStandardMaterial({ map: TEX.roadStreet, roughness: .9 }),
    dirt: new THREE.MeshStandardMaterial({ map: TEX.roadDirt, roughness: 1 }), runway: new THREE.MeshStandardMaterial({ map: TEX.runway, roughness: .85 }),
    walk: new THREE.MeshStandardMaterial({ map: TEX.sidewalk, roughness: .95 }), gutter: new THREE.MeshStandardMaterial({ map: TEX.gutter, roughness: .8 }),
    kerb: new THREE.MeshStandardMaterial({ color: 0x9d988e, roughness: .9 }), side: new THREE.MeshStandardMaterial({ color: 0x6e5a48, roughness: 1 }),
  };
  for (const m of Object.values(mats)) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; m.side = THREE.DoubleSide; }
  const chunks = new Map(); const get = (k, m) => { let c = chunks.get(k); if (!c) { c = {}; chunks.set(k, c); } return c[m] || (c[m] = new Buf()); };
  for (const r of roads) {
    const bias = r.pri * .025 + (r.id % 4) * .006;
    const sAlong = r.kind === 'runway' ? 40 : 16;
    for (let i = 0; i < r.n - 1; i++) {
      const k = ck(r.x[i], r.z[i]);
      const P = (j) => { const a = Math.max(0, j - 1), b = Math.min(r.n - 1, j + 1); let tx = r.x[b] - r.x[a], tz = r.z[b] - r.z[a]; const l = Math.hypot(tx, tz) || 1; return { x: r.x[j], z: r.z[j], y: r.y[j] + bias, nx: -tz / l, nz: tx / l, s: r.s[j] }; };
      const A = P(i), B = P(i + 1), hw = r.w / 2;
      // carriageway
      const cb = get(k, r.tex); const a0 = cb.v(A.x + A.nx * hw, A.y, A.z + A.nz * hw, 0, 1, 0, 0, A.s / sAlong), a1 = cb.v(A.x - A.nx * hw, A.y, A.z - A.nz * hw, 0, 1, 0, 1, A.s / sAlong), b0 = cb.v(B.x + B.nx * hw, B.y, B.z + B.nz * hw, 0, 1, 0, 0, B.s / sAlong), b1 = cb.v(B.x - B.nx * hw, B.y, B.z - B.nz * hw, 0, 1, 0, 1, B.s / sAlong); cb.quad(a1, a0, b1, b0);
      const bridge = r.br[i] || r.br[i + 1];
      for (const sg of [1, -1]) {
        let off = hw;
        const strip = (mat, w0, w1, dy0, dy1, uScale) => {
          const bb = get(k, mat), p0 = [A.x + A.nx * sg * w0, A.y + dy0, A.z + A.nz * sg * w0], p1 = [A.x + A.nx * sg * w1, A.y + dy1, A.z + A.nz * sg * w1], p2 = [B.x + B.nx * sg * w0, B.y + dy0, B.z + B.nz * sg * w0], p3 = [B.x + B.nx * sg * w1, B.y + dy1, B.z + B.nz * sg * w1];
          const [ta, tb, tc] = sg > 0 ? [p0, p1, p2] : [p1, p0, p3];
          const e1 = [tb[0] - ta[0], tb[1] - ta[1], tb[2] - ta[2]], e2 = [tc[0] - ta[0], tc[1] - ta[1], tc[2] - ta[2]];
          let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          const q0 = bb.v(...p0, nx, ny, nz, w0 * uScale, A.s / 2), q1 = bb.v(...p1, nx, ny, nz, w1 * uScale, A.s / 2), q2 = bb.v(...p2, nx, ny, nz, w0 * uScale, B.s / 2), q3 = bb.v(...p3, nx, ny, nz, w1 * uScale, B.s / 2);
          if (sg > 0) bb.quad(q0, q1, q2, q3); else bb.quad(q1, q0, q3, q2);
        };
                const pave = r.sw > 0 && !(r.jn[i] || r.jn[i + 1]) && !bridge;
        if (pave) {
          if (r.gut) { strip('gutter', off, off, 0, -.42, 1); strip('gutter', off, off + .6, -.42, -.42, 1.6); strip('kerb', off + .6, off + .6, -.42, .2, 1); off += .6; }
          else { strip('kerb', off, off, 0, .2, 1); }
          strip('kerb', off, off + .22, .2, .2, 1); off += .22;
          strip('walk', off, off + r.sw, .2, .2, .5); off += r.sw;
          strip('side', off, off + .1, .2, -.9, 1);
        } else if (!bridge) {
          strip('side', off, off + 1.2, 0, -.9, 1);
        } else {
          strip('kerb', off, off + .3, .5, .5, 1); strip('kerb', off, off, 0, .5, 1); strip('kerb', off + .3, off + .3, .5, -1.4, 1); strip('kerb', off - .1, off + .3, -1.4, -1.4, 1);
        }
      }
      if (bridge) { const bb = get(k, 'side'); const q0 = bb.v(A.x + A.nx * (hw + .3), A.y - 1.4, A.z + A.nz * (hw + .3), 0, 1, 0, 0, 0), q1 = bb.v(A.x - A.nx * (hw + .3), A.y - 1.4, A.z - A.nz * (hw + .3), 0, 1, 0, 1, 0), q2 = bb.v(B.x + B.nx * (hw + .3), B.y - 1.4, B.z + B.nz * (hw + .3), 0, 1, 0, 0, 1), q3 = bb.v(B.x - B.nx * (hw + .3), B.y - 1.4, B.z - B.nz * (hw + .3), 0, 1, 0, 1, 1); bb.quad(q1, q0, q3, q2); }
    }
  }
  for (const [, c] of chunks) for (const [m, b] of Object.entries(c)) { if (!b.i.length) continue; const mesh = new THREE.Mesh(b.geo(), mats[m]); mesh.receiveShadow = true; mesh.userData.cull = true; scene.add(mesh); roadMeshes.push(mesh); }
  buildFurniture(scene);
}

// ---------- street furniture ----------
export const poles = []; // collision circles
function buildFurniture(scene) {
  const poleGeo = new THREE.CylinderGeometry(.11, .15, 9, 6).translate(0, 4.5, 0), armGeo = new THREE.BoxGeometry(1.8, .1, .1).translate(0, 8.4, 0);
  const lampGeo = new THREE.CylinderGeometry(.08, .08, 6.5, 6).translate(0, 3.25, 0), headGeo = new THREE.BoxGeometry(.5, .14, 1.2).translate(0, 6.55, .6);
  const woodM = new THREE.MeshStandardMaterial({ color: 0x5a4432, roughness: .95 }), metalM = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: .5, metalness: .7 });
  const lampM = new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffd28a, emissiveIntensity: 0, roughness: .4 });
  const P = [], A = [], LP = [], LH = [], wires = [], signs = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const place = (list, x, y, z, rotY) => { q.setFromAxisAngle(up, rotY); list.push(m4.clone().compose(new THREE.Vector3(x, y, z), q, one)); };
  for (const r of roads) {
    const urban = r.zone ? true : urbanAt(r.x[r.n >> 1], r.z[r.n >> 1]) > .3;
    const lights = r.kind === 'main' || r.kind === 'beach' || r.kind === 'street' || r.kind === 'quiet';
    const polesOn = urban && (r.kind === 'street' || r.kind === 'main' || r.kind === 'quiet' || r.kind === 'lane' || r.kind === 'dirt' && r.zone) || r.kind === 'hw' && urbanAt(r.x[0], r.z[0]) > .2;
    const sideSg = r.id % 2 ? 1 : -1; let prev = null;
    for (let s = 12, i = 0; s < r.len - 6; s += lights ? 38 : 34) {
      while (i < r.n - 2 && r.s[i + 1] < s) i++;
      const t = (s - r.s[i]) / (r.s[i + 1] - r.s[i] || 1), x = lerp(r.x[i], r.x[i + 1], t), z = lerp(r.z[i], r.z[i + 1], t), dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      if (r.jn[i] || r.br[i]) { prev = null; continue; }
      const off = r.w / 2 + (r.gut ? .6 : 0) + (r.sw ? Math.min(r.sw - .3, .6) + .22 : .9);
      if (polesOn) {
        const px = x + nx * sideSg * off, pz = z + nz * sideSg * off, py = surfaceH(px, pz) - .1, rot = Math.atan2(dx, dz);
        place(P, px, py, pz, rot); place(A, px, py, pz, rot + Math.PI / 2); poles.push({ x: px, z: pz, r: .25 });
        if (prev) for (const w of [-.8, 0, .8]) wires.push([prev.x + Math.cos(prev.rot) * w, prev.y + 8.4, prev.z - Math.sin(prev.rot) * w, px + Math.cos(rot) * w, py + 8.4, pz - Math.sin(rot) * w]);
        prev = { x: px, y: py, z: pz, rot };
      }
      if (lights) { const sg = -sideSg, lx = x + nx * sg * off, lz = z + nz * sg * off, ly = surfaceH(lx, lz) - .05, rot = Math.atan2(nx * -sg, nz * -sg); place(LP, lx, ly, lz, 0); place(LH, lx, ly, lz, rot); poles.push({ x: lx, z: lz, r: .2 }); }
    }
    // street-name signs at both ends of named streets in towns
    if (r.zone && r.len > 60 || (r.kind === 'main' || r.kind === 'beach')) for (const end of [0, 1]) {
      const i = end ? r.n - 2 : 1; if (signs.length > 420) break;
      const dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, off = r.w / 2 + (r.gut ? .6 : 0) + 1.1, x = r.x[i] + nx * off, z = r.z[i] + nz * off;
      signs.push({ x, z, y: surfaceH(x, z), rot: Math.atan2(dx, dz), name: r.name });
    }
  }
  const inst = (geo, mat, list, cast = true) => { if (!list.length) return null; const byChunk = new Map(); for (const m of list) { const k = ck(m.elements[12], m.elements[14]); (byChunk.get(k) || byChunk.set(k, []).get(k)).push(m); } for (const [, arr] of byChunk) { const im = new THREE.InstancedMesh(geo, mat, arr.length); arr.forEach((m, j) => im.setMatrixAt(j, m)); im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.cull = true; scene.add(im); roadMeshes.push(im); } };
  inst(poleGeo, woodM, P); inst(armGeo, woodM, A, false); inst(lampGeo, metalM, LP); inst(headGeo, lampM, LH, false);
  STREETLAMP_MAT.m = lampM;
  // wires (sagging)
  if (wires.length) {
    const byChunk = new Map();
    for (const w of wires) { const k = ck(w[0], w[2]); (byChunk.get(k) || byChunk.set(k, []).get(k)).push(w); }
    const wm = new THREE.LineBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: .75 });
    for (const [, arr] of byChunk) { const p = []; for (const [x0, y0, z0, x1, y1, z1] of arr) { const N = 6; for (let s = 0; s < N; s++) { const t0 = s / N, t1 = (s + 1) / N, sag = t => Math.sin(t * Math.PI) * .7; p.push(lerp(x0, x1, t0), lerp(y0, y1, t0) - sag(t0), lerp(z0, z1, t0), lerp(x0, x1, t1), lerp(y0, y1, t1) - sag(t1), lerp(z0, z1, t1)); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeBoundingSphere(); const L = new THREE.LineSegments(g, wm); L.userData.cull = true; scene.add(L); roadMeshes.push(L); }
  }
  // overhead street-name signs
  const postM = new THREE.MeshStandardMaterial({ color: 0x9a9fa4, metalness: .6, roughness: .5 }), postG = new THREE.CylinderGeometry(.05, .05, 2.8, 6).translate(0, 1.4, 0), boardG = new THREE.PlaneGeometry(1.9, .36);
  for (const s of signs) {
    const g = new THREE.Group(); const post = new THREE.Mesh(postG, postM); g.add(post);
    const mat = new THREE.MeshStandardMaterial({ map: streetSignTex(s.name), roughness: .6, side: THREE.DoubleSide }); const b = new THREE.Mesh(boardG, mat); b.position.set(0, 2.75, 0); b.rotation.y = Math.PI / 2; g.add(b);
    g.position.set(s.x, s.y, s.z); g.rotation.y = s.rot; g.userData.cull = true; scene.add(g); roadMeshes.push(g); poles.push({ x: s.x, z: s.z, r: .12 });
    const overhead = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.8, .16, .16), postM);
    arm.position.set(0, 5.2, 0); overhead.add(arm);
    const plate = new THREE.Mesh(boardG, mat);
    plate.position.set(0, 5.42, 0); plate.rotation.y = Math.PI / 2; overhead.add(plate);
    const plate2 = plate.clone(); plate2.rotation.y = -Math.PI / 2; overhead.add(plate2);
    overhead.position.set(s.x, s.y, s.z); overhead.rotation.y = s.rot; overhead.userData.cull = true;
    scene.add(overhead); roadMeshes.push(overhead);
  }
  // light pools under street lamps (visible at night)
  if (LH.length) {
    const pg = new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), pm = new THREE.MeshBasicMaterial({ map: TEX.pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 });
    const list = LH.map(m => { const p = new THREE.Vector3().setFromMatrixPosition(m); return new THREE.Matrix4().makeTranslation(p.x, p.y + .25, p.z); });
    STREETLAMP_MAT.pool = pm; inst(pg, pm, list, false);
  }
  STREETLAMP_MAT.count = LH.length;
}
export const STREETLAMP_MAT = { m: null, pool: null, count: 0 };
export function setNight(k) { if (STREETLAMP_MAT.m) STREETLAMP_MAT.m.emissiveIntensity = k * 6; if (STREETLAMP_MAT.pool) STREETLAMP_MAT.pool.opacity = k * .55; }

// random point on a pavement or lane near a position (for spawning people)
export function randomStreetSpot(x, z, rmin, rmax, rng = R) {
  for (let a = 0; a < 25; a++) {
    const ang = rng.r(0, Math.PI * 2), d = rng.r(rmin, rmax), px = x + Math.cos(ang) * d, pz = z + Math.sin(ang) * d;
    const q = nearestRoad(px, pz); if (!q || q.d > 30) continue; const r = q.r; if (r.kind === 'hw' && !r.zone && urbanAt(px, pz) < .2) continue; if (r.kind === 'runway') continue;
    const side = rng.chance(.5) ? 1 : -1, off = r.w / 2 + (r.gut ? .6 : 0) + (r.sw ? .22 + r.sw * .5 : 1.2);
    const nx = -q.tz, nz = q.tx, sx = lerp(r.x[q.i], r.x[q.i + 1], q.t) + nx * side * off, sz = lerp(r.z[q.i], r.z[q.i + 1], q.t) + nz * side * off;
    if (r.jn[q.i]) continue;
    return { x: sx, z: sz, r, i: q.i, side, off };
  }
  return null;
}
