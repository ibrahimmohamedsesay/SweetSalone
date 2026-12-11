// Vehicles: okada, keke, taxi, poda-poda, 4x4 and lorry models, driving physics, parked cars and traffic.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, SLOGANS } from './tex.js';
import { roads, nearestRoad, surfaceH, KIND, poles } from './roads.js?v=3';
import { resolveSolids } from './buildings.js?v=3';
import { inSL, seaAt, urbanAt } from './geo.js';
import { Rng, clamp, lerp, angD, h2 } from './util.js';

export const SPEC = {
  okada: { name: 'Okada', max: 26, acc: 9, brake: 14, turn: 1.0, wb: 1.3, off: .75, rad: .8, len: 1.95, wid: .7, seat: [0, .74, -.18], seatOffset: -.93, pass: [0, .8, -.62], passOffset: -.93, rider: 'ride', cam: [5.5, 2.1], wheels: [[0, .3, .66, .3], [0, .3, -.66, .3]] },
  keke: { name: 'Keke', max: 17, acc: 5.5, brake: 10, turn: .75, wb: 1.7, off: .62, rad: 1.15, len: 2.7, wid: 1.3, seat: [0, .55, .25], seatOffset: -.93, rider: 'ride', cam: [6.5, 2.5], wheels: [[0, .25, 1.05, .25], [-.58, .27, -.62, .27], [.58, .27, -.62, .27]] },
  taxi: { name: 'Taxi', max: 33, acc: 8, brake: 13, turn: .62, wb: 2.6, off: .55, rad: 1.6, len: 4.3, wid: 1.7, seat: [.37, .22, -.15], rider: 'sit', cam: [8, 2.8], wheels: [[-.74, .31, 1.32, .31], [.74, .31, 1.32, .31], [-.74, .31, -1.28, .31], [.74, .31, -1.28, .31]] },
  poda: { name: 'Poda-poda', max: 25, acc: 5, brake: 10, turn: .55, wb: 2.9, off: .5, rad: 2.1, len: 4.7, wid: 1.85, seat: [.45, .55, 1.35], rider: 'sit', cam: [10, 3.6], wheels: [[-.8, .34, 1.45, .34], [.8, .34, 1.45, .34], [-.8, .34, -1.45, .34], [.8, .34, -1.45, .34]] },
  jeep: { name: '4x4', max: 31, acc: 7.5, brake: 12, turn: .6, wb: 2.75, off: .92, rad: 1.8, len: 4.6, wid: 1.9, seat: [.42, .55, -.1], rider: 'sit', cam: [9, 3.2], wheels: [[-.82, .4, 1.4, .4], [.82, .4, 1.4, .4], [-.82, .4, -1.4, .4], [.82, .4, -1.4, .4]] },
  lorry: { name: 'Lorry', max: 22, acc: 3.6, brake: 8, turn: .5, wb: 4.3, off: .6, rad: 2.6, len: 7.4, wid: 2.4, seat: [.6, 1.25, 2.6], rider: 'sit', cam: [13, 4.5], wheels: [[-1.05, .5, 2.8, .5], [1.05, .5, 2.8, .5], [-1.05, .5, -1.6, .5], [1.05, .5, -1.6, .5], [-1.05, .5, -2.7, .5], [1.05, .5, -2.7, .5]] },
  bus: { name: 'Waka Fine bus', max: 24, acc: 4.2, brake: 9, turn: .48, wb: 5.2, off: .55, rad: 2.8, len: 9.8, wid: 2.6, seat: [.65, 1.25, 3.1], rider: 'sit', cam: [15, 5], wheels: [[-1.12, .5, 3.2, .5], [1.12, .5, 3.2, .5], [-1.12, .5, -2.4, .5], [1.12, .5, -2.4, .5], [-1.12, .5, -3.5, .5], [1.12, .5, -3.5, .5]] },
};
const COLORS = { okada: [['#c0392b', '#e5e7e9'], ['#1f4fa3', '#f2c230'], ['#17202a', '#c0392b'], ['#d35400', '#212f3d'], ['#6c3483', '#ecf0f1']], keke: [['#f4c430', '#1eb53a'], ['#f4c430', '#0072c6'], ['#1eb53a', '#f4c430'], ['#f4c430', '#c0392b']], taxi: [['#f4c430', '#17202a'], ['#ecf0f1', '#c0392b'], ['#2e86c1', '#ecf0f1'], ['#922b21', '#ecf0f1'], ['#7f8c8d', '#17202a']], poda: [['#f8f9f9', '#1eb53a'], ['#f4d03f', '#0072c6'], ['#48c9b0', '#7d3c98'], ['#e74c3c', '#f4d03f'], ['#f8f9f9', '#2471a3']], jeep: [['#f8f9f9', '#566573'], ['#1c2833', '#aab7b8'], ['#7f8c8d', '#17202a'], ['#145a32', '#d5d8dc']], lorry: [['#2471a3', '#7b5a3a'], ['#922b21', '#7b5a3a'], ['#f4d03f', '#6e4b2a']], bus: [['#1eb53a', '#f4d03f'], ['#0072c6', '#f4d03f'], ['#c0392b', '#f4d03f']] };

// ---------- geometry ----------
const _c = new THREE.Color();
function colored(g, hex, m) { g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); _c.set(hex); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; }
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
function side(pts, width, bevel = .06) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.01, width - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(width - 2 * bevel) / 2); g.rotateY(-Math.PI / 2); return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s);
function lights(P, z, y, x, col, s = [.28, .14, .06]) { for (const sx of [-1, 1]) P.push(colored(box(...s), col, M(sx * x, y, z))); }
function buildModel(type, c1, c2, rng) {
  const P = [], G = [], trim = '#1c1c1c', chrome = '#b8bcc0';
  if (type === 'taxi') {
    P.push(colored(side([[-2.15, .32], [2.12, .32], [2.18, .6], [2.05, .82], [.95, .92], [-1.6, .92], [-2.15, .82]], 1.7, .08), c1));
    G.push(colored(side([[.95, .9], [.32, 1.38], [-1.05, 1.38], [-1.62, .92]], 1.52, .05), '#ffffff'));
    P.push(colored(side([[.3, 1.38], [-1.04, 1.38], [-1.02, 1.43], [.27, 1.43]], 1.5, .03), c1));
    P.push(colored(box(1.72, .18, .12), trim, M(0, .42, 2.2)), colored(box(1.72, .18, .12), trim, M(0, .42, -2.2)));
    lights(P, 2.16, .7, .6, '#fff5d6'); lights(P, -2.16, .72, .62, '#c0392b');
    P.push(colored(box(.5, .14, .02), '#f4f6f7', M(0, .45, 2.27)), colored(box(.1, .1, .18), trim, M(-.9, 1.0, .6)), colored(box(.1, .1, .18), trim, M(.9, 1.0, .6)));
    if (c1 === '#f4c430') P.push(colored(box(.55, .18, .28), '#17202a', M(0, 1.52, -.35)), colored(box(1.73, .06, 3.4), '#17202a', M(0, .62, -.1)));
    P.push(colored(box(1.75, .18, .18), trim, M(0, .4, 2.25)), colored(box(1.75, .18, .18), trim, M(0, .4, -2.25)));
    P.push(colored(box(.12, .12, .38), chrome, M(-.95, 1.05, .55)), colored(box(.12, .12, .38), chrome, M(.95, 1.05, .55)));
    P.push(colored(box(.06, .65, .04), trim, M(-.86, .98, .14)), colored(box(.06, .65, .04), trim, M(.86, .98, .14)));
    P.push(colored(cyl(.07, .07, .22, 10), '#2b2b2b', M(0, .48, 2.31, Math.PI / 2)));
    for (const sx of [-1, 1]) {
      G.push(colored(box(.03, .56, 1.08), '#ffffff', M(sx * .865, 1.12, .65)));
      G.push(colored(box(.03, .56, 1.06), '#ffffff', M(sx * .865, 1.12, -.72)));
      P.push(colored(box(.035, .54, .05), trim, M(sx * .87, 1.12, -.04)));
      P.push(colored(box(.12, .12, .34), chrome, M(sx * .92, 1.22, .55)));
    }
    P.push(colored(box(1.78, .11, .22), chrome, M(0, .34, 2.22)));
    P.push(colored(box(1.78, .11, .22), chrome, M(0, .34, -2.22)));
    P.push(colored(box(.12, .15, .08), '#f4f6f7', M(-.56, .74, 2.22)), colored(box(.12, .15, .08), '#f4f6f7', M(.56, .74, 2.22)));
    P.push(colored(box(.14, .12, .08), '#c0392b', M(-.56, .72, -2.22)), colored(box(.14, .12, .08), '#c0392b', M(.56, .72, -2.22)));
  } else if (type === 'poda') {
    P.push(colored(side([[-2.35, .36], [2.3, .36], [2.38, .7], [2.3, 1.2], [1.75, 1.95], [-2.3, 2.02], [-2.38, 1.9]], 1.85, .09), c1));
    P.push(colored(side([[-2.36, .36], [2.32, .36], [2.4, .72], [-2.4, .72]], 1.88, .04), c2));
    G.push(colored(side([[2.12, 1.25], [1.7, 1.86], [-2.0, 1.9], [-2.05, 1.28]], 1.87, .03), '#ffffff'));
    P.push(colored(box(1.7, .1, 3.3), '#5d4037', M(0, 2.1, -.4)));
    const bags = ['#c0392b', '#2e86c1', '#f39c12', '#7d3c98', '#27ae60', '#ecf0f1'];
    for (let i = 0; i < 6; i++) P.push(colored(box(rng.r(.4, .8), rng.r(.3, .6), rng.r(.4, .8)), rng.pick(bags), M(rng.r(-.5, .5), 2.3, rng.r(-1.8, .8), 0, rng.r(0, 1), 0)));
    lights(P, 2.38, .9, .65, '#fff5d6'); lights(P, -2.39, .9, .7, '#c0392b');
    P.push(colored(box(1.9, .2, .1), trim, M(0, .45, 2.42)), colored(box(1.9, .2, .1), trim, M(0, .45, -2.42)));
    P.push(colored(box(1.85, .16, .16), chrome, M(0, .54, 2.46)), colored(box(1.85, .16, .16), chrome, M(0, .54, -2.46)));
    P.push(colored(box(.12, .16, .38), chrome, M(-1.05, 1.35, .2)), colored(box(.12, .16, .38), chrome, M(1.05, 1.35, .2)));
    P.push(colored(cyl(.08, .08, .2, 10), '#222', M(0, .63, 2.48, Math.PI / 2)));
    for (const sx of [-1, 1]) {
      G.push(colored(box(.03, .62, 1.15), '#ffffff', M(sx * .945, 1.48, .55)));
      G.push(colored(box(.03, .62, 1.18), '#ffffff', M(sx * .945, 1.48, -.95)));
      P.push(colored(box(.035, .62, .05), trim, M(sx * .95, 1.48, -.22)));
      P.push(colored(box(.14, .14, .42), chrome, M(sx * 1.02, 1.55, .4)));
      P.push(colored(box(.08, .78, .05), trim, M(sx * .98, 1.46, .35)));
    }
    P.push(colored(box(1.8, .12, .22), chrome, M(0, .45, 2.48)));
    P.push(colored(box(1.8, .12, .22), chrome, M(0, .45, -2.48)));
    P.push(colored(box(.12, .14, .08), '#fff5d6', M(-.66, .94, 2.48)), colored(box(.12, .14, .08), '#fff5d6', M(.66, .94, 2.48)));
    P.push(colored(box(.14, .13, .08), '#c0392b', M(-.66, .94, -2.48)), colored(box(.14, .13, .08), '#c0392b', M(.66, .94, -2.48)));
  } else if (type === 'jeep') {
    P.push(colored(side([[-2.3, .45], [2.28, .45], [2.32, 1.0], [2.15, 1.15], [1.1, 1.22], [-2.28, 1.22]], 1.9, .07), c1));
    G.push(colored(side([[1.1, 1.2], [.6, 1.82], [-2.2, 1.82], [-2.22, 1.2]], 1.84, .04), '#ffffff'));
    P.push(colored(side([[.6, 1.82], [-2.22, 1.82], [-2.22, 1.88], [.58, 1.88]], 1.86, .03), c1));
    P.push(colored(box(1.6, .06, 2.2), '#2c3e50', M(0, 1.98, -.7)), colored(box(.08, 1.1, .12), '#17202a', M(.86, 1.5, 1.2)));
    P.push(colored(cyl(.38, .38, .24, 14), '#1c1c1c', M(0, 1.0, -2.42, Math.PI / 2)), colored(box(1.9, .25, .2), chrome, M(0, .62, 2.34)));
    lights(P, 2.3, .98, .66, '#fff5d6'); lights(P, -2.3, 1.0, .74, '#c0392b');
    P.push(colored(box(1.9, .18, .18), trim, M(0, .48, 2.38)), colored(box(1.9, .18, .18), trim, M(0, .48, -2.38)));
    P.push(colored(box(.13, .15, .42), chrome, M(-1.05, 1.4, .38)), colored(box(.13, .15, .42), chrome, M(1.05, 1.4, .38)));
    P.push(colored(box(.08, .65, .04), trim, M(-.95, 1.15, .2)), colored(box(.08, .65, .04), trim, M(.95, 1.15, .2)));
    P.push(colored(cyl(.07, .07, .24, 10), '#222', M(0, .68, 2.38, Math.PI / 2)));
    for (const sx of [-1, 1]) {
      G.push(colored(box(.03, .58, 1.22), '#ffffff', M(sx * .965, 1.43, .55)));
      G.push(colored(box(.03, .58, 1.15), '#ffffff', M(sx * .965, 1.43, -.82)));
      P.push(colored(box(.035, .58, .05), trim, M(sx * .97, 1.43, -.12)));
      P.push(colored(box(.14, .14, .4), chrome, M(sx * 1.02, 1.58, .4)));
    }
    P.push(colored(box(1.9, .14, .22), chrome, M(0, .48, 2.38)));
    P.push(colored(box(1.9, .14, .22), chrome, M(0, .48, -2.38)));
    P.push(colored(box(.12, .14, .08), '#fff5d6', M(-.66, .99, 2.36)), colored(box(.12, .14, .08), '#fff5d6', M(.66, .99, 2.36)));
    P.push(colored(box(.14, .13, .08), '#c0392b', M(-.66, .99, -2.36)), colored(box(.14, .13, .08), '#c0392b', M(.66, .99, -2.36)));
  } else if (type === 'lorry') {
    P.push(colored(side([[1.6, .7], [3.65, .7], [3.7, 1.3], [3.6, 2.35], [2.9, 2.75], [1.6, 2.75]], 2.35, .08), c1));
    G.push(colored(side([[3.55, 1.75], [3.2, 2.55], [2.3, 2.55], [2.3, 1.75]], 2.36, .03), '#ffffff'));
    P.push(colored(box(2.4, .25, 5.6), '#3b2f2f', M(0, .85, -1.2)));
    for (const sx of [-1, 1]) P.push(colored(box(.1, 1.1, 5.4), c2, M(sx * 1.15, 1.5, -1.2)));
    P.push(colored(box(2.3, 1.1, .1), c2, M(0, 1.5, -3.95)), colored(box(2.3, 1.1, .1), c2, M(0, 1.5, 1.5)));
    for (let i = 0; i < 16; i++) P.push(colored(new THREE.CapsuleGeometry(.22, .5, 3, 8), rng.pick(['#e5d3b3', '#d7c4a0', '#f0e6d2', '#c9b28f']), M(rng.r(-.8, .8), 1.25 + Math.floor(i / 8) * .38, rng.r(-3.4, 1.0), 0, 0, Math.PI / 2)));
    lights(P, 3.68, 1.05, .9, '#fff5d6'); lights(P, -3.98, 1.1, 1.0, '#c0392b');
    P.push(colored(box(2.45, .22, .2), trim, M(0, .55, 3.77)), colored(box(2.45, .22, .2), trim, M(0, .55, -4.05)));
    P.push(colored(box(.14, .18, .5), chrome, M(-1.25, 1.85, 2.7)), colored(box(.14, .18, .5), chrome, M(1.25, 1.85, 2.7)));
    P.push(colored(cyl(.09, .09, .28, 10), '#222', M(0, .75, 3.82, Math.PI / 2)));
    for (const sx of [-1, 1]) {
      G.push(colored(box(.03, .62, 1.45), '#ffffff', M(sx * 1.19, 1.92, 1.15)));
      G.push(colored(box(.03, .62, 1.25), '#ffffff', M(sx * 1.19, 1.92, -.65)));
      P.push(colored(box(.035, .62, .05), trim, M(sx * 1.2, 1.92, .2)));
      P.push(colored(box(.15, .16, .45), chrome, M(sx * 1.28, 2.0, 1.15)));
    }
    P.push(colored(box(2.45, .16, .22), chrome, M(0, .62, 3.8)));
    P.push(colored(box(.14, .16, .08), '#fff5d6', M(-.86, 1.08, 3.82)), colored(box(.14, .16, .08), '#fff5d6', M(.86, 1.08, 3.82)));
  } else if (type === 'bus') {
    P.push(colored(side([[-4.85, .38], [4.85, .38], [4.92, .75], [4.72, 2.9], [-4.72, 2.9], [-4.92, .75]], 2.55, .08), c1));
    P.push(colored(box(2.1, 2.35, .12), c2, M(0, 1.45, 4.92)));
    P.push(colored(box(2.15, .18, .16), '#17202a', M(0, .58, 4.96)));
    for (let i = -3; i <= 3; i++) {
      G.push(colored(box(.82, .82, .04), '#bfe6ea', M(i * 1.18, 1.82, 4.99)));
      G.push(colored(box(.82, .82, .04), '#bfe6ea', M(i * 1.18, 1.82, -4.99)));
    }
    for (const sx of [-1, 1]) {
      G.push(colored(box(.03, .9, 7.8), '#bfe6ea', M(sx * 1.29, 1.82, 0)));
      P.push(colored(box(.05, .1, 7.7), '#17202a', M(sx * 1.31, 2.35, 0)));
    }
    P.push(colored(box(2.2, .2, .12), '#17202a', M(0, .55, -4.96)));
    lights(P, 4.95, .9, .85, '#fff5d6'); lights(P, -4.96, .92, .9, '#c0392b');
  } else if (type === 'keke') {
    P.push(colored(side([[-1.25, .32], [1.25, .32], [1.35, .55], [1.3, 1.05], [1.05, 1.15], [-.2, 1.12], [-1.3, 1.05]], 1.25, .06), c1));
    P.push(colored(box(1.32, .08, 2.25), '#17202a', M(0, 1.85, -.05)));
    for (const [x, z] of [[-.6, -1.1], [.6, -1.1], [-.55, .95], [.55, .95]]) P.push(colored(cyl(.025, .025, .75, 6), '#2c2c2c', M(x, 1.47, z)));
    P.push(colored(box(1.28, .12, .05), c2, M(0, .9, -1.32)), colored(box(1.27, .12, 1.8), c2, M(0, .75, -.15)));
    G.push(colored(box(.95, .55, .03), '#ffffff', M(0, 1.42, 1.06, -.2)));
    P.push(colored(box(1.1, .35, .5), '#2b2b2b', M(0, .78, -.65)), colored(box(.5, .06, .05), '#333', M(0, 1.15, .8)));
    lights(P, 1.36, .78, .0, '#fff5d6', [.2, .14, .05]);
    P.push(colored(box(1.42, .14, .14), trim, M(0, .45, 1.38)), colored(box(1.42, .14, .14), trim, M(0, .45, -1.38)));
    P.push(colored(box(.15, .13, .42), chrome, M(-.72, 1.55, .18)), colored(box(.15, .13, .42), chrome, M(.72, 1.55, .18)));
    P.push(colored(box(.08, .7, .04), trim, M(-.64, 1.2, .18)), colored(box(.08, .7, .04), trim, M(.64, 1.2, .18)));
    P.push(colored(box(.7, .12, .7), '#3a3a3a', M(0, .48, -.48)), colored(box(.7, .12, .7), '#3a3a3a', M(0, .48, .48)));
    G.push(colored(box(.95, .48, .03), '#ffffff', M(0, 1.42, 1.07, -.16)));
    for (const sx of [-1, 1]) {
      G.push(colored(box(.03, .44, .7), '#ffffff', M(sx * .65, 1.38, .45)));
      P.push(colored(box(.035, .58, .05), trim, M(sx * .67, 1.37, .3)));
      P.push(colored(box(.12, .12, .32), chrome, M(sx * .71, 1.52, .58)));
    }
    P.push(colored(box(1.32, .12, .16), chrome, M(0, .43, 1.38)));
    P.push(colored(box(.18, .14, .08), '#fff5d6', M(-.45, .82, 1.38)), colored(box(.18, .14, .08), '#fff5d6', M(.45, .82, 1.38)));
    P.push(colored(box(1.05, .08, .1), trim, M(0, 1.92, -.08)));
    P.push(colored(box(.07, .82, .08), trim, M(-.56, 1.52, .86)), colored(box(.07, .82, .08), trim, M(.56, 1.52, .86)));
  } else if (type === 'okada') {
    P.push(colored(box(.12, .14, 1.15), c1, M(0, .52, .02, -.05)), colored(new THREE.CapsuleGeometry(.13, .3, 4, 10), c1, M(0, .72, .24, Math.PI / 2 - .25)));
    P.push(colored(box(.26, .1, .62), '#141414', M(0, .78, -.3)), colored(box(.3, .06, .42), c2, M(0, .66, -.75)));
    P.push(colored(cyl(.025, .025, .72, 6), chrome, M(0, .62, .58, -.35)), colored(cyl(.02, .02, .68, 6), '#222', M(0, 1.0, .5, 0, 0, Math.PI / 2)));
    P.push(colored(box(.16, .13, .09), '#fff5d6', M(0, .86, .68)), colored(cyl(.04, .05, .55, 8), chrome, M(.16, .42, -.4, Math.PI / 2)));
    P.push(colored(box(.12, .03, .5), c1, M(0, .66, .66, -.4)), colored(box(.12, .03, .5), c1, M(0, .64, -.68, .3)));
    P.push(colored(box(.3, .25, .3), '#3a3a3a', M(0, .38, -.02)));
    P.push(colored(cyl(.18, .22, .32, 14), '#2b2b2b', M(0, .38, -.05)));
    P.push(colored(cyl(.045, .045, .7, 8), chrome, M(0, .68, .58, -.35)));
    P.push(colored(cyl(.035, .035, .72, 8), '#222', M(0, 1.0, .5, 0, 0, Math.PI / 2)));
    P.push(colored(cyl(.055, .055, .5, 8), chrome, M(.2, .38, -.45, Math.PI / 2)));
    P.push(colored(box(.42, .12, .16), '#1a1a1a', M(0, .95, -.18)));
  }
  const body = BGU.mergeGeometries(P), glass = G.length ? BGU.mergeGeometries(G) : null;
  return { body, glass };
}
const MAT = { body: null, glass: null, slogan: null };
function mats() {
  if (MAT.body) return MAT;
  MAT.body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .25, envMapIntensity: 1.2 });
  MAT.glass = new THREE.MeshStandardMaterial({ color: 0x0b1218, roughness: .04, metalness: .85, transparent: true, opacity: .82, envMapIntensity: 1.6 });
  MAT.slogan = new THREE.MeshStandardMaterial({ map: TEX.slogans, transparent: true, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return MAT;
}
// shared wheels: one instanced mesh with tyre and rim groups
let WHEELS = null;
function wheelMesh(scene) {
  if (WHEELS) return WHEELS;
  const tyre = new THREE.TorusGeometry(.82, .18, 8, 18).rotateY(Math.PI / 2), rim = new THREE.CylinderGeometry(.62, .62, .72, 10).rotateZ(Math.PI / 2);
  const g = BGU.mergeGeometries([tyre, rim], true);
  WHEELS = new THREE.InstancedMesh(g, [new THREE.MeshStandardMaterial({ color: 0x151515, roughness: .9 }), new THREE.MeshStandardMaterial({ color: 0xaeb4ba, roughness: .3, metalness: .8 })], 900);
  WHEELS.count = 0; WHEELS.frustumCulled = false; WHEELS.castShadow = true; scene.add(WHEELS); return WHEELS;
}

export class Vehicle {
  constructor(scene, type, x, z, heading, rng, cols) {
    this.type = type; this.spec = SPEC[type]; this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.steer = 0; this.pitch = 0; this.roll = 0; this.spin = 0; this.y = surfaceH(x, z);
    const [c1, c2] = cols || rng.pick(COLORS[type]); this.c1 = c1;
    const m = buildModel(type, c1, c2, rng), Mt = mats();
    this.group = new THREE.Group(); this.group.rotation.order = 'YXZ';
    this.body = new THREE.Mesh(m.body, Mt.body); this.body.castShadow = true; this.body.receiveShadow = true; this.group.add(this.body);
    if (m.glass) { this.glass = new THREE.Mesh(m.glass, Mt.glass); this.group.add(this.glass); }
    if (type === 'poda' || type === 'keke' || type === 'lorry') this.addSlogan(rng);
    scene.add(this.group); this.scene = scene; wheelMesh(scene);
    this.place(0);
  }
  addSlogan(rng) {
    const k = rng.i(0, SLOGANS.length - 1), col = k % 2, row = Math.floor(k / 2), mk = (w, h) => { const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, (col + a.getX(i)) / 2, 1 - (row * 128 + (1 - a.getY(i)) * 128) / 640); return g; };
    const S = this.spec, Mt = mats();
    if (this.type === 'poda') { for (const sx of [-1, 1]) { const p = new THREE.Mesh(mk(3.2, .8), Mt.slogan); p.position.set(sx * .95, 1.0, -.2); p.rotation.y = sx * Math.PI / 2; this.group.add(p); } const f = new THREE.Mesh(mk(1.6, .4), Mt.slogan); f.position.set(0, 1.98, 2.0); f.rotation.x = -.6; this.group.add(f); }
    else if (this.type === 'keke') { const p = new THREE.Mesh(mk(1.2, .3), Mt.slogan); p.position.set(0, 1.2, -1.36); p.rotation.y = Math.PI; this.group.add(p); }
    else { const p = new THREE.Mesh(mk(2.2, .55), Mt.slogan); p.position.set(0, 2.2, 3.55); this.group.add(p); }
  }
  dispose() { this.scene.remove(this.group); this.body.geometry.dispose(); if (this.glass) this.glass.geometry.dispose(); }
  place(dt) {
    const S = this.spec, sx = Math.sin(this.heading), sz = Math.cos(this.heading), L = S.wb / 2;
    const hf = surfaceH(this.x + sx * L, this.z + sz * L), hb = surfaceH(this.x - sx * L, this.z - sz * L);
    const rx = Math.cos(this.heading) * S.wid * .45, rz = -Math.sin(this.heading) * S.wid * .45;
    const hl = S.wid > 1 ? surfaceH(this.x - rx, this.z - rz) : (hf + hb) / 2, hr = S.wid > 1 ? surfaceH(this.x + rx, this.z + rz) : (hf + hb) / 2;
    const y = Math.max((hf + hb) / 2, (hl + hr) / 2 - .05);
    const tp = Math.atan2(hb - hf, S.wb), tr = Math.atan2(hr - hl, S.wid * .9);
    const k = dt ? clamp(dt * 10, 0, 1) : 1;
    this.y = dt ? lerp(this.y, y, clamp(dt * 14, 0, 1)) : y; this.pitch = lerp(this.pitch, tp, k);
    const lean = this.type === 'okada' ? this.steer * clamp(this.speed / 10, 0, 1) * .55 : -this.steer * clamp(this.speed / 25, 0, 1) * .06;
    this.roll = lerp(this.roll, (S.wid > 1 ? tr : 0) + lean, k);
    this.group.position.set(this.x, this.y, this.z); this.group.rotation.set(this.pitch, this.heading, this.roll);
  }
  wheels(W, idx) {
    const S = this.spec; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3();
    this.group.updateMatrixWorld();
    for (const [wx, wy, wz, r] of S.wheels) {
      p.set(wx, wy, wz).applyMatrix4(this.group.matrixWorld);
      const st = wz > 0 ? this.steer * .55 : 0; e.set(this.spin, this.heading + st, this.roll); q.setFromEuler(e);
      const width = this.type === 'okada' ? .12 : this.type === 'keke' ? .16 : this.type === 'lorry' ? .35 : .25;
      W.setMatrixAt(idx++, m.compose(p, q, s.set(width / .7, r, r)));
    }
    return idx;
  }
}

// ---------- driving ----------
export function drive(v, inp, dt, ctx) {
  const S = v.spec, q = nearestRoad(v.x, v.z), onRoad = !!(q && q.d < q.r.w / 2 + 1);
  v.onRoad = onRoad;
  const max = S.max * (onRoad ? 1 : S.off) * (inp.boost ? 1.15 : 1);
  if (inp.y > .05) { if (v.speed < -.5) v.speed += S.brake * dt * inp.y; else v.speed += S.acc * dt * inp.y * Math.max(.12, 1 - v.speed / max); }
  else if (inp.y < -.05) { if (v.speed > .5) v.speed += S.brake * dt * inp.y; else v.speed = Math.max(-max * .3, v.speed + S.acc * .6 * dt * inp.y); }
  else v.speed *= Math.pow(onRoad ? .7 : .4, dt);
  if (inp.brake) v.speed *= Math.pow(.03, dt);
  if (v.speed > max) v.speed = lerp(v.speed, max, clamp(dt * 1.5, 0, 1));
  const steerMax = S.turn * (1 - .55 * clamp(Math.abs(v.speed) / S.max, 0, 1));
  v.steer = lerp(v.steer, inp.x * steerMax, clamp(dt * 6, 0, 1));
  v.heading -= v.speed / S.wb * Math.tan(v.steer) * dt;
  const nx = v.x + Math.sin(v.heading) * v.speed * dt, nz = v.z + Math.cos(v.heading) * v.speed * dt;
  const sea = seaAt(nx, nz), bridge = q && q.bridge && q.d < q.r.w / 2 + .5;
  if (!inSL(nx, nz)) { ctx.warn('border', nx, nz); v.speed *= -.2; }
  else if (sea > -1 && !bridge && surfaceH(nx, nz) < .2) { ctx.warn('water', nx, nz); v.speed *= -.2; }
  else {
    let r = resolveSolids(nx, nz, S.rad * .85), hit = r.hit;
    for (const p of ctx.nearPoles(r.x, r.z)) { const dx = r.x - p.x, dz = r.z - p.z, d = Math.hypot(dx, dz), m = p.r + S.rad * .6; if (d < m) { r.x = p.x + dx / d * m; r.z = p.z + dz / d * m; hit = true; } }
    for (const o of ctx.otherVehicles(v)) {
      const dx = r.x - o.x, dz = r.z - o.z, d = Math.hypot(dx, dz), m = (o.spec.rad + S.rad) * .92;
      if (d < m && d > .01) {
        r.x = o.x + dx / d * m; r.z = o.z + dz / d * m;
        hit = true;
        v.speed *= -.18;
        if (o.ai) o.speed *= .15;
      }
    }
    if (hit && Math.abs(v.speed) > 5) { ctx.crash(v, Math.abs(v.speed)); v.speed *= -.25; } else if (hit) v.speed *= .6;
    v.x = r.x; v.z = r.z;
  }
  v.spin += v.speed * dt / (S.wheels[0][3] || .3);
  v.place(dt);
}

// ---------- traffic ----------
const TRAFFIC_KINDS = new Set(['hw', 'main', 'beach', 'street', 'mountain', 'dirt', 'quiet']);
export class Traffic {
  constructor(scene, ctx) { this.scene = scene; this.ctx = ctx; this.list = []; this.parked = new Map(); this.rng = new Rng(99); this.cool = 0; this.pcool = 0; }
  all() { return [...this.list, ...this.parked.values()]; }
  fill(P, frac = .5) { const cap = Math.round(this.ctx.cap() * frac); for (let k = 0; k < cap * 2 && this.list.length < cap; k++) this.spawn(P); }
  spawn(P) {
    const r0 = this.rng;
    for (let a = 0; a < 20; a++) {
      const ang = r0.r(0, 6.28), d = r0.r(140, 420), x = P.x + Math.cos(ang) * d, z = P.z + Math.sin(ang) * d, q = nearestRoad(x, z);
      if (!q || q.d > 25 || !TRAFFIC_KINDS.has(q.r.kind) || q.r.len < 120) continue;
      const r = q.r, u = urbanAt(x, z);
      const type = r0.wpick(['okada', 'keke', 'taxi', 'poda', 'jeep', 'lorry'], t => ({ okada: 3.2 + u, keke: 1.2 + u, taxi: 2 + u, poda: 1.6, jeep: .8, lorry: r.kind === 'hw' ? 1 : .15 }[t]));
      if (r.kind === 'lane' && type !== 'okada') continue;
      const v = new Vehicle(this.scene, type, x, z, 0, r0); v.ai = true; v.r = r; v.s = r.s[q.i] + q.t * (r.s[q.i + 1] - r.s[q.i]); v.dir = r0.chance(.5) ? 1 : -1; v.cruise = Math.min(SPEC[type].max * .8, KIND[r.kind].speed * r0.r(.85, 1.15) * (type === 'okada' ? 1.15 : 1)); v.wait = 0; v.honk = 0;
      if (type === 'okada' || type === 'keke') {
        v.rider = this.ctx.makeRider(r0); v.group.add(v.rider.group);
        const seat = SPEC[type].seat; v.rider.group.position.set(seat[0], seat[1] + (SPEC[type].seatOffset || 0), seat[2]);
        v.rider.pose(SPEC[type].rider, 0);
        if (type === 'okada' && r0.chance(.45)) {
          v.pass = this.ctx.makeRider(r0); v.group.add(v.pass.group);
          const pass = SPEC.okada.pass; v.pass.group.position.set(pass[0], pass[1] + (SPEC.okada.passOffset || 0), pass[2]);
          v.pass.pose('ride', 0);
        }
      }
      this.list.push(v); return;
    }
  }
  update(dt, P) {
    const cap = this.ctx.cap(); this.cool -= dt;
    if (this.list.length < cap && this.cool <= 0) { this.spawn(P); this.cool = .5; }
    for (let k = this.list.length - 1; k >= 0; k--) {
      const v = this.list[k], d = Math.hypot(v.x - P.x, v.z - P.z);
      if (d > 650) { this.drop(v); this.list.splice(k, 1); continue; }
      const r = v.r;
      // look ahead for obstacles
      const sx = Math.sin(v.heading), sz = Math.cos(v.heading); let block = false;
      const check = (ox, oz, rad) => { const ax = ox - v.x, az = oz - v.z, fw = ax * sx + az * sz, lt = Math.abs(ax * sz - az * sx); return fw > 0 && fw < 9 + v.speed * 1.1 && lt < (v.spec.wid / 2 + rad + .4); };
      if (P.vehicle ? check(P.vehicle.x, P.vehicle.z, P.vehicle.spec.wid / 2) : check(P.x, P.z, .4)) block = true;
      if (!block) for (const o of this.list) { if (o !== v && Math.hypot(o.x - v.x, o.z - v.z) < 30 && check(o.x, o.z, o.spec.wid / 2)) { block = true; break; } }
      if (!block) for (const n of this.ctx.people()) { if (Math.hypot(n.x - v.x, n.z - v.z) < 14 && check(n.x, n.z, .3)) { block = true; break; } }
      if (v.wait > 0) { v.wait -= dt; block = true; }
      v.speed = lerp(v.speed, block ? 0 : v.cruise, clamp(dt * (block ? 3.5 : .7), 0, 1));
      if (block && d < 60) { v.honk += dt; if (v.honk > 1.6 && this.rng.chance(dt * 1.5)) { this.ctx.sound('horn', v.x, v.z, v.type); v.honk = 0; } } else v.honk = 0;
      if (v.type === 'poda' && !block && this.rng.chance(dt * .02)) v.wait = this.rng.r(3, 6);
      v.s += v.dir * v.speed * dt;
      if (v.s <= 0 || v.s >= r.len) { if (!this.turnOnto(v)) { v.dir *= -1; v.s = clamp(v.s, 0, r.len); } }
      let i = v.i || 0; const R2 = v.r; while (i < R2.n - 2 && R2.s[i + 1] < v.s) i++; while (i > 0 && R2.s[i] > v.s) i--; v.i = i;
      const t = (v.s - R2.s[i]) / ((R2.s[i + 1] - R2.s[i]) || 1), tx = (R2.x[i + 1] - R2.x[i]) * v.dir, tz = (R2.z[i + 1] - R2.z[i]) * v.dir, l = Math.hypot(tx, tz) || 1;
      const lane = R2.w / 4 + (v.type === 'okada' ? .6 : 0), cx = lerp(R2.x[i], R2.x[i + 1], t), cz = lerp(R2.z[i], R2.z[i + 1], t);
      const tgx = cx - tz / l * lane, tgz = cz + tx / l * lane, th = Math.atan2(tx, tz);
      const dh = angD(v.heading, th); v.steer = lerp(v.steer, clamp(dh * 2, -.6, .6), clamp(dt * 4, 0, 1)); v.heading += dh * clamp(dt * 6, 0, 1);
      v.x = lerp(v.x, tgx, clamp(dt * 5, 0, 1)); v.z = lerp(v.z, tgz, clamp(dt * 5, 0, 1));
      v.spin += v.speed * dt / v.spec.wheels[0][3];
      if (d < 420) { v.group.visible = true; v.place(dt); if (v.rider) { v.rider.pose(v.spec.rider, dt); if (v.pass) v.pass.pose('ride', dt); } } else v.group.visible = false;
    }
    // parked vehicles along town streets near the player
    this.pcool -= dt; if (this.pcool <= 0) { this.pcool = 1; this.updateParked(P); }
  }
  turnOnto(v) {
    const end = v.s <= 0 ? 0 : v.r.n - 1, ex = v.r.x[end], ez = v.r.z[end];
    const cands = [];
    for (const r of roads) { if (r === v.r || !TRAFFIC_KINDS.has(r.kind)) continue; if (Math.abs(r.x[0] - ex) > 400 && Math.abs(r.x[r.n - 1] - ex) > 400 && Math.abs(r.x[r.n >> 1] - ex) > 800) continue; for (const [j, dir] of [[0, 1], [r.n - 1, -1]]) if (Math.hypot(r.x[j] - ex, r.z[j] - ez) < 14) cands.push([r, j, dir]); }
    if (!cands.length) { const q = nearestRoad(ex, ez, r => r !== v.r && TRAFFIC_KINDS.has(r.kind)); if (q && q.d < 10) cands.push([q.r, q.i, this.rng.chance(.5) ? 1 : -1]); }
    if (!cands.length) return false;
    const [r, j, dir] = this.rng.pick(cands); v.r = r; v.s = r.s[j]; v.dir = dir; v.i = Math.max(0, Math.min(j, r.n - 2)); v.cruise = Math.min(v.spec.max * .8, KIND[r.kind].speed * this.rng.r(.85, 1.15)); return true;
  }
  drop(v) { if (v.rider) v.rider.dispose(); if (v.pass) v.pass.dispose(); v.dispose(); }
  updateParked(P) {
    const want = new Set(), R = 230, dens = this.ctx.parkedDensity();
    for (const r of roads) {
      if (!r.zone && r.kind !== 'main') continue; if (!(r.kind === 'street' || r.kind === 'quiet' || r.kind === 'main' || r.kind === 'dirt')) continue;
      if (Math.abs(r.x[r.n >> 1] - P.x) > R + r.len && Math.abs(r.z[r.n >> 1] - P.z) > R + r.len) continue;
      for (let k = 0; k * 38 + 12 < r.len; k++) {
        const hsh = h2(r.id, k); if (hsh > .5 * dens) continue;
        const s = k * 38 + 12 + hsh * 10; let i = 0; while (i < r.n - 2 && r.s[i + 1] < s) i++;
        if (r.jn[i]) continue;
        const x0 = r.x[i], z0 = r.z[i]; if (Math.hypot(x0 - P.x, z0 - P.z) > R) continue;
        const key = r.id * 1000 + k; want.add(key); if (this.parked.has(key)) continue;
        const tx = r.x[i + 1] - r.x[i], tz = r.z[i + 1] - r.z[i], l = Math.hypot(tx, tz) || 1, sd = h2(k, r.id) < .5 ? 1 : -1;
        const rng = new Rng(Math.floor(hsh * 1e7)), type = rng.wpick(['okada', 'keke', 'taxi', 'poda', 'jeep'], t => ({ okada: 3, keke: 1.5, taxi: 2, poda: 1.2, jeep: .8 }[t]));
        const off = r.w / 2 - SPEC[type].wid / 2 - .15, x = x0 - tz / l * sd * off, z = z0 + tx / l * sd * off;
        const v = new Vehicle(this.scene, type, x, z, Math.atan2(tx, tz) + (rng.chance(.5) ? Math.PI : 0), rng); v.parkedKey = key; this.parked.set(key, v);
      }
    }
    for (const [k, v] of this.parked) if (!want.has(k) && !v.keep && Math.hypot(v.x - P.x, v.z - P.z) > R + 40) { v.dispose(); this.parked.delete(k); }
  }
  updateWheels(P, extra = []) {
    const W = WHEELS; if (!W) return; let idx = 0;
    for (const v of new Set([...this.all(), ...extra])) { if (!v.group.visible || Math.hypot(v.x - P.x, v.z - P.z) > 260) continue; if (idx > W.instanceMatrix.count - 8) break; idx = v.wheels(W, idx); }
    if (P.vehicle && !this.parked.has(P.vehicle.parkedKey) && !this.list.includes(P.vehicle) && !extra.includes(P.vehicle)) idx = P.vehicle.wheels(W, idx);
    W.count = idx; W.instanceMatrix.needsUpdate = true;
  }
}
