import * as THREE from 'three';
import { Vehicle } from './vehicles.js?v=5';
import { HOODS, TOWNS, LANDMARKS } from './geo.js';
import { roads, nearestRoad, randomStreetSpot, surfaceH } from './roads.js?v=4';
import { Rng, clamp } from './util.js';

const DEST = [...HOODS, ...TOWNS, ...LANDMARKS]
  .filter(p => p.name && p.x !== undefined && p.z !== undefined)
  .filter((p, i, a) => a.findIndex(q => q.name === p.name) === i);

export class TransportSystem {
  constructor(game) {
    this.game = game;
    this.rng = new Rng(82481);
    this.active = null;
    this.stops = [];
    this.destinations = DEST.slice(0, 28);
    this.graph = this._buildRoadGraph();
    this._buildStops();
  }

  _buildStops() {
    const scene = this.game.scene;
    const places = [HOODS.find(p => p.name === 'Lumley'), HOODS.find(p => p.name === 'Congo Cross'), TOWNS.find(p => p.name === 'Bo'), TOWNS.find(p => p.name === 'Makeni')].filter(Boolean);
    for (const p of places) {
      const q = nearestRoad(p.x, p.z);
      const x = q ? q.r.x[q.i] : p.x, z = q ? q.r.z[q.i] : p.z;
      const g = new THREE.Group(), y = surfaceH(x, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x26352e }));
      pole.position.y = 1.4;
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.7, .72, .12), new THREE.MeshStandardMaterial({ color: 0x21c55d }));
      board.position.set(0, 2.35, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.4, .12, 1.25), new THREE.MeshStandardMaterial({ color: 0xf4d03f }));
      roof.position.set(0, 2.75, 0);
      g.add(pole, board, roof); g.position.set(x, y, z); scene.add(g);
      const heading = q ? Math.atan2(q.tx, q.tz) : 0;
      const vehicle = p.name === 'Lumley' ? null : new Vehicle(scene, 'bus', x, z, heading, this.rng);
      if (vehicle) vehicle.keep = true;
      this.stops.push({ name: p.name, x, z, y, group: g, kind: p.name === 'Lumley' ? 'car-stop' : 'bus-stop', vehicle, shoutAt: -99 });
    }
  }

  _buildRoadGraph() {
      const nodes = [], cells = new Map(), cellSize = 24;
      const cellKey = (x, z) => `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
      const addNode = (x, z, road) => {
        const n = { x, z, road, edges: [] }; nodes.push(n);
        const k = cellKey(x, z); const list = cells.get(k) || []; list.push(n); cells.set(k, list); return n;
      };
      for (const r of roads) {
        const line = [];
        for (let i = 0; i < r.n; i += 3) line.push(addNode(r.x[i], r.z[i], r));
        if (r.n > 1 && line.length === 1) line.push(addNode(r.x[r.n - 1], r.z[r.n - 1], r));
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], b = line[i], cost = Math.hypot(a.x - b.x, a.z - b.z);
          a.edges.push({ to: b, cost }); b.edges.push({ to: a, cost });
        }
      }
      for (const n of nodes) {
        const cx = Math.floor(n.x / cellSize), cz = Math.floor(n.z / cellSize);
        for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) {
          for (const q of cells.get(`${x},${z}`) || []) {
            if (q === n || q.road === n.road) continue;
            const d = Math.hypot(q.x - n.x, q.z - n.z);
            if (d < 16) { n.edges.push({ to: q, cost: d }); q.edges.push({ to: n, cost: d }); }
          }
        }
      }
      return nodes;
    }

    _nearestNode(x, z) {
      let best = null, bd = Infinity;
      for (const n of this.graph) {
        const d = Math.hypot(n.x - x, n.z - z);
        if (d < bd) { bd = d; best = n; }
      }
      return best;
    }

    _roadRoute(from, to) {
      const start = this._nearestNode(from.x, from.z), goal = this._nearestNode(to.x, to.z);
      if (!start || !goal) return [from, to];
      const dist = new Map([[start, 0]]), prev = new Map(), open = [{ node: start, cost: 0 }];
      while (open.length) {
        open.sort((a, b) => a.cost - b.cost); const cur = open.shift();
        if (cur.node === goal) break;
        if (cur.cost !== dist.get(cur.node)) continue;
        for (const edge of cur.node.edges) {
          const nd = cur.cost + edge.cost;
          if (nd < (dist.get(edge.to) ?? Infinity)) { dist.set(edge.to, nd); prev.set(edge.to, cur.node); open.push({ node: edge.to, cost: nd }); }
        }
      }
      if (!prev.has(goal)) return [from, to];
      const route = []; for (let n = goal; n; n = prev.get(n)) route.push(n);
      route.reverse();
      return [{ x: from.x, z: from.z }, ...route.map(n => ({ x: n.x, z: n.z })), { x: to.x, z: to.z }];
    }

  fare(mode, distance) {
    const km = distance / 1000;
    return mode === 'bus' ? Math.max(12, Math.round(10 + km * 3)) : mode === 'poda' ? Math.max(18, Math.round(15 + km * 6)) : Math.max(25, Math.round(20 + km * 9));
  }

  book(mode, destination) {
    if (!destination || this.active) { this.game.ui.notify(this.active ? 'Finish or cancel your current ride first.' : 'Choose a destination.', 'warn'); return false; }
    if ((this.game.world?.crimes?.wantedStars || 0) > 0 || this.game.police?.holding) { this.game.ui.notify('No driver will take you while the police are after you.', 'warn'); return false; }
    const P = this.game.P, d = Math.hypot(destination.x - P.x, destination.z - P.z);
    const fare = this.fare(mode, d);
    if (this.game.S.money < fare) { this.game.ui.notify(`You need NLe ${fare} for this ride.`, 'warn'); return false; }
    const q = nearestRoad(P.x, P.z);
    const heading = q ? Math.atan2(q.tx, q.tz) : P.heading;
    const spot = q ? { x: q.r.x[q.i], z: q.r.z[q.i] } : randomStreetSpot(P.x, P.z, 0, 40, this.rng) || { x: P.x, z: P.z };
    const type = mode === 'bus' ? 'bus' : mode === 'poda' ? 'poda' : 'taxi';
    const v = new Vehicle(this.game.scene, type, spot.x, spot.z, heading, this.rng);
    v.keep = true; this.game.P.vehicle = v; this.game.mount(v);
    this.game.S.money -= fare; this.game.dirty = true;
    const roadTarget = nearestRoad(destination.x, destination.z);
    const target = roadTarget ? { x: roadTarget.r.x[roadTarget.i], z: roadTarget.r.z[roadTarget.i] } : destination;
    const route = this._roadRoute(spot, target);
    this.active = { mode, type, vehicle: v, destination, fare, started: this.game.clock, route, routeIndex: 1, shout: mode === 'bus' ? `Waka Fine driver: “${destination.name}! ${destination.name}!` : `${mode === 'poda' ? 'Poda-poda' : 'Taxi'} driver: “Going to ${destination.name}!”` };
    this.game.ui.notify(this.active.shout, 'good');
    return true;
  }

  update(dt) {
    const P = this.game.P;
    for (const stop of this.stops) {
      if (Math.hypot(P.x - stop.x, P.z - stop.z) > 24 || this.game.clock - stop.shoutAt < 12) continue;
      stop.shoutAt = this.game.clock;
      const dest = this.rng.pick(this.destinations);
      const driver = stop.kind === 'bus-stop' ? 'Waka Fine driver' : 'Car-stop driver';
      this.game.ui.notify(`${driver}: “${dest.name}! ${dest.name}!”`, 'good');
    }
    const a = this.active;
    if (!a) return;
    const v = a.vehicle;
    const target = a.route[Math.min(a.routeIndex, a.route.length - 1)];
    let dx = target.x - v.x, dz = target.z - v.z, d = Math.hypot(dx, dz);
    if (d < 2 && a.routeIndex < a.route.length - 1) { a.routeIndex++; return; }
    if (d < 9 && a.routeIndex >= a.route.length - 1) {
      P.x = target.x; P.z = target.z; P.y = surfaceH(P.x, P.z); P.vehicle = null;
      this.game.scene.add(P.person.group); P.person.group.scale.setScalar(this.game.you.height || 1);
      v.dispose(); this.active = null;
      this.game.ui.notify(`Arrived at ${a.destination.name}. Fare: NLe ${a.fare}.`, 'good');
      return;
    }
    const speed = a.mode === 'bus' ? 10 : a.mode === 'poda' ? 12 : 15;
    v.heading = Math.atan2(dx, dz); v.speed = speed;
    v.x += dx / d * speed * dt; v.z += dz / d * speed * dt;
    v.place(dt); P.x = v.x; P.z = v.z; P.y = v.y; P.heading = v.heading;
    P.person.pose(v.spec.rider, dt);
  }

  cancel() {
    if (!this.active) return;
    const v = this.active.vehicle;
    this.game.P.vehicle = null; this.game.scene.add(this.game.P.person.group);
    v.dispose(); this.active = null; this.game.ui.notify('Ride cancelled.');
  }

  mapIcon() {
    return this.active ? { x: this.active.vehicle.x, z: this.active.vehicle.z, destination: this.active.destination } : null;
  }
}
