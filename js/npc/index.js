// Entry point for the townspeople: create the crowd once, then update it every frame.
import { navgraph } from './navgraph.js?v=3';
import { CrowdManager } from './manager.js?v=4';
import { NPCRenderer } from './render.js?v=3';

let manager = null;
let renderer = null;

export function initNPCs(world, scene) {
  navgraph.build();
  manager = new CrowdManager(world);
  world.crowd = manager;
  renderer = new NPCRenderer(scene);
  return manager;
}

export function updateNPCs(dt, world) {
  if (!manager) return;
  const env = {
    time: world.time,
    hour: world.hours ?? ((world.time / 3600) % 24 + 24) % 24,
    player: world.player,
    playerVehicle: world.playerVehicle?.(),
    weather: world.weather,
    sound: world.sound,
    district: world.district,
    crowd: manager,
    entities: [],
    audioEvents: [],
  };
  world.npcEnv = env;
  manager.update(dt, env);
  renderer.update(manager);
}

export function playerInteract(npcId, kind, payload) {
  manager?.playerInteract(npcId, kind, payload);
}

export function emitEvent(kind, data) { manager?.emitEvent(kind, data); }
export function getCrowd() { return manager; }
