// Vehicles: okada, keke, taxi, poda-poda, 4x4 and lorry models, driving physics, parked cars and traffic.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, SLOGANS, textTex } from './tex.js';
import { roads, nearestRoad, surfaceH, KIND, poles } from './roads.js?v=4';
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
  // cars sold at the car centres (names are generic on purpose: rename them in js/extras/catalog.js)
  sedan: { name: 'Executive sedan', max: 42, acc: 9.5, brake: 14, turn: .6, wb: 2.8, off: .5, rad: 1.65, len: 4.4, wid: 1.75, seat: [.37, .22, -.15], rider: 'sit', cam: [8, 2.8], wheels: [[-.74, .33, 1.32, .33], [.74, .33, 1.32, .33], [-.74, .33, -1.28, .33], [.74, .33, -1.28, .33]] },
  suv: { name: 'Prime SUV', max: 44, acc: 9.5, brake: 14, turn: .6, wb: 2.85, off: .8, rad: 1.85, len: 4.8, wid: 1.9, seat: [.42, .5, -.1], rider: 'sit', cam: [9, 3.2], wheels: [[-.84, .4, 1.4, .4], [.84, .4, 1.4, .4], [-.84, .4, -1.4, .4], [.84, .4, -1.4, .4]] },
  gwagon: { name: 'Boxy luxury 4x4', max: 40, acc: 9, brake: 13, turn: .6, wb: 2.75, off: .95, rad: 1.85, len: 4.7, wid: 1.92, seat: [.42, .6, -.1], rider: 'sit', cam: [9, 3.3], wheels: [[-.84, .42, 1.4, .42], [.84, .42, 1.4, .42], [-.84, .42, -1.4, .42], [.84, .42, -1.4, .42]] },
  sport1: { name: 'Red supercar', max: 70, acc: 15, brake: 18, turn: .55, wb: 2.6, off: .35, rad: 1.7, len: 4.6, wid: 1.95, seat: [.42, .05, -.1], rider: 'sit', cam: [8, 2.3], wheels: [[-.88, .36, 1.45, .36], [.88, .36, 1.45, .36], [-.88, .38, -1.4, .38], [.88, .38, -1.4, .38]] },
  sport2: { name: 'Yellow wedge supercar', max: 74, acc: 16, brake: 18, turn: .55, wb: 2.6, off: .35, rad: 1.7, len: 4.5, wid: 2.0, seat: [.42, .02, -.1], rider: 'sit', cam: [8, 2.2], wheels: [[-.9, .35, 1.4, .35], [.9, .35, 1.4, .35], [-.9, .37, -1.4, .37], [.9, .37, -1.4, .37]] },
  // police double-cab pickup (police.js): officers ride in the open back, the way they do in Freetown
  police: { name: 'Police pickup', max: 36, acc: 10.5, brake: 15, turn: .62, wb: 3.25, off: .92, rad: 1.95, len: 5.3, wid: 1.9, seat: [0, 1.0, -1.75], rider: 'sit', cam: [10, 3.4], wheels: [[-.86, .42, 1.6, .42], [.86, .42, 1.6, .42], [-.86, .42, -1.65, .42], [.86, .42, -1.65, .42]] },
};
const COLORS = { okada: [['#c0392b', '#e5e7e9'], ['#1f4fa3', '#f2c230'], ['#17202a', '#c0392b'], ['#d35400', '#212f3d'], ['#6c3483', '#ecf0f1']], keke: [['#f4c430', '#1eb53a'], ['#f4c430', '#0072c6'], ['#1eb53a', '#f4c430'], ['#f4c430', '#c0392b']], taxi: [['#f4c430', '#17202a'], ['#ecf0f1', '#c0392b'], ['#2e86c1', '#ecf0f1'], ['#922b21', '#ecf0f1'], ['#7f8c8d', '#17202a']], poda: [['#f8f9f9', '#1eb53a'], ['#f4d03f', '#0072c6'], ['#48c9b0', '#7d3c98'], ['#e74c3c', '#f4d03f'], ['#f8f9f9', '#2471a3']], jeep: [['#f8f9f9', '#566573'], ['#1c2833', '#aab7b8'], ['#7f8c8d', '#17202a'], ['#145a32', '#d5d8dc']], lorry: [['#2471a3', '#7b5a3a'], ['#922b21', '#7b5a3a'], ['#f4d03f', '#6e4b2a']], bus: [['#1d6fb8', '#2e9e4f'], ['#0f5ea8', '#35a853'], ['#1d6fb8', '#7cc242']], police: [['#f4f6f7', '#0b3d91']], sedan: [['#111418', '#c9cdd1'], ['#e8eaec', '#333'], ['#1b2b4b', '#c9cdd1'], ['#5c1a1a', '#c9cdd1']], suv: [['#f4f6f7', '#222'], ['#1d2b3a', '#c9cdd1'], ['#6b7075', '#222'], ['#0f3d2e', '#c9cdd1']], gwagon: [['#101214', '#b8bcc0'], ['#e9ecee', '#555'], ['#2d3b2b', '#b8bcc0']], sport1: [['#c4161c', '#111']], sport2: [['#f2c200', '#111']] };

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
  if (type === 'sedan') type = 'taxi';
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
  } else if (type === 'police') {
    // double-cab pickup: white body with a dark-blue lower band, an open load bed with benches along the sides
    // (officers ride in the back), a push bar on the front and a base for the red/blue light bar on the cab roof
    P.push(colored(side([[-2.62, .5], [2.5, .5], [2.6, .98], [2.42, 1.14], [1.32, 1.2], [-.96, 1.2], [-.96, 1.0], [-2.62, 1.0]], 1.9, .07), c1));
    P.push(colored(side([[-2.64, .5], [2.52, .5], [2.57, .8], [-2.64, .8]], 1.93, .03), c2));
    G.push(colored(side([[1.32, 1.18], [.74, 1.84], [-.94, 1.84], [-.94, 1.18]], 1.84, .04), '#ffffff'));
    P.push(colored(side([[.74, 1.84], [-.94, 1.84], [-.94, 1.9], [.72, 1.9]], 1.86, .03), c1));
    P.push(colored(box(1.76, .04, 1.62), '#2f3438', M(0, 1.02, -1.79)));
    for (const sx of [-1, 1]) {
      P.push(colored(box(.07, .55, 1.66), c1, M(sx * .915, 1.27, -1.79)));
      P.push(colored(box(.11, .04, 1.66), chrome, M(sx * .915, 1.56, -1.79)));
      P.push(colored(box(.3, .07, 1.42), '#5d4037', M(sx * .7, 1.3, -1.8)));
      P.push(colored(box(.035, .62, .05), trim, M(sx * .93, 1.5, .18)));
      P.push(colored(box(.03, .4, .04), trim, M(sx * .955, 1.0, .18)));
      P.push(colored(box(.12, .3, .06), '#c0392b', M(sx * .86, 1.2, -2.64)));
      P.push(colored(box(.16, .1, .06), '#f39c12', M(sx * .86, .8, 2.56)));
      P.push(colored(cyl(.04, .04, .5, 8), '#1c1c1c', M(sx * .86, 1.75, -1.02)));
    }
    P.push(colored(box(1.86, .55, .07), c1, M(0, 1.27, -2.6)));
    P.push(colored(cyl(.04, .04, 1.76, 8), '#1c1c1c', M(0, 2.0, -1.02, 0, 0, Math.PI / 2)));
    P.push(colored(box(1.3, .3, .06), '#1c1c1c', M(0, .9, 2.58)));
    P.push(colored(box(1.62, .08, .08), '#111111', M(0, .66, 2.8)), colored(box(1.62, .08, .08), '#111111', M(0, 1.02, 2.78)));
    for (const sx of [-1, 1]) P.push(colored(box(.08, .44, .08), '#111111', M(sx * .55, .84, 2.77)));
    lights(P, 2.57, .94, .68, '#fff5d6');
    P.push(colored(box(1.94, .18, .18), trim, M(0, .55, 2.56)), colored(box(1.94, .18, .18), trim, M(0, .55, -2.63)));
    P.push(colored(box(.13, .15, .3), trim, M(-1.03, 1.42, .95)), colored(box(.13, .15, .3), trim, M(1.03, 1.42, .95)));
    P.push(colored(box(1.34, .1, .34), '#20242a', M(0, 1.95, -.1)));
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
    // a Waka Fine city bus: white body, blue skirt, green stripe, a wide windscreen and one long band of side windows with doors
    const W = '#eef3f5', DK = '#17202a';
    P.push(colored(side([[-4.85, .38], [4.85, .38], [4.92, .75], [4.72, 2.9], [-4.72, 2.9], [-4.92, .75]], 2.55, .08), W));
    P.push(colored(box(2.6, .62, 9.7), c1, M(0, .8, 0)));                 // blue skirt
    P.push(colored(box(2.6, .14, 9.7), c2, M(0, 1.2, 0)));                 // green stripe
    P.push(colored(box(2.4, .1, 9.3), c2, M(0, 2.97, 0)));                 // green roof cap
    P.push(colored(box(2.4, .86, .14), c1, M(0, .8, 4.93)));               // blue front
    P.push(colored(box(2.15, .18, .16), DK, M(0, .52, 4.98)));             // bumper
    P.push(colored(box(2.2, .2, .12), DK, M(0, .52, -4.96)));
    G.push(colored(box(2.3, 1.05, .06), '#bfe6ea', M(0, 2.0, 4.82)));      // windscreen
    G.push(colored(box(1.9, .7, .06), '#bfe6ea', M(0, 2.1, -4.8)));        // rear window
    P.push(colored(box(1.7, .26, .06), DK, M(0, 2.66, 4.78)));             // destination board
    for (const sx of [-1, 1]) {
      G.push(colored(box(.03, .95, 8.4), '#bfe6ea', M(sx * 1.285, 2.02, -.2)));
      P.push(colored(box(.04, .06, 8.6), DK, M(sx * 1.29, 2.52, -.2)), colored(box(.04, .06, 8.6), DK, M(sx * 1.29, 1.52, -.2)));
      for (let i = -3; i <= 3; i++) P.push(colored(box(.05, .98, .09), W, M(sx * 1.29, 2.02, i * 1.2 - .2)));
    }
    for (const z of [2.6, -2.0]) { P.push(colored(box(.05, 1.55, .08), DK, M(1.3, 1.55, z - .55)), colored(box(.05, 1.55, .08), DK, M(1.3, 1.55, z + .55))); }
    lights(P, 4.95, .85, .8, '#fff5d6'); lights(P, -4.96, .92, .9, '#c0392b');
  } else if (type === 'sport1' || type === 'sport2') {
    // low supercars: a long nose, the cabin set back, a wide stance, vents and a wing
    const w1 = type === 'sport1';
    P.push(colored(side(w1 ? [[-2.2, .3], [2.25, .3], [2.3, .52], [1.4, .66], [.6, .8], [-.3, 1.0], [-1.0, 1.02], [-1.9, .86], [-2.28, .7]] : [[-2.15, .3], [2.2, .3], [2.25, .46], [.9, .6], [.2, .72], [-.5, 1.0], [-1.1, .98], [-2.0, .8], [-2.22, .62]], w1 ? 1.95 : 2.0, .09), c1));
    G.push(colored(side(w1 ? [[.55, .8], [.05, 1.08], [-.95, 1.08], [-1.45, .84]] : [[.2, .72], [-.35, 1.04], [-1.05, 1.02], [-1.5, .78]], w1 ? 1.7 : 1.76, .05), '#ffffff'));
    P.push(colored(box(1.9, .05, .6), '#15181b', M(0, w1 ? .75 : .7, 1.55)), colored(box(1.9, .12, .3), '#15181b', M(0, .38, 2.28)), colored(box(1.9, .14, .3), '#15181b', M(0, .38, -2.28)));
    P.push(colored(box(1.9, .06, .5), '#15181b', M(0, 1.0, -2.2)), colored(box(.06, .26, .2), '#15181b', M(-.7, .88, -2.1)), colored(box(.06, .26, .2), '#15181b', M(.7, .88, -2.1)));
    for (const sx of [-1, 1]) { P.push(colored(box(.04, .16, .7), '#15181b', M(sx * .98, .56, -.55))); P.push(colored(box(.12, .1, .3), chrome, M(sx * .98, .86, .6))); }
    lights(P, 2.24, .52, .62, '#fff8e0', [.5, .07, .05]); lights(P, -2.27, .72, .66, '#d01818', [.5, .08, .05]);
  } else if (type === 'suv' || type === 'gwagon') {
    const bx = type === 'gwagon';
    P.push(colored(side(bx ? [[-2.3, .48], [2.28, .48], [2.35, 1.18], [2.15, 1.3], [1.15, 1.34], [-2.28, 1.34]] : [[-2.35, .45], [2.3, .45], [2.38, .95], [2.05, 1.2], [1.0, 1.28], [-2.3, 1.28]], 1.92, .07), c1));
    G.push(colored(side(bx ? [[1.15, 1.32], [.95, 1.92], [-2.18, 1.92], [-2.22, 1.32]] : [[1.0, 1.26], [.35, 1.86], [-2.0, 1.86], [-2.3, 1.3]], 1.84, .04), '#ffffff'));
    P.push(colored(side(bx ? [[.95, 1.92], [-2.18, 1.92], [-2.18, 1.98], [.93, 1.98]] : [[.35, 1.86], [-2.0, 1.86], [-2.0, 1.92], [.33, 1.92]], 1.86, .03), c1));
    P.push(colored(box(1.9, .22, .2), '#15181b', M(0, .55, 2.36)), colored(box(1.9, .22, .2), '#15181b', M(0, .55, -2.36)));
    if (bx) { P.push(colored(cyl(.4, .4, .26, 14), '#15181b', M(0, 1.05, -2.45, Math.PI / 2)), colored(box(.08, .08, 2.2), '#15181b', M(-.72, 2.04, -.6)), colored(box(.08, .08, 2.2), '#15181b', M(.72, 2.04, -.6))); for (const sx of [-1, 1]) P.push(colored(box(.14, .5, .12), '#15181b', M(sx * 1.0, 1.3, 2.0))); }
    else P.push(colored(box(1.4, .06, .3), '#15181b', M(0, 1.0, 2.4)), colored(box(1.88, .05, .12), chrome, M(0, 1.25, 1.2)));
    lights(P, 2.3, bx ? 1.02 : .98, .7, '#fff8e0', [.34, .14, .06]); lights(P, -2.3, bx ? 1.02 : .98, .74, '#d01818');
    for (const sx of [-1, 1]) { G.push(colored(box(.03, .58, 1.2), '#ffffff', M(sx * .975, 1.5, .5))); G.push(colored(box(.03, .58, 1.1), '#ffffff', M(sx * .975, 1.5, -.8))); P.push(colored(box(.14, .14, .4), chrome, M(sx * 1.03, 1.55, .5))); }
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
// police pickups: POLICE on the doors and tailgate, red/blue roof lights with a glow, and a light pool on the road
// at night (sprites and an additive disc rather than real lights, so the city's shaders don't recompile)
let KIT = null;
function policeKit() {
  if (KIT) return KIT;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const glow = new THREE.CanvasTexture(c); glow.colorSpace = THREE.SRGBColorSpace;
  KIT = {
    glow, lens: new THREE.BoxGeometry(.54, .11, .26), pool: new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
    letters: new THREE.MeshStandardMaterial({ map: textTex('POLICE', { w: 512, h: 128, fg: '#0b3d91', outline: null }), transparent: true, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    door: new THREE.PlaneGeometry(1.7, .42), gate: new THREE.PlaneGeometry(1.25, .32), beam: new THREE.PlaneGeometry(5.5, 15).rotateX(-Math.PI / 2),
  };
  return KIT;
}
const LENS_OFF = { r: 0x5a0d0d, b: 0x0d1d5a };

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
    if (type === 'police') this.addPoliceKit();
    scene.add(this.group); this.scene = scene; wheelMesh(scene);
    this.place(0);
  }
  // headlights and tail lights at night: glow sprites and a pool of light on the road ahead (no real lights, so the shaders never recompile)
  lamps(night) {
    if (night < .12) { if (this.lampG) this.lampG.visible = false; return; }
    const K = policeKit();
    if (!this.lampG) {
      const g = this.lampG = new THREE.Group(), S = this.spec, fz = S.len / 2, y = this.type === 'okada' ? .86 : this.type === 'keke' ? .8 : Math.min(1.0, (S.wheels[0][3] || .3) + .45), x = this.type === 'okada' || this.type === 'keke' ? 0 : S.wid * .3;
      const hm = new THREE.SpriteMaterial({ map: K.glow, color: 0xfff1c8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }), tm = new THREE.SpriteMaterial({ map: K.glow, color: 0xff2020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
      this.lampM = { hm, tm };
      for (const sx of x ? [-1, 1] : [0]) { const h = new THREE.Sprite(hm); h.scale.set(1.5, 1.5, 1); h.position.set(sx * x, y, fz + .1); g.add(h); const t = new THREE.Sprite(tm); t.scale.set(.9, .9, 1); t.position.set(sx * x, y, -fz - .1); g.add(t); }
      const pm = new THREE.Mesh(K.beam, new THREE.MeshBasicMaterial({ map: K.glow, color: 0xffe9b0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
      pm.position.set(0, .1 - (this.y || 0) * 0 , fz + 7); pm.renderOrder = 2; g.add(pm); this.lampBeam = pm;
      this.group.add(g);
    }
    this.lampG.visible = true; const o = Math.min(1, night * 1.3);
    this.lampM.hm.opacity = .95 * o; this.lampM.tm.opacity = (this.speed < -.3 ? .9 : .55 + (this.braking ? .4 : 0)) * o; this.lampBeam.material.opacity = .42 * o; this.lampBeam.position.y = .06;
  }
  addPoliceKit() {
    const K = policeKit(), g = this.group;
    for (const sx of [-1, 1]) { const d = new THREE.Mesh(K.door, K.letters); d.position.set(sx * .962, 1.0, .2); d.rotation.y = sx * Math.PI / 2; g.add(d); }
    const gate = new THREE.Mesh(K.gate, K.letters); gate.position.set(0, 1.3, -2.645); gate.rotation.y = Math.PI; g.add(gate);
    const red = new THREE.MeshBasicMaterial({ color: LENS_OFF.r }), blue = new THREE.MeshBasicMaterial({ color: LENS_OFF.b });
    const lr = new THREE.Mesh(K.lens, red), lb = new THREE.Mesh(K.lens, blue); lr.position.set(-.34, 2.06, -.1); lb.position.set(.34, 2.06, -.1); g.add(lr, lb);
    const sm = col => new THREE.SpriteMaterial({ map: K.glow, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false });
    const gr = new THREE.Sprite(sm(0xff2a2a)), gb = new THREE.Sprite(sm(0x3a66ff));
    for (const [s, l] of [[gr, lr], [gb, lb]]) { s.scale.set(2.6, 2.6, 1); s.position.copy(l.position); g.add(s); }
    const pool = new THREE.Mesh(K.pool, new THREE.MeshBasicMaterial({ map: K.glow, color: 0xff2a2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
    pool.position.y = .12; pool.renderOrder = 2; g.add(pool);
    this.kit = { red, blue, gr, gb, pool, on: false, off: Math.random() };
  }
  // the roof lights: red twice, blue twice, over and over; night makes the glow and the light on the road stronger
  flash(t, on, night = 0) {
    const k = this.kit; if (!k) return;
    if (!on) {
      if (k.on) { k.on = false; k.red.color.setHex(LENS_OFF.r); k.blue.color.setHex(LENS_OFF.b); k.gr.material.opacity = k.gb.material.opacity = k.pool.material.opacity = 0; }
      return;
    }
    k.on = true;
    const ph = (t * 1.8 + k.off) % 1, blink = Math.floor(ph * 8) % 2 === 0, r = ph < .5 && blink, b = ph >= .5 && blink, glow = .45 + night * .55;
    k.red.color.setHex(r ? 0xff3b3b : LENS_OFF.r); k.blue.color.setHex(b ? 0x5b86ff : LENS_OFF.b);
    k.gr.material.opacity = r ? glow : 0; k.gb.material.opacity = b ? glow : 0;
    k.pool.material.color.setHex(r ? 0xff2a2a : 0x2a4dff); k.pool.material.opacity = r || b ? night * .5 : 0;
  }
  addSlogan(rng) {
    const k = rng.i(0, SLOGANS.length - 1), col = k % 2, row = Math.floor(k / 2), mk = (w, h) => { const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, (col + a.getX(i)) / 2, 1 - (row * 128 + (1 - a.getY(i)) * 128) / 640); return g; };
    const S = this.spec, Mt = mats();
    if (this.type === 'poda') { for (const sx of [-1, 1]) { const p = new THREE.Mesh(mk(3.2, .8), Mt.slogan); p.position.set(sx * .95, 1.0, -.2); p.rotation.y = sx * Math.PI / 2; this.group.add(p); } const f = new THREE.Mesh(mk(1.6, .4), Mt.slogan); f.position.set(0, 1.98, 2.0); f.rotation.x = -.6; this.group.add(f); }
    else if (this.type === 'keke') { const p = new THREE.Mesh(mk(1.2, .3), Mt.slogan); p.position.set(0, 1.2, -1.36); p.rotation.y = Math.PI; this.group.add(p); }
    else { const p = new THREE.Mesh(mk(2.2, .55), Mt.slogan); p.position.set(0, 2.2, 3.55); this.group.add(p); }
  }
  dispose() {
    if (this.lampM) { this.lampM.hm.dispose(); this.lampM.tm.dispose(); this.lampBeam.material.dispose(); }
    this.scene.remove(this.group); this.body.geometry.dispose(); if (this.glass) this.glass.geometry.dispose();
    if (this.kit) for (const m of [this.kit.red, this.kit.blue, this.kit.gr.material, this.kit.gb.material, this.kit.pool.material]) m.dispose();
  }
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

// ---------- car-shaped collisions ----------
// each vehicle is a capsule along its heading (as long as it is, as wide as it is), so you can pass close alongside another one
function capEnds(x, z, h, S) { const L = Math.max(0, (S.len - S.wid) / 2), sx = Math.sin(h) * L, sz = Math.cos(h) * L; return [x - sx, z - sz, x + sx, z + sz]; }
export function capsuleGap(ax, az, ah, aS, bx, bz, bh, bS) {
  const [p1x, p1z, p2x, p2z] = capEnds(ax, az, ah, aS), [q1x, q1z, q2x, q2z] = capEnds(bx, bz, bh, bS);
  const d1x = p2x - p1x, d1z = p2z - p1z, d2x = q2x - q1x, d2z = q2z - q1z, rx = p1x - q1x, rz = p1z - q1z;
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, f = d2x * rx + d2z * rz, c = d1x * rx + d1z * rz, bb = d1x * d2x + d1z * d2z;
  let sN, tN; const den = a * e - bb * bb;
  sN = den > 1e-6 ? clamp((bb * f - c * e) / den, 0, 1) : 0;
  tN = e > 1e-6 ? (bb * sN + f) / e : 0;
  if (tN < 0) { tN = 0; sN = a > 1e-6 ? clamp(-c / a, 0, 1) : 0; } else if (tN > 1) { tN = 1; sN = a > 1e-6 ? clamp((bb - c) / a, 0, 1) : 0; }
  const cx = p1x + d1x * sN, cz = p1z + d1z * sN, ox = q1x + d2x * tN, oz = q1z + d2z * tN, dx = cx - ox, dz = cz - oz, d = Math.hypot(dx, dz);
  return { d, nx: d > 1e-4 ? dx / d : Math.cos(ah), nz: d > 1e-4 ? dz / d : -Math.sin(ah), min: (aS.wid + bS.wid) / 2 };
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
      if (Math.abs(o.x - r.x) > 7 || Math.abs(o.z - r.z) > 7) continue;
      const g = capsuleGap(r.x, r.z, v.heading, S, o.x, o.z, o.heading, o.spec);
      if (g.d < g.min) {
        const pen = g.min - g.d, rel = Math.abs(v.speed - (o.speed || 0) * Math.cos(angD(v.heading, o.heading)));
        r.x += g.nx * pen; r.z += g.nz * pen;
        hit = true;
        // the other vehicle is knocked aside a little, and people come to shout about it
        o.x -= g.nx * Math.min(.9, pen * .5 + rel * .03); o.z -= g.nz * Math.min(.9, pen * .5 + rel * .03); o.heading += clamp(g.nx * Math.cos(v.heading) - g.nz * Math.sin(v.heading), -1, 1) * rel * .004;
        if (o.ai) { o.speed *= .15; o.wait = Math.max(o.wait || 0, 1.5); }
        if (rel > 1.5) ctx.bump?.(v, o, rel);
        v.speed *= -.15;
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
  constructor(scene, ctx) { this.scene = scene; this.ctx = ctx; this.list = []; this.parked = new Map(); this.rng = new Rng(99); this.cool = 0; this.pcool = 0; this.extra = null; }
  // everything on the road that you or a townsperson can bump into (extra = the police pickups, see police.js)
  all() { const e = this.extra ? this.extra() : []; return [...this.list, ...this.parked.values(), ...e]; }
  fill(P, frac = .5) { const cap = Math.round(this.ctx.cap() * frac); for (let k = 0; k < cap * 2 && this.list.length < cap; k++) this.spawn(P); }
  spawn(P) {
    const r0 = this.rng;
    for (let a = 0; a < 20; a++) {
      const ang = r0.r(0, 6.28), d = r0.r(140, 420), x = P.x + Math.cos(ang) * d, z = P.z + Math.sin(ang) * d, q = nearestRoad(x, z);
      if (!q || q.d > 25 || !TRAFFIC_KINDS.has(q.r.kind) || q.r.len < 120) continue;
      const r = q.r, u = urbanAt(x, z);
      const type = r0.wpick(['okada', 'keke', 'taxi', 'poda', 'jeep', 'lorry', 'sedan', 'suv', 'gwagon', 'sport1', 'sport2'], t => ({ okada: 3.2 + u, keke: 1.2 + u, taxi: 2 + u, poda: 1.6, jeep: .8, lorry: r.kind === 'hw' ? 1 : .15, sedan: 1.4 + u, suv: 1.1 + u, gwagon: .45 + u * .4, sport1: .12 + u * .25, sport2: .1 + u * .22 }[t]));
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
    if (this.list.length < cap && this.cool <= 0) { this.spawn(P); this.cool = .3; }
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
      if (!block && this.extra) for (const o of this.extra()) { if (Math.hypot(o.x - v.x, o.z - v.z) < 30 && check(o.x, o.z, o.spec.wid / 2)) { block = true; break; } }
      if (v.wait > 0) { v.wait -= dt; block = true; }
      // a police pickup with its siren on is coming: pull over to the side and stop until it has passed
      if (v.yieldT > 0) { v.yieldT -= dt; block = true; } else if (v.pull) v.pull = Math.max(0, v.pull - dt * .7);
      v.speed = lerp(v.speed, block ? 0 : v.cruise, clamp(dt * (block ? 3.5 : .7), 0, 1));
      if (block && d < 60) { v.honk += dt; if (v.honk > 1.6 && this.rng.chance(dt * 1.5)) { this.ctx.sound('horn', v.x, v.z, v.type); v.honk = 0; } } else v.honk = 0;
      if (v.type === 'poda' && !block && this.rng.chance(dt * .02)) v.wait = this.rng.r(3, 6);
      v.s += v.dir * v.speed * dt;
      if (v.s <= 0 || v.s >= r.len) { if (!this.turnOnto(v)) { v.dir *= -1; v.s = clamp(v.s, 0, r.len); } }
      let i = v.i || 0; const R2 = v.r; while (i < R2.n - 2 && R2.s[i + 1] < v.s) i++; while (i > 0 && R2.s[i] > v.s) i--; v.i = i;
      const t = (v.s - R2.s[i]) / ((R2.s[i + 1] - R2.s[i]) || 1), tx = (R2.x[i + 1] - R2.x[i]) * v.dir, tz = (R2.z[i + 1] - R2.z[i]) * v.dir, l = Math.hypot(tx, tz) || 1;
      const lane = R2.w / 4 + (v.type === 'okada' ? .6 : 0) + (v.pull || 0), cx = lerp(R2.x[i], R2.x[i + 1], t), cz = lerp(R2.z[i], R2.z[i + 1], t);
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
        const rng = new Rng(Math.floor(hsh * 1e7)), type = rng.wpick(['okada', 'keke', 'taxi', 'poda', 'jeep', 'sedan', 'suv', 'gwagon', 'sport1', 'sport2'], t => ({ okada: 3, keke: 1.5, taxi: 2, poda: 1.2, jeep: .8, sedan: 1.2, suv: 1, gwagon: .4, sport1: .08, sport2: .08 }[t]));
        const off = r.w / 2 - SPEC[type].wid / 2 - .15, x = x0 - tz / l * sd * off, z = z0 + tx / l * sd * off;
        const v = new Vehicle(this.scene, type, x, z, Math.atan2(tx, tz) + (rng.chance(.5) ? Math.PI : 0), rng); v.parkedKey = key; this.parked.set(key, v);
      }
    }
    for (const [k, v] of this.parked) if (!want.has(k) && !v.keep && Math.hypot(v.x - P.x, v.z - P.z) > R + 40) { v.dispose(); this.parked.delete(k); }
  }
  updateWheels(P, extra = []) {
    const W = WHEELS; if (!W) return; let idx = 0;
    for (const v of new Set([...this.all(), ...extra])) { if (!v.group.visible || Math.hypot(v.x - P.x, v.z - P.z) > 260) continue; if (idx > W.instanceMatrix.count - 8) break; idx = v.wheels(W, idx); }
    if (P.vehicle && !this.parked.has(P.vehicle.parkedKey) && !this.list.includes(P.vehicle) && !extra.includes(P.vehicle) && !(this.extra && this.extra().includes(P.vehicle))) idx = P.vehicle.wheels(W, idx);
    W.count = idx; W.instanceMatrix.needsUpdate = true;
  }
}
