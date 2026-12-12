// People: smooth skinned characters with painted faces, hair and Salone clothing (lappa, gara, Ankara, jerseys),
// walk/run/idle/talk/sit animations, and the townspeople who fill the streets.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng, clamp, lerp, sstep, h2, angD } from './util.js';

export const SKINS = ['#2e1a12', '#3b2219', '#4a2c1d', '#5a3622', '#6a412a', '#7a4d32', '#8a5a3b', '#9c6b48'];
const BONES = [
  ['root', -1, [0, 0, 0]], ['hips', 0, [0, .98, 0]], ['spine', 1, [0, 1.12, 0]], ['chest', 2, [0, 1.3, 0]], ['neck', 3, [0, 1.5, 0]], ['head', 4, [0, 1.6, 0]],
  ['uaL', 3, [.19, 1.43, 0]], ['faL', 6, [.197, 1.165, 0]], ['haL', 7, [.2, .93, 0]],
  ['uaR', 3, [-.19, 1.43, 0]], ['faR', 9, [-.197, 1.165, 0]], ['haR', 10, [-.2, .93, 0]],
  ['thL', 1, [.095, .94, 0]], ['shL', 12, [.095, .52, 0]], ['ftL', 13, [.095, .085, 0]],
  ['thR', 1, [-.095, .94, 0]], ['shR', 15, [-.095, .52, 0]], ['ftR', 16, [-.095, .085, 0]],
];
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
// atlas regions in a 512 grid: x, y, w, h
const RG = { head: [0, 0, 512, 256], top: [0, 256, 256, 256], bot: [256, 256, 256, 128], skin: [256, 384, 128, 64], shoe: [384, 384, 64, 64], hair: [448, 384, 64, 64], headw: [256, 448, 256, 64] };

// ---------- textures ----------
function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
function mixHex(a, b, t) { const c = new THREE.Color(a).lerp(new THREE.Color(b), t); return '#' + c.getHexString(); }
function pattern(x, X, Y, W, H, kind, c1, c2, rng) {
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip();
  x.fillStyle = c1; x.fillRect(X, Y, W, H);
  const c3 = rng.pick(['#f2c230', '#ffffff', '#111111', '#c0392b', '#1eb53a']);
  if (kind === 'print') {
    const s = W / 5;
    for (let j = -1; j < H / s + 1; j++) for (let i = -1; i < W / s + 1; i++) {
      const cx = X + i * s + (j % 2) * s / 2, cy = Y + j * s;
      x.fillStyle = c2; x.beginPath(); x.arc(cx, cy, s * .36, 0, 7); x.fill();
      x.fillStyle = c3; x.beginPath(); x.arc(cx, cy, s * .2, 0, 7); x.fill();
      x.fillStyle = c1; x.beginPath(); x.arc(cx, cy, s * .09, 0, 7); x.fill();
      x.strokeStyle = c2; x.lineWidth = s * .06; x.beginPath(); x.moveTo(cx + s * .4, cy + s * .25); x.quadraticCurveTo(cx + s * .5, cy + s * .5, cx + s * .25, cy + s * .55); x.stroke();
    }
  } else if (kind === 'gara') {
    for (let k = 0; k < 26; k++) { const cx = X + rng.next() * W, cy = Y + rng.next() * H, r = W * (.05 + rng.next() * .1); const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c2); g.addColorStop(.55, mixHex(c2, c1, .4)); g.addColorStop(1, c1 + '00'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.strokeStyle = mixHex(c2, c1, .3); x.lineWidth = 1.5; for (let q = 1; q < 4; q++) { x.beginPath(); x.arc(cx, cy, r * q / 4, 0, 7); x.stroke(); } }
  } else if (kind === 'jersey') {
    x.fillStyle = c2; x.fillRect(X, Y + H * .08, W, H * .07); x.fillRect(X + W * .1, Y, W * .06, H); x.fillRect(X + W * .84, Y, W * .06, H);
    x.font = `800 ${H * .32}px "Baloo 2", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c2; x.fillText(String(rng.i(2, 23)), X + W * .75, Y + H * .5);
  } else if (kind === 'shirt') {
    x.fillStyle = shade(c1, .85); x.fillRect(X + W * .24, Y, W * .02, H); x.fillStyle = shade(c1, 1.1); for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(X + W * .25, Y + H * (.15 + i * .14), 2, 0, 7); x.fill(); }
    x.strokeStyle = shade(c1, .8); x.lineWidth = 2; x.strokeRect(X + W * .32, Y + H * .3, W * .1, H * .12);
  } else if (kind === 'kaftan') {
    x.strokeStyle = c2; x.lineWidth = 3; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(X + W * .25 - 10 - i * 4, Y); x.lineTo(X + W * .25, Y + H * (.28 + i * .03)); x.lineTo(X + W * .25 + 10 + i * 4, Y); x.stroke(); }
  } else if (kind === 'denim') {
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${rng.next() * .08})`; x.fillRect(X + rng.next() * W, Y + rng.next() * H, 2, 1); }
    x.strokeStyle = '#c9a227'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X + W * .25, Y); x.lineTo(X + W * .25, Y + H); x.moveTo(X + W * .75, Y); x.lineTo(X + W * .75, Y + H); x.stroke();
  } else if (kind === 'stripe') { x.fillStyle = c2; for (let i = 0; i < 8; i++) x.fillRect(X, Y + i * H / 8, W, H / 16); }
  // folds and noise
  for (let i = 0; i < 18; i++) { const g = x.createLinearGradient(X + rng.next() * W, Y, X + rng.next() * W, Y + H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X, Y, W, H); }
  x.restore();
}
function drawFace(x, X, Y, L, rng) {
  const W = 512, H = 256, sk = L.skin, cx = X + 128, ey = Y + 121;
  const g = x.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, shade(sk, .9)); g.addColorStop(.5, sk); g.addColorStop(1, shade(sk, .8)); x.fillStyle = g; x.fillRect(X, Y, W, H);
  // side/back shading
  const sg = x.createLinearGradient(X, 0, X + W, 0); for (const [o, a] of [[0, .15], [.25, 0], [.5, .15], [.75, .25], [1, .15]]) sg.addColorStop(o, `rgba(0,0,0,${a})`); x.fillStyle = sg; x.fillRect(X, Y, W, H);
  // cheek highlights, jaw shadow
  for (const s of [-1, 1]) { const rg = x.createRadialGradient(cx + s * 32, ey + 22, 0, cx + s * 32, ey + 22, 26); rg.addColorStop(0, 'rgba(255,220,190,0.12)'); rg.addColorStop(1, 'rgba(255,220,190,0)'); x.fillStyle = rg; x.fillRect(cx + s * 32 - 26, ey - 4, 52, 52); }
  const jg = x.createLinearGradient(0, ey + 40, 0, ey + 75); jg.addColorStop(0, 'rgba(0,0,0,0)'); jg.addColorStop(1, 'rgba(0,0,0,0.22)'); x.fillStyle = jg; x.fillRect(cx - 70, ey + 40, 140, 40);
  // nose
  const ng = x.createLinearGradient(cx - 12, 0, cx + 12, 0); ng.addColorStop(0, 'rgba(0,0,0,0.12)'); ng.addColorStop(.5, 'rgba(255,230,200,0.10)'); ng.addColorStop(1, 'rgba(0,0,0,0.12)'); x.fillStyle = ng; x.fillRect(cx - 12, ey + 2, 24, 22);
  x.fillStyle = shade(sk, .45); for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 7, ey + 25, 4.2, 2.6, 0, 0, 7); x.fill(); }
  // eyes
  for (const s of [-1, 1]) {
    const ex = cx + s * 25;
    x.fillStyle = shade(sk, .7); x.beginPath(); x.ellipse(ex, ey, 13, 7, 0, 0, 7); x.fill();
    x.fillStyle = '#ece6dc'; x.beginPath(); x.ellipse(ex, ey + .5, 10, 4.6, 0, 0, 7); x.fill();
    x.fillStyle = L.eyes || '#2a170c'; x.beginPath(); x.arc(ex + s * .5, ey + .5, 4.4, 0, 7); x.fill();
    x.fillStyle = '#050302'; x.beginPath(); x.arc(ex + s * .5, ey + .5, 2, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(ex + s * .5 + 1.3, ey - .8, 1.1, 0, 7); x.fill();
    x.strokeStyle = shade(sk, .3); x.lineWidth = L.fem ? 2.6 : 2; x.beginPath(); x.ellipse(ex, ey + .5, 10.5, 5, 0, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
    x.strokeStyle = L.grey ? '#9a9a9a' : '#120b07'; x.lineWidth = L.fem ? 2.4 : 3.6; x.beginPath(); x.moveTo(ex - 12, ey - 10 + (s > 0 ? 1 : 0)); x.quadraticCurveTo(ex, ey - 15, ex + 12, ey - 10 - (s > 0 ? 0 : 1)); x.stroke();
  }
  if (L.glasses) {
    x.strokeStyle = '#111111'; x.lineWidth = 3.2;
    for (const s of [-1, 1]) {
      const ex = cx + s * 25;
      x.beginPath(); x.ellipse(ex, ey + .5, 15, 9, 0, 0, 7); x.stroke();
    }
    x.beginPath(); x.moveTo(cx - 10, ey); x.lineTo(cx + 10, ey); x.stroke();
    x.beginPath(); x.moveTo(cx - 40, ey - 2); x.lineTo(cx - 55, ey - 6); x.moveTo(cx + 40, ey - 2); x.lineTo(cx + 55, ey - 6); x.stroke();
  }
  // mouth
  const my = ey + 40, lipU = mixHex(shade(sk, .55), '#5a1e1e', L.fem && L.lip ? .45 : .15), lipL = mixHex(shade(sk, .78), '#7a3a34', L.fem && L.lip ? .5 : .2);
  x.fillStyle = lipU; x.beginPath(); x.moveTo(cx - 16, my); x.quadraticCurveTo(cx - 7, my - 6, cx, my - 3); x.quadraticCurveTo(cx + 7, my - 6, cx + 16, my); x.quadraticCurveTo(cx, my + 1, cx - 16, my); x.fill();
  x.fillStyle = lipL; x.beginPath(); x.moveTo(cx - 15, my + .5); x.quadraticCurveTo(cx, my + 10, cx + 15, my + .5); x.quadraticCurveTo(cx, my + 2, cx - 15, my + .5); x.fill();
  x.strokeStyle = shade(sk, .3); x.lineWidth = 1.4; x.beginPath(); x.moveTo(cx - 16, my); x.quadraticCurveTo(cx, my + 2, cx + 16, my); x.stroke();
  if (L.moustache) {
    x.fillStyle = '#120b07';
    x.beginPath(); x.moveTo(cx - 18, my - 5); x.quadraticCurveTo(cx - 8, my - 12, cx, my - 6); x.quadraticCurveTo(cx + 8, my - 12, cx + 18, my - 5); x.quadraticCurveTo(cx + 8, my - 3, cx, my - 5); x.quadraticCurveTo(cx - 8, my - 3, cx - 18, my - 5); x.fill();
  }
  // beard
  if (L.beard) { x.fillStyle = L.grey ? 'rgba(200,200,200,.55)' : 'rgba(18,11,7,.55)'; for (let i = 0; i < 420; i++) { const a = rng.r(-1.2, 1.2), r = rng.r(36, 60); const px = cx + Math.sin(a) * r * 1.05, py = my - 6 + Math.cos(a) * r * .55; if (py < my - 4 && Math.abs(px - cx) < 22) continue; x.fillRect(px, py, 1.6, 1.6); } for (let i = 0; i < 80; i++) x.fillRect(cx - 15 + rng.r(0, 30), my - 9 + rng.r(0, 3), 1.6, 1.6); }
  if (L.old) { x.strokeStyle = shade(sk, .6); x.lineWidth = 1; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx + s * 12, ey + 22); x.quadraticCurveTo(cx + s * 22, ey + 34, cx + s * 18, my + 4); x.stroke(); } }
  // ears (sides)
  for (const ux of [X + 2, X + 256 - 2]) { x.fillStyle = shade(sk, .8); x.beginPath(); x.ellipse(ux, ey + 6, 9, 16, 0, 0, 7); x.fill(); }
  // hair
  const hc = L.grey ? '#8e8e8e' : '#110b08';
  if (L.hair !== 'bald' && L.hair !== 'none') {
    x.fillStyle = hc; x.beginPath(); x.moveTo(X, Y);
    const hl = L.hair === 'braids' || L.hair === 'afro' ? 44 : 36;
    for (let i = 0; i <= 64; i++) { const u = i / 64, px = X + u * W, du = Math.min(Math.abs(u - .25), Math.abs(u - 1.25)); let py; if (du < .14) py = ey - hl + (du / .14) ** 2 * 20; else py = ey - hl + 20 + (du - .14) * 230; py = Math.min(py, ey + 30); x.lineTo(px, Y + Math.max(0, py - Y)); }
    x.lineTo(X + W, Y); x.closePath(); x.fill();
    if (L.hair === 'braids' || L.hair === 'dreads') { x.strokeStyle = shade(hc, 2.6); x.lineWidth = L.hair === 'dreads' ? 2 : 1.2; for (let i = 0; i < 26; i++) { const px = X + i * W / 26; x.beginPath(); x.moveTo(px, Y); x.lineTo(px + (L.hair === 'dreads' ? 9 : 6), ey - 20); x.stroke(); } }
    else { for (let i = 0; i < 1800; i++) { const px = X + rng.next() * W, py = Y + rng.next() * (ey - 30 - Y); x.fillStyle = `rgba(255,255,255,${rng.next() * .05})`; x.fillRect(px, py, 2, 2); } }
  }
}
export function buildAtlas(L, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.scale(size / 512, size / 512);
  const rng = new Rng(L.seed || 7);
  drawFace(x, 0, 0, L, rng);
  const topKind = { tee: 'plain', print: 'print', gara: 'gara', jersey: 'jersey', shirt: 'shirt', kaftan: 'kaftan', gown: L.gownPat || 'print', uniform: 'shirt', stripe: 'stripe' }[L.top] || 'plain';
  pattern(x, ...RG.top, topKind, L.c1, L.c2, rng);
  const botKind = L.lower === 'jeans' ? 'denim' : L.lower === 'skirt' || L.lower === 'lappa' ? (L.lappaPat || 'print') : 'plain';
  pattern(x, ...RG.bot, botKind, L.lower === 'jeans' ? '#2f4a73' : L.lc, L.c2, rng);
  x.fillStyle = L.skin; x.fillRect(...RG.skin); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(0,0,0,${rng.next() * .05})`; x.fillRect(RG.skin[0] + rng.next() * 128, RG.skin[1] + rng.next() * 64, 2, 2); }
  x.fillStyle = L.shoe || '#2a2622'; x.fillRect(...RG.shoe);
  if (L.shoePattern) {
    x.fillStyle = '#f2f2f2';
    for (let i = 0; i < 7; i++) {
      x.beginPath(); x.moveTo(RG.shoe[0] + i * 10, RG.shoe[1]); x.lineTo(RG.shoe[0] + i * 10 + 7, RG.shoe[1] + 64); x.lineTo(RG.shoe[0] + i * 10 + 12, RG.shoe[1] + 64); x.lineTo(RG.shoe[0] + i * 10 + 5, RG.shoe[1]); x.fill();
    }
  }
  x.fillStyle = L.grey ? '#8e8e8e' : '#110b08'; x.fillRect(...RG.hair); for (let i = 0; i < 200; i++) { x.fillStyle = `rgba(255,255,255,${rng.next() * .08})`; x.fillRect(RG.hair[0] + rng.next() * 64, RG.hair[1] + rng.next() * 64, 2, 2); }
  pattern(x, ...RG.headw, L.head === 'headtie' ? 'print' : 'plain', L.hc, L.c2, rng);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  if (L.photoFace) {
    const photo = new Image();
    photo.onload = () => {
      x.save(); x.beginPath(); x.rect(...RG.head); x.clip();
      x.drawImage(photo, 0, 0, 512, 256);
      x.restore(); t.needsUpdate = true;
    };
    photo.src = L.photoFace;
  }
  return t;
}

// ---------- geometry ----------
function part(geo, region, weights, mtx) {
  let g = geo.index ? geo.toNonIndexed() : geo; if (mtx) g.applyMatrix4(mtx);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(.5), 2));
  const [rx, ry, rw, rh] = RG[region], uv = g.attributes.uv, p = g.attributes.position, n = p.count;
  for (let i = 0; i < n; i++) uv.setXY(i, (rx + clamp(uv.getX(i), .01, .99) * rw) / 512, 1 - (ry + (1 - clamp(uv.getY(i), .01, .99)) * rh) / 512);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const w = weights(p.getX(i), p.getY(i), p.getZ(i)); let k = 0, tot = 0; for (const [b, v] of w) { if (k < 4 && v > .001) { si[i * 4 + k] = b; sw[i * 4 + k] = v; tot += v; k++; } } for (let q = 0; q < k; q++) sw[i * 4 + q] /= tot || 1; if (!k) { si[i * 4] = 0; sw[i * 4] = 1; } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
  return g;
}
const T = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));
const one = b => () => [[BI[b], 1]];
const blendY = (lo, hi, a, b) => (x, y) => { const t = sstep(lo, hi, y); return [[BI[a], 1 - t], [BI[b], t]]; };
function lathe(profile, seg, depth) { const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(1, 1, depth); return g; }

function bodyGeometry(L) {
  const P = [], fem = !!L.fem, longSleeve = L.top === 'kaftan' || L.top === 'gown' || L.top === 'shirt' && L.sleeve === 'long';
  const torsoW = (x, y) => { const wh = sstep(1.12, .98, y), wc = sstep(1.18, 1.34, y), wn = sstep(1.47, 1.53, y); const ws = clamp(1 - wh - wc, 0, 1); return [[BI.hips, wh], [BI.spine, ws], [BI.chest, wc * (1 - wn)], [BI.neck, wn]]; };
  const torsoProf = fem ? [[.06, .975], [.168, .985], [.16, 1.04], [.135, 1.1], [.14, 1.18], [.158, 1.26], [.165, 1.33], [.17, 1.4], [.16, 1.45], [.12, 1.49], [.055, 1.515]] : [[.06, .975], [.162, .985], [.155, 1.05], [.15, 1.12], [.16, 1.22], [.178, 1.32], [.184, 1.4], [.172, 1.45], [.13, 1.49], [.06, 1.515]];
  P.push(part(lathe(torsoProf, 22, .62), 'top', torsoW));
  if (fem) for (const s of [-1, 1]) P.push(part(new THREE.SphereGeometry(.062, 12, 9), 'top', one('chest'), T(s * .062, 1.3, .072, 1, .85, .75)));
  const pelvis = fem ? [[.06, .84], [.14, .845], [.178, .9], [.172, .96], [.168, .99]] : [[.06, .84], [.13, .845], [.162, .9], [.165, .96], [.162, .99]];
  const lowerIsGown = L.top === 'gown' || L.top === 'kaftan';
  P.push(part(lathe(pelvis, 22, .66), lowerIsGown ? 'top' : 'bot', (x, y) => { const s = x > 0 ? 'thL' : 'thR'; const t = sstep(.93, .86, y) * .45; return [[BI.hips, 1 - t], [BI[s], t]]; }));
  for (const s of [-1, 1]) { const sL = s > 0 ? 'L' : 'R'; P.push(part(new THREE.SphereGeometry(.062, 12, 9), 'top', (x, y) => [[BI.chest, .5], [BI['ua' + sL], .5]], T(s * .168, 1.425, 0, 1, .9, .95))); }
  P.push(part(new THREE.CylinderGeometry(.047, .054, .17, 14, 2, true), 'skin', blendY(1.5, 1.6, 'neck', 'head'), T(0, 1.555, .005)));
  // head
  const head = new THREE.SphereGeometry(.108, 28, 20); const hp = head.attributes.position;
  for (let i = 0; i < hp.count; i++) { let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); if (y < 0) { x *= 1 - (-y / .108) * .16; z *= 1 - (-y / .108) * .06; } if (z > 0 && y < .02 && y > -.07) z *= 1.04; hp.setXYZ(i, x, y, z); }
  P.push(part(head, 'head', one('head'), T(0, 1.688, .008, 1, 1.16, 1.06)));
  P.push(part(new THREE.SphereGeometry(.021, 10, 8), 'skin', one('head'), T(0, 1.676, .116, 1.05, 1.25, 1.1)));
  for (const s of [-1, 1]) P.push(part(new THREE.SphereGeometry(.024, 8, 6), 'skin', one('head'), T(s * .105, 1.692, .004, .45, 1, .75)));
  if (L.hair === 'afro') P.push(part(new THREE.SphereGeometry(.122, 18, 12, 0, Math.PI * 2, 0, Math.PI * .58), 'hair', one('head'), T(0, 1.72, -.008, 1.04, 1.05, 1.08)));
  if (L.hair === 'bun') P.push(part(new THREE.SphereGeometry(.05, 10, 8), 'hair', one('head'), T(0, 1.8, -.07)));
  if (L.hair === 'dreads') {
    for (let i = 0; i < 10; i++) {
      const a = i / 9 * Math.PI * 2;
      P.push(part(new THREE.CapsuleGeometry(.012, .12, 3, 6), 'hair', one('head'),
        T(Math.cos(a) * .09, 1.69 - (i % 3) * .025, Math.sin(a) * .09, 1, 1, 1, .2)));
    }
  }
  // headwear
  if (L.head === 'cap') { P.push(part(new THREE.SphereGeometry(.116, 18, 10, 0, Math.PI * 2, 0, Math.PI * .5), 'headw', one('head'), T(0, 1.735, 0, 1, .82, 1.05))); P.push(part(new THREE.CylinderGeometry(.09, .1, .012, 16, 1, false, -Math.PI / 2, Math.PI), 'headw', one('head'), T(0, 1.745, .1, 1, 1, 1.15))); }
  if (L.head === 'kufi') P.push(part(new THREE.CylinderGeometry(.112, .114, .085, 18, 1, false), 'headw', one('head'), T(0, 1.77, -.005, 1, 1, 1.05)));
  if (L.head === 'headtie') { P.push(part(new THREE.SphereGeometry(.13, 18, 12, 0, Math.PI * 2, 0, Math.PI * .62), 'headw', one('head'), T(0, 1.74, -.02, 1.08, 1.05, 1.15))); P.push(part(new THREE.TorusGeometry(.07, .035, 8, 14), 'headw', one('head'), T(.03, 1.86, -.05, 1.1, 1, 1))); }
  if (L.head === 'hijab') { P.push(part(new THREE.SphereGeometry(.125, 20, 14, Math.PI / 2 + .95, Math.PI * 2 - 1.9, 0, Math.PI * .8), 'headw', one('head'), T(0, 1.69, .0, 1, 1.18, 1.1))); P.push(part(lathe([[.13, 1.42], [.2, 1.43], [.17, 1.52], [.1, 1.6]], 20, .75), 'headw', blendY(1.45, 1.58, 'chest', 'head'))); }
  if (L.head === 'hat') { P.push(part(new THREE.CylinderGeometry(.21, .21, .012, 22), 'headw', one('head'), T(0, 1.77, 0))); P.push(part(new THREE.CylinderGeometry(.1, .115, .1, 18), 'headw', one('head'), T(0, 1.82, 0))); }
  // arms
  for (const s of [-1, 1]) {
    const sL = s > 0 ? 'L' : 'R', ua = 'ua' + sL, fa = 'fa' + sL, ha = 'ha' + sL;
    const armW = (x, y) => { const t = sstep(1.2, 1.13, y), sh = sstep(1.39, 1.45, y) * .4; return [[BI[ua], (1 - t) * (1 - sh)], [BI.chest, sh], [BI[fa], t]]; };
    P.push(part(new THREE.CapsuleGeometry(.047, .2, 4, 12), longSleeve ? 'top' : 'skin', armW, T(s * .19, 1.3, 0)));
    if (!longSleeve && L.top !== 'vest') P.push(part(new THREE.CylinderGeometry(.06, .056, .15, 14, 1, true), 'top', armW, T(s * .19, 1.37, 0)));
    const foreW = (x, y) => { const t = sstep(.97, .92, y), e = sstep(1.12, 1.17, y) * .5; return [[BI[fa], (1 - t) * (1 - e)], [BI[ua], e], [BI[ha], t]]; };
    P.push(part(new THREE.CapsuleGeometry(.039, .19, 4, 12), longSleeve ? 'top' : 'skin', foreW, T(s * .197, 1.05, 0)));
    P.push(part(new THREE.SphereGeometry(.046, 10, 8), 'skin', one(ha), T(s * .2, .875, .006, .55, 1.15, .95)));
    P.push(part(new THREE.CapsuleGeometry(.012, .035, 3, 6), 'skin', one(ha), T(s * .192, .88, .04, 1, 1, 1, .4)));
    if (L.watch && s < 0) P.push(part(new THREE.CylinderGeometry(.05, .05, .025, 12), 'shoe', one(ha), T(s * .2, .875, .006, 1, 1, 1, Math.PI / 2)));
  }
  // legs
  const skirt = L.lower === 'skirt' || L.lower === 'lappa';
  const legReg = (part) => L.lower === 'trousers' || L.lower === 'jeans' ? 'bot' : L.lower === 'shorts' ? (part === 'th' ? 'bot' : 'skin') : 'skin';
  for (const s of [-1, 1]) {
    const sL = s > 0 ? 'L' : 'R', th = 'th' + sL, sh = 'sh' + sL, ft = 'ft' + sL;
    const thW = (x, y) => { const h = sstep(.88, .96, y) * .35, k = sstep(.57, .5, y); return [[BI[th], (1 - k) * (1 - h)], [BI.hips, h], [BI[sh], k]]; };
    P.push(part(new THREE.CylinderGeometry(fem ? .085 : .08, .058, .44, 16, 3, true), legReg('th'), thW, T(s * .095, .73, 0)));
    P.push(part(new THREE.SphereGeometry(.059, 12, 8), legReg('th'), thW, T(s * .095, .52, .004)));
    const shW = (x, y) => { const k = sstep(.55, .5, y) < 1 ? 0 : 0, a = sstep(.13, .07, y); return [[BI[sh], 1 - a], [BI[ft], a]]; };
    P.push(part(new THREE.CylinderGeometry(.057, .04, .43, 14, 3, true), legReg('sh'), shW, T(s * .095, .3, 0)));
    P.push(part(new THREE.SphereGeometry(.06, 12, 8), 'shoe', one(ft), T(s * .095, .045, .045, .78, .55, 1.95)));
    if (L.socks) P.push(part(new THREE.CylinderGeometry(.048, .052, .105, 12), 'shoe', one(ft), T(s * .095, .08, .045)));
  }
  if (skirt) {
    const long = L.lower === 'lappa';
    const prof = long ? [[.165, 1.0], [.2, .86], [.235, .55], [.26, .25], [.27, .1]] : [[.165, 1.0], [.2, .86], [.235, .62], [.255, .45]];
    P.push(part(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24).scale(1, 1, .8), 'bot', (x, y) => { const t = sstep(.92, .5, y) * .5, sd = x > 0 ? 'thL' : 'thR'; return [[BI.hips, 1 - t], [BI[sd], t]]; }));
  }
  if (lowerIsGown) {
    const prof = [[.17, 1.0], [.21, .8], [.25, .45], [.27, .1]];
    P.push(part(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24).scale(1, 1, .8), 'top', (x, y) => { const t = sstep(.92, .5, y) * .45, sd = x > 0 ? 'thL' : 'thR'; return [[BI.hips, 1 - t], [BI[sd], t]]; }));
  }
  if (L.bag) {
    P.push(part(new THREE.BoxGeometry(.18, .25, .12), 'top', one('chest'), T(.17, 1.14, .02, 1, 1, 1, -.7)));
  }
  const g = BGU.mergeGeometries(P); g.computeVertexNormals();
  return g;
}

// ---------- Person ----------
export class Person {
  constructor(look, { atlas = 256, cast = true } = {}) {
    this.look = look; this.group = new THREE.Group();
    const bones = BONES.map(([name, , p]) => { const b = new THREE.Bone(); b.name = name; return b; });
    BONES.forEach(([, parent, p], i) => { const pp = parent >= 0 ? BONES[parent][2] : [0, 0, 0]; bones[i].position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); if (parent >= 0) bones[parent].add(bones[i]); });
    this.bones = Object.fromEntries(bones.map(b => [b.name, b]));
    this.base = Object.fromEntries(bones.map(b => [b.name, b.position.clone()]));
    const geo = bodyGeometry(look);
    this.tex = buildAtlas(look, atlas);
    this.mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: .72, metalness: 0 });
    const mesh = new THREE.SkinnedMesh(geo, this.mat); mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.mesh = mesh; this.group.add(mesh);
    const hgt = look.height || 1; this.group.scale.setScalar(hgt * (look.kid ? .72 : 1));
    if (look.load) this.addLoad(look.load);
    this.phase = Math.random() * 6; this.blink = 0; this.state = 'idle';
  }
  addLoad(kind) {
    const g = new THREE.Group(); const basin = new THREE.Mesh(new THREE.CylinderGeometry(.24, .17, .1, 16, 1, true), new THREE.MeshStandardMaterial({ color: ['#d35400', '#2e86c1', '#c0392b', '#ecf0f1'][Math.floor(Math.random() * 4)], side: THREE.DoubleSide, roughness: .4, metalness: .3 }));
    g.add(basin); const fruitM = new THREE.MeshStandardMaterial({ color: kind === 'fish' ? '#9aa7b0' : kind === 'bread' ? '#d4a15a' : '#f39c12', roughness: .6 });
    for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), fruitM); f.position.set(Math.cos(i * 2.4) * .13 * (i % 3 ? 1 : .3), .06 + (i > 6 ? .05 : 0), Math.sin(i * 2.4) * .13 * (i % 3 ? 1 : .3)); g.add(f); }
    g.position.set(0, .22, -.01); this.bones.head.add(g); this.load = g;
  }
  dispose() { this.group.removeFromParent(); this.mesh.geometry.dispose(); this.tex.dispose(); this.mat.dispose(); if (this.load) this.load.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  pose(state, dt, speed = 0) {
    const B = this.bones, b = this.base; this.state = state;
    // arrested (police.js): stand, walk or sit with the hands cuffed behind the back
    const cuffed = state === 'cuffed' || state === 'cuffwalk' || state === 'cuffsit';
    if (state === 'cuffwalk') state = 'walk'; else if (state === 'cuffsit') state = 'sit';
    for (const k in B) B[k].rotation.set(0, 0, 0);
    B.hips.position.copy(b.hips);
    const run = speed > 4.5, A = state === 'walk' ? clamp(.25 + speed * .11, .25, run ? .85 : .55) : 0;
    if (state === 'walk') {
      this.phase += dt * (run ? speed * 1.15 : 2.1 + speed * 1.05);
      const p = this.phase, s = Math.sin(p), c = Math.cos(p);
      B.thL.rotation.x = -s * A; B.thR.rotation.x = s * A;
      B.shL.rotation.x = Math.max(0, c) * A * 1.6 + .05; B.shR.rotation.x = Math.max(0, -c) * A * 1.6 + .05;
      B.ftL.rotation.x = -B.thL.rotation.x * .3 - .1 * Math.max(0, -c); B.ftR.rotation.x = -B.thR.rotation.x * .3 - .1 * Math.max(0, c);
      B.hips.position.y = b.hips.y - .018 - Math.abs(Math.cos(p)) * -.02 - (run ? .03 : 0);
      B.hips.rotation.y = s * .09; B.spine.rotation.y = -s * .07; B.chest.rotation.y = -s * .05; B.spine.rotation.x = run ? .18 : .04;
      if (!this.load) { B.uaL.rotation.x = s * A * .9; B.uaR.rotation.x = -s * A * .9; B.faL.rotation.x = -.25 - Math.max(0, s) * .35 * A - (run ? .9 : 0); B.faR.rotation.x = -.25 - Math.max(0, -s) * .35 * A - (run ? .9 : 0); }
      B.uaL.rotation.z = .07; B.uaR.rotation.z = -.07; B.head.rotation.y = -s * .04;
    } else if (state === 'sit' || state === 'ride') {
      B.hips.position.y = b.hips.y - (state === 'ride' ? .05 : .45);
      B.thL.rotation.x = B.thR.rotation.x = -1.45; B.shL.rotation.x = B.shR.rotation.x = state === 'ride' ? 1.25 : 1.45; B.thL.rotation.z = .12; B.thR.rotation.z = -.12;
      if (state === 'ride') { B.uaL.rotation.x = B.uaR.rotation.x = -.95; B.faL.rotation.x = B.faR.rotation.x = -.55; B.uaL.rotation.z = .25; B.uaR.rotation.z = -.25; B.spine.rotation.x = .18; }
      else { B.uaL.rotation.x = B.uaR.rotation.x = -.2; B.faL.rotation.x = B.faR.rotation.x = -1.1; B.uaL.rotation.z = .1; B.uaR.rotation.z = -.1; }
      this.phase += dt;
    } else {
      this.phase += dt; const br = Math.sin(this.phase * 1.6) * .015;
      B.chest.rotation.x = br; B.uaL.rotation.z = .1 + br; B.uaR.rotation.z = -.1 - br; B.faL.rotation.x = B.faR.rotation.x = -.12;
      B.thL.rotation.z = .03; B.thR.rotation.z = -.03; B.head.rotation.y = Math.sin(this.phase * .35) * .3;
      if (state === 'talk') { B.faR.rotation.x = -1.1 + Math.sin(this.phase * 4) * .25; B.uaR.rotation.x = -.35; B.uaR.rotation.z = -.25; B.head.rotation.x = Math.sin(this.phase * 3) * .05; }
      if (state === 'wave') { B.uaR.rotation.z = -2.5; B.faR.rotation.z = Math.sin(this.phase * 9) * .5; }
      if (state === 'dodge') { B.uaL.rotation.z = 1.3; B.uaR.rotation.z = -1.3; B.spine.rotation.x = -.2; }
      if (state === 'punch') { B.uaR.rotation.x = -1.55; B.faR.rotation.x = -.15; B.uaL.rotation.x = -.9; B.faL.rotation.x = -1.5; B.spine.rotation.y = .35; B.spine.rotation.x = .12; }
      if (state === 'fight') { B.uaL.rotation.x = -.9; B.faL.rotation.x = -1.5; B.uaR.rotation.x = -.8; B.faR.rotation.x = -1.6; B.spine.rotation.x = .14; B.thL.rotation.x = -.15; B.thR.rotation.x = .2; }
      if (state === 'hurt') { B.spine.rotation.x = .5; B.head.rotation.x = .45; B.uaL.rotation.z = 1.0; B.uaR.rotation.z = -1.0; B.thL.rotation.x = -.3; }
    }
    if (this.load) { B.uaR.rotation.z = -2.6; B.uaR.rotation.x = -.1; B.faR.rotation.z = 1.05; B.faR.rotation.x = 0; }
    if (cuffed) {
      B.uaL.rotation.set(.5, 0, -.12); B.uaR.rotation.set(.5, 0, .12);
      B.faL.rotation.set(-.35, 0, -1.25); B.faR.rotation.set(-.35, 0, 1.25);
      B.head.rotation.x = .2; B.spine.rotation.x = state === 'walk' ? .1 : .06;
      if (state === 'sit') { B.shL.rotation.x = B.shR.rotation.x = .25; }   // on the floor of the pickup: legs out in front
    }
  }
}

// ---------- looks ----------
const PRINT_C = ['#d35400', '#c0392b', '#1f618d', '#117a65', '#7d3c98', '#b9770e', '#1e8449', '#a93226', '#2e4053', '#f39c12'];
const BRIGHT = ['#f1c40f', '#ffffff', '#e74c3c', '#2ecc71', '#3498db', '#f39c12', '#ecf0f1', '#9b59b6'];
export function randomLook(rng, tpl) {
  const fem = tpl ? !!tpl.fem : rng.chance(.5), old = rng.chance(.12), kid = !tpl && rng.chance(.1);
  const L = { name: tpl?.name || 'Person', seed: rng.i(1, 1e6), fem, old, kid, skin: rng.pick(SKINS), grey: old && rng.chance(.7), beard: !fem && !kid && rng.chance(.35), lip: fem && rng.chance(.4), height: rng.r(.93, 1.06) };
  if (fem) {
    L.top = rng.pick(['print', 'print', 'gara', 'tee', 'gown', 'stripe']); L.lower = L.top === 'gown' ? 'trousers' : rng.pick(['lappa', 'lappa', 'skirt', 'jeans', 'trousers']);
    L.head = rng.pick(['headtie', 'headtie', 'hijab', 'none', 'none']); L.hair = L.head === 'none' ? rng.pick(['braids', 'bun', 'afro', 'braids']) : 'short';
    L.load = !kid && rng.chance(.2) ? rng.pick(['fruit', 'fish', 'bread']) : null;
  } else {
    L.top = rng.pick(['tee', 'tee', 'shirt', 'jersey', 'print', 'kaftan', 'gara']); L.lower = L.top === 'kaftan' ? 'trousers' : rng.pick(['trousers', 'jeans', 'jeans', 'shorts']);
    L.head = rng.pick(['none', 'none', 'cap', 'kufi', 'none']); L.hair = rng.pick(['short', 'short', 'bald', 'short']);
  }
  if (kid) { L.top = rng.pick(['uniform', 'tee']); L.lower = fem ? 'skirt' : 'shorts'; L.head = 'none'; L.load = null; }
  L.c1 = L.top === 'gara' ? rng.pick(['#1b2f6b', '#4a235a', '#7b3f00', '#0e6655']) : L.top === 'uniform' ? '#f4f6f7' : L.top === 'jersey' ? rng.pick(['#1eb53a', '#0072c6', '#c0392b', '#f1c40f', '#ffffff']) : rng.pick(L.top === 'tee' ? [...BRIGHT, '#2c3e50', '#7f8c8d'] : PRINT_C);
  L.c2 = L.top === 'gara' ? rng.pick(['#aed6f1', '#f9e79f', '#fdebd0', '#d2b4de']) : rng.pick(BRIGHT);
  L.lc = L.lower === 'lappa' || L.lower === 'skirt' ? rng.pick(PRINT_C) : kid ? rng.pick(['#1f5fa8', '#145a32', '#7b241c']) : rng.pick(['#1c2833', '#4d5656', '#784212', '#283747', '#f5f5f5', '#212f3d']);
  L.hc = rng.pick([...PRINT_C, '#ffffff', '#000000']); L.shoe = rng.pick(['#2a2622', '#1a1a1a', '#6e2c00', '#1f618d', '#d0d3d4']);
  if (tpl) { for (const k of ['top', 'lower', 'head', 'hair', 'c1', 'c2', 'lc', 'hc', 'load', 'fem']) if (tpl[k] !== undefined && tpl[k] !== 'any') L[k] = tpl[k]; }
  return L;
}
export const DEF_YOU = {
  name: 'You', fem: false, photoNPC: true, skin: '#5a3622', top: 'vest', c1: '#f7f7f7', c2: '#f7f7f7',
  lower: 'shorts', lc: '#e7e7e7', head: 'none', hair: 'dreads', beard: true,
  moustache: true, glasses: true, watch: true, bag: true, socks: true,
  shoePattern: true, load: null, height: 1, shoe: '#111111', seed: 11,
};
export const DEF_TPL = [
  { name: 'Market woman', fem: true, top: 'print', lower: 'lappa', head: 'headtie', load: 'fruit', weight: 4, lines: ['Kushɛ! Buy fresh pepe!', 'Aw di bodi?', 'Mi orinch swit o!'] },
  { name: 'Gara seller', fem: true, top: 'gara', lower: 'lappa', head: 'headtie', weight: 2, lines: ['Fine gara cloth here!', 'Kam buy, a go gi yu gud prais'] },
  { name: 'Young man', fem: false, top: 'jersey', lower: 'jeans', head: 'cap', weight: 3, lines: ['Wetin de apin?', 'Leone Stars go win!', 'Ow di bodi, padi?'] },
  { name: 'Student', fem: false, top: 'uniform', lower: 'trousers', lc: '#1f5fa8', head: 'none', weight: 2, lines: ['Wi de go skul', 'Tisha go vɛks!'] },
  { name: 'Elder in kaftan', fem: false, top: 'kaftan', lower: 'trousers', head: 'kufi', weight: 2, lines: ['Salaam, mi pikin', 'God go bless yu'] },
  { name: 'Office worker', fem: false, top: 'shirt', lower: 'trousers', head: 'none', weight: 2, lines: ['Traffic bad tide o', 'Wi go si bak'] },
  { name: 'Woman in hijab', fem: true, top: 'gown', lower: 'trousers', head: 'hijab', weight: 2, lines: ['Kushɛ', 'Tenki'] },
];
// The street crowd that used to live here is now npc/manager.js (townspeople with jobs and routines).
