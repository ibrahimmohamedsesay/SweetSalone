// Buildings: Salone house styles placed along every street, painted facades, zinc roofs, compound walls,
// water tanks, shop signs, market stalls, mosques, churches and Freetown landmarks.
import * as THREE from 'three';
import { TEX, SHOP_NAMES, BILLBOARDS, textTex } from './tex.js';
import { roads, nearestRoad, groundH, ZONES } from './roads.js?v=4';
import { seaAt, riverAt, inSL, urbanAt, HOODS, TOWNS, LANDMARKS, WORLD } from './geo.js';
import { clamp, lerp, Rng, SpatialHash, h1 } from './util.js';

export const REJ = {};
const rej = (z, k) => { const o = REJ[z] || (REJ[z] = {}); o[k] = (o[k] || 0) + 1; };
export const solids = new SpatialHash(24);   // collision rectangles {x,z,hw,hd,c,s}
export const buildings = [];
export const stalls = [];                    // market stall spots (vendors stand here)
export const musicSpots = [];                // bars and shops playing music
const R = new Rng(2024);
const S = { plaster: 0, louvre: 1, block: 2, board: 3, zinc: 4, shop: 5, stone: 6, glass: 7 };
const PAINT = ['#f3e7c9', '#f6d06f', '#9fd3d9', '#f4a8a0', '#bfe3a8', '#ffffff', '#e8c39e', '#a9c8ee', '#f7b267', '#d8e8c0', '#f2a65a', '#c9b6e4', '#7fc8a9', '#f9e79f', '#e6b0aa'];
const STRONG = ['#1f6fb2', '#2e8b57', '#c0392b', '#f1c40f', '#8e44ad', '#e67e22', '#16a085'];
const ROOF_TINT = ['#b03a2e', '#1f618d', '#239b56', '#7d3c98', '#cfcfcf'];

const ZP = {
  cbd: { fl: [2, 6], w: [8, 15], d: [10, 15], set: [0, .4], st: [['shop', .42], ['plaster', .2], ['louvre', .14], ['stone', .12], ['glass', .07], ['block', .05]], roof: 'flat', fill: .95, sign: .6 },
  mixed: { fl: [1, 3], w: [7, 12], d: [8, 12], set: [.3, 2], st: [['plaster', .33], ['louvre', .2], ['block', .17], ['shop', .18], ['board', .12]], roof: 'mixed', fill: .9, sign: .3 },
  informal: { fl: [1, 2], w: [4, 6.5], d: [4, 6], set: [.2, 1.2], st: [['zinc', .5], ['block', .3], ['plaster', .2]], roof: 'lean', fill: .97, sign: .06 },
  resid: { fl: [1, 2], w: [10, 15], d: [9, 13], set: [5, 8], st: [['plaster', .5], ['louvre', .28], ['board', .22]], roof: 'hip', fill: .75, sign: 0, wall: true },
  beach: { fl: [1, 5], w: [9, 16], d: [9, 14], set: [2, 5], st: [['plaster', .5], ['glass', .2], ['louvre', .3]], roof: 'mixed', fill: .7, sign: .3 },
  suburb: { fl: [1, 2], w: [8, 12], d: [8, 11], set: [3, 6], st: [['plaster', .45], ['block', .35], ['louvre', .2]], roof: 'gable', fill: .78, sign: .1, wall: .35 },
  village: { fl: [1, 1], w: [6, 9], d: [6, 8], set: [3, 8], st: [['plaster', .35], ['block', .3], ['board', .2], ['zinc', .15]], roof: 'village', fill: .7, sign: .05 },
  port: { fl: [1, 2], w: [18, 30], d: [14, 24], set: [3, 8], st: [['zinc', .6], ['block', .4]], roof: 'gable', fill: .8, sign: 0 },
  campus: { fl: [2, 3], w: [16, 30], d: [10, 14], set: [6, 10], st: [['plaster', .7], ['louvre', .3]], roof: 'hip', fill: .6, sign: 0 },
  town: { fl: [1, 2], w: [7, 12], d: [7, 11], set: [.5, 4], st: [['plaster', .4], ['block', .25], ['shop', .2], ['board', .15]], roof: 'gable', fill: .85, sign: .25 },
};
const pickW = (list) => { let t = 0; for (const [, w] of list) t += w; let r = R.next() * t; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };

export function addSolid(o) { const r = Math.hypot(o.hw, o.hd); solids.addBox(o, o.x - r, o.z - r, o.x + r, o.z + r); }
export function hitsSolid(x, z, rad) {
  const L = solids.near(x, z, rad + 2);
  for (const o of L) { const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; if (Math.abs(lx) < o.hw + rad && Math.abs(lz) < o.hd + rad) return true; }
  return false;
}
// push a circle out of solids; returns {x,z,hit}
export function resolveSolids(x, z, r) {
  let hit = false;
  for (let pass = 0; pass < 2; pass++) {
    const L = solids.near(x, z, r + 1);
    for (const o of L) {
      const dx = x - o.x, dz = z - o.z; let lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; const px = o.hw + r - Math.abs(lx), pz = o.hd + r - Math.abs(lz);
      if (px > 0 && pz > 0) { hit = true; if (px < pz) lx = Math.sign(lx || 1) * (o.hw + r); else lz = Math.sign(lz || 1) * (o.hd + r); x = o.x + lx * o.c + lz * o.s; z = o.z - lx * o.s + lz * o.c; }
    }
  }
  return { x, z, hit };
}
function footprintFree(x, z, hw, hd, c, s, pad) {
  // corners and centre clear of roads and other solids
  const pts = [[0, 0], [hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd], [hw, 0], [-hw, 0], [0, hd], [0, -hd]];
  for (const [a, b] of pts) {
    const px = x + a * c + b * s, pz = z - a * s + b * c, q = nearestRoad(px, pz);
    if (q && q.d < q.r.w / 2 + q.r.sw + (q.r.gut ? .6 : 0) + Math.min(pad, .3)) return 'road';
    if (seaAt(px, pz) > -3 || riverAt(px, pz) < 8) return 'water';
  }
  const L = solids.near(x, z, Math.hypot(hw, hd) + 1);
  for (const o of L) { // separating-axis test on oriented rectangles (approximate with circles first)
    const dx = x - o.x, dz = z - o.z; if (Math.hypot(dx, dz) > Math.hypot(hw, hd) + Math.hypot(o.hw, o.hd) + pad) continue;
    if (rectsOverlap({ x, z, hw: hw + pad * .5, hd: hd + pad * .5, c, s }, o)) return 'solid';
  }
  return true;
}
function rectsOverlap(a, b) {
  const axes = [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]], ca = rectCorners(a), cb = rectCorners(b);
  for (const [ax, az] of axes) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, z] of ca) { const p = x * ax + z * az; a0 = Math.min(a0, p); a1 = Math.max(a1, p); } for (const [x, z] of cb) { const p = x * ax + z * az; b0 = Math.min(b0, p); b1 = Math.max(b1, p); } if (a1 < b0 || b1 < a0) return false; }
  return true;
}
function rectCorners(o) { return [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => [o.x + a * o.hw * o.c + b * o.hd * o.s, o.z - a * o.hw * o.s + b * o.hd * o.c]); }

function zoneOf(r, x, z) {
  if (r.zone) return r.zone;
  let best = null, bs = 1; for (const zn of ZONES) { const s = Math.hypot(zn.x - x, zn.z - z) / zn.R; if (s < bs) { bs = s; best = zn; } } return best;
}

// ---------- placement ----------
function placeAlongRoads() {
  for (const r of roads) {
    if (r.kind === 'runway' || r.kind === 'hw' && !r.zone && urbanAt(r.x[r.n >> 1], r.z[r.n >> 1]) < .25 && R.chance(.7)) continue;
    let s = R.r(2, 8);
    while (s < r.len - 4) {
      let i = 0; { let lo = 0, hi = r.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.s[m] < s) lo = m; else hi = m; } i = lo; }
      const t = (s - r.s[i]) / ((r.s[i + 1] - r.s[i]) || 1), x = lerp(r.x[i], r.x[i + 1], t), z = lerp(r.z[i], r.z[i + 1], t);
      const zn = zoneOf(r, x, z), zt = zn ? (zn.kind === 'town' ? 'town' : zn.zone) : null;
      if (!zt || (!r.zone && urbanAt(x, z) < .2)) { s += 25; continue; }
      const P = ZP[zt] || ZP.mixed;
      const w = R.r(P.w[0], P.w[1]);
      for (const side of [-1, 1]) {
        if (!R.chance(P.fill)) continue;
        const d = R.r(P.d[0], P.d[1]), tx = (r.x[i + 1] - r.x[i]), tz = (r.z[i + 1] - r.z[i]), tl = Math.hypot(tx, tz) || 1, nx = -tz / tl * side, nz = tx / tl * side;
        const edge = r.w / 2 + (r.gut ? .6 : 0) + r.sw + .25, set = R.r(P.set[0], P.set[1]) + (P.wall === true ? 0 : 0);
        const off = edge + .45 + set + d / 2, bx = x + nx * off, bz = z + nz * off;
        const th = Math.atan2(-nx, -nz), c = Math.cos(th), sn = Math.sin(th);
        if (!inSL(bx, bz)) { rej(zt, 'sl'); continue; }
        const ff = footprintFree(bx, bz, w / 2, d / 2, c, sn, zt === 'informal' ? .25 : .6); if (ff !== true) { rej(zt, ff || 'ff'); continue; }
        makeBuilding(bx, bz, th, w, d, zt, P, r.kind === 'main' || r.kind === 'beach' || r.kind === 'hw');
      }
      s += w + (zt === 'resid' ? R.r(6, 14) : zt === 'informal' ? R.r(.6, 2) : R.r(1, 4));
    }
  }
  // dense back-lot fill in informal settlements, villages and busy areas
  for (const zn of ZONES) {
    const zt = zn.kind === 'town' ? 'town' : zn.zone; if (!['informal', 'mixed', 'village', 'town', 'suburb'].includes(zt)) continue;
    const P = ZP[zt], tries = Math.round((zn.R * zn.R) / (zt === 'informal' ? 70 : zt === 'mixed' ? 260 : 520));
    for (let k = 0; k < tries; k++) {
      const a = R.r(0, Math.PI * 2), rr = Math.sqrt(R.next()) * zn.R * .9, x = zn.x + Math.cos(a) * rr, z = zn.z + Math.sin(a) * rr;
      if (urbanAt(x, z) < .3 && zn.kind !== 'town') continue;
      const q = nearestRoad(x, z); if (!q || q.d > 70) continue;
      const th = Math.atan2(q.tx, q.tz) + (R.chance(.5) ? 0 : Math.PI / 2) + R.r(-.15, .15), c = Math.cos(th), sn = Math.sin(th);
      const w = zt === 'informal' ? R.r(3.5, 6) : R.r(P.w[0], P.w[1]) * .8, d = zt === 'informal' ? R.r(3.5, 5.5) : R.r(P.d[0], P.d[1]) * .8;
      if (!inSL(x, z) || true !== footprintFree(x, z, w / 2, d / 2, c, sn, zt === 'informal' ? .3 : 1)) continue;
      makeBuilding(x, z, th, w, d, zt, { ...P, sign: 0, fl: [1, zt === 'mixed' ? 2 : 1] }, false);
    }
  }
}
const B = { walls: [], roofs: { gable: [], hip: [], lean: [], cone: [] }, round: [], cwalls: [], gates: [], tanks: [], acs: [], signs: [], posts: [], dishes: [], rebar: [] };
function makeBuilding(x, z, th, w, d, zt, P, onMain) {
  let style = pickW(P.st);
  const floors = clamp(Math.round(lerp(P.fl[0], P.fl[1], Math.pow(R.next(), zt === 'cbd' ? .8 : 1.6))), 1, 8);
  const unfinished = (zt === 'suburb' || zt === 'mixed' || zt === 'town') && R.chance(.07);
  if (unfinished) style = 'block';
  const flH = 3.05, hgt = floors * flH + (floors > 1 ? .4 : .25);
  const c = Math.cos(th), sn = Math.sin(th);
  let gmin = 1e9, gmax = -1e9; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 0]]) { const g = groundH(x + a * w / 2 * c + b * d / 2 * sn, z - a * w / 2 * sn + b * d / 2 * c); gmin = Math.min(gmin, g); gmax = Math.max(gmax, g); }
  if (gmax - gmin > (zt === 'informal' || zt === 'resid' ? 6 : 4.2)) { rej(zt, 'slope'); return; }
  const base = gmin - .5, wallH = gmax - base + hgt;
  const paintable = ['plaster', 'louvre', 'board', 'shop'].includes(style);
  const tint = paintable ? (R.chance(.18) ? R.pick(STRONG) : R.pick(PAINT)) : '#ffffff';
  const shopAll = style === 'shop' || (onMain && zt !== 'resid' && R.chance(.35) && floors <= 2 && style !== 'board');
  const seed = R.next() * 100;
  B.walls.push({ x, y: base, z, th, sx: w, sy: wallH, sz: d, style: S[style], tint, seed, flags: shopAll ? 1 : 0, gfl: gmax - base });
  const b = { x, z, th, w, d, base, top: base + wallH, floors, style, zt, gy: gmax, shop: shopAll };
  buildings.push(b); addSolid({ x, z, hw: w / 2, hd: d / 2, c, s: sn });
  // roof
  let rt = P.roof;
  if (rt === 'mixed') rt = floors > 1 && R.chance(.6) ? 'flat' : R.chance(.5) ? 'gable' : 'hip';
  if (rt === 'village') rt = R.chance(.35) ? 'thatch' : 'gable';
  if (floors >= 3 && zt !== 'campus') rt = 'flat';
  if (unfinished) rt = 'flat';
  const top = base + wallH;
  if (rt === 'flat') {
    if (unfinished) { for (const [a, bb] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [0, -1]]) B.rebar.push([x + a * (w / 2 - .2) * c + bb * (d / 2 - .2) * sn, top, z - a * (w / 2 - .2) * sn + bb * (d / 2 - .2) * c]); }
    else {
      if (R.chance(.6)) B.tanks.push({ x: x + R.r(-w / 4, w / 4) * c, y: top, z: z - R.r(-w / 4, w / 4) * sn, s: R.r(.8, 1.15) });
      if (R.chance(.35)) B.dishes.push({ x: x + (w / 2 - .8) * c, y: top, z: z - (w / 2 - .8) * sn, th });
    }
  } else if (rt === 'thatch') { B.roofs.gable.push({ x, y: top, z, th, sx: w + 1.2, sy: Math.max(2.4, d * .45), sz: d + 1.2, cell: 3, tint: '#ffffff' }); }
  else {
    const kind = rt === 'lean' ? 'lean' : rt === 'hip' ? 'hip' : 'gable';
    const painted = zt === 'resid' || zt === 'campus' ? R.chance(.75) : R.chance(.18);
    const cell = painted ? 2 : (zt === 'informal' || zt === 'village' || R.chance(.55)) ? 1 : 0;
    const pitch = kind === 'lean' ? R.r(.5, .9) : R.r(1.2, Math.min(2.6, d * .32));
    B.roofs[kind].push({ x, y: top, z, th, sx: w + .8, sy: pitch, sz: d + .8, cell, tint: painted ? R.pick(ROOF_TINT) : '#ffffff' });
  }
  // shop sign above the door on the street side
  if (R.chance(P.sign) || (shopAll && R.chance(.7))) {
    const fx = x + sn * (d / 2 + .08), fz = z + c * (d / 2 + .08);
    B.signs.push({ x: fx, y: base + (gmax - base) + Math.min(2.85, wallH - .6), z: fz, th, w: Math.min(w * .8, 5.5), idx: R.i(0, SHOP_NAMES.length - 1) });
    if (R.chance(.25)) musicSpots.push({ x: fx, z: fz });
  }
  if (R.chance(zt === 'cbd' ? .4 : .15) && floors > 1) { const o = R.r(-w / 3, w / 3); B.acs.push({ x: x + sn * (d / 2 + .25) + c * o, y: base + (gmax - base) + 3.6, z: z + c * (d / 2 + .25) - sn * o, th }); }
  // compound wall
  if (P.wall === true || (P.wall && R.chance(P.wall))) {
    const m = 3.2, hw = w / 2 + m, hd = d / 2 + m, wy = gmin - .3;
    const seg = (ax, az, bx, bz, gate) => {
      const len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, ang = Math.atan2(bx - ax, bz - az);
      if (gate) {
        const g = 3.2, l2 = (len - g) / 2;
        for (const sgn of [-1, 1]) {
          const cx = mx + (bx - ax) / len * sgn * (g / 2 + l2 / 2), cz = mz + (bz - az) / len * sgn * (g / 2 + l2 / 2);
          B.cwalls.push({ x: cx, y: groundH(cx, cz) - .3, z: cz, th: ang, l: l2 });
          addSolid({ x: cx, z: cz, hw: .14, hd: l2 / 2, c: Math.cos(ang), s: Math.sin(ang) });
        }
        B.gates.push({ x: mx, y: groundH(mx, mz) - .1, z: mz, th: ang, l: g });
      } else {
        B.cwalls.push({ x: mx, y: groundH(mx, mz) - .3, z: mz, th: ang, l: len });
        addSolid({ x: mx, z: mz, hw: .14, hd: len / 2, c: Math.cos(ang), s: Math.sin(ang) });
      }
    };
    const C = (a, b2) => [x + a * hw * c + b2 * hd * sn, z - a * hw * sn + b2 * hd * c];
    const [p1, p2, p3, p4] = [C(-1, -1), C(1, -1), C(1, 1), C(-1, 1)];
    seg(...p1, ...p2, true); seg(...p2, ...p3); seg(...p3, ...p4); seg(...p4, ...p1);
    b.compound = { hw, hd };
  }
}

// ---------- materials ----------
export function __facadeMaterial() { return facadeMaterial(); }
const NIGHT = { value: 0 };
export function setTownNight(k) { NIGHT.value = k; }
function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.tFac = { value: TEX.facade }; sh.uniforms.uNight = NIGHT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aStyle; attribute vec3 aTint; attribute float aSeed; attribute float aFlags; attribute float aGfl;
      varying vec3 vL; varying vec3 vNL; flat varying float vStyle; flat varying vec3 vTint; flat varying float vSeed; flat varying vec3 vSize; flat varying float vFlags; flat varying float vGfl;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vSize = sc; vL = (position + vec3(.5, 0., .5)) * sc; vNL = normal; vStyle = aStyle; vTint = aTint; vSeed = aSeed; vFlags = aFlags; vGfl = aGfl;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tFac; uniform float uNight; varying vec3 vL; varying vec3 vNL; flat varying float vStyle; flat varying vec3 vTint; flat varying float vSeed; flat varying vec3 vSize; flat varying float vFlags; flat varying float vGfl;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
      vec3 col; vec3 winGlow = vec3(0.);
      if (vNL.y > .5) { float n = hh(floor(vL.xz * 1.7)); col = vec3(.5, .48, .45) * (.82 + .18 * n); }
      else {
        bool zf = abs(vNL.z) > .5; bool front = vNL.z > .5;
        float wlen = zf ? vSize.x : vSize.z; float fx = zf ? vL.x : vL.z; if (vNL.z < -.5 || vNL.x < -.5) fx = wlen - fx;
        float y = vL.y - vGfl + 3.05; // floor lines start at the highest ground corner
        float nb = max(1., floor(wlen / 3.2 + .3)); float bw = wlen / nb;
        float gx = fx / bw; float bay = floor(gx); float gy = y / 3.05; float fl = floor(gy);
        vec2 fr = vec2(fract(gx), fract(gy));
        float nfl = max(1., floor((vSize.y - vGfl) / 3.05 + .05));
        float row = 0.;
        float doorBay = floor(hh(vec2(vSeed, 3.1)) * nb);
        if (fl > .5 && fl < 1.5 && front && (vFlags > .5 || bay == doorBay)) row = 1.;
        vec2 cont = vec2(gx, gy);
        vec2 ddx = dFdx(cont) * vec2(.12, .48), ddy = dFdy(cont) * vec2(.12, .48);
        vec2 uv = vec2((vStyle + .02 + fr.x * .96) / 8., (1. - row) * .5 + (.02 + fr.y * .96) * .5);
        if (fl < .5 || fl > nfl) uv = vec2((vStyle + .05) / 8., .62);
        vec4 t = textureGrad(tFac, uv, ddx, ddy);
        col = mix(t.rgb, t.rgb * vTint, t.a);
        if (uNight > .01 && fl > .5 && fl <= nfl) {
          // lit windows at night: blue-grey glass pixels of a random share of windows
          float glassM = (1. - t.a) * smoothstep(.012, .05, t.b - t.r);
          float wr = hh(vec2(bay * 1.37 + vSeed * 7.3, fl * 2.11 + vSeed));
          vec3 lc = mix(vec3(1., .7, .38), vec3(.82, .92, 1.), step(.7, fract(wr * 13.7)));
          winGlow = lc * glassM * step(.5, wr) * uNight * (1.1 + .9 * fract(wr * 7.1));
        }
        col *= mix(.72, 1., smoothstep(0., 1.4, vL.y - vGfl + 3.05 - 3.05 + .3));
        float st = hh(vec2(floor(fx * 1.1), vSeed));
        col *= 1. - .14 * step(.72, st) * smoothstep(vSize.y - 3.5, vSize.y, vL.y);
        col *= .92 + .08 * hh(vec2(vSeed, 9.));
      }
      diffuseColor.rgb *= col;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += winGlow;`);
  };
  m.customProgramCacheKey = () => 'facade';
  return m;
}
function roofMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .55, metalness: .35, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.tRoof = { value: TEX.roof };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aCell; attribute vec3 aTint; varying vec2 vRU; flat varying float vCell; flat varying vec3 vTint;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vRU = vec2((position.x + .5) * sc.x, length(vec2(position.z * sc.z, position.y * sc.y))) / 1.8; vCell = aCell; vTint = aTint;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tRoof; varying vec2 vRU; flat varying float vCell; flat varying vec3 vTint;`)
      .replace('#include <map_fragment>', `
      vec2 fr = fract(vRU); vec2 uv = vec2((vCell + .01 + fr.x * .98) / 4., .01 + fr.y * .98);
      vec4 t = textureGrad(tRoof, uv, dFdx(vRU) * vec2(.245, .98), dFdy(vRU) * vec2(.245, .98));
      vec3 col = mix(t.rgb, t.rgb * vTint, t.a);
      diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = vCell > 2.5 ? .95 : vCell > .5 && vCell < 1.5 ? .8 : .5;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = vCell > 2.5 ? 0. : vCell > .5 && vCell < 1.5 ? .2 : .45;`);
  };
  m.customProgramCacheKey = () => 'roof';
  return m;
}
function gableGeo(hip) {
  // ridge along x, eaves at z=+-.5, height 0..1
  const r = hip ? .28 : .5, v = hip ? [
    -.5, 0, -.5, .5, 0, -.5, r, 1, 0, -.5, 0, -.5, r, 1, 0, -r, 1, 0,
    .5, 0, .5, -.5, 0, .5, -r, 1, 0, .5, 0, .5, -r, 1, 0, r, 1, 0,
    -.5, 0, .5, -.5, 0, -.5, -r, 1, 0, .5, 0, -.5, .5, 0, .5, r, 1, 0,
  ] : [
    -.5, 0, -.5, .5, 0, -.5, .5, 1, 0, -.5, 0, -.5, .5, 1, 0, -.5, 1, 0,
    .5, 0, .5, -.5, 0, .5, -.5, 1, 0, .5, 0, .5, -.5, 1, 0, .5, 1, 0,
    -.5, 0, .5, -.5, 0, -.5, -.5, 1, 0, .5, 0, -.5, .5, 0, .5, .5, 1, 0,
  ];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}
function leanGeo() { const v = [-.5, 1, -.5, .5, 1, -.5, .5, 0, .5, -.5, 1, -.5, .5, 0, .5, -.5, 0, .5]; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; }

// chunked instanced batches
const CHK = 640;
const meshes = [];
function chunked(list, keyOf, build) { const m = new Map(); for (const it of list) { const k = Math.floor((keyOf(it)[0] - WORLD.x0) / CHK) * 1000 + Math.floor((keyOf(it)[1] - WORLD.z0) / CHK); (m.get(k) || m.set(k, []).get(k)).push(it); } for (const [, arr] of m) build(arr); }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
function inst(geo, mat, arr, fn, { cast = true, recv = true, cull = 0 } = {}, extra) {
  const im = new THREE.InstancedMesh(geo, mat, arr.length);
  arr.forEach((it, i) => { fn(it, _p, _s); _q.setFromAxisAngle(UP, it.th || 0); im.setMatrixAt(i, _m.compose(_p, _q, _s)); });
  if (extra) extra(im, arr);
  im.castShadow = cast; im.receiveShadow = recv; im.computeBoundingSphere(); im.userData.cull = true; if (cull) im.userData.cullDist = cull; return im;
}
function addAttr(im, name, size, arr, f) { const a = new Float32Array(arr.length * size); arr.forEach((it, i) => { const v = f(it); if (size === 1) a[i] = v; else for (let k = 0; k < size; k++) a[i * size + k] = v[k]; }); im.geometry = im.geometry.clone(); im.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(a, size)); }

export function buildTowns(scene, Q) {
  placeSpecials();
  placeAlongRoads();
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), fac = facadeMaterial(), roof = roofMaterial();
  chunked(B.walls, it => [it.x, it.z], arr => {
    const im = inst(box, fac, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(it.sx, it.sy, it.sz); });
    addAttr(im, 'aStyle', 1, arr, it => it.style); addAttr(im, 'aSeed', 1, arr, it => it.seed); addAttr(im, 'aFlags', 1, arr, it => it.flags); addAttr(im, 'aGfl', 1, arr, it => it.gfl);
    addAttr(im, 'aTint', 3, arr, it => { _c.set(it.tint); return [_c.r, _c.g, _c.b]; });
    scene.add(im); meshes.push(im);
  });
  const rg = { gable: gableGeo(false), hip: gableGeo(true), lean: leanGeo() };
  for (const k of ['gable', 'hip', 'lean']) chunked(B.roofs[k], it => [it.x, it.z], arr => {
    const im = inst(rg[k], roof, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(it.sx, it.sy, it.sz); });
    addAttr(im, 'aCell', 1, arr, it => it.cell); addAttr(im, 'aTint', 3, arr, it => { _c.set(it.tint); return [_c.r, _c.g, _c.b]; });
    scene.add(im); meshes.push(im);
  });
  // compound walls and gates
  const cwm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: .6 });
  chunked(B.cwalls, it => [it.x, it.z], arr => { const im = inst(box, cwm, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(.22, 2.3, it.l); }, { cull: 900 }); arr.forEach((it, i) => im.setColorAt(i, _c.set(R.pick(['#e8dfcf', '#f2e6d0', '#d9e3d2', '#e4d4c4', '#f6f0e4'])))); scene.add(im); meshes.push(im); });
  chunked(B.gates, it => [it.x, it.z], arr => { const im = inst(box, gm, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(.12, 2.1, it.l); }, { cull: 700 }); arr.forEach((it, i) => im.setColorAt(i, _c.set(R.pick(['#1f4f7a', '#2e6b3a', '#6b1f1f', '#333333', '#7a5a1f'])))); scene.add(im); meshes.push(im); });
  // water tanks, dishes, AC units
  const tankG = new THREE.CylinderGeometry(.7, .7, 1.5, 14).translate(0, .95, 0), tankM = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: .6 });
  chunked(B.tanks, it => [it.x, it.z], arr => { const im = inst(tankG, tankM, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(it.s, it.s, it.s); }, { cull: 700 }); scene.add(im); meshes.push(im); });
  const dishG = new THREE.SphereGeometry(.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3).rotateX(-Math.PI / 2.4).translate(0, 1.2, 0), dishM = new THREE.MeshStandardMaterial({ color: 0xd9d9d9, roughness: .4, metalness: .5, side: THREE.DoubleSide });
  chunked(B.dishes, it => [it.x, it.z], arr => { const im = inst(dishG, dishM, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }, { cull: 450 }); scene.add(im); meshes.push(im); });
  const acG = new THREE.BoxGeometry(.85, .55, .5), acM = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: .5 });
  chunked(B.acs, it => [it.x, it.z], arr => { const im = inst(acG, acM, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }, { cull: 350 }); scene.add(im); meshes.push(im); });
  // rebar sticking out of unfinished buildings
  if (B.rebar.length) { const p = []; for (const [x, y, z] of B.rebar) for (let k = 0; k < 4; k++) { const ox = (k % 2 - .5) * .25, oz = (k >> 1) - .5; p.push(x + ox, y, z + oz * .25, x + ox * 1.3, y + 1.2 + k * .1, z + oz * .3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const L = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6b3d22 })); scene.add(L); }
  // shop signs (atlas)
  const signM = new THREE.MeshStandardMaterial({ map: TEX.signs, roughness: .7, side: THREE.DoubleSide });
  signM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSign;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv + vec2(mod(aSign, 4.), 15. - floor(aSign / 4.))) / vec2(4., 16.);'); };
  signM.customProgramCacheKey = () => 'sign';
  const signG = new THREE.PlaneGeometry(1, .25);
  chunked(B.signs, it => [it.x, it.z], arr => { const im = inst(signG, signM, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(it.w, it.w, 1); }, { cast: false, cull: 420 }); addAttr(im, 'aSign', 1, arr, it => it.idx); scene.add(im); meshes.push(im); });
  buildMarkets(scene); buildLandmarks(scene); buildBillboards(scene);
}

// ---------- markets ----------
function buildMarkets(scene) {
  const spots = [];
  const cbd = HOODS.find(h => h.zone === 'cbd'), bigMarket = LANDMARKS.find(l => l.type === 'market');
  const centers = [...TOWNS.map(t => ({ x: t.x, z: t.z, r: t.r * .45, n: Math.round(t.r / 9) })), { x: bigMarket.x, z: bigMarket.z, r: 90, n: 60 }, { x: cbd.x, z: cbd.z, r: cbd.r * .9, n: 70 }];
  for (const h of HOODS) if (h.zone === 'mixed' && R.chance(.6)) centers.push({ x: h.x, z: h.z, r: h.r * .8, n: 14 });
  for (const c of centers) for (let k = 0, made = 0; k < c.n * 4 && made < c.n; k++) {
    const a = R.r(0, Math.PI * 2), d = Math.sqrt(R.next()) * c.r, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, q = nearestRoad(x, z);
    if (!q || q.r.sw <= 0 && q.r.kind !== 'dirt' && q.r.kind !== 'lane' || q.r.jn[q.i]) continue;
    const side = R.chance(.5) ? 1 : -1, off = q.r.w / 2 + (q.r.gut ? .6 : 0) + (q.r.sw ? .22 + q.r.sw - .6 : 1.4), px = lerp(q.r.x[q.i], q.r.x[q.i + 1], q.t) - q.tz * side * off, pz = lerp(q.r.z[q.i], q.r.z[q.i + 1], q.t) + q.tx * side * off;
    if (hitsSolid(px, pz, 1.2) || seaAt(px, pz) > -3) continue;
    const th = Math.atan2(q.tz * side, -q.tx * side) ;
    spots.push({ x: px, z: pz, y: groundH(px, pz), th: Math.atan2(-(-q.tz * side), -(q.tx * side)) }); made++;
    addSolid({ x: px, z: pz, hw: .7, hd: .5, c: 1, s: 0 });
  }
  const tableG = new THREE.BoxGeometry(1.6, .08, .9).translate(0, .82, 0), legG = new THREE.BoxGeometry(1.5, .8, .8).translate(0, .4, 0);
  const umbG = new THREE.ConeGeometry(1.5, .5, 8, 1, true).translate(0, 2.45, 0), poleG = new THREE.CylinderGeometry(.03, .03, 2.3, 5).translate(0, 1.15, 0);
  const goodsG = new THREE.SphereGeometry(.09, 6, 5);
  const woodM = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: .9 }), umbM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, side: THREE.DoubleSide }), goodsM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6 });
  const goods = [];
  for (const s of spots) { const col = R.pick(['#f39c12', '#e74c3c', '#f1c40f', '#27ae60', '#d35400', '#8e44ad', '#c0392b']); for (let g = 0; g < 14; g++) goods.push({ x: s.x + R.r(-.6, .6), y: s.y + .92 + R.r(0, .12), z: s.z + R.r(-.3, .3), col }); stalls.push(s); }
  chunked(spots, it => [it.x, it.z], arr => {
    for (const [g, m] of [[tableG, woodM], [legG, woodM]]) { const im = inst(g, m, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }, { cull: 500 }); scene.add(im); meshes.push(im); }
    const pm = inst(poleG, woodM, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }, { cull: 500 }); scene.add(pm); meshes.push(pm);
    const um = inst(umbG, umbM, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }, { cull: 600 }); arr.forEach((it, i) => um.setColorAt(i, _c.set(R.pick(['#c0392b', '#2471a3', '#f1c40f', '#27ae60', '#ffffff', '#e67e22'])))); scene.add(um); meshes.push(um);
  });
  chunked(goods, it => [it.x, it.z], arr => { const im = inst(goodsG, goodsM, arr, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }, { cast: false, cull: 260 }); arr.forEach((it, i) => im.setColorAt(i, _c.set(it.col))); scene.add(im); meshes.push(im); });
}

// ---------- mosques, churches, schools ----------
function placeSpecials() {
  const want = [];
  for (const t of TOWNS) { want.push(['mosque', t, .3]); if (t.r > 150) want.push(['church', t, .4]); if (t.r > 200) want.push(['school', t, .6]); }
  for (const h of HOODS) { if (['mixed', 'cbd', 'suburb', 'village'].includes(h.zone) && R.chance(.6)) want.push(['mosque', h, .5]); if (['mixed', 'resid', 'suburb', 'village'].includes(h.zone) && R.chance(.4)) want.push(['church', h, .5]); if (['mixed', 'suburb'].includes(h.zone) && R.chance(.35)) want.push(['school', h, .7]); }
  for (const [type, z, rr] of want) {
    for (let k = 0; k < 40; k++) {
      const a = R.r(0, 6.28), d = R.r(.1, rr) * (z.R || z.r), x = z.x + Math.cos(a) * d, zz = z.z + Math.sin(a) * d, q = nearestRoad(x, zz); if (!q || q.d > 40) continue;
      const w = type === 'mosque' ? 15 : type === 'church' ? 11 : 28, dd = type === 'mosque' ? 15 : type === 'church' ? 22 : 9;
      const side = q.side > 0 ? 1 : -1, off = q.r.w / 2 + q.r.sw + (q.r.gut ? .6 : 0) + 3 + dd / 2, bx = lerp(q.r.x[q.i], q.r.x[q.i + 1], q.t) - q.tz * side * off, bz = lerp(q.r.z[q.i], q.r.z[q.i + 1], q.t) + q.tx * side * off;
      const th = Math.atan2(q.tz * side, -q.tx * side), c = Math.cos(th), s = Math.sin(th);
      if (!inSL(bx, bz) || true !== footprintFree(bx, bz, w / 2 + 2, dd / 2 + 2, c, s, 1)) continue;
      SPECIALS.push({ type, x: bx, z: bz, th, w, d: dd, y: groundH(bx, bz) }); addSolid({ x: bx, z: bz, hw: w / 2, hd: dd / 2, c, s }); break;
    }
  }
}
export const SPECIALS = [];   // mosques, churches and schools placed in each town and neighbourhood
function std(color, rough = .85, metal = 0) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); }
function mosqueModel(w, d, rng) {
  const g = new THREE.Group(), wall = std(rng.pick([0xf4f1e8, 0xeaf5ea, 0xf6efd9])), green = std(rng.pick([0x1e8449, 0x117a65, 0x2e86c1]), .4, .2), trim = std(0xd4ac0d, .4, .5);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), wall); hall.position.y = 3; g.add(hall);
  const band = new THREE.Mesh(new THREE.BoxGeometry(w + .2, .5, d + .2), green); band.position.y = 6.1; g.add(band);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(w * .28, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), green); dome.position.y = 6.3; g.add(dome);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(w * .28, w * .28, 1.2, 20), wall); drum.position.y = 6.3; dome.position.y = 6.9; g.add(drum);
  const mx = w / 2 - 1, mz = -d / 2 + 1, min = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1, 16, 10), wall); min.position.set(mx, 8, mz); g.add(min);
  const bal = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, .4, 12), green); bal.position.set(mx, 12.5, mz); g.add(bal);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(.95, 2.2, 10), green); cap.position.set(mx, 17.1, mz); g.add(cap);
  const cres = new THREE.Mesh(new THREE.TorusGeometry(.35, .07, 6, 12, Math.PI * 1.4), trim); cres.position.set(mx, 18.6, mz); g.add(cres);
  for (let i = -2; i <= 2; i++) { const arch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, .1), std(0x1d3d2a)); arch.position.set(i * (w / 5.5), 1.8, d / 2 + .02); g.add(arch); }
  return g;
}
function churchModel(w, d, rng) {
  const g = new THREE.Group(), wall = std(rng.pick([0xf2efe6, 0xe9dcc5, 0xd8d0c0])), roofM = std(rng.pick([0x922b21, 0x5d6d7e, 0x1f618d]), .6, .3);
  const nave = new THREE.Mesh(new THREE.BoxGeometry(w, 7, d), wall); nave.position.y = 3.5; g.add(nave);
  const rf = new THREE.Mesh(gableGeo(false), roofM); rf.scale.set(d + .8, 3.6, w + .8); rf.rotation.y = Math.PI / 2; rf.position.y = 7; g.add(rf);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 15, 4), wall); tower.position.set(0, 7.5, d / 2 + 1.6); g.add(tower);
  const sp = new THREE.Mesh(new THREE.ConeGeometry(3, 5, 4), roofM); sp.position.set(0, 17.5, d / 2 + 1.6); sp.rotation.y = Math.PI / 4; g.add(sp);
  const cv = new THREE.Mesh(new THREE.BoxGeometry(.2, 2, .2), std(0xf4d03f, .4, .6)), ch = new THREE.Mesh(new THREE.BoxGeometry(1.1, .2, .2), std(0xf4d03f, .4, .6)); cv.position.set(0, 21, d / 2 + 1.6); ch.position.set(0, 21.3, d / 2 + 1.6); g.add(cv, ch);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2, 3.4, .1), std(0x4a2f1b)); door.position.set(0, 1.7, d / 2 + 3.62); g.add(door);
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const win = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.8, 1.1), std(0x3a5a7a, .2, .3)); win.position.set(sx * (w / 2 + .02), 3.6, -d / 2 + 3 + i * (d - 6) / 3); g.add(win); }
  return g;
}
function schoolModel(w, d, rng) {
  const g = new THREE.Group(), wall = std(rng.pick([0xf7dc6f, 0x85c1e9, 0xf0b27a, 0xd5f5e3])), roofM = std(0x9aa1a6, .5, .5);
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), wall); b.position.y = 1.8; g.add(b);
  const rf = new THREE.Mesh(gableGeo(false), roofM); rf.scale.set(w + 1.2, 1.6, d + 2.4); rf.position.y = 3.6; g.add(rf);
  for (let i = 0; i < 7; i++) { const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, .1), std(0x2c3e50, .3, .3)); win.position.set(-w / 2 + 2.5 + i * (w - 5) / 6, 2, d / 2 + .02); g.add(win); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.3), new THREE.MeshStandardMaterial({ map: textTex('PRIMARY SCHOOL', { w: 512, h: 112, bg: '#1d3a8a', fg: '#fff', outline: null }), side: THREE.DoubleSide })); sign.position.set(0, 4.8, d / 2 + 1.3); g.add(sign);
  return g;
}

// ---------- Freetown landmarks ----------
function landmarkModel(l) {
  const g = new THREE.Group(), rng = new Rng(l.name.length * 31);
  const white = std(0xf4f1ea), stone = std(0xb5ab98), dark = std(0x2b2b2b);
  const flag = (h) => { const f = new THREE.Group(); const p = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, h, 8), std(0xdddddd, .3, .7)); p.position.y = h / 2; f.add(p); [[0x1eb53a, 0], [0xffffff, 1], [0x0072c6, 2]].forEach(([c, i]) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .55), new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide })); s.position.set(1.25, h - .3 - i * .55, 0); f.add(s); }); return f; };
  switch (l.type) {
    case 'cottontree': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.5, .5, 32), stone); base.position.y = .25; g.add(base);
      const grass = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, .55, 32), std(0x4f8a34)); grass.position.y = .3; g.add(grass);
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 3, 12), std(0x6e5a44)); stump.position.y = 1.8; g.add(stump);
      for (let i = 0; i < 6; i++) { const root = new THREE.Mesh(new THREE.BoxGeometry(.6, 1.4, 4), std(0x6e5a44)); root.position.set(Math.cos(i) * 2.8, .9, Math.sin(i) * 2.8); root.rotation.y = -i; g.add(root); }
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, .2), std(0x2c3e50)); plaque.position.set(0, 1.2, 6); g.add(plaque);
      return { g, hw: 9.5, hd: 9.5 };
    }
    case 'lawcourts': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(34, 11, 18), white); b.position.y = 5.5; g.add(b);
      for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.5, .55, 9, 14), white); c.position.set(-10.5 + i * 3, 5.5, 10.5); g.add(c); }
      const ped = new THREE.Mesh(gableGeo(false), white); ped.scale.set(26, 3.2, 4); ped.position.set(0, 10, 10.5); g.add(ped);
      const steps = new THREE.Mesh(new THREE.BoxGeometry(26, .8, 3), stone); steps.position.set(0, .4, 12.5); g.add(steps);
      const f = flag(8); f.position.set(0, 11, 0); g.add(f); return { g, hw: 17, hd: 12 };
    }
    case 'statehouse': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(40, 9, 20), white); b.position.y = 4.5; g.add(b);
      const t = new THREE.Mesh(new THREE.BoxGeometry(7, 18, 7), white); t.position.y = 9; g.add(t);
      const roofM = std(0x1e8449, .5, .2), r1 = new THREE.Mesh(new THREE.ConeGeometry(5.5, 3, 4), roofM); r1.position.y = 19.5; r1.rotation.y = Math.PI / 4; g.add(r1);
      const f = flag(9); f.position.set(0, 21, 0); g.add(f);
      const wallM = std(0xece6d6); for (const [x, z, w, d] of [[0, 22, 60, .6], [0, -22, 60, .6], [30, 0, .6, 44], [-30, 0, .6, 44]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.6, d), wallM); m.position.set(x, 1.3, z); g.add(m); }
      return { g, hw: 30, hd: 22 };
    }
    case 'cathedral': { const m = churchModel(14, 30, rng); m.scale.setScalar(1.2); g.add(m); return { g, hw: 9, hd: 20 }; }
    case 'market': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(46, 9, 22), std(0xe8d8b0)); b.position.y = 4.5; g.add(b);
      for (let i = 0; i < 10; i++) { const a = new THREE.Mesh(new THREE.BoxGeometry(3, 4.5, .2), std(0x3b2a1c)); a.position.set(-20.25 + i * 4.5, 2.25, 11.05); g.add(a); const w = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2, .2), std(0x2f4a5a, .3, .3)); w.position.set(-20.25 + i * 4.5, 6.6, 11.05); g.add(w); }
      const rf = new THREE.Mesh(gableGeo(true), std(0x8a4b2a, .7, .3)); rf.scale.set(48, 3, 24); rf.position.y = 9; g.add(rf);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(14, 2), new THREE.MeshStandardMaterial({ map: textTex('BIG MARKET', { w: 512, h: 96, bg: '#7b241c', fg: '#f9e79f', outline: null }) })); s.position.set(0, 8, 11.2); g.add(s);
      return { g, hw: 23, hd: 11 };
    }
    case 'stadium': {
      const pts = []; for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector2(44 + i * 3.2, i * 2.6));
      const stands = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), std(0xbdc3c7, .8)); stands.scale.set(1.25, 1, 1); g.add(stands);
      const seatsM = std(0x1e8449, .7); const seats = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p.x + .3, p.y + .25)), 48, 0, Math.PI * .9), seatsM); seats.scale.set(1.25, 1, 1); g.add(seats);
      const pitch = new THREE.Mesh(new THREE.CircleGeometry(44, 48).rotateX(-Math.PI / 2), std(0x3c8d2f)); pitch.scale.set(1.25, 1, 1); pitch.position.y = .15; g.add(pitch);
      const track = new THREE.Mesh(new THREE.RingGeometry(36, 44, 48).rotateX(-Math.PI / 2), std(0xa04030)); track.scale.set(1.25, 1, 1); track.position.y = .2; g.add(track);
      for (const [x, z] of [[-58, -38], [58, -38], [-58, 38], [58, 38]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.5, .7, 34, 8), std(0x95a5a6, .4, .7)); p.position.set(x, 17, z); g.add(p); const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, 2.5, .8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: .2 })); lamp.position.set(x, 34, z); lamp.lookAt(0, 0, 0); g.add(lamp); }
      return { g, hw: 62, hd: 44, ring: true };
    }
    case 'college': {
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(30, 9, 12), std(0xf3e5ab)); b.position.set((i % 2) * 36 - 18, 4.5, Math.floor(i / 2) * 26 - 13); b.rotation.y = i * .1; g.add(b); const r = new THREE.Mesh(gableGeo(true), std(0xa04000, .6, .3)); r.scale.set(31, 2.5, 13); r.position.copy(b.position); r.position.y = 9; r.rotation.y = b.rotation.y; g.add(r); }
      const s = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.6), new THREE.MeshStandardMaterial({ map: textTex('FOURAH BAY COLLEGE', { w: 640, h: 96, bg: '#0b3d91', fg: '#fff', outline: null }), side: THREE.DoubleSide })); s.position.set(0, 2.5, 26); g.add(s);
      return { g, hw: 34, hd: 26 };
    }
    case 'masts': {
      const red = std(0xc0392b, .6, .3), wh = std(0xf2f2f2, .6, .3);
      for (const [ox, h] of [[0, 70], [22, 55]]) { for (let k = 0; k < h / 5; k++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(.9 - k * .01, 1 - k * .01, 5, 3, 1, true), k % 2 ? red : wh); seg.position.set(ox, k * 5 + 2.5, 0); seg.material.side = THREE.DoubleSide; g.add(seg); } const dishA = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, .3, 16), wh); dishA.rotation.z = Math.PI / 2; dishA.position.set(ox + 1.5, h * .7, 0); g.add(dishA); }
      const hut = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 6), std(0xd5d8dc)); hut.position.set(10, 1.5, 8); g.add(hut);
      return { g, hw: 14, hd: 10 };
    }
    case 'beachbars': {
      const thatch = std(0xc9a25f, .95), wood = std(0x8a5a2b, .9);
      for (let i = 0; i < 7; i++) { const hut = new THREE.Group(); const roof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 2.6, 10), thatch); roof.position.y = 3.6; hut.add(roof); for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 2.6, 6), wood); p.position.set(Math.cos(k * Math.PI / 2 + .78) * 3, 1.3, Math.sin(k * Math.PI / 2 + .78) * 3); hut.add(p); } const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, .8), wood); bar.position.y = .55; hut.add(bar); for (let k = 0; k < 4; k++) { const ch = new THREE.Mesh(new THREE.BoxGeometry(.5, .9, .5), std(rng.pick([0xffffff, 0xc0392b, 0x2e86c1, 0x27ae60]))); ch.position.set(rng.r(-3, 3), .45, rng.r(1.4, 3.5)); hut.add(ch); } hut.position.set(0, 0, (i - 3) * 22); g.add(hut); }
      return { g, hw: 5, hd: 70, noSolid: true };
    }
    case 'port': {
      const cols = [0xc0392b, 0x2471a3, 0x27ae60, 0xf39c12, 0x7f8c8d, 0x8e44ad, 0xd35400];
      for (let i = 0; i < 70; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.45), std(rng.pick(cols), .7, .3)); c.position.set(-30 + (i % 10) * 6.6, 1.3 + Math.floor(i / 40) * 2.6, -10 + Math.floor((i % 40) / 10) * 3); g.add(c); }
      for (const x of [-20, 20]) { const crane = new THREE.Group(); for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1, 30, 1), std(0xf1c40f, .5, .5)); leg.position.set(dx, 15, dz); crane.add(leg); } const boom = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 60), std(0xf1c40f, .5, .5)); boom.position.set(0, 31, 14); crane.add(boom); crane.position.set(x, 0, 20); g.add(crane); }
      const shed = new THREE.Mesh(new THREE.BoxGeometry(50, 10, 24), std(0x95a5a6, .6, .4)); shed.position.set(0, 5, -40); g.add(shed);
      return { g, hw: 40, hd: 50 };
    }
    case 'ferry': {
      const jetty = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 70), std(0x8d8d8d)); jetty.position.set(0, 1, 30); g.add(jetty);
      const shed = new THREE.Mesh(new THREE.BoxGeometry(16, 5, 10), std(0x2e86c1)); shed.position.set(0, 2.5, -6); g.add(shed);
      return { g, hw: 9, hd: 8 };
    }
    case 'airport': {
      const term = new THREE.Mesh(new THREE.BoxGeometry(90, 12, 30), std(0xeaecee, .4, .2)); term.position.y = 6; g.add(term);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(86, 7, .3), std(0x34495e, .1, .6)); glass.position.set(0, 6, 15.2); g.add(glass);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3, 30, 12), std(0xf4f6f7)); tower.position.set(60, 15, 0); g.add(tower);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(5, 4, 4, 12), std(0x1b4f72, .1, .6)); cab.position.set(60, 32, 0); g.add(cab);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(40, 3.5), new THREE.MeshStandardMaterial({ map: textTex('LUNGI INTERNATIONAL AIRPORT', { w: 1024, h: 96, bg: '#ffffff', fg: '#0b5d2e', outline: null }) })); s.position.set(0, 13, 15.4); g.add(s);
      // a parked plane
      const plane = new THREE.Group(), body = new THREE.Mesh(new THREE.CapsuleGeometry(2, 30, 6, 14), std(0xf8f9f9, .3, .2)); body.rotation.x = Math.PI / 2; plane.add(body);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(34, .5, 5), std(0xe5e8e8, .3, .2)); plane.add(wing); const tail = new THREE.Mesh(new THREE.BoxGeometry(.5, 7, 4), std(0x1e8449)); tail.position.set(0, 4, -15); plane.add(tail); const hs = new THREE.Mesh(new THREE.BoxGeometry(12, .4, 3), std(0xe5e8e8)); hs.position.set(0, 1, -15); plane.add(hs);
      plane.position.set(-20, 3, 50); plane.rotation.y = .4; g.add(plane);
      return { g, hw: 45, hd: 15 };
    }
    case 'dam': { const d = new THREE.Mesh(new THREE.BoxGeometry(170, 34, 14), std(0xb9b6ac)); d.position.y = 8; g.add(d); const top = new THREE.Mesh(new THREE.BoxGeometry(170, 2, 16), std(0x8d8a80)); top.position.y = 25.5; g.add(top); return { g, hw: 85, hd: 7 }; }
    case 'summit': { const f = flag(10); g.add(f); const cairn = new THREE.Mesh(new THREE.ConeGeometry(2, 2, 7), std(0x7f7a70)); cairn.position.y = 1; g.add(cairn); return { g, hw: 2, hd: 2 }; }
    case 'landing': { for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CapsuleGeometry(.7, 7, 4, 8), std(rng.pick([0x8e5b3a, 0x2e86c1, 0xc0392b]))); c.rotation.x = Math.PI / 2; c.scale.set(1, 1, .45); c.position.set(i * 3, .4, 0); g.add(c); } return { g, hw: 6, hd: 5, noSolid: true }; }
    case 'park': { const s = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), new THREE.MeshStandardMaterial({ map: textTex('OUTAMBA-KILIMI NATIONAL PARK', { w: 768, h: 160, bg: '#145a32', fg: '#fff', outline: null }), side: THREE.DoubleSide })); s.position.y = 2.5; g.add(s); const hut = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), std(0x8d6e4b)); hut.position.set(6, 1.5, 4); g.add(hut); return { g, hw: 4, hd: 3 }; }
    case 'bridge': return null;
  }
  return null;
}
function buildLandmarks(scene) {
  for (const l of LANDMARKS) {
    const m = landmarkModel(l); if (!m) continue;
    let x = l.x, z = l.z; const q = nearestRoad(x, z);
    if (l.type !== 'cottontree' && l.type !== 'beachbars' && l.type !== 'summit' && l.type !== 'landing' && l.type !== 'dam' && q && q.d < m.hd + q.r.w) { const side = q.side >= 0 ? 1 : -1, push = m.hd + q.r.w / 2 + q.r.sw + 4 - q.d; x += -q.tz * side * push; z += q.tx * side * push; }
    if (l.type === 'beachbars') { const qq = nearestRoad(x, z, r => r.name === 'Lumley Beach Road'); if (qq) { x = lerp(qq.r.x[qq.i], qq.r.x[qq.i + 1], qq.t) - qq.tz * (qq.side > 0 ? 1 : -1) * -30; z = lerp(qq.r.z[qq.i], qq.r.z[qq.i + 1], qq.t) + qq.tx * (qq.side > 0 ? 1 : -1) * -30; } }
    const th = q ? Math.atan2(q.tx, q.tz) : 0;
    m.g.position.set(x, groundH(x, z) - .2, z); m.g.rotation.y = l.type === 'beachbars' && q ? Math.atan2(q.tx, q.tz) : l.type === 'dam' || l.type === 'cottontree' || l.type === 'summit' ? 0 : th + Math.PI / 2;
    m.g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    m.g.userData.cull = true; m.g.userData.cullDist = 2500; scene.add(m.g); meshes.push(m.g);
    l.x = x; l.z = z;
    if (!m.noSolid && !m.ring) { const c = Math.cos(m.g.rotation.y), s = Math.sin(m.g.rotation.y); addSolid({ x, z, hw: m.hw, hd: m.hd, c, s }); }
  }
  for (const s of SPECIALS) {
    const rng = new Rng(Math.round(s.x * 7 + s.z)); const g = s.type === 'mosque' ? mosqueModel(s.w, s.d, rng) : s.type === 'church' ? churchModel(s.w, s.d - 4, rng) : schoolModel(s.w, s.d, rng);
    g.position.set(s.x, s.y - .2, s.z); g.rotation.y = s.th; g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.userData.cull = true; g.userData.cullDist = 1400; scene.add(g); meshes.push(g);
    if (s.type === 'mosque' || s.type === 'church') musicSpots.push({ x: s.x, z: s.z, kind: s.type });
  }
}
function buildBillboards(scene) {
  const tex = TEX.billboards, list = [];
  for (const r of roads) { if (!(r.kind === 'hw' || r.kind === 'main')) continue; for (let s = 200; s < r.len; s += 900) { let i = 0; while (i < r.n - 2 && r.s[i + 1] < s) i++; const dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], l = Math.hypot(dx, dz) || 1, side = (i % 2) ? 1 : -1, off = r.w / 2 + r.sw + 6, x = r.x[i] - dz / l * side * off, z = r.z[i] + dx / l * side * off; if (hitsSolid(x, z, 4) || seaAt(x, z) > -5) continue; list.push({ x, z, th: Math.atan2(dx, dz) + Math.PI / 2 * side, k: list.length % BILLBOARDS.length }); } }
  const postM = std(0x6b6b6b, .5, .6);
  for (const b of list) {
    const g = new THREE.Group(); for (const sx of [-2.5, 2.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.3, 6, .3), postM); p.position.set(sx, 3, 0); g.add(p); }
    const uv = new THREE.PlaneGeometry(8, 4), col = b.k % 2, row = Math.floor(b.k / 2), a = uv.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, (col + a.getX(i)) / 2, 1 - (row * 512 + (1 - a.getY(i)) * 256) / 1536);
    const board = new THREE.Mesh(uv, new THREE.MeshStandardMaterial({ map: tex, roughness: .6 })); board.position.y = 7.5; g.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.2, .2), postM); back.position.set(0, 7.5, -.12); g.add(back);
    g.position.set(b.x, groundH(b.x, b.z), b.z); g.rotation.y = b.th; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.userData.cull = true; g.userData.cullDist = 1200; scene.add(g); meshes.push(g);
  }
}
export const townMeshes = meshes;
