// Road routing for the map guide: finds the way along the real road network from where you stand to a place you picked.
// Every road point is a node; neighbours along a road are linked, and points of different roads that are within a few metres
// of each other (junctions) are linked too. A* then finds the shortest way. Built on first use.
import { roads } from './roads.js?v=4';

let G = null;              // { off: road start index per road, px, pz, adj: Array<number[]> }
const CELL = 12;

function build() {
  let n = 0; const off = [];
  for (const r of roads) { off.push(n); n += r.n; }
  const px = new Float32Array(n), pz = new Float32Array(n), adj = new Array(n);
  for (let i = 0; i < n; i++) adj[i] = [];
  const grid = new Map(), key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  roads.forEach((r, ri) => {
    for (let i = 0; i < r.n; i++) {
      const id = off[ri] + i; px[id] = r.x[i]; pz[id] = r.z[i];
      if (i) { adj[id].push(id - 1); adj[id - 1].push(id); }
      const k = key(Math.floor(r.x[i] / CELL), Math.floor(r.z[i] / CELL));
      (grid.get(k) || grid.set(k, []).get(k)).push(id);
    }
  });
  // road id of each node, to link only points of different roads (or far apart on the same road: loops)
  const roadOf = new Int32Array(n); roads.forEach((r, ri) => { for (let i = 0; i < r.n; i++) roadOf[off[ri] + i] = ri; });
  for (let id = 0; id < n; id++) {
    const cx = Math.floor(px[id] / CELL), cz = Math.floor(pz[id] / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const cell = grid.get(key(cx + a, cz + b)); if (!cell) continue;
      for (const o of cell) {
        if (o <= id || roadOf[o] === roadOf[id]) continue;
        if (Math.hypot(px[o] - px[id], pz[o] - pz[id]) < 7) { adj[id].push(o); adj[o].push(id); }
      }
    }
  }
  G = { px, pz, adj, grid, key };
}

function nearestNode(x, z) {
  const { px, pz, grid, key } = G; let best = -1, bd = 1e18;
  for (let ring = 1; ring <= 60 && best < 0; ring += 3) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) {
      const cell = grid.get(key(cx + a, cz + b)); if (!cell) continue;
      for (const o of cell) { const d = (px[o] - x) ** 2 + (pz[o] - z) ** 2; if (d < bd) { bd = d; best = o; } }
    }
  }
  return best;
}

// returns [[x, z], ...] along the roads (thinned), or null when no road connects the two places
export function routeTo(sx, sz, tx, tz) {
  if (!G) build();
  const s = nearestNode(sx, sz), t = nearestNode(tx, tz); if (s < 0 || t < 0) return null;
  const { px, pz, adj } = G, n = px.length;
  const g = new Float32Array(n).fill(1e30), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const h = i => Math.hypot(px[i] - px[t], pz[i] - pz[t]);
  // binary heap of [f, id]
  const heap = []; const push = (f, id) => { heap.push([f, id]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  g[s] = 0; push(h(s), s); let found = false;
  while (heap.length) {
    const [, u] = pop(); if (done[u]) continue; done[u] = 1;
    if (u === t) { found = true; break; }
    for (const v of adj[u]) {
      if (done[v]) continue; const nd = g[u] + Math.hypot(px[v] - px[u], pz[v] - pz[u]);
      if (nd < g[v]) { g[v] = nd; from[v] = u; push(nd + h(v), v); }
    }
  }
  if (!found) return null;
  const pts = []; for (let u = t; u >= 0; u = from[u]) pts.push([px[u], pz[u]]);
  pts.reverse();
  // keep every point that is at least 6 m from the last one kept (and the ends)
  const out = [[sx, sz], pts[0]]; let lx = pts[0][0], lz = pts[0][1];
  for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i][0] - lx, pts[i][1] - lz) >= 6) { out.push(pts[i]); lx = pts[i][0]; lz = pts[i][1]; }
  out.push(pts[pts.length - 1], [tx, tz]);
  return out;
}

export function routeLength(r) { let d = 0; for (let i = 1; i < r.length; i++) d += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return d; }
