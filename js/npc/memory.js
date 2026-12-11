// What each townsperson remembers (seeing you, being greeted, gifts, arguments) and how much they trust others.
export const EVENT = {
  SAW_PLAYER:     'saw_player',
  PLAYER_GREETED: 'player_greeted',
  PLAYER_HIT:     'player_hit',
  PLAYER_GAVE:    'player_gave',
  MET_NPC:        'met_npc',
  HELPED_NPC:     'helped_npc',
  ARGUED:         'argued',
  WITNESS:        'witness',
};

export class Memory {
  constructor(capacity = 60) { this.capacity = capacity; this.events = []; }
  add(ev) { this.events.push(ev); if (this.events.length > this.capacity) this.events.shift(); }
  recent(kind, windowSec = 300, now = 0) {
    const lo = now - windowSec;
    const out = [];
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      if (e.time < lo) break;
      if (e.kind === kind) out.push(e);
    }
    return out;
  }
  valenceToward(whoId) {
    let v = 0, n = 0;
    for (const e of this.events) if (e.who === whoId) { v += e.valence; n++; }
    return n ? Math.max(-1, Math.min(1, v / n)) : 0;
  }
}

export class Relationships {
  constructor() { this.map = new Map(); }
  get(id) {
    let r = this.map.get(id);
    if (!r) this.map.set(id, r = { trust: 0, familiarity: 0, lastSeen: -Infinity });
    return r;
  }
  addTrust(id, delta) {
    const r = this.get(id);
    r.trust = Math.max(-1, Math.min(1, r.trust + delta));
  }
  touch(id, time) {
    const r = this.get(id);
    r.familiarity = Math.min(1, r.familiarity + 0.05);
    r.lastSeen = time;
  }
  score(id) {
    const r = this.map.get(id);
    if (!r) return 0;
    return r.trust * 0.7 + r.familiarity * 0.3;
  }
}
