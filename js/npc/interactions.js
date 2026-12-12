// What happens when you press E (or tap the action button) on foot: talk to the person in front of you,
// buy food at a market stall, or go into a building that has a door you can use (mosque, church, school,
// clinic, police station, bank, bar, shop, guest house). Inside, talk to whoever works there, sleep at a
// guest house, or walk back to the door to leave.
import { formatSLL } from '../economy/money.js';
import { generateLine } from './dialogue.js';
import { speakText, canUseWebSpeech } from './speech.js';

export const INTERACT_RANGE = 2.4;

export class InteractionManager {
  constructor(world) {
    this.world = world;
    this.current = null;
    this.prompt = null;
    this.inBuilding = null;
  }

  update(player, crowd) {
    this.current = null;
    this.prompt = null;
    if (this.inBuilding) { this._insideUpdate(player); return; }

    let best = null, bd = INTERACT_RANGE * INTERACT_RANGE;
    for (const npc of crowd.renderables()) {
      if (!npc.p || npc.mode || npc.dodge > 0) continue;
      const dx = npc.x - player.x, dz = npc.z - player.z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = { kind: 'npc', npc, dist: Math.sqrt(d) }; }
    }
    for (const b of this.world.enterables || []) {
      const dx = b.door.x - player.x, dz = b.door.z - player.z;
      const d = dx * dx + dz * dz;
      if (d < bd * 1.4) { bd = d; best = { kind: 'building', building: b, dist: Math.sqrt(d) }; }
    }
    for (const s of this.world.stalls) {
      const dx = s.x - player.x, dz = s.z - player.z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = { kind: 'stall', stall: s, dist: Math.sqrt(d) }; }
    }
    if (best) {
      this.current = best;
      this.prompt = this._promptFor(best);
    }
  }

  _promptFor(target) {
    if (target.kind === 'npc') return { text: `Talk to ${target.npc.name} (${target.npc.occupation?.name || 'townsperson'})`, action: 'talk', short: 'Talk' };
    if (target.kind === 'building') {
      const b = target.building;
      if (b.kind === 'bank') return { text: 'Enter the bank', action: 'enter_bank', short: 'Enter' };
      if (b.kind === 'shop') return { text: `Enter ${b.title || 'the shop'}`, action: 'enter_shop', short: 'Enter' };
      if (b.kind === 'resid') {
        if (this._ownsProperty(b)) return { text: 'Enter your house', action: 'enter', short: 'Enter' };
        return { text: `Buy house (${formatSLL(b.propertyCost)})`, action: 'buy_home', short: 'Buy' };
      }
      return { text: `Enter ${b.title || 'the ' + b.kind}`, action: 'enter', short: 'Enter' };
    }
    if (target.kind === 'stall') return { text: `Buy food (${formatSLL(this._stallPrice(target.stall))})`, action: 'buy_food', short: 'Buy' };
    if (target.kind === 'spot') return { text: target.spot.label, action: 'spot', short: target.spot.short || 'Use' };
    if (target.kind === 'exit') return { text: 'Go back outside', action: 'exit', short: 'Leave' };
    if (target.kind === 'bed') return { text: `${target.label || 'Sleep'} for 8 hours (${formatSLL(target.cost)})`, action: 'sleep', short: target.label === 'Book & sleep' ? 'Book' : 'Sleep' };
    if (target.kind === 'fridge') return { text: 'Open fridge storage', action: 'fridge', short: 'Store' };
    return null;
  }

  // the same stall always charges the same (the paste picked a new random price each time it was asked)
  _stallPrice(stall) {
    if (stall.price === undefined) { const h = Math.abs(Math.sin(stall.x * 12.9898 + stall.z * 78.233)) * 43758.5453 % 1; stall.price = 1500 + Math.floor(h * 5) * 500; }
    return stall.price;
  }

  async interact(player, crowd, sound) {
    if (!this.current) return;
    const t = this.current;

    if (t.kind === 'npc') {
      const npc = t.npc;
      const env = this.world.env;
      let line;
      if (this.world.llm?.enabled) {
        line = await this.world.llm.chat(npc, player, env, 'greet');
      } else {
        const own = (npc.tpl?.lines || []).filter(Boolean);
        line = own.length && Math.random() < 0.4 ? own[Math.floor(Math.random() * own.length)] : generateLine(npc, env);
      }
      npc.yaw = Math.atan2(player.x - npc.x, player.z - npc.z);
      npc.busyUntil = (this.world.time || 0) + 12;
      const dur = this._speak(line, npc, sound);
      npc.say(line, dur);
      npc.reactToPlayer('player_greeted', 0.15);
      this.world.emitEvent?.('player_greeted', { x: npc.x, z: npc.z, who: 'player', valence: 0.2 });
      this.world.flags = { ...(this.world.flags || {}), tutorialTalked: true };
      this.world.story?.onEvent?.('talk_to', { npcId: npc.occupation?.id || npc.id });
      this.world.ui?.showDialog(npc, line, this._buildChoicesFor(npc, player));
      return;
    }

    if (t.kind === 'spot') { t.spot.run?.(); return; }

    if (t.kind === 'stall') {
      if (this.world.extras?.stallMenu) { this.world.extras.stallMenu(t.stall); return; }
      const price = this._stallPrice(t.stall);
      if (this.world.wallet.balance < price) { this.world.ui?.notify('Not enough money.', 'warn'); return; }
      this.world.wallet.debit(price, 'buy_food');
      this.world.stats.hunger = Math.max(0, this.world.stats.hunger - 0.5);
      this.world.ui?.notify(`Bought ${['rice and cassava leaves', 'fried fish and bread', 'roasted corn', 'akara (bean fritters)', 'a plate of jollof'][Math.floor(Math.abs(t.stall.x) % 5)]} for ${formatSLL(price)}. Hunger is gone.`, 'good');
      sound?.oneShot('chime', 0.5);
      const seller = [...crowd.renderables()].find(n => Math.hypot(n.x - t.stall.x, n.z - t.stall.z) < 4);
      if (seller) { seller.say(['Tenki!', 'God bless yu!', 'Kam bak o!'][Math.floor(Math.random() * 3)], 1.8); this.world.barks?.play(seller, 'buy', {}); }
      this.world.emitEvent?.('player_bought_food', { x: t.stall.x, z: t.stall.z });
      this.world.flags = { ...(this.world.flags || {}), firstPurchase: true };
      this.world.story?.onEvent?.('buy', { itemId: 'food', price });
      return;
    }

    if (t.kind === 'building') {
      const b = t.building;
      const shop = this.world.shopManager?.getShopForBuilding(b);
      if (shop) { this.world.shopUI?.open(shop); return; }
      if (b.kind === 'resid' && !this._ownsProperty(b)) {
        if (this.world.wallet.balance < b.propertyCost) { this.world.ui?.notify('Not enough money for this house.', 'warn'); return; }
        this.world.wallet.debit(b.propertyCost, 'buy_house');
        this.world.settings.ownedHomes = [...new Set([...(this.world.settings.ownedHomes || []), b.propertyId])];
        this.world.game.dirty = true;
        this.world.ui?.notify(`House purchased for ${formatSLL(b.propertyCost)}.`, 'good');
      }
      this._enterBuilding(b, player);
      return;
    }

    if (t.kind === 'exit') { player.exitRequested = true; return; }
    if (t.kind === 'jail') { this.world.crimes.jailDialog(); return; }
    if (t.kind === 'bed') { this.sleep(player, 8, t.cost); return; }
    if (t.kind === 'fridge') { this._openFridge(); return; }
  }

  _buildChoicesFor(npc, player) {
    const self = this;
    const ui = this.world.ui;
    const say = (text, next = self._buildChoicesFor(npc, player)) => { ui?.showDialog(npc, text, next); self._speak(text, npc); npc.say(text, Math.max(1.5, text.length * 0.06)); };
    const choices = [];
    choices.push({
      label: 'Ask their name',
      onSelect: () => {
        say(`My name na ${npc.name}.`);
        npc.relationships.addTrust('player', 0.05);
      },
    });
    choices.push({
      label: 'Ask what work they do',
      onSelect: () => {
        const occ = npc.occupation?.name?.toLowerCase() || 'trader';
        const busy = npc.currentActivity === 'work' ? ' A de wok naw naw.' : '';
        say(`A na ${/^[aeiou]/.test(occ) ? 'an' : 'a'} ${occ}.${busy}`);
      },
    });
    const shop = this.world.shopManager?.getShopForNPC(npc);
    if (shop) {
      choices.push({
        label: `Shop here (${shop.name})`,
        onSelect: () => { ui?.hideDialog(); self.world.shopUI?.open(shop); },
      });
    }
    if (npc.relationships.score('player') > 0.3) {
      choices.push({
        label: 'Ask how they are',
        onSelect: () => say('We dey, thank God. How yourself?', [{ label: 'Say goodbye', onSelect: () => ui?.hideDialog() }]),
      });
    }
    if (npc.occupation?.id === 'police' && (this.world.crimes?.wantedStars || 0) > 0) {
      choices.push({ label: 'Hand yourself in and pay the fine', onSelect: () => { ui?.hideDialog(); self.world.crimes.arrest(npc); } });
    }
    if (this.world.wallet.balance >= 5000) {
      choices.push({
        label: 'Give them NLe 5',
        onSelect: () => {
          self.world.wallet.debit(5000, 'gift');
          self.world.crowd?.playerInteract(npc.id, 'gave');
          npc.wallet?.credit?.(5000);
          say(['Tenki tenki! God go bless yu.', 'Ah, yu get gud at!', 'Na so, tenki o!'][Math.floor(Math.random() * 3)]);
        },
      });
    }
    choices.push({ label: 'Say goodbye', onSelect: () => { ui?.hideDialog(); npc.busyUntil = 0; npc.say(['Okay, later', 'Wi go si bak', 'Tek kia'][Math.floor(Math.random() * 3)], 1.6); } });
    return choices;
  }

  _speak(text, npc, sound) {
    if (!text) return 0;
    const dur = Math.max(1, text.length * 0.06);
    if (this.world.settings?.voices !== false && canUseWebSpeech()) {
      speakText(text, {
        pitch: Math.max(0.5, Math.min(1.6, (npc.appearance?.voicePitch || 130) / 130)),
        rate: npc.appearance?.voiceRate || 0.95,
        volume: npc.appearance?.voiceVolume || 0.85,
        voiceIndex: npc.appearance?.voiceIndex, vp: npc.appearance?.vp, gender: npc.appearance?.gender,
      });
    } else if (this.world.barks) this.world.barks.play(npc, 'greet', { pan: 0 });
    return dur;
  }

  _enterBuilding(b, player) {
    this.inBuilding = b;
    player.hidden = true;
    this.world.emitEvent?.('entered_building', { x: b.x, z: b.z });
    this.world.onEnterBuilding?.(b, player);
    this.world.ui?.notify(`You're inside ${b.title || 'the ' + (b.kind || 'building')}. Walk back to the door and press E, or press Esc, to leave.`);
  }

  _insideUpdate(player) {
    if (player.exitRequested) {
      player.exitRequested = false;
      if (this.world.jail) {
        this.world.ui?.notify('You are in a police cell. Pay bail or wait until the next game day.', 'warn');
        return;
      }
      this.world.onExitBuilding?.(this.inBuilding, player);
      this.inBuilding = null;
      player.hidden = false;
      return;
    }
    // inside: the people who work here, the exit, and a bed at a guest house
    const room = this.world.room;
    if (!room) return;
    // in the police cell: the only thing to do is call the desk officer about bail
    if (this.world.jail) { this.current = { kind: 'jail' }; this.prompt = { text: 'Call the desk officer about bail', action: 'jail', short: 'Bail' }; return; }
    let best = null, bd = INTERACT_RANGE * INTERACT_RANGE;
    for (const npc of room.people) {
      if (room.custom && (room.custom.level || 0) !== (npc.level || 0)) continue;
      const d = (npc.x - player.x) ** 2 + (npc.z - player.z) ** 2;
      if (d < bd) { bd = d; best = { kind: 'npc', npc }; }
    }
    const de = room.custom && room.custom.level ? 1e9 : (room.exit.x - player.x) ** 2 + (room.exit.z - player.z) ** 2;
    if (de < bd * 1.3) { bd = de; best = { kind: 'exit' }; }
    if (room.bed) { const db = (room.bed.x - player.x) ** 2 + (room.bed.z - player.z) ** 2; if (db < 2.2 * 2.2 && db < bd) best = { kind: 'bed', cost: room.bed.cost, label: room.bed.label }; }
    for (const sp of room.spots || []) { const ds = (sp.x - player.x) ** 2 + (sp.z - player.z) ** 2; if (ds < (sp.r || 1.6) ** 2 && ds < bd * 2) { bd = Math.min(bd, ds); best = { kind: 'spot', spot: sp }; } }
    if (room.fridge) { const df = (room.fridge.x - player.x) ** 2 + (room.fridge.z - player.z) ** 2; if (df < 2.2 * 2.2 && df < bd) best = { kind: 'fridge' }; }
    if (best) { this.current = best; this.prompt = this._promptFor(best); }
  }

  _ownsProperty(b) {
    return !!b.propertyId && (this.world.settings?.ownedHomes || []).includes(b.propertyId);
  }

  _openFridge() {
    const ui = this.world.ui, storage = this.world.settings.homeStorage || (this.world.settings.homeStorage = { rice: 0, drinks: 0 });
    const refresh = () => {
      ui?.hideDialog();
      this._openFridge();
    };
    const change = (key, delta) => {
      storage[key] = Math.max(0, storage[key] + delta);
      this.world.game.dirty = true;
      ui?.notify(`${key === 'rice' ? 'Rice' : 'Drinks'} ${delta > 0 ? 'stored' : 'taken'} · ${storage[key]} left`, 'good');
      refresh();
    };
    const fakeNpc = { name: 'Fridge', occupation: { name: 'Home storage' } };
    const choices = [
      { label: `Store rice (${storage.rice})`, onSelect: () => change('rice', 1) },
      { label: `Store a drink (${storage.drinks})`, onSelect: () => change('drinks', 1) },
      { label: `Take rice (${storage.rice})`, onSelect: () => storage.rice > 0 ? change('rice', -1) : ui?.notify('No rice stored.', 'warn') },
      { label: `Take a drink (${storage.drinks})`, onSelect: () => storage.drinks > 0 ? change('drinks', -1) : ui?.notify('No drinks stored.', 'warn') },
      { label: 'Close', onSelect: () => ui?.hideDialog() },
    ];
    ui?.showDialog(fakeNpc, `Home storage · Rice ${storage.rice} · Drinks ${storage.drinks}`, choices);
  }

  sleep(player, hours = 8, cost) {
    if (!this.inBuilding) return false;
    const b = this.inBuilding;
    if (!['resid', 'hotel'].includes(b.kind)) return false;
    cost = cost ?? (b.kind === 'hotel' ? 100000 : 0);
    if (this.world.wallet.balance < cost) { this.world.ui?.notify('Cannot afford.', 'warn'); return false; }
    this.world.wallet.debit(cost, 'sleep');
    this.world.stats.fatigue = 0;
    this.world.skipHours?.(hours);
    this.world.ui?.notify(`Slept ${hours}h. ${cost ? `-${formatSLL(cost)}` : 'Home.'}`, 'good');
    return true;
  }
}
