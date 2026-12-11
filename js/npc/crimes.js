// Crime and the police. The pasted file stopped half-way through commitPlayerCrime(); the rest is completed here.
// - Driving dangerously at people or smashing into vehicles in front of witnesses raises your wanted level.
// - Police officers who see you while you're wanted shout and come after you on foot; if one reaches you,
//   you pay a fine. Stay out of sight and the wanted level fades.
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
    if (witnessCount <= 0) return;
    const before = this.wantedStars;
    this.playerWanted = Math.min(5, this.playerWanted + sev * (0.5 + witnessCount * 0.5));
    this.lastCrimeTime = this.world.time;
    const p = this.world.player;
    this.incidents.push({ kind, by: 'player', time: this.world.time, x: p.x, z: p.z, witnesses: witnessCount });
    if (this.incidents.length > 50) this.incidents.shift();
    this.world.emitEvent?.('witness', { x: p.x, z: p.z, who: 'player', valence: -sev });
    if (this.wantedStars > before) this.world.ui?.notify(`Wanted for ${LABEL[kind] || kind} — ${'★'.repeat(this.wantedStars)}`, 'warn');
  }

  get wantedStars() { return Math.max(0, Math.min(5, Math.ceil(this.playerWanted - 0.05))); }

  // witnesses: townspeople within range who can actually see the spot
  witnesses(x, z, range = 24) {
    let n = 0;
    for (const npc of this.world.crowd?.renderables() || []) {
      if (Math.hypot(npc.x - x, npc.z - z) > range) continue;
      if (npc.canSee({ x, z })) n++;
    }
    return n;
  }

  update(dt, env) {
    const w = this.world, p = env.player, crowd = w.crowd;
    if (!p || !crowd) return;
    if (w.jail) {
      const game = w.game, day = game.S.day || 0;
      if (day > w.jail.untilDay || day === w.jail.untilDay && game.hours >= w.jail.untilHour) this.releaseJail('Your one-game-day sentence is complete.');
      return;
    }
    // police react to a wanted player
    if (this.playerWanted > 0) {
      let seen = false;
      for (const npc of crowd.renderables()) {
        if (npc.occupation?.id !== 'police') continue;
        const d = Math.hypot(npc.x - p.x, npc.z - p.z);
        if (d > 30) { if (this.chasers.has(npc)) { this.chasers.delete(npc); npc.mode = null; } continue; }
        if (!npc.canSee(p) && !this.chasers.has(npc)) continue;
        seen = true;
        if (!this.chasers.has(npc)) {
          this.chasers.add(npc);
          npc.say(['Police! Halt!', 'Stop there!', 'You! Stop!'][Math.floor(Math.random() * 3)], 2.2);
          w.barks?.play(npc, 'police', { pan: 0 });
        }
        npc.mode = 'chase'; npc.modeTarget = p; npc.modeUntil = env.time + 4;
        const pv = env.playerVehicle;
        if (d < 2 && (!pv || Math.abs(pv.speed) < 1.5)) { this.arrest(npc); break; }
      }
      if (seen) this.lastSeenByPolice = env.time;
      // out of sight of the police for a while: the wanted level fades
      if (env.time - this.lastSeenByPolice > 20 && env.time - this.lastCrimeTime > 20) {
        this.playerWanted = Math.max(0, this.playerWanted - dt * 0.05);
        if (this.playerWanted === 0) { this._releaseChasers(); w.ui?.notify('The police have lost interest in you.', 'good'); }
      }
    } else if (this.chasers.size) this._releaseChasers();
    // street crime among townspeople
    this._updateIncident(dt, env);
    if (env.time > this.nextCrimeScan) { this.nextCrimeScan = env.time + 120 + Math.random() * 180; this._maybePickpocket(env); }
  }

  arrest(officer) {
    const w = this.world, game = w.game, stars = Math.max(1, this.wantedStars), fineNLe = 20 * stars;
    const canBail = w.wallet.balance >= fineNLe * 1000;
    const police = w.enterables?.find(e => e.kind === 'police');
    if (game.transport?.active) game.transport.cancel();
    if (game.P.vehicle) { game.R.scene.add(game.P.person.group); game.P.vehicle = null; }
    if (police) w.interactions._enterBuilding(police, w.player);
    if (w.room) {
      const cellX = w.room.cx + 4.75, cellZ = w.room.cz - 4.2;
      game.P.x = cellX; game.P.z = cellZ; game.P.y = w.room.oy + .1; game.P.heading = Math.PI;
      game.P.person.group.position.set(cellX, game.P.y, cellZ);
    }
    w.jail = { fineNLe, canBail, untilDay: (game.S.day || 0) + 1, untilHour: game.hours };
    this.playerWanted = 0; this.jailTime = w.time; this._releaseChasers();
    officer.say('You are under arrest. You are going to the police station.', 2.8);
    w.ui?.notify('Police arrest simulation — you are in the holding cell.', 'warn');
    const fake = { name: 'Police desk officer', occupation: { name: 'Police officer' } };
    const choices = [];
    if (canBail) choices.push({ label: `Pay bail (NLe ${fineNLe})`, onSelect: () => {
      w.wallet.debit(fineNLe * 1000, 'police_bail'); w.ui?.hideDialog(); this.releaseJail('Bail paid. You are free.');
    } });
    choices.push({ label: canBail ? 'Stay in jail for one game day' : 'Wait one game day', onSelect: () => w.ui?.hideDialog() });
    w.ui?.showDialog(fake, canBail ? `You can pay bail or stay in the cell until tomorrow.` : `You have no money for bail. You will stay until tomorrow.`, choices);
  }

  releaseJail(message = 'You are free to leave the police station.') {
    const w = this.world;
    if (w.room) w.onExitBuilding?.(w.room.b);
    w.interactions.inBuilding = null; w.player.hidden = false; w.jail = null;
    w.ui?.hideDialog?.();
    w.ui?.notify(message, 'good');
  }

  _releaseChasers() { for (const n of this.chasers) { n.mode = null; n.modeTarget = null; } this.chasers.clear(); }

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
