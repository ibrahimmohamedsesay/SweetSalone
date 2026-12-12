// The crowd: keeps the streets around you populated with townspeople who have names, jobs, homes and routines.
// Close up (within a few dozen metres) each person is a full 3D character with a face; further out they are
// drawn by the light crowd layer in render.js; far away they are dropped and new people come out of doors.
import { NPC } from './npc.js?v=5';
import { navgraph } from './navgraph.js?v=3';
import { generateLine } from './dialogue.js';
import { speak } from './voice.js';
import { speakText, canUseWebSpeech } from './speech.js';
import { seaAt, nearestHood } from '../geo.js';
import { surfaceH } from '../roads.js?v=4';
import { buildings, stalls } from '../buildings.js?v=3';
import { OCCUPATIONS, pickOccupation, wageFor } from './occupations.js';
import { generateAppearance, assignVoiceProfile } from './appearance.js';
import { Wallet } from '../economy/money.js';
import { Person } from '../people.js';
import { lookFor, sierraLeoneName, jobForTemplate } from './look.js';
import { Rng, clamp, lerp, angD } from '../util.js';

const R_FULL = 80;       // full minds within this distance
const R_DESPAWN = 150;   // dropped beyond this (and new people come in closer)
const R_SPAWN = 120;     // new people appear within this
const ZONE_FOR_JOBS = { cbd: 'cbd', informal: 'informal', mixed: 'mixed', port: 'informal', suburb: 'mixed', resid: 'resid', village: 'village', campus: 'resid', beach: 'coastal', town: 'mixed' };

export class CrowdManager {
  constructor(world) {
    this.world = world;
    this.npcs = new Map();
    this.list = [];               // the same people as an array (traffic uses it to stop for pedestrians)
    this.events = [];
    this.nextSpawnCheck = 0;
    this.nextChatter = 0;
    this.audioEvents = [];
    this.rng = new Rng(55);
    this.meshCount = 0;
  }

  // how many people to keep around: quality setting x time of day (quiet at night, busy in the morning and evening)
  target() {
    const h = this.world.hours ?? 12, cap = this.world.cap?.() ?? 32;
    const day = h < 5 ? 0.25 : h < 7 ? 0.6 : h < 21 ? 1 : h < 23 ? 0.6 : 0.35;
    return Math.max(10, Math.round(cap * 3.5 * day));
  }

  spawnAt(x, z, opts = {}) {
    const npc = this.makePerson(x, z, opts);
    this.npcs.set(npc.id, npc);
    this.list.push(npc);
    return npc;
  }

  // a townsperson who isn't part of the street crowd (e.g. someone working inside a building)
  makePerson(x, z, opts = {}) {
    const zone = ZONE_FOR_JOBS[nearestHood(x, z).place?.zone] || 'mixed';
    // studio characters (with their own lines) for most people, jobs-based looks (uniforms etc.) for the rest
    const tpls = (this.world.templates?.() || []).filter(t => +t.weight > 0);
    const tpl = opts.tpl !== undefined ? opts.tpl : tpls.length && this.rng.chance(0.62) ? this.rng.wpick(tpls, t => +t.weight || 1) : null;
    const occ = opts.occupation || (tpl && jobForTemplate(tpl, OCCUPATIONS)) || pickOccupation(zone, Math);
    const app = generateAppearance(occ, Math);
    // jobs that are (almost always) done by men or by women in Sierra Leone
    const fixed = { imam: 'm', midwife: 'f', soldier: Math.random() < 0.9 ? 'm' : 'f' }[occ.id];
    if (fixed && fixed !== app.gender) { app.gender = fixed; app.voiceKind = fixed === 'f' ? 'female' : 'male'; app.voicePitch = fixed === 'f' ? 180 + Math.random() * 80 : 100 + Math.random() * 60; }
    if (tpl && tpl.fem !== undefined) { app.gender = tpl.fem ? 'f' : 'm'; app.voiceKind = tpl.fem ? 'female' : 'male'; app.voicePitch = tpl.fem ? 180 + Math.random() * 80 : 100 + Math.random() * 60; }
    const home = this._nearestDoor(x, z);
    const job = this._assignJob(occ, x, z);
    const { tpl: _t, occupation: _o, ...rest } = opts;
    const npc = new NPC(this.world, { x, z, home, job, name: sierraLeoneName(app.gender === 'f', this.rng), ...rest });
    assignVoiceProfile(app, npc.id);
    npc.occupation = occ;
    npc.appearance = app;
    npc.dailyWage = wageFor(occ, Math);
    npc.wallet = new Wallet(Math.floor(npc.dailyWage * (0.2 + Math.random())));
    npc.tpl = tpl;
    npc.look = lookFor(occ, app, this.rng, tpl, this.world.vary?.() ?? true);
    npc.look.name = npc.name;
    npc.label = `${npc.name} · ${occ.name}`;
    npc.y = surfaceH(x, z);
    return npc;
  }

  _nearestDoor(x, z) {
    let best = null, bd = Infinity;
    for (const id of navgraph.nearby(x, z, 70)) {
      const n = navgraph.nodes[id]; if (n.kind !== 'door') continue;
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best ? { x: best.x, z: best.z } : null;
  }

  // a place to work that fits the job: a market stall, a shop, the school, the clinic, the police station...
  _assignJob(occ, x, z) {
    const places = this.world.workPlaces?.(occ.work) || [];
    let best = null, bd = 400 * 400;
    for (const p of places) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } }
    if (best) return { kind: occ.work === 'stall' ? 'market' : occ.work, x: best.x, z: best.z };
    if (occ.work === 'stall' && stalls.length) {
      let s0 = null, sd = Infinity;
      for (const s of stalls) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < sd) { sd = d; s0 = s; } }
      if (sd < 300 * 300) return { kind: 'market', x: s0.x, z: s0.z };
    }
    return null;
  }

  spawnInitial(player) {
    navgraph.ensure(player.x, player.z, R_SPAWN);
    const want = this.target();
    const doors = navgraph.nodes.filter(n => n.kind !== 'road' && n.links.length);
    const near = doors.map(n => ({ n, d: Math.hypot(n.x - player.x, n.z - player.z) }))
      .filter(o => o.d < 70 && o.d > 6).sort(() => Math.random() - 0.5);
    for (const { n } of near) {
      if (this.npcs.size >= want * 0.5) break;
      if (Math.random() < 0.35) this.spawnAt(n.x, n.z);
    }
    let tries = 0;
    while (this.npcs.size < want && tries++ < 200) {
      const n = navgraph.randomNode(player.x, player.z, 6, tries % 3 ? 65 : 110, ['road']);
      if (n) this.spawnAt(n.x + (Math.random() - 0.5) * 1.5, n.z + (Math.random() - 0.5) * 1.5);
    }
  }

  clear() {
    for (const n of this.npcs.values()) this._drop(n);
    this.npcs.clear(); this.list.length = 0;
  }

  _drop(npc) {
    if (npc.p) { npc.p.dispose(); npc.p = null; }
    npc.dead = true;
    this.npcs.delete(npc.id);
  }

  update(dt, env) {
    const player = env.player;
    this.audioEvents = [];
    const meshR = this.world.meshRange?.() ?? 70, cap = this.world.cap?.() ?? 32;
    const pv = env.playerVehicle;

    // nearest people get full 3D characters, up to the quality cap (a 12 m margin stops them flickering
    // between the full character and the far crowd layer at the edge)
    const byDist = [];
    for (const npc of this.npcs.values()) {
      const d = player ? Math.hypot(npc.x - player.x, npc.z - player.z) : 0;
      npc._d = d;
      if (!npc.inside && (d < meshR || (npc.p && d < meshR + 12))) byDist.push(npc);
    }
    byDist.sort((a, b) => a._d - b._d);
    const meshed = new Set(byDist.slice(0, cap));

    for (const npc of [...this.npcs.values()]) {
      const d = npc._d;
      if (npc.inside || d > R_DESPAWN) { this._drop(npc); continue; }
      if (npc.dodge > 0) {                               // jumping out of the way of your vehicle
        npc.dodge -= dt; npc.x += npc.dx * dt; npc.z += npc.dz * dt; npc.speed = 0;
      } else if (pv && Math.abs(pv.speed) > 3 && d < pv.spec.rad + 3.5) {
        const sx = Math.sin(pv.heading), sz = Math.cos(pv.heading), ax = npc.x - pv.x, az = npc.z - pv.z, sg = (ax * sz - az * sx) > 0 ? 1 : -1;
        npc.dx = sz * sg * 7; npc.dz = -sx * sg * 7; npc.dodge = 0.45;
        this.world.onDodge?.(npc, pv);
      } else if (d < R_FULL) {
        npc._neighbors = this._neighborsWithin(npc, 3);
        npc.update(dt, { ...env, entities: this._entitiesNear(npc, 30), audioEvents: this.audioEvents });
      } else {
        npc._moveAlongPath(dt, env);
      }
      this._pose(npc, dt, meshed.has(npc), env);
    }
    this.list = [...this.npcs.values()];

    if (env.time > this.nextSpawnCheck) {
      this.nextSpawnCheck = env.time + 1.2;
      this._maintainPopulation(player);
    }
    if (env.time > this.nextChatter && env.sound) {
      this.nextChatter = env.time + 2 + Math.random() * 3;
      this._ambientChatter(env);
    }
  }

  // create or drop the 3D character and pick the animation from what the mind is doing
  _pose(npc, dt, wantMesh, env) {
    if (wantMesh && !npc.p) {
      npc.p = new Person(npc.look, { atlas: 256, cast: this.world.shadows?.() ?? true });
      this.world.scene.add(npc.p.group);
      npc.y = surfaceH(npc.x, npc.z);
    } else if (!wantMesh && npc.p) { npc.p.dispose(); npc.p = null; }
    if (!npc.p) return;
    const nearStall = npc.currentActivity === 'work' && npc.job?.kind === 'market' && npc.job && Math.hypot(npc.job.x - npc.x, npc.job.z - npc.z) < 2.5;
    let state = 'idle', speed = 0;
    if (npc.dodge > 0) state = 'dodge';
    else if (npc.speed > 0.25) { state = 'walk'; speed = npc.speed; }
    else if (npc.greetUntil > env.time) state = 'wave';
    else if (npc.speaking && npc.speaking.until > env.time) state = 'talk';
    else if (nearStall && !npc.look.load) state = 'sit';
    if (npc.fightPose && npc.fightPoseUntil > env.time) state = npc.fightPose;
    npc.p.pose(npc.downed ? 'idle' : state, dt, npc.downed ? 0 : speed);
    if (state !== 'walk' && state !== 'dodge') npc.p.bones.head.rotation.y += npc.headYaw;
    npc.y = lerp(npc.y || surfaceH(npc.x, npc.z), surfaceH(npc.x, npc.z), clamp(dt * 12, 0, 1));
    npc.p.group.position.set(npc.x, npc.y, npc.z);
    npc.h = npc.h === undefined ? npc.yaw : npc.h + angD(npc.h, npc.yaw) * clamp(dt * 10, 0, 1);
    npc.p.group.rotation.y = npc.h;
    if (npc.downed) { npc.p.group.rotation.order = 'YXZ'; npc.p.group.rotation.x = -Math.PI / 2; npc.p.group.position.y = npc.y + .22; }
    else if (npc.p.group.rotation.x) { npc.p.group.rotation.x = 0; }
  }

  _neighborsWithin(npc, radius) {
    const out = [];
    const r2 = radius * radius;
    for (const other of this.npcs.values()) {
      if (other === npc) continue;
      const dx = other.x - npc.x, dz = other.z - npc.z;
      if (dx * dx + dz * dz < r2) out.push(other);
    }
    return out;
  }

  _entitiesNear(npc, radius) {
    const out = [];
    for (const other of this.npcs.values()) {
      if (other.id === npc.id) continue;
      if (Math.abs(other.x - npc.x) < radius && Math.abs(other.z - npc.z) < radius)
        out.push({ id: other.id, x: other.x, z: other.z });
    }
    if (this.world.player) out.push({ id: 'player', x: this.world.player.x, z: this.world.player.z });
    return out;
  }

  _maintainPopulation(player) {
    if (!player) return;
    navgraph.ensure(player.x, player.z, R_SPAWN);
    const want = this.target();
    let near = 0;
    for (const n of this.npcs.values())
      if (Math.hypot(n.x - player.x, n.z - player.z) < R_SPAWN) near++;
    // fewer people about (late at night): quietly drop someone far away whom you can't see
    if (near > want + 3) {
      let far = null;
      for (const n of this.npcs.values()) if (!n.p && (!far || n._d > far._d)) far = n;
      if (far && far._d > 60) this._drop(far);
    }
    if (near < want) {
      // people come out of doorways or walk in along the pavements, preferably where you aren't looking
      const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
      for (let i = 0, made = 0; i < 10 && made < 4 && near + made < want; i++) {
        const n = navgraph.randomNode(player.x, player.z, 40, R_SPAWN, Math.random() < 0.4 ? ['door', 'stall', 'music'] : ['road']);
        if (!n || seaAt(n.x, n.z) > -3) continue;
        const dx = n.x - player.x, dz = n.z - player.z, d = Math.hypot(dx, dz), ahead = (dx * fx + dz * fz) / d;
        if (ahead > 0.5 && d < 85 && i < 8) continue;
        this.spawnAt(n.x, n.z); made++;
      }
    }
  }

  _ambientChatter(env) {
    if (!env.player) return;
    const cands = [];
    for (const n of this.npcs.values()) {
      if (n.speaking && n.speaking.until > env.time) continue;
      if (n.busyUntil > env.time) continue;
      const d = Math.hypot(n.x - env.player.x, n.z - env.player.z);
      if (d < 18 && n.p) cands.push(n);
    }
    if (!cands.length) return;
    const speaker = cands[Math.floor(Math.random() * cands.length)];
    const own = (speaker.tpl?.lines || []).filter(Boolean);
    const line = own.length && Math.random() < 0.5 ? own[Math.floor(Math.random() * own.length)] : generateLine(speaker, env);
    const dur = Math.max(1.2, line.length * .06);
    if (this.world.settings?.voices !== false && canUseWebSpeech()) {
      speakText(line, {
        pitch: Math.max(.5, Math.min(1.6, (speaker.appearance?.voicePitch || 130) / 130)),
        rate: speaker.appearance?.voiceRate || .95,
        volume: speaker.appearance?.voiceVolume || .65,
        voiceIndex: speaker.appearance?.voiceIndex, vp: speaker.appearance?.vp, gender: speaker.appearance?.gender, ambient: true,
      });
    } else {
      speak(env.sound, line, {
        kind: speaker.appearance?.voiceKind || (Math.random() < 0.5 ? 'male' : 'female'),
        pitch: speaker.appearance?.voicePitch, vp: speaker.appearance?.vp,
        pan: this._panTo(speaker, env.player),
        gain: 0.35 * clamp(1 - Math.hypot(speaker.x - env.player.x, speaker.z - env.player.z) / 22, 0.2, 1),
      });
    }
    speaker.say(line, dur);
    this.audioEvents.push({ x: speaker.x, z: speaker.z, kind: 'talk', intensity: 0.8 });
  }

  _panTo(npc, player) {
    if (!player) return 0;
    const dx = npc.x - player.x, dz = npc.z - player.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.1) return 0;
    const px = Math.sin(player.yaw), pz = Math.cos(player.yaw);
    return Math.max(-1, Math.min(1, (px * dz - pz * dx) / (d + 1)));
  }

  playerInteract(npcId, kind, payload = {}) {
    const npc = this.npcs.get(npcId);
    if (!npc) return;
    if (kind === 'greet') {
      npc.reactToPlayer('player_greeted', 0.3);
      const line = generateLine(npc, this.world.env);
      const dur = speak(this.world.env.sound, line, { gain: 0.7 });
      npc.say(line, dur);
    } else if (kind === 'hit') npc.reactToPlayer('player_hit', -1);
    else if (kind === 'gave') npc.reactToPlayer('player_gave', 0.5);
  }

  emitEvent(kind, data) {
    this.events.push({ kind, data, time: this.world.time });
    if (this.events.length > 200) this.events.shift();
    for (const npc of this.npcs.values()) {
      if (data.x !== undefined) {
        const d = Math.hypot(npc.x - data.x, npc.z - data.z);
        if (d < npc.perception.visionRange) {
          npc.memory.add({ time: this.world.time, kind, who: data.who || 'unknown', valence: data.valence || 0 });
        }
      }
    }
  }

  *renderables() { for (const n of this.npcs.values()) yield n; }
  get count() { return this.npcs.size; }
}
