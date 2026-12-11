// Terrain: textured ground near the player in streamed chunks, one coarse mesh for distant hills, and the sea.
import * as THREE from 'three';
import { TEX } from './tex.js';
import { WORLD, seaAt, riverAt, urbanAt, latAt, inSL } from './geo.js';
import { clamp, sstep, vn, fbm } from './util.js';

export const CH = 256;
let heightFn = null; // set by setHeightFn (terrain + road corridors)
export function setHeightFn(f) { heightFn = f; }

function splatAt(x, z, h, ny) {
  const ld = -seaAt(x, z), lat = latAt(x, z), urb = urbanAt(x, z), rd = riverAt(x, z), n = vn(x / 130, z / 130), n2 = vn(x / 37 + 11, z / 37);
  let sand = sstep(55 + n * 40, 12, ld) * sstep(5, 1.4, h);
  sand = Math.max(sand, sstep(-.2, -1.5, h));
  let rock = sstep(.82, .62, ny) + sstep(190, 260, h) * .7;
  let dirt = urb * (.9 + n2 * .6) + sstep(14, 4, rd) * .8;
  const north = sstep(8.75, 9.5, lat);
  let forest = (1 - north) * sstep(.45, .7, fbm(x / 600 + 3, z / 600 - 2, 3)) * (1 - urb) * sstep(6, 30, h);
  if (!inSL(x, z)) forest *= 1.2;
  let dry = north * (.6 + n * .4) * (1 - urb * .5);
  let grass = (.35 + (1 - north) * .4) * (1 - urb * .75);
  const s = grass + dry + dirt + sand + rock + forest;
  return [grass / s, dry / s, dirt / s, sand / s, rock / s, forest / s];
}

let holeTex = null;
const holeData = (() => { const nx = Math.ceil((WORLD.x1 - WORLD.x0) / CH), nz = Math.ceil((WORLD.z1 - WORLD.z0) / CH); return { nx, nz, data: new Uint8Array(nx * nz) }; })();

export function terrainMaterial(hole) {
  const m = new THREE.MeshStandardMaterial({ roughness: .96, metalness: 0, normalMap: TEX.terrainN, normalScale: new THREE.Vector2(.7, .7) });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tG: { value: TEX.grass }, tY: { value: TEX.dry }, tD: { value: TEX.dirt }, tS: { value: TEX.sand }, tR: { value: TEX.rock }, tF: { value: TEX.forest }, uTime: TIME });
    if (hole) Object.assign(sh.uniforms, { tHole: { value: holeTex }, uHole: { value: new THREE.Vector4(WORLD.x0, WORLD.z0, CH, 0) }, uHoleN: { value: new THREE.Vector2(holeData.nx, holeData.nz) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 splatA; attribute vec2 splatB; varying vec4 vSA; varying vec2 vSB; varying vec3 vWP;
      ${hole ? 'uniform sampler2D tHole; uniform vec4 uHole; uniform vec2 uHoleN; float holeAt(vec2 p){ vec2 c=(p-uHole.xy)/uHole.z; if(c.x<0.||c.y<0.||c.x>=uHoleN.x||c.y>=uHoleN.y) return 0.; return texture2D(tHole,(floor(c)+.5)/uHoleN).r; }' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSA = splatA; vSB = splatB; vWP = (modelMatrix * vec4(transformed,1.)).xyz;
      ${hole ? 'float hm = min(min(holeAt(vWP.xz+vec2(1.,1.)),holeAt(vWP.xz+vec2(-1.,1.))),min(holeAt(vWP.xz+vec2(1.,-1.)),holeAt(vWP.xz+vec2(-1.,-1.)))); if(hm>.5) transformed.y -= 80.;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tG,tY,tD,tS,tR,tF; uniform float uTime; varying vec4 vSA; varying vec2 vSB; varying vec3 vWP;
      vec3 tri(sampler2D t, vec2 uv){ return mix(texture2D(t, uv).rgb, texture2D(t, uv*.137+.31).rgb, .38); }`)
      .replace('#include <map_fragment>', `
      vec2 tuv = vWP.xz / 7.0;
      vec3 col = tri(tG,tuv)*vSA.x + tri(tY,tuv)*vSA.y + tri(tD,tuv*.9)*vSA.z + tri(tS,tuv*1.3)*vSA.w + tri(tR,tuv*.6)*vSB.x + tri(tF,tuv)*vSB.y;
      float wet = smoothstep(1.3, .35, vWP.y) * step(.25, vSA.w);
      col *= mix(1., .62, wet);
      float foamLine = smoothstep(.55, .15, abs(vWP.y - (.18 + .12*sin(uTime*.9 + vWP.x*.05 + vWP.z*.04))));
      float fn = texture2D(tS, vWP.xz*.21 + uTime*.01).r;
      col = mix(col, vec3(.93,.95,.96), foamLine * smoothstep(.45,.75,fn) * step(.2, vSA.w) * .85);
      diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .35, wet*.8);`);
  };
  m.customProgramCacheKey = () => 'terrain' + (hole ? 'H' : '');
  return m;
}
export const TIME = { value: 0 };

function buildGeo(cx, cz, size, res, skirt) {
  // vertices on a (res+1)^2 grid, heights sampled with a one-cell border for normals
  const n = res + 1, step = size / res, B = n + 2, hs = new Float32Array(B * B);
  for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) hs[j * B + i] = heightFn(cx + (i - 1) * step, cz + (j - 1) * step);
  const nv = n * n + (skirt ? 4 * n : 0);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), sa = new Float32Array(nv * 4), sb = new Float32Array(nv * 2);
  let v = 0;
  const put = (x, y, z, nx, ny, nz, s) => { pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz; uv[v * 2] = x / 9; uv[v * 2 + 1] = z / 9; sa[v * 4] = s[0]; sa[v * 4 + 1] = s[1]; sa[v * 4 + 2] = s[2]; sa[v * 4 + 3] = s[3]; sb[v * 2] = s[4]; sb[v * 2 + 1] = s[5]; return v++; };
  const N = [], S = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h = hs[(j + 1) * B + i + 1], hx = hs[(j + 1) * B + i + 2] - hs[(j + 1) * B + i], hz = hs[(j + 2) * B + i + 1] - hs[j * B + i + 1];
    let nx = -hx, ny = 2 * step, nz = -hz; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const x = cx + i * step, z = cz + j * step, s = splatAt(x, z, h, ny);
    N.push([nx, ny, nz]); S.push(s); put(x, h, z, nx, ny, nz, s);
  }
  const idx = [];
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (skirt) {
    const edges = [[...Array(n).keys()].map(i => i), [...Array(n).keys()].map(i => (n - 1) * n + i), [...Array(n).keys()].map(j => j * n), [...Array(n).keys()].map(j => j * n + n - 1)];
    edges.forEach((e, ei) => {
      const base = v; for (const k of e) { const k3 = k * 3; put(pos[k3], pos[k3 + 1] - 10, pos[k3 + 2], ...N[k], S[k]); }
      for (let q = 0; q < e.length - 1; q++) { const a = e[q], b = e[q + 1], c = base + q, d = base + q + 1; if (ei === 0 || ei === 3) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('splatA', new THREE.BufferAttribute(sa, 4)); g.setAttribute('splatB', new THREE.BufferAttribute(sb, 2)); g.setIndex(idx);
  g.computeBoundingSphere(); return g;
}

export class Terrain {
  constructor(scene, Q) {
    this.scene = scene; this.Q = Q; this.chunks = new Map(); this.queue = [];
    holeTex = new THREE.DataTexture(holeData.data, holeData.nx, holeData.nz, THREE.RedFormat, THREE.UnsignedByteType); holeTex.magFilter = holeTex.minFilter = THREE.NearestFilter; holeTex.needsUpdate = true;
    this.matFine = terrainMaterial(false); this.matCoarse = terrainMaterial(true);
    // coarse whole-world mesh (64 m cells)
    const span = Math.max(WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0);
    const res = Math.round(span / 64), size = res * 64;
    const g = buildGeo(WORLD.x0, WORLD.z0, size, res, false);
    this.coarse = new THREE.Mesh(g, this.matCoarse); this.coarse.receiveShadow = true; this.coarse.frustumCulled = false; scene.add(this.coarse);
    // sea
    const wm = new THREE.MeshStandardMaterial({ color: 0x0f5f86, roughness: .1, metalness: .02, normalMap: TEX.waterN, normalScale: new THREE.Vector2(.35, .35), transparent: true, opacity: .9, envMapIntensity: 1.1 });
    TEX.waterN.repeat.set(900, 900);
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000, 1, 1), wm); this.sea.rotation.x = -Math.PI / 2; this.sea.position.set((WORLD.x0 + WORLD.x1) / 2, 0, (WORLD.z0 + WORLD.z1) / 2); this.sea.renderOrder = 1; scene.add(this.sea);
  }
  key(i, j) { return i * 10000 + j; }
  setQuality(Q) { this.Q = Q; }
  update(px, pz, budget = 2, now = false) {
    const R = this.Q.chunkR, i0 = Math.floor((px - R - WORLD.x0) / CH), i1 = Math.floor((px + R - WORLD.x0) / CH), j0 = Math.floor((pz - R - WORLD.z0) / CH), j1 = Math.floor((pz + R - WORLD.z0) / CH);
    const want = new Set(), list = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (i < 0 || j < 0 || i >= holeData.nx || j >= holeData.nz) continue;
      const cx = WORLD.x0 + (i + .5) * CH, cz = WORLD.z0 + (j + .5) * CH, d = Math.hypot(cx - px, cz - pz);
      if (d > R + CH * .5) continue; const k = this.key(i, j); want.add(k); if (!this.chunks.has(k)) list.push([d, i, j, k]);
    }
    list.sort((a, b) => a[0] - b[0]);
    let made = 0;
    for (const [, i, j, k] of list) { if (!now && made >= budget) break; this.make(i, j, k); made++; }
    let changed = made > 0;
    for (const [k, c] of this.chunks) if (!want.has(k) && Math.hypot(c.cx - px, c.cz - pz) > R + CH * 1.2) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); this.chunks.delete(k); holeData.data[c.j * holeData.nx + c.i] = 0; changed = true; }
    if (changed) holeTex.needsUpdate = true;
  }
  make(i, j, k) {
    const x = WORLD.x0 + i * CH, z = WORLD.z0 + j * CH, g = buildGeo(x, z, CH, this.Q.chunkRes, true);
    const mesh = new THREE.Mesh(g, this.matFine); mesh.receiveShadow = true; this.scene.add(mesh);
    this.chunks.set(k, { mesh, i, j, cx: x + CH / 2, cz: z + CH / 2 }); holeData.data[j * holeData.nx + i] = 255;
  }
  rebuildAll() { for (const [, c] of this.chunks) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); holeData.data[c.j * holeData.nx + c.i] = 0; } this.chunks.clear(); holeTex.needsUpdate = true; }
  tick(dt, t) { TIME.value = t; TEX.waterN.offset.x = t * .004; TEX.waterN.offset.y = t * .0025; }
}
