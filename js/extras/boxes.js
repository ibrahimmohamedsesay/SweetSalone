// Tiny helper for building rooms: collect boxes by colour, then turn each colour into ONE instanced mesh.
import * as THREE from 'three';
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
export class Boxes {
  constructor() { this.by = new Map(); this.obs = []; }
  // x,y,z = centre; w,h,d = size. opts: {rough, emissive}
  add(x, y, z, w, h, d, color = 0xcccccc, opt) {
    const key = color + (opt?.emissive ? 'e' + opt.emissive : '') + (opt?.rough ?? ''); let L = this.by.get(key);
    if (!L) this.by.set(key, L = { color, opt, list: [] });
    L.list.push([x, y, z, w, h, d, opt?.ry || 0]); if (opt?.solid) this.obs.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
    return this;
  }
  // a box standing on the floor
  stand(x, z, w, h, d, color, opt) { return this.add(x, (opt?.y0 || 0) + h / 2, z, w, h, d, color, opt); }
  build(parent, castShadow = false) {
    const out = [];
    for (const L of this.by.values()) {
      const mat = new THREE.MeshStandardMaterial({ color: L.color, roughness: L.opt?.rough ?? .8, metalness: L.opt?.metal ?? 0 });
      if (L.opt?.emissive) { mat.emissive = new THREE.Color(L.opt.emissive); mat.emissiveIntensity = L.opt.ei ?? 1; }
      const im = new THREE.InstancedMesh(UNIT, mat, L.list.length);
      L.list.forEach((b, i) => { p.set(b[0], b[1], b[2]); s.set(b[3], b[4], b[5]); q.setFromEuler(e.set(0, b[6], 0)); im.setMatrixAt(i, m4.compose(p, q, s)); });
      im.instanceMatrix.needsUpdate = true; im.castShadow = castShadow; im.receiveShadow = false; im.frustumCulled = false;
      parent.add(im); out.push(im);
    }
    return out;
  }
}
// a flat piece of text for signs and menus (canvas texture)
export function labelMesh(text, w, h, { bg = '#222', fg = '#fff', font = 'bold 54px sans-serif', px = 512, py = 128 } = {}) {
  const c = document.createElement('canvas'); c.width = px; c.height = py; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, px, py); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  // shrink to fit
  let size = parseInt(font.match(/(\d+)px/)[1], 10); while (g.measureText(text).width > px - 28 && size > 14) { size -= 2; g.font = font.replace(/\d+px/, size + 'px'); }
  g.fillText(text, px / 2, py / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
