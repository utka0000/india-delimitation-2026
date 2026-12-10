/**
 * Scenario engine: how many Lok Sabha seats each State/UT gets for a user-chosen
 * House size and allocation method, plus SC/ST and Women's reservation.
 */
import { STATES, StateRow } from '../data/states';
import { huntingtonHill, reservedSeats, women } from './seats';

export type Method = 'frozen' | 'pop2011' | 'popproj';
export const METHOD_LABEL: Record<Method, string> = {
  frozen: 'Frozen shares',
  pop2011: 'By 2011 Census population',
  popproj: 'By 2026 population estimate',
};
export const METHOD_HINT: Record<Method, string> = {
  frozen: 'Every State/UT grows by the same factor, rounded up (ceil(current × m)). At 824 this is exactly your +50% rule.',
  pop2011: 'Seats follow 2011 Census population (Huntington-Hill), the census the package uses.',
  popproj: 'Seats follow illustrative 2026 population estimates (Huntington-Hill), a stand-in for a 2027 Census.',
};

export interface Scenario { total: number; method: Method; protect: boolean }

export interface Row {
  s: StateRow;
  cur: number;
  proj: number;
  frozen: number;
  popBased: number; // by the population used in the comparison (2011 or projected)
  sc: number; st: number; gen: number;
  women: number;
  ppmCur: number; ppmProj: number;
  change: number; // proj / cur - 1
}

/**
 * Frozen-share allocation by the rounding-up (Adams) divisor method:
 * seats_i = ceil(current_i x m), with m chosen so the House totals `total`.
 * At 824 this is exactly your package's ceil(1.5 x current) rule; at 543 it returns today's seats.
 * Nobody drops below current seats when total >= 543.
 */
export function frozenShares(cur: number[], total: number): number[] {
  const seats = cur.map((c) => c);
  let n = seats.reduce((a, b) => a + b, 0);
  while (n < total) {
    let best = 0, bp = -1;
    // next seat goes to the state with the highest current/seats ratio (ties -> the larger state)
    for (let i = 0; i < cur.length; i++) { const p = cur[i] / seats[i] + cur[i] * 1e-9; if (p > bp) { bp = p; best = i; } }
    seats[best]++; n++;
  }
  return seats;
}

export function compute(sc: Scenario): Row[] {
  const cur = STATES.map((s) => s.cur_pc);
  const frozen = frozenShares(cur, sc.total);
  const popKey = sc.method === 'popproj' ? 'pop_proj' : 'pop_2011';
  const pops = STATES.map((s) => s[popKey]);
  const mins = STATES.map((s) => (sc.protect ? s.cur_pc : 1));
  const popBased = sc.total >= mins.reduce((a, b) => a + b, 0) ? huntingtonHill(pops, sc.total, 1, mins) : huntingtonHill(pops, sc.total, 1);
  return STATES.map((s, i) => {
    const proj = sc.method === 'frozen' ? frozen[i] : popBased[i];
    const r = reservedSeats(proj, s.pop_2011, s.sc_2011, s.st_2011);
    return {
      s, cur: s.cur_pc, proj, frozen: frozen[i], popBased: popBased[i],
      sc: r.sc, st: r.st, gen: r.gen, women: women(r.gen) + women(r.sc) + women(r.st),
      ppmCur: s.pop_2011 / s.cur_pc, ppmProj: s.pop_2011 / proj, change: proj / s.cur_pc - 1,
    };
  });
}

export function totals(rows: Row[]) {
  const sum = (f: (r: Row) => number) => rows.reduce((a, r) => a + f(r), 0);
  const pop = sum((r) => r.s.pop_2011);
  const cur = sum((r) => r.cur), proj = sum((r) => r.proj);
  const ppm = rows.map((r) => r.ppmProj);
  return {
    pop, cur, proj, curSc: sum((r) => r.s.cur_sc), curSt: sum((r) => r.s.cur_st), sc: sum((r) => r.sc), st: sum((r) => r.st),
    women: sum((r) => r.women), ppmCur: pop / cur, ppmProj: pop / proj,
    // largest / smallest population per MP among states with 5+ seats (voter inequality)
    inequality: (() => { const big = rows.filter((r) => r.proj >= 5).map((r) => r.ppmProj); return Math.max(...big) / Math.min(...big); })(),
    ppmMax: Math.max(...ppm),
  };
}

export const BLOCS = { North: ['UP', 'BR', 'RJ', 'MP', 'JH', 'CG', 'HR', 'DL', 'UK', 'HP'], South: ['TN', 'KA', 'AP', 'TG', 'KL', 'PY'] };
