// Named places you can walk into: restaurants, car centres, phone shops, general shops and big hotels.
// Each venue has its own interior, staff and "spots" (things you can press E on).
import * as THREE from 'three';
import { buildings, SPECIALS } from '../buildings.js?v=3';
import { groundH } from '../roads.js?v=4';
import { OCCUPATIONS } from '../npc/occupations.js';
import { Person } from '../people.js';
import { Vehicle } from '../vehicles.js?v=5';
import { Rng } from '../util.js';
import { Boxes, labelMesh } from './boxes.js';
import { CARS, DEALERS, FOOD, DRINKS } from './catalog.js';
import { buildTower, towerExterior } from './hotel.js';

const hash01 = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------- the real names (as signs only) ----------
const LOCAL = ['cassava', 'plasas', 'groundnut', 'jollof', 'okra', 'pepper', 'achekeh', 'friedfish', 'plantain'];
const INTL = ['burger', 'pizza', 'spaghetti', 'caesar', 'club', 'fishchips', 'steak', 'curry', 'shawarma', 'friedrice'];
const SWEET = ['icecream', 'cake'];
const STYLE = {
  local: { menu: [...LOCAL, ...SWEET], drinks: ['water', 'cola', 'gingerbr', 'palmwine', 'lager', 'juice'] },
  mixed: { menu: ['jollof', 'cassava', 'friedfish', 'burger', 'pizza', 'spaghetti', 'steak', 'caesar', ...SWEET], drinks: ['water', 'cola', 'juice', 'lager', 'stout', 'coffee'] },
  beach: { menu: ['pepper', 'friedfish', 'achekeh', 'lobster', 'fishchips', 'jollof', 'burger', 'caesar', ...SWEET], drinks: ['water', 'cola', 'juice', 'lager', 'cocktail', 'palmwine'] },
  pizza: { menu: ['pizza', 'spaghetti', 'caesar', 'burger', 'club', ...SWEET], drinks: ['water', 'cola', 'juice', 'coffee', 'cocktail'] },
  asian: { menu: ['friedrice', 'curry', 'shawarma', 'mezze', 'caesar', ...SWEET], drinks: ['water', 'cola', 'juice', 'coffee'] },
  bakery: { menu: ['club', 'burger', 'plantain', 'cake', 'icecream', 'jollof'], drinks: ['water', 'cola', 'juice', 'coffee'] },
};
// [name, style, anchor x, anchor z]  (anchors are spread around Freetown; the nearest free building is used)
const RESTAURANTS = [
  ['Bliss Restaurant', 'mixed', -4900, -700], ['Crown Bakery and Restaurant', 'bakery', -4700, -760], ['Bamboo Hut', 'local', -5050, -640],
  ["Prince's Pizza", 'pizza', -4850, -820], ['Diaspora Restaurant', 'local', -3990, -940], ['Indochine', 'asian', -3900, -1040],
  ['The Cube', 'mixed', -4050, -1010], ["Gusto's", 'pizza', -3860, -920], ['Mamba Point Lagoonda', 'mixed', -5450, -1040],
  ["Alex's Beach Bar and Restaurant", 'beach', -5530, -1110], ['Family Kingdom Restaurant', 'beach', -6030, -300], ["Roy's Beach Bar", 'beach', -6090, -360],
  ['Atlantic Restaurant', 'beach', -6000, -260], ["Tessa's", 'mixed', -6120, -330], ['Gigibonta Italian Kitchen', 'pizza', -6060, -410],
  ['DeVillage Beach Bar', 'beach', -6140, -250], ['Oasis Restaurant', 'local', -5300, -800], ["Angels Delight", 'local', -2650, -1130],
  ['Country Lodge Restaurant', 'mixed', -4600, -520], ['Lumley Beach Grill', 'beach', -6040, -440],
];
const CAR_CENTRES = [
  ['Freetown Motors', 0, -3925, -1020], ['Prestige Auto Centre', 1, -5500, -1060], ['Wilkinson Road Car Centre', 2, -4850, -760], ['Lumley Supercar Gallery', 3, -6050, -380],
];
const PHONE_SHOPS = [['Phone World', -3980, -990], ['Connect Mobile Centre', -4800, -720], ['Lumley Phone Hub', -6020, -330], ['Kissy Mobile Mart', -2640, -1150], ['Aberdeen Tech Point', -5480, -1070]];
// big hotels (names as text signs only)
const TOWERS = [
  ['Radisson Blu Mammy Yoko', -6070, -360, 15], ['Family Kingdom Resort', -6020, -270, 12], ['Atlantic Lumley Hotel', -5990, -420, 11],
  ['Cape Sierra Hotel', -5620, -1010, 13], ['Bintumani Hotel', -5880, -520, 14], ['Golden Tulip Kimbima', -4950, -640, 12],
];

export class Venues {
  constructor(world, game) {
    this.world = world; this.G = game; this.byB = new Map(); this.list = []; this.towers = [];
  }
  // pick the nearest free, big-enough building to (ax,az)
  _pick(ax, az, used, minW = 6.5, minD = 6, maxFloors = 5, maxR = 520) {
    let best = null, bd = maxR * maxR;
    for (const b of buildings) {
      if (used.has(b) || b.floors > maxFloors || b.w < minW || b.d < minD) continue;
      const d = (b.x - ax) ** 2 + (b.z - az) ** 2; if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  _enterable(b, kind, title, venue, off) {
    const fx = Math.sin(b.th), fz = Math.cos(b.th), o = off ?? b.d / 2 + 1.1;
    return { src: b, x: b.x, z: b.z, th: b.th, w: b.w, d: b.d, gy: b.gy, kind, zt: b.zt, title, venue, propertyId: null, propertyCost: null, bookingCost: null, door: { x: b.x + fx * o, z: b.z + fz * o } };
  }
  // called once from createWorld with the list the game already built
  assign(enterables) {
    const used = new Set(enterables.map(e => e.src));
    const add = e => { enterables.push(e); this.byB.set(e, e.venue); this.list.push(e); };
    // 1. restaurants
    for (const [name, style, ax, az] of RESTAURANTS) {
      const b = this._pick(ax, az, used); if (!b) continue; used.add(b);
      add(this._enterable(b, 'venue', name, { type: 'restaurant', name, style, ...STYLE[style] }));
    }
    // 2. car centres
    for (const [name, idx, ax, az] of CAR_CENTRES) {
      const b = this._pick(ax, az, used, 9, 8); if (!b) continue; used.add(b);
      add(this._enterable(b, 'venue', name, { type: 'cars', name, cars: DEALERS[idx].cars }));
    }
    // 3. phone shops
    for (const [name, ax, az] of PHONE_SHOPS) {
      const b = this._pick(ax, az, used, 7, 6); if (!b) continue; used.add(b);
      add(this._enterable(b, 'venue', name, { type: 'phones', name }));
    }
    // 4. the shops that already exist get a trade: grocery, clothes or pharmacy
    const GR = ['Corner Shop', 'Mama Kadi Store', 'Fatmata Provisions', 'Lumley Mini Mart', 'Kamara Stores'], CL = ['Gara Fashion House', 'Freetown Styles', 'Salone Threads'], PH = ['Family Pharmacy', 'Sierra Care Pharmacy', 'HealthPlus Chemist'];
    let n = 0;
    for (const e of enterables) {
      if (e.kind !== 'shop' || e.venue) continue; n++;
      const h = hash01(n * 3.7 + 1), type = h < .2 ? 'pharmacy' : h < .45 ? 'clothes' : 'grocery', names = type === 'pharmacy' ? PH : type === 'clothes' ? CL : GR;
      const name = names[(n * 7) % names.length]; e.venue = { type, name }; e.title = name; this.byB.set(e, e.venue); this.list.push(e);
    }
    // 5. big hotels
    for (const [name, ax, az, floors] of TOWERS) {
      const b = this._pick(ax, az, used, 6.5, 6, 9, 700); if (!b) continue; used.add(b);
      const e = this._enterable(b, 'venue', name, { type: 'tower', name, floors }, 17.2);
      e.th = b.th; e.w = 22; e.d = 34; e.gy = b.gy; e.x = b.x; e.z = b.z;
      const fx = Math.sin(b.th), fz = Math.cos(b.th); e.door = { x: b.x + fx * 18.2, z: b.z + fz * 18.2 };
      add(e); this.towers.push(e);
    }
    return enterables;
  }
  // the outside: signs for each named place, and the tall towers
  buildOutside(scene, addSolid) {
    for (const e of this.list) {
      const v = e.venue, fx = Math.sin(e.th), fz = Math.cos(e.th);
      if (v.type === 'tower') { towerExterior(scene, e, v, addSolid); continue; }
      const w = Math.min(e.w * .85, 5), colors = { restaurant: ['#5a1a10', '#ffe2b0'], cars: ['#101820', '#ffd24a'], phones: ['#0b3d91', '#ffffff'], grocery: ['#1e6b34', '#ffffff'], clothes: ['#6a1b9a', '#ffffff'], pharmacy: ['#ffffff', '#c0392b'] }[v.type] || ['#222', '#fff'];
      const sign = labelMesh(v.name.toUpperCase(), w, w * .2, { bg: colors[0], fg: colors[1] });
      sign.material.polygonOffset = true; sign.material.polygonOffsetFactor = -3; sign.material.polygonOffsetUnits = -3;
      sign.position.set(e.x + fx * (e.d / 2 + .16), e.gy + 3, e.z + fz * (e.d / 2 + .1)); sign.rotation.y = e.th; scene.add(sign);
    }
  }
  get(b) { return this.byB.get(b) ? { b, v: this.byB.get(b) } : null; }
}

// ---------------------------------------------------------------- interiors
function shell(B, W, D, H, floor = 0x8a7a66, wall = 0xe9dfc9) {
  B.add(0, -.1, 0, W, .2, D, floor, { rough: .5 });
  const t = .2;
  B.add(0, H / 2, -D / 2 + t / 2, W, H, t, wall); B.add(-W / 2 + t / 2, H / 2, 0, t, H, D, wall); B.add(W / 2 - t / 2, H / 2, 0, t, H, D, wall); B.add(0, H / 2, D / 2 - t / 2, W, H, t, wall);
}
const SEATS = [[-1.1, 0], [1.1, 0]];
export function buildRestaurant(b, v, ctx) {
  const W = 18, D = 14, H = 3.6, B = new Boxes(), tables = [];
  shell(B, W, D, H, 0x6b4a2f, 0xf1e6d0);
  B.add(0, H - .05, 0, W, .1, D, 0xf6f0e2);
  // kitchen pass at the back, bar shelf, plants
  B.stand(-3.5, -D / 2 + 1.2, 8, 1.0, 1, 0x7a8a96, { solid: true, metal: .5 });
  B.stand(-3.5, -D / 2 + .5, 8, 2.2, .4, 0x555e66, { solid: true });
  B.stand(6.5, -D / 2 + 1, 4, 1.1, 1, 0x4a2c14, { solid: true });
  for (const x of [-8.3, 8.3]) B.stand(x, D / 2 - 1.2, .7, 1.1, .7, 0x2f8f3a, { solid: true });
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    const tx = -5.6 + c * 5.6, tz = -.4 + r * 3.9;
    B.stand(tx, tz, 1.5, .08, 1.0, 0xfaf3e0, { y0: .72, solid: true }); B.stand(tx, tz, .1, .72, .1, 0x333333);
    for (const [dx] of SEATS) B.stand(tx + dx, tz, .5, .08, .5, 0xa0522d, { y0: .45 }), B.stand(tx + dx * 1.18, tz, .06, .5, .5, 0xa0522d, { y0: .5 });
    tables.push({ id: tables.length, x: tx, z: tz, seats: SEATS.map(([dx]) => ({ x: tx + dx, z: tz, face: dx < 0 ? Math.PI / 2 : -Math.PI / 2 })) });
  }
  // hanging lamps
  for (let i = 0; i < 6; i++) B.add(-6 + i * 2.4, H - .5, .6, .3, .3, .3, 0xffd9a0, { emissive: 0xffc070, ei: 1.4 });
  return { W, D, H, B, tables };
}

export function buildCarCentre(b, v, ctx) {
  const W = 22, D = 16, H = 4.6, B = new Boxes();
  shell(B, W, D, H, 0x1c1f24, 0xdfe6ec);
  B.add(0, H - .05, 0, W, .1, D, 0xffffff, { emissive: 0xffffff, ei: .6 });
  B.stand(7.2, -D / 2 + 1, 5.2, 1.0, 1.0, 0x20272e, { solid: true }); // sales desk
  const cars = v.cars, pads = [];
  const n = cars.length, span = W - 5, step = span / Math.max(1, n - 1);
  cars.forEach((id, i) => {
    const x = n === 1 ? 0 : -span / 2 + i * step, z = -1.5 + (i % 2 ? 1.6 : -.2);
    B.stand(x, z, 3.6, .18, 6, 0x2d343c, { solid: false }); pads.push({ id, x, z });
  });
  return { W, D, H, B, pads };
}
export function buildPhoneShop(b, v) {
  const W = 12, D = 9, H = 3.3, B = new Boxes();
  shell(B, W, D, H, 0xe4e6ea, 0xf4f7fb);
  B.add(0, H - .05, 0, W, .1, D, 0xffffff, { emissive: 0xffffff, ei: .4 });
  B.stand(0, -.6, 6.2, 1.0, 1.1, 0x1b365d, { solid: true });
  B.stand(0, -.6, 6.0, .06, .9, 0x9ed0ff, { y0: 1.0 });
  for (let i = 0; i < 6; i++) B.stand(-2.5 + i * 1, -.6, .3, .02, .55, [0x111111, 0x2e86de, 0xdddddd, 0x8e44ad, 0x16a085, 0xe74c3c][i], { y0: 1.06 });
  for (const sx of [-1, 1]) { B.stand(sx * (W / 2 - .5), -2, .5, 2.0, 6, 0x24303c, { solid: true }); for (let i = 0; i < 12; i++) B.stand(sx * (W / 2 - .78), -4.6 + i * .5, .05, .25, .3, 0x111111, { y0: 1.1 + (i % 3) * .25 }); }
  return { W, D, H, B };
}
const SHOP_COL = { grocery: [0xd7c9a0, 0xfaf4e1], clothes: [0xcfd3e6, 0xf2f2fb], pharmacy: [0xe8f3ee, 0xfafffd] };
export function buildGoodsShop(b, v) {
  const W = 9, D = 7, H = 3.2, B = new Boxes(), [fl, wl] = SHOP_COL[v.type] || SHOP_COL.grocery;
  shell(B, W, D, H, fl, wl);
  B.add(0, H - .05, 0, W, .1, D, 0xffffff, { emissive: 0xffffff, ei: .35 });
  B.stand(0, -D / 2 + 1.5, 5, 1.0, .8, 0x5a3a22, { solid: true });
  const cols = v.type === 'clothes' ? [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71, 0x9b59b6] : v.type === 'pharmacy' ? [0xffffff, 0x2ecc71, 0xe74c3c, 0x3498db] : [0xf39c12, 0xc0392b, 0x27ae60, 0x2980b9, 0xecf0f1];
  for (const sx of [-1, 1]) { B.stand(sx * (W / 2 - .55), 0, .6, 2.2, 5.6, 0x6b4b2a, { solid: true }); for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) B.stand(sx * (W / 2 - .95), -2.5 + i * .6, .25, .28, .3, cols[(r * 3 + i) % cols.length], { y0: .35 + r * .5 }); }
  B.stand(0, 1.4, 1.6, 1.2, .8, 0x6b4b2a, { solid: true });
  return { W, D, H, B };
}

export function interiorFor(b) { return b.venue ? b.venue : null; }
