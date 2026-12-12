// Townspeople stopping to talk to each other: greetings, gossip, market prices, work and family, in Krio.
// Their lines show as speech bubbles; you can overhear them as you walk past.
import { generateLine } from './dialogue.js';
import { speakText, canUseWebSpeech } from './speech.js';

const CONV_TEMPLATES = [
  { kind: 'greet',  weight: 3, a: ['How di body?', 'We dey-o.', 'You good?'], b: ['We dey.', 'Fine, thank God.', 'Body fine.'] },
  { kind: 'gossip', weight: 2, a: ['You hear about {subject}?', 'Them say {subject}...', 'You see {subject} yesterday?'], b: ['Ah, true?', 'No, wetin happen?', 'God, this place.'] },
  { kind: 'market', weight: 2, a: ['Fish price high today.', 'Rice don go up again.', 'You buy your own?'], b: ['Yes, too much.', 'I manage small.', 'Them say go down next week.'] },
  { kind: 'work',   weight: 1, a: ['Work today hard?', 'You closing now?', 'Boss fine?'], b: ['Work hard-o.', 'I dey go small.', 'As usual.'] },
  { kind: 'family', weight: 1, a: ['How the children?', 'Your mama fine?', 'Family good?'], b: ['Them dey fine.', 'Thank God.', 'All good.'] },
];

export class ConversationManager {
  constructor(world) {
    this.world = world;
    this.active = new Map();
    this.completed = [];
    this.overheard = [];
    this.nextScan = 0;
  }

  update(dt, env) {
    const now = env.time;
    for (const [key, c] of this.active) {
      if (c.a.dead || c.b.dead) { this._end(key, c, env); continue; }
      c.timer -= dt;
      if (c.aSays && now > c.aSays.until) c.aSays = null;
      if (c.bSays && now > c.bSays.until) c.bSays = null;
      if (!c.aSays && !c.bSays && c.lines.length) {
        const speaker = c.turnSpeaker = c.turnSpeaker === 'a' ? 'b' : 'a';
        const line = c.lines.shift();
        const npc = speaker === 'a' ? c.a : c.b;
        this._speak(npc, line, now);
        if (speaker === 'a') c.aSays = npc.speaking; else c.bSays = npc.speaking;
        c.timer = 0.4 + line.length * 0.02;
      }
      if (!c.lines.length && !c.aSays && !c.bSays && c.timer <= 0) this._end(key, c, env);
      else if (now - c.start > 30) this._end(key, c, env);
    }
    if (now > this.nextScan) { this.nextScan = now + 1.2; this._scan(env); }
    if (this.overheard.length > 30) this.overheard.splice(0, this.overheard.length - 30);
  }

  _scan(env) {
    const crowd = env.crowd;
    if (!crowd) return;
    const near = [];
    for (const npc of crowd.renderables()) {
      if (npc.currentActivity !== 'idle' && npc.currentActivity !== 'social' && npc.currentActivity !== 'wander') continue;
      if (npc.speaking && npc.speaking.until > env.time) continue;
      if (npc.mode || npc.busyUntil > env.time || !npc.p) continue;
      const d = Math.hypot(npc.x - env.player.x, npc.z - env.player.z);
      if (d < 25) near.push(npc);
    }
    for (let i = 0; i < near.length; i++) {
      for (let j = i + 1; j < near.length; j++) {
        const a = near[i], b = near[j];
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        if (this.active.has(key)) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) < 3.5) this._start(a, b, key, env);
      }
    }
  }

  _start(a, b, key, env) {
    const affinity = a.relationships.score(b.id) + b.relationships.score(a.id) + a.traits.sociability * 0.3;
    if (affinity < -0.5) return;
    const candidates = CONV_TEMPLATES.filter(t => t.kind !== 'gossip' || Math.random() < 0.4);
    let total = 0;
    for (const t of candidates) total += t.weight;
    let r = Math.random() * total, tmpl = candidates[0];
    for (const t of candidates) { r -= t.weight; if (r <= 0) { tmpl = t; break; } }
    const subject = this._pickSubject(a, b, env);
    const lines = [];
    const aLines = tmpl.a.map(l => l.replace('{subject}', subject));
    const bLines = tmpl.b.map(l => l.replace('{subject}', subject));
    lines.push(aLines[Math.floor(Math.random() * aLines.length)]);
    lines.push(bLines[Math.floor(Math.random() * bLines.length)]);
    if (Math.random() < 0.5) {
      lines.push(aLines[Math.floor(Math.random() * aLines.length)]);
      lines.push(bLines[Math.floor(Math.random() * bLines.length)]);
    }
    a.yaw = Math.atan2(b.x - a.x, b.z - a.z);
    b.yaw = Math.atan2(a.x - b.x, a.z - b.z);
    a.busyUntil = b.busyUntil = env.time + 30;    // stand still and talk (cleared when the chat ends)
    this.active.set(key, { key, a, b, lines, kind: tmpl.kind, start: env.time, timer: 0.5, turnSpeaker: 'b', aSays: null, bSays: null });
    a.relationships.addTrust(b.id, 0.05);
    b.relationships.addTrust(a.id, 0.05);
    a.needs.social = Math.max(0, a.needs.social - 0.15);
    b.needs.social = Math.max(0, b.needs.social - 0.15);
  }

  _pickSubject(a, b, env) {
    const subjects = ['the police', 'the new road', 'the president', 'the rain', 'that shop', 'the market', 'the school', 'my neighbor', 'the price of rice'];
    return subjects[Math.floor(Math.random() * subjects.length)];
  }

  _speak(npc, text, now) {
    const dur = Math.max(1.2, text.length * 0.055);
    npc.say(text, dur);
    const p0 = this.world.player, near = p0 ? Math.max(0, 1 - Math.hypot(npc.x - p0.x, npc.z - p0.z) / 25) : 0.5;
    if (this.world.settings?.voices !== false && canUseWebSpeech()) {
      speakText(text, {
        pitch: Math.max(.5, Math.min(1.6, (npc.appearance?.voicePitch || 130) / 130)),
        rate: npc.appearance?.voiceRate || .95,
        volume: (npc.appearance?.voiceVolume || .7) * near,
        voiceIndex: npc.appearance?.voiceIndex, vp: npc.appearance?.vp, gender: npc.appearance?.gender, ambient: true,
      });
    } else if (this.world.sound) this.world.sound.oneShot('talk', (0.5 + Math.random() * .2) * near, this._pan(npc));
    const p = this.world.player;
    if (p && Math.hypot(npc.x - p.x, npc.z - p.z) < 15) this.overheard.push({ from: npc.name, text, time: now });
  }

  _pan(npc) {
    const p = this.world.player;
    if (!p) return 0;
    const dx = npc.x - p.x, dz = npc.z - p.z, d = Math.hypot(dx, dz);
    return d < 0.1 ? 0 : Math.max(-1, Math.min(1, (Math.sin(p.yaw) * dz - Math.cos(p.yaw) * dx) / (d + 1)));
  }

  _end(key, c, env) {
    c.a.busyUntil = c.b.busyUntil = 0;
    if (c.kind === 'gossip') {
      for (const npc of [c.a, c.b]) {
        npc.memory.add({ time: env.time, kind: 'heard_gossip', who: 'rumor', valence: (Math.random() - 0.5) * 0.4 });
      }
    }
    this.completed.push(c);
    if (this.completed.length > 100) this.completed.shift();
    this.active.delete(key);
  }

  lastOverheard() { return this.overheard[this.overheard.length - 1]; }
  overheardSince(t) { return this.overheard.filter(o => o.time >= t); }
}
