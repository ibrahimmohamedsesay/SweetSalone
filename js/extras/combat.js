// Fighting, being fought, running people over, bumping cars, thieves and stealing a car from its driver.
import { Person, randomLook } from '../people.js';
import { Rng } from '../util.js';

const LINES = {
  bump: ['YOU DON BANG DI MOTOCAR!', 'YOU DON BANG DI MOTOCAR!', 'YOU DON BANG DI MOTOCAR! Wetin yu dey du?!', 'YOU DON BANG DI MOTOCAR! Pay am!'],
  hit: ['Eh! Wetin du yu?!', 'Yu mad?!', 'Oh! A go beat yu!', 'Na fight yu want?!'],
  retaliate: ['Yu go pay for dis!', 'Na yu bin start am!', 'Kam, kam!', 'A go teach yu manners!'],
  flee: ['Police! Police!', 'Lef mi! A dey go!', 'Ayo! Help!'],
  thief: ['Tif! Tif! Hol am!', 'Mi pocket!! Tif!', 'Stop am! Na tif!'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];

export class Combat {
  constructor(G, world, X, deps) {
    this.G = G; this.world = world; this.X = X; this.P = deps.P; this.cam = deps.cam; this.traffic = deps.traffic; this.owned = deps.owned;
    this.hp = Math.min(100, Math.max(1, G.S.hp ?? 100)); this.cool = 0; this.regen = 0; this.dead = 0; this.bumpCool = 0; this.thiefCool = 40 + Math.random() * 30; this.thief = null; this.drivers = [];
    this.fighters = new Set();
    this.buildHud();
    G.punch = () => this.punch();
  }
  buildHud() {
    const needs = document.querySelector('#needs'); this.hpEl = document.createElement('div'); this.hpEl.id = 'nHp'; this.hpEl.innerHTML = 'HEALTH <u><i></i></u>';
    needs?.prepend(this.hpEl);
    const f = this.flash = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:25;background:radial-gradient(transparent 40%,rgba(200,0,0,.65));opacity:0;transition:opacity .25s';
    const w = this.wasted = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;place-items:center;background:rgba(40,0,0,.78);color:#e74c3c;font:900 clamp(48px,12vw,120px)/1 Georgia,serif;letter-spacing:.08em;text-shadow:0 4px 20px #000;text-align:center';
    w.innerHTML = '<div>WASTED<div style="font:700 clamp(14px,2.4vw,22px)/1.4 sans-serif;color:#fff;letter-spacing:0;margin-top:14px">They carried you to the nearest health centre.</div></div>';
    document.body.append(f, w);
  }
  get P_() { return this.P; }
  // ---------- the player punches ----------
  punch() {
    const G = this.G, P = this.P, w = this.world;
    if (!G.playing || this.cool > 0 || this.dead || P.vehicle || w.room || G.police?.holding) return;
    this.cool = .5; G.punchT = .28; G.sound?.oneShot?.('step', .9);
    const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
    // a thief you can reach gets caught; otherwise the closest person in front
    let best = null, bd = 2.1;
    for (const n of w.crowd.renderables()) {
      if (n.downed || n.inside || !n.p) continue;
      const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz); if (d > bd) continue;
      if (d > .6 && (dx * fx + dz * fz) / d < .35) continue;
      bd = d; best = n;
    }
    if (best) this.hitNpc(best, 14 + Math.random() * 10, fx, fz, 'player');
  }
  hitNpc(n, dmg, fx, fz, by) {
    const w = this.world, t = w.time;
    n.hp = (n.hp ?? 100) - dmg; n.hpMax = n.hpMax || 100;
    n.x += fx * .5; n.z += fz * .5;
    n.fightPose = 'hurt'; n.fightPoseUntil = t + .35; n.busyUntil = Math.max(n.busyUntil || 0, t + .4);
    this.X.sound('crash', .5);
    if (n === this.thief) { this.catchThief(); return; }
    if (n.hp <= 0) { this.kill(n, by); return; }
    // witnesses report the assault
    if (!n._assaulted) { n._assaulted = true; w.crimes.commitPlayerCrime('assault', Math.max(1, w.crimes.witnesses(n.x, n.z))); }
    if (n.hp < 28 && !n.hostile || (n.hp < 28 && Math.random() < .5)) this.flee(n);
    else if (!n.hostile && Math.random() < .62 && n.occupation?.id !== 'police') this.makeHostile(n);
    else n.say(pick(LINES.hit), 1.6);
  }
  makeHostile(n) { n.hostile = true; n.atk = .8; n.say(pick(LINES.retaliate), 2); this.fighters.add(n); }
  flee(n) { n.hostile = false; this.fighters.delete(n); n.mode = 'flee'; n.modeTarget = this.P; n.modeUntil = this.world.time + 14; n.fleeUntil = this.world.time + 14; n.say(pick(LINES.flee), 2.4); }
  kill(n, by) {
    const w = this.world; n.downed = true; n.hp = 0; n.hostile = false; this.fighters.delete(n); n.mode = null; n.busyUntil = 1e12; n.speed = 0; n.fightPose = null;
    w.ui?.notify('They went down and did not get up.', 'warn');
    if (by === 'player') { w.crimes.commitPlayerCrime('murder', Math.max(1, w.crimes.witnesses(n.x, n.z))); w.crimes.raise(2, 'murder'); }
    this.X.sound('crash', .8);
  }
  // ---------- being hurt / dying ----------
  hurt(d) {
    if (this.dead) return; this.hp = Math.max(0, this.hp - d); this.regen = 12; this.cam.shake = Math.max(this.cam.shake || 0, .25);
    this.flash.style.opacity = '1'; setTimeout(() => { this.flash.style.opacity = '0'; }, 160);
    if (this.hp <= 0) this.die();
  }
  die() {
    const G = this.G, w = this.world, P = this.P; this.dead = 3.2; this.wasted.style.display = 'grid';
    for (const n of this.fighters) { n.hostile = false; n.mode = null; n.say?.('Wetin I don du?!', 2); } this.fighters.clear();
    if (P.vehicle) G.ride?.();
  }
  respawn() {
    const w = this.world, P = this.P, G = this.G; this.wasted.style.display = 'none';
    let best = null, bd = 1e18;
    for (const e of w.enterables) if (e.kind === 'clinic') { const d = (e.door.x - P.x) ** 2 + (e.door.z - P.z) ** 2; if (d < bd) { bd = d; best = e; } }
    if (best) { P.x = best.door.x; P.z = best.door.z; P.y = G.surfaceH ? G.surfaceH(P.x, P.z) : P.y; G.refreshWorld?.(); }
    const fee = Math.min(w.wallet.balance, 100000); if (fee) w.wallet.debit(fee, 'hospital');
    this.hp = 55; w.ui?.notify(`You woke up at the health centre. They charged you ${fee ? 'NLe ' + fee / 1000 : 'nothing'} for the treatment.`, 'warn');
  }
  // ---------- two cars touch ----------
  bump(v, o, rel) {
    const w = this.world, P = this.P, t = w.time; if (this.bumpCool > 0 || P.vehicle !== v) return; this.bumpCool = 4;
    // the people nearby walk over, close to the car
    let k = 0;
    for (const n of w.crowd.renderables()) {
      if (n.downed || n.inside || n.mode || Math.hypot(n.x - o.x, n.z - o.z) > 30) continue;
      n.mode = 'chase'; n.modeTarget = { x: v.x, z: v.z }; n.modeUntil = t + 6; n.chaseSpeed = 3.3; n.busyUntil = 0;
      if (k++ < 3) n.say(pick(LINES.bump), 3.4);
      if (k >= 5) break;
    }
    if (k === 0) w.ui?.say?.({ get x() { return o.x; }, get z() { return o.z; }, y: o.y, label: 'Driver', persist: false, bh: 1.9 }, 'YOU DON BANG DI MOTOCAR!');
    this.X.toast('YOU DON BANG DI MOTOCAR!', 2200);
  }
  // ---------- stealing a car from its driver ----------
  carjack(v) {
    const w = this.world, P = this.P, G = this.G;
    if (v.police) return false;
    // a driver gets out and runs
    try {
      const rng = new Rng(Math.floor(Math.random() * 1e6)), look = randomLook(rng, { fem: false, head: 'cap' }), person = new Person(look, { atlas: 256, cast: false });
      const sx = Math.cos(v.heading), sz = -Math.sin(v.heading), x = v.x + sx * (v.spec.wid / 2 + .9), z = v.z + sz * (v.spec.wid / 2 + .9);
      person.group.position.set(x, v.y, z); G.scene.add(person.group);
      const d = { person, x, z, yaw: Math.atan2(sx, sz), t: 0, v, said: 0 }; this.drivers.push(d);
    } catch (e) { /* no driver model: still steal */ }
    v.ai = false; v.speed = 0; v.keep = true; const i = this.traffic.list.indexOf(v); if (i >= 0) this.traffic.list.splice(i, 1);
    const wit = Math.max(1, w.crimes.witnesses(v.x, v.z));
    w.crimes.commitPlayerCrime('theft', wit); w.crimes.raise(1, 'stealing a car');
    this.X.toast('You pulled the driver out and took the car!', 2200);
    this.X.say(v, pick(['Ayo! Dem tif mi motocar!', 'Tif! Tif! Mi motocar!', 'Police! Dem tek mi car!']));
    return true;
  }
  // ---------- thieves ----------
  startThief() {
    const w = this.world, P = this.P;
    let best = null, bd = 1e9;
    for (const n of w.crowd.renderables()) {
      if (n.downed || n.inside || n.mode || n.hostile || !n.p) continue; const d = Math.hypot(n.x - P.x, n.z - P.z);
      if (d > 14 && d < bd && d < 40) { bd = d; best = n; }
    }
    if (!best) return;
    this.thief = best; best.thiefState = 'stalk'; best.mode = 'chase'; best.modeTarget = P; best.modeUntil = w.time + 40; best.chaseSpeed = 3.2; best.busyUntil = 0; best.thiefT = 0;
  }
  updateThief(dt) {
    const w = this.world, P = this.P, n = this.thief; if (!n) return;
    if (n.downed || !n.p) { this.thief = null; return; }
    const d = Math.hypot(n.x - P.x, n.z - P.z); n.thiefT += dt;
    if (n.thiefState === 'stalk') {
      n.mode = 'chase'; n.modeTarget = P; n.modeUntil = w.time + 3; n.chaseSpeed = d > 8 ? 3.6 : 2.4;
      if (d < 2.9 && !w.room) {
        const bal = w.wallet.balance, take = Math.min(bal, (15 + Math.floor(Math.random() * 45)) * 1000);
        if (take >= 1000) { w.wallet.debit(take, 'stolen'); n.loot = take; this.X.toast(`A thief snatched NLe ${take / 1000} from you! Catch him and punch him to get it back!`, 3600); this.X.shake(.3); }
        else { n.thiefState = 'gone'; }
        n.thiefState = 'run'; n.thiefT = 0; n.mode = 'flee'; n.modeTarget = P; n.modeUntil = w.time + 18; n.say(pick(LINES.thief), 2.4); n.fightPose = 'wave'; n.fightPoseUntil = w.time + .5;
      }
      if (n.thiefT > 60) { this.releaseThief(); }
    } else if (n.thiefState === 'run') {
      n.mode = 'flee'; n.modeTarget = P; n.modeUntil = w.time + 2;
      if (n.thiefT > 18 || d > 90) { this.X.toast('The thief got away.', 2000); this.releaseThief(); }
    }
  }
  catchThief() {
    const w = this.world, n = this.thief; if (!n) return;
    if (n.loot) { w.wallet.credit(n.loot, 'recovered'); this.X.toast(`You caught the thief and got your NLe ${n.loot / 1000} back!`, 3000); }
    n.loot = 0; n.fightPose = 'hurt'; n.fightPoseUntil = w.time + .6; n.say('Sorry! Sorry! Lef mi!', 2.4); this.releaseThief(true);
  }
  releaseThief(caught) { const n = this.thief; if (n) { n.thiefState = null; n.mode = caught ? 'flee' : null; if (caught) { n.modeUntil = this.world.time + 8; } else n.modeTarget = null; } this.thief = null; this.thiefCool = 70 + Math.random() * 70; }
  // ---------- each frame ----------
  update(dt, inp) {
    const w = this.world, P = this.P, t = w.time, G = this.G;
    this.cool = Math.max(0, this.cool - dt); this.bumpCool = Math.max(0, this.bumpCool - dt);
    if (G.punchT > 0) G.punchT -= dt;
    if (this.dead > 0) { this.dead -= dt; if (this.dead <= 0) this.respawn(); }
    if (this.regen > 0) this.regen -= dt; else if (this.hp < 100 && !this.dead) this.hp = Math.min(100, this.hp + dt * 1.2);
    G.S.hp = Math.round(this.hp);
    if (this.hpEl) { this.hpEl.style.display = this.hp < 99 || this.fighters.size ? 'flex' : 'none'; this.hpEl.querySelector('i').style.width = this.hp + '%'; this.hpEl.classList.toggle('low', this.hp < 30); this.hpEl.querySelector('i').style.background = this.hp < 30 ? '#e74c3c' : '#e8a33d'; }
    if (w.room) return;
    // angry people
    for (const n of [...this.fighters]) {
      if (n.downed || !n.p) { this.fighters.delete(n); continue; }
      const d = Math.hypot(n.x - P.x, n.z - P.z);
      if (d > 45 || this.dead) { n.hostile = false; n.mode = null; this.fighters.delete(n); continue; }
      n.mode = 'chase'; n.modeTarget = P; n.modeUntil = t + 2; n.chaseSpeed = 3.5; n.busyUntil = 0;
      if (d < 1.7 && !P.vehicle) { n.fightPose = 'fight'; n.fightPoseUntil = t + .4; n.atk -= dt; if (n.atk <= 0) { n.atk = 1.1; n.fightPose = 'punch'; n.fightPoseUntil = t + .3; this.hurt(5 + Math.random() * 4); this.X.sound('step', .8); } }
      else if (d < 2.4 && P.vehicle) { n.fightPose = 'fight'; n.fightPoseUntil = t + .3; }
    }
    // running people over
    const v = P.vehicle;
    if (v && Math.abs(v.speed) > 2.6) {
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading), L = v.spec.len / 2 + .5, Wd = v.spec.wid / 2 + .55;
      for (const n of w.crowd.renderables()) {
        if (n.downed || n.inside || !n.p || (n._vhit || 0) > t) continue;
        const dx = n.x - v.x, dz = n.z - v.z; if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
        const lz = dx * fx + dz * fz, lx = dx * fz - dz * fx;
        if (Math.abs(lz) < L && Math.abs(lx) < Wd) {
          n._vhit = t + 1; const sp = Math.abs(v.speed), dir = Math.sign(v.speed) || 1;
          this.hitNpc(n, sp * 4.4, fx * dir * 1.6, fz * dir * 1.6, 'player');
          w.crimes.commitPlayerCrime('reckless', Math.max(1, w.crimes.witnesses(n.x, n.z)));
          v.speed *= .85; this.X.shake(Math.min(.4, sp / 30));
        }
      }
    }
    // thieves
    this.thiefCool -= dt;
    if (!this.thief && this.thiefCool <= 0 && !P.vehicle && !w.jail && !G.police?.holding) { this.thiefCool = 60 + Math.random() * 60; if (Math.random() < .8) this.startThief(); }
    this.updateThief(dt);
    // drivers who were pulled out
    for (const d of [...this.drivers]) {
      d.t += dt; const ax = d.x - P.x, az = d.z - P.z, l = Math.hypot(ax, az) || 1;
      d.x += ax / l * 4 * dt; d.z += az / l * 4 * dt; d.person.pose('walk', dt, 4); d.person.group.position.set(d.x, d.v.y, d.z); d.person.group.rotation.y = Math.atan2(ax, az);
      if (d.t > 9 || l > 70) { d.person.dispose?.(); d.person.group.removeFromParent(); this.drivers.splice(this.drivers.indexOf(d), 1); }
    }
  }
}
