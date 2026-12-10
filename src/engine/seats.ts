import { STATES, StateRow } from '../data/states';

/** Constitutional rule from the scenario: uniform +50% per State/UT, rounded up. */
export const expand = (n: number) => Math.ceil(n * 1.5);

export const women = (n: number) => Math.round(n / 3);

export interface StateSeats {
  s: StateRow;
  cur: number;
  proj: number;
  curAc: number;
  projAc: number;
  projSc: number;
  projSt: number;
  projGen: number;
  womenGen: number;
  womenSc: number;
  womenSt: number;
  womenTotal: number;
  /** 2011 population per MP, current and projected */
  popPerMpCur: number;
  popPerMpProj: number;
  /** pure population-based (Huntington-Hill on pop_proj) */
  popBased: number;
}

/** Reserved seats strictly proportional to 2011 share, as specified. Capped so SC+ST <= seats. */
export function reservedSeats(seats: number, pop: number, sc: number, st: number) {
  let nSt = Math.round((st / pop) * seats);
  let nSc = Math.round((sc / pop) * seats);
  if (nSt > seats) nSt = seats;
  if (nSc + nSt > seats) nSc = seats - nSt;
  return { sc: nSc, st: nSt, gen: seats - nSc - nSt };
}

/**
 * Huntington-Hill (equal proportions) apportionment, minimum 1 seat each.
 * Used for the "pure population-based redistribution" comparison.
 */
export function huntingtonHill(pops: number[], total: number, min = 1, mins?: number[]): number[] {
  const seats = pops.map((_, i) => (mins ? Math.max(min, mins[i]) : min));
  let assigned = seats.reduce((a, b) => a + b, 0);
  while (assigned < total) {
    let best = -1, bestP = -1;
    for (let i = 0; i < pops.length; i++) {
      const p = pops[i] / Math.sqrt(seats[i] * (seats[i] + 1));
      if (p > bestP) { bestP = p; best = i; }
    }
    seats[best]++;
    assigned++;
  }
  return seats;
}

export function computeNational(): StateSeats[] {
  const base = STATES.map((s) => {
    const proj = expand(s.cur_pc);
    const r = reservedSeats(proj, s.pop_2011, s.sc_2011, s.st_2011);
    const womenGen = women(r.gen), womenSc = women(r.sc), womenSt = women(r.st);
    return {
      s, cur: s.cur_pc, proj, curAc: s.cur_ac, projAc: expand(s.cur_ac),
      projSc: r.sc, projSt: r.st, projGen: r.gen,
      womenGen, womenSc, womenSt, womenTotal: womenGen + womenSc + womenSt,
      popPerMpCur: s.pop_2011 / s.cur_pc, popPerMpProj: s.pop_2011 / proj, popBased: 0,
    } as StateSeats;
  });
  const total = base.reduce((a, b) => a + b.proj, 0);
  const hh = huntingtonHill(STATES.map((s) => s.pop_proj), total);
  base.forEach((b, i) => (b.popBased = hh[i]));
  return base;
}

export function nationalTotals(rows: StateSeats[]) {
  const sum = (f: (r: StateSeats) => number) => rows.reduce((a, r) => a + f(r), 0);
  const pop = sum((r) => r.s.pop_2011);
  const cur = sum((r) => r.cur), proj = sum((r) => r.proj);
  return {
    pop, cur, proj,
    curSc: sum((r) => r.s.cur_sc), curSt: sum((r) => r.s.cur_st),
    projSc: sum((r) => r.projSc), projSt: sum((r) => r.projSt),
    women: sum((r) => r.womenTotal), womenNational: women(proj),
    popPerMpCur: pop / cur, popPerMpProj: pop / proj,
    curAc: sum((r) => r.curAc), projAc: sum((r) => r.projAc),
  };
}

export function blocDeltas(rows: StateSeats[]) {
  const agg = (bloc: 'North' | 'South') => {
    const r = rows.filter((x) => x.s.bloc === bloc);
    const cur = r.reduce((a, x) => a + x.cur, 0);
    const uni = r.reduce((a, x) => a + x.proj, 0);
    const pb = r.reduce((a, x) => a + x.popBased, 0);
    return { bloc, states: r.map((x) => x.s.code), cur, uniform: uni, popBased: pb, delta: pb - uni };
  };
  return [agg('North'), agg('South')];
}
