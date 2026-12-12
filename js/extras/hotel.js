// Big hotels: a tall tower outside, and inside a lobby, a restaurant, a bar, a staircase, a working lift
// (elevator), and a long corridor of guest rooms on every floor.
import * as THREE from 'three';
import { Boxes, labelMesh } from './boxes.js';

const W = 22, D = 34, LOBBY_H = 4.8, FLOOR_H = 3.4;
const STAIR_Z0 = -12.5, STAIR_Z1 = -17, STAIR_X0 = -4, STAIR_X1 = -1.5; // the stair lane
const SHAFT = { z0: 8.7, z1: 12.4 }, CAB_Z = 10.55;
const levelY = k => k === 0 ? 0 : LOBBY_H + (k - 1) * FLOOR_H;
const rise = k => k === 0 ? LOBBY_H : FLOOR_H;
export const hotelFloorLabel = k => k === 0 ? 'Ground floor (lobby)' : 'Floor ' + k;

// ---------------------------------------------------------------- outside
let facade = null;
function facadeTex() {
  if (facade) return facade;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#d9d2c3'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 8; i++) { g.fillStyle = '#35566e'; g.fillRect(i * 32 + 6, 22, 20, 84); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(i * 32 + 8, 24, 6, 80); }
  g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 118, 256, 10);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; facade = t; return t;
}
export function towerExterior(scene, e, v, addSolid) {
  const floors = v.floors, H = levelY(floors) + FLOOR_H, g = new THREE.Group();
  const tex = facadeTex().clone(); tex.needsUpdate = true; tex.repeat.set(W / 5.5, H / 3.4);
  const side = new THREE.MeshStandardMaterial({ map: tex, roughness: .55, emissive: 0x20323f, emissiveMap: tex, emissiveIntensity: .25 });
  const cap = new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: .8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [side, side, cap, cap, side, side]); body.position.y = H / 2; g.add(body);
  // entrance canopy, name sign, roof plant
  const can = new THREE.Mesh(new THREE.BoxGeometry(9, .35, 5), new THREE.MeshStandardMaterial({ color: 0x3a2a1a })); can.position.set(0, 4.4, D / 2 + 2.3); g.add(can);
  for (const sx of [-4, 4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 4.4, 8), cap); p.position.set(sx, 2.2, D / 2 + 4.4); g.add(p); }
  const sign = labelMesh(v.name.toUpperCase(), 8.6, 1.2, { bg: '#10243a', fg: '#f6e6b4', px: 1024, py: 150, font: 'bold 80px sans-serif' }); sign.position.set(0, 5.4, D / 2 + .15); g.add(sign);
  const top = labelMesh(v.name.toUpperCase(), 16, 1.6, { bg: '#10243a', fg: '#ffe9a8', px: 1024, py: 100, font: 'bold 64px sans-serif' }); top.position.set(0, H + 1, D / 2 - .2); g.add(top);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 9, 6), cap); mast.position.set(4, H + 4.5, -6); g.add(mast);
  const red = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 })); red.position.set(4, H + 9.1, -6); g.add(red);
  g.position.set(e.x, e.gy, e.z); g.rotation.y = e.th; scene.add(g);
  addSolid({ x: e.x, z: e.z, hw: W / 2, hd: D / 2, c: Math.cos(e.th), s: Math.sin(e.th) });
}

// ---------------------------------------------------------------- inside
// one level's walls and rooms (built once per level into its own group)
function levelWalls(k, floors) {
  const upper = k > 0, segs = [], B = new Boxes(), t = .2, H = upper ? FLOOR_H : LOBBY_H;
  const wx = (x, z0, z1) => segs.push([x - t / 2, x + t / 2, z0, z1]);
  const wz = (z, x0, x1) => segs.push([x0, x1, z - t / 2, z + t / 2]);
  // outer walls
  wx(-W / 2 + t / 2, -D / 2, D / 2); wx(W / 2 - t / 2, -D / 2, D / 2); wz(-D / 2 + t / 2, -W / 2, W / 2); wz(D / 2 - t / 2, -W / 2, W / 2);
  // the lift shaft (every level)
  wx(-1.5, SHAFT.z0 - .1, SHAFT.z1); wx(1.5, SHAFT.z0 - .1, SHAFT.z1); wz(SHAFT.z1, -1.5, 1.5);
  if (upper) {
    // corridor + rooms along both sides
    const zs = i => -11 + i * 3.9;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i++) { const z0 = zs(i), z1 = zs(i + 1), zc = (z0 + z1) / 2; wx(sx * 1.5, z0, zc - .6); wx(sx * 1.5, zc + .6, z1); }
      for (let i = 0; i <= 5; i++) { const z = zs(i); sx < 0 ? wz(z, -W / 2, -1.5) : wz(z, 1.5, W / 2); }
      // the front block and the back suites
      wx(sx * 1.5, 8.5, 12.4); // (shaft side, already added)
      sx < 0 ? wz(8.5, -W / 2, -1.5) : wz(8.5, 1.5, W / 2);
      wx(sx * 1.5, 12.4, D / 2 - .1); // block the closet side
      wx(sx * 4, -17, -14.6); wx(sx * 4, -13.4, -11);
      sx < 0 ? wz(-11, -W / 2, -4) : wz(-11, 4, W / 2);
      wx(sx * 11 - sx * .1, -D / 2, D / 2);
    }
    wz(12.4, -1.5, 1.5);
    // front rooms get a door gap on the corridor-side wall at z~14.5 (east and west)
    // (the wall x=±1.5 from 12.4 to 17 is a closet; the front rooms open onto the shaft hall instead)
  }
  // lobby walls inside nothing else
  // draw
  const wallCol = upper ? 0xd9d0bf : 0xcfc4ac;
  for (const [x0, x1, z0, z1] of segs) B.add((x0 + x1) / 2, H / 2, (z0 + z1) / 2, x1 - x0, H, z1 - z0, wallCol);
  return { segs, B, H };
}

export function buildTower(b, v, ctx) {
  const floors = v.floors, N = floors + 1, Htot = levelY(floors) + FLOOR_H;
  const levels = [], g = new THREE.Group(), obsBase = [], spotsAt = [];
  const stairHole = k => k >= 1;
  for (let k = 0; k < N; k++) {
    const lg = new THREE.Group(); lg.position.y = levelY(k); g.add(lg);
    const { segs, B, H } = levelWalls(k, floors);
    // floor slab (with the stair hole above the lane on upper levels)
    const col = k === 0 ? 0x8f7c5e : 0x4e4036;
    if (stairHole(k)) {
      B.add(0, -.1, (STAIR_Z0 + D / 2) / 2, W, .2, D / 2 - STAIR_Z0, col, { rough: .9 });
      B.add((-W / 2 + STAIR_X0) / 2, -.1, (-D / 2 + STAIR_Z0) / 2, STAIR_X0 + W / 2, .2, STAIR_Z0 + D / 2, col);
      B.add((STAIR_X1 + W / 2) / 2, -.1, (-D / 2 + STAIR_Z0) / 2, W / 2 - STAIR_X1, .2, STAIR_Z0 + D / 2, col);
    } else B.add(0, -.1, 0, W, .2, D, col, { rough: .9 });
    // the stairs up from this level
    if (k < N - 1) {
      const m = 14, len = STAIR_Z0 - STAIR_Z1, rz = rise(k);
      for (let j = 0; j < m; j++) { const top = (j + 1) * rz / m; B.add((STAIR_X0 + STAIR_X1) / 2, top / 2, STAIR_Z0 - (j + .5) * len / m, STAIR_X1 - STAIR_X0, top, len / m, 0xb9b2a4); }
      B.add(STAIR_X0 + .05, (rz + 1) / 2 * .6, (STAIR_Z0 + STAIR_Z1) / 2, .1, 1, len, 0x555555);
    }
    const spots = [];
    if (k > 0) {
      // corridor lights, runner carpet
      B.add(0, .01, -1, 2.6, .02, 20, 0x7b1f2e); for (let z = -10; z <= 8; z += 3) B.add(0, H - .08, z, .5, .06, 1.2, 0xfff3d0, { emissive: 0xfff0c0, ei: 1.5 });
      B.add(0, H - .05, 0, W, .1, D, 0xfaf7ee);
      // guest rooms: bed, side table, desk with a TV, window
      const zs = i => -11 + i * 3.9;
      for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) {
        const zc = (zs(i) + zs(i + 1)) / 2, bx = sx * 8.4;
        B.add(bx, .3, zc, 2.1, .6, 1.7, 0xf4f4f4, { solid: true }); B.add(sx * 9.6, .8, zc, .15, 1, 1.8, 0x6b4b2a);
        B.add(bx, .65, zc, 2.0, .08, 1.6, k % 2 ? 0xb03a48 : 0x2f6aa8);
        B.add(sx * 9.9, .3, zc + 1.25, .5, .6, .5, 0x6b4b2a, { solid: true }); B.add(sx * 9.9, .72, zc + 1.25, .12, .2, .12, 0xffe9b0, { emissive: 0xffd890, ei: 1.6 });
        B.add(sx * 3.4, .4, zc - 1.3, .6, .8, 1.4, 0x6b4b2a, { solid: true }); B.add(sx * 3.4, 1.1, zc - 1.3, .08, .6, 1.0, 0x111111);
        B.add(sx * 10.85, 1.6, zc, .06, 1.3, 1.6, 0xaed6f1, { emissive: 0x7fb3d5, ei: .7 });
        const bedSpot = { x: bx, z: zc, level: k, side: sx, idx: i }; spots.push(bedSpot);
      }
      // suites at the back and the front rooms get a bed too
      for (const sx of [-1, 1]) { B.add(sx * 9, .3, -14, 2.2, .6, 2, 0xf4f4f4, { solid: true }); B.add(sx * 9, .3, 14.5, 2.2, .6, 2, 0xf4f4f4, { solid: true }); }
    }
    levels.push({ lg, B, H, segs, spots });
  }
  // lobby furniture
  {
    const B = levels[0].B, L = levels[0];
    B.add(-5, .55, 3.6, 7, 1.1, 1.2, 0x5a3a22, { solid: true }); B.add(-5, 1.12, 3.6, 7.1, .06, 1.3, 0xd8c6a0);
    for (const x of [-3.3, 3.3]) for (const z of [-5, 3, 11]) B.add(x * 1.3, 2.4, z, .9, 4.8, .9, 0xe2d6bd, { solid: true });
    B.add(-8, .35, -4, 3, .7, 1, 0x8a2b3a, { solid: true }); B.add(-8, .35, -1.5, 3, .7, 1, 0x8a2b3a, { solid: true }); B.add(-8, .25, -2.7, 1.4, .5, .7, 0x6b4b2a, { solid: true });
    B.add(-9.6, 1, 6, .6, 2, .6, 0x2f8f3a, { solid: true }); B.add(9.6, 1, 6, .6, 2, .6, 0x2f8f3a, { solid: true });
    // restaurant corner and bar
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const tx = 5.2 + c * 4.2, tz = -4 + r * 4; B.add(tx, .74, tz, 1.5, .08, 1.0, 0xfaf3e0, { solid: true }); B.add(tx, .37, tz, .1, .74, .1, 0x333333); for (const dx of [-1.1, 1.1]) B.add(tx + dx, .27, tz, .5, .08, .5, 0xa0522d); L.table = L.table || []; L.table.push({ x: tx, z: tz }); }
    B.add(7.5, .55, -13, 6.5, 1.1, 1, 0x3a1a0a, { solid: true }); B.add(7.5, 1.6, -15.6, 6.5, 2.2, .3, 0x5a3a22);
    for (let i = 0; i < 8; i++) B.add(4.8 + i * .75, 1.9, -15.4, .14, .5, .14, [0x2e86de, 0xe74c3c, 0x27ae60, 0xf1c40f][i % 4], { emissive: 0x222222 });
    B.add(0, LOBBY_H - .1, 0, W, .2, D, 0xfaf7ee); for (let z = -12; z <= 12; z += 6) for (const x of [-6, 0, 6]) B.add(x, LOBBY_H - .22, z, 1.6, .08, 1.6, 0xfff3d0, { emissive: 0xfff0c0, ei: 1.5 });
  }
  const base = [];
  for (let k = 0; k < N; k++) { const L = levels[k]; L.B.build(L.lg); L.obsList = [...L.B.obs, ...L.segs.map(s => [s[0], s[1], s[2], s[3]])]; }
  // the lift car, and a pair of sliding doors on every level
  const cabG = new THREE.Group(); g.add(cabG);
  const cb = new Boxes();
  cb.add(0, .03, CAB_Z, 2.8, .06, 3.4, 0x333333); cb.add(0, 2.55, CAB_Z, 2.8, .08, 3.4, 0xdddddd, { emissive: 0xffffff, ei: .8 });
  cb.add(0, 1.3, SHAFT.z1 - .1, 2.8, 2.6, .12, 0xb5b9be, { metal: .6 }); cb.add(-1.35, 1.3, CAB_Z, .1, 2.6, 3.4, 0xb5b9be, { metal: .6 }); cb.add(1.35, 1.3, CAB_Z, .1, 2.6, 3.4, 0xb5b9be, { metal: .6 });
  cb.add(1.2, 1.3, CAB_Z + 1, .06, .5, .3, 0x111111); cb.build(cabG);
  const doorM = new THREE.MeshStandardMaterial({ color: 0xa8adb3, metalness: .6, roughness: .35 }), doorG = new THREE.BoxGeometry(1.4, 2.4, .1), doors = [];
  for (let k = 0; k < N; k++) {
    const dl = new THREE.Mesh(doorG, doorM), dr = new THREE.Mesh(doorG, doorM); dl.position.set(-.7, 1.2, SHAFT.z0); dr.position.set(.7, 1.2, SHAFT.z0);
    levels[k].lg.add(dl, dr); doors.push([dl, dr]);
    const plate = labelMesh(k === 0 ? 'G' : String(k), .5, .5, { bg: '#111', fg: '#ffd24a', font: 'bold 90px sans-serif', px: 128, py: 128 }); plate.position.set(0, 2.7, SHAFT.z0 - .08); plate.rotation.y = Math.PI; levels[k].lg.add(plate);
  }
  const rec = labelMesh(v.name.toUpperCase(), 6, .8, { bg: '#10243a', fg: '#f6e6b4', px: 1024, py: 128, font: 'bold 72px sans-serif' }); rec.position.set(-5, 3.3, 2.95); rec.rotation.y = Math.PI; levels[0].lg.add(rec);
  // roof
  const roof = new Boxes(); roof.add(0, Htot + .1, 0, W, .2, D, 0xcfc8b8); roof.build(g);
  const lights = [new THREE.PointLight(0xfff0d8, 9, 0, 2), new THREE.PointLight(0xfff0d8, 9, 0, 2)]; lights.forEach(l => g.add(l));
  return { W, D, H: Htot, g, N, floors, levels, doors, cabG, lights, name: v.name, noLights: true, noWindows: true, noCeiling: true };
}

// ---------------------------------------------------------------- the running hotel
// `T` is what buildTower returned; `room` is world.room. cx,cz is the world position of local (0,0).
export function attachTower(T, room, world, ui) {
  const { levels, doors, cabG, lights, N } = T, cx = room.cx, cz = room.cz;
  const S = { level: 0, py: 0, base: 0, onStairs: false, cab: { level: 0, y: 0, target: null, door: 1 }, riding: false, booked: null };
  room.custom = S; room.levelH = LOBBY_H; room.camY = 0;
  const wobs = k => levels[k].obsList.map(o => ({ x0: cx + o[0], x1: cx + o[1], z0: cz + o[2], z1: cz + o[3] }));
  const obsC = [], obsO = [];
  for (let k = 0; k < N; k++) { obsC[k] = wobs(k); obsO[k] = obsC[k].slice(); obsC[k].push({ x0: cx - 1.5, x1: cx + 1.5, z0: cz + SHAFT.z0 - .15, z1: cz + SHAFT.z0 + .15 }); }
  Object.defineProperty(room, 'obstacles', { get: () => { const c = S.cab, open = c.level === S.level && c.target === null && c.door > .6; return (open ? obsO : obsC)[S.level]; }, set: () => {}, configurable: true });
  const floorLabel = hotelFloorLabel;
  const go = k => { if (S.cab.target !== null) return; S.cab.target = k; S.cab.door = S.cab.level === k ? S.cab.door : S.cab.door; S.cab.pending = true; };
  // spots for the current level
  const spots = [];
  room.spotsFor = () => {
    spots.length = 0; const k = S.level;
    if (S.riding) { spots.push({ x: cx, z: cz + CAB_Z, r: 3, label: 'Choose a floor', short: 'Floor', run: () => openFloors() }); return spots; }
    spots.push({ x: cx, z: cz + SHAFT.z0 - 1.5, r: 1.8, label: S.cab.level === k && S.cab.target === null ? 'Step into the lift' : 'Call the lift', short: 'Lift', run: () => callLift(k) });
    if (k === 0) {
      spots.push({ x: cx - 5, z: cz + 5.2, r: 2.4, label: 'Book a room at reception', short: 'Book', run: () => world.extras.hotelBook(S, room, T) });
      for (const t of levels[0].table || []) spots.push({ x: cx + t.x, z: cz + t.z, r: 1.8, label: 'Sit at a table (menu)', short: 'Sit', run: () => world.extras.hotelDine(T) });
      spots.push({ x: cx + 7.5, z: cz - 11.2, r: 2.4, label: 'Order a drink at the bar', short: 'Drink', run: () => world.extras.hotelBar(T) });
    }
    if (S.booked && S.booked.level === k) { const bs = levels[k].spots.find(s => s.side === S.booked.side && s.idx === S.booked.idx); if (bs) spots.push({ x: cx + bs.x, z: cz + bs.z, r: 2.2, label: `Sleep in your room (${S.booked.num})`, short: 'Sleep', run: () => world.extras.hotelSleep(S) }); }
    return spots;
  };
  function openFloors() {
    const items = []; for (let k = 0; k < N; k++) items.push({ id: k, name: floorLabel(k), icon: '🛗', price: 0, free: true, desc: k === S.level ? 'You are here' : '', label: 'Go' });
    ui.open({ title: 'Lift', sub: T.name, items, label: 'Go', closeAfter: true, buy: it => { if (it.id === S.level) return 'You are already here.'; go(it.id); return 'Going to ' + floorLabel(it.id); } });
  }
  function callLift(k) {
    const c = S.cab;
    if (c.level === k && c.target === null) { S.riding = true; S.px = cx; S.pz = cz + CAB_Z; world.ui?.notify('You step in. Choose a floor.', 'good'); openFloors(); return; }
    c.callTo = k; c.target = k; c.autoBoard = false; world.ui?.notify('The lift is coming…', 'good');
  }
  // movement hooks called from main.js
  S.locked = () => S.riding && S.cab.target !== null;
  S.tick = dt => {
    const c = S.cab, spd = 5.5;
    if (c.target !== null) {
      c.door = Math.max(0, c.door - dt * 1.6);
      if (c.door <= 0) {
        const ty = levelY(c.target), d = ty - c.y, step = Math.sign(d) * Math.min(Math.abs(d), spd * dt);
        c.y += step; if (Math.abs(ty - c.y) < .001) { c.y = ty; c.level = c.target; c.target = null; if (S.riding) { S.level = c.level; S.py = c.y; world.ui?.notify('Ding. ' + floorLabel(c.level), 'good'); } }
      }
    } else c.door = Math.min(1, c.door + dt * 1.2);
    cabG.position.y = c.y;
    for (let k = 0; k < N; k++) { const o = c.level === k && c.target === null ? c.door : (c.target !== null && c.level === k ? c.door : 0); const x = .7 + o * 1.05; doors[k][0].position.x = -x; doors[k][1].position.x = x; }
    // which levels are drawn
    const moving = c.target !== null;
    for (let k = 0; k < N; k++) levels[k].lg.visible = moving ? Math.abs(levelY(k) - c.y) < 8 || k === S.level : Math.abs(k - S.level) <= 1 || k === c.level;
    lights[0].position.set(cx, S.py + (S.level ? 2.6 : 4.0), cz + 4); lights[1].position.set(cx, S.py + (S.level ? 2.6 : 4.0), cz - 7);
    for (const l of lights) l.position.y = room.oy + (S.riding ? c.y : S.py) + 2.6 + (S.level ? 0 : 1.2);
    for (const l of lights) { l.position.x = cx; }
  };
  // after the player moved (x,z): decide level, stairs and y
  S.post = P => {
    const c = S.cab, lx = P.x - cx, lz = P.z - cz;
    if (S.riding) {
      if (c.target === null && c.door > .9) { // doors open: the player may step out
        if (lz < SHAFT.z0 + .1 && Math.abs(lx) < 1.6) { S.riding = false; world.ui?.notify('You step out onto ' + floorLabel(S.level) + '.'); }
      }
      P.y = room.oy + (S.riding ? c.y : S.py) + .1; room.camY = c.y; room.levelH = FLOOR_H + .6; return;
    }
    // the stair lane
    const inLane = lx > STAIR_X0 && lx < STAIR_X1 && lz < STAIR_Z0 && lz > STAIR_Z1 - .5;
    if (inLane) {
      if (!S.onStairs) { S.onStairs = true; S.base = lz > STAIR_Z0 - .3 || S.level === 0 ? S.level : (lz < STAIR_Z1 + .6 ? S.level - 1 : S.level); }
      const t = Math.min(1, Math.max(0, (STAIR_Z0 - lz) / (STAIR_Z0 - STAIR_Z1)));
      S.py = levelY(S.base) + rise(S.base) * t; S.level = t > .5 ? S.base + 1 : S.base;
    } else { if (S.onStairs) { S.onStairs = false; S.py = levelY(S.level); } else S.py = levelY(S.level); }
    // never let the player fall through the cab shaft when no lift is there
    P.y = room.oy + S.py + .1; room.camY = S.py; room.levelH = S.level === 0 ? LOBBY_H : FLOOR_H + .4;
    for (let k = 0; k < N; k++) if (!(S.cab.target !== null)) levels[k].lg.visible = Math.abs(k - S.level) <= 1 || k === S.cab.level;
  };
  return S;
}
export { levelY, CAB_Z, SHAFT };
