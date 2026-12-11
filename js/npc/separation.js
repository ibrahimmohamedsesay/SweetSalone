// Keeps people from walking into each other: a small sideways push when someone is too close.
const MIN_GAP = 1.2;
const MAX_FORCE = 0.8;
const SIDE_STEP = 0.7;

export function separationForce(npc, neighbors) {
  let fx = 0, fz = 0;
  let count = 0;
  for (const other of neighbors) {
    if (other === npc || other.id === npc.id) continue;
    const dx = npc.x - other.x;
    const dz = npc.z - other.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > MIN_GAP * MIN_GAP) continue;
    if (d2 < 0.0001) {
      const a = Math.random() * Math.PI * 2;
      fx += Math.cos(a); fz += Math.sin(a);
      count++;
      continue;
    }
    const d = Math.sqrt(d2);
    const push = (MIN_GAP - d) / MIN_GAP;
    fx += (dx / d) * push;
    fz += (dz / d) * push;
    count++;
  }
  if (count === 0) return null;
  fx /= count; fz /= count;
  const mag = Math.hypot(fx, fz);
  if (mag < 0.001) return null;
  const scale = Math.min(MAX_FORCE, mag);
  return { dx: (fx / mag) * scale, dz: (fz / mag) * scale };
}

export function adjustStep(npc, desiredDx, desiredDz, neighbors) {
  const sep = separationForce(npc, neighbors);
  if (!sep) return { dx: desiredDx, dz: desiredDz };
  return { dx: desiredDx + sep.dx * SIDE_STEP, dz: desiredDz + sep.dz * SIDE_STEP };
}

export function groupFollow(npc, leader, dt) {
  if (!leader) return null;
  const dx = leader.x - npc.x;
  const dz = leader.z - npc.z;
  const d = Math.hypot(dx, dz);
  const targetGap = leader._groupGap || 1.5;
  if (d < targetGap * 0.8) return null;
  const excess = Math.min(1, (d - targetGap) / 4);
  return {
    target: { x: leader.x, z: leader.z },
    speedScale: 0.7 + excess * 0.6,
  };
}
