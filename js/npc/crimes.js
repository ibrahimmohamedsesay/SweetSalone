// Crime and the police. The pasted file stopped half-way through commitPlayerCrime(); the rest is completed here.
// - Driving dangerously at people or smashing into vehicles in front of witnesses raises your wanted level.
// - Street officers who see you while you're wanted shout and run after you; patrol pickups come too (police.js).
//   If one catches you, you're arrested, driven to the nearest police station and put in the cell.
// - Get out of the police's sight and stay hidden and they give up (the more stars, the longer it takes).
// - Now and then a pickpocket strikes in a busy market street: the victim shouts "Thief!", the thief runs,
//   and a nearby officer gives chase. Catch the thief yourself for a reward.
const SEVERITY = { pickpocket: 0.3, theft: 0.5, mugging: 0.7, assault: 0.8, murder: 1.0, vandalism: 0.2, reckless: 0.25 };
const LABEL = { reckless: 'dangerous driving', vandalism: 'crashing into vehicles', assault: 'assault', theft: 'theft', pickpocket: 'pickpocketing' };

export class CrimeSystem {
  constructor(world) {
    this.world = world;
    this.incidents = [];
    this.playerWanted = 0;
    this.wantedDecay = 0;
    this.lastCrimeTime = 0;
    this.jailTime = 0;
    this.nextCrimeScan = 0;
    this.lastSeenByPolice = -999;
    this.chasers = new Set();
    this.event = null;          // the current pickpocket incident, if any
  }

  commitPlayerCrime(kind, witnessCount = 1) {
    const sev = SEVERITY[kind] || 0.5;
    if (witnessCount <= 0 || this.world.jail || this.world.game.police?.holding) return;   // not while the police are driving you
    const before = this.wantedStars;
    this.playerWanted = Math.min(5, this.playerWanted + sev * (0.5 + witnessCount * 0.5));
    const p = this.world.player;
    this._reported(p.x, p.z);
    this.incidents.push({ kind, by: 'player', time: this.world.time, x: p.x, z: p.z, witnesses: witnessCount });
    if (this.incidents.length > 50) this.incidents.shift();
    this.world.emitEvent?.('witness', { x: p.x, z: p.z, who: 'player', valence: -sev });
    if (this.wantedStars > before) this.world.ui?.notify(`Wanted for ${LABEL[kind] || kind} — ${'★'.repeat(this.wantedStars)}`, 'warn');
  }

  // a crime the police see for themselves (ramming a police pickup...): straight up by `amount` stars
  raise(amount, label) {
    if (this.world.jail || this.world.game.police?.holding) return;
    const before = this.wantedStars, p = this.world.player;
    this.playerWanted = Math.min(5, Math.max(this.playerWanted + amount, Math.min(5, before + 1) - 0.5));
    this._reported(p.x, p.z);
    if (this.wantedStars > before) this.world.ui?.notify(`Wanted for ${label} — ${'★'.repeat(this.wantedStars)}`, 'warn');
  }

  // someone called the police: they know where you were just now, and the search clock starts again
  _reported(x, z, seen = false) {
    this.lastCrimeTime = this.lastSeenByPolice = this.world.time;
    this.world.game.police?.spotted(x, z, seen);
  }

  get wantedStars() { return Math.max(0, Math.min(5, Math.ceil(this.playerWanted - 0.05))); }

  // witnesses: townspeople within range who can actually see the spot, plus any police patrol watching
  witnesses(x, z, range = 24) {
    let n = 0;
    for (const npc of this.world.crowd?.renderables() || []) {
      if (Math.hypot(npc.x - x, npc.z - z) > range) continue;
      if (npc.canSee({ x, z })) n++;
    }
    return n + (this.world.game.police?.witnesses(x, z) || 0);
  }

  // how long you must stay out of the police's sight before they give up: longer with more stars
  get searchTime() { return 10 + 5 * this.wantedStars; }

  update(dt, env) {
    const w = this.world, p = env.player, crowd = w.crowd, police = w.game.police;
    if (!p || !crowd) return;
    if (w.jail) {
      const game = w.game, day = game.S.day || 0;
      if (day > w.jail.untilDay || day === w.jail.untilDay && game.hours >= w.jail.untilHour) this.releaseJail('Your one-game-day sentence is complete.');
      else if (game.S.time !== 'auto' && game.clock > w.jail.untilClock) this.releaseJail('You have served your time.');   // the clock is fixed to day or night
      return;
    }
    // street officers react to a wanted player (the ones off the patrol pickups are run by police.js)
    if (this.playerWanted > 0 && !police?.holding) {
      let seen = false;
      const pv = env.playerVehicle;
      for (const npc of crowd.renderables()) {
        if (npc.occupation?.id !== 'police' || npc.police) continue;
        const d = Math.hypot(npc.x - p.x, npc.z - p.z);
        if (d > 30 || w.room) { if (this.chasers.has(npc)) { this.chasers.delete(npc); npc.mode = null; npc.chaseSpeed = 0; } continue; }
        if (!npc.canSee(p) && !this.chasers.has(npc)) continue;
        seen = true;
        if (!this.chasers.has(npc)) {
          this.chasers.add(npc);
          npc.say(['Police! Halt!', 'Stop there!', 'You! Stop!', 'Tap de! Police!'][Math.floor(Math.random() * 4)], 2.2);
          w.barks?.play(npc, 'police', { pan: 0 });
        }
        npc.mode = 'chase'; npc.modeTarget = police ? police.footTarget(npc, pv || p, dt) : pv || p; npc.modeUntil = env.time + 4;
        npc.chaseSpeed = d < 5 ? 9.6 : 8.4;     // they run, and put on a burst when they're close
        // caught on foot, or pulled out of a vehicle that has stopped
        if (pv ? d < pv.spec.rad + 1.5 && Math.abs(pv.speed) < 2.5 : d < 1.3) { this.arrest(npc); break; }
      }
      if (seen) this._reported(p.x, p.z, true);
      else if (police?.searchPaused(dt)) this.lastSeenByPolice += dt;     // the pickups are still on their way
      // out of the police's sight long enough: they give up and the stars go
      const hold = this.searchTime;
      if (env.time - this.lastSeenByPolice > hold && env.time - this.lastCrimeTime > hold) {
        this.playerWanted = 0; this._releaseChasers();
        w.ui?.notify('You lost the police. Your wanted stars are gone.', 'good');
      }
    } else if (this.chasers.size) this._releaseChasers();
    // street crime among townspeople
    this._updateIncident(dt, env);
    if (env.time > this.nextCrimeScan) { this.nextCrimeScan = env.time + 120 + Math.random() * 180; this._maybePickpocket(env); }
  }

  // an officer has caught you: the police system cuffs you and drives you to the nearest station (police.js),
  // which then calls jail() below
  arrest(officer) {
    const police = this.world.game.police;
    if (police) { police.startArrest(officer); return; }
    const w = this.world, p = w.player; let best = null, bd = Infinity;
    for (const e of w.enterables || []) if (e.kind === 'police') { const d = Math.hypot(e.door.x - p.x, e.door.z - p.z); if (d < bd) { bd = d; best = e; } }
    this.jail(best, this.wantedStars);
  }

  // the holding cell at `station`: pay bail, or serve the sentence (the clock jumps to tomorrow)
  jail(station, stars = this.wantedStars) {
    const w = this.world, game = w.game, fineNLe = 20 * Math.max(1, stars);
    if (game.transport?.active) game.transport.cancel();
    if (game.P.vehicle) { game.scene.add(game.P.person.group); game.P.vehicle = null; }
    if (station && !w.room) w.interactions._enterBuilding(station, w.player);
    if (w.room) {
      const cellX = w.room.cx + 4.75, cellZ = w.room.cz - 4.2;
      game.P.x = cellX; game.P.z = cellZ; game.P.y = w.room.oy + .1; game.P.heading = Math.PI;
      game.P.person.group.position.set(cellX, game.P.y, cellZ);
    }
    w.jail = { fineNLe, untilDay: (game.S.day || 0) + 1, untilHour: game.hours, untilClock: game.clock + 45 };
    this.playerWanted = 0; this.jailTime = w.time; this._releaseChasers();
    w.ui?.notify(`You are in the holding cell${station?.title ? ' at ' + station.title : ''}.`, 'warn');
    this.jailDialog();
  }

  // the desk officer's offer (also when you press E in the cell after closing it)
  jailDialog() {
    const w = this.world, game = w.game, j = w.jail; if (!j) return;
    const fineNLe = j.fineNLe, canBail = w.wallet.balance >= fineNLe * 1000;
    const fake = { name: 'Police desk officer', occupation: { name: 'Police officer' } };
    const choices = [];
    if (canBail) choices.push({ label: `Pay bail (NLe ${fineNLe})`, onSelect: () => {
      w.wallet.debit(fineNLe * 1000, 'police_bail'); w.ui?.hideDialog(); this.releaseJail('Bail paid. You are free.');
    } });
    choices.push({ label: 'Serve your sentence (sleep in the cell until tomorrow)', onSelect: () => {
      w.ui?.hideDialog();
      if (game.startLapse) game.startLapse(24, 'Serving your sentence in the cell…', () => { w.stats.fatigue = 0; if (w.jail) this.releaseJail('You have served your sentence. You are free.'); });
      else { if (game.S.time === 'auto') { game.skipHours(24); w.stats.fatigue = 0; } this.releaseJail('You have served your sentence. You are free.'); }
    } });
    w.ui?.showDialog(fake, canBail ? `Bail is NLe ${fineNLe}. Pay it, or stay in the cell until tomorrow.` : `Bail is NLe ${fineNLe} and you can't pay it. You will stay in the cell until tomorrow.`, choices);
  }

  releaseJail(message = 'You are free to leave the police station.') {
    const w = this.world;
    if (w.room) w.onExitBuilding?.(w.room.b);
    w.interactions.inBuilding = null; w.player.hidden = false; w.jail = null;
    w.ui?.hideDialog?.();
    w.ui?.notify(message, 'good');
  }

  _releaseChasers() { for (const n of this.chasers) { n.mode = null; n.modeTarget = null; n.chaseSpeed = 0; } this.chasers.clear(); }

  _maybePickpocket(env) {
    const w = this.world, p = env.player, list = [...w.crowd.renderables()].filter(n => n.p && !n.mode && Math.hypot(n.x - p.x, n.z - p.z) < 35);
    if (list.length < 6 || (w.urbanAt?.(p.x, p.z) ?? 1) < 0.5) return;
    for (const thief of list) {
      if (['police', 'child', 'elder', 'imam', 'pastor'].includes(thief.occupation?.id)) continue;
      const victim = list.find(v => v !== thief && Math.hypot(v.x - thief.x, v.z - thief.z) < 3);
      if (!victim) continue;
      this.event = { thief, victim, start: env.time, caught: false };
      thief.mode = 'flee'; thief.modeTarget = { x: victim.x, z: victim.z }; thief.modeUntil = env.time + 14;
      victim.say('Thief! Thief! E tif mi moni!', 2.8);
      victim.greetUntil = env.time + 1.5;
      w.barks?.play(victim, 'surprised', {});
      victim.memory.add({ time: env.time, kind: 'witness', who: thief.id, valence: -1 });
      w.emitEvent?.('witness', { x: victim.x, z: victim.z, who: thief.id, valence: -0.8 });
      this.incidents.push({ kind: 'pickpocket', by: thief.id, time: env.time, x: thief.x, z: thief.z });
      for (const n of list) if (n.occupation?.id === 'police' && Math.hypot(n.x - thief.x, n.z - thief.z) < 40) { n.mode = 'chase'; n.modeTarget = thief; n.modeUntil = env.time + 12; n.say('Police! Halt!', 2); }
      return;
    }
  }

  _updateIncident(dt, env) {
    const e = this.event; if (!e) return;
    const w = this.world, p = env.player, t = e.thief;
    if (t.dead || env.time - e.start > 16) { if (!t.dead && !e.caught) t.inside = true; this.event = null; return; }
    if (!e.caught && !env.playerVehicle && Math.hypot(t.x - p.x, t.z - p.z) < 1.6) {
      e.caught = true; t.mode = null; t.say('Ok ok! Tek am, tek am!', 2.4);
      const reward = 10000 + Math.floor(Math.random() * 3) * 5000;
      w.wallet.credit(reward, 'caught_thief');
      e.victim.relationships.addTrust('player', 0.6);
      e.victim.say('Tenki tenki! God bless yu!', 2.6);
      w.ui?.notify(`You caught the thief! The owner gives you NLe ${reward / 1000}.`, 'good');
      w.sound?.oneShot('chime', 0.7);
      setTimeout(() => { t.inside = true; }, 2500);
      this.event = null;
    }
  }
}
