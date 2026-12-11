// Poda-poda apprentices and okada riders calling out their destinations ("Kissy! Kissy!", "We dey go Lumley!").
// Destinations depend on where in Sierra Leone the vehicle is. The text also shows above the vehicle.
import { speak } from '../npc/voice.js';
import { unproject } from '../geo.js';

const ROUTE_GROUPS = {
  east:    ['Kissy', 'Calaba Town', 'Wellington', 'Grafton', 'Jui', 'Waterloo', 'Tombo', 'Eastern Police', 'Shell'],
  west:    ['Lumley', 'Aberdeen', 'Lakka', 'Tokeh', 'York', 'Bathurst', 'Congo Cross'],
  central: ['Circular Road', 'Wilberforce', 'Regent', 'Siaka Stevens Street', 'Wallace Johnson', 'PZ'],
  north:   ['Lunsar', 'Makeni', 'Port Loko', 'Kambia', 'Magburaka'],
  south:   ['Bo', 'Kenema', 'Moyamba', 'Pujehun'],
};

const SHOUT_TEMPLATES = [
  (dest) => `${dest}! ${dest}!`,
  (dest) => `We dey go ${dest}!`,
  (dest) => `Come on, come on, ${dest}!`,
  (dest) => `${dest}, one space left!`,
  (dest) => `Last one for ${dest}!`,
];

const STREET_CALLS = [
  'Plenty space, plenty space!',
  'One more, one more!',
  'Full up, we dey go!',
  'Yes boss, where you dey go?',
  'Okada, okada!',
  'Small small, small small!',
];

// which group of destinations a vehicle at game position (x, z) calls out, from its real longitude/latitude
function groupFor(x, z) {
  const [lon, lat] = unproject(x, z);
  const km = Math.hypot((lon + 13.235) * 110, (lat - 8.462) * 110);
  if (km < 16) {                      // Freetown and the peninsula
    if (lon > -13.215) return 'east';
    if (lon < -13.252) return 'west';
    return Math.random() < 0.6 ? 'central' : Math.random() < 0.5 ? 'east' : 'west';
  }
  return lat > 8.55 ? 'north' : 'south';
}

export class EngineBarks {
  constructor(world, options = {}) {
    this.world = world;
    this.sound = world.sound;
    this.volumeScale = options.volumeScale ?? 0.8;
    this.enabled = options.enabled ?? true;
    this.minInterval = options.minInterval ?? 4.5;
    this.maxDistance = options.maxDistance ?? 65;
    this.cooldowns = new Map();
  }

  update(dt, env) {
    if (!this.enabled || !this.sound?.ac) return;
    const vehicles = this.world.vehicles?.list || this.world.vehicles?.driving?.vehicles || [];
    const player = env.player;
    if (!player) return;
    for (const v of vehicles) {
      if (v.type !== 'poda_poda' && v.type !== 'poda' && v.type !== 'okada') continue;
      if (v.driver === 'player' || v === this.world.playerVehicle?.()) continue;
      if (v.id === undefined) v.id = `veh_${EngineBarks._ids = (EngineBarks._ids || 0) + 1}`;
      const nextAt = this.cooldowns.get(v.id) || 0;
      if (env.time < nextAt) continue;
      const d = Math.hypot(v.x - player.x, v.z - player.z);
      if (d > this.maxDistance) continue;
      const speedFactor = v.speed < 2 ? 1.2 : v.speed < 6 ? 0.6 : 0.15;
      if (Math.random() > dt * 0.5 * speedFactor) continue;
      this._shout(v, player, d);
      const base = v.type === 'poda_poda' || v.type === 'poda' ? 5 : 7;
      this.cooldowns.set(v.id, env.time + base + Math.random() * 4);
    }
  }

  _shout(v, player, dist) {
    const destGroup = groupFor(v.x, v.z);
    const destinations = ROUTE_GROUPS[destGroup];
    const dest = destinations[Math.floor(Math.random() * destinations.length)];
    const phrase = Math.random() < 0.7
      ? SHOUT_TEMPLATES[Math.floor(Math.random() * SHOUT_TEMPLATES.length)](dest)
      : STREET_CALLS[Math.floor(Math.random() * STREET_CALLS.length)];
    const pan = this._pan(v.x, v.z, player);
    const gain = Math.max(0.05, 1 - dist / this.maxDistance) * this.volumeScale;
    const pitch = v.type === 'poda_poda' || v.type === 'poda' ? 175 + Math.random() * 40 : 130 + Math.random() * 30;
    speak(this.sound, phrase, { kind: 'male', pitch, pan, gain, speed: 1.05 + Math.random() * 0.15 });
    if (this.world.onBarkShout) this.world.onBarkShout({ vehicle: v.id, phrase, x: v.x, z: v.z, v });
  }

  _pan(x, z, player) {
    const dx = x - player.x, dz = z - player.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.5) return 0;
    const px = Math.sin(player.yaw || 0), pz = Math.cos(player.yaw || 0);
    const cross = px * dz - pz * dx;
    return Math.max(-1, Math.min(1, cross / (d + 3)));
  }

  greetBoarder() {
    if (!this.sound?.ac) return;
    const prompts = ['Yes boss, where you dey go?', 'Come in, come in, plenty space!', 'Where you dey stop?'];
    speak(this.sound, prompts[Math.floor(Math.random() * prompts.length)], { kind: 'male', pitch: 180, pan: 0, gain: 0.7 });
  }
}
