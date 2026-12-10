/**
 * Projected Lok Sabha boundaries built from real Assembly Constituencies (DataMeet).
 *
 * Constraints applied per State/UT (from the brief):
 *  - seat count from the chosen scenario (house size + allocation method);
 *  - every projected PC is a set of WHOLE, CONTIGUOUS ACs (graph contiguity on the AC topology);
 *  - AC-to-PC nesting: each PC holds floor(ACs/PCs)..ceil(ACs/PCs) ACs;
 *  - intra-state population parity within ±10% (soft, penalised beyond tolerance);
 *  - compactness and keeping districts whole are traded off in the objective;
 *  - SC/ST seats = round(share x seats); ST to the most-ST PCs, SC to the most-SC PCs spread across
 *    the state; Women = round(n/3) of GEN, SC and ST each.
 *
 * ASSUMPTIONS (no AC-level census table is bundled):
 *  - every AC in a state carries an equal share of the state's 2011 population (the 2008 delimitation
 *    drew ACs to near-equal population within each state);
 *  - SC/ST concentration per AC is proxied by the reservation of the current PC that contains it.
 * Replace `acPop/acSc/acSt` with real Census PCA aggregates (e.g. SHRUG) for a real analysis.
 */
import { feature, neighbors, merge } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { area, centroid, length, polygonToLine } from '@turf/turf';
import topo from '../data/acs.topo.json';
import { STATE_BY_CODE } from '../data/states';
import { runRedistricting } from './redistrict';
import { women } from './seats';
import type { Unit } from './types';

export interface AcProps { st: string; ac: number; name: string; d: string; pc: number; res: 'GEN' | 'SC' | 'ST' }
export const AT = topo as unknown as Topology<{ acs: GeometryCollection<AcProps> }>;
const GEOMS = AT.objects.acs.geometries;
export const ACS = GEOMS.map((g) => feature(AT, g) as unknown as Feature<Polygon | MultiPolygon, AcProps>);
const NB = neighbors(GEOMS as never);

export interface ProjPC {
  key: string; st: string; no: number; acs: number[]; pop: number; target: number; variance: number;
  scPct: number; stPct: number; res: 'GEN' | 'SC' | 'ST'; women: boolean; districts: string[]; contiguous: boolean; pp?: number;
}
export interface StatePlan { st: string; seats: number; nAcs: number; drawn: boolean; why?: string; pcs: ProjPC[]; minAcs: number; maxAcs: number; withinTol: number; ms: number }

const BY_STATE = new Map<string, number[]>();
ACS.forEach((f, i) => { const s = f.properties.st; if (!BY_STATE.has(s)) BY_STATE.set(s, []); BY_STATE.get(s)!.push(i); });

const unitCache = new Map<string, Unit[]>();
function unitsFor(st: string): Unit[] {
  if (unitCache.has(st)) return unitCache.get(st)!;
  const ids = BY_STATE.get(st) ?? [];
  const row = STATE_BY_CODE[st];
  const local = new Map(ids.map((g, i) => [g, i]));
  const pop = row.pop_2011 / Math.max(1, ids.length);
  // SC/ST proxy weights from the containing current PC's reservation
  const wSc = ids.map((g) => (ACS[g].properties.res === 'SC' ? 2 : 1));
  const wSt = ids.map((g) => (ACS[g].properties.res === 'ST' ? 6 : 1));
  const sSc = wSc.reduce((a, b) => a + b, 0), sSt = wSt.reduce((a, b) => a + b, 0);
  const units: Unit[] = ids.map((g, i) => {
    const f = ACS[g];
    const c = centroid(f).geometry.coordinates;
    return {
      idx: i, st_code: st, st_name: row.name, ac_code: String(f.properties.ac), pc_code: String(f.properties.pc), name: f.properties.name,
      district: f.properties.d, pop, sc: (row.sc_2011 * wSc[i]) / sSc, st: (row.st_2011 * wSt[i]) / sSt, current_res: f.properties.res,
      geom: f, cx: c[0], cy: c[1], areaKm2: area(f) / 1e6,
      nbrs: NB[g].map((n) => local.get(n)).filter((n): n is number => n !== undefined),
    };
  });
  // islands: tie to nearest unit so contiguity is defined
  units.forEach((u) => {
    if (u.nbrs.length || units.length < 2) return;
    let best = -1, bd = Infinity;
    units.forEach((v, j) => { if (j !== u.idx) { const d = (v.cx - u.cx) ** 2 + (v.cy - u.cy) ** 2; if (d < bd) { bd = d; best = j; } } });
    u.nbrs.push(best); units[best].nbrs.push(u.idx);
  });
  unitCache.set(st, units);
  return units;
}

export function planState(st: string, seats: number, opts = { tolerance: 0.1, popWeight: 0.7, districtWeight: 0.5, seed: 1 }): StatePlan {
  const t0 = performance.now();
  const ids = BY_STATE.get(st) ?? [];
  const base = { st, seats, nAcs: ids.length, pcs: [] as ProjPC[], minAcs: 0, maxAcs: 0, withinTol: 0 };
  if (!ids.length) return { ...base, drawn: false, why: 'No Assembly Constituencies (UT without a legislature, or not in the AC file)', ms: 0 };
  if (ids.length < seats) return { ...base, drawn: false, why: `Only ${ids.length} ACs for ${seats} seats`, ms: 0 };
  const units = unitsFor(st);
  const row = STATE_BY_CODE[st];
  let assign: Int32Array, lo = units.length, hi = units.length;
  if (seats === 1) assign = new Int32Array(units.length);
  else {
    const r = runRedistricting(units, { seats, tolerance: opts.tolerance, popWeight: opts.popWeight, nest: true, districtWeight: opts.districtWeight, restarts: units.length > 250 ? 2 : 3, seed: opts.seed });
    assign = r.assign; lo = r.minUnits; hi = r.maxUnits;
  }
  const target = row.pop_2011 / seats;
  const pcs: ProjPC[] = Array.from({ length: seats }, (_, k) => ({ key: `${st}-${k}`, st, no: 0, acs: [], pop: 0, target, variance: 0, scPct: 0, stPct: 0, res: 'GEN', women: false, districts: [], contiguous: true }));
  const scs = new Float64Array(seats), sts = new Float64Array(seats), cx = new Float64Array(seats), cy = new Float64Array(seats);
  units.forEach((u, i) => { const p = pcs[assign[i]]; p.acs.push(ids[i]); p.pop += u.pop; scs[assign[i]] += u.sc; sts[assign[i]] += u.st; cx[assign[i]] += u.cx; cy[assign[i]] += u.cy; });
  pcs.forEach((p, k) => {
    p.variance = (p.pop - target) / target; p.scPct = scs[k] / (p.pop || 1); p.stPct = sts[k] / (p.pop || 1);
    p.districts = [...new Set(p.acs.map((g) => ACS[g].properties.d))];
    // contiguity check on the AC graph
    const set = new Set(p.acs), seen = new Set([p.acs[0]]), q = [p.acs[0]];
    while (q.length) { const g = q.pop()!; for (const n of NB[g]) if (set.has(n) && !seen.has(n)) { seen.add(n); q.push(n); } }
    p.contiguous = seen.size === set.size || units.length < 2;
    cx[k] /= p.acs.length || 1; cy[k] /= p.acs.length || 1;
  });
  // number north-west to south-east
  [...pcs.keys()].sort((a, b) => Math.round(cy[b] * 2) - Math.round(cy[a] * 2) || cx[a] - cx[b]).forEach((k, i) => (pcs[k].no = i + 1));
  // reservations
  const nSt = Math.min(seats, Math.round((row.st_2011 / row.pop_2011) * seats));
  const nSc = Math.min(seats - nSt, Math.round((row.sc_2011 / row.pop_2011) * seats));
  [...pcs].sort((a, b) => b.stPct - a.stPct).slice(0, nSt).forEach((p) => (p.res = 'ST'));
  const nbPc = pcs.map(() => new Set<number>());
  const pcOfAc = new Map<number, number>(); pcs.forEach((p, k) => p.acs.forEach((g) => pcOfAc.set(g, k)));
  pcs.forEach((p, k) => p.acs.forEach((g) => NB[g].forEach((n) => { const o = pcOfAc.get(n); if (o !== undefined && o !== k) nbPc[k].add(o); })));
  const rest = pcs.map((p, k) => ({ p, k })).filter(({ p }) => p.res === 'GEN').sort((a, b) => b.p.scPct - a.p.scPct);
  const picked = new Set<number>();
  for (const { k } of rest.slice(0, 2 * nSc + 3)) { if (picked.size >= nSc) break; if ([...nbPc[k]].some((o) => picked.has(o))) continue; picked.add(k); }
  for (const { k } of rest) { if (picked.size >= nSc) break; picked.add(k); }
  picked.forEach((k) => (pcs[k].res = 'SC'));
  // women: deterministic rotation stand-in, spread by PC number
  (['GEN', 'SC', 'ST'] as const).forEach((cat) => {
    const list = pcs.filter((p) => p.res === cat).sort((a, b) => a.no - b.no);
    const n = women(list.length);
    for (let i = 0; i < n; i++) list[Math.floor((i * list.length) / n)].women = true;
  });
  return { ...base, drawn: true, pcs, minAcs: lo, maxAcs: hi, withinTol: pcs.filter((p) => Math.abs(p.variance) <= opts.tolerance + 1e-9).length, ms: performance.now() - t0 };
}

/** Polsby-Popper of a projected PC, from its dissolved geometry (computed on demand). */
export function polsbyPopper(p: ProjPC): number {
  if (p.pp !== undefined) return p.pp;
  try {
    const g = merge(AT as never, p.acs.map((i) => GEOMS[i]) as never);
    const f = { type: 'Feature', properties: {}, geometry: g } as Feature<MultiPolygon>;
    const A = area(f) / 1e6, P = length(polygonToLine(f as never) as never, { units: 'kilometers' });
    p.pp = P ? (4 * Math.PI * A) / (P * P) : 0;
  } catch { p.pp = 0; }
  return p.pp;
}

export const AC_STATES = [...BY_STATE.keys()];

export const mergeAcs = (acs: number[]) => merge(AT as never, acs.map((i) => GEOMS[i]) as never);
export const acLabel = (i: number) => `${ACS[i].properties.ac} ${ACS[i].properties.name}`;
