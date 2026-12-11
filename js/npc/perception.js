// What a townsperson can see (vision cone, blocked by buildings) and hear.
import { hitsSolid } from '../buildings.js?v=3';

export class Perception {
  constructor(cfg = {}) {
    this.visionRange = cfg.visionRange ?? 22;
    this.visionFov   = cfg.visionFov   ?? Math.PI * 0.85;
    this.hearingRange = cfg.hearingRange ?? 14;
  }

  see(npc, entities) {
    const out = [];
    const cosHalf = Math.cos(this.visionFov / 2);
    const fx = Math.sin(npc.yaw), fz = Math.cos(npc.yaw);
    const R2 = this.visionRange * this.visionRange;
    for (const e of entities) {
      if (e.id === npc.id) continue;
      const dx = e.x - npc.x, dz = e.z - npc.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > R2 || d2 < 0.01) continue;
      const d = Math.sqrt(d2);
      const ax = dx / d, az = dz / d;
      if (ax * fx + az * fz < cosHalf) continue;
      let blocked = false;
      for (let s = 1; s < 4; s++) {
        const t = s / 4;
        if (hitsSolid(npc.x + dx * t, npc.z + dz * t, 0.3)) { blocked = true; break; }
      }
      if (blocked) continue;
      out.push({ id: e.id, x: e.x, z: e.z, dist: d, angle: Math.atan2(dx, dz) });
    }
    return out;
  }

  hear(npc, sounds) {
    const out = [];
    for (const s of sounds) {
      const d = Math.hypot(s.x - npc.x, s.z - npc.z);
      if (d > this.hearingRange * (s.intensity ?? 1)) continue;
      out.push({ x: s.x, z: s.z, dist: d, kind: s.kind, intensity: s.intensity ?? 1 });
    }
    return out;
  }
}
