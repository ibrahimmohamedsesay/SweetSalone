// Procedural textures: terrain, roads, walls, roofs, leaves, signs. Everything is painted in code at load time.
import * as THREE from 'three';
import { tfbm, tvn, h2, Rng, clamp, lerp } from './util.js';

export const TEX = {};
const r = new Rng(4242);
export function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function canvasTex(c, { srgb = true, repeat = true, aniso = 8, mip = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.needsUpdate = true; return t;
}
const hex = s => { const n = parseInt(s.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// pixel painter: fn(u,v) -> [r,g,b] (0..255) with u,v in [0,1)
function paint(S, fn, H = S) {
  const c = cv(S, H), x = c.getContext('2d'), im = x.createImageData(S, H), d = im.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < S; i++) { const p = fn(i / S, j / H, i, j), k = (j * S + i) * 4; d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = p[3] ?? 255; }
  x.putImageData(im, 0, 0); return c;
}
function normalFromHeight(S, hfn, strength, H = S) {
  const h = new Float32Array(S * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < S; i++) h[j * S + i] = hfn(i / S, j / H);
  return paint(S, (u, v, i, j) => {
    const L = h[j * S + (i - 1 + S) % S], R = h[j * S + (i + 1) % S], U = h[((j - 1 + H) % H) * S + i], D = h[((j + 1) % H) * S + i];
    let nx = (L - R) * strength, ny = (U - D) * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    return [(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, (nz * .5 + .5) * 255];
  }, H);
}

// ---------- terrain ----------
function terrainSet(S) {
  const g1 = hex('#41692a'), g2 = hex('#6a8a35'), g3 = hex('#56752c');
  TEX.grass = canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 8, v * 8, 8, 4), f = tfbm(u * 64, v * 64, 64, 2), b = tvn(u * 180, v * 180, 180);
    let c = mix3(g1, g2, n); c = mix3(c, g3, f * .6); if (b > .78) c = mix3(c, [150, 165, 80], .45); if (b < .12) c = mix3(c, [40, 55, 25], .5);
    const dirt = tfbm(u * 4 + 9, v * 4, 4, 3); if (dirt > .66) c = mix3(c, [120, 90, 55], (dirt - .66) * 2.2);
    return c;
  }));
  TEX.dry = canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 8, v * 8, 8, 4), s = tvn(u * 30, v * 220, 30), b = tvn(u * 150, v * 150, 150);
    let c = mix3([150, 140, 72], [186, 166, 98], n); c = mix3(c, [120, 118, 60], s * .45); if (b > .8) c = mix3(c, [205, 190, 130], .4);
    const g = tfbm(u * 5, v * 5 + 3, 5, 3); if (g < .38) c = mix3(c, [96, 120, 52], (.38 - g) * 2.2);
    return c;
  }));
  TEX.dirt = canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 6, v * 6, 6, 5), p = tvn(u * 120, v * 120, 120), cr = Math.abs(tfbm(u * 10 + 3, v * 10, 10, 3) - .5);
    let c = mix3([142, 66, 34], [184, 104, 58], n); if (p > .82) c = mix3(c, [200, 160, 120], .5); if (p < .1) c = mix3(c, [90, 40, 22], .5); if (cr < .015) c = mix3(c, [90, 42, 24], .6);
    return c;
  }));
  TEX.sand = canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 6, v * 6, 6, 4), g = tvn(u * 220, v * 220, 220), rip = Math.sin((u * 18 + tfbm(u * 3, v * 3, 3, 2) * 4) * Math.PI * 2) * .5 + .5;
    let c = mix3([214, 192, 140], [236, 220, 176], n); c = mix3(c, [200, 178, 128], rip * .18); if (g > .9) c = mix3(c, [250, 245, 235], .6); if (g < .06) c = mix3(c, [150, 130, 100], .5);
    return c;
  }));
  TEX.rock = canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 5, v * 5, 5, 5), cr = Math.abs(tfbm(u * 7 + 5, v * 7, 7, 4) - .5), l = tfbm(u * 9 + 1, v * 9 + 8, 9, 3);
    let c = mix3([92, 86, 74], [140, 132, 116], n); if (cr < .03) c = mix3(c, [50, 46, 40], .7); if (l > .66) c = mix3(c, [96, 110, 62], .45);
    return c;
  }));
  TEX.forest = canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 6, v * 6, 6, 4), lf = tvn(u * 90, v * 90, 90), lf2 = tvn(u * 60 + 7, v * 60, 60);
    let c = mix3([44, 60, 26], [70, 82, 36], n); if (lf > .72) c = mix3(c, [110, 82, 40], .55); if (lf2 > .8) c = mix3(c, [150, 120, 50], .4); if (lf < .15) c = mix3(c, [32, 40, 20], .6);
    return c;
  }));
  TEX.terrainN = canvasTex(normalFromHeight(S, (u, v) => tfbm(u * 16, v * 16, 16, 4) + tvn(u * 96, v * 96, 96) * .25, 6), { srgb: false });
  for (const k of ['grass', 'dry', 'dirt', 'sand', 'rock', 'forest']) TEX[k].anisotropy = 8;
}

// ---------- roads ----------
function roadTex(kind, S) {
  const W = S / 2, H = S * 2, c = cv(W, H), x = c.getContext('2d');
  const im = x.createImageData(W, H), d = im.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / H, k = (j * W + i) * 4;
    let col;
    if (kind === 'dirt') {
      const n = tfbm(u * 4, v * 16, 4, 4), rut = Math.exp(-((u - .3) ** 2) / .004) + Math.exp(-((u - .7) ** 2) / .004), p = tvn(u * 60, v * 240, 60);
      col = mix3([150, 74, 40], [186, 108, 62], n); col = mix3(col, [118, 56, 30], clamp(rut, 0, 1) * .5); if (p > .85) col = mix3(col, [210, 170, 130], .5);
      const pud = tfbm(u * 3 + 2, v * 12, 3, 3); if (pud > .7) col = mix3(col, [70, 52, 40], clamp((pud - .7) * 6, 0, 1) * .85);
    } else {
      const old = kind === 'street', base = old ? [96, 96, 98] : [62, 63, 66], hi = old ? [128, 126, 124] : [92, 92, 94];
      const n = tfbm(u * 3, v * 12, 3, 4), ag = tvn(u * 160, v * 640, 160);
      col = mix3(base, hi, n * .8); if (ag > .8) col = mix3(col, [150, 148, 144], .35); if (ag < .15) col = mix3(col, [40, 40, 42], .3);
      const tr = Math.exp(-((u - .25) ** 2) / .003) + Math.exp(-((u - .75) ** 2) / .003); col = mix3(col, [44, 44, 46], clamp(tr, 0, 1) * (old ? .15 : .25));
      const cr = Math.abs(tfbm(u * 5 + 7, v * 20, 5, 4) - .5); if (cr < .012) col = mix3(col, [30, 30, 32], .75);
      const pat = tfbm(u * 2 + 4, v * 8 + 1, 2, 3); if (pat > (old ? .64 : .72)) col = mix3(col, old ? [84, 84, 86] : [52, 52, 54], .4);
      const edge = Math.min(u, 1 - u) + (tvn(u * 8, v * 64, 8) - .5) * .05; if (edge < .03 && kind !== 'street') col = mix3(col, [150, 80, 46], .8); else if (edge < .02) col = mix3(col, [70, 68, 64], .6);
      if (old) { const ph = tfbm(u * 6 + 11, v * 24 + 3, 6, 3); if (ph > .77) { const t = clamp((ph - .77) * 12, 0, 1); col = mix3(col, [70, 56, 44], t * .85); if (ph > .81) col = mix3(col, [104, 100, 88], .35); } }
      if (kind === 'hw') {
        const vm = (v * 16) % 8; // metres along a 16 m tile; dash 3 m every 8 m
        if (Math.abs(u - .5) < .012 && vm < 3) col = mix3(col, [224, 188, 60], .85);
        if (Math.abs(u - .045) < .009 || Math.abs(u - .955) < .009) col = mix3(col, [228, 228, 220], .78 - tvn(u * 30, v * 300, 30) * .3);
      }
      if (kind === 'runway') { const vm = (v * 16) % 16; if (Math.abs(u - .5) < .008 && vm < 8) col = mix3(col, [236, 236, 230], .85); if (Math.abs(u - .04) < .006 || Math.abs(u - .96) < .006) col = mix3(col, [236, 236, 230], .85); }
    }
    d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = canvasTex(c); t.anisotropy = 12; return t;
}
function sidewalkTex(S) {
  return canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 4, v * 4, 4, 4), jx = (u * 4) % 1, jy = (v * 4) % 1, joint = Math.min(jx, 1 - jx, jy, 1 - jy) < .02;
    let c = mix3([118, 114, 106], [146, 140, 130], n); if (joint) c = mix3(c, [80, 76, 70], .7); const st = tfbm(u * 3 + 5, v * 3, 3, 3); if (st > .65) c = mix3(c, [120, 96, 70], (st - .65) * 2);
    return c;
  }));
}
function gutterTex(S) {
  return canvasTex(paint(S, (u, v) => {
    const n = tfbm(u * 4, v * 8, 4, 4), wet = tfbm(u * 2 + 3, v * 6, 2, 3);
    let c = mix3([82, 80, 76], [116, 112, 104], n); if (u > .3 && u < .7) c = mix3(c, [46, 42, 36], .7); if (wet > .62 && u > .3 && u < .7) c = mix3(c, [58, 64, 52], .8);
    const trash = tvn(u * 40, v * 160, 40); if (trash > .93 && u > .25 && u < .75) c = mix3(c, [[58, 123, 213], [224, 224, 224], [214, 69, 47]][Math.min(2, Math.floor(tvn(u * 7, v * 30, 7) * 3))], .6);
    return c;
  }));
}

// ---------- facade atlas: 8 styles x (upper, ground); alpha = paintable wall ----------
const FW = 8, CS = 256;
export const FACADE_STYLES = { plaster: 0, louvre: 1, block: 2, board: 3, zinc: 4, shop: 5, stone: 6, glass: 7 };
function facadeAtlas() {
  const c = cv(FW * CS, 2 * CS), x = c.getContext('2d'), m = cv(FW * CS, 2 * CS), mx = m.getContext('2d');
  x.fillStyle = '#888'; x.fillRect(0, 0, c.width, c.height); mx.fillStyle = '#000'; mx.fillRect(0, 0, m.width, m.height);
  const noiseOver = (X, Y, W, H, a, sc = 30) => { const im = x.getImageData(X, Y, W, H), d = im.data; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, n = (tvn((X + i) / sc, (Y + j) / sc, 9999) - .5) * a + (tvn((X + i) / 3, (Y + j) / 3, 9999) - .5) * a * .35; d[k] += n; d[k + 1] += n; d[k + 2] += n; } x.putImageData(im, X, Y); };
  const wall = (X, Y, col, paintable) => { x.fillStyle = col; x.fillRect(X, Y, CS, CS); if (paintable) { mx.fillStyle = '#fff'; mx.fillRect(X, Y, CS, CS); } };
  const unmask = (X, Y, W, H) => { mx.fillStyle = '#000'; mx.fillRect(X, Y, W, H); };
  const glass = (X, Y, W, H) => { const g = x.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, '#5f7a88'); g.addColorStop(.45, '#26343c'); g.addColorStop(1, '#3e5361'); x.fillStyle = g; x.fillRect(X, Y, W, H); };
  const bars = (X, Y, W, H, step = 14) => { x.strokeStyle = '#1b1b1b'; x.lineWidth = 3; for (let i = X + step / 2; i < X + W; i += step) { x.beginPath(); x.moveTo(i, Y); x.lineTo(i, Y + H); x.stroke(); } for (const f of [.33, .66]) { x.beginPath(); x.moveTo(X, Y + H * f); x.lineTo(X + W, Y + H * f); x.stroke(); } x.lineWidth = 2; for (let i = X + step; i < X + W - 4; i += step * 2) { x.beginPath(); x.arc(i, Y + H * .5, step * .45, 0, Math.PI * 2); x.stroke(); } };
  const win = (X, Y, W, H, kind) => {
    unmask(X - 9, Y - 9, W + 18, H + 22);
    x.fillStyle = '#efece4'; x.fillRect(X - 8, Y - 8, W + 16, H + 16); x.fillStyle = '#d8d3c8'; x.fillRect(X - 12, Y + H + 6, W + 24, 9);
    if (kind === 'louvre') { for (let yy = Y; yy < Y + H; yy += 11) { const g = x.createLinearGradient(0, yy, 0, yy + 10); g.addColorStop(0, '#7d95a2'); g.addColorStop(1, '#2c3a43'); x.fillStyle = g; x.fillRect(X, yy, W, 9); } x.fillStyle = '#efece4'; x.fillRect(X + W / 2 - 3, Y, 6, H); }
    else if (kind === 'shutter') { x.fillStyle = '#5b3a22'; x.fillRect(X, Y, W / 2 - 2, H); x.fillRect(X + W / 2 + 2, Y, W / 2 - 2, H); x.strokeStyle = '#3c2614'; x.lineWidth = 2; for (let yy = Y + 6; yy < Y + H; yy += 9) { x.beginPath(); x.moveTo(X + 4, yy); x.lineTo(X + W / 2 - 6, yy); x.moveTo(X + W / 2 + 6, yy); x.lineTo(X + W - 4, yy); x.stroke(); } }
    else { glass(X, Y, W, H); x.fillStyle = '#efece4'; x.fillRect(X + W / 2 - 3, Y, 6, H); x.fillRect(X, Y + H * .38, W, 5); }
    if (kind !== 'shutter') bars(X, Y, W, H);
  };
  const plinth = (X, Y, col) => { unmask(X, Y + CS - 22, CS, 22); x.fillStyle = col; x.fillRect(X, Y + CS - 22, CS, 22); };
  const stains = (X, Y) => { for (let i = 0; i < 6; i++) { const sx = X + 10 + Math.random() * (CS - 20), g = x.createLinearGradient(0, Y, 0, Y + CS); g.addColorStop(0, 'rgba(60,50,40,0.16)'); g.addColorStop(1, 'rgba(60,50,40,0)'); x.fillStyle = g; x.fillRect(sx, Y, 4 + Math.random() * 10, CS * (.3 + Math.random() * .6)); } if (Y >= CS) { const g2 = x.createLinearGradient(0, Y + CS - 60, 0, Y + CS); g2.addColorStop(0, 'rgba(150,70,35,0)'); g2.addColorStop(1, 'rgba(150,70,35,0.35)'); x.fillStyle = g2; x.fillRect(X, Y + CS - 60, CS, 60); } };
  const door = (X, Y, W, H, col) => { unmask(X - 6, Y - 6, W + 12, H + 6); x.fillStyle = '#e8e4da'; x.fillRect(X - 6, Y - 6, W + 12, H + 6); x.fillStyle = col; x.fillRect(X, Y, W, H); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; x.strokeRect(X + 8, Y + 10, W - 16, H * .4); x.strokeRect(X + 8, Y + H * .5, W - 16, H * .42); x.fillStyle = '#d4b04c'; x.fillRect(X + W - 14, Y + H * .52, 5, 10); };
  for (let s = 0; s < FW; s++) {
    const X = s * CS;
    for (const row of [0, 1]) {
      const Y = row * CS, ground = row === 1;
      if (s === 0 || s === 1 || s === 5) {
        wall(X, Y, '#ece7dc', true); noiseOver(X, Y, CS, CS, 18); stains(X, Y);
        if (!ground) {
          if (s === 5) { win(X + 70, Y + 40, 116, 150, 'glass'); unmask(X + 10, Y + 120, CS - 20, 100); x.strokeStyle = '#1e1e1e'; x.lineWidth = 4; x.strokeRect(X + 12, Y + 128, CS - 24, 92); for (let i = X + 22; i < X + CS - 12; i += 16) { x.beginPath(); x.moveTo(i, Y + 128); x.lineTo(i, Y + 220); x.stroke(); } x.fillStyle = '#cfcac0'; x.fillRect(X + 4, Y + 218, CS - 8, 12); }
          else win(X + 72, Y + 66, 112, 110, s === 1 ? 'louvre' : 'glass');
        } else {
          if (s === 5) { unmask(X + 8, Y + 40, CS - 16, CS - 40); x.fillStyle = '#1a1816'; x.fillRect(X + 14, Y + 70, CS - 28, CS - 70); for (let sh = 0; sh < 3; sh++) { const yy = Y + 100 + sh * 45; x.fillStyle = '#5a4632'; x.fillRect(X + 18, yy + 26, CS - 36, 5); for (let it = 0; it < 9; it++) { x.fillStyle = ['#d93b2b', '#f2c230', '#2f7de1', '#2fa84f', '#f5f5f5', '#e67e22'][Math.floor(Math.random() * 6)]; x.fillRect(X + 22 + it * 24 + Math.random() * 6, yy + 6 + Math.random() * 6, 16, 20); } } x.fillStyle = '#7d8790'; x.fillRect(X + 10, Y + 40, CS - 20, 32); x.strokeStyle = '#5c646b'; x.lineWidth = 2; for (let yy = Y + 44; yy < Y + 72; yy += 5) { x.beginPath(); x.moveTo(X + 10, yy); x.lineTo(X + CS - 10, yy); x.stroke(); } }
          else if (s === 1) { unmask(X + 10, Y + 52, CS - 20, CS - 52); x.fillStyle = '#8b939a'; x.fillRect(X + 16, Y + 60, CS - 32, 90); x.strokeStyle = '#6c737a'; x.lineWidth = 2; for (let yy = Y + 64; yy < Y + 150; yy += 6) { x.beginPath(); x.moveTo(X + 16, yy); x.lineTo(X + CS - 16, yy); x.stroke(); } x.fillStyle = '#16140f'; x.fillRect(X + 16, Y + 150, CS - 32, CS - 150); for (let it = 0; it < 7; it++) { x.fillStyle = ['#d93b2b', '#f2c230', '#2f7de1', '#2fa84f'][it % 4]; x.fillRect(X + 26 + it * 30, Y + 190 + Math.random() * 20, 18, 30); } }
          else { door(X + 34, Y + 72, 82, 184, Math.random() < .5 ? '#6b4423' : '#2f4f6f'); win(X + 150, Y + 92, 76, 80, 'glass'); }
          plinth(X, Y, s === 5 ? '#3d3d3d' : ['#5a2a22', '#2e2e2e', '#41513b'][s % 3]);
        }
      } else if (s === 2) {
        wall(X, Y, '#9a9790', false);
        for (let yy = 0; yy < CS; yy += 17) for (let xx = ((yy / 17) % 2) * 16 - 16; xx < CS; xx += 32) { const t = 125 + Math.random() * 40; x.fillStyle = `rgb(${t},${t - 2},${t - 6})`; x.fillRect(X + xx + 1, Y + yy + 1, 30, 15); }
        noiseOver(X, Y, CS, CS, 14);
        if (!ground) { x.fillStyle = '#1d1b18'; x.fillRect(X + 74, Y + 70, 108, 104); bars(X + 74, Y + 70, 108, 104, 18); x.strokeStyle = '#6b3d22'; x.lineWidth = 3; for (const rx of [X + 4, X + CS - 6]) { x.beginPath(); x.moveTo(rx, Y); x.lineTo(rx, Y + 30); x.stroke(); } }
        else { x.fillStyle = '#16130f'; x.fillRect(X + 40, Y + 76, 86, CS - 76); const cl = ['#c0392b', '#2e86c1', '#f39c12', '#8e44ad', '#16a085'][Math.floor(Math.random() * 5)]; x.fillStyle = cl; x.fillRect(X + 44, Y + 80, 78, 120); x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 5; i++) x.fillRect(X + 48 + i * 15, Y + 80, 4, 120); x.fillStyle = '#1d1b18'; x.fillRect(X + 158, Y + 100, 70, 70); bars(X + 158, Y + 100, 70, 70, 14); }
      } else if (s === 3) {
        wall(X, Y, '#e4dccb', true);
        for (let yy = 0; yy < CS; yy += 17) { x.fillStyle = 'rgba(60,40,20,.35)'; x.fillRect(X, Y + yy, CS, 3); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(X, Y + yy + 3, CS, 2); }
        noiseOver(X, Y, CS, CS, 16, 12); stains(X, Y);
        if (!ground) win(X + 74, Y + 60, 108, 120, 'shutter'); else { door(X + 30, Y + 70, 80, 186, '#7a4b28'); win(X + 150, Y + 90, 78, 92, 'shutter'); }
      } else if (s === 4) {
        wall(X, Y, '#8a8f93', false);
        for (let xx = 0; xx < CS; xx += 10) { const g = x.createLinearGradient(X + xx, 0, X + xx + 10, 0); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(.5, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(255,255,255,.1)'); x.fillStyle = g; x.fillRect(X + xx, Y, 10, CS); }
        for (let i = 0; i < 14; i++) { const rx = X + Math.random() * CS, ry = Y + Math.random() * CS, rr = 10 + Math.random() * 40; const g = x.createRadialGradient(rx, ry, 0, rx, ry, rr); g.addColorStop(0, 'rgba(140,62,24,.75)'); g.addColorStop(1, 'rgba(140,62,24,0)'); x.fillStyle = g; x.fillRect(rx - rr, ry - rr, rr * 2, rr * 2); }
        x.fillStyle = 'rgba(30,30,30,.45)'; x.fillRect(X + 126, Y, 3, CS);
        if (!ground) { x.fillStyle = '#4a3322'; x.fillRect(X + 90, Y + 80, 70, 70); } else { x.fillStyle = '#5c6166'; x.fillRect(X + 40, Y + 70, 84, CS - 70); x.strokeStyle = '#2b2e31'; x.lineWidth = 4; x.strokeRect(X + 40, Y + 70, 84, CS - 70); }
      } else if (s === 6) {
        wall(X, Y, '#a39a88', false);
        for (let yy = 0; yy < CS; yy += 32) for (let xx = ((yy / 32) % 2) * 30 - 30; xx < CS; xx += 60) { const t = 150 + Math.random() * 30; x.fillStyle = `rgb(${t},${t - 8},${t - 22})`; x.fillRect(X + xx + 2, Y + yy + 2, 56, 28); }
        noiseOver(X, Y, CS, CS, 14);
        const arch = (ax, ay, aw, ah, fill) => { x.fillStyle = '#e9e4d8'; x.beginPath(); x.moveTo(ax - 8, ay + ah); x.lineTo(ax - 8, ay + aw / 2); x.arc(ax + aw / 2, ay + aw / 2, aw / 2 + 8, Math.PI, 0); x.lineTo(ax + aw + 8, ay + ah); x.fill(); x.fillStyle = fill; x.beginPath(); x.moveTo(ax, ay + ah); x.lineTo(ax, ay + aw / 2); x.arc(ax + aw / 2, ay + aw / 2, aw / 2, Math.PI, 0); x.lineTo(ax + aw, ay + ah); x.fill(); };
        if (!ground) { arch(X + 84, Y + 50, 88, 140, '#2b3740'); bars(X + 84, Y + 96, 88, 94, 15); } else { arch(X + 70, Y + 56, 116, CS - 56, '#3b2a1c'); }
      } else if (s === 7) {
        wall(X, Y, '#7f8e99', false);
        const g = x.createLinearGradient(X, Y, X + CS, Y + CS); g.addColorStop(0, '#9fc3d6'); g.addColorStop(.5, '#3d6178'); g.addColorStop(1, '#6f97ad'); x.fillStyle = g; x.fillRect(X, Y + 30, CS, CS - 30);
        x.fillStyle = '#c9c6bd'; x.fillRect(X, Y, CS, 30); x.fillStyle = '#2a2f33'; for (let xx = 0; xx <= CS; xx += 64) x.fillRect(X + xx - 3, Y + 30, 6, CS - 30); x.fillRect(X, Y + 140, CS, 4);
        if (ground) { x.fillStyle = '#1d2a31'; x.fillRect(X + 80, Y + 80, 96, CS - 80); }
      }
    }
  }
  // compose into RGBA data with paint mask in alpha (flip rows so canvas top = v 1)
  const W = c.width, H = c.height, cd = x.getImageData(0, 0, W, H).data, md = mx.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) { const sj = H - 1 - j; for (let i = 0; i < W; i++) { const a = (sj * W + i) * 4, b = (j * W + i) * 4; out[b] = cd[a]; out[b + 1] = cd[a + 1]; out[b + 2] = cd[a + 2]; out[b + 3] = md[a]; } }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// ---------- roof atlas: zinc new, zinc rusty, painted zinc (alpha = paintable), thatch ----------
function roofAtlas() {
  const S = 256, W = 4 * S, c = cv(W, S), x = c.getContext('2d'), out = new Uint8Array(W * S * 4), nrm = new Uint8Array(W * S * 4);
  const im = x.createImageData(W, S), d = im.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < W; i++) {
    const cell = Math.floor(i / S), u = (i % S) / S, v = j / S, k = (j * W + i) * 4;
    const corr = Math.sin(u * Math.PI * 2 * 12), sheet = (u * 2) % 1 < .02;
    let col, a = 0, hgt;
    if (cell < 3) {
      const n = tfbm(u * 4 + cell * 3, v * 4, 4, 4); hgt = corr * .5 + .5;
      if (cell === 0) col = mix3([150, 156, 160], [196, 200, 204], n * .6 + hgt * .3);
      else if (cell === 1) { const rust = tfbm(u * 5 + 7, v * 5, 5, 4) + (1 - v) * .2; col = mix3([132, 136, 138], [170, 172, 170], hgt * .4); if (rust > .5) col = mix3(col, [122, 58, 26], clamp((rust - .5) * 3, 0, .95)); if (rust > .7) col = mix3(col, [86, 40, 20], .5); }
      else { col = mix3([200, 200, 200], [236, 236, 236], hgt * .4 + n * .2); a = 255; const fade = tfbm(u * 6 + 2, v * 6, 6, 3); if (fade > .62) { col = mix3(col, [150, 80, 50], .5); a = 120; } }
      if (sheet) { col = mix3(col, [60, 60, 60], .5); hgt = 0; }
      const streak = tvn(u * 60, v * 3, 60); if (streak > .82) col = mix3(col, [90, 70, 50], .25);
    } else {
      const s = tvn(u * 90, v * 8, 90), n = tfbm(u * 5, v * 5, 5, 3); hgt = s; col = mix3([150, 120, 60], [200, 170, 100], s * .7 + n * .3); if (n < .35) col = mix3(col, [100, 80, 45], .5);
    }
    out[k] = col[0]; out[k + 1] = col[1]; out[k + 2] = col[2]; out[k + 3] = a;
    // normal from analytic corrugation (x slope)
    let nx = cell < 3 ? Math.cos(u * Math.PI * 2 * 12) * .55 : (tvn(u * 90 + .01, v * 8, 90) - tvn(u * 90 - .01, v * 8, 90)) * 6, ny = 0, nz = 1; const l = Math.hypot(nx, ny, nz);
    nrm[k] = (nx / l * .5 + .5) * 255; nrm[k + 1] = (ny / l * .5 + .5) * 255; nrm[k + 2] = (nz / l * .5 + .5) * 255; nrm[k + 3] = 255;
  }
  const mk = (data, srgb) => { const t = new THREE.DataTexture(data, W, S, THREE.RGBAFormat); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; };
  TEX.roof = mk(out, true); TEX.roofN = mk(nrm, false);
}

// ---------- plants ----------
function frondTex() {
  const W = 512, H = 128, c = cv(W, H), x = c.getContext('2d');
  x.strokeStyle = '#6b5a2a'; x.lineWidth = 5; x.beginPath(); x.moveTo(4, H / 2); x.quadraticCurveTo(W / 2, H / 2 - 6, W - 6, H / 2 + 4); x.stroke();
  for (let i = 10; i < W - 10; i += 5) {
    const t = i / W, len = (H / 2 - 6) * Math.sin(t * Math.PI) * (.75 + Math.random() * .3), yb = H / 2 - 6 * Math.sin(t * Math.PI) + 4 * t;
    for (const s of [-1, 1]) { const g = 70 + Math.random() * 60; x.strokeStyle = `rgb(${40 + Math.random() * 30},${g + 40},${25 + Math.random() * 20})`; x.lineWidth = 2.6; x.beginPath(); x.moveTo(i, yb); x.quadraticCurveTo(i + 10, yb + s * len * .5, i + 22, yb + s * len); x.stroke(); }
  }
  return canvasTex(c, { repeat: false });
}
function leafClusterTex(dark) {
  const S = 256, c = cv(S, S), x = c.getContext('2d');
  for (let i = 0; i < 520; i++) {
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * S * .44, px = S / 2 + Math.cos(a) * rr, py = S / 2 + Math.sin(a) * rr * .9;
    const sh = .55 + .45 * (1 - (py / S)) + (Math.random() - .5) * .25, g = dark ? [38, 84, 30] : [64, 120, 40];
    x.fillStyle = `rgb(${g[0] * sh | 0},${g[1] * sh | 0},${g[2] * sh | 0})`; x.save(); x.translate(px, py); x.rotate(Math.random() * Math.PI); x.beginPath(); x.ellipse(0, 0, 7 + Math.random() * 5, 3.2 + Math.random() * 2, 0, 0, Math.PI * 2); x.fill(); x.restore();
  }
  return canvasTex(c, { repeat: false });
}
function bananaTex() {
  const W = 256, H = 96, c = cv(W, H), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5aa33a'); g.addColorStop(.5, '#3f8a2a'); g.addColorStop(1, '#5aa33a');
  x.fillStyle = g; x.beginPath(); x.moveTo(0, H / 2); x.quadraticCurveTo(W * .5, -6, W, H / 2); x.quadraticCurveTo(W * .5, H + 6, 0, H / 2); x.fill();
  x.strokeStyle = '#c9d77a'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke();
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { const px = 30 + Math.random() * (W - 60); x.fillRect(px, Math.random() < .5 ? 0 : H / 2 + 4, 2, H / 2 - 4); } x.globalCompositeOperation = 'source-over';
  return canvasTex(c, { repeat: false });
}
function grassTuftTex() {
  const S = 128, c = cv(S, S), x = c.getContext('2d');
  for (let i = 0; i < 46; i++) { const bx = 10 + Math.random() * (S - 20), h = 40 + Math.random() * 80, lean = (Math.random() - .5) * 40, g = 90 + Math.random() * 70; x.strokeStyle = `rgb(${60 + Math.random() * 50},${g},${30 + Math.random() * 20})`; x.lineWidth = 2 + Math.random() * 2; x.beginPath(); x.moveTo(bx, S); x.quadraticCurveTo(bx + lean * .3, S - h * .6, bx + lean, S - h); x.stroke(); }
  return canvasTex(c, { repeat: false });
}
function barkTex(palm) {
  return canvasTex(paint(128, (u, v) => {
    if (palm) { const ring = Math.sin(v * Math.PI * 2 * 22) * .5 + .5, n = tfbm(u * 4, v * 30, 4, 3); return mix3([92, 82, 66], [140, 128, 104], ring * .6 + n * .4); }
    const n = tfbm(u * 3, v * 10, 3, 4), s = tvn(u * 24, v * 4, 24); return mix3([70, 56, 40], [118, 100, 80], n * .7 + s * .3);
  }, 256));
}
function waterNormal() {
  return canvasTex(normalFromHeight(256, (u, v) => tfbm(u * 6, v * 6, 6, 3) * .6 + Math.sin((u + tfbm(u * 2, v * 2, 2, 2) * .3) * Math.PI * 2 * 4) * .1 + tvn(u * 24, v * 24, 24) * .2, 5), { srgb: false });
}
function poolTex() { const c = cv(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,214,150,0.85)'); g.addColorStop(.5, 'rgba(255,190,110,0.3)'); g.addColorStop(1, 'rgba(255,180,100,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return canvasTex(c, { repeat: false }); }

// ---------- signs ----------
export const SHOP_NAMES = ['Mama Fatu Provisions', "God's Time Is The Best Barbing Saloon", 'Blessed Hands Tailoring', 'Allah Ke Barka Enterprise', 'Sweet Salone Pharmacy', 'Kamara & Sons Hardware', 'Jalloh Electronics', 'Fresh Bread Bakery', 'Cool Spot Bar', 'Chop Bar - Rice & Plasas', 'No Condition Is Permanent Ent.', 'Patience Phone Repairs', 'Sesay Building Materials', 'Bangura General Merchandise', 'Mariama Hair Salon', 'Top Up Here - Phone Credit', 'Conteh Auto Spare Parts', 'Fatmata Cookery', 'Mobile Money Here', 'Mohamed Lamin Furniture', 'Grace Fashion Design', 'Holy Ghost Printing Press', 'Bintu Cold Store', 'Good Life Pharmacy', 'Unity Supermarket', 'Iron Man Welding Shop', 'Mansaray Tailoring', 'Prince Barbering Salon', 'Freetown Fresh Fish', 'Peace Pharmacy', 'Lion Mountain Cosmetics', 'Ma Jeneba Restaurant', 'Koroma Vulcanizer & Tyres', 'Hope Clinic', 'God Is Able Electricals', 'Smart Kids Nursery School', 'Amazing Grace Boutique', 'Sierra Pride Stores', 'Rice, Gari & Palm Oil', 'Cement & Iron Rod Depot', 'Nice Cut Saloon', 'Top Style Fashion', 'Diamond Goldsmith', 'Musa Phone Accessories', 'Jesus Is Lord Provisions', 'Mammy Yoko Cookshop', 'Sorie Shoe Repair', 'Ibrahim Pharmacy', 'Salone Gari Depot', 'Fine Fine Fashion', 'Alhaji Bah Wholesale', 'Tiwai Tours & Travel', 'Kissy Road Cold Drinks', 'Pa Alimamy Carpentry', 'Blessing Photo Studio', 'Hawa Beauty Palace', 'DO NOT URINATE HERE', 'Lumley Fish & Chips', 'Sweet Water Ice Block', 'Sankoh Spare Parts', 'Sunshine Internet Cafe', 'Christ Is King Bookshop', 'Bundu Fabrics', 'Morlai Generator Repairs'];
function signAtlas() {
  const W = 2048, H = 2048, c = cv(W, H), x = c.getContext('2d'), sw = 512, sh = 128;
  const bgs = ['#f4f1e6', '#f2c230', '#1f5fa8', '#c0392b', '#1eb53a', '#ffffff', '#2c3e50', '#f39c12'];
  SHOP_NAMES.forEach((name, i) => {
    const X = (i % 4) * sw, Y = Math.floor(i / 4) * sh, bg = name.startsWith('DO NOT') ? '#ece7dc' : bgs[i % bgs.length], dark = ['#1f5fa8', '#c0392b', '#1eb53a', '#2c3e50'].includes(bg);
    x.fillStyle = bg; x.fillRect(X + 4, Y + 4, sw - 8, sh - 8);
    x.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 40; k++) x.fillRect(X + 4 + Math.random() * (sw - 8), Y + 4 + Math.random() * (sh - 8), 2 + Math.random() * 8, 1 + Math.random() * 3);
    x.strokeStyle = dark ? '#f2c230' : '#c0392b'; x.lineWidth = 6; x.strokeRect(X + 10, Y + 10, sw - 20, sh - 20);
    const col = name.startsWith('DO NOT') ? '#b3201a' : dark ? '#ffffff' : ['#1d3a8a', '#b3201a', '#111111', '#0b6b2b'][i % 4];
    let fs = 58; x.font = `800 ${fs}px "Baloo 2", "Arial Black", sans-serif`; while (x.measureText(name).width > sw - 50 && fs > 22) { fs -= 2; x.font = `800 ${fs}px "Baloo 2", "Arial Black", sans-serif`; }
    x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, X + sw / 2, Y + sh / 2 + 3);
  });
  const t = canvasTex(c, { repeat: false }); t.anisotropy = 8; return t;
}
export const BILLBOARDS = [['KEEP SALONE CLEAN', "Don't throw rubbish in the gutter"], ['SLEEP UNDER A NET', 'Every night. Fight malaria.'], ['SWEET SALONE WATER', 'Pure drinking water — 1 Leone a sachet'], ['WASH YOUR HANDS', 'Soap and water keeps the family well'], ['SCHOOL FOR ALL', 'Send every child to school'], ['DRIVE SLOW, LIVE LONG', 'Wear your helmet on the okada']];
function billboardAtlas() {
  const c = cv(1024, 1536), x = c.getContext('2d');
  BILLBOARDS.forEach(([a, b], i) => {
    const X = (i % 2) * 512, Y = Math.floor(i / 2) * 512, g = x.createLinearGradient(X, Y, X + 512, Y + 512), pal = [['#1eb53a', '#0b6b2b'], ['#0072c6', '#0b3a6b'], ['#f2c230', '#e67e22'], ['#c0392b', '#7b1d14'], ['#8e44ad', '#4a235a'], ['#16a085', '#0e5c4c']][i];
    g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); x.fillStyle = g; x.fillRect(X, Y, 512, 256);
    x.fillStyle = 'rgba(255,255,255,.15)'; x.beginPath(); x.arc(X + 420, Y + 60, 120, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; let fs = 54; x.font = `800 ${fs}px "Baloo 2", sans-serif`; while (x.measureText(a).width > 470) { fs -= 2; x.font = `800 ${fs}px "Baloo 2", sans-serif`; } x.fillText(a, X + 24, Y + 110);
    x.font = `600 28px "Baloo 2", sans-serif`; x.fillText(b, X + 24, Y + 160); x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(X + 24, Y + 190, 140, 8);
  });
  return canvasTex(c, { repeat: false });
}
export const SLOGANS = ['GOD IS ABLE', 'NO CONDITION IS PERMANENT', 'SWEET SALONE', 'BLESSED ASSURANCE', 'ALLAH IS KING', 'PATIENCE IS POWER', 'MAMA PRAYERS', 'TRUST NO BODY', 'ONE LOVE', 'GOD DEY'];
function sloganAtlas() {
  const c = cv(1024, 640), x = c.getContext('2d');
  SLOGANS.forEach((s, i) => {
    const X = (i % 2) * 512, Y = Math.floor(i / 2) * 128;
    x.fillStyle = 'rgba(0,0,0,0)'; x.clearRect(X, Y, 512, 128);
    const cols = [['#c0392b', '#f2c230'], ['#1eb53a', '#fff'], ['#0072c6', '#fff'], ['#111', '#f2c230'], ['#8e44ad', '#fff']][i % 5];
    x.fillStyle = cols[0]; x.fillRect(X, Y + 86, 512, 14); x.fillStyle = cols[1]; x.fillRect(X, Y + 102, 512, 8);
    let fs = 60; x.font = `800 ${fs}px "Baloo 2", sans-serif`; while (x.measureText(s).width > 480) { fs -= 2; x.font = `800 ${fs}px "Baloo 2", sans-serif`; }
    x.lineWidth = 7; x.strokeStyle = cols[0] === '#111' ? '#f2c230' : '#111'; x.fillStyle = cols[0] === '#111' ? '#111' : cols[0]; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeText(s, X + 256, Y + 46); x.fillText(s, X + 256, Y + 46);
  });
  return canvasTex(c, { repeat: false });
}
const streetSignCache = new Map();
export function streetSignTex(name) {
  if (streetSignCache.has(name)) return streetSignCache.get(name);
  const c = cv(512, 96), x = c.getContext('2d'); x.fillStyle = '#0b5d2e'; x.fillRect(0, 0, 512, 96); x.strokeStyle = '#fff'; x.lineWidth = 5; x.strokeRect(6, 6, 500, 84);
  let fs = 50; x.font = `700 ${fs}px "Baloo 2", sans-serif`; while (x.measureText(name.toUpperCase()).width > 470) { fs -= 2; x.font = `700 ${fs}px "Baloo 2", sans-serif`; }
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name.toUpperCase(), 256, 52);
  const t = canvasTex(c, { repeat: false }); streetSignCache.set(name, t); return t;
}
export function textTex(text, { w = 512, h = 128, bg = null, fg = '#fff', font = 800, outline = 'rgba(10,24,18,.85)' } = {}) {
  const c = cv(w, h), x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  let fs = h * .62; x.font = `${font} ${fs}px "Baloo 2", sans-serif`; while (x.measureText(text).width > w - 24) { fs -= 2; x.font = `${font} ${fs}px "Baloo 2", sans-serif`; }
  x.textAlign = 'center'; x.textBaseline = 'middle'; if (outline) { x.lineWidth = fs * .18; x.strokeStyle = outline; x.strokeText(text, w / 2, h / 2 + 2); } x.fillStyle = fg; x.fillText(text, w / 2, h / 2 + 2);
  return canvasTex(c, { repeat: false });
}

export async function buildTextures(quality, progress) {
  const S = quality === 'low' ? 256 : 512;
  try { await document.fonts.load('800 40px "Baloo 2"'); } catch (e) { /* font may be unavailable offline */ }
  await progress('Painting grass, laterite and sand…', 0); terrainSet(S);
  await progress('Painting roads and pavements…', .4);
  TEX.roadHW = roadTex('hw', S); TEX.roadStreet = roadTex('street', S); TEX.roadDirt = roadTex('dirt', S); TEX.runway = roadTex('runway', S);
  TEX.sidewalk = sidewalkTex(S / 2); TEX.gutter = gutterTex(S / 2);
  await progress('Painting walls, zinc roofs and signs…', .65);
  TEX.facade = facadeAtlas(); roofAtlas(); TEX.signs = signAtlas(); TEX.billboards = billboardAtlas(); TEX.slogans = sloganAtlas();
  await progress('Painting palm fronds and leaves…', .9);
  TEX.frond = frondTex(); TEX.leaves = leafClusterTex(false); TEX.leavesDark = leafClusterTex(true); TEX.banana = bananaTex(); TEX.tuft = grassTuftTex();
  TEX.palmBark = barkTex(true); TEX.bark = barkTex(false); TEX.waterN = waterNormal(); TEX.pool = poolTex();
}
