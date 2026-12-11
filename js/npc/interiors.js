// Simple interiors: bank hall, a home / guest-house room and a small shop.
import * as THREE from 'three';

// build into an existing group (used by the game when you walk in)
export function buildInteriorInto(g, building) {
  if (building.kind === 'bank') buildBankInterior(g, building);
  else if (building.kind === 'resid' || building.kind === 'hotel') buildHomeInterior(g, building);
  else buildShopInterior(g, building);
  return g;
}

export function buildInterior(scene, building) {
  const g = new THREE.Group();
  g.userData.cull = false;
  if (building.kind === 'bank') buildBankInterior(g, building);
  else if (building.kind === 'resid' || building.kind === 'hotel') buildHomeInterior(g, building);
  else buildShopInterior(g, building);
  scene.add(g);
  return g;
}

function buildBankInterior(g, b) {
  const w = 12, d = 10, h = 4;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ color: 0x8b8b8b, roughness: 0.6 }));
  floor.position.y = 0.05; g.add(floor);
  const wallM = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.9 });
  for (const [x, z, sx, sz] of [[0, -d/2, w, 0.2], [0, d/2, w, 0.2], [-w/2, 0, 0.2, d], [w/2, 0, 0.2, d]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), wallM);
    wall.position.set(x, h/2, z); g.add(wall);
  }
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), wallM);
  ceil.position.y = h; g.add(ceil);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, 0.8), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.5 }));
  counter.position.set(0, 0.55, -1); g.add(counter);
  for (let i = 0; i < 3; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 0.2), new THREE.MeshStandardMaterial({ color: 0x3a5a7a, roughness: 0.1, metalness: 0.4 }));
    win.position.set(-2.4 + i * 2.4, 2.2, -1.05); g.add(win);
  }
  for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0xb8b8b8, metalness: 0.7, roughness: 0.3 }));
    post.position.set(-1.5 + i * 1, 0.55, 1.5); g.add(post);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1), new THREE.MeshBasicMaterial({ color: 0x0b3d91 }));
  sign.position.set(0, 3.3, -1.06); g.add(sign);
}

function buildHomeInterior(g, b) {
  const big = b.kind === 'resid';
  const w = big ? 16 : 8, d = big ? 14 : 7, h = big ? 4 : 3;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.8 }));
  floor.position.y = 0.05; g.add(floor);
  const wallM = new THREE.MeshStandardMaterial({ color: 0xf0e0c0, roughness: 0.9 });
  for (const [x, z, sx, sz] of [[0, -d/2, w, 0.15], [0, d/2, w, 0.15], [-w/2, 0, 0.15, d], [w/2, 0, 0.15, d]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), wallM);
    wall.position.set(x, h/2, z); g.add(wall);
  }
  const bed = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2, 0.3, 3), new THREE.MeshStandardMaterial({ color: 0x4a3020 }));
  frame.position.y = 0.15; bed.add(frame);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.25, 2.9), new THREE.MeshStandardMaterial({ color: 0xdcdcdc }));
  mattress.position.y = 0.42; bed.add(mattress);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.15, 0.5), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pillow.position.set(0, 0.62, -1.1); bed.add(pillow);
  bed.position.set(big ? -5.5 : -2.5, 0, big ? -4.2 : -1.5); g.add(bed);
  const table = new THREE.Mesh(new THREE.BoxGeometry(big ? 2.2 : 1.2, 0.75, big ? 1.2 : 0.8), new THREE.MeshStandardMaterial({ color: 0x6b4f3a }));
  table.position.set(big ? 4 : 2, 0.375, big ? -4.5 : -2); g.add(table);
  for (const [x, z] of big ? [[2.8, -4.5], [5.2, -4.5], [4, -3.2]] : [[1.2, -2], [2.8, -2]]) {
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x4a3020 }));
    chair.position.set(x, 0.5, z + 0.7); g.add(chair);
  }
  const tv = new THREE.Group();
  const tvBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 0.14), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.35 }));
  tvBody.position.y = 0.36; tv.add(tvBody);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.98, .48), new THREE.MeshStandardMaterial({ color: 0x1b5c75, emissive: 0x143c50, emissiveIntensity: 0.45 }));
  screen.position.set(0, .36, .078); tv.add(screen);
  tv.position.set(big ? 4.5 : 2, .78, big ? -5.6 : -2); g.add(tv);
  const fridge = new THREE.Group();
  const fridgeBody = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.65, .85), new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: .55 }));
  fridgeBody.position.y = .825; fridge.add(fridgeBody);
  const fridgeDoor = new THREE.Mesh(new THREE.BoxGeometry(.92, 1.48, .08), new THREE.MeshStandardMaterial({ color: 0xf7f9fa, roughness: .45 }));
  fridgeDoor.position.set(0, .86, .465); fridge.add(fridgeDoor);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(.06, .55, .08), new THREE.MeshStandardMaterial({ color: 0x7f8c8d, metalness: .6 }));
  handle.position.set(.34, .9, .53); fridge.add(handle);
  fridge.position.set(big ? 6 : 2.8, 0, big ? 4.5 : 1.5); g.add(fridge);
  if (big) {
    const sofa = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.8, .55, 1.25), new THREE.MeshStandardMaterial({ color: 0x2e86c1, roughness: .75 }));
    seat.position.y = .55; sofa.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.25, .28), new THREE.MeshStandardMaterial({ color: 0x2e86c1, roughness: .75 }));
    back.position.set(0, 1.15, -.55); sofa.add(back);
    sofa.position.set(-3.5, 0, 3.8); g.add(sofa);
    const rug = new THREE.Mesh(new THREE.BoxGeometry(5.2, .025, 3.6), new THREE.MeshStandardMaterial({ color: 0x9b59b6, roughness: .95 }));
    rug.position.set(-3.5, .09, 2.2); g.add(rug);
    const kitchen = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.1, .8), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: .7 }));
    kitchen.position.set(4.2, .55, 4.6); g.add(kitchen);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.7, .12, 1), new THREE.MeshStandardMaterial({ color: 0xd9d9d9, roughness: .35, metalness: .15 }));
    counter.position.set(4.2, 1.14, 4.55); g.add(counter);
  }
}

function buildShopInterior(g, b) {
  const w = 6, d = 5, h = 3;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ color: 0xc0b090 }));
  floor.position.y = 0.05; g.add(floor);
  const wallM = new THREE.MeshStandardMaterial({ color: 0xf5ead0, roughness: 0.9 });
  for (const [x, z, sx, sz] of [[0, -d/2, w, 0.15], [0, d/2, w, 0.15], [-w/2, 0, 0.15, d], [w/2, 0, 0.15, d]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), wallM);
    wall.position.set(x, h/2, z); g.add(wall);
  }
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 0.6), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
  counter.position.set(0, 0.5, -1.5); g.add(counter);
  const colors = [0xc0392b, 0x27ae60, 0xf39c12, 0x2e86c1, 0xe74c3c, 0x8e44ad];
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i < 8; i++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.15), new THREE.MeshStandardMaterial({ color: colors[Math.floor(Math.random() * colors.length)] }));
      box.position.set(-2 + i * 0.5, 0.5 + s * 0.4, -2.3); g.add(box);
    }
  }
}
