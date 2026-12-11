// Scheduled sound signals around the city: the call to prayer from mosques, church bells, school bells,
// market bells and a short anthem phrase near State House. Places come from the game's mosques, churches,
// schools and market stalls (world.signalPlaces), timed by the in-game clock.
import { playAdhan, playChurchBell, playSchoolBell, playMarketBell, playAnthemHint } from './signals.js';

const SIGNAL_RANGE = 220;
const SIGNAL_MIN_GAIN = 0.02;

export class AmbientZones {
  constructor(world, sound) {
    this.world = world; this.sound = sound;
    this.zones = []; this.dayIndex = -1;
    this.enabled = true; this.volumeScale = 1.0;
    this._discovered = false; this._queue = [];
    this._lastFire = 0;
  }

  init() {
    if (this._discovered) return;
    this._discovered = true;
    const ms = this.world.musicSpots || [];
    for (const m of ms) {
      if (m.kind === 'mosque') this.zones.push({ x: m.x, z: m.z, kind: 'mosque', lastFired: {} });
      else if (m.kind === 'church') this.zones.push({ x: m.x, z: m.z, kind: 'church', lastFired: {} });
    }
    // places the game itself knows about: real school buildings, the cathedral, State House (anthem) ...
    let schoolCount = 0;
    for (const p of this.world.signalPlaces || []) {
      if (this.zones.some(z => z.kind === p.kind && Math.hypot(z.x - p.x, z.z - p.z) < 30)) continue;
      this.zones.push({ x: p.x, z: p.z, kind: p.kind, lastFired: {} });
      if (p.kind === 'school') schoolCount++;
    }
    const buildings = this.world.buildings || [];
    for (const b of buildings) {
      if (schoolCount >= 8) break;
      if (b.zt === 'campus' || (b.zt === 'cbd' && b.w > 22 && schoolCount < 3)) {
        this.zones.push({ x: b.x, z: b.z, kind: 'school', lastFired: {} });
        schoolCount++;
        if (schoolCount >= 8) break;
      }
    }
    let i = 0;
    while (schoolCount < 3 && i < buildings.length) {
      const b = buildings[i++];
      if (b.w > 15) { this.zones.push({ x: b.x, z: b.z, kind: 'school', lastFired: {} }); schoolCount++; }
    }
    const stalls = this.world.stalls || [];
    if (stalls.length > 20) {
      const clusters = new Map();
      for (const s of stalls) {
        const k = `${Math.floor(s.x / 100)}_${Math.floor(s.z / 100)}`;
        if (!clusters.has(k)) clusters.set(k, { x: 0, z: 0, n: 0 });
        const c = clusters.get(k); c.x += s.x; c.z += s.z; c.n++;
      }
      for (const c of clusters.values()) if (c.n >= 5) this.zones.push({ x: c.x / c.n, z: c.z / c.n, kind: 'market', lastFired: {} });
    }
    console.log(`[AmbientZones] ${this.zones.length} zones registered`);
  }

  update(dt, env) {
    if (!this.enabled || !this.sound || !this.sound.ac) return;
    const hour = env.hour;
    const day = env.day ?? Math.floor(env.time / 86400);   // the game passes its own day counter
    const dow = (day + 6) % 7;
    for (const zone of this.zones) {
      const sched = SIGNALS_BY_KIND[zone.kind];
      if (!sched) continue;
      for (const ev of sched) {
        if (!ev.hours.includes(Math.floor(hour))) continue;
        if (ev.days && !ev.days.includes(dow)) continue;
        const key = `${ev.id}_d${day}_h${Math.floor(hour)}`;
        if (zone.lastFired[key]) continue;
        if (zone.day !== day) { zone.lastFired = {}; zone.day = day; }
        zone.lastFired[key] = true;
        const pos = this._panGain(zone.x, zone.z, env.player);
        if (!pos) continue;
        this._queue.push({ zone, ev, pan: pos.pan, gain: pos.gain });
      }
    }
    if (this._queue.length && env.time - this._lastFire > 0.2) {
      this._lastFire = env.time;
      this._fire(this._queue.shift());
    }
  }

  _panGain(x, z, player) {
    if (!player) return { pan: 0, gain: 0.3 };
    const dx = x - player.x, dz = z - player.z;
    const d = Math.hypot(dx, dz);
    if (d > SIGNAL_RANGE) return null;
    const gain = Math.max(SIGNAL_MIN_GAIN, 1 - (d / SIGNAL_RANGE)) ** 1.4;
    if (gain < SIGNAL_MIN_GAIN) return null;
    const px = Math.sin(player.yaw || 0), pz = Math.cos(player.yaw || 0);
    const cross = px * dz - pz * dx;
    const pan = d < 0.5 ? 0 : Math.max(-1, Math.min(1, cross / (d + 2)));
    return { pan, gain: gain * this.volumeScale };
  }

  _fire({ zone, ev, pan, gain }) {
    const common = { pan, gain };
    let dur = 0;
    switch (ev.signal) {
      case 'adhan_fajr': dur = playAdhan(this.sound, { ...common, kind: 'fajr' }); break;
      case 'adhan_normal': dur = playAdhan(this.sound, common); break;
      case 'church_bell': dur = playChurchBell(this.sound, common); break;
      case 'school_bell': dur = playSchoolBell(this.sound, { ...common, gain: gain * 0.8 }); break;
      case 'market_bell': dur = playMarketBell(this.sound, common); break;
      case 'anthem': dur = playAnthemHint(this.sound, common); break;
    }
    if (this.world.onAmbientSignal) {
      this.world.onAmbientSignal({ kind: zone.kind, signal: ev.signal, x: zone.x, z: zone.z, duration: dur });
    }
  }

  setVolume(v) { this.volumeScale = v; }
  setEnabled(on) { this.enabled = on; }
}

const SIGNALS_BY_KIND = {
  mosque: [
    { id: 'fajr', hours: [5], signal: 'adhan_fajr' },
    { id: 'dhuhr', hours: [13], signal: 'adhan_normal' },
    { id: 'asr', hours: [16], signal: 'adhan_normal' },
    { id: 'maghrib', hours: [19], signal: 'adhan_normal' },
    { id: 'isha', hours: [20], signal: 'adhan_normal' },
  ],
  church: [
    { id: 'sunday_service', hours: [8, 9], signal: 'church_bell', days: [6] },
    { id: 'evening_call', hours: [18], signal: 'church_bell' },
    { id: 'midweek', hours: [18], signal: 'church_bell', days: [2] },
  ],
  school: [
    { id: 'school_start', hours: [7, 8], signal: 'school_bell', days: [0, 1, 2, 3, 4] },
    { id: 'recess', hours: [10], signal: 'school_bell', days: [0, 1, 2, 3, 4] },
    { id: 'lunch', hours: [12], signal: 'school_bell', days: [0, 1, 2, 3, 4] },
    { id: 'school_end', hours: [15], signal: 'school_bell', days: [0, 1, 2, 3, 4] },
  ],
  market: [
    { id: 'market_open', hours: [6], signal: 'market_bell' },
    { id: 'market_close', hours: [19], signal: 'market_bell' },
  ],
  anthem: [
    { id: 'daily_anthem', hours: [8], signal: 'anthem' },
  ],
};
