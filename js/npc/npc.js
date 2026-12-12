// One townsperson's mind: needs (hunger, tiredness, company), personality, memory, what they can see,
// and a simple daily routine — work, eat at a stall, chat, go home to sleep, shelter from rain, wander.
import { Memory, Relationships, EVENT } from './memory.js';
import { Perception } from './perception.js';
import { navgraph } from './navgraph.js?v=3';
import { resolveSolids } from '../buildings.js?v=3';
import { adjustStep } from './separation.js';

const TAU = Math.PI * 2;
let NEXT_ID = 1;

function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
const INDOOR_WORK = new Set(['office', 'bank', 'clinic', 'school', 'police', 'mosque', 'church', 'shop', 'bar']);

function resolveVehicles(world, x, z, radius) {
  const vehicles = world.vehicles?.all?.() || [];
  let hit = false;
  for (const v of vehicles) {
    const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz), pad = (v.spec?.rad || 1.6) + radius;
    if (d >= pad || d < .001) continue;
    hit = true; const push = pad - d; x += dx / d * push; z += dz / d * push;
  }
  return { x, z, hit };
}

export class NPC {
  constructor(world, opts = {}) {
    this.id = opts.id ?? `npc_${NEXT_ID++}`;
    this.world = world;
    this.x = opts.x ?? 0;
    this.z = opts.z ?? 0;
    this.y = 0;
    this.yaw = opts.yaw ?? Math.random() * TAU;
    this.vy = 0;
    this.name = opts.name ?? 'Bystander';
    this.home = opts.home ?? null;
    this.job = opts.job ?? null;

    const r = Math.random;
    this.traits = {
      sociability: 0.1 + r() * 0.8,
      punctuality: 0.4 + r() * 0.6,
      energy:      0.5 + r() * 0.5,
      curiosity:   0.1 + r() * 0.7,
      extroverted: r(),
    };

    this.needs = {
      hunger: r() * 0.4, tired: r() * 0.3, social: r() * 0.4, fun: r() * 0.5, safety: 0,
    };

    this.memory = new Memory(60);
    this.relationships = new Relationships();
    this.perception = new Perception({
      visionRange:  18 + r() * 10,
      visionFov:    Math.PI * (0.75 + r() * 0.3),
      hearingRange: 10 + r() * 8,
    });

    this.currentActivity = null;
    this._activityTarget = null;
    this.path = null;
    this.pathIdx = 0;
    this.stuckTime = 0;
    this.walkSpeed = (1.5 + r() * 0.6) * (0.85 + this.traits.energy * 0.3);
    this.running = false;
    this.stepAcc = 0;
    this.lookTarget = 0;
    this.headYaw = 0;
    this.fidgetTimer = 1 + r() * 3;
    this.fidgetType = null;
    this.fidgetTime = 0;
    this.nextDecision = 0;
    this._perceptionTimer = 0;
    this._neighbors = [];
    this.speaking = null;
    this.lastSeenByPlayer = -Infinity;
    this.born = world.time || 0;
    this._hash = Math.random();
    // added for the game: how fast they moved this frame (for the walk animation), conversations,
    // running away or chasing (crimes), being indoors for the night
    this.speed = 0;
    this.busyUntil = 0;
    this.mode = null;
    this.modeTarget = null;
    this.inside = false;
  }

  decide(env) {
    const hour = env.hour ?? 12;
    const night = hour < 6 || hour >= 20;
    const raining = (env.weather?.rain ?? 0) > 0.3;
    const opts = [];
    if (this.needs.hunger > 0.2 && hour >= 6 && hour < 22) {
      const lunch = hour >= 12 && hour < 14 ? 1.6 : 1;
      const dinner = hour >= 18 && hour < 20 ? 1.4 : 1;
      opts.push({ act: 'eat', u: this.needs.hunger * 1.1 * lunch * dinner });
    }
    if (this.needs.tired > 0.55 || (night && this.traits.extroverted < 0.5)) {
      opts.push({ act: 'sleep', u: this.needs.tired * 1.5 + (night ? 1.2 : 0) });
    }
    const [h0, h1] = this.occupation?.hours || [7, 19];
    const onShift = h0 < h1 ? hour >= h0 && hour < h1 : hour >= h0 || hour < h1;
    if (this.job && onShift) {
      opts.push({ act: 'work', u: 0.6 + this.traits.punctuality * 0.4 - this.needs.tired * 0.3 });
    }
    if (this.needs.social > 0.3) {
      const evening = hour >= 17 && hour < 22 ? 1.4 : 1;
      opts.push({ act: 'social', u: this.needs.social * this.traits.sociability * evening });
    }
    if (raining && !this.job) opts.push({ act: 'shelter', u: 1.5 });
    if (this.traits.curiosity > 0.5) opts.push({ act: 'wander', u: this.traits.curiosity * 0.4 });
    // people without a fixed workplace (okada riders, hawkers, students between classes...) are out and about by day
    if (!this.job && hour >= 7 && hour < 20) opts.push({ act: 'wander', u: 0.45 + this.traits.curiosity * 0.3 + this.traits.energy * 0.15 });
    opts.push({ act: 'idle', u: 0.15 });
    for (const o of opts) o.u += (Math.random() - 0.5) * 0.25;
    opts.sort((a, b) => b.u - a.u);
    return opts[0].act;
  }

  _chooseTarget(act, env) {
    if (act === 'work' && this.job) return { x: this.job.x, z: this.job.z };
    if (act === 'sleep' || act === 'shelter') return this.home ? { x: this.home.x, z: this.home.z } : this._nearest('door', 60);
    if (act === 'eat') return this._nearest('stall', 80) || (this.home ? { x: this.home.x, z: this.home.z } : null);
    if (act === 'social') return this._nearest('stall', 100) || this._nearest('music', 80);
    return null;
  }

  _nearest(kind, maxDist) {
    let best = null, bd = Infinity;
    for (const id of navgraph.nearby(this.x, this.z, maxDist)) {
      const n = navgraph.nodes[id];
      if (n.kind !== kind) continue;
      const d = (n.x - this.x) ** 2 + (n.z - this.z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  _startActivity(act, env) {
    this._activityTarget = this._chooseTarget(act, env);
    this.path = null;
    this.pathIdx = 0;
    if (this._activityTarget) {
      const p = navgraph.findPath(this.x, this.z, this._activityTarget.x, this._activityTarget.z);
      if (p && p.length > 1) this.path = p;
    } else if (act === 'wander') {
      // a walk along the pavements to somewhere down the street or round the corner
      const n = navgraph.randomNode(this.x, this.z, 25, 110, ['road', 'stall', 'music']);
      const ang = Math.random() * TAU, dist = 8 + Math.random() * 25;
      const tx = n ? n.x : this.x + Math.cos(ang) * dist, tz = n ? n.z : this.z + Math.sin(ang) * dist;
      const p = navgraph.findPath(this.x, this.z, tx, tz);
      if (p && p.length > 1) { this.path = p; this._activityTarget = { x: tx, z: tz }; }
    }
  }

  update(dt, env) {
    this.needs.hunger  = Math.min(1, this.needs.hunger  + dt * 0.00003 * (1 + this.traits.energy));
    this.needs.tired   = Math.min(1, this.needs.tired   + dt * 0.000025);
    this.needs.social  = Math.min(1, this.needs.social  + dt * 0.00002);
    this.needs.fun     = Math.min(1, this.needs.fun     + dt * 0.000015);
    this.needs.safety  = Math.max(0, this.needs.safety  - dt * 0.001);

    if (this.mode) { this._modeMove(dt, env); this._afterMove(dt, env); return; }

    if (env.time > this.nextDecision && env.time > this.busyUntil) {
      const next = this.decide(env);
      if (next !== this.currentActivity) {
        this.currentActivity = next;
        this._startActivity(next, env);
      }
      this.nextDecision = env.time + 1.5 + Math.random() * 4;
    }

    if (env.time > this.busyUntil) this._moveAlongPath(dt, env); else { this.speed = 0; this.running = false; }
    this._afterMove(dt, env);
  }

  _afterMove(dt, env) {
    this._perceptionTimer += dt;
    if (this._perceptionTimer > 0.2) {
      this._perceptionTimer = 0;
      this._perceive(env);
    }

    this.fidgetTimer -= dt;
    if (this.fidgetTimer <= 0) {
      this.fidgetTimer = 2 + Math.random() * 5;
      this.fidgetType = ['look', 'shift', 'scratch', 'stretch'][Math.floor(Math.random() * 4)];
      this.fidgetTime = 0;
    }
    if (this.fidgetTime < 1) this.fidgetTime += dt;

    let targetHead = 0;
    if (env.player) {
      const dx = env.player.x - this.x, dz = env.player.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d < 8 && d > 0.3) {
        const bodyAng = this.yaw;
        const lookAng = Math.atan2(dx, dz);
        targetHead = Math.max(-0.6, Math.min(0.6, wrapAngle(lookAng - bodyAng)));
      }
    }
    this.headYaw += (targetHead - this.headYaw) * Math.min(1, dt * 4);
  }

  // running away from a crime, or a police officer chasing someone (see crimes.js)
  _modeMove(dt, env) {
    const t = this.modeTarget;
    if (!t || env.time > (this.modeUntil || 0)) { this.mode = null; this.modeTarget = null; this.speed = 0; return; }
    let dx = t.x - this.x, dz = t.z - this.z; const d = Math.hypot(dx, dz) || 1;
    if (this.mode === 'flee') { dx = -dx; dz = -dz; }
    if (this.mode === 'chase' && d < 1.2) { this.speed = 0; return; }
    // officers chasing you run (crimes.js / police.js set chaseSpeed); chasing a pickpocket they jog
    const spd = this.mode === 'flee' ? 4.2 : (this.chaseSpeed || 3.6), step = spd * dt, want = Math.atan2(dx, dz);
    const tryDir = a => { const r = resolveSolids(this.x + Math.sin(a) * step, this.z + Math.cos(a) * step, 0.35); return resolveVehicles(this.world, r.x, r.z, 0.35); };
    const gain = r => Math.hypot(r.x - this.x, r.z - this.z);
    // head for the target; something in the way (a parked car, a wall): sidestep round it, keeping to one side a moment
    let dir = this._sideUntil > env.time ? want + this._side : want, r = tryDir(dir);
    if (gain(r) < step * .5) {
      for (const off of [.7, -.7, 1.4, -1.4, 2.1, -2.1]) { const r2 = tryDir(want + off); if (gain(r2) > step * .6) { r = r2; dir = want + off; this._side = off; this._sideUntil = env.time + .6; break; } }
    }
    this.yaw += wrapAngle(dir - this.yaw) * Math.min(1, dt * 10);
    this.speed = gain(r) / Math.max(dt, 1e-4);
    this.x = r.x; this.z = r.z;
  }

  _moveAlongPath(dt, env) {
    this.speed = 0;
    this.running = false;
    if (!this.path || this.pathIdx >= this.path.length) {
      if (this.path && this.currentActivity === 'sleep' && this.home && Math.hypot(this.home.x - this.x, this.home.z - this.z) < 3) this.inside = true;
      if (this.path && this.currentActivity === 'wander') { this.currentActivity = null; this.nextDecision = Math.min(this.nextDecision, (env.time || 0) + 1 + Math.random() * 6); }
      // office workers, teachers, nurses, bank staff... go in to work; market traders stay at their stalls
      if (this.path && this.currentActivity === 'work' && this.job && INDOOR_WORK.has(this.job.kind) && Math.hypot(this.job.x - this.x, this.job.z - this.z) < 3) this.inside = true;
      this.path = null;
      return;
    }
    const tgt = this.path[this.pathIdx];
    const dx = tgt.x - this.x, dz = tgt.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.4) { this.pathIdx++; return; }

    const activityDistance = this._activityTarget ? Math.hypot(this._activityTarget.x - this.x, this._activityTarget.z - this.z) : 0;
    this.running = this.currentActivity === 'work' && activityDistance > 18 && this.traits.punctuality > .35 && this.traits.energy > .45;
    const spd = this.running ? this.walkSpeed * 3.1 : this.walkSpeed * (this.currentActivity === 'sleep' ? 1.3 : this.currentActivity === 'work' ? 1.1 : 1);
    let desiredYaw = Math.atan2(dx, dz);
    // look ahead: if a wall, a parked car or a pole is in the way, steer round it and keep to that side for a moment
    {
      const blockedAt = a => { const px = this.x + Math.sin(a) * 1.4, pz = this.z + Math.cos(a) * 1.4; const q = resolveSolids(px, pz, 0.4), q2 = resolveVehicles(this.world, q.x, q.z, 0.4); return Math.hypot(q2.x - px, q2.z - pz) > 0.06; };
      const now = env.time || 0;
      if (this._avoidUntil > now) desiredYaw += this._avoidOff;
      else if (d > 1.2 && blockedAt(desiredYaw)) {
        const first = this._avoidOff >= 0 ? 1 : -1;
        search: for (const k of [.6, 1.2, 1.9, 2.5]) for (const sg of [first, -first]) if (!blockedAt(desiredYaw + sg * k)) { this._avoidOff = sg * k; this._avoidUntil = now + .9; desiredYaw += this._avoidOff; break search; }
      }
    }
    this.yaw += wrapAngle(desiredYaw - this.yaw) * Math.min(1, dt * 8);

    let stepX = Math.sin(this.yaw) * spd * dt;
    let stepZ = Math.cos(this.yaw) * spd * dt;
    if (this._neighbors && this._neighbors.length) {
      const adj = adjustStep(this, stepX, stepZ, this._neighbors);
      stepX = adj.dx; stepZ = adj.dz;
      const m = Math.hypot(stepX, stepZ);
      const maxStep = spd * dt * 1.6;
      if (m > maxStep) { stepX = stepX / m * maxStep; stepZ = stepZ / m * maxStep; }
    }
    let r = resolveSolids(this.x + stepX, this.z + stepZ, 0.35);
    r = resolveVehicles(this.world, r.x, r.z, 0.35);

    if (r.hit) {
      this.stuckTime += dt;
      if (this.stuckTime > 1.5 && this._activityTarget) {
        const p = navgraph.findPath(this.x, this.z, this._activityTarget.x, this._activityTarget.z);
        if (p) { this.path = p; this.pathIdx = 0; }
        this.stuckTime = 0;
      } else if (this.stuckTime > 3) { this.path = null; this.stuckTime = 0; }
    } else {
      this.stuckTime = 0;
    }
    this.speed = Math.hypot(r.x - this.x, r.z - this.z) / Math.max(dt, 1e-4);
    this.x = r.x;
    this.z = r.z;

    this.stepAcc += Math.hypot(stepX, stepZ);
    if (this.stepAcc > 0.55) {
      this.stepAcc = 0;
      // footsteps only for people right next to you, or the sound engine drowns in them
      if (env.sound && env.sound.enabled && env.player && Math.hypot(env.player.x - this.x, env.player.z - this.z) < 12) {
        const vol = Math.min(1, this.walkSpeed / 1.5) * 0.6 * (1 - Math.hypot(env.player.x - this.x, env.player.z - this.z) / 12);
        env.sound.oneShot('step', vol, this._panTo(env.player), this._surface());
      }
    }
    this.vy = Math.sin(env.time * 7 + this._hash * 10) * 0.03;
  }

  _surface() {
    const w = this.world;
    if (w.seaAt(this.x, this.z) > -1) return 'sand';
    if (w.urbanAt(this.x, this.z) > 0.5) return 'asphalt';
    return 'dirt';
  }

  _panTo(player) {
    if (!player) return 0;
    const dx = this.x - player.x, dz = this.z - player.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.1) return 0;
    const px = Math.sin(player.yaw), pz = Math.cos(player.yaw);
    const cross = px * dz - pz * dx;
    return Math.max(-1, Math.min(1, cross / (d + 1)));
  }

  _perceive(env) {
    const ents = env.entities || [];
    this.visibleEntities = this.perception.see(this, ents);
    this.heardSounds = this.perception.hear(this, env.audioEvents || []);
    if (env.player) {
      const dx = env.player.x - this.x, dz = env.player.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d < this.perception.visionRange) {
        if (!this.memory.recent(EVENT.SAW_PLAYER, 120, env.time).length) {
          this.memory.add({ time: env.time, kind: EVENT.SAW_PLAYER, who: 'player', valence: 0 });
        }
        this.relationships.touch('player', env.time);
        this.lastSeenByPlayer = env.time;
      }
    }
    for (const s of this.heardSounds) {
      if (s.dist < 15 && s.kind !== 'step') {
        const ang = wrapAngle(Math.atan2(s.x - this.x, s.z - this.z) - this.yaw);
        this.lookTarget = Math.max(-0.8, Math.min(0.8, ang));
      }
    }
  }

  // can this person see the player right now? (vision cone + line of sight)
  canSee(target) {
    return this.perception.see(this, [{ id: 'target', x: target.x, z: target.z }]).length > 0;
  }

  say(text, duration, target = null) {
    this.speaking = { text, until: (this.world.time || 0) + duration, target };
    this.world.onSay?.(this, text, duration);
  }
  reactToPlayer(kind, valence) {
    this.memory.add({ time: this.world.time || 0, kind, who: 'player', valence });
    this.relationships.addTrust('player', valence * 0.2);
  }
}
