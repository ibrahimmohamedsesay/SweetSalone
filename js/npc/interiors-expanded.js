// Detailed interiors: police station (with a cell), mosque (carpet, mihrab, lamps), church (pews, altar, cross),
// classroom, clinic ward and a bar.
import * as THREE from 'three';

const mat = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

function floor(g, w, d, color = 0x8b8b8b, y = 0.05) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), mat(color, 0.7));
  m.position.y = y; m.receiveShadow = true; g.add(m);
}
function walls(g, w, d, h, color = 0xe8e0d0) {
  const wm = mat(color, 0.9);
  for (const [x, z, sx, sz] of [[0, -d/2, w, 0.2], [0, d/2, w, 0.2], [-w/2, 0, 0.2, d], [w/2, 0, 0.2, d]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), wm);
    wall.position.set(x, h/2, z); wall.receiveShadow = true; g.add(wall);
  }
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), wm);
  ceil.position.y = h; g.add(ceil);
}
function sign(g, text, w, h, color = 0x0b3d91, fg = '#ffffff', x = 0, y = 3.3, z = 0, ry = 0) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = Math.max(32, Math.round(512 * h / w));
  const c = cv.getContext('2d');
  c.fillStyle = `#${color.toString(16).padStart(6, '0')}`; c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = fg; c.font = `bold ${Math.round(cv.height * 0.55)}px sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, cv.width / 2, cv.height / 2);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry; g.add(m);
}

function buildPoliceInterior(g, b) {
  const W = 14, D = 12, H = 4;
  floor(g, W, D, 0x8a8a8a);
  walls(g, W, D, H, 0xe0dcc8);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 0.8), mat(0x4a3020));
  counter.position.set(0, 0.55, -2); g.add(counter);
  const pc = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.4), mat(0x1a1a1a));
  pc.position.set(-1, 1.35, -2); g.add(pc);
  for (let i = 0; i < 4; i++) { const ch = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), mat(0x4a3020)); ch.position.set(-W/2 + 1.2 + i * 0.8, 0.225, 2.5); g.add(ch); }
  sign(g, 'WANTED', 3, 1.4, 0x2c0f0f, '#f0e0c0', 0, 2.4, -D/2 + 0.11);
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), mat(0x555555, 0.6));
    p.position.set(-1.5 + i * 1.0, 1.5, -D/2 + 0.11); g.add(p);
  }
  // the cell sits in the back-right corner, so the front desk can be reached
  const cellW = 4, cellD = 3, cx = W/2 - cellW/2 - 0.25, cz = -D/2 + cellD/2 + 0.3;
  for (const [x, z, sx, sz] of [[-cellW/2, 0, 0.15, cellD], [0, -cellD/2, cellW, 0.15]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, 3.2, sz), mat(0x2a2a2a, 0.9));
    wall.position.set(cx + x, 1.6, cz + z); g.add(wall);
  }
  for (let i = 0; i < 8; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), mat(0x3a3a3a, 0.5, 0.7));
    bar.position.set(cx - cellW/2 + 0.3 + i * (cellW - 0.6) / 7, 1.6, cz + cellD/2); g.add(bar);
  }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 0.7), mat(0x3a3020));
  bench.position.set(cx + 0.3, 0.2, cz - 0.8); g.add(bench);
  sign(g, 'POLICE STATION', 5, 0.9, 0x0b2545, '#fff', 0, 3.6, D/2 - 0.11, Math.PI);
  g.userData.kind = 'police';
}

function buildMosqueInterior(g, b) {
  const W = 18, D = 14, H = 6;
  floor(g, W, D, 0x4a3520);
  walls(g, W, D, H, 0xf0ead8);
  const carpetTex = document.createElement('canvas');
  carpetTex.width = 512; carpetTex.height = 512;
  const cc = carpetTex.getContext('2d');
  cc.fillStyle = '#7a2018'; cc.fillRect(0, 0, 512, 512);
  cc.strokeStyle = '#d4a760'; cc.lineWidth = 4;
  for (let i = 1; i < 8; i++) {
    cc.beginPath(); cc.moveTo(0, i * 64); cc.lineTo(512, i * 64); cc.stroke();
    cc.beginPath(); cc.moveTo(i * 64, 0); cc.lineTo(i * 64, 512); cc.stroke();
  }
  const carpetMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(carpetTex), roughness: 0.95 });
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, D - 0.6).rotateX(-Math.PI / 2), carpetMat);
  carpet.position.y = 0.11; g.add(carpet);   // just above the floor slab (it was hidden under it at 0.02)
  const nicheShape = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 0.3), mat(0xe8d9a8));
  nicheShape.position.set(0, 2, -D/2 + 0.16); g.add(nicheShape);
  const archShape = new THREE.Shape();
  archShape.moveTo(-1, 0); archShape.lineTo(-1, 3);
  archShape.quadraticCurveTo(0, 4.8, 1, 3); archShape.lineTo(1, 0); archShape.lineTo(-1, 0);
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.15, bevelEnabled: false });
  const arch = new THREE.Mesh(archGeo, mat(0xd4a760, 0.6, 0.2));
  arch.position.set(0, 0, -D/2 + 0.33); g.add(arch);   // in front of the niche so it shows
  for (let i = 0; i < 4; i++) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2, 6), mat(0x2a2a2a));
    pole.position.set(-W/2 + 3 + i * (W - 6) / 3, H - 1, 0); g.add(pole);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffddaa, emissive: 0xffaa55, emissiveIntensity: 0.7 }));
    lamp.position.set(-W/2 + 3 + i * (W - 6) / 3, H - 2, 0); g.add(lamp);
    const pl = new THREE.PointLight(0xffaa55, 0.6, 8); pl.position.copy(lamp.position); g.add(pl);
  }
  sign(g, 'MASJID', 4, 0.8, 0x1e8449, '#fff', 0, 3.5, D/2 - 0.11, Math.PI);
  g.userData.kind = 'mosque';
}

function buildChurchInterior(g, b) {
  const W = 12, D = 22, H = 6;
  floor(g, W, D, 0x6b5444);
  walls(g, W, D, H, 0xf0ead8);
  const aisle = new THREE.Mesh(new THREE.PlaneGeometry(2, D - 2).rotateX(-Math.PI / 2), mat(0x7a1818, 0.9));
  aisle.position.set(0, 0.03, 0); g.add(aisle);
  for (let row = 0; row < 8; row++) {
    for (const side of [-1, 1]) {
      const pew = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.1, 0.5), mat(0x5a3520));
      seat.position.y = 0.5; pew.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.7, 0.1), mat(0x5a3520));
      back.position.set(0, 0.9, -0.25); pew.add(back);
      pew.position.set(side * 2.8, 0, -D/2 + 3 + row * 2); g.add(pew);
    }
  }
  const altar = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1.2), mat(0x4a3020));
  altar.position.set(0, 0.5, -D/2 + 2); g.add(altar);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2, 0.15), mat(0xd4a760, 0.5, 0.5));
  crossV.position.set(0, 2.5, -D/2 + 1.5); g.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.15, 0.15), mat(0xd4a760, 0.5, 0.5));
  crossH.position.set(0, 3.0, -D/2 + 1.5); g.add(crossH);
  sign(g, 'CHURCH', 3.5, 0.7, 0x8a1818, '#fff', 0, 4.2, D/2 - 0.11, Math.PI);
  g.userData.kind = 'church';
}

function buildSchoolInterior(g, b) {
  const W = 10, D = 10, H = 3.5;
  floor(g, W, D, 0xc0a888);
  walls(g, W, D, H, 0xf5ead0);
  const board = new THREE.Mesh(new THREE.BoxGeometry(6, 2.5, 0.1), mat(0x1a3a2a, 0.9));
  board.position.set(0, 2, -D/2 + 0.06); g.add(board);
  const tdesk = new THREE.Mesh(new THREE.BoxGeometry(2, 0.9, 0.8), mat(0x6b4423));
  tdesk.position.set(0, 0.45, -D/2 + 1.5); g.add(tdesk);
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 3; c++) {
      const desk = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.6), mat(0x8a6a4a));
      top.position.y = 0.72; desk.add(top);
      for (const [dx, dz] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), mat(0x4a3020));
        leg.position.set(dx, 0.36, dz); desk.add(leg);
      }
      desk.position.set(-3 + c * 3, 0, -D/2 + 4 + r * 1.4); g.add(desk);
    }
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, .3), mat(0x6b4423));
  shelf.position.set(W / 2 - .5, 1.05, -D / 2 + .25); g.add(shelf);
  for (let i = 0; i < 12; i++) {
    const book = new THREE.Mesh(new THREE.BoxGeometry(.16, .45 + (i % 3) * .08, .22),
      mat([0x1a5f8a, 0x8a2a2a, 0x2a7a3a, 0xd4a760][i % 4]));
    book.position.set(W / 2 - 1.35 + (i % 4) * .48, .55 + Math.floor(i / 4) * .52, -D / 2 + .48);
    g.add(book);
  }
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 2.4, 8), mat(0xb8b8b8, .35, .7));
  pole.position.y = 1.2; flag.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .72), mat(0x1eb53a, .7));
  cloth.position.set(.58, 1.95, 0); flag.add(cloth);
  flag.position.set(-W / 2 + .35, 0, D / 2 - 1); g.add(flag);
  sign(g, 'CLASS 4B', 2.5, 0.5, 0x1a4a2a, '#fff', 0, 3.2, D/2 - 0.11, Math.PI);
  g.userData.kind = 'school';
}

function buildClinicInterior(g, b) {
  const W = 12, D = 14, H = 3.5;
  floor(g, W, D, 0xdddddd);
  walls(g, W, D, H, 0xf5f5f0);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(4, 1.05, 0.8), mat(0x9a9a9a));
  desk.position.set(0, 0.525, -D/2 + 2); g.add(desk);
  for (let i = 0; i < 4; i++) {
    const bed = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 2.2), mat(0xdddddd, 0.5, 0.6));
    frame.position.y = 0.5; bed.add(frame);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.15, 2), mat(0xffffff));
    mattress.position.y = 0.72; bed.add(mattress);
    bed.position.set(-W/2 + 2.5 + (i % 2) * 5, 0, -D/2 + 5 + Math.floor(i / 2) * 3.5); g.add(bed);
  }
  sign(g, 'CLINIC', 3.5, 0.7, 0x8a2a2a, '#fff', 0, 3, D/2 - 0.11, Math.PI);
  g.userData.kind = 'clinic';
}

function buildBarInterior(g, b) {
  const W = 10, D = 8, H = 3.2;
  floor(g, W, D, 0x3a2a1a);
  walls(g, W, D, H, 0x5a3a2a, 0.85);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 0.7), mat(0x6a4020));
  counter.position.set(0, 0.55, -2.5); g.add(counter);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 0.8), mat(0x8a6a4a));
  counterTop.position.set(0, 1.14, -2.5); g.add(counterTop);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 0.3), mat(0x3a2010));
  shelf.position.set(0, 1.2, -D/2 + 0.2); g.add(shelf);
  for (let s = 0; s < 3; s++) {
    for (let i = 0; i < 12; i++) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 6),
        new THREE.MeshStandardMaterial({ color: [0x2a8a4a, 0x8a2a2a, 0x6a4a2a, 0x2a4a8a, 0xa0a020][(i + s) % 5], transparent: true, opacity: 0.85, roughness: 0.2 }));
      bottle.position.set(-2.8 + i * 0.5, 0.7 + s * 0.65, -D/2 + 0.2); g.add(bottle);
    }
  }
  for (let i = 0; i < 5; i++) {
    const stool = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), mat(0x3a2010));
    seat.position.y = 0.75; stool.add(seat);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), mat(0x2a1a0a));
    leg.position.y = 0.375; stool.add(leg);
    stool.position.set(-2.4 + i * 1.2, 0, -1.5); g.add(stool);
  }
  sign(g, 'BAR', 2, 0.5, 0x3a1a0a, '#ffddaa', 0, 3, D/2 - 0.11, Math.PI);
  g.userData.kind = 'bar';
}

export function buildExpandedInterior(g, b) {
  const kind = b.kind || b.zt || 'shop';
  switch (kind) {
    case 'police':   return buildPoliceInterior(g, b);
    case 'mosque':   return buildMosqueInterior(g, b);
    case 'church':   return buildChurchInterior(g, b);
    case 'school':
    case 'campus':   return buildSchoolInterior(g, b);
    case 'clinic':
    case 'hospital': return buildClinicInterior(g, b);
    case 'bar':      return buildBarInterior(g, b);
    default:         return null;
  }
}
