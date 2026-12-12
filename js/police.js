// Police for DI KONTRI.
// When you're wanted (npc/crimes.js gives the stars), police pickups come after you on the real roads with siren
// and flashing red and blue lights, and other drivers pull over to let them through: one pickup per star (up to
// five; fewer on low quality).
// - On foot: a pickup pulls up near you and the two officers riding in the back jump down and run after you. Get
//   close to one and he grabs you. If you outrun them, the pickup collects them and gets ahead of you again.
// - In a vehicle: they chase you and ram you. Stop (or get boxed in) and they jump out and pull you out.
// - Ramming a police pickup yourself adds a star.
// - Get out of their sight and stay hidden (going into a building works) and they give up; more stars, longer.
// - Busted: handcuffs, a walk to the pickup, a ride in the back to the nearest police station (long rides can be
//   skipped), then the officer walks you in to the cell, where bail works as before (crimes.jail).
import * as THREE from 'three';
import { Vehicle, drive } from './vehicles.js?v=5';
import { roads, nearestRoad, surfaceH } from './roads.js?v=4';
import { hitsSolid, resolveSolids } from './buildings.js?v=3';
import { nearestHood } from './geo.js';
import { OCCUPATIONS } from './npc/occupations.js';
import { Person } from './people.js';
import { Rng, clamp, lerp, angD } from './util.js';

const $ = s => document.querySelector(s);
const MAX_UNITS = { low: 3, std: 4, high: 5 };
// [x, y, z, facing] in the pickup: the two officers on the benches in the back, and you on the floor between them
const BENCH = [[-.7, .88, -1.4, Math.PI / 2], [.7, .88, -2.15, -Math.PI / 2]];
const FLOOR = [0, .6, -1.95, Math.PI];
const SAY = {
  halt: ['Police! Stop there!', 'Tap de! Police!', 'Nɔ rɔn! Police!', 'Halt!'],
  car: ['Stop di motoka!', 'Pull over naw naw!', 'Police! Stop di car!'],
  arrest: ['Wi dɔn kech yu! You are under arrest.', 'You are under arrest. Kam, wi de go polis stesin.'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const onRoad = r => r.kind !== 'runway';
const roadPoint = q => ({ x: lerp(q.r.x[q.i], q.r.x[q.i + 1], q.t), z: lerp(q.r.z[q.i], q.r.z[q.i + 1], q.t) });

// the shortest vector between two segments (a + s*ad, b + t*bd) in the ground plane, pointing from B to A
function segSeg(ax, az, adx, adz, bx, bz, bdx, bdz) {
  const rx = ax - bx, rz = az - bz, a = adx * adx + adz * adz, e = bdx * bdx + bdz * bdz, f = bdx * rx + bdz * rz, c = adx * rx + adz * rz, b = adx * bdx + adz * bdz, den = a * e - b * b;
  let s = den > 1e-6 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return [ax + adx * s - bx - bdx * t, az + adz * s - bz - bdz * t];
}

// nothing solid (a building, a wall) between two points
function clearLine(ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
  for (let i = 1; i < n; i++) { const t = i / n; if (hitsSolid(ax + (bx - ax) * t, az + (bz - az) * t, .15)) return false; }
  return true;
}

// ---------- the road network as a graph, for finding routes ----------
// Every road point is a node, joined to its neighbours along the road and, at junctions and road ends, to the
// nearest point of the road it meets. Edges cost travel time, so the police prefer the fast main roads.
class RoadGraph {
  constructor() {
    const base = this.base = new Int32Array(roads.length); let N = 0;
    for (const r of roads) { base[r.id] = N; N += r.n; }
    this.N = N; this.x = new Float32Array(N); this.z = new Float32Array(N);
    const nb = Array.from({ length: N }, () => []);
    const link = (a, b, c) => { if (a !== b) { nb[a].push(b, c); nb[b].push(a, c); } };
    for (const r of roads) {
      const b0 = base[r.id];
      for (let i = 0; i < r.n; i++) { this.x[b0 + i] = r.x[i]; this.z[b0 + i] = r.z[i]; }
      if (!onRoad(r)) continue;
      const sp = r.speed || 8;
      for (let i = 0; i < r.n - 1; i++) link(b0 + i, b0 + i + 1, (r.s[i + 1] - r.s[i]) / sp);
    }
    // a grid of the nodes, for finding the nearest point of another road
    const C = 20, cells = new Map(), key = (i, j) => i * 100003 + j;
    for (const r of roads) if (onRoad(r)) for (let i = 0; i < r.n; i++) { const k = key(Math.floor(r.x[i] / C), Math.floor(r.z[i] / C)); let L = cells.get(k); if (!L) cells.set(k, L = []); L.push(base[r.id] + i); }
    const roadOf = new Int32Array(N); for (const r of roads) roadOf.fill(r.id, base[r.id], base[r.id] + r.n);
    const nearest = (x, z, R, ok) => {
      let best = -1, bd = R; const i0 = Math.floor((x - R) / C), i1 = Math.floor((x + R) / C), j0 = Math.floor((z - R) / C), j1 = Math.floor((z + R) / C);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const n of cells.get(key(i, j)) || []) { if (!ok(n)) continue; const d = Math.hypot(this.x[n] - x, this.z[n] - z); if (d < bd) { bd = d; best = n; } }
      return best;
    };
    // junctions: road ends and marked junction points join the road they meet (and road ends that stop a little
    // short of another road join it too)
    for (const r of roads) {
      if (!onRoad(r)) continue;
      for (let i = 0; i < r.n; i++) {
        const end = i === 0 || i === r.n - 1; if (!(r.jn[i] || end)) continue;
        const a = base[r.id] + i, q = nearestRoad(r.x[i], r.z[i], o => o !== r && onRoad(o));
        if (q && q.d < q.r.w / 2 + 6) { for (const j of [q.i, q.i + 1]) { const b = base[q.r.id] + j; link(a, b, Math.hypot(this.x[b] - r.x[i], this.z[b] - r.z[i]) / 6 + .3); } continue; }
        if (!end) continue;
        const b = nearest(r.x[i], r.z[i], 22, n => roadOf[n] !== r.id);
        if (b >= 0) link(a, b, Math.hypot(this.x[b] - r.x[i], this.z[b] - r.z[i]) / 5 + .5);
      }
    }
    // pieces of the network still cut off from the rest (a street grid that stops short of the main road): join
    // each to the nearest other piece with a short off-road link, so a pickup can get anywhere it could drive
    const comp = this.comp = new Int32Array(N).fill(-1), sizes = [];
    const flood = () => {
      comp.fill(-1); sizes.length = 0;
      for (let i = 0; i < N; i++) {
        if (comp[i] >= 0 || !nb[i].length) continue;
        const c = sizes.length, st = [i]; let n = 0; comp[i] = c;
        while (st.length) { const a = st.pop(); n++; const L = nb[a]; for (let k = 0; k < L.length; k += 2) if (comp[L[k]] < 0) { comp[L[k]] = c; st.push(L[k]); } }
        sizes.push(n);
      }
    };
    for (let pass = 0; pass < 6; pass++) {
      flood();
      const main = sizes.indexOf(Math.max(...sizes)); let joined = 0;
      const members = sizes.map(() => []); for (let i = 0; i < N; i++) if (comp[i] >= 0) members[comp[i]].push(i);
      for (let c = 0; c < sizes.length; c++) {
        if (c === main) continue;
        let ba = -1, bb = -1, bd = 90;
        const L = members[c], step = Math.max(1, Math.floor(L.length / 150));
        for (let k = 0; k < L.length; k += step) { const a = L[k], b = nearest(this.x[a], this.z[a], bd, n => comp[n] !== c && comp[n] >= 0); if (b >= 0) { bd = Math.hypot(this.x[b] - this.x[a], this.z[b] - this.z[a]); ba = a; bb = b; } }
        if (ba >= 0) { link(ba, bb, bd / 4 + 1); joined++; }
      }
      if (!joined) break;
    }
    flood();
    this.mainComp = sizes.indexOf(Math.max(...sizes));
    const off = this.off = new Int32Array(N + 1);
    for (let i = 0; i < N; i++) off[i + 1] = off[i] + nb[i].length / 2;
    this.to = new Int32Array(off[N]); this.cost = new Float32Array(off[N]);
    for (let i = 0; i < N; i++) { const L = nb[i]; for (let k = 0; k < L.length; k += 2) { this.to[off[i] + k / 2] = L[k]; this.cost[off[i] + k / 2] = L[k + 1]; } }
    this.g = new Float32Array(N); this.prev = new Int32Array(N); this.seen = new Uint32Array(N); this.done = new Uint32Array(N); this.stamp = 0;
  }
  // the node at the road point nearest (x, z), or -1 when there's no road close by
  node(x, z) {
    const q = nearestRoad(x, z, onRoad);
    if (!q || q.d > q.r.w / 2 + 14) return -1;
    return this.base[q.r.id] + (q.t < .5 ? q.i : q.i + 1);
  }
  // A* by travel time from node a to node b: the list of nodes, or null
  route(a, b, maxExp = 30000) {
    if (a < 0 || b < 0 || this.comp[a] !== this.comp[b]) return null;     // no road joins them (an island)
    if (a === b) return [a];
    const st = ++this.stamp, X = this.x, Z = this.z, g = this.g, prev = this.prev, seen = this.seen, done = this.done, bx = X[b], bz = Z[b];
    const hf = [], hn = [];
    const push = (f, n) => { let i = hf.length; hf.push(f); hn.push(n); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hn[i] = hn[p]; i = p; } hf[i] = f; hn[i] = n; };
    const pop = () => {
      const n = hn[0], lf = hf.pop(), ln = hn.pop();
      if (hf.length) { let i = 0; const L = hf.length; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && hf[c + 1] < hf[c]) c++; if (hf[c] >= lf) break; hf[i] = hf[c]; hn[i] = hn[c]; i = c; } hf[i] = lf; hn[i] = ln; }
      return n;
    };
    g[a] = 0; prev[a] = -1; seen[a] = st; push(Math.hypot(X[a] - bx, Z[a] - bz) / 22, a);
    for (let exp = 0; hf.length && exp < maxExp; exp++) {
      const n = pop();
      if (done[n] === st) continue;
      done[n] = st;
      if (n === b) break;
      for (let k = this.off[n]; k < this.off[n + 1]; k++) {
        const m = this.to[k], ng = g[n] + this.cost[k];
        if (seen[m] === st && ng >= g[m]) continue;
        seen[m] = st; g[m] = ng; prev[m] = n; push(ng + Math.hypot(X[m] - bx, Z[m] - bz) / 22, m);
      }
    }
    if (done[b] !== st) return null;
    const out = []; for (let n = b; n !== -1; n = prev[n]) out.push(n);
    return out.reverse();
  }
  length(path) { let L = 0; for (let i = 1; i < path.length; i++) L += Math.hypot(this.x[path[i]] - this.x[path[i - 1]], this.z[path[i]] - this.z[path[i - 1]]); return L; }
}

const _fr = new THREE.Frustum(), _m = new THREE.Matrix4(), _p = new THREE.Vector3();

export class PoliceSystem {
  constructor(game, { traffic, owned, nearPoles, soundAt }) {
    this.game = game; this.world = game.world; this.traffic = traffic; this.owned = owned; this.soundAt = soundAt;
    this.scene = game.scene; this.rng = new Rng(7349);
    this.graph = new RoadGraph();
    this.units = []; this.cars = []; this.officers = new Set();
    this.arrest = null; this.lastKnown = null; this.seeing = false; this.status = ''; this.searching = false;
    this.t = 0; this.spawnT = 0; this.lookT = 0; this.prevStars = 0; this.lostToast = false; this.shoutT = -99;
    this.occ = OCCUPATIONS.find(o => o.id === 'police');
    traffic.extra = () => this.cars;    // other drivers stop for them; you and the townspeople bump into them
    // the pickups' own bumps with other vehicles are worked out in _collide (car-shaped, not round)
    this.ctx = { nearPoles, warn: () => {}, otherVehicles: () => [], crash: v => { if (dist(v, game.P) < 70) soundAt('crash', v.x, v.z); } };
    $('#arrestSkip')?.addEventListener('click', () => this.skip());
  }

  get holding() { return !!this.arrest; }       // while you're under arrest the police move you, not the controls
  near(x, z, r) { return this.cars.filter(o => Math.abs(o.x - x) < r && Math.abs(o.z - z) < r); }
  spotted(x, z, seen) { this.lastKnown = { x, z }; if (seen) { this.found = true; this.waitT = 0; this.sawAt = this.world.time; } }
  // the police see a crime for themselves: a pickup with a clear view counts as two witnesses, an officer as one
  witnesses(x, z) {
    let n = 0; const at = { x, z };
    for (const u of this.units) if (u.state !== 'transport' && dist(u.v, at) < 60 && clearLine(u.v.x, u.v.z, x, z)) n += 2;
    for (const o of this.officers) if (!o.dead && dist(o, at) < 35 && clearLine(o.x, o.z, x, z)) n++;
    return n;
  }
  // you can't duck into a building with the police right on you
  blocksDoors() { return this.world.crimes.wantedStars > 0 && this.world.time - (this.sawAt ?? -99) < 4; }

  // ======================================================================
  update(dt) {
    const w = this.world, P = this.game.P;
    this.t += dt;
    const stars = w.jail || this.arrest ? 0 : w.crimes.wantedStars;
    if (stars > 0 && this.prevStars === 0) { this.spawnT = 2.5; this.lostToast = false; this.found = false; this.waitT = 0; }   // the radio call takes a moment
    this.prevStars = stars;
    this.lookT -= dt; if (this.lookT <= 0) { this.lookT = .2; this._look(stars); }
    this._dispatch(dt, stars);
    for (const u of [...this.units]) this._unit(u, dt, stars);
    this._foot(dt, stars);
    if (!P.vehicle && !w.room) this._shove();
    const night = this.game.r?.nightK || 0;
    for (const u of this.units) u.v.flash(this.t, u.lights && dist(u.v, P) < 450, night);
    this._siren();
    this.searching = stars > 0 && this.found && !this.seeing && w.time - w.crimes.lastSeenByPolice > 1.5;
    this.status = !stars ? '' : !this.found ? 'Police on the way' : this.searching ? 'Police searching — stay hidden' : 'Police chasing you';
  }
  // the search clock (crimes.js) waits while the pickups are still on their way to where you were last seen and
  // you're still around there; slip away, or hide indoors, and it runs
  searchPaused(dt) {
    const P = this.game.P, lk = this.lastKnown;
    if (this.seeing || !lk || this.world.room || dist(P, lk) > 120) return false;
    if ((this.waitT += dt) > 40) return false;
    return !this.units.length || this.units.some(u => u.state === 'chase' && dist(u.v, lk) > 60);
  }

  // can any police see you right now?
  _look(stars) {
    const w = this.world, P = this.game.P;
    if (!stars || w.room) { this.seeing = false; return; }
    let seen = false;
    for (const u of this.units) {
      if (u.state === 'transport' || u.state === 'leave') continue;
      const d = dist(u.v, P); if (d < 14 || d < 50 + stars * 12 && clearLine(u.v.x, u.v.z, P.x, P.z)) { seen = true; break; }
    }
    if (!seen) for (const o of this.officers) { if (o.dead) continue; const d = dist(o, P); if (d < 10 || d < 40 && clearLine(o.x, o.z, P.x, P.z)) { seen = true; break; } }
    this.seeing = seen;
    if (seen) { w.crimes._reported(P.x, P.z, true); this.lostToast = false; }
    else if (this.found && !this.lostToast && w.time - w.crimes.lastSeenByPolice > 3 && this.units.some(u => u.state === 'chase')) {
      this.lostToast = true; w.ui?.notify('The police lost sight of you. Stay hidden and they will give up.', 'good');
    }
  }

  // send pickups until there is one per star (they come from round the corner, out of your sight)
  _dispatch(dt, stars) {
    if (this.arrest) return;
    const active = this.units.filter(u => u.state === 'chase');
    if (!stars) { for (const u of active) this._leave(u); return; }
    const want = Math.min(stars, MAX_UNITS[this.game.S.quality] ?? 4);
    this.spawnT -= dt;
    if (active.length >= want || this.spawnT > 0) return;
    const back = this.units.find(u => u.state === 'leave');
    if (back) { back.state = 'chase'; back.route = null; back.t = 0; this.spawnT = 2; return; }
    this.spawnT = this._spawn() ? 4 : 1.5;
  }

  // which piece of the road network you're on (the main one when you're off the roads)
  _myComp() {
    const P = this.game.P, n = this.graph.node(P.x, P.z);
    if (n >= 0) this.myComp = this.graph.comp[n];
    return this.myComp ?? this.graph.mainComp;
  }
  _spawnPoint(cx, cz, rMin, rMax, hidden = true) {
    const P = this.game.P, yaw = this.game.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), mine = this._myComp();
    for (let a = 0; a < 40; a++) {
      const strict = hidden && a < 28, ang = this.rng.r(0, 6.2832), d = this.rng.r(rMin, rMax) * (a < 28 ? 1 : 1.35);
      const q = nearestRoad(cx + Math.cos(ang) * d, cz + Math.sin(ang) * d, r => onRoad(r) && (a > 30 || r.kind !== 'lane'));
      if (!q || q.d > 25) continue;
      const p = roadPoint(q), dx = p.x - P.x, dz = p.z - P.z, dd = Math.hypot(dx, dz) || 1;
      if (dd < rMin * .6) continue;
      if (strict && (dx * fx + dz * fz) / dd > .3) continue;           // not where you're looking
      const nd = this.graph.node(p.x, p.z);
      if (nd < 0 || this.graph.comp[nd] !== mine || this._around(p, 6).length) continue;   // on roads that lead to you
      let h = Math.atan2(q.tx, q.tz); if ((cx - p.x) * Math.sin(h) + (cz - p.z) * Math.cos(h) < 0) h += Math.PI;   // facing your way
      return { x: p.x, z: p.z, h };
    }
    return null;
  }
  _roadNear(x, z, r) {
    for (let a = 0; a < 16; a++) {
      const ang = this.rng.r(0, 6.2832), d = a ? this.rng.r(0, r) : 0, q = nearestRoad(x + Math.cos(ang) * d, z + Math.sin(ang) * d, onRoad);
      if (q && q.d < 20) { const p = roadPoint(q); return { x: p.x, z: p.z, h: Math.atan2(q.tx, q.tz) }; }
    }
    return null;
  }
  _spawn(at) {
    const P = this.game.P, pt = at || this._spawnPoint(P.x, P.z, 120, 200);
    if (!pt) return null;
    const v = new Vehicle(this.scene, 'police', pt.x, pt.z, pt.h, this.rng);
    v.police = true; v.keep = true;
    const u = { v, state: 'chase', crew: [], out: new Set(), route: null, ri: 0, goalNode: -1, lastGoalNode: -1, replanT: 0, stuckT: 0, revT: 0, hitCD: 0, stopT: 0, recallT: 0, t: 0, siren: true, lights: true };
    for (const seat of BENCH) u.crew.push({ npc: this.world.crowd.makePerson(pt.x, pt.z, { occupation: this.occ, tpl: null }), seat, person: null });
    this.units.push(u); this.cars.push(v);
    return u;
  }
  _remove(u) {
    for (const c of u.crew) c.person?.dispose();
    for (const n of [...u.out]) this._release(n);
    u.v.dispose();
    this.units.splice(this.units.indexOf(u), 1); this.cars.splice(this.cars.indexOf(u.v), 1);
  }
  _leave(u) { if (u.state === 'leave') return; u.state = 'leave'; u.route = null; u.siren = false; u.lights = false; u.t = 0; u.leaveGoal = null; u.recallT = 0; }
  _relocate(u) {
    const P = this.game.P, pt = this._spawnPoint(P.x, P.z, 150, 240); if (!pt) return;
    for (const n of [...u.out]) this._release(n);
    const v = u.v; v.x = pt.x; v.z = pt.z; v.heading = pt.h; v.speed = 0; v.place(0); u.route = null; u.replanT = 0; u.t = 0; u.noRoute = false; u.stuckCount = 0;
  }
  _inView(v) {
    const C = this.game.r.camera; _fr.setFromProjectionMatrix(_m.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse));
    return dist(v, C.position) < 420 && _fr.containsPoint(_p.set(v.x, (v.y || 0) + 1, v.z));
  }

  // ---------- one pickup ----------
  _unit(u, dt, stars) {
    const w = this.world, P = this.game.P, v = u.v;
    u.t += dt; u.hitCD -= dt;
    const d = dist(v, P);
    this._crewMeshes(u, d);
    switch (u.state) {
      case 'leave':
        // collect any officers still out, then drive off and disappear out of sight
        if (u.out.size && u.t < 14 && this._recall(u, dt)) return;
        for (const n of [...u.out]) this._release(n);
        if (d > 220 || u.t > 40 && d > 90 && !this._inView(v)) { this._remove(u); return; }
        if (!u.leaveGoal) { const k = 260 / (d || 1); u.leaveGoal = this._roadNear(v.x + (v.x - P.x) * k, v.z + (v.z - P.z) * k, 80) || { x: v.x + (v.x - P.x) * k, z: v.z + (v.z - P.z) * k }; }
        this._drive(u, dt, u.leaveGoal, { maxSpeed: 13, lane: true });
        return;
      case 'pickup': return this._pickup(u, dt);
      case 'transport': return this._transport(u, dt);
      case 'parked': v.speed = 0; v.place(dt); return;
    }
    // you've just been caught: everyone pulls up while one pickup is picked to take you away
    if (this.arrest) { u.siren = false; this._drive(u, dt, v, { stopDist: 1e3, direct: true }); return; }
    // chasing (or searching for) you; too far behind, or no road leads from here to you: come round again
    if ((d > 650 || u.noRoute && d > 90 && u.t > 4 || u.stuckCount >= 3 && d > 40) && !this._inView(v)) { this._relocate(u); return; }
    const known = this.seeing || w.time - w.crimes.lastSeenByPolice < 1.5;
    u.siren = true; u.lights = true;
    if (!known) {
      // drive round the streets near where you were last seen
      const lk = this.lastKnown || P;
      u.searchT = (u.searchT || 0) - dt;
      if (!u.searchGoal || dist(v, u.searchGoal) < 14 || u.searchT <= 0) { u.searchGoal = this._roadNear(lk.x + this.rng.r(-90, 90), lk.z + this.rng.r(-90, 90), 40) || lk; u.searchT = 20; }
      this._drive(u, dt, u.searchGoal, { maxSpeed: 14 });
      return;
    }
    if (P.vehicle) this._chaseCar(u, dt, d, P.vehicle); else this._chaseFoot(u, dt, d);
  }

  _chaseCar(u, dt, d, pv) {
    const v = u.v, moving = Math.abs(pv.speed) > 4;
    if (u.out.size) {
      if (moving && this._recall(u, dt, 45, 'car')) return;    // you're driving off: the officers hop back on first
      if (!moving) { u.recallT = 0; this._drive(u, dt, pv, { stopDist: 8, direct: d < 30, ram: true }); return; }   // they're coming to pull you out
    }
    u.stopT = Math.abs(pv.speed) < 1.5 ? u.stopT + dt : 0;
    // you've stopped (or been boxed in): pull up next to you and jump out
    if (u.stopT > 1.2 && u.crew.length && (d < 26 || d < 45 && u.stopT > 3 && Math.abs(v.speed) < 2)) {
      this._drive(u, dt, pv, { stopDist: 7, direct: d < 30, ram: true });
      if ((d < 13 || u.stopT > 3) && Math.abs(v.speed) < 2.5) this._deploy(u, 'car');
      return;
    }
    const direct = d < 45 && clearLine(v.x, v.z, pv.x, pv.z), lead = clamp(d / 30, .15, 1.1);
    const goal = direct ? { x: pv.x + Math.sin(pv.heading) * pv.speed * lead, z: pv.z + Math.cos(pv.heading) * pv.speed * lead } : pv;
    this._drive(u, dt, goal, { direct, boost: d > 60, ram: true });
  }

  _chaseFoot(u, dt, d) {
    const v = u.v, P = this.game.P;
    const direct = d < 45 && clearLine(v.x, v.z, P.x, P.z);
    if (u.out.size) {
      // the officers are after you: follow behind them, or pick them up and get ahead of you if you outrun them
      let lag = Infinity; for (const n of u.out) lag = Math.min(lag, dist(n, P));
      if (lag > 30 && d > 25 && this._recall(u, dt, Infinity, 'leap')) return;
      this._drive(u, dt, P, { stopDist: 14, direct, maxSpeed: 12 });
      return;
    }
    this._drive(u, dt, P, { stopDist: u.crew.length ? 9 : 12, direct });
    if (u.crew.length && Math.abs(v.speed) < 3.5 && (d < 18 || d < 70 && (u.stuckT > 1 || u.stuckCount >= 2 || u.routeDone && !direct))) this._deploy(u, 'foot');
  }

  // the officers riding in the back jump down and go after you
  _deploy(u, why) {
    if (!u.crew.length) return;
    const v = u.v, cs = Math.cos(v.heading), sn = Math.sin(v.heading), w = this.world;
    for (const c of u.crew.splice(0)) {
      c.person?.dispose(); c.person = null;
      const side = c.seat[0] > 0 ? 1 : -1, lx = side * 1.6, lz = c.seat[2];
      const r = resolveSolids(v.x + lx * cs + lz * sn, v.z - lx * sn + lz * cs, .4), n = c.npc;
      n.x = r.x; n.z = r.z; n.y = surfaceH(r.x, r.z); n.yaw = v.heading + side * Math.PI / 2;
      n.dead = false; n.inside = false; n.p = null; n.busyUntil = 0;
      n.police = { unit: u, seat: c.seat, board: false, lungeT: 0, cool: 0 };
      n.mode = 'chase'; n.modeTarget = w.player; n.modeUntil = w.time + 2; n.chaseSpeed = 8.7;
      w.crowd.npcs.set(n.id, n); w.crowd.list.push(n);
      u.out.add(n); this.officers.add(n);
    }
    const first = [...u.out][0], line = pick(why === 'car' ? SAY.car : SAY.halt);
    if (first) { first.say(line, 2.4); w.barks?.play(first, 'police', { pan: 0 }); }
    if (this.t - this.shoutT > 10) { this.shoutT = this.t; w.ui?.notify(`Police: “${line}”`, 'warn'); }
    this.soundAt('door', v.x, v.z);
  }
  // an officer climbs back on
  _board(u, n) {
    this.world.crowd._drop(n);
    n.dead = false; n.mode = null; n.modeTarget = null; n.chaseSpeed = 0;
    this.officers.delete(n); u.out.delete(n);
    const taken = new Set(u.crew.map(c => c.seat)), seat = n.police?.seat && !taken.has(n.police.seat) ? n.police.seat : BENCH.find(s => !taken.has(s));
    n.police = null;
    if (seat) u.crew.push({ npc: n, seat, person: null });
  }
  // an officer goes back to being an ordinary officer on the street
  _release(n) {
    n.police?.unit?.out.delete(n);
    n.police = null; n.mode = null; n.modeTarget = null; n.chaseSpeed = 0; n.busyUntil = 0;
    this.officers.delete(n);
  }
  // call the officers who are out back to the pickup, driving over to them if they're far; true while waiting
  _recall(u, dt, maxDist = Infinity, why = 'done') {
    const keep = this.arrest?.officer, out = [...u.out].filter(n => n !== keep && !n.dead);
    if (!out.length) { u.recallT = 0; return false; }
    if (out.some(n => dist(n, u.v) > maxDist)) return false;
    u.recallT += dt;
    if (u.recallT > 7) { for (const n of out) this._release(n); u.recallT = 0; return false; }
    let cx = 0, cz = 0; for (const n of out) { n.police.board = why; cx += n.x / out.length; cz += n.z / out.length; }
    const far = Math.hypot(cx - u.v.x, cz - u.v.z);
    this._drive(u, dt, { x: cx, z: cz }, { stopDist: far > 15 ? 6 : 1e3, direct: far < 40, maxSpeed: 10 });
    return true;
  }
  // the officers sitting in the back (3D people only when you're close enough to see them)
  _crewMeshes(u, d) {
    const show = d < 110 && !this.world.room;
    for (const c of u.crew) {
      if (show && !c.person) {
        const p = c.person = new Person(c.npc.look, { atlas: 256, cast: false }), [x, y, z, ry] = c.seat;
        p.group.position.set(x, y, z); p.group.rotation.y = ry; p.pose('sit', 0); u.v.group.add(p.group);
      } else if (!show && c.person) { c.person.dispose(); c.person = null; }
    }
  }

  // ---------- officers on foot ----------
  // where an officer running after `target` should head right now: straight at it, or, when he stops gaining
  // (a compound wall, a parked car in the way), along a short path found round it
  footTarget(n, target, dt) {
    const s = n._walk || (n._walk = { chk: 0, lastD: Infinity, path: null, pi: 0, pathT: 0 }), d = dist(n, target);
    if (d < 50) {
      s.chk += dt;
      if (s.chk > 1.2) {
        s.chk = 0;
        if (!s.path && s.lastD - d < 1) { s.path = this._walkPath(n.x, n.z, target.x, target.z); s.pi = 1; s.pathT = 5; }
        s.lastD = d;
      }
    }
    if (s.path) {
      s.pathT -= dt;
      while (s.pi < s.path.length - 1 && dist(n, s.path[s.pi]) < 1.4) s.pi++;
      if (s.pathT > 0 && s.pi < s.path.length - 1 && d > 2.5) return s.path[s.pi];
      s.path = null; s.lastD = Infinity;
    }
    return target;
  }
  // A* on a 1 m grid round walls and vehicles between two nearby points; the corners of the way, or null
  _walkPath(ax, az, bx, bz) {
    const pad = 16, x0 = Math.floor(Math.min(ax, bx) - pad), z0 = Math.floor(Math.min(az, bz) - pad);
    const W = Math.ceil(Math.max(ax, bx) + pad) - x0, H = Math.ceil(Math.max(az, bz) + pad) - z0, N = W * H;
    if (N > 9000) return null;
    const cars = this.traffic.all().concat(this.owned).filter(v => v.x > x0 - 4 && v.x < x0 + W + 4 && v.z > z0 - 4 && v.z < z0 + H + 4);
    const occ = new Int8Array(N).fill(-1);
    const free = (i, j) => {
      const k = j * W + i;
      if (occ[k] < 0) {
        const x = x0 + i + .5, z = z0 + j + .5; let b = hitsSolid(x, z, .3);
        // each vehicle as its real shape: a line along it, as wide as it is
        if (!b) for (const v of cars) { const la = v.spec.len / 2 - v.spec.wid / 2, hx = Math.sin(v.heading), hz = Math.cos(v.heading), t = clamp((x - v.x) * hx + (z - v.z) * hz, -la, la); if (Math.hypot(x - v.x - hx * t, z - v.z - hz * t) < v.spec.wid / 2 + .35) { b = true; break; } }
        occ[k] = b ? 1 : 0;
      }
      return occ[k] === 0;
    };
    const cell = (x, z) => [clamp(Math.floor(x - x0), 0, W - 1), clamp(Math.floor(z - z0), 0, H - 1)];
    const [si, sj] = cell(ax, az), [ei, ej] = cell(bx, bz), S = sj * W + si, E = ej * W + ei;
    const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), hf = [], hn = [];
    const push = (f, k) => { let i = hf.length; hf.push(f); hn.push(k); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hn[i] = hn[p]; i = p; } hf[i] = f; hn[i] = k; };
    const pop = () => { const k = hn[0], lf = hf.pop(), lk = hn.pop(); if (hf.length) { let i = 0; const L = hf.length; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && hf[c + 1] < hf[c]) c++; if (hf[c] >= lf) break; hf[i] = hf[c]; hn[i] = hn[c]; i = c; } hf[i] = lf; hn[i] = lk; } return k; };
    g[S] = 0; push(0, S);
    while (hf.length) {
      const k = pop(); if (done[k]) continue; done[k] = 1;
      if (k === E) break;
      const i = k % W, j = (k - i) / W;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj, nk = nj * W + ni;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H || done[nk]) continue;
        if (nk !== E && !free(ni, nj)) continue;
        if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;   // no cutting corners
        const ng = g[k] + (di && dj ? 1.414 : 1);
        if (ng < g[nk]) { g[nk] = ng; from[nk] = k; push(ng + Math.hypot(ni - ei, nj - ej), nk); }
      }
    }
    if (!done[E]) return null;
    const pts = []; for (let k = E; k !== -1; k = from[k]) { const i = k % W; pts.push({ x: x0 + i + .5, z: z0 + (k - i) / W + .5 }); }
    pts.reverse();
    // keep only the corners: drop points the way runs straight past (checked against walls and vehicles alike)
    const lineFree = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .5); for (let k = 1; k < n; k++) { const [i, j] = cell(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n); if (j * W + i !== E && !free(i, j)) return false; } return true; };
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) if (!lineFree(out[out.length - 1], pts[i + 1])) out.push(pts[i]);
    out.push(pts[pts.length - 1]);
    return out;
  }
  _foot(dt, stars) {
    const w = this.world, P = this.game.P, pl = w.player, pv = P.vehicle;
    for (const n of [...this.officers]) {
      if (n.dead) { this.officers.delete(n); n.police?.unit?.out.delete(n); continue; }
      const pol = n.police; if (!pol) { this.officers.delete(n); continue; }
      if (this.arrest && n === this.arrest.officer) continue;          // he's holding you
      const u = pol.unit && this.units.includes(pol.unit) ? pol.unit : null;
      n.modeUntil = w.time + 2;
      if (stars && (pol.board === 'car' && !(pv && Math.abs(pv.speed) > 4) || pol.board === 'leap' && dist(n, P) < 15)) pol.board = false;   // you stopped again, or came back: after you
      if (pol.board) {
        if (!u) { this._release(n); continue; }
        n.mode = 'chase'; n.modeTarget = u.v; n.chaseSpeed = stars ? 7.5 : 2.6;
        if (dist(n, u.v) < 3.4 && Math.abs(u.v.speed) < 3) this._board(u, n);
        continue;
      }
      if (!stars) { if (u) pol.board = 'done'; else this._release(n); continue; }
      const known = this.seeing || w.time - w.crimes.lastSeenByPolice < 2, target = known ? pv || pl : this.lastKnown || pl, d = dist(n, target);
      n.mode = 'chase'; n.modeTarget = this.footTarget(n, known ? target : { x: target.x, z: target.z }, dt);
      // they run, put on a burst when close, and make a grab from a couple of metres
      pol.cool -= dt;
      if (pol.lungeT > 0) { pol.lungeT -= dt; n.chaseSpeed = 13; }
      else if (known && !pv && d < 2.8 && pol.cool <= 0) { pol.lungeT = .3; pol.cool = 2.5; n.chaseSpeed = 13; }
      else n.chaseSpeed = d < 6 ? 9.8 : 8.7;
      if (!known && d < 3) { n.mode = null; n.chaseSpeed = 0; }        // where you were last seen: look around
      if (known && !w.room && (pv ? d < pv.spec.rad + 1.5 && Math.abs(pv.speed) < 2.5 : d < 1.3)) { this.startArrest(n); return; }
      if (known && d < 25 && Math.random() < dt * .2) n.say(pick(pv ? SAY.car : SAY.halt), 1.8);
    }
  }

  // ---------- bumps ----------
  // a pickup against the other vehicles: each one is a capsule (a line along the car, as wide as the car), so a
  // pickup can squeeze past a parked car that a round shape would hit
  _collide(u) {
    const v = u.v, pv = this.game.P.vehicle, la = v.spec.len / 2 - v.spec.wid / 2, hx = Math.sin(v.heading), hz = Math.cos(v.heading);
    for (const o of this._around(v, 11)) {
      const lb = o.spec.len / 2 - o.spec.wid / 2, ox = Math.sin(o.heading), oz = Math.cos(o.heading);
      const [dx, dz] = segSeg(v.x - hx * la, v.z - hz * la, 2 * hx * la, 2 * hz * la, o.x - ox * lb, o.z - oz * lb, 2 * ox * lb, 2 * oz * lb);
      const d = Math.hypot(dx, dz), m = (v.spec.wid + o.spec.wid) / 2 + .05;
      if (d >= m) continue;
      const nx = d > 1e-4 ? dx / d : -hx, nz = d > 1e-4 ? dz / d : -hz;
      v.x += nx * (m - d); v.z += nz * (m - d);
      if (-(nx * hx + nz * hz) > .5 && v.speed > 0) v.speed *= .6;      // ran into something in front
      if (o === pv && !this.arrest) this._hit(u, pv, -nx, -nz);
    }
  }
  // a pickup drives into you: you're knocked sideways and slowed (harder from 3 stars up). You drive into one: a star.
  _hit(u, pv, nx, nz) {
    if (u.hitCD > 0) return;
    const v = u.v, w = this.world, hx = Math.sin(v.heading), hz = Math.cos(v.heading), px = Math.sin(pv.heading), pz = Math.cos(pv.heading);
    const theirs = v.speed * (nx * hx + nz * hz), mine = -pv.speed * (nx * px + nz * pz);
    if (theirs + mine < 2.5) return;
    u.hitCD = 1;
    this.game.cam.shake = Math.min(.6, (theirs + mine) / 25); this.soundAt('crash', v.x, v.z);
    if (theirs >= mine) {
      const side = Math.sign(hx * nz - hz * nx) || 1, k = clamp((theirs + mine) / 14, .1, 1) * (w.crimes.wantedStars >= 3 ? 1 : .6);
      pv.speed *= 1 - .45 * k; pv.heading += side * .4 * k;
    } else w.crimes.raise(.6, 'ramming a police pickup');
  }
  // the pickups don't drive over you on foot
  _shove() {
    const P = this.game.P;
    for (const v of this.cars) {
      const la = v.spec.len / 2 - v.spec.wid / 2, hx = Math.sin(v.heading), hz = Math.cos(v.heading);
      const t = clamp((P.x - v.x) * hx + (P.z - v.z) * hz, -la, la), cx = v.x + hx * t, cz = v.z + hz * t;
      const dx = P.x - cx, dz = P.z - cz, d = Math.hypot(dx, dz), m = v.spec.wid / 2 + .45;
      if (d < m && d > .01) { const r = resolveSolids(cx + dx / d * m, cz + dz / d * m, .35); P.x = r.x; P.z = r.z; }
    }
  }

  // ---------- driving ----------
  _around(v, r) {
    const out = [], near = o => o !== v && Math.abs(o.x - v.x) < r && Math.abs(o.z - v.z) < r;
    for (const o of this.traffic.list) if (near(o)) out.push(o);
    for (const o of this.traffic.parked.values()) if (near(o)) out.push(o);
    for (const o of this.owned) if (near(o)) out.push(o);
    for (const o of this.cars) if (near(o)) out.push(o);
    const pv = this.game.P.vehicle; if (pv && near(pv) && !out.includes(pv)) out.push(pv);
    return out;
  }
  // the nearest vehicle in the pickup's path: how far ahead, and how far to the side (+ = right)
  _blocker(v, ignore) {
    const sx = Math.sin(v.heading), sz = Math.cos(v.heading); let best = null;
    for (const o of this._around(v, 18)) {
      if (o === ignore) continue;
      const ax = o.x - v.x, az = o.z - v.z, fw = ax * sx + az * sz, lat = ax * sz - az * sx;
      if (fw > 0 && fw < 16 && Math.abs(lat) < (v.spec.wid + o.spec.wid) / 2 + .4 && (!best || fw < best.fw)) best = { o, fw, lat };
    }
    return best;
  }
  // lights on: drivers ahead pull over and stop until the pickup has passed
  _clearWay(v) {
    const sx = Math.sin(v.heading), sz = Math.cos(v.heading);
    for (const o of this.traffic.list) {
      const ax = o.x - v.x, az = o.z - v.z; if (Math.abs(ax) > 45 || Math.abs(az) > 45) continue;
      const fw = ax * sx + az * sz, lt = Math.abs(ax * sz - az * sx);
      if (fw > -4 && fw < 42 && lt < 7) { o.yieldT = 1.6; o.pull = Math.max(o.pull || 0, 1.7); }
    }
  }
  // steer towards a point along the route, looking further ahead the faster the pickup goes
  _follow(u, lane) {
    const R = u.route, g = this.graph, v = u.v;
    while (u.ri < R.length - 1) {
      const n = R[u.ri], m = R[u.ri + 1], dx = g.x[n] - v.x, dz = g.z[n] - v.z;
      if (dx * dx + dz * dz < 36 || dx * (g.x[m] - g.x[n]) + dz * (g.z[m] - g.z[n]) < 0) u.ri++; else break;
    }
    let i = u.ri, ax = g.x[R[i]], az = g.z[R[i]], acc = Math.hypot(ax - v.x, az - v.z);
    const L = clamp(Math.abs(v.speed) * .8, 7, 26);
    while (acc < L && i < R.length - 1) { const bx = g.x[R[i + 1]], bz = g.z[R[i + 1]]; acc += Math.hypot(bx - ax, bz - az); ax = bx; az = bz; i++; }
    if (lane && i > 0) { const tx = ax - g.x[R[i - 1]], tz = az - g.z[R[i - 1]], l = Math.hypot(tx, tz) || 1; ax -= tz / l * 2; az += tx / l * 2; }   // keep to the side, like the other traffic
    return { x: ax, z: az };
  }
  // drive a pickup towards `goal`, along the roads (an A* route, re-planned as you move) or straight at it
  _drive(u, dt, goal, o = {}) {
    const v = u.v, gr = this.graph, dGoal = dist(v, goal);
    let tx = goal.x, tz = goal.z, endStop = -1;
    u.routeDone = false;
    if (!o.direct) {
      u.replanT -= dt;
      if (o.keep) { if (!u.route && u.replanT <= 0) { u.route = gr.route(gr.node(v.x, v.z), gr.node(goal.x, goal.z), o.maxExp || 30000); u.ri = 0; u.replanT = 3; } }
      else {
        const gn = gr.node(goal.x, goal.z); if (gn >= 0) u.lastGoalNode = gn;
        const want = gn >= 0 ? gn : u.lastGoalNode;
        if (want >= 0 && u.replanT <= 0 && (!u.route || want !== u.goalNode)) { u.route = gr.route(gr.node(v.x, v.z), want); u.ri = 0; u.goalNode = want; u.replanT = 1.2; u.noRoute = !u.route; }
      }
      if (u.route) {
        const p = this._follow(u, o.lane); tx = p.x; tz = p.z;
        u.routeDone = u.ri >= u.route.length - 1;
        // end of the road: on to the goal off-road if nothing is in the way, otherwise pull up here
        if (u.routeDone) { if (dGoal < 60 && clearLine(v.x, v.z, goal.x, goal.z)) { tx = goal.x; tz = goal.z; } else endStop = dist(v, p); }
      }
    }
    const err = angD(v.heading, Math.atan2(tx - v.x, tz - v.z)), ae = Math.abs(err);
    let target = o.maxSpeed ?? v.spec.max;
    if (ae > .3) target = Math.min(target, lerp(24, 6, clamp((ae - .3) / 1.2, 0, 1)));      // slow for bends
    if (o.stopDist !== undefined) target = Math.min(target, Math.max(0, (dGoal - o.stopDist) * 1.2));
    if (endStop >= 0) target = Math.min(target, Math.max(0, endStop - 2) * 1.2);
    // something slow in the way: ease off and steer past it on the side with more room
    const blk = this._blocker(v, o.ram ? this.game.P.vehicle : null);
    let err2 = err;
    if (blk) {
      const need = (v.spec.wid + blk.o.spec.wid) / 2 + .7 - Math.abs(blk.lat);
      if (need > 0) { const side = blk.lat >= 0 ? -1 : 1, lx = Math.cos(v.heading), lz = -Math.sin(v.heading); err2 = angD(v.heading, Math.atan2(tx + lx * side * need * 1.4 - v.x, tz + lz * side * need * 1.4 - v.z)); }
      target = Math.min(target, Math.max(5, Math.abs(blk.o.speed || 0) + 4, (blk.fw - 4) * 1.2));
    }
    let x = clamp(-err2 * 2.6, -1, 1), y = clamp((target - v.speed) * .45, -1, 1), brake = v.speed > target + 7;
    // the way on is behind: back round in a three-point turn instead of driving into the kerb
    if (ae > 1.8 && v.speed < 4 && dGoal > 10 && target > 2.5 && !(u.revT > 0) && this.t > (u.noTurn || 0)) u.turnT = Math.max(u.turnT || 0, 1.4);
    if (u.turnT > 0) { u.turnT -= dt; if (ae < .9) u.turnT = 0; else { y = -.8; x = clamp(err * 2.6, -1, 1); brake = v.speed > 1; } }
    // stuck against something: back up for a second steering the other way, then try again
    if (u.turnT > 0) { if (Math.abs(v.speed) < .4) u.stuckT += dt; if (u.stuckT > 1.3) { u.turnT = 0; u.stuckT = 0; u.noTurn = this.t + 2.5; } }   // can't back up: turn forwards instead
    else if (u.revT > 0) { u.revT -= dt; y = -1; x = -x; brake = false; }
    else if (target > 2.5 && Math.abs(v.speed) < 1) { u.stuckT += dt; if (u.stuckT > 1.3) { u.revT = 1.1; u.stuckT = 0; if (!o.keep) u.route = null; u.stuckCount = this.t - (u.lastRev ?? -99) < 8 ? (u.stuckCount || 0) + 1 : 1; u.lastRev = this.t; } }
    else u.stuckT = Math.max(0, u.stuckT - dt * 2);
    drive(v, { x, y, brake, boost: !!o.boost }, dt, this.ctx);
    this._collide(u); v.group.position.x = v.x; v.group.position.z = v.z;
    if (u.lights) this._clearWay(v);
  }

  // ---------- sound ----------
  // one siren voice: a slow wail from far off, the fast yelp when a pickup is close; louder the nearer it is
  _siren() {
    const s = this.game.sound; if (!s.ac || s.ac.state !== 'running') return;
    const C = this.game.r.camera.position; let g = 0, near = 1e9;
    for (const u of this.units) { if (!u.siren) continue; const d = dist(u.v, C); near = Math.min(near, d); g = Math.max(g, clamp(1 - d / 300, 0, 1)); }
    if (!this.sir) {
      if (g <= 0) return;
      const ac = s.ac, o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), gn = ac.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; f.type = 'bandpass'; f.Q.value = .9; gn.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(gn).connect(s.master); o.start(); o2.start();
      this.sir = { o, o2, f, gn };
    }
    const t = s.ac.currentTime, fr = near < 50 ? 820 + 560 * Math.abs((t * 3.4) % 2 - 1) : 760 + 560 * (.5 - .5 * Math.cos(t * Math.PI * 2 / 2.8));
    this.sir.o.frequency.setTargetAtTime(fr, t, .015); this.sir.o2.frequency.setTargetAtTime(fr * .5, t, .015); this.sir.f.frequency.setTargetAtTime(fr * 1.4, t, .03);
    this.sir.gn.gain.setTargetAtTime(g * g * .09, t, .12);
  }

  // ======================================================================
  // the arrest
  startArrest(officer) {
    const G = this.game, w = this.world, P = G.P, cr = w.crimes;
    if (this.arrest || w.jail || !G.playing) return;
    const stars = Math.max(1, cr.wantedStars);
    if (w.room) { if (w.room.b.kind === 'police') cr.jail(w.room.b, stars); return; }      // handing yourself in at the front desk
    G.ui.hideDialog?.();
    if (G.transport?.active) G.transport.cancel();
    if (G.autopilot?.active) G.cancelAutopilot();
    if (G.job) G.jobs.cancel();
    if (P.vehicle) this._pullOut();
    cr.playerWanted = 0; cr._releaseChasers();
    officer.mode = null; officer.modeTarget = null; officer.chaseSpeed = 0; officer.busyUntil = w.time + 1e6;
    officer.say(pick(SAY.arrest), 3);
    this.arrest = { phase: 'busted', t: 0, officer, stars, station: this._station(P.x, P.z), unit: null, pick: null };
    this._show('#busted', true);
    this.soundAt('door', P.x, P.z);
  }
  // you're dragged out of your vehicle (it stays where it stopped)
  _pullOut() {
    const G = this.game, P = G.P, v = P.vehicle, p = P.person;
    v.speed = 0; G.scene.add(p.group); p.group.scale.setScalar(G.you.height || 1);
    const sx = Math.cos(v.heading), sz = -Math.sin(v.heading), off = v.spec.wid / 2 + .8;
    let x = v.x + sx * off, z = v.z + sz * off; if (hitsSolid(x, z, .4)) { x = v.x - sx * off; z = v.z - sz * off; }
    const r = resolveSolids(x, z, .4); P.x = r.x; P.z = r.z; P.y = surfaceH(P.x, P.z); P.heading = v.heading; P.vehicle = null;
    this.world.radio?.setOutput(false);
  }
  // the nearest police station the pickup can drive to
  _station(x, z) {
    const mine = this._myComp(); let best = null, bd = Infinity;
    for (const e of this.world.enterables || []) {
      if (e.kind !== 'police') continue;
      const n = this.graph.node(e.door.x, e.door.z); if (n < 0) continue;
      const d = Math.hypot(e.door.x - x, e.door.z - z) + (this.graph.comp[n] === mine ? 0 : 1e6);   // one the pickup can drive to first
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // a pickup to take you away: the nearest one about, or a fresh one from round the corner
  _callRide(a) {
    const P = this.game.P, q = nearestRoad(P.x, P.z, onRoad);
    a.pick = q && q.d < 40 ? roadPoint(q) : { x: P.x, z: P.z };
    let best = null, bd = 170;
    for (const u of this.units) { const d = dist(u.v, P); if (d < bd) { bd = d; best = u; } }
    if (!best) best = this._spawn(this._spawnPoint(a.pick.x, a.pick.z, 45, 95) || this._roadNear(a.pick.x, a.pick.z, 60));
    for (const u of this.units) if (u !== best) this._leave(u);
    if (!best) return false;
    Object.assign(best, { state: 'pickup', siren: false, lights: true, route: null, arrived: false, recallT: 0 });
    a.unit = best;
    return true;
  }

  // while you're under arrest this runs instead of your own walking and driving
  updatePlayer(dt) {
    const a = this.arrest, P = this.game.P, p = P.person, o = a.officer;
    a.t += dt;
    const stand = () => { p.pose('cuffed', dt); p.group.position.set(P.x, P.y, P.z); p.group.rotation.y = P.heading; };
    const hold = (back = .75) => { if (!o || o.dead) return; o.x = P.x - Math.sin(P.heading) * back; o.z = P.z - Math.cos(P.heading) * back; o.yaw = P.heading; o.mode = null; o.speed = 0; };
    switch (a.phase) {
      case 'busted':                                       // BUSTED, hands cuffed behind your back
        stand(); hold();
        if (a.t > 2.3) {
          this._show('#busted', false); a.phase = 'wait'; a.t = 0;
          if (!a.station || !this._callRide(a)) { a.phase = 'gone'; this._fade(true); setTimeout(() => this._toCell(a), 480); }   // no pickup can get here: straight to the cell
        }
        break;
      case 'gone': stand(); break;
      case 'wait': {                                       // the pickup comes to collect you
        stand(); hold();
        const v = a.unit.v, there = (dist(v, a.pick) < 9 || dist(v, P) < 12) && Math.abs(v.speed) < 1.2;
        if (there || a.t > 18) {
          if (!there) { const q = nearestRoad(a.pick.x, a.pick.z, onRoad); v.x = a.pick.x; v.z = a.pick.z; if (q) v.heading = Math.atan2(q.tx, q.tz); v.speed = 0; v.place(0); }
          a.unit.state = 'parked'; a.phase = 'escort'; a.t = 0;
        }
        break;
      }
      case 'escort': {                                     // walked to the back of the pickup and put in
        const v = a.unit.v, back = { x: v.x - Math.sin(v.heading) * 3.3, z: v.z - Math.cos(v.heading) * 3.3 };
        if (this._walkTo(dt, a, back, 2.4) || a.t > 10) { this._loadUp(a); a.phase = 'ride'; a.t = 0; a.path = undefined; a.pathTried = false; }
        else hold(.85);
        break;
      }
      case 'ride': {                                       // the ride to the station (the pickup is driven by _transport)
        const v = a.unit.v; P.x = v.x; P.z = v.z; P.y = v.y; P.heading = v.heading; p.pose('cuffsit', dt);
        const left = dist(v, a.stop) / 1000;
        this._bar(`Under arrest · going to ${a.where} · ${left < .1 ? 'arriving' : left.toFixed(1) + ' km'}`, true);
        if (a.unit.arrived) { this._unload(a); a.phase = 'walkin'; a.t = 0; a.path = undefined; a.pathTried = false; }
        else if (a.t > a.skipAt) this.skip();
        break;
      }
      case 'walkin': {                                     // from the pickup to the station door, then into the cell
        const done = this._walkTo(dt, a, a.station.door, 2);
        if (!done) hold(.85);
        if ((done || a.t > 9) && !a.fading) { a.fading = true; this._fade(true); setTimeout(() => this._toCell(a), 480); }
        break;
      }
    }
  }
  // walked (cuffed) to `goal`, round walls when the straight way is blocked
  _walkTo(dt, a, goal, speed) {
    const P = this.game.P;
    if (a.path === undefined || a.path === null && !a.pathTried) { a.pathTried = true; a.path = this._walkPath(P.x, P.z, goal.x, goal.z); a.pi = 1; }
    if (a.path) { while (a.pi < a.path.length - 1 && dist(P, a.path[a.pi]) < .9) a.pi++; if (a.pi < a.path.length - 1) { this._walk(dt, a.path[a.pi], speed); return false; } }
    return this._walk(dt, goal, speed);
  }
  _walk(dt, tg, speed) {
    const P = this.game.P, p = P.person, dx = tg.x - P.x, dz = tg.z - P.z, d = Math.hypot(dx, dz);
    if (d < .7) { p.pose('cuffed', dt); p.group.position.set(P.x, P.y, P.z); return true; }
    const s = Math.min(d, speed * dt), r = resolveSolids(P.x + dx / d * s, P.z + dz / d * s, .3);
    P.heading += angD(P.heading, Math.atan2(dx, dz)) * clamp(dt * 8, 0, 1);
    P.x = r.x; P.z = r.z; P.y = surfaceH(P.x, P.z);
    p.pose('cuffwalk', dt, speed); p.group.position.set(P.x, P.y, P.z); p.group.rotation.y = P.heading;
    return false;
  }
  // into the back of the pickup, and off to the station
  _loadUp(a) {
    const P = this.game.P, u = a.unit, v = u.v, p = P.person, o = a.officer, [x, y, z, ry] = FLOOR;
    v.group.add(p.group); p.group.position.set(x, y, z); p.group.rotation.set(0, ry, 0); p.pose('cuffsit', 0);
    P.vehicle = v; this.game.cam.off = 0;
    if (o && !o.dead) { if (o.police?.unit === u) this._board(u, o); else if (o.police?.unit && this.units.includes(o.police.unit)) { o.police.board = 'done'; o.busyUntil = 0; } else this._release(o); }
    a.officer = null;
    this.soundAt('door', v.x, v.z);
    const st = a.station, q = nearestRoad(st.door.x, st.door.z, onRoad);
    a.stop = q ? roadPoint(q) : { x: st.door.x, z: st.door.z };
    a.where = `the police station at ${nearestHood(st.door.x, st.door.z).place?.name || 'the station'}`;
    Object.assign(u, { state: 'transport', lights: true, siren: false, arrived: false, ri: 0, replanT: 3 });
    u.route = this.graph.route(this.graph.node(v.x, v.z), this.graph.node(a.stop.x, a.stop.z), 150000);
    const km = (u.route ? this.graph.length(u.route) : dist(v, a.stop) * 1.4) / 1000;
    a.skipAt = !u.route ? 6 : km > 1.5 ? 10 : 25;       // long rides fast-forward on their own
    a.best = dist(v, a.stop); a.stuck = 0;
  }
  _transport(u, dt) {
    const a = this.arrest; if (!a || a.unit !== u) { this._leave(u); return; }
    if (u.arrived) { u.v.speed = 0; u.v.place(dt); return; }
    const d = dist(u.v, a.stop);
    if (d < 9 && Math.abs(u.v.speed) < 1.2) { u.arrived = true; return; }
    // stuck in traffic for a while: skip ahead to the station
    if (d < a.best - 3) { a.best = d; a.stuck = 0; } else if ((a.stuck += dt) > 5) this.skip();
    this._drive(u, dt, a.stop, { keep: true, lane: true, maxSpeed: 17, stopDist: 4, maxExp: 150000 });
  }
  _pickup(u, dt) {
    const a = this.arrest; if (!a || a.unit !== u) { this._leave(u); return; }
    if (this._recall(u, dt)) return;                   // its other officers get back on first
    if (dist(u.v, this.game.P) < 12) { this._drive(u, dt, u.v, { stopDist: 1e3, direct: true }); return; }   // close enough: wait for you there
    this._drive(u, dt, a.pick, { stopDist: 3, direct: dist(u.v, a.pick) < 25, maxSpeed: 16 });
  }
  // skip the rest of the ride: fade out, arrive at the station, fade in
  skip() {
    const a = this.arrest; if (!a || a.phase !== 'ride' || a.skipping) return;
    a.skipping = true; this._fade(true);
    setTimeout(() => {
      if (this.arrest !== a) return;
      const G = this.game, P = G.P, v = a.unit.v, q = nearestRoad(a.stop.x, a.stop.z, onRoad);
      v.x = a.stop.x; v.z = a.stop.z; if (q) v.heading = Math.atan2(q.tx, q.tz); v.speed = 0; v.place(0);
      P.x = v.x; P.z = v.z; P.y = v.y; P.heading = v.heading;
      G.refreshWorld?.();
      a.unit.arrived = true;
      setTimeout(() => this._fade(false), 150);
    }, 480);
  }
  // at the station: you're taken off the pickup and an officer walks you to the door
  _unload(a) {
    const G = this.game, P = G.P, u = a.unit, v = u.v, p = P.person, w = this.world;
    G.scene.add(p.group); p.group.rotation.set(0, 0, 0); p.group.scale.setScalar(G.you.height || 1);
    const r = resolveSolids(v.x - Math.sin(v.heading) * 3.3, v.z - Math.cos(v.heading) * 3.3, .4);
    P.x = r.x; P.z = r.z; P.y = surfaceH(P.x, P.z); P.vehicle = null;
    P.heading = Math.atan2(a.station.door.x - P.x, a.station.door.z - P.z);
    const c = u.crew.shift();
    if (c) {
      c.person?.dispose();
      const n = c.npc; n.x = P.x - Math.sin(P.heading) * .85; n.z = P.z - Math.cos(P.heading) * .85; n.y = P.y;
      n.dead = false; n.p = null; n.mode = null; n.busyUntil = w.time + 1e6;
      n.police = { unit: u, seat: c.seat, board: false, lungeT: 0, cool: 0 };
      w.crowd.npcs.set(n.id, n); w.crowd.list.push(n); u.out.add(n); this.officers.add(n);
      a.officer = n;
    }
    this._bar(null); this.soundAt('door', v.x, v.z);
  }
  // into the holding cell (bail and the sentence are in crimes.js)
  _toCell(a) {
    if (this.arrest !== a) return;
    const P = this.game.P, u = a.unit, o = a.officer;
    if (o && !o.dead) { if (u && this.units.includes(u) && o.police) { o.police.board = 'done'; o.busyUntil = 0; } else this._release(o); }
    if (P.vehicle && this.cars.includes(P.vehicle)) { this.game.scene.add(P.person.group); P.person.group.rotation.set(0, 0, 0); P.vehicle = null; }
    this.arrest = null; this._bar(null); this._show('#busted', false);
    P.person.pose('idle', 0);
    if (u && this.units.includes(u)) this._leave(u);
    this.world.crimes.jail(a.station, a.stars);
    setTimeout(() => this._fade(false), 150);
  }

  // ---------- screen ----------
  _show(sel, on) { $(sel)?.classList.toggle('on', on); }
  _fade(on) { this._show('#fade', on); }
  _bar(text, canSkip) {
    const el = $('#arrestBar'); if (!el) return;
    if (!text) { el.classList.remove('on'); return; }
    el.classList.add('on'); el.querySelector('span').textContent = text; el.querySelector('button').style.display = canSkip ? '' : 'none';
  }
  // what E (or the action button) does while you're under arrest
  context() { return this.arrest?.phase === 'ride' && !this.arrest.skipping ? { kind: 'skip', short: 'Skip', text: 'skip the ride to the police station' } : null; }
  // dots for the minimap: pickups flashing red/blue, officers in blue, the station you're being taken to
  radar() {
    const out = [], blink = Math.floor(this.t * 4) % 2;
    for (const u of this.units) out.push({ x: u.v.x, z: u.v.z, r: 7, c: u.lights && blink ? '#ff3b3b' : '#4f7dff' });
    for (const n of this.officers) if (!n.dead) out.push({ x: n.x, z: n.z, r: 4.5, c: '#4f7dff' });
    for (const n of this.world.crimes.chasers) if (!n.dead) out.push({ x: n.x, z: n.z, r: 4.5, c: '#4f7dff' });
    const a = this.arrest; if (a?.station && a.phase === 'ride') out.push({ x: a.station.door.x, z: a.station.door.z, r: 12, c: '#ffd23f', ring: true });
    return out;
  }
  // back to the start screen: no police, no arrest
  reset() {
    const P = this.game.P;
    if (this.arrest) { if (P.vehicle && this.cars.includes(P.vehicle)) { this.game.scene.add(P.person.group); P.person.group.rotation.set(0, 0, 0); P.vehicle = null; } this.arrest = null; }
    for (const u of [...this.units]) this._remove(u);
    for (const n of [...this.officers]) this._release(n);
    this._show('#busted', false); this._bar(null); this._fade(false);
    if (this.sir) this.sir.gn.gain.value = 0;
  }
}
