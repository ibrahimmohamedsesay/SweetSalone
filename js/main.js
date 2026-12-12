// Sweet Salone — main game: loading, player, camera, jobs, time of day, sound mix and the frame loop.
import * as THREE from 'three';
import { buildGeo, HOODS, TOWNS, LANDMARKS, seaAt, urbanAt, inSL, latAt, province } from './geo.js';
import { buildTextures } from './tex.js';
import { Renderer, QUALITY } from './render.js';
import { Terrain, setHeightFn } from './terrain.js';
import { buildNetwork, buildRoadMeshes, roads, nearestRoad, groundH, surfaceH, roadMeshes, setNight, poles, randomStreetSpot } from './roads.js?v=4';
import { buildTowns, townMeshes, resolveSolids, hitsSolid, stalls, musicSpots, setTownNight } from './buildings.js?v=3';
import { Nature } from './nature.js?v=2';
import { Person, DEF_YOU, DEF_TPL, randomLook } from './people.js';
import { Vehicle, Traffic, drive, SPEC, capsuleGap } from './vehicles.js?v=5';
import { initExtras } from './extras/gameplay.js?v=1';
import { Sound } from './audio.js?v=2';
import { initUI, initStudioButtons, readInput, anyOpen, closeAll, toast, say, notify, showDialog, hideDialog, isDialogOpen, updateHUD, studioFrame } from './ui.js?v=16';
import { createWorld, tickWorld } from './world/index.js?v=12';
import { Multiplayer } from './multiplayer.js?v=4';
import { createPropertySystem } from './property.js?v=4';
import { TransportSystem } from './transport.js?v=8';
import { PoliceSystem } from './police.js';
import { store, clamp, lerp, sstep, angD, Rng, SpatialHash } from './util.js';

const $ = s => document.querySelector(s);
const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0 && matchMedia('(hover:none)').matches;   // phones and tablets
const S = Object.assign({ quality: touch ? 'low' : 'std', time: 'auto', sound: true, vol: .8, mvol: .6, fps: 'off', density: 1, vary: true, money: 1000, jobsDone: 0, day: 0, voices: true, autosave: true, live: false, voiceChat: false }, store.get('settings', {}));
if (!QUALITY[S.quality]) S.quality = 'std';
const savedYou = store.get('you', {});
const you = Object.assign({}, DEF_YOU, savedYou);
if (!savedYou.photoNPC || savedYou.top !== 'vest' || savedYou.hair !== 'dreads') Object.assign(you, DEF_YOU);
const TPL = store.get('tpl', null) || JSON.parse(JSON.stringify(DEF_TPL));
const rng = new Rng(31337);

const G = {
  S, you, TPL, touch, canvas: $('#game'), playing: false, hours: 9.2, dirty: false, clock: 0, promptText: '',
  P: { x: 0, z: 0, y: 0, vy: 0, heading: 0, vehicle: null, person: null, stepT: 0 },
  sound: new Sound(), job: null,
};
G.story = {
  active: false, step: 0,
  start() {
    this.active = true; this.step = 0; S.storyMode = true; G.dirty = true;
    toast('Story mode: earn NLe 500, buy a plot and build a provision shop.', 4200);
  },
  update() {
    if (!this.active) return;
    if (this.step === 0 && S.money >= 500) { this.step = 1; toast('Story: your first NLe 500 is ready. Buy a plot.', 3600); G.dirty = true; }
    if (this.step === 1 && G.property?.lots.some(l => l.owned)) { this.step = 2; toast('Story: plot secured. Build a provision shop.', 3600); G.dirty = true; }
    if (this.step === 2 && G.property?.lots.some(l => l.structure === 'shop')) {
      this.step = 3; this.active = false; S.money += 750; S.storyMode = false;
      toast('Story complete — +NLe 750 and a thriving provision shop!', 5200); G.dirty = true;
    }

  },
  status() {
    if (!this.active) return '';
    return ['Earn NLe 500', 'Purchase a land plot', 'Build a provision shop', 'Story complete'][this.step] || '';
  },
};
G.startMode = mode => {
  if (G.playing) return;
  G.fullscreen?.auto();      // phones and tablets: full screen and sideways from the first tap on Play
  G.mode = mode;
  if (mode === 'load' && S.pos) {            // continue from the last saved spot and time of day
    if (world.room) { world.onExitBuilding?.(world.room.b); world.interactions.inBuilding = null; world.player.hidden = false; }
    const r = resolveSolids(S.pos.x, S.pos.z, .4); P.x = r.x; P.z = r.z; P.y = surfaceH(P.x, P.z); P.heading = S.pos.h || 0; cam.yaw = P.heading;
    if (S.hours != null) G.hours = S.hours;
    world.player.x = P.x; world.player.z = P.z; world.crowd.clear(); world.crowd.spawnInitial(world.player);
  }
  if (mode === 'story') G.story.start();
  if (mode === 'live' || mode === 'load' && S.live) { S.live = true; G.multiplayer?.start(); if (S.voiceChat) G.multiplayer?.startVoice(); }
  else { S.live = false; G.multiplayer?.stopVoice(); G.multiplayer?.stop(); }
  traffic.fill(P, 1);
  $('#title').style.display = 'none'; $('#hud').classList.add('on'); G.playing = true;
  G.sound.start(); G.sound.setEnabled(S.sound);
  G.sound.setVolume(S.vol); G.sound.musicVol = S.mvol;
  if (mode === 'live' || mode === 'new') G.save();
  toast(mode === 'new' ? 'New game — you start with NLe 1,000. Your progress saves automatically.' : mode === 'story' ? 'Story mode started — follow the objective panel.' : mode === 'load' ? 'Saved game loaded.' : mode === 'live' ? 'Play live started — other players can see you.' : 'Free play started.', 3200);
};
G.exitToMenu = () => {
  G.save(); G.playing = false; G.multiplayer?.stop(); G.police?.reset();
  closeAll(); { const lb = $('#loadGame'); if (lb) lb.disabled = false; } $('#hud').classList.remove('on'); $('#title').style.display = 'grid';
  toast('Returned to the start screen.', 1800);
};
G.autopilot = { active: false, target: null, label: '', cancel() { this.active = false; this.target = null; this.label = ''; toast('Autopilot cancelled.', 1600); } };
G.cancelAutopilot = () => G.autopilot.cancel();
G.wealthRanking = () => {
  const propertyValue = G.property?.totalValue?.() || 0;
  const entries = [{ name: you.name || 'You', occupation: 'Player', wealth: S.money + propertyValue, player: true }];
  for (const npc of world?.crowd?.list || []) {
    if (!npc.wallet) continue;
    entries.push({ name: npc.name || 'Townsperson', occupation: npc.occupation?.name || 'Townsperson', wealth: npc.wallet.balance / 1000, change: npc.wealthChange || 0 });
  }
  entries.sort((a, b) => b.wealth - a.wealth);
  const rank = entries.findIndex(e => e.player) + 1;
  return { entries: entries.slice(0, 12), rank, player: entries[rank - 1] };
};
const P = G.P;
const cam = G.cam = { yaw: 0, pitch: .26, zoom: 1, off: 0, lastDrag: -9, shake: 0, dragged(dx, dy) { if (P.vehicle) this.off -= dx * .006; else this.yaw -= dx * .006; this.pitch = clamp(this.pitch + dy * .004, -.15, 1.25); this.lastDrag = G.clock; } };
let R, terrain, nature, traffic, world;
const owned = [];
G.Q = QUALITY[S.quality];

// ---------- helpers given to subsystems ----------
const poleHash = new SpatialHash(20);
function nearPoles(x, z) { return poleHash.near(x, z, 3); }
function soundAt(kind, x, z, vtype) {
  const d = Math.hypot(x - R.camera.position.x, z - R.camera.position.z), g = clamp(1 - d / 70, 0, 1); if (g <= 0) return;
  const ang = Math.atan2(x - R.camera.position.x, z - R.camera.position.z) - cam.yaw, pan = -Math.sin(ang) * .8;
  G.sound.oneShot(kind, g, pan, vtype);
}
let warnAt = -9;
function warn(kind, x, z) { if (G.clock - warnAt < 3) return; warnAt = G.clock; toast(kind === 'water' ? 'Too deep to cross here. Find a bridge or the road.' : `That's the border with ${province(x, z)}. The map ends here.`, 2400); }
function blocked(x, z) { if (!inSL(x, z)) return 'border'; const q = nearestRoad(x, z); if (q && q.d < q.r.w / 2 + .5) return false; return surfaceH(x, z) < -.4 ? 'water' : false; }

// ---------- player ----------
G.rebuildPlayer = () => {
  const v = P.vehicle; if (P.person) P.person.dispose();
  P.person = new Person(you, { atlas: 512, cast: true }); R.scene.add(P.person.group);
  if (v) mount(v);
};
function mount(v) {
  const p = P.person, seat = v.spec.seat;
  v.group.add(p.group);
  p.group.position.set(seat[0], seat[1] + (v.spec.seatOffset || 0), seat[2]);
  p.group.rotation.set(0, 0, 0);
  p.group.scale.setScalar(you.height || 1);
  p.pose(v.spec.rider, 0);
  p.group.updateMatrixWorld(true);
}
G.mount = mount;
G.nearVehicle = () => { let best = null, bd = 3.6; for (const v of [...traffic.parked.values(), ...owned, ...traffic.list.filter(t => t.ai && Math.abs(t.speed) < 2.8 && t.type !== 'poda' && t.type !== 'okada' && t.type !== 'police')]) { if (v === P.vehicle) continue; const d = Math.hypot(v.x - P.x, v.z - P.z); if (d < bd) { bd = d; best = v; } } return best; };
// what E does right now: the nearest of a vehicle to ride and a person / stall / door to use
G.context = () => {
  if (!world) return null;
  if (G.police?.holding) return G.police.context();     // under arrest: E skips the ride to the station
  if (P.vehicle || G.passenger) return { kind: 'getoff', short: 'Get off', text: '' };
  const it = world.interactions, pr = it.prompt;
  if (world.room) return pr ? { kind: 'interact', short: pr.short, text: pr.text } : null;
  const v = G.nearVehicle(), dv = v ? Math.hypot(v.x - P.x, v.z - P.z) : 1e9;
  const di = it.current ? (it.current.dist ?? 0) : 1e9;
  if (pr && di <= dv) return { kind: 'interact', short: pr.short, text: pr.text };
  const rd = G.multiplayer?.nearDriver();
  if (rd && (!v || rd.d < dv)) return { kind: 'vehicle', short: 'Ride along', text: `ride along with ${rd.name}` };
  if (v) return { kind: 'vehicle', v, short: 'Ride', text: `ride the ${v.spec.name}` };
  return null;
};
G.act = () => {
  if (!G.playing || anyOpen() || isDialogOpen()) return; G.sound.start();
  if (G.police?.holding) { G.police.skip(); return; }
  const c = G.context();
  if (c && c.kind === 'interact') {
    if (world.interactions.current?.kind === 'building' && G.police?.blocksDoors()) { toast('The police are right behind you. Lose them first.', 2200); return; }
    world.interactions.interact(world.player, world.crowd, G.sound); return;
  }
  G.ride();
};
G.ride = () => {
  if (!G.playing || anyOpen() || isDialogOpen() || world.room || G.police?.holding) return; G.sound.start();
  if (G.passenger) { G.multiplayer.leave(); return; }
  if (!P.vehicle) {
    const rd = G.multiplayer?.nearDriver(), nv = G.nearVehicle();
    if (rd && (!nv || rd.d < Math.hypot(nv.x - P.x, nv.z - P.z))) { G.multiplayer.board(rd.id); return; }
    const v = G.nearVehicle(); if (!v) return;
    if (v.ai && !world.extras.carjack(v)) return;
    P.vehicle = v; v.keep = true; if (!owned.includes(v)) owned.push(v); if (owned.length > 6) { const old = owned.shift(); if (old !== v && !traffic.parked.has(old.parkedKey)) old.dispose(); }
    mount(v); cam.off = 0; soundAt('door', v.x, v.z); world.radio.setOutput(true); toast(`On the ${v.spec.name}${v.type === 'okada' || v.type === 'keke' ? ' — passengers can wave you down' : ''} · R for the radio`, 1800);
  } else {
    const v = P.vehicle; if (Math.abs(v.speed) > 3) { toast('Slow down first', 1000); return; }
    v.speed = 0; const p = P.person; R.scene.add(p.group); p.group.scale.setScalar((you.height || 1));
    const sx = Math.cos(v.heading), sz = -Math.sin(v.heading); let x = v.x + sx * (v.spec.wid / 2 + .7), z = v.z + sz * (v.spec.wid / 2 + .7);
    if (hitsSolid(x, z, .4)) { x = v.x - sx * (v.spec.wid / 2 + .7); z = v.z - sz * (v.spec.wid / 2 + .7); }
    const r = resolveSolids(x, z, .35); P.x = r.x; P.z = r.z; P.y = surfaceH(P.x, P.z); P.heading = v.heading; P.vehicle = null; cam.yaw = v.heading + cam.off; soundAt('door', v.x, v.z); world.radio.setOutput(false);
  }
};
G.horn = () => { if (!P.vehicle || G.police?.holding) return; G.sound.start(); G.sound.oneShot('horn', 1, 0, P.vehicle.type); for (const n of world.crowd.list) if (n.p && Math.hypot(n.x - P.x, n.z - P.z) < 14 && Math.random() < .4) say(n, ['Wetin?', 'A de kam!', 'Eh, padi!', 'Cool down!'][Math.floor(Math.random() * 4)]); };
G.toggleRadio = () => {
  if (G.police?.holding) return;
  if (!P.vehicle) { toast('The radio works in a vehicle'); return; } G.sound.start();
  const r = world.radio, last = r.stations.length - 1;
  if (!r.on) { r.toggle(); r.setOutput(true); } else if (r.stationIdx === last) { r.toggle(); r.stationIdx = 0; toast('Radio off', 1300); return; } else r.cycleStation();
  const st = r.station; toast(`Radio: ${st.name} · ${st.freq} FM (${st.genre}) — R for the next station`, 2200);
};

const FOOT = { len: .5, wid: .6 };
function updateFoot(dt, inp) {
  if (world?.room) return updateIndoor(dt, inp);
  const p = P.person, m = Math.min(1, Math.hypot(inp.x, inp.y));
  let speed = 0;
  if (m > .08) {
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -fz, rz = fx, mx = fx * inp.y + rx * inp.x, mz = fz * inp.y + rz * inp.x, l = Math.hypot(mx, mz) || 1;
    P.heading += angD(P.heading, Math.atan2(mx, mz)) * clamp(dt * 12, 0, 1);
    speed = (inp.run ? 10.2 * (world ? world.stats.runFactor : 1) : 5.2) * m;
    const nx = P.x + mx / l * speed * dt, nz = P.z + mz / l * speed * dt, b = blocked(nx, nz);
    if (b) warn(b, nx, nz);     else {
      let r = resolveSolids(nx, nz, .35);
      for (const po of nearPoles(r.x, r.z)) { const dx = r.x - po.x, dz = r.z - po.z, d = Math.hypot(dx, dz), mm = po.r + .3; if (d < mm) { r.x = po.x + dx / d * mm; r.z = po.z + dz / d * mm; } }
      for (const v of [...traffic.all(), ...owned]) {
        if (v === P.vehicle) continue;
        if (!v.spec || Math.abs(v.x - r.x) > 8 || Math.abs(v.z - r.z) > 8) continue;
        const g = capsuleGap(r.x, r.z, 0, FOOT, v.x, v.z, v.heading, v.spec); if (g.d < g.min) { r.x += g.nx * (g.min - g.d); r.z += g.nz * (g.min - g.d); }
      }
      P.x = r.x; P.z = r.z;
    }
    if (G.clock - cam.lastDrag > 1.2 && inp.y > .2) cam.yaw += angD(cam.yaw, P.heading) * clamp(dt * 1.2 * m, 0, 1);
    P.stepT += dt * speed * .9; if (P.stepT > 1) { P.stepT = 0; G.sound.oneShot('step', inp.run ? 1 : .6); }
  }
  const g = surfaceH(P.x, P.z);
  if (inp.jump && P.y <= g + .02) P.vy = 4.2;
  P.vy -= 13 * dt; P.y += P.vy * dt; if (P.y < g) { P.y = g; P.vy = 0; }
  p.pose(G.punchT > 0 ? 'punch' : speed > .1 ? 'walk' : 'idle', dt, speed); p.group.position.set(P.x, P.y, P.z); p.group.rotation.y = P.heading;
}

function applyAutopilot(inp) {
  const a = G.autopilot;
  if (!a.active || P.vehicle || world?.room) return;
  const dx = a.target.x - P.x, dz = a.target.z - P.z, d = Math.hypot(dx, dz);
  if (d < 4) { a.cancel(); return; }
  cam.yaw = Math.atan2(dx, dz); inp.x = 0; inp.y = 1; inp.run = true; inp.brake = false;
}

// ---------- inside a building ----------
function updateIndoor(dt, inp) {
  const room = world.room, p = P.person, m = Math.min(1, Math.hypot(inp.x, inp.y)), cu = room.custom;
  let speed = 0;
  if (room.seated) {
    if (m > .6 || inp.jump) { room.seated = null; world.extras?.stoodUp?.(); }
    else { const sd = room.seated; P.x = sd.x; P.z = sd.z; P.heading = sd.face; P.y = room.oy + .1; p.pose('sit', dt, 0); p.group.position.set(P.x, P.y, P.z); p.group.rotation.y = P.heading; return; }
  }
  if (cu?.locked()) { cu.post(P); p.pose('idle', dt, 0); p.group.position.set(P.x, P.y, P.z); return; }
  if (m > .08) {
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = -fz, rz = fx, mx = fx * inp.y + rx * inp.x, mz = fz * inp.y + rz * inp.x, l = Math.hypot(mx, mz) || 1;
    P.heading += angD(P.heading, Math.atan2(mx, mz)) * clamp(dt * 12, 0, 1);
    speed = (inp.run ? 5.1 : 2.8) * m;
    let x = P.x + mx / l * speed * dt, z = P.z + mz / l * speed * dt;
    x = clamp(x, room.cx - room.W / 2 + .45, room.cx + room.W / 2 - .45); z = clamp(z, room.cz - room.D / 2 + .45, room.cz + room.D / 2 - .45);
    if (world.jail) {
      const cellX = room.cx + 4.75, cellZ = room.cz - 4.2;
      x = clamp(x, cellX - 1.35, cellX + 1.35); z = clamp(z, cellZ - 1.05, cellZ + 1.05);
    }
    for (const o of room.obstacles) {
      const r = .32; if (x <= o.x0 - r || x >= o.x1 + r || z <= o.z0 - r || z >= o.z1 + r) continue;
      const pl = x - (o.x0 - r), pr = (o.x1 + r) - x, pb = z - (o.z0 - r), pf = (o.z1 + r) - z, m2 = Math.min(pl, pr, pb, pf);
      if (m2 === pl) x = o.x0 - r; else if (m2 === pr) x = o.x1 + r; else if (m2 === pb) z = o.z0 - r; else z = o.z1 + r;
    }
    P.x = x; P.z = z;
    if (G.clock - cam.lastDrag > 1.2 && inp.y > .2) cam.yaw += angD(cam.yaw, P.heading) * clamp(dt * 1.2 * m, 0, 1);
    P.stepT += dt * speed * .9; if (P.stepT > 1) { P.stepT = 0; G.sound.oneShot('step', .45); }
  }
  if (cu) cu.post(P); else P.y = room.oy + .1; P.vy = 0;
  p.pose(speed > .1 ? 'walk' : 'idle', dt, speed); p.group.position.set(P.x, P.y, P.z); p.group.rotation.y = P.heading;
}
G.enterRoom = room => { P.x = room.cx; P.z = room.cz + room.D / 2 - 1.6; P.y = room.oy + .1; P.heading = Math.PI; cam.yaw = Math.PI; cam.pitch = .2; R.camera.userData.init = 0; R.indoor = true; G.sound.oneShot('door', .6); };
G.exitRoom = b => { const r = resolveSolids(b.door.x, b.door.z, .4); P.x = r.x; P.z = r.z; P.y = surfaceH(P.x, P.z); P.heading = b.th; cam.yaw = b.th; cam.pitch = .26; R.camera.userData.init = 0; R.indoor = false; G.sound.oneShot('door', .6); };
G.leaveRoom = () => { if (world?.room) world.player.exitRequested = true; };
G.skipHours = h => { if (S.time !== 'auto') return; G.hours += h; while (G.hours >= 24) { G.hours -= 24; S.day = (S.day || 0) + 1; } G.dirty = true; };

const ctxV = { nearPoles, otherVehicles: v => traffic.list.filter(o => o !== v && Math.abs(o.x - v.x) < 12 && Math.abs(o.z - v.z) < 12).concat([...traffic.parked.values(), ...owned].filter(o => o !== v && Math.abs(o.x - v.x) < 8 && Math.abs(o.z - v.z) < 8), G.police ? G.police.near(v.x, v.z, 12).filter(o => o !== v) : []), warn, bump: (v, o, rel) => world?.extras?.bump(v, o, rel), crash: (v, sp) => { cam.shake = Math.min(.6, sp / 30); soundAt('crash', v.x, v.z); world?.onCrash(v, sp); } };
function updateDrive(dt, inp) {
  const v = P.vehicle; drive(v, { x: inp.x, y: inp.y, brake: inp.brake, boost: inp.run }, dt, ctxV);
  P.x = v.x; P.z = v.z; P.y = v.y; P.heading = v.heading; P.person.pose(v.spec.rider, dt);
  if (G.clock - cam.lastDrag > 1.6) cam.off *= Math.pow(.12, dt);
}

// ---------- camera ----------
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
// in a conversation: turn to face the other person and swing the camera over your shoulder, aimed between
// the two of you, so both faces show
function talkFocus(dt, n) {
  if (!n) return { x: P.x, z: P.z };
  const a = Math.atan2(n.x - P.x, n.z - P.z);
  P.heading += angD(P.heading, a) * clamp(dt * 8, 0, 1); P.person.group.rotation.y = P.heading;
  cam.yaw += angD(cam.yaw, a + .95) * clamp(dt * 3, 0, 1); cam.pitch += (.12 - cam.pitch) * clamp(dt * 3, 0, 1);
  return { x: (P.x + n.x) / 2, z: (P.z + n.z) / 2 };
}
function updateIndoorCamera(dt) {
  const room = world.room, talking = isDialogOpen() && world.interactions.current?.npc, fc = talkFocus(dt, talking), dist = (talking ? 3 : 3.4) * Math.min(cam.zoom, 1.2), th = 1.5;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  look.set(fc.x, P.y + th, fc.z);
  let x = fc.x - fx * dist * cp, z = fc.z - fz * dist * cp, y = P.y + th + dist * sp + .2;
  x = clamp(x, room.cx - room.W / 2 + .25, room.cx + room.W / 2 - .25); z = clamp(z, room.cz - room.D / 2 + .25, room.cz + room.D / 2 - .25); y = clamp(y, room.oy + (room.camY || 0) + .6, room.oy + (room.camY || 0) + (room.levelH || room.H) - .3);
  camPos.set(x, y, z); const C = R.camera; if (!C.userData.init) { C.position.copy(camPos); C.userData.init = 1; } else C.position.lerp(camPos, clamp(dt * 10, 0, 1));
  C.lookAt(look);
  if (Math.abs(C.fov - 64) > .1) { C.fov = lerp(C.fov, 64, clamp(dt * 3, 0, 1)); C.updateProjectionMatrix(); }
}
function updateCamera(dt) {
  if (world?.room) return updateIndoorCamera(dt);
  const v = P.vehicle, spec = v && v.spec, talking = isDialogOpen() && world?.interactions.current?.npc;
  // in a conversation: turn to face them and swing the camera over your shoulder so both faces show
  const fc = talkFocus(dt, talking);
  const dist = (v ? spec.cam[0] : talking ? 3.6 : 4.6) * cam.zoom, th = v ? spec.cam[1] * .55 : 1.55;
  if (v) { const back = v.speed < -2 ? Math.PI : 0; cam.yaw += angD(cam.yaw, v.heading + cam.off + back) * clamp(dt * 3.5, 0, 1); }
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), cp = Math.cos(cam.pitch), spp = Math.sin(cam.pitch);
  look.set(fc.x, P.y + th, fc.z);
  let d = dist;
  for (let t = .35; t <= 1.001; t += .13) { const x = fc.x - fx * dist * cp * t, z = fc.z - fz * dist * cp * t; if (hitsSolid(x, z, .35)) { d = Math.max(1.2, dist * (t - .13)); break; } }
  let x = fc.x - fx * d * cp, z = fc.z - fz * d * cp, y = P.y + th + d * spp + (v ? spec.cam[1] * .35 : .25);
  const gy = surfaceH(x, z) + .7; if (y < gy) y = gy;
  camPos.set(x, y, z);
  const C = R.camera; if (!C.userData.init) { C.position.copy(camPos); C.userData.init = 1; } else C.position.lerp(camPos, clamp(dt * (v ? 9 : 11), 0, 1));
  if (cam.shake > 0) { cam.shake -= dt; C.position.x += (Math.random() - .5) * cam.shake * .6; C.position.y += (Math.random() - .5) * cam.shake * .4; }
  C.lookAt(look);
  const fov = 58 + (v ? clamp(Math.abs(v.speed) / v.spec.max, 0, 1) * 14 : 0); if (Math.abs(C.fov - fov) > .1) { C.fov = lerp(C.fov, fov, clamp(dt * 3, 0, 1)); C.updateProjectionMatrix(); }
}

// ---------- jobs ----------
const PLACES = () => [...HOODS, ...TOWNS, ...LANDMARKS];
G.command = text => {
  const value = String(text || '').trim().toLowerCase();
  if (/cancel|stop|wait|never mind/.test(value)) { G.cancelAutopilot(); return true; }
  const place = PLACES().find(p => value.includes(p.name.toLowerCase()));
  if (!place) { notify('I could not find that destination. Try “go to Lumley” or “take me to Bo”.', 'warn'); return false; }
  G.autopilot.active = true; G.autopilot.target = place; G.autopilot.label = place.name;
  notify(`Autopilot: walking to ${place.name}. Press Escape or Cancel to stop.`, 'good');
  return true;
};
const CARGO = ['a bag of rice', 'fresh bonga fish', 'phone top-up cards', 'a jerrycan of palm oil', 'football kits', 'cassava leaves', 'medicine for the clinic', 'a sack of onions', 'school books', 'a generator part', 'bread from the bakery', 'gara cloth'];
const marker = new THREE.Group();
function makeMarker() { const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 140, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.position.y = 70; const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, .18, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f })); ring.position.y = .4; marker.add(beam, ring); marker.visible = false; R.scene.add(marker); }
const nearestPlace = (x, z) => { let b = null, bd = 1e18; for (const p of PLACES()) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return b; };
function spotNear(p, r = 80) { const s = randomStreetSpot(p.x, p.z, 0, r, rng); return s ? { x: s.x, z: s.z } : { x: p.x, z: p.z }; }
G.jobs = {
  offers: [],
  offer() {
    const from = nearestPlace(P.x, P.z), all = PLACES().filter(p => p !== from).map(p => ({ p, d: Math.hypot(p.x - P.x, p.z - P.z) }));
    const near = all.filter(o => o.d > 300 && o.d < 2600), mid = all.filter(o => o.d >= 1500 && o.d < 6000), far = all.filter(o => o.d >= 4000);
    this.offers = [];
    if (near.length) { const o = rng.pick(near), km = o.d / 1000; const pick = randomStreetSpot(P.x, P.z, 60, 220, rng) || { x: P.x + 40, z: P.z }; this.offers.push({ kind: 'ride', to: o.p, dest: spotNear(o.p), pick, label: `Passenger to ${o.p.name}`, desc: `Pick them up close by, then ${km.toFixed(1)} km · needs an okada, keke or car`, pay: Math.round(12 + km * 9), par: o.d / 13 + 60 }); }
    if (mid.length) { const o = rng.pick(mid), km = o.d / 1000, c = rng.pick(CARGO); this.offers.push({ kind: 'deliver', to: o.p, dest: spotNear(o.p), label: `Deliver ${c} to ${o.p.name}`, desc: `${km.toFixed(1)} km · ${province(o.p.x, o.p.z)}`, pay: Math.round(30 + km * 14), par: o.d / 15 + 80 }); }
    if (far.length) { const o = rng.pick(far), km = o.d / 1000, c = rng.pick(CARGO); this.offers.push({ kind: 'deliver', to: o.p, dest: spotNear(o.p), label: `Long haul: ${c} to ${o.p.name}`, desc: `${km.toFixed(1)} km · ${province(o.p.x, o.p.z)}`, pay: Math.round(60 + km * 16), par: o.d / 17 + 120 }); }
    const workIdeas = [
      ['School supply run', 'school books', 'Take learning materials to a school'],
      ['Clinic courier', 'medicine', 'Deliver urgent medicine to a health centre'],
      ['Market restock', 'rice and vegetables', 'Restock a busy market'],
      ['Hotel provision run', 'hotel supplies', 'Bring supplies to a hotel'],
      ['Construction delivery', 'cement and tools', 'Deliver building supplies'],
      ['Fishing port delivery', 'ice and nets', 'Deliver equipment to the fishing port'],
      ['Radio station package', 'broadcast equipment', 'Carry equipment to a radio station'],
      ['Tour guide transfer', 'visitor luggage', 'Take luggage to a tourist destination'],
      ['Bank document run', 'important documents', 'Deliver documents securely'],
      ['Police station supply', 'station supplies', 'Deliver supplies to the police'],
      ['Community food run', 'food parcels', 'Deliver food parcels to a community'],
      ['Airport transfer', 'travel bags', 'Take bags to an airport destination'],
    ];
    for (let i = 0; i < workIdeas.length; i++) {
      const o = rng.pick(all);
      if (!o || o.p === from) continue;
      const [label, cargo, desc] = workIdeas[i];
      const km = o.d / 1000;
      this.offers.push({
        kind: 'deliver', to: o.p, dest: spotNear(o.p),
        label: `${label}: ${cargo}`, desc: `${desc} · ${km.toFixed(1)} km`,
        pay: Math.round(24 + km * 11 + i * 2), par: o.d / 14 + 70,
      });
    }
    return from;
  },
  start(o) {
    const j = { ...o, t: 0, phase: o.kind === 'ride' ? 'pickup' : 'go', pax: null };
    j.target = () => j.phase === 'pickup' ? j.pick : j.dest;
    j.title = () => j.phase === 'pickup' ? `Pick up your passenger` : j.kind === 'ride' ? `Take your passenger to ${j.to.name}` : j.label;
    j.status = () => { const t = j.target(), d = Math.hypot(t.x - P.x, t.z - P.z) / 1000, left = Math.max(0, j.par - j.t); return `${d.toFixed(2)} km · NLe ${j.pay}${left > 0 && j.phase !== 'pickup' ? ` · bonus for ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : ''}`; };
    if (j.kind === 'ride') { const look = randomLook(rng); j.pax = new Person(look, { atlas: 256 }); j.pax.group.position.set(j.pick.x, surfaceH(j.pick.x, j.pick.z), j.pick.z); R.scene.add(j.pax.group); }
    G.job = j; marker.visible = true; toast(j.title(), 2200);
  },
  cancel() { const j = G.job; if (!j) return; if (j.pax) j.pax.dispose(); G.job = null; marker.visible = false; },
  update(dt) {
    const j = G.job; if (!j) { G.promptText = ''; return; }
    j.t += dt; const t = j.target(); marker.position.set(t.x, surfaceH(t.x, t.z), t.z);
    const d = Math.hypot(t.x - P.x, t.z - P.z), v = P.vehicle;
    if (j.pax && j.phase === 'pickup') { const pp = j.pax.group.position; j.pax.group.rotation.y = Math.atan2(P.x - pp.x, P.z - pp.z); j.pax.pose(d < 40 ? 'wave' : 'idle', dt); }
    G.promptText = '';
    if (j.phase === 'pickup') {
      if (d < 9) { if (!v || !['okada', 'keke', 'taxi', 'poda', 'jeep'].includes(v.type)) { G.promptText = 'Your passenger needs a ride — come back on an okada, keke or car'; return; } if (Math.abs(v.speed) > 2) { G.promptText = 'Stop to let your passenger on'; return; }
        j.phase = 'go'; j.t = 0; const pax = j.pax;
        if (v.type === 'okada') {
          v.group.add(pax.group);
          const pass = SPEC.okada.pass;
          pax.group.position.set(pass[0], pass[1] + (SPEC.okada.passOffset || 0), pass[2]);
          pax.group.rotation.set(0, 0, 0); pax.pose('ride', 0);
        }
        else if (v.type === 'keke') { v.group.add(pax.group); pax.group.position.set(0, .5, -.55); pax.group.rotation.set(0, 0, 0); pax.pose('sit', 0); }
        else { pax.group.visible = false; }
        say({ x: P.x, z: P.z, y: P.y + .6, persist: true, tpl: { name: 'Passenger' }, p: pax }, `Tek mi go ${j.to.name}, ya`); soundAt('door', P.x, P.z); toast(`Passenger on — go to ${j.to.name}`, 2000);
      }
      return;
    }
    if (j.pax && j.phase === 'go') j.pax.pose(v && v.type === 'okada' ? 'ride' : 'sit', dt);
    if (d < 22) {
      if (j.kind === 'ride' && (!v || Math.abs(v.speed) > 2.5)) { G.promptText = 'Stop to drop off your passenger'; return; }
      const bonus = j.t < j.par ? Math.round(j.pay * .3) : 0; S.money += j.pay + bonus; S.jobsDone++; G.dirty = true;
      G.sound.oneShot('chime'); toast(`Job done! +NLe ${j.pay}${bonus ? ` · fast bonus +NLe ${bonus}` : ''}`, 3200); this.cancel();
    }
  },
};

// ---------- fast travel ----------
G.travel = (p) => {
  if (G.job) { toast('Finish or cancel your job first'); return; }
  if (world.room) { toast('Leave the building first'); return; }
  if (G.police?.holding || world.crimes.wantedStars > 0) { toast("You can't travel while the police are after you"); return; }
  const s = randomStreetSpot(p.x, p.z, 0, 90, rng) || { x: p.x, z: p.z };
  if (P.vehicle) { const v = P.vehicle; const q = nearestRoad(s.x, s.z); const x = q ? q.r.x[q.i] : s.x, z = q ? q.r.z[q.i] : s.z; v.x = x; v.z = z; v.speed = 0; if (q) v.heading = Math.atan2(q.tx, q.tz); v.place(0); P.x = v.x; P.z = v.z; }
  else { const r = resolveSolids(s.x, s.z, .4); P.x = r.x; P.z = r.z; P.y = surfaceH(P.x, P.z); }
  world.crowd.clear(); for (const v of traffic.list) traffic.drop(v); traffic.list.length = 0; cullT = 0;
  terrain.update(P.x, P.z, 0, true); nature.update(P.x, P.z, true); R.camera.userData.init = 0; traffic.updateParked(P);
  world.player.x = P.x; world.player.z = P.z; world.crowd.spawnInitial(world.player); traffic.fill(P); closeAll(); toast(`Welcome to ${p.name}`);
};
// after a jump across the map (the police skipping a long ride to the station): new streets, people and traffic
G.refreshWorld = () => {
  world.crowd.clear(); for (const v of traffic.list) traffic.drop(v); traffic.list.length = 0; cullT = 0;
  terrain.update(P.x, P.z, 0, true); nature.update(P.x, P.z, true); R.camera.userData.init = 0; traffic.updateParked(P);
  world.player.x = P.x; world.player.z = P.z; world.crowd.spawnInitial(world.player); traffic.fill(P);
};

// ---------- quality, saving ----------
G.applyQuality = () => { G.Q = QUALITY[S.quality]; R.apply(S.quality); terrain.setQuality(G.Q); terrain.rebuildAll(); terrain.update(P.x, P.z, 0, true); nature.Q = G.Q; nature.update(P.x, P.z, true); nature.grassCenter.set(1e9, 1e9); world.crowd.clear(); world.crowd.spawnInitial(world.player); };
const PROGRESS_KEYS = ['money', 'jobsDone', 'day', 'properties', 'ownedHomes', 'homeStorage', 'stats', 'markers', 'phone', 'bag', 'drinks', 'cars', 'hp', 'pos', 'hours', 'saveAt', 'storyMode', 'owned'];
G.newGame = () => {                          // wipe progress, keep settings, then reload so every system starts clean
  const st = store.get('settings', {}); for (const k of PROGRESS_KEYS) delete st[k];
  st.money = 1000; store.set('settings', st); store.set('autostart', 'new'); location.reload();
};
G.save = () => { if (world) S.stats = world.stats.toJSON();
  if (G.playing && !G.lapse && Number.isFinite(P.x)) { const dr = world?.room?.b?.door, sx = dr ? dr.x : P.x, sz = dr ? dr.z : P.z; S.pos = { x: Math.round(sx * 10) / 10, z: Math.round(sz * 10) / 10, h: dr ? (world.room.b.th ?? P.heading) : P.heading }; S.hours = G.hours; S.saveAt = Date.now(); } store.set('settings', S); store.set('you', you); store.set('tpl', TPL); G.dirty = false; G.savedAt = G.clock; if (G.playing) { const e = document.getElementById('saved'); if (e) { e.classList.add('on'); clearTimeout(G._sv); G._sv = setTimeout(() => e.classList.remove('on'), 1400); } } };

// ---------- time and environment ----------
function updateTime(dt) {
  if (G.lapse) { G.lapse.step(dt); return; }
  if (S.time === 'auto') { G.hours += dt / 60; if (G.hours >= 24) { G.hours -= 24; S.day = (S.day || 0) + 1; G.dirty = true; } }
  else G.hours = S.time === 'day' ? 10.5 : 21.5;
}
let envT = 0; const env = { city: 0, coast: 0, forest: 0, night: 0, market: 0, musicNear: 0, speed: 0, vtype: null, throttle: 0, inCar: false, trafficNear: 0 };
function updateEnv(dt, inp) {
  envT -= dt;
  if (envT <= 0) {
    envT = .4; env.city = urbanAt(P.x, P.z); env.coast = sstep(420, 30, -seaAt(P.x, P.z)); env.forest = (1 - env.city) * sstep(9.4, 8.2, latAt(P.x, P.z));
    let m = 0; for (const s of stalls) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < 45) m += (1 - d / 45) * .25; } env.market = clamp(m, 0, 1);
    let best = 1e9; for (const s of musicSpots) { if (s.kind) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < best) best = d; } env.musicNear = sstep(70, 10, best) * (G.hours > 7 && G.hours < 24 ? 1 : .3);
    let tn = 0; for (const v of traffic.list) { const d = Math.hypot(v.x - P.x, v.z - P.z); if (d < 60) tn += (1 - d / 60) * clamp(v.speed / 10, .2, 1); } env.trafficNear = clamp(tn, 0, 1);
  }
  if (world?.room) { const k = world.room.b.kind; env.city *= .25; env.trafficNear *= .15; env.market *= .2; env.coast *= .2; env.forest *= .2; env.musicNear = k === 'bar' ? 1 : env.musicNear * .2; }
  env.night = R.nightK; const v = P.vehicle; env.speed = v ? Math.abs(v.speed) : 0; env.vtype = v ? v.type : null; env.throttle = v ? (G.police?.holding ? .3 : Math.max(0, inp.y)) : 0; env.inCar = !!v;
  G.sound.update(env, dt);
}

// ---------- culling ----------
let cullT = 0; const _c = new THREE.Vector3();
function cull() {
  const cp = R.camera.position, V = G.Q.view;
  for (const o of [...roadMeshes, ...townMeshes]) {
    if (!o.userData.cull) continue;
    let r = 0; if (o.isInstancedMesh && o.boundingSphere) { _c.copy(o.boundingSphere.center); r = o.boundingSphere.radius; } else if (o.isMesh && o.geometry.boundingSphere) { _c.copy(o.geometry.boundingSphere.center); r = o.geometry.boundingSphere.radius; } else if (o.isLineSegments) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); _c.copy(o.geometry.boundingSphere.center); r = o.geometry.boundingSphere.radius; } else { _c.copy(o.position); r = 40; }
    o.visible = _c.distanceTo(cp) - r < Math.min(V, o.userData.cullDist || V);
  }
}

// ---------- loop ----------
let last = 0, frames = 0;
function frame(t) {
  requestAnimationFrame(frame); frames++;
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; studioFrame(dt);
  if (!G.playing) return;
  const open = anyOpen(), inp = readInput();
  if (isDialogOpen()) { inp.x = inp.y = 0; inp.run = inp.jump = false; }
  if (!open) {
    G.clock += dt; updateTime(dt);
    if (G.police?.holding) G.police.updatePlayer(dt);    // under arrest: the police walk you, and drive you to the station
    else if (G.passenger) { /* riding along with a live player: the multiplayer code moves you */ }
    else if (P.vehicle) {
      if (G.transport?.active) G.transport.update(dt); else updateDrive(dt, inp);
    } else {
      applyAutopilot(inp); updateFoot(dt, inp);
    }
    traffic.update(dt, P); G.police?.update(dt); tickWorld(world, dt, inp); world.room?.update?.(dt); world.extras?.update(dt, inp); G.jobs.update(dt); G.story.update();
    if (!G.transport?.active) G.transport?.update(dt);
  }
  G.multiplayer?.update(dt);
  updateCamera(dt); G.camHook?.(dt);
  terrain.update(P.x, P.z, 1); nature.update(P.x, P.z); nature.updateGrass(P.x, P.z); terrain.tick(dt, G.clock); nature.tick(G.clock);
  R.updateSky(G.hours, new THREE.Vector3(P.x, P.y, P.z), G.clock); setNight(R.nightK); setTownNight(R.nightK);
  cullT -= dt; if (cullT <= 0) { cullT = .3; cull(); }
  { const nk = R.nightK; for (const v of [...traffic.all(), ...owned]) { if (!v.group.visible && v !== P.vehicle) continue; const dd = Math.hypot(v.x - P.x, v.z - P.z); if (nk > .12 && dd < 170 || v.lampG?.visible) v.lamps(dd < 170 ? nk : 0); } }
  traffic.updateWheels(P, G.multiplayer ? owned.concat(G.multiplayer.remoteVehicles()) : owned); if (marker.visible) marker.children[0].material.opacity = .22 + .1 * Math.sin(t * .004);
  updateEnv(dt, inp); updateHUD(dt); R.r.info.reset();
  if (S.autosave && G.clock - (G.savedAt || 0) > 30) G.save();
  else if (G.dirty && G.clock - (G.savedAt || 0) > 4) G.save();
  R.render();
}

// ---------- boot ----------
async function boot() {
  await introDone;
  const bar = $('#loadProgress i'), st = $('#loadStep'), titleBar = $('#prog i'), titleStep = $('#step'); let base = 0, span = 1;
  const step = async (text, p) => {
    st.textContent = text; titleStep.textContent = text;
    const pct = Math.round((base + p * span) * 100);
    bar.style.width = pct + '%'; titleBar.style.width = pct + '%';
    await new Promise(r => setTimeout(r, 0));
  };
  const stage = (b, s) => { base = b; span = s; };
  try {
    stage(0, .32); await buildGeo(step);
    stage(.32, .14); await buildTextures(S.quality, step);
    stage(.46, .06); await step('Laying Wilkinson Road, Kissy Road and the highways…', 0); buildNetwork();
    R = new Renderer(G.canvas, S.quality); G.r = R; G.Q = R.Q;
    setHeightFn(groundH);
    stage(.52, .08); await step('Shaping the ground…', 0); terrain = new Terrain(R.scene, R.Q);
    stage(.6, .06); await step('Paving roads, kerbs and gutters…', 0); buildRoadMeshes(R.scene); for (const p of poles) poleHash.addBox(p, p.x - 1, p.z - 1, p.x + 1, p.z + 1);
    stage(.66, .2); await step('Building houses, shops, mosques and churches…', 0); buildTowns(R.scene, R.Q);
    stage(.86, .1); await step('Placing you near the Cotton Tree…', 0);
    // spawn on Pademba Road near the Cotton Tree site
    const ct = LANDMARKS.find(l => l.type === 'cottontree'), spot = randomStreetSpot(ct.x + 40, ct.z + 30, 4, 60, new Rng(5)) || { x: ct.x + 30, z: ct.z + 30 };
    const r0 = resolveSolids(spot.x, spot.z, .4); P.x = r0.x; P.z = r0.z; P.y = surfaceH(P.x, P.z);
    const q = nearestRoad(P.x, P.z); if (q) { P.heading = Math.atan2(q.tx, q.tz); cam.yaw = P.heading; }
    nature = new Nature(R.scene, R.Q); traffic = new Traffic(R.scene, trafficCtx());
    G.traffic = traffic; G.scene = R.scene; G.ui = { say, notify, showDialog, hideDialog, isDialogOpen };
    await step('Waking Freetown: townspeople, jobs and homes…', .5);
    world = createWorld(G); G.world = world; G.crowd = world.crowd;
    G.property = createPropertySystem(G);
    G.transport = new TransportSystem(G);
    G.police = new PoliceSystem(G, { traffic, owned, nearPoles, soundAt });
    G.multiplayer = new Multiplayer(G);
    G.spawnOwnedCar = (type, x, z, h) => { const v = new Vehicle(R.scene, type, x, z, h, new Rng(Date.now() % 1e6)); v.keep = true; owned.push(v); if (owned.length > 6) { const old = owned.shift(); if (old !== v && !traffic.parked.has(old.parkedKey)) old.dispose(); } return v; };
    world.extras = initExtras(G, world, { traffic, owned, P, cam, R, THREE });
    if (q) { const cx = lerp(q.r.x[q.i], q.r.x[q.i + 1], q.t), cz = lerp(q.r.z[q.i], q.r.z[q.i + 1], q.t), dx = cx - P.x, dz = cz - P.z, dl = Math.hypot(dx, dz) || 1, step = Math.min(2.4, dl - .5), bx = P.x + dx / dl * step + q.tx * 1.2, bz = P.z + dz / dl * step + q.tz * 1.2; const v = new Vehicle(R.scene, 'okada', bx, bz, Math.atan2(q.tx, q.tz), rng, ['#c0392b', '#e5e7e9']); v.keep = true; owned.push(v); }
    G.rebuildPlayer(); makeMarker();
    const ownedHomes = S.ownedHomes || [];
    let startHome = world.enterables.find(e => e.kind === 'resid' && ownedHomes.includes(e.propertyId));
    if (!startHome) {
      startHome = world.enterables.find(e => e.kind === 'resid');
      if (startHome) { S.ownedHomes = [startHome.propertyId]; G.dirty = true; }
    }
    if (startHome) world.interactions._enterBuilding(startHome, world.player);
    terrain.update(P.x, P.z, 0, true); nature.update(P.x, P.z, true); traffic.updateParked(P);
    initUI(G); initStudioButtons();
    await step('Ready. Kushɛ!', 1);
    if (slideTimer) clearInterval(slideTimer);
    $('#loader').classList.remove('on'); $('#title').style.display = 'grid';
    const b = $('#play'); b.disabled = false; b.textContent = 'Play'; b.focus(); if (store.get('autostart', null) === 'new') { store.set('autostart', null); setTimeout(() => G.startMode('new'), 50); }
    window.__salone = { G, P, R, roads, traffic, crowd: world.crowd, world, terrain, nature, HOODS, LANDMARKS, TOWNS, owned, police: G.police, frames: () => frames };
  } catch (err) { st.textContent = /webgl/i.test(err.message) ? 'This browser has 3D graphics (WebGL) switched off. Try Chrome, or turn on hardware acceleration in your browser settings.' : 'Something went wrong while building the map: ' + err.message; $('#play').textContent = 'Not loaded'; console.error(err); }
}
function trafficCtx() { return { cap: () => G.Q.traffic, people: () => (world ? world.crowd.list : []), sound: (k, x, z, vt) => soundAt(k, x, z, vt), makeRider: (r) => { const L = randomLook(r, { fem: false, head: 'cap' }); return new Person(L, { atlas: 256, cast: !!G.Q.shadow }); }, parkedDensity: () => G.Q.parked } ; }
$('#play').addEventListener('click', () => G.startMode('free'));
document.addEventListener('visibilitychange', () => { if (document.hidden && G.playing) G.save(); });
addEventListener('pagehide', () => { if (G.playing) G.save(); });
let resolveIntro;
const introDone = new Promise(r => resolveIntro = r);
let slideTimer = null, slideIndex = 0;
function finishIntro() {
  if (!resolveIntro) return;
  const intro = $('#intro'); intro.style.opacity = '0'; intro.style.transition = 'opacity .7s ease';
  setTimeout(() => intro.style.display = 'none', 700);
  $('#loader').classList.add('on');
  const slides = [...document.querySelectorAll('.loadSlide')];
  const showSlide = () => {
    slides.forEach((s, i) => s.classList.toggle('on', i === slideIndex));
    $('#loadCaption').textContent = slides[slideIndex]?.dataset.caption || 'Sierra Leone';
    slideIndex = (slideIndex + 1) % slides.length;
  };
  showSlide(); slideTimer = setInterval(showSlide, 2800);
  resolveIntro(); resolveIntro = null;
}
$('#introSkip').addEventListener('click', finishIntro);
setTimeout(finishIntro, 5000);
requestAnimationFrame(frame); boot();
