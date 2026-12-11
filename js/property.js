import * as THREE from 'three';
import { addSolid } from './buildings.js?v=3';
import { randomStreetSpot, nearestRoad, surfaceH } from './roads.js?v=3';
import { textTex } from './tex.js';
import { Rng, clamp } from './util.js';

export const STRUCTURES = [
  { id: 'school', name: 'Community school', cost: 1800, color: '#e7ddbd', accent: '#1e7a43', desc: 'Classrooms, a covered assembly area and a bright school sign.' },
  { id: 'studio', name: 'Recording studio', cost: 2400, color: '#20272d', accent: '#21c55d', desc: 'A modern glass-fronted studio with a control room and lounge.' },
  { id: 'hospital', name: 'Health clinic', cost: 4200, color: '#f2f4ef', accent: '#c0392b', desc: 'A clean clinic with reception, treatment rooms and a red cross.' },
  { id: 'shop', name: 'Provision shop', cost: 900, color: '#f4d06f', accent: '#1d6f42', desc: 'A colourful street shop with awning, shelves and a market sign.' },
  { id: 'office', name: 'Business office', cost: 1600, color: '#d9d6c9', accent: '#1597d6', desc: 'A multi-storey office with glass windows and a modern entrance.' },
  { id: 'market', name: 'Market hall', cost: 2200, color: '#d9a85f', accent: '#7b3f1d', desc: 'An open hall with roof, columns and individual trading stalls.' },
];

const mat = (color, roughness = .72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const box = (w, h, d, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
};
const sign = (text, bg, fg, w = 4.2, h = .8) => {
  const g = new THREE.Group(), p = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: textTex(text, { w: 512, h: 128, bg, fg, outline: null }), side: THREE.DoubleSide })
  );
  p.position.z = .03; g.add(p); return g;
};

function shell(g, w, h, d, color, accent) {
  g.add(box(w, h, d, mat(color), 0, h / 2, 0));
  g.add(box(w + .4, .18, d + .4, mat(accent), 0, h + .09, 0));
  for (let i = -1; i <= 1; i++) {
    const x = i * w * .28;
    g.add(box(w * .16, h * .22, .06, mat('#b9d7df', .25, .15), x, h * .58, d / 2 + .035));
  }
}

function buildSchool(g, cfg) {
  shell(g, 13, 6.2, 8, cfg.color, cfg.accent);
  g.add(box(7.2, .28, 3.2, mat('#d8c89d'), 0, .14, 4.8));
  g.add(box(2.2, 2.8, .12, mat('#31533f'), 0, 1.4, 4.02));
  const s = sign('COMMUNITY SCHOOL', cfg.accent, '#ffffff', 6.2, 1.05); s.position.set(0, 4.7, 4.08); g.add(s);
}

function buildStudio(g, cfg) {
  shell(g, 11, 7.2, 8.5, cfg.color, cfg.accent);
  for (let i = -1; i <= 1; i++) g.add(box(2.7, 3.2, .08, mat('#9bd5df', .18, .35), i * 3.1, 3.4, 4.27));
  g.add(box(3.4, 2.6, .12, mat('#111820'), 0, 1.3, 4.28));
  const s = sign('SALONE STUDIO', cfg.accent, '#ffffff', 5.8, 1); s.position.set(0, 5.8, 4.32); g.add(s);
}

function buildHospital(g, cfg) {
  shell(g, 14, 7.2, 9, cfg.color, cfg.accent);
  g.add(box(3.2, 2.8, .12, mat('#ffffff'), 0, 1.4, 4.52));
  g.add(box(.58, 2.8, .16, mat(cfg.accent), 0, 5.05, 4.56));
  g.add(box(2.5, .58, .16, mat(cfg.accent), 0, 5.05, 4.56));
  const s = sign('HEALTH CLINIC  +', cfg.accent, '#ffffff', 6.8, 1); s.position.set(0, 6.15, 4.56); g.add(s);
}

function buildShop(g, cfg) {
  shell(g, 8.5, 5.2, 6.5, cfg.color, cfg.accent);
  g.add(box(7.2, .22, 2.4, mat(cfg.accent), 0, 3.15, 4.15));
  g.add(box(2.6, 2.6, .12, mat('#314436'), 0, 1.3, 3.28));
  for (let i = -1; i <= 1; i++) g.add(box(.12, 1.7, .15, mat(cfg.accent), i * 2.2, 1.1, 3.35));
  const s = sign('PROVISION SHOP', cfg.accent, '#ffffff', 5.8, 1); s.position.set(0, 4.35, 3.32); g.add(s);
}

function buildOffice(g, cfg) {
  shell(g, 12, 11.5, 8.5, cfg.color, cfg.accent);
  for (let floor = 0; floor < 3; floor++) for (let i = -2; i <= 2; i++) {
    g.add(box(1.45, 1.65, .08, mat('#9ad1df', .18, .28), i * 2.15, 3.1 + floor * 2.65, 4.28));
  }
  g.add(box(3.1, 3.1, .13, mat('#183f50'), 0, 1.55, 4.31));
  const s = sign('BUSINESS OFFICE', cfg.accent, '#ffffff', 6.3, 1); s.position.set(0, 9.8, 4.34); g.add(s);
}

function buildMarket(g, cfg) {
  g.add(box(16, .45, 12, mat('#7c4b2a'), 0, .22, 0));
  g.add(box(16.8, .22, 12.8, mat(cfg.accent), 0, 5.15, 0));
  for (let x = -7; x <= 7; x += 3.5) for (let z = -5; z <= 5; z += 5) g.add(box(.28, 5, .28, mat('#e5d6b8'), x, 2.5, z));
  for (let i = -2; i <= 2; i++) {
    g.add(box(2.6, 1.5, 1.2, mat(i % 2 ? '#f0c35b' : '#cf5c3c'), i * 3, .75, 3.9));
    g.add(box(2.8, .18, 1.55, mat(cfg.accent), i * 3, 1.62, 3.9));
  }
  const s = sign('MARKET HALL', cfg.accent, '#ffffff', 7, 1); s.position.set(0, 4.45, 6.45); g.add(s);
}

function makeModel(type) {
  const cfg = STRUCTURES.find(s => s.id === type) || STRUCTURES[3], g = new THREE.Group();
  ({ school: buildSchool, studio: buildStudio, hospital: buildHospital, shop: buildShop, office: buildOffice, market: buildMarket })[type]?.(g, cfg);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function addEnterable(game, lot, type) {
  const cfg = STRUCTURES.find(s => s.id === type);
  const kind = type === 'school' ? 'school' : type === 'hospital' ? 'clinic' : 'shop';
  const w = type === 'market' ? 16 : type === 'hospital' || type === 'school' ? 14 : type === 'office' ? 12 : 11;
  const d = type === 'market' ? 12 : type === 'hospital' || type === 'school' ? 9 : 8.5;
  const b = { x: lot.x, z: lot.z, th: lot.heading, w, d, gy: lot.y, kind, title: cfg.name };
  const fx = Math.sin(lot.heading), fz = Math.cos(lot.heading);
  game.world.enterables.push({
    src: b, x: lot.x, z: lot.z, th: lot.heading, w, d, gy: lot.y, kind, zt: 'custom',
    title: cfg.name, propertyId: lot.id, propertyCost: 0,
    door: { x: lot.x + fx * (d / 2 + 1.1), z: lot.z + fz * (d / 2 + 1.1) },
  });
}

export function createPropertySystem(game) {
  const rng = new Rng(90431), lots = [], saved = game.S.properties || [];
  const findLot = () => {
    for (let i = 0; i < 24; i++) {
      const s = randomStreetSpot(game.P.x, game.P.z, 55, 280, rng);
      if (!s || Math.hypot(s.x - game.P.x, s.z - game.P.z) < 38) continue;
      const q = nearestRoad(s.x, s.z);
      if (q && q.d < 55) return { x: s.x, z: s.z, heading: q ? Math.atan2(q.tx, q.tz) : 0 };
    }
    return { x: game.P.x + 60, z: game.P.z + 40, heading: 0 };
  };
  const makeLot = (i, data = {}) => {
    const pos = data.x !== undefined ? data : findLot();
    const lot = { id: data.id || `plot-${i + 1}`, x: pos.x, z: pos.z, y: surfaceH(pos.x, pos.z), heading: pos.heading || 0,
      landCost: data.landCost || 650 + i * 180, owned: !!data.owned, structure: data.structure || null,
      structureCost: data.structureCost || 0 };
    lots.push(lot);
    if (lot.owned && lot.structure) build(lot, lot.structure, false);
    return lot;
  };
  const build = (lot, type, charge = true) => {
    const cfg = STRUCTURES.find(s => s.id === type);
    if (!cfg || !lot.owned || lot.structure) return false;
    if (charge && game.S.money < cfg.cost) { game.ui.notify('Not enough money to build this structure.', 'warn'); return false; }
    if (charge) game.S.money -= cfg.cost;
    const g = makeModel(type); g.position.set(lot.x, lot.y, lot.z); g.rotation.y = lot.heading; game.scene.add(g);
    const w = type === 'market' ? 16 : type === 'hospital' || type === 'school' ? 14 : type === 'office' ? 12 : 11;
    const d = type === 'market' ? 12 : type === 'hospital' || type === 'school' ? 9 : 8.5;
    addSolid({ x: lot.x, z: lot.z, hw: w / 2, hd: d / 2, c: Math.cos(lot.heading), s: Math.sin(lot.heading) });
    lot.structure = type; lot.structureCost = cfg.cost;
    addEnterable(game, lot, type);
    if (charge) {
      game.S.properties = lots.filter(l => l.owned).map(l => ({ id: l.id, x: l.x, z: l.z, y: l.y, heading: l.heading, landCost: l.landCost, owned: true, structure: l.structure, structureCost: l.structureCost }));
      game.dirty = true; game.ui.notify(`${cfg.name} built on your plot.`, 'good'); game.story?.update?.();
    }
    return true;
  };
  for (let i = 0; i < 4; i++) {
    const data = saved.find(p => p.id === `plot-${i + 1}`);
    makeLot(i, data || {});
  }
  const purchase = id => {
    const lot = lots.find(l => l.id === id); if (!lot || lot.owned) return false;
    if (game.S.money < lot.landCost) { game.ui.notify('Not enough money for this plot.', 'warn'); return false; }
    game.S.money -= lot.landCost; lot.owned = true;
    game.S.properties = lots.filter(l => l.owned).map(l => ({ id: l.id, x: l.x, z: l.z, y: l.y, heading: l.heading, landCost: l.landCost, owned: true, structure: l.structure, structureCost: l.structureCost }));
    game.dirty = true; game.ui.notify(`Plot purchased for NLe ${lot.landCost}.`, 'good'); game.story?.update?.(); return true;
  };
  return {
    lots, STRUCTURES,
    purchase, build: (id, type) => { const lot = lots.find(l => l.id === id); return lot ? build(lot, type, true) : false; },
    totalValue: () => lots.reduce((n, l) => n + (l.owned ? l.landCost + (l.structureCost || 0) : 0), 0),
  };
}
