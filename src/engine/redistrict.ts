/**
 * Client-side redistricting engine.
 *
 *  1. Seed-and-grow: districts are grown one at a time from the most "peripheral"
 *     unassigned unit, adding neighbouring units by a cost that mixes population
 *     closeness-to-target, compactness (distance to the growing district's centroid),
 *     administrative-district integrity and a "don't strand units" term.
 *     Unit counts per district are held within [minUnits, maxUnits] (variable AC-to-PC
 *     nesting) and the remaining units always stay feasible for the remaining seats.
 *  2. Repair: any stranded or disconnected fragment is merged into a neighbour.
 *  3. Local search: single-unit moves and pairwise swaps between adjacent districts that
 *     lower the objective while keeping every district contiguous (graph check) and
 *     inside the unit-count bounds.
 *  4. Several seeded restarts; the plan with the lowest objective wins.
 *
 * Contiguity is enforced on the unit adjacency graph, then confirmed geometrically
 * after Turf.js union (a contiguous district dissolves to a single Polygon).
 */
import type { Unit } from './types';
import { rng } from './rng';

export interface RunOptions {
  seats: number;
  tolerance: number; // 0.10 = ±10 %
  popWeight: number; // 0..1 ; compactness weight = 1 - popWeight
  nest: boolean; // apply floor/ceil unit-count bounds
  districtWeight: number; // 0..1 penalty for splitting administrative districts
  restarts: number;
  seed: number;
}

export interface RunResult {
  assign: Int32Array;
  objective: number;
  minUnits: number;
  maxUnits: number;
  target: number;
}

interface Ctx {
  N: number; K: number; x: Float64Array; y: Float64Array; pop: Float64Array; nb: number[][];
  dist: Int32Array; target: number; lo: number; hi: number; scale: number; o: RunOptions;
}

function prep(units: Unit[], o: RunOptions): Ctx {
  const N = units.length;
  const lat0 = units.reduce((a, u) => a + u.cy, 0) / N;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111.32;
  const x = new Float64Array(N), y = new Float64Array(N), pop = new Float64Array(N);
  units.forEach((u, i) => { x[i] = u.cx * kx; y[i] = u.cy * 110.57; pop[i] = u.pop; });
  const dNames = new Map<string, number>();
  const dist = new Int32Array(units.map((u) => { if (!dNames.has(u.district)) dNames.set(u.district, dNames.size); return dNames.get(u.district)!; }));
  const totalArea = units.reduce((a, u) => a + u.areaKm2, 0);
  const K = Math.min(o.seats, N);
  const lo = o.nest ? Math.max(1, Math.floor(N / K)) : 1;
  const hi = o.nest ? Math.ceil(N / K) : N;
  return {
    N, K, x, y, pop, nb: units.map((u) => u.nbrs), dist, lo, hi, o,
    target: pop.reduce((a, b) => a + b, 0) / K,
    scale: Math.sqrt(totalArea / K), // typical district "radius" in km
  };
}

function connectedWithout(c: Ctx, assign: Int32Array, d: number, members: number[], skip: number, add = -1): boolean {
  const set = new Set(members.filter((m) => m !== skip));
  if (add >= 0) set.add(add);
  if (set.size <= 1) return set.size === 1;
  const start = set.values().next().value as number;
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const u = q.pop()!;
    for (const v of c.nb[u]) if (set.has(v) && !seen.has(v)) { seen.add(v); q.push(v); }
  }
  void assign; void d;
  return seen.size === set.size;
}

function grow(c: Ctx, R: () => number): Int32Array {
  const { N, K, nb, pop, x, y, lo, hi, o } = c;
  const assign = new Int32Array(N).fill(-1);
  const unassignedNbrs = new Int32Array(N);
  for (let i = 0; i < N; i++) unassignedNbrs[i] = nb[i].length;
  let remainingUnits = N;
  let remainingPop = pop.reduce((a, b) => a + b, 0);
  const take = (u: number, k: number) => {
    assign[u] = k; remainingUnits--; remainingPop -= pop[u];
    for (const v of nb[u]) unassignedNbrs[v]--;
  };
  const wPop = o.popWeight, wCmp = 1 - o.popWeight;

  for (let k = 0; k < K; k++) {
    const D = K - k;
    if (remainingUnits === 0) break;
    if (D === 1) { for (let i = 0; i < N; i++) if (assign[i] < 0) take(i, k); break; }
    const target = remainingPop / D;
    const sMin = Math.max(lo, remainingUnits - hi * (D - 1));
    const sMax = Math.min(hi, remainingUnits - lo * (D - 1));
    // seed: fewest unassigned neighbours (periphery); random tie-break between top few
    let cands: number[] = [];
    let best = Infinity;
    for (let i = 0; i < N; i++) if (assign[i] < 0) {
      const sc = unassignedNbrs[i] + (nb[i].length < 3 ? -0.5 : 0);
      if (sc < best - 1e-9) { best = sc; cands = [i]; } else if (Math.abs(sc - best) < 1e-9) cands.push(i);
    }
    // prefer the candidate farthest from the unassigned centroid (keeps the remainder compact)
    let ux = 0, uy = 0, un = 0;
    for (let i = 0; i < N; i++) if (assign[i] < 0) { ux += x[i]; uy += y[i]; un++; }
    ux /= un; uy /= un;
    cands.sort((a, b) => (x[b] - ux) ** 2 + (y[b] - uy) ** 2 - ((x[a] - ux) ** 2 + (y[a] - uy) ** 2));
    const seed = cands[Math.floor(R() * Math.min(3, cands.length))];
    const members = [seed];
    take(seed, k);
    let dp = pop[seed], sx = x[seed], sy = y[seed];
    const dCount = new Map<number, number>([[c.dist[seed], 1]]);
    while (members.length < sMax) {
      const frontier = new Set<number>();
      for (const m of members) for (const v of nb[m]) if (assign[v] < 0) frontier.add(v);
      if (!frontier.size) break;
      const cx = sx / members.length, cy = sy / members.length;
      let bu = -1, bc = Infinity;
      for (const v of frontier) {
        const popCost = Math.abs(dp + pop[v] - target) / target;
        const cmpCost = Math.hypot(x[v] - cx, y[v] - cy) / c.scale;
        const strand = unassignedNbrs[v] <= 1 ? -0.4 : unassignedNbrs[v] === 2 ? -0.15 : 0;
        const split = dCount.has(c.dist[v]) ? 0 : o.districtWeight * 0.5;
        const cost = wPop * popCost * 2 + wCmp * cmpCost + strand + split + R() * 0.02;
        if (cost < bc) { bc = cost; bu = v; }
      }
      const n = members.length;
      if (n >= sMin) {
        // stop once adding would move us away from the population target
        const now = Math.abs(dp - target), next = Math.abs(dp + pop[bu] - target);
        if (dp >= target || next >= now) break;
      }
      members.push(bu); take(bu, k);
      dp += pop[bu]; sx += x[bu]; sy += y[bu];
      dCount.set(c.dist[bu], (dCount.get(c.dist[bu]) || 0) + 1);
    }
  }
  return assign;
}

/** Merge stranded units and disconnected fragments into neighbouring districts. */
function repair(c: Ctx, assign: Int32Array) {
  const { N, K, nb } = c;
  for (let pass = 0; pass < 50; pass++) {
    let changed = false;
    for (let i = 0; i < N; i++) if (assign[i] < 0) {
      const o = nb[i].find((v) => assign[v] >= 0);
      if (o !== undefined) { assign[i] = assign[o]; changed = true; }
    }
    const members: number[][] = Array.from({ length: K }, () => []);
    for (let i = 0; i < N; i++) if (assign[i] >= 0) members[assign[i]].push(i);
    for (let k = 0; k < K; k++) {
      const mem = members[k];
      if (mem.length < 2) continue;
      const seen = new Set<number>(), comps: number[][] = [];
      for (const m of mem) {
        if (seen.has(m)) continue;
        const comp: number[] = [], q = [m]; seen.add(m);
        while (q.length) { const u = q.pop()!; comp.push(u); for (const v of nb[u]) if (assign[v] === k && !seen.has(v)) { seen.add(v); q.push(v); } }
        comps.push(comp);
      }
      if (comps.length < 2) continue;
      comps.sort((a, b) => b.reduce((s, u) => s + c.pop[u], 0) - a.reduce((s, u) => s + c.pop[u], 0));
      for (const comp of comps.slice(1)) for (const u of comp) {
        const o = nb[u].find((v) => assign[v] !== k && assign[v] >= 0);
        if (o !== undefined) { assign[u] = assign[o]; changed = true; }
      }
    }
    if (!changed) break;
  }
}

interface State { pop: Float64Array; n: Int32Array; sx: Float64Array; sy: Float64Array; sxx: Float64Array; dcnt: Map<number, number>[]; members: Set<number>[] }

function buildState(c: Ctx, assign: Int32Array): State {
  const K = c.K;
  const s: State = { pop: new Float64Array(K), n: new Int32Array(K), sx: new Float64Array(K), sy: new Float64Array(K), sxx: new Float64Array(K), dcnt: Array.from({ length: K }, () => new Map()), members: Array.from({ length: K }, () => new Set()) };
  for (let i = 0; i < c.N; i++) {
    const k = assign[i]; if (k < 0) continue;
    s.pop[k] += c.pop[i]; s.n[k]++; s.sx[k] += c.x[i]; s.sy[k] += c.y[i]; s.sxx[k] += c.x[i] ** 2 + c.y[i] ** 2;
    s.dcnt[k].set(c.dist[i], (s.dcnt[k].get(c.dist[i]) || 0) + 1); s.members[k].add(i);
  }
  return s;
}

const inertia = (n: number, sx: number, sy: number, sxx: number) => (n ? sxx - (sx * sx + sy * sy) / n : 0);

function popPen(c: Ctx, p: number) {
  const d = (p - c.target) / c.target;
  const over = Math.max(0, Math.abs(d) - c.o.tolerance);
  return d * d + 25 * over * over + (over > 0 ? 0.05 : 0);
}

const sizePen = (c: Ctx, n: number) => (n < 1 ? 1e6 : 10 * (Math.max(0, c.lo - n) + Math.max(0, n - c.hi)));

export function objective(c: Ctx, s: State) {
  let pp = 0, cp = 0, sp = 0;
  for (let k = 0; k < c.K; k++) {
    pp += popPen(c, s.pop[k]) + sizePen(c, s.n[k]) / 40;
    cp += inertia(s.n[k], s.sx[k], s.sy[k], s.sxx[k]) / (c.scale * c.scale);
    sp += s.dcnt[k].size - 1;
  }
  const w = c.o.popWeight;
  return (w * pp * 40 + (1 - w) * cp * 0.5 + c.o.districtWeight * sp * 0.05) / c.K;
}

function moveDelta(c: Ctx, s: State, adds: [number, number][], rems: [number, number][]) {
  // adds/rems: [unit, district]
  const touched = new Set<number>([...adds.map((a) => a[1]), ...rems.map((r) => r[1])]);
  const w = c.o.popWeight;
  let before = 0, after = 0;
  for (const k of touched) {
    let p = s.pop[k], n = s.n[k], sx = s.sx[k], sy = s.sy[k], sxx = s.sxx[k];
    const dc = new Map(s.dcnt[k]);
    const b = sizePen(c, n) + w * popPen(c, p) * 40 + (1 - w) * inertia(n, sx, sy, sxx) / (c.scale * c.scale) * 0.5 + c.o.districtWeight * (dc.size - 1) * 0.05;
    for (const [u, d] of rems) if (d === k) { p -= c.pop[u]; n--; sx -= c.x[u]; sy -= c.y[u]; sxx -= c.x[u] ** 2 + c.y[u] ** 2; const v = dc.get(c.dist[u])! - 1; if (v) dc.set(c.dist[u], v); else dc.delete(c.dist[u]); }
    for (const [u, d] of adds) if (d === k) { p += c.pop[u]; n++; sx += c.x[u]; sy += c.y[u]; sxx += c.x[u] ** 2 + c.y[u] ** 2; dc.set(c.dist[u], (dc.get(c.dist[u]) || 0) + 1); }
    const a = sizePen(c, n) + w * popPen(c, p) * 40 + (1 - w) * inertia(n, sx, sy, sxx) / (c.scale * c.scale) * 0.5 + c.o.districtWeight * (dc.size - 1) * 0.05;
    before += b; after += a;
  }
  return after - before;
}

function apply(c: Ctx, s: State, assign: Int32Array, u: number, from: number, to: number) {
  s.pop[from] -= c.pop[u]; s.n[from]--; s.sx[from] -= c.x[u]; s.sy[from] -= c.y[u]; s.sxx[from] -= c.x[u] ** 2 + c.y[u] ** 2;
  const v = s.dcnt[from].get(c.dist[u])! - 1; if (v) s.dcnt[from].set(c.dist[u], v); else s.dcnt[from].delete(c.dist[u]);
  s.members[from].delete(u);
  s.pop[to] += c.pop[u]; s.n[to]++; s.sx[to] += c.x[u]; s.sy[to] += c.y[u]; s.sxx[to] += c.x[u] ** 2 + c.y[u] ** 2;
  s.dcnt[to].set(c.dist[u], (s.dcnt[to].get(c.dist[u]) || 0) + 1);
  s.members[to].add(u);
  assign[u] = to;
}

function localSearch(c: Ctx, assign: Int32Array, R: () => number, maxPasses = 25) {
  const s = buildState(c, assign);
  for (let pass = 0; pass < maxPasses; pass++) {
    let improved = 0;
    const order = [...Array(c.N).keys()].sort(() => R() - 0.5);
    for (const u of order) {
      const A = assign[u];
      const nbD = new Set<number>();
      for (const v of c.nb[u]) if (assign[v] !== A) nbD.add(assign[v]);
      if (!nbD.size) continue;
      for (const B of nbD) {
        // single move
        if (s.n[A] > 1) {
          const d = moveDelta(c, s, [[u, B]], [[u, A]]);
          if (d < -1e-9 && connectedWithout(c, assign, A, [...s.members[A]], u)) { apply(c, s, assign, u, A, B); improved++; break; }
        }
        // swap with a unit of B that borders A
        let done = false;
        for (const w of s.members[B]) {
          if (w === u || !c.nb[w].some((z) => assign[z] === A && z !== u)) continue;
          const d = moveDelta(c, s, [[u, B], [w, A]], [[u, A], [w, B]]);
          if (d < -1e-9 &&
            connectedWithout(c, assign, A, [...s.members[A]], u, w) &&
            connectedWithout(c, assign, B, [...s.members[B]], w, u)) {
            apply(c, s, assign, u, A, B); apply(c, s, assign, w, B, A); improved++; done = true; break;
          }
        }
        if (done) break;
      }
    }
    if (!improved) break;
  }
  return objective(c, s);
}

export function runRedistricting(units: Unit[], o: RunOptions): RunResult {
  const c = prep(units, o);
  let best: Int32Array | null = null, bestObj = Infinity;
  for (let r = 0; r < Math.max(1, o.restarts); r++) {
    const R = rng(o.seed * 7919 + r * 104729);
    const a = grow(c, R);
    repair(c, a);
    const obj = localSearch(c, a, R);
    if (obj < bestObj) { bestObj = obj; best = a; }
  }
  return { assign: best!, objective: bestObj, minUnits: c.lo, maxUnits: c.hi, target: c.target };
}
