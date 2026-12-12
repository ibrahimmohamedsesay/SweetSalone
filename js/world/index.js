// The single integration point for the townspeople, sound and interior systems
// (adapted from the paste's world/index.js to plug into this game's engine instead of replacing it).
// createWorld() runs once after the city is built; tickWorld() runs every frame from main.js.
import * as THREE from 'three';

// --- the game's own modules ---
import { buildings, stalls, musicSpots, solids, hitsSolid, resolveSolids, SPECIALS } from '../buildings.js?v=3';
import { terrainH, seaAt, urbanAt, inSL, HOODS, TOWNS, LANDMARKS, WORLD, nearestHood } from '../geo.js';
import { roads, nearestRoad, groundH, surfaceH, ZONES } from '../roads.js?v=4';
import { textTex } from '../tex.js';
import { Person } from '../people.js';

// --- NPC ---
import { initNPCs, updateNPCs } from '../npc/index.js?v=4';
import { navgraph } from '../npc/navgraph.js?v=3';
import { OCCUPATIONS } from '../npc/occupations.js';
import { LLMClient } from '../npc/llm.js';
import { InteractionManager } from '../npc/interactions.js?v=3';
import { buildExpandedInterior } from '../npc/interiors-expanded.js';
import { buildInteriorInto } from '../npc/interiors.js';
import { Venues, buildRestaurant, buildCarCentre, buildPhoneShop, buildGoodsShop } from '../extras/venues.js?v=1';
import { buildTower, attachTower } from '../extras/hotel.js';
import { addSolid } from '../buildings.js?v=3';
import { ConversationManager } from '../npc/conversations.js';
import { CrimeSystem } from '../npc/crimes.js?v=4';
import { warmUpVoices } from '../npc/speech.js';

// --- economy and player ---
import { PlayerWallet, formatSLL } from '../economy/money.js';
import { PlayerStats } from '../player/stats.js';

// --- audio ---
import { AmbientZones } from '../audio/ambient-zones.js';
import { Radio } from '../audio/radio.js';
import { Barks } from '../audio/barks.js';
import { EngineBarks } from '../audio/engine-barks.js';

// ============================================================================
// CREATE
// ============================================================================

export function createWorld(game) {
  const { S, P } = game;
  const world = {
    game, scene: game.scene, sound: game.sound,
    // world data
    solids, hitsSolid, resolveSolids,
    buildings, stalls, musicSpots,
    terrainH, seaAt, urbanAt, inSL,
    HOODS, TOWNS, WORLD, nearestHood,
    roads, nearestRoad, groundH, ZONES,
    // state
    time: 0, hours: game.hours, day: S.day || 0,
    player: { id: 'player', x: P.x, z: P.z, y: P.y, yaw: 0, hidden: false, exitRequested: false },
    flags: {},
    settings: S,
    wallet: new PlayerWallet(S, () => { game.dirty = true; }),
    stats: new PlayerStats(S.stats || {}),
    vehicles: game.traffic,
    weather: { rain: 0 },
    economyClock: 0,
    playerVehicle: () => P.vehicle,
    templates: () => game.TPL,
    vary: () => S.vary,
    shadows: () => !!game.Q.shadow,
    cap: () => Math.max(4, Math.round(game.Q.npc * S.density)),
    meshRange: () => (game.Q.npc <= 16 ? 55 : game.Q.npc <= 32 ? 70 : 85),
    ui: game.ui,
    room: null,
    jail: null,
  };

  // 1. Buildings you can walk into, and the places people work
  world.venues = new Venues(world, game);
  world.enterables = world.venues.assign(chooseEnterables());
  buildSigns(game.scene, world.enterables);
  world.venues.buildOutside(game.scene, addSolid);
  const places = workPlaces(world.enterables);
  world.workPlaces = kind => places[kind] || [];
  world.signalPlaces = signalPlaces();

  // 2. NPCs
  initNPCs(world, game.scene);
  world.emitEvent = (kind, data) => world.crowd.emitEvent(kind, data);
  navgraph.ensure(P.x, P.z, 220);
  world.crowd.spawnInitial(world.player);
  const policeOccupation = OCCUPATIONS.find(o => o.id === 'police');
  for (const station of world.enterables.filter(e => e.kind === 'police')) {
    world.crowd.spawnAt(station.door.x, station.door.z, { occupation: policeOccupation });
  }

  // 3. Behaviours
  world.conversations = new ConversationManager(world);
  world.crimes = new CrimeSystem(world);

  // 4. Player systems
  world.interactions = new InteractionManager(world);
  world.llm = new LLMClient({ endpoint: '/api/chat', enabled: false });   // no chat server here: written lines instead

  // 5. Audio
  world.radio = new Radio(world.sound);
  world.radio.setVolume(S.mvol);
  world.barks = new Barks(world.sound, { volumeScale: 0.85 });
  world.engineBarks = new EngineBarks(world, { volumeScale: 0.75 });
  world.ambient = new AmbientZones(world, world.sound);
  world.ambient.init();
  warmUpVoices();

  // 6. Hooks into the game
  world.onSay = (npc, text) => game.ui.say(npc, text);
  world.onDodge = (npc, v) => {
    game.ui.say(npc, ['Eh! Driv slo o!', 'Wetin du yu?!', 'Luk di rod!', 'Yu wan kil mi?'][Math.floor(Math.random() * 4)]);
    world.barks.play(npc, 'warn', { pan: 0, volume: 0.5 });
    // driving fast at people where others can see it is a crime
    if (Math.abs(v.speed) > 9 && world.time - (world._lastReckless ?? -9) > 4) {
      world._lastReckless = world.time;
      world.crimes.commitPlayerCrime('reckless', world.crimes.witnesses(npc.x, npc.z));
    }
  };
  world.onCrash = (v, speed) => {
    if (speed > 6 && world.time - (world._lastCrash ?? -9) > 3) { world._lastCrash = world.time; world.crimes.commitPlayerCrime('vandalism', world.crimes.witnesses(v.x, v.z)); }
  };
  world.onBarkShout = ({ phrase, v }) => game.ui.say(vehicleAnchor(v), phrase);
  world.onEnterBuilding = (b) => enterRoom(world, b);
  world.onExitBuilding = (b) => exitRoom(world, b);
  world.skipHours = h => game.skipHours(h);
  return world;
}

// ============================================================================
// TICK — called every frame
// ============================================================================

export function tickWorld(world, dt, input) {
  const game = world.game, P = game.P, p = world.player;
  world.time = game.clock; world.hours = game.hours; world.day = game.S.day || 0;
  p.x = P.x; p.z = P.z; p.y = P.y; p.yaw = game.cam.yaw;
  world.district = nearestHood(p.x, p.z).place?.name || 'Freetown';
  const env = world.env = { time: world.time, hour: world.hours, day: world.day, player: p, playerVehicle: P.vehicle, district: world.district, weather: world.weather, sound: world.sound, crowd: world.crowd };

  // ---------- player needs ----------
  world.stats.tick(dt, { running: !P.vehicle && input.run && (input.x || input.y), driving: !!P.vehicle });
  const note = world.stats.reminder(world.time); if (note) game.ui.notify(note);

  // ---------- people ----------
  updateNPCs(dt, world);
  world.economyClock += dt;
  if (world.economyClock >= 8) {
    world.economyClock = 0;
    for (const npc of world.crowd.list) {
      if (!npc.wallet || !npc.dailyWage) continue;
      const change = npc.dailyWage * .004 * (.75 + Math.random() * .5);
      npc.wallet.credit(change, 'work_income');
      npc.wealthChange = change / 1000;
    }
  }
  world.conversations.update(dt, env);
  world.crimes.update(dt, env);

  // ---------- sound ----------
  world.engineBarks.update(dt, env);
  world.radio.hours = world.hours;
  if (P.vehicle) world.radio.update(dt, env);
  world.ambient.update(dt, env);

  // ---------- inside a building ----------
  if (world.room) for (const npc of world.room.people) {
    const d = Math.hypot(p.x - npc.x, p.z - npc.z), face = d < 6 ? Math.atan2(p.x - npc.x, p.z - npc.z) : npc.homeYaw;
    npc.yaw += Math.atan2(Math.sin(face - npc.yaw), Math.cos(face - npc.yaw)) * Math.min(1, dt * 4);
    npc.p.pose(npc.speaking && npc.speaking.until > world.time ? 'talk' : 'idle', dt);
    npc.p.group.rotation.y = npc.yaw;
  }

  // ---------- what E does right now ----------
  if (game.ui.isDialogOpen()) {
    const t = world.interactions.current;
    if (t?.kind === 'npc' && Math.hypot(t.npc.x - p.x, t.npc.z - p.z) > 4.5) game.ui.hideDialog();
  } else if (!P.vehicle) world.interactions.update(p, world.crowd);
  else { world.interactions.current = null; world.interactions.prompt = null; }
}

// ============================================================================
// Buildings with doors you can use
// ============================================================================

const TITLE = { mosque: 'the mosque', church: 'the church', school: 'the school', police: 'the police station', clinic: 'the health centre', bank: 'the bank', bar: 'the bar', hotel: 'the guest house', shop: 'the shop', resid: 'the house' };
const HOTEL_NAMES = [
  ['Sierra Palms', 180000],
  ['Atlantic Hotel', 240000],
  ['Radisson Blu', 320000],
];
const hash01 = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function chooseEnterables() {
  const out = [];
  const add = (b, kind, gy, off) => {
    const fx = Math.sin(b.th), fz = Math.cos(b.th);
    const propertyId = kind === 'resid' ? `home:${Math.round(b.x * 10)}:${Math.round(b.z * 10)}` : null;
    const propertyCost = kind === 'resid' ? 180000 + Math.floor(hash01(Math.round(b.x * 100) + Math.round(b.z * 100)) * 180) * 1000 : null;
    out.push({ src: b, x: b.x, z: b.z, th: b.th, w: b.w, d: b.d, gy, kind, zt: b.zt, title: TITLE[kind], propertyId, propertyCost, bookingCost: kind === 'hotel' ? 100000 : null, door: { x: b.x + fx * off, z: b.z + fz * off } });
  };
  for (const s of SPECIALS) add(s, s.type, s.y, s.type === 'church' ? s.d / 2 + 2.3 : s.d / 2 + 1.1);
  buildings.forEach((b, i) => {
    if (b.floors > 5 || b.w < 6.5 || b.d < 6) return;
    const h = hash01(i * 7.919 + 13), z = b.zt;
    let kind = null;
    if (z === 'cbd') kind = h < .025 ? 'bank' : h < .035 ? 'police' : h < .045 ? 'clinic' : b.shop && h < .14 ? 'shop' : null;
    else if (z === 'mixed' || z === 'town') kind = h < .012 ? 'clinic' : h < .02 ? 'police' : h < .045 ? 'bar' : h < .055 ? 'hotel' : b.shop && h < .14 ? 'shop' : null;
    else if (z === 'beach') kind = h < .08 ? 'bar' : h < .13 ? 'hotel' : null;
    else if (z === 'resid' || z === 'suburb') kind = h < .01 ? 'clinic' : h < .02 ? 'hotel' : h < .05 ? 'resid' : b.shop && h < .1 ? 'shop' : null;
    else if (z === 'informal') kind = h < .02 ? 'bar' : b.shop && h < .1 ? 'shop' : null;
    else if (z === 'port') kind = h < .03 ? 'bar' : null;
    if (kind) add(b, kind, b.gy, b.d / 2 + 1.1);
  });
  let hotelIndex = 0;
  for (const e of out) {
    if (e.kind !== 'hotel' || hotelIndex >= HOTEL_NAMES.length) continue;
    const [name, cost] = HOTEL_NAMES[hotelIndex++];
    e.title = name; e.hotelName = name; e.bookingCost = cost;
  }
  return out;
}

// a sign over the door of each police station, health centre, bank, bar and guest house (one draw per kind)
const SIGN = { police: ['POLICE STATION', '#0b2545', '#ffffff'], clinic: ['HEALTH CENTRE  +', '#ffffff', '#c0392b'], bank: ['BANK', '#1d4e89', '#f4d03f'], bar: ['BAR & RESTAURANT', '#3a1a0a', '#ffddaa'], hotel: ['GUEST HOUSE', '#145a32', '#ffffff'] };
function buildSigns(scene, list) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [kind, [text, bg, fg]] of Object.entries(SIGN)) {
    const items = list.filter(e => e.kind === kind && !e.venue); if (!items.length) continue;
    const mat = new THREE.MeshStandardMaterial({ map: textTex(text, { w: 512, h: 96, bg, fg, outline: null }), roughness: .6, emissive: 0x222222, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, items.length);
    items.forEach((e, i) => {
      const fx = Math.sin(e.th), fz = Math.cos(e.th), w = Math.min(e.w * .8, 4.2);
      pos.set(e.x + fx * (e.d / 2 + .16), e.gy + 2.75, e.z + fz * (e.d / 2 + .16)); q.setFromAxisAngle(up, e.th); sc.set(w, w * 96 / 512 * 1.4, 1);
      im.setMatrixAt(i, m.compose(pos, q, sc));
    });
    im.computeBoundingSphere(); scene.add(im);
  }
}

// where each kind of job happens
function workPlaces(enter) {
  const P = { stall: stalls.map(s => ({ x: s.x, z: s.z })) };
  const doorsOf = k => enter.filter(e => e.kind === k).map(e => e.door);
  P.shop = doorsOf('shop'); P.kiosk = P.shop;
  P.school = doorsOf('school'); P.clinic = doorsOf('clinic'); P.bank = doorsOf('bank'); P.police = doorsOf('police');
  P.mosque = doorsOf('mosque'); P.church = doorsOf('church'); P.bar = doorsOf('bar');
  P.office = buildings.filter((b, i) => b.zt === 'cbd' && i % 3 === 0).map(b => ({ x: b.x + Math.sin(b.th) * (b.d / 2 + 1), z: b.z + Math.cos(b.th) * (b.d / 2 + 1) }));
  return P;
}

// extra places for scheduled sounds besides the mosques and churches
function signalPlaces() {
  const out = SPECIALS.filter(s => s.type === 'school').map(s => ({ x: s.x, z: s.z, kind: 'school' }));
  for (const l of LANDMARKS) {
    if (l.type === 'cathedral') out.push({ x: l.x, z: l.z, kind: 'church' });
    if (l.type === 'statehouse') out.push({ x: l.x, z: l.z, kind: 'anthem' });
    if (l.type === 'market') out.push({ x: l.x, z: l.z, kind: 'market' });
  }
  return out;
}

// a bubble anchor that follows a vehicle (for the apprentices' shouts)
function vehicleAnchor(v) {
  return { get x() { return v.x; }, get z() { return v.z; }, get y() { return (v.y || 0) + .6; }, label: v.type === 'poda' ? 'Poda-poda apprentice' : v.type === 'okada' ? 'Okada rider' : 'Driver', persist: true, bh: 1.9 };
}

// ============================================================================
// Inside a building: the room is built below the street and you walk around it
// ============================================================================

const ROOMS = { police: [14, 12, 4], mosque: [18, 14, 6], church: [12, 22, 6], school: [10, 10, 3.5], clinic: [12, 14, 3.5], bar: [10, 8, 3.2], bank: [12, 10, 4], hotel: [8, 7, 3], resid: [16, 14, 4], shop: [6, 5, 3] };
const STAFF = { police: ['police', 0, -2.7], mosque: ['imam', 0, -4.6], church: ['pastor', 0, -7.9], school: ['teacher', 1.4, -3.2], clinic: ['nurse', 0, -5.7], bar: ['barman', 0, -3.1], bank: ['bank_teller', 0, -1.7], hotel: ['shopkeeper', 2.4, 1.0], shop: ['shopkeeper', 0, -2.1] };
const EXPANDED = ['police', 'mosque', 'church', 'school', 'clinic', 'bar'];

function enterRoom(world, b) {
  const game = world.game, oy = (b.gy ?? groundH(b.x, b.z)) - 300;
  const V = b.venue ? makeVenue(b) : null, [W, D, H] = V ? [V.W, V.D, V.H] : (ROOMS[b.kind] || ROOMS.shop);
  const g = new THREE.Group();
  if (V) V.fill(g); else if (EXPANDED.includes(b.kind)) buildExpandedInterior(g, b); else buildInteriorInto(g, b);
  let ceiling = false; g.traverse(o => { if (o.isMesh && o.position.y >= H - .2 && o.geometry?.parameters?.width >= W * .9) ceiling = true; });
  if (V?.noCeiling) ceiling = true;
  if (!ceiling) { const c = new THREE.Mesh(new THREE.BoxGeometry(W, .1, D), new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: .9 })); c.position.y = H; g.add(c); }
  // the way out: a door and an EXIT sign on the front wall
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.3, .08), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: .7 })); door.position.set(0, 1.15, D / 2 - .12); g.add(door);
  const ex = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .32), new THREE.MeshBasicMaterial({ map: textTex('EXIT', { w: 256, h: 76, bg: '#1e8449', fg: '#ffffff', outline: null }) })); ex.position.set(1.35, 2.15, D / 2 - .13); ex.rotation.y = Math.PI; g.add(ex);
  // lamps, and windows letting in the daylight (or the dark at night) along both side walls
  const n = D > 16 ? 2 : 1;
  if (!V?.noLights) for (let i = 0; i < n; i++) { const L = new THREE.PointLight(0xfff0d8, Math.min(8 * W * D / n / 10, V ? 70 : 1e9), 0, 2); L.position.set(0, H - .4, n === 1 ? 0 : (i - .5) * D / 2); g.add(L); }
  const day = game.r?.dayK ?? 1, winM = new THREE.MeshStandardMaterial({ color: 0x1b2a33, emissive: new THREE.Color(0x9cc8e8).multiplyScalar(.15 + day * .85), roughness: .3 });
  const frameM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: .7 }), wins = Math.max(1, Math.floor(D / 4));
  if (!V?.noWindows) for (const side of [-1, 1]) for (let i = 0; i < wins; i++) {
    const z = -D / 2 + (i + .5) * D / wins, wh = Math.min(1.3, H - 1.6);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, wh), winM); win.position.set(side * (W / 2 - .11), 1.2 + wh / 2, z); win.rotation.y = -side * Math.PI / 2; g.add(win);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(.06, wh + .16, 1.36), frameM); fr.position.set(side * (W / 2 - .09), 1.2 + wh / 2, z); g.add(fr);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.position.set(b.x, oy, b.z); game.scene.add(g); g.updateMatrixWorld(true);
  // furniture to walk around (anything at body height that isn't a wall)
  const obstacles = [], box = new THREE.Box3();
  if (V) for (const o of V.obs || []) obstacles.push({ x0: b.x + o[0], x1: b.x + o[1], z0: b.z + o[2], z1: b.z + o[3] });
  if (!V) g.traverse(o => {
    if (!o.isMesh || o === door) return; box.setFromObject(o);
    const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
    if (box.max.y - oy < .25 || box.min.y - oy > 1.5 || sx > W * .8 || sz > D * .8 || (sx < .12 && sz < .12)) return;
    obstacles.push({ x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z });
  });
  // whoever works here
  const people = [];
  const st = V ? null : STAFF[b.kind];
  if (st) {
    const occ = OCCUPATIONS.find(o => o.id === st[0]);
    const npc = world.crowd.makePerson(b.x + st[1], b.z + st[2], { occupation: occ, tpl: null });
    if (b.kind === 'hotel') { npc.occupation = { ...occ, name: 'Guest house owner' }; npc.label = `${npc.name} · Guest house owner`; }
    npc.p = new Person(npc.look, { atlas: 256, cast: false }); npc.p.group.position.set(npc.x, oy + .1, npc.z);
    npc.yaw = npc.homeYaw = 0; npc.p.group.rotation.y = 0; game.scene.add(npc.p.group); people.push(npc);
    obstacles.push({ x0: npc.x - .3, x1: npc.x + .3, z0: npc.z - .3, z1: npc.z + .3 });
  }
  if (b.kind === 'school') {
    const childOcc = OCCUPATIONS.find(o => o.id === 'child');
    const childPositions = [[-3, -1], [0, -1], [3, -1], [-3, 1.8], [0, 1.8], [3, 1.8]];
    for (let i = 0; i < childPositions.length; i++) {
      const [lx, lz] = childPositions[i];
      const npc = world.crowd.makePerson(b.x + lx, b.z + lz, { occupation: childOcc, tpl: null });
      npc.p = new Person(npc.look, { atlas: 256, cast: false });
      npc.p.group.position.set(npc.x, oy + .1, npc.z);
      npc.yaw = npc.homeYaw = i % 2 ? .2 : -.2;
      npc.p.group.rotation.y = npc.yaw;
      game.scene.add(npc.p.group);
      people.push(npc);
      obstacles.push({ x0: npc.x - .25, x1: npc.x + .25, z0: npc.z - .25, z1: npc.z + .25 });
    }
  }
  const bed = b.kind === 'hotel' || b.kind === 'resid' ? {
    x: b.x + (b.kind === 'resid' ? -5.5 : -2.5),
    z: b.z + (b.kind === 'resid' ? -4.2 : -1.5),
    cost: b.kind === 'hotel' ? b.bookingCost || 100000 : 0,
    label: b.kind === 'hotel' ? 'Book & sleep' : 'Sleep',
  } : null;
  const fridge = b.kind === 'resid' || b.kind === 'hotel' ? {
    x: b.x + (b.kind === 'resid' ? 6 : 2.8),
    z: b.z + (b.kind === 'resid' ? 4.5 : 1.5),
  } : null;
  world.room = { b, g, W, D, H, oy, cx: b.x, cz: b.z, exit: { x: b.x, z: b.z + D / 2 - 1 }, people, obstacles, bed: V ? null : bed, fridge: V ? null : fridge };
  if (V) V.finish(world, world.room);
  game.enterRoom(world.room);
}

function exitRoom(world, b) {
  const room = world.room; if (!room) return;
  room.dispose?.();
  for (const npc of room.people) npc.p?.dispose();
  room.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } } });
  room.g.removeFromParent();
  world.room = null;
  world.game.exitRoom(b);
  // people were cleared while you were indoors: fill the street at once so you don't step out into an empty town
  if (b.door) { world.player.x = b.door.x; world.player.z = b.door.z; world.crowd.spawnInitial(world.player); }
}


// the room for one of the named places (restaurant, car centre, phone shop, goods shop, hotel tower)
function makeVenue(b) {
  const v = b.venue, t = v.type;
  if (t === 'tower') {
    const T = buildTower(b, v, {});
    return { W: T.W, D: T.D, H: T.H, noLights: true, noWindows: true, noCeiling: true, obs: [], fill: g => g.add(T.g), finish: (world, room) => { const S = attachTower(T, room, world, world.extras.ui); room.update = dt => { S.tick(dt); }; Object.defineProperty(room, 'spots', { get: () => room.spotsFor(), configurable: true }); room.T = T; world.extras.venueStaff(room, 'tower', v, T); } };
  }
  const R = t === 'restaurant' ? buildRestaurant(b, v) : t === 'cars' ? buildCarCentre(b, v) : t === 'phones' ? buildPhoneShop(b, v) : buildGoodsShop(b, v);
  return { W: R.W, D: R.D, H: R.H, obs: R.B.obs, fill: g => { R.B.build(g); g.userData.R = R; }, finish: (world, room) => { room.R = R; world.extras.venueStaff(room, t, v, R); } };
}
