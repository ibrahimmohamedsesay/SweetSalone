// Walking network for townspeople: nodes on both pavements of every street, plus doors, market stalls and
// music spots, linked where nothing blocks the way. A* finds paths over it.
// The country is big, so the graph is built in tiles around where people actually are (ensure()).
import { roads } from '../roads.js?v=3';
import { buildings, stalls, musicSpots, hitsSolid } from '../buildings.js?v=3';
import { seaAt } from '../geo.js';

const CELL = 6;          // node spacing along a pavement, and the lookup grid size
const TILE = 192;        // graph is built tile by tile on demand
const MAX_EXPAND = 6000; // stop a path search that grows too big

class BinHeap {
  constructor() { this.k = []; this.v = []; }
  empty() { return this.k.length === 0; }
  push(key, val) { this.k.push(key); this.v.push(val); this._up(this.k.length - 1); }
  pop() {
    const key = this.k[0];
    const lk = this.k.pop(), lv = this.v.pop();
    if (this.k.length) { this.k[0] = lk; this.v[0] = lv; this._down(0); }
    return key;
  }
  _up(i) { while (i > 0) { const p = (i - 1) >> 1; if (this.v[p] <= this.v[i]) break; this._swap(p, i); i = p; } }
  _down(i) {
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let s = i;
      if (l < this.k.length && this.v[l] < this.v[s]) s = l;
      if (r < this.k.length && this.v[r] < this.v[s]) s = r;
      if (s === i) break;
      this._swap(i, s); i = s;
    }
  }
  _swap(a, b) {
    const k = this.k[a]; this.k[a] = this.k[b]; this.k[b] = k;
    const v = this.v[a]; this.v[a] = this.v[b]; this.v[b] = v;
  }
}

const tkey = (tx, tz) => tx * 100003 + tz;

class NavGraph {
  constructor() {
    this.nodes = [];
    this.grid = new Map();
    this.tiles = new Set();
    this.built = false;
    this._stamp = 0;
    this._roadIdx = null;   // tile -> roads passing through
    this._doorIdx = null;   // tile -> door/stall/music spots
  }
  _k(gx, gz) { return gx * 100003 + gz; }
  _add(x, z, kind, extra) {
    const id = this.nodes.length;
    const node = { id, x, z, kind, links: [], g: 0, f: 0, from: -1, seen: 0, ...extra };
    this.nodes.push(node);
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
    const k = this._k(gx, gz);
    let arr = this.grid.get(k);
    if (!arr) this.grid.set(k, arr = []);
    arr.push(id);
    return id;
  }
  nearby(x, z, radius) {
    const out = [];
    const c0x = Math.floor((x - radius) / CELL), c1x = Math.floor((x + radius) / CELL);
    const c0z = Math.floor((z - radius) / CELL), c1z = Math.floor((z + radius) / CELL);
    const r2 = radius * radius;
    for (let gx = c0x; gx <= c1x; gx++) for (let gz = c0z; gz <= c1z; gz++) {
      const arr = this.grid.get(this._k(gx, gz));
      if (!arr) continue;
      for (const id of arr) {
        const n = this.nodes[id];
        const dx = n.x - x, dz = n.z - z;
        if (dx * dx + dz * dz <= r2) out.push(id);
      }
    }
    return out;
  }
  _link(a, b) {
    if (a === b) return;
    const A = this.nodes[a], B = this.nodes[b];
    for (const l of A.links) if (l.to === b) return;
    const d = Math.hypot(A.x - B.x, A.z - B.z);
    A.links.push({ to: b, d });
    B.links.push({ to: a, d });
  }
  _blocked(x0, z0, x1, z1, pad = 0.35) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(len / 2));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (hitsSolid(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, pad)) return true;
    }
    return false;
  }
  // index roads and doors by tile once; the nodes themselves are made per tile later
  build() {
    if (this.built) return;
    this.built = true;
    this._roadIdx = new Map();
    for (const r of roads) {
      if (r.kind === 'runway' || (r.kind === 'hw' && !r.zone)) continue;   // nobody strolls along open highway
      const seen = new Set();
      for (let i = 0; i < r.n; i++) {
        const k = tkey(Math.floor(r.x[i] / TILE), Math.floor(r.z[i] / TILE));
        if (seen.has(k)) continue; seen.add(k);
        let arr = this._roadIdx.get(k); if (!arr) this._roadIdx.set(k, arr = []); arr.push(r);
      }
    }
    this._doorIdx = new Map();
    const put = (x, z, kind, extra) => { const k = tkey(Math.floor(x / TILE), Math.floor(z / TILE)); let arr = this._doorIdx.get(k); if (!arr) this._doorIdx.set(k, arr = []); arr.push({ x, z, kind, ...extra }); };
    for (const b of buildings) {
      const off = b.d / 2 + 0.6;
      put(b.x + Math.sin(b.th) * off, b.z + Math.cos(b.th) * off, 'door', { b });
    }
    for (const s of stalls) put(s.x, s.z, 'stall');
    for (const m of musicSpots) put(m.x, m.z, 'music');
  }
  ensure(x, z, radius = 160) {
    this.build();
    const t0x = Math.floor((x - radius) / TILE), t1x = Math.floor((x + radius) / TILE);
    const t0z = Math.floor((z - radius) / TILE), t1z = Math.floor((z + radius) / TILE);
    for (let tx = t0x; tx <= t1x; tx++) for (let tz = t0z; tz <= t1z; tz++) this._buildTile(tx, tz);
  }
  _buildTile(tx, tz) {
    const k = tkey(tx, tz);
    if (this.tiles.has(k)) return;
    this.tiles.add(k);
    const x0 = tx * TILE, z0 = tz * TILE, inTile = (x, z) => x >= x0 && x < x0 + TILE && z >= z0 && z < z0 + TILE;
    const fresh = [];
    // pavement nodes on both sides of each street
    for (const r of this._roadIdx.get(k) || []) {
      const off = r.w / 2 + (r.gut ? 0.6 : 0) + (r.sw ? 0.22 + r.sw * 0.5 : 1.2);
      for (let s = CELL / 2; s < r.len; s += CELL) {
        let lo = 0, hi = r.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.s[m] < s) lo = m; else hi = m; }
        const i = lo, span = (r.s[i + 1] - r.s[i]) || 1, t = (s - r.s[i]) / span;
        const cx = r.x[i] + (r.x[i + 1] - r.x[i]) * t, cz = r.z[i] + (r.z[i + 1] - r.z[i]) * t;
        if (!inTile(cx, cz)) continue;
        if (r.jn[i]) continue;                            // junction boxes: people cross there instead
        const ddx = r.x[i + 1] - r.x[i], ddz = r.z[i + 1] - r.z[i], l = Math.hypot(ddx, ddz) || 1, nx = -ddz / l, nz = ddx / l;
        for (const side of [-1, 1]) {
          const x = cx + nx * side * off, z = cz + nz * side * off;
          if (seaAt(x, z) > -3 || hitsSolid(x, z, 0.3)) continue;
          fresh.push(this._add(x, z, 'road', { road: r, s, side }));
        }
      }
    }
    for (const id of fresh) {
      const n = this.nodes[id];
      for (const other of this.nearby(n.x, n.z, CELL * 1.65)) {
        if (other === id) continue;
        const m = this.nodes[other];
        if (m.kind !== 'road') continue;
        if (m.x === n.x && m.z === n.z) continue;
        if (!this._blocked(n.x, n.z, m.x, m.z)) this._link(id, other);
      }
    }
    // doors, stalls and music spots, each linked to the nearest pavement node it can walk to
    for (const d of this._doorIdx.get(k) || []) {
      if (seaAt(d.x, d.z) > -3) continue;
      const id = this._add(d.x, d.z, d.kind, d.b ? { b: d.b } : undefined);
      let best = -1, bd = Infinity;
      for (const other of this.nearby(d.x, d.z, 14)) {
        const n = this.nodes[other];
        if (n.kind !== 'road') continue;
        const dd = (n.x - d.x) ** 2 + (n.z - d.z) ** 2;
        if (dd < bd && !this._blocked(d.x, d.z, n.x, n.z, 0.2)) { bd = dd; best = other; }
      }
      if (best >= 0) this._link(id, best);
    }
  }
  findPath(x0, z0, x1, z1) {
    this.ensure((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 40);
    const sIds = this.nearby(x0, z0, 12);
    const eIds = this.nearby(x1, z1, 12);
    if (!sIds.length || !eIds.length) return null;
    let sId = sIds[0], eId = eIds[0], bs = Infinity, be = Infinity;
    for (const id of sIds) { const n = this.nodes[id]; if (!n.links.length) continue; const d = (n.x - x0) ** 2 + (n.z - z0) ** 2; if (d < bs) { bs = d; sId = id; } }
    for (const id of eIds) { const n = this.nodes[id]; if (!n.links.length) continue; const d = (n.x - x1) ** 2 + (n.z - z1) ** 2; if (d < be) { be = d; eId = id; } }
    const stamp = ++this._stamp;
    const S = this.nodes[sId], E = this.nodes[eId];
    S.g = 0; S.f = Math.hypot(S.x - E.x, S.z - E.z); S.from = -1; S.seen = stamp;
    const open = new BinHeap();
    open.push(sId, S.f);
    const closed = new Set();
    while (!open.empty()) {
      const curId = open.pop();
      if (closed.has(curId)) continue;
      closed.add(curId);
      if (closed.size > MAX_EXPAND) return null;
      const cur = this.nodes[curId];
      if (curId === eId) return this._reconstruct(eId, x0, z0, x1, z1);
      for (const l of cur.links) {
        const nb = this.nodes[l.to];
        if (closed.has(l.to)) continue;
        const g = cur.g + l.d;
        if (nb.seen !== stamp || g < nb.g) {
          nb.seen = stamp;
          nb.g = g;
          nb.f = g + Math.hypot(nb.x - E.x, nb.z - E.z);
          nb.from = curId;
          open.push(l.to, nb.f);
        }
      }
    }
    return null;
  }
  _reconstruct(eId, x0, z0, x1, z1) {
    const pts = [];
    let cur = eId;
    while (cur !== -1) { const n = this.nodes[cur]; pts.unshift({ x: n.x, z: n.z }); cur = n.from; }
    const out = [{ x: x0, z: z0 }];
    let last = out[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const next = pts[i + 1];
      if (this._blocked(last.x, last.z, next.x, next.z)) { out.push(pts[i]); last = pts[i]; }
    }
    out.push({ x: x1, z: z1 });
    return out;
  }
  // a random walkable spot (pavement or doorway) between rmin and rmax from (x, z)
  randomNode(x, z, rmin, rmax, kinds = null) {
    this.ensure(x, z, rmax);
    const ids = this.nearby(x, z, rmax).filter(id => { const n = this.nodes[id]; if (kinds && !kinds.includes(n.kind)) return false; return n.links.length && Math.hypot(n.x - x, n.z - z) >= rmin; });
    return ids.length ? this.nodes[ids[Math.floor(Math.random() * ids.length)]] : null;
  }
}

export const navgraph = new NavGraph();
