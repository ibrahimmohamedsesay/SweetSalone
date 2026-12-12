// Trees and grass: coconut palms, mango and forest trees, cotton trees, plantains, bushes and grass tufts,
// streamed in around the player so forests stay dense without slowing the game down.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX } from './tex.js';
import { WORLD, seaAt, riverAt, urbanAt, latAt, inSL, terrainH } from './geo.js';
import { nearestRoad, groundH } from './roads.js?v=4';
import { hitsSolid } from './buildings.js?v=3';
import { Rng, h2, fbm, vn, clamp, sstep } from './util.js';
import { CH } from './terrain.js';

const WIND = { value: 0 };
function swayMat(mat, amt) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWind = WIND;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .17;
      #else
      float ph = 0.;
      #endif
      float k = max(position.y, 0.) * ${amt.toFixed(3)};
      transformed.x += sin(uWind * 1.3 + ph) * k; transformed.z += cos(uWind * 1.1 + ph * 1.3) * k * .6;`);
  };
  mat.customProgramCacheKey = () => 'sway' + amt;
  return mat;
}
function leafMat(map, amt) {
  const m = swayMat(new THREE.MeshStandardMaterial({ map, alphaTest: .45, side: THREE.DoubleSide, roughness: .8 }), amt);
  return m;
}
function depthFor(map) { return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .45 }); }

// ---------- geometry ----------
function palmTrunk(bend) {
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.sin(t * 1.3) * bend, t, 0)); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, .028, 7, false);
  // taper: scale radius by height
  const p = g.attributes.position; const curve = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), c = curve.getPoint(clamp(y, 0, 1)), k = 1.25 - y * .45; p.setX(i, c.x + (p.getX(i) - c.x) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals(); g.userData.top = curve.getPoint(1); return g;
}
function palmCrown() {
  const parts = [];
  for (let k = 0; k < 11; k++) {
    const a = k / 11 * Math.PI * 2 + (k % 2) * .2, droop = .35 + (k % 3) * .22, len = 4.3 + (k % 4) * .4;
    const g = new THREE.PlaneGeometry(len, 1.15, 6, 1); g.translate(len / 2, 0, 0);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x, -Math.pow(Math.max(0, x / len), 1.6) * len * droop, y); }
    g.rotateZ(.25); g.rotateY(a); parts.push(g);
  }
  for (let k = 0; k < 5; k++) { const c = new THREE.SphereGeometry(.18, 6, 5); c.translate(Math.cos(k * 1.3) * .25, -.3, Math.sin(k * 1.3) * .25); parts.push(c); }
  const merged = BGU.mergeGeometries(parts.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute && n.attributes.uv || n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; }));
  return merged;
}
function cardCrown(n, r, flat) {
  const parts = [];
  for (let k = 0; k < n; k++) {
    const g = new THREE.PlaneGeometry(r * 1.25, r * 1.25);
    const theta = Math.acos(1 - 2 * (k + .5) / n * (flat ? .6 : 1)), phi = k * 2.399;
    const dir = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), Math.cos(theta) * (flat ? .55 : .85), Math.sin(theta) * Math.sin(phi));
    g.lookAt(dir); g.translate(dir.x * r * .55, dir.y * r * .5, dir.z * r * .55); parts.push(g);
  }
  return BGU.mergeGeometries(parts);
}
function bananaGeo() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(.09, .14, 2.2, 6).translate(0, 1.1, 0); stem.deleteAttribute('uv'); stem.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(stem.attributes.position.count * 2).fill(.5), 2));
  for (let k = 0; k < 7; k++) { const g = new THREE.PlaneGeometry(2.2, .8, 4, 1); g.translate(1.1, 0, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) * 1 - x * x * .12); } g.rotateX(Math.PI / 2); g.rotateZ(.5 + (k % 3) * .15); g.rotateY(k / 7 * Math.PI * 2); g.translate(0, 2.1, 0); parts.push(g); }
  const leaves = BGU.mergeGeometries(parts); return { stem, leaves };
}

// ---------- system ----------
export class Nature {
  constructor(scene, Q) {
    this.scene = scene; this.Q = Q; this.cells = new Map(); this.dirty = true; this.grassAt = null;
    const bark = new THREE.MeshStandardMaterial({ map: TEX.palmBark, roughness: .95 }), bark2 = new THREE.MeshStandardMaterial({ map: TEX.bark, roughness: .95 });
    this.palmTrunks = [palmTrunk(.05), palmTrunk(.14), palmTrunk(.24)];
    this.types = {
      palmT0: { geo: this.palmTrunks[0], mat: bark }, palmT1: { geo: this.palmTrunks[1], mat: bark }, palmT2: { geo: this.palmTrunks[2], mat: bark },
      palmC: { geo: palmCrown(), mat: leafMat(TEX.frond, .05), depth: depthFor(TEX.frond) },
      treeT: { geo: new THREE.CylinderGeometry(.18, .32, 1, 7).translate(0, .5, 0), mat: bark2 },
      crownA: { geo: cardCrown(9, 1, false), mat: leafMat(TEX.leaves, .03), depth: depthFor(TEX.leaves) },
      crownB: { geo: cardCrown(12, 1, true), mat: leafMat(TEX.leavesDark, .025), depth: depthFor(TEX.leavesDark) },
      bush: { geo: cardCrown(5, 1, false), mat: leafMat(TEX.leaves, .05), depth: null },
    };
    const ban = bananaGeo(); this.types.banS = { geo: ban.stem, mat: new THREE.MeshStandardMaterial({ color: 0x6f8f3a, roughness: .8 }) }; this.types.banL = { geo: ban.leaves, mat: leafMat(TEX.banana, .06), depth: depthFor(TEX.banana) };
    this.meshes = {};
    // grass tufts
    const tuftG = BGU.mergeGeometries([new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), new THREE.PlaneGeometry(1, 1).translate(0, .5, 0).rotateY(Math.PI / 2)]);
    this.tuftMat = leafMat(TEX.tuft, .18);
    this.grass = new THREE.InstancedMesh(tuftG, this.tuftMat, 3000); this.grass.count = 0; this.grass.frustumCulled = false; this.grass.receiveShadow = true; scene.add(this.grass);
    this.grassCenter = new THREE.Vector2(1e9, 1e9);
  }
  cellItems(i, j) {
    const key = i * 10000 + j; let c = this.cells.get(key); if (c) return c;
    const rng = new Rng(Math.floor(h2(i, j) * 1e9)), items = [];
    const x0 = WORLD.x0 + i * CH, z0 = WORLD.z0 + j * CH;
    const cx = x0 + CH / 2, cz = z0 + CH / 2, lat = latAt(cx, cz), urb = urbanAt(cx, cz);
    const forest = clamp((9.35 - lat) / 1.6, 0, 1), base = 70 + forest * 300 * (1 - urb * .7) + (inSL(cx, cz) ? 0 : 120);
    const n = Math.round(base);
    for (let k = 0; k < n; k++) {
      const x = x0 + rng.next() * CH, z = z0 + rng.next() * CH;
      const dens = fbm(x / 420, z / 420, 3); if (rng.next() > dens * 1.5 - .1) continue;
      const s = seaAt(x, z); if (s > -6) continue; if (riverAt(x, z) < 7) continue;
      const h = terrainH(x, z); if (h < 1) continue;
      const q = nearestRoad(x, z); if (q && q.d < q.r.w / 2 + q.r.sw + (q.r.gut ? .6 : 0) + 2.2) continue;
      if (hitsSolid(x, z, 1.6)) continue;
      const u = urbanAt(x, z); if (u > .35 && rng.next() > .22) continue;
      const g = groundH(x, z), coast = -s < 260, rnd = rng.next();
      let type;
      if (coast && rnd < .8 || rnd < .08 + u * .25) type = 'palm';
      else if (u > .2 && rnd < .45) type = rnd < .3 ? 'banana' : 'mango';
      else if (rnd < .62) type = 'forest';
      else if (rnd < .7 && forest < .4) type = 'savannaTree';
      else if (rnd < .76) type = 'banana';
      else if (rnd < .79) type = 'cotton';
      else type = 'bush';
      items.push({ type, x, z, y: g - .15, s: rng.r(.8, 1.25), r: rng.r(0, Math.PI * 2), v: Math.floor(rng.next() * 3), rank: rng.next() });
    }
    c = { items }; this.cells.set(key, c); return c;
  }
  update(px, pz, force) {
    const R = this.Q.chunkR * .85, ci = Math.floor((px - WORLD.x0) / CH), cj = Math.floor((pz - WORLD.z0) / CH);
    const key = ci * 10000 + cj;
    if (!force && key === this.lastKey) return; this.lastKey = key;
    const want = []; const rr = Math.ceil(R / CH);
    for (let i = ci - rr; i <= ci + rr; i++) for (let j = cj - rr; j <= cj + rr; j++) { const cx = WORLD.x0 + (i + .5) * CH, cz = WORLD.z0 + (j + .5) * CH; if (Math.hypot(cx - px, cz - pz) < R + CH * .7) want.push(this.cellItems(i, j)); }
    // drop cached cells far away
    if (this.cells.size > 600) for (const [k] of this.cells) { const i = Math.floor(k / 10000), j = k % 10000; if (Math.abs(i - ci) > rr + 3 || Math.abs(j - cj) > rr + 3) this.cells.delete(k); }
    const lists = { palmT0: [], palmT1: [], palmT2: [], palmC: [], treeT: [], crownA: [], crownB: [], bush: [], banS: [], banL: [] };
    const dens = this.Q.trees, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = [];
    const add = (k, x, y, z, rx, ry, sx, sy, sz, c) => { lists[k].push(m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, 0)), s.set(sx, sy, sz)).clone()); if (c !== undefined) (lists[k].c || (lists[k].c = [])).push(c); };
    for (const cell of want) for (const t of cell.items) {
      if (t.rank > dens) continue;
      const S = t.s;
      if (t.type === 'palm') {
        const h = 9 * S + t.v * 1.5, tk = 'palmT' + t.v, top = this.palmTrunks[t.v].userData.top;
        add(tk, t.x, t.y, t.z, 0, t.r, h, h, h);
        add('palmC', t.x + Math.cos(t.r) * top.x * h, t.y + top.y * h - .1, t.z - Math.sin(t.r) * top.x * h, 0, t.r * 3.1, S, S, S, 1);
      } else if (t.type === 'mango' || t.type === 'forest' || t.type === 'savannaTree' || t.type === 'cotton') {
        const big = t.type === 'cotton', h = big ? 16 * S : t.type === 'forest' ? 9 * S : t.type === 'savannaTree' ? 5 * S : 6 * S, cr = big ? 9 * S : t.type === 'forest' ? 4.2 * S : t.type === 'savannaTree' ? 3.4 * S : 4.6 * S;
        add('treeT', t.x, t.y, t.z, 0, t.r, big ? 3 : 1.2, h * .75, big ? 3 : 1.2);
        const dark = t.type === 'forest' || t.type === 'mango';
        add(dark ? 'crownB' : 'crownA', t.x, t.y + h * .7, t.z, 0, t.r, cr, cr * (t.type === 'savannaTree' ? .55 : .8), cr, 1);
        if (t.type === 'forest' && t.v === 2) add('crownA', t.x + 1.5, t.y + h * .55, t.z - 1, 0, t.r + 1, cr * .7, cr * .6, cr * .7, 1);
      } else if (t.type === 'banana') { add('banS', t.x, t.y, t.z, 0, t.r, S, S, S); add('banL', t.x, t.y, t.z, 0, t.r, S, S, S, 1); }
      else add('bush', t.x, t.y + .7 * S, t.z, 0, t.r, 1.4 * S, 1.1 * S, 1.4 * S, 1);
    }
    const cc = new THREE.Color();
    for (const [k, arr] of Object.entries(lists)) {
      const T = this.types[k]; let mesh = this.meshes[k];
      if (!mesh || mesh.instanceMatrix.count < arr.length) {
        if (mesh) { this.scene.remove(mesh); mesh.dispose(); }
        mesh = new THREE.InstancedMesh(T.geo, T.mat, Math.max(64, Math.ceil(arr.length * 1.4))); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
        if (T.depth) mesh.customDepthMaterial = T.depth; this.scene.add(mesh); this.meshes[k] = mesh;
      }
      arr.forEach((mm, i) => { mesh.setMatrixAt(i, mm); if (arr.c) { const tint = .82 + h2(i, 3) * .3; mesh.setColorAt(i, cc.setRGB(tint * (.95 + h2(i, 9) * .1), tint, tint * .9)); } });
      mesh.count = arr.length; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  updateGrass(px, pz) {
    const n = Math.round(3000 * this.Q.grass); if (!n) { this.grass.count = 0; return; }
    if (Math.hypot(px - this.grassCenter.x, pz - this.grassCenter.y) < 14) return; this.grassCenter.set(px, pz);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), R = 75, step = 2.6; let k = 0;
    const gx0 = Math.floor((px - R) / step), gz0 = Math.floor((pz - R) / step), gx1 = Math.floor((px + R) / step), gz1 = Math.floor((pz + R) / step);
    for (let gi = gx0; gi <= gx1 && k < n; gi++) for (let gj = gz0; gj <= gz1 && k < n; gj++) {
      const x = (gi + h2(gi, gj)) * step, z = (gj + h2(gj, gi + 7)) * step; if (Math.hypot(x - px, z - pz) > R) continue;
      if (vn(x / 18, z / 18) < .42 || h2(gi * 3, gj) > .55) continue;
      if (seaAt(x, z) > -25 || urbanAt(x, z) > .45) continue;
      const qd = nearestRoad(x, z); if (qd && qd.d < qd.r.w / 2 + qd.r.sw + 1.6) continue;
      if (hitsSolid(x, z, .6)) continue;
      const h = groundH(x, z), sc = .7 + h2(gi, gj * 5) * .9, tall = latAt(x, z) > 8.9 ? 1.6 : 1;
      this.grass.setMatrixAt(k++, m.compose(v.set(x, h - .05, z), q.setFromAxisAngle(up, h2(gi + 2, gj) * 6.28), s.set(sc * 1.3, sc * tall, sc * 1.3)));
    }
    this.grass.count = k; this.grass.instanceMatrix.needsUpdate = true;
  }
  tick(t) { WIND.value = t; }
}
