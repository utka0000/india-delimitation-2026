import type { Row, Scenario } from '../engine/scenario';
import { PCS } from '../components/IndiaMap';

declare global {
  interface Window { claude?: { use: (n: string) => Promise<{ save: (o: { filename: string; data: string | Blob }) => Promise<unknown> } | null> } }
}

/** Uses the hosted-artifact downloads capability when present, else a normal browser download. */
export async function saveFile(filename: string, data: string, mime: string): Promise<'saved' | 'declined' | 'failed'> {
  try {
    if (window.claude?.use) {
      const dl = await window.claude.use('downloads');
      if (dl) { await dl.save({ filename, data: new Blob([data], { type: mime }) }); return 'saved'; }
    }
    const url = URL.createObjectURL(new Blob([data], { type: mime }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'saved';
  } catch (e) {
    return String(e).toLowerCase().includes('declin') ? 'declined' : 'failed';
  }
}

const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCSV = (rows: Record<string, unknown>[]) => [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).map(cell).join(','))].join('\n');

export function stateCSV(rows: Row[], sc: Scenario) {
  return toCSV(rows.map((r) => ({
    code: r.s.code, state_ut: r.s.name, type: r.s.type, scenario_total: sc.total, method: sc.method, protect_current: sc.protect,
    pop_2011: r.s.pop_2011, pop_2026_est: r.s.pop_proj, current_seats: r.cur, projected_seats: r.proj, change_pct: (r.change * 100).toFixed(1),
    frozen_share_seats: r.frozen, population_based_seats: r.popBased,
    current_sc: r.s.cur_sc, projected_sc: r.sc, current_st: r.s.cur_st, projected_st: r.st, projected_gen: r.gen, women_reserved: r.women,
    pop_per_mp_current: Math.round(r.ppmCur), pop_per_mp_projected: Math.round(r.ppmProj),
  })));
}

/** Current PC boundaries (DataMeet, 2008 delimitation) with the scenario's state-level numbers attached. */
export function pcGeoJSON(rows: Row[], sc: Scenario) {
  const by = Object.fromEntries(rows.map((r) => [r.s.code, r]));
  return JSON.stringify({
    type: 'FeatureCollection',
    metadata: { source: 'DataMeet india_pc_2019_simplified (MIT), simplified', scenario: sc },
    features: PCS.map((f) => {
      const r = by[f.properties.st];
      return { type: 'Feature', geometry: f.geometry, properties: {
        st_code: f.properties.st, st_name: r.s.name, pc_no: f.properties.no, pc_name: f.properties.name, current_res: f.properties.res,
        state_current_seats: r.cur, state_projected_seats: r.proj, state_pop_per_mp_projected: Math.round(r.ppmProj),
      } };
    }),
  });
}

/** Projected (illustrative) constituencies: dissolved groups of ACs, one feature per projected seat. */
export function projGeoJSON(plans: Record<string, import('../engine/projected').StatePlan>, sc: Scenario, merge: (acs: number[]) => unknown, acLabel: (i: number) => string) {
  const features: unknown[] = [];
  for (const pl of Object.values(plans)) {
    if (!pl.drawn) continue;
    for (const p of pl.pcs) features.push({ type: 'Feature', geometry: merge(p.acs), properties: {
      st_code: p.st, pc_no: p.no, seats_in_state: pl.seats, acs: p.acs.map(acLabel), n_acs: p.acs.length, pop_2011_est: Math.round(p.pop),
      variance_pct: +(p.variance * 100).toFixed(2), reservation: p.res, women_reserved: p.women, districts: p.districts, contiguous: p.contiguous,
    } });
  }
  return JSON.stringify({ type: 'FeatureCollection', metadata: { note: 'ILLUSTRATIVE projected seats built from DataMeet ACs (CC BY 2.5 IN); equal AC population assumed', scenario: sc }, features });
}
