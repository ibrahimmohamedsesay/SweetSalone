// The far crowd layer: people beyond the full-character range are drawn as simple instanced figures
// (one draw for all bodies, one for all heads), in their own clothes and skin colours, so the streets
// look busy into the distance without the cost of full characters.
import * as THREE from 'three';
import { buildFaceAtlas, makeFaceMaterial } from './faces.js';
import { surfaceH } from '../roads.js?v=3';

const MAX = 300;

export class NPCRenderer {
  constructor(scene) {
    this.scene = scene;
    const body = new THREE.CapsuleGeometry(0.22, 0.95, 3, 8);
    body.translate(0, 0.78, 0);
    const head = new THREE.SphereGeometry(0.13, 10, 8);
    head.rotateY(Math.PI / 2);                       // put the middle of the face texture at the front
    head.translate(0, 1.6, 0);
    const faceIdx = new Float32Array(MAX), zeros = new Float32Array(MAX);
    for (let i = 0; i < MAX; i++) faceIdx[i] = i % 32;
    head.setAttribute('aFaceIdx', new THREE.InstancedBufferAttribute(faceIdx, 1));
    head.setAttribute('aBlink', new THREE.InstancedBufferAttribute(zeros, 1));
    head.setAttribute('aMouth', new THREE.InstancedBufferAttribute(zeros.slice(), 1));
    this.bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.headMat = makeFaceMaterial(buildFaceAtlas());
    this.bodyIM = new THREE.InstancedMesh(body, this.bodyMat, MAX);
    this.headIM = new THREE.InstancedMesh(head, this.headMat, MAX);
    this.bodyIM.castShadow = this.headIM.castShadow = false;
    this.bodyIM.receiveShadow = this.headIM.receiveShadow = true;
    this.bodyIM.count = 0; this.headIM.count = 0;
    this.bodyIM.frustumCulled = false; this.headIM.frustumCulled = false;
    scene.add(this.bodyIM, this.headIM);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this._e = new THREE.Euler(); this._c = new THREE.Color();
  }
  update(manager) {
    let i = 0;
    const m = this._m, q = this._q, p = this._p, s = this._s, e = this._e, c = this._c;
    for (const npc of manager.renderables()) {
      if (i >= MAX) break;
      if (npc.p || npc.inside) continue;             // drawn as a full character, or indoors
      if (npc._fy === undefined || Math.abs(npc.x - npc._fx) + Math.abs(npc.z - npc._fz) > 1) { npc._fy = surfaceH(npc.x, npc.z); npc._fx = npc.x; npc._fz = npc.z; }
      const k = (npc.look?.height || 1) * (npc.look?.kid ? 0.72 : 1);
      s.set(k, k, k);
      e.set(0, npc.yaw, 0); q.setFromEuler(e);
      p.set(npc.x, npc._fy, npc.z);
      m.compose(p, q, s); this.bodyIM.setMatrixAt(i, m);
      e.set(0, npc.yaw + npc.headYaw, 0); q.setFromEuler(e);
      m.compose(p, q, s); this.headIM.setMatrixAt(i, m);
      this.bodyIM.setColorAt(i, c.set(npc.look?.c1 || '#7f8c8d'));
      this.headIM.setColorAt(i, c.set(npc.look?.skin || '#5a3622'));
      i++;
    }
    this.bodyIM.count = i; this.headIM.count = i;
    if (i > 0) {
      this.bodyIM.instanceMatrix.needsUpdate = true;
      this.headIM.instanceMatrix.needsUpdate = true;
      if (this.bodyIM.instanceColor) this.bodyIM.instanceColor.needsUpdate = true;
      if (this.headIM.instanceColor) this.headIM.instanceColor.needsUpdate = true;
    }
  }
}
