import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import IndiaMap, { PcProps } from './components/IndiaMap';
import ProjMap from './components/ProjMap';
import HowItWorks from './components/HowItWorks';
import { ACS, ProjPC, StatePlan, acLabel, mergeAcs, planState, polsbyPopper } from './engine/projected';
import { BLUE, DIV_NEG, DIV_POS, RES_COLOR, RES_LABEL, divColor, esc, fmtPop, pct, seq, signed } from './components/colors';
import { STATES } from './data/states';
import { BLOCS, METHOD_HINT, METHOD_LABEL, Method, Row, Scenario, compute, totals } from './engine/scenario';
import { pcGeoJSON, projGeoJSON, saveFile, stateCSV } from './io/export';

type Metric = 'change' | 'seats' | 'ppm' | 'delta' | 'res';
const METRICS: { id: Metric; label: string }[] = [
  { id: 'change', label: 'Seat growth %' },
  { id: 'seats', label: 'Seats added' },
  { id: 'ppm', label: 'Population per MP' },
  { id: 'delta', label: 'Population-based vs frozen' },
  { id: 'res', label: 'Current reservation' },
];
type CmpMetric = 'res' | 'variance' | 'seats' | 'ppm' | 'reserved';
const CMP: { id: CmpMetric; label: string }[] = [
  { id: 'res', label: 'Reservation (GEN / SC / ST)' },
  { id: 'variance', label: 'Seat size vs state average' },
  { id: 'seats', label: 'Lok Sabha seats' },
  { id: 'ppm', label: 'Population per MP' },
  { id: 'reserved', label: 'SC + ST share of seats' },
];
const PRESETS: { n: number; l: string }[] = [
  { n: 543, l: 'Today' }, { n: 650, l: '650' }, { n: 753, l: '753' }, { n: 824, l: '824 · +50% package' }, { n: 888, l: '888 · new chamber' }, { n: 1000, l: '1,000' },
];

export default function App() {
  const [sc, setSc] = useState<Scenario>({ total: 824, method: 'frozen', protect: true });
  const [metric, setMetric] = useState<Metric>('change');
  const [sel, setSelRaw] = useState('UP');
  const [focus, setFocus] = useState('');
  const [view, setView] = useState<'side' | 'single'>('side');
  const [cmp, setCmp] = useState<CmpMetric>('res');
  const [plans, setPlans] = useState<Record<string, StatePlan>>({});
  const [progress, setProgress] = useState(0);
  const planCache = useRef(new Map<string, StatePlan>());
  const setSel = useCallback((st: string) => { setSelRaw(st); setFocus(st); }, []);
  const [resFilter, setResFilter] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');
  const rows = useMemo(() => compute(sc), [sc]);
  const T = useMemo(() => totals(rows), [rows]);
  // draw projected boundaries state by state without freezing the page
  useEffect(() => {
    let cancelled = false;
    const order = [...rows].sort((a, b) => (a.s.code === sel ? -1 : b.s.code === sel ? 1 : 0));
    const out: Record<string, StatePlan> = {};
    let i = 0;
    const step = () => {
      if (cancelled) return;
      const t0 = performance.now();
      while (i < order.length && performance.now() - t0 < 40) {
        const r = order[i++]; const key = `${r.s.code}:${r.proj}`;
        if (!planCache.current.has(key)) planCache.current.set(key, planState(r.s.code, r.proj));
        out[r.s.code] = planCache.current.get(key)!;
      }
      setProgress(i / order.length);
      if (i < order.length) setTimeout(step, 0); else setPlans({ ...out });
      if (i === 1 || i % 8 === 0) setPlans({ ...out });
    };
    setTimeout(step, 0);
    return () => { cancelled = true; };
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const by = useMemo(() => Object.fromEntries(rows.map((r) => [r.s.code, r])) as Record<string, Row>, [rows]);
  // "pop-based vs frozen" always compares against population allocation even when method = frozen
  const popRows = useMemo(() => compute({ ...sc, method: sc.method === 'popproj' ? 'popproj' : 'pop2011' }), [sc]);
  const popBy = useMemo(() => Object.fromEntries(popRows.map((r) => [r.s.code, r])) as Record<string, Row>, [popRows]);
  const maxChange = Math.max(...rows.map((r) => r.change), 0.01);
  const maxAdded = Math.max(...rows.map((r) => r.proj - r.cur), 1);
  const ppmMin = Math.min(...rows.map((r) => r.ppmProj)), ppmMax = Math.max(...rows.map((r) => r.ppmProj));
  const maxDelta = Math.max(...rows.map((r) => Math.abs(popBy[r.s.code].popBased - r.frozen)), 1);
  const r0 = by[sel];

  const stateColor = useCallback((st: string) => {
    const r = by[st];
    if (metric === 'change') return seq(r.change / maxChange * 0.999);
    if (metric === 'seats') return seq(Math.sqrt((r.proj - r.cur) / maxAdded) * 0.999);
    if (metric === 'ppm') return seq((Math.log(r.ppmProj) - Math.log(ppmMin)) / (Math.log(ppmMax) - Math.log(ppmMin) || 1) * 0.999);
    return divColor(popBy[st].popBased - r.frozen, maxDelta);
  }, [by, popBy, metric, maxChange, maxAdded, ppmMin, ppmMax, maxDelta]);
  // side-by-side: one shared scale for "today" and "projected"
  const cmpScale = useMemo(() => {
    if (cmp === 'res' || cmp === 'variance') return { t: () => 0, fmt: (v: number) => String(v), inv: (u: number) => u };
    const vals = rows.flatMap((r) => cmp === 'seats' ? [r.cur, r.proj] : cmp === 'ppm' ? [r.ppmCur, r.ppmProj] : [(r.s.cur_sc + r.s.cur_st) / r.cur, (r.sc + r.st) / r.proj]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const log = cmp !== 'reserved';
    const t = (v: number) => log ? (Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo) || 1) : (v - lo) / (hi - lo || 1);
    const fmt = (v: number) => cmp === 'seats' ? String(Math.round(v)) : cmp === 'ppm' ? fmtPop(v) : `${Math.round(v * 100)}%`;
    const inv = (u: number) => log ? Math.exp(Math.log(lo) + u * (Math.log(hi) - Math.log(lo))) : lo + u * (hi - lo);
    return { t, fmt, inv };
  }, [rows, cmp]);
  const cmpVal = useCallback((r: Row, side: 'cur' | 'proj') => cmp === 'seats' ? (side === 'cur' ? r.cur : r.proj) : cmp === 'ppm' ? (side === 'cur' ? r.ppmCur : r.ppmProj) : side === 'cur' ? (r.s.cur_sc + r.s.cur_st) / r.cur : (r.sc + r.st) / r.proj, [cmp]);
  const VAR = (v: number) => divColor(Math.max(-0.3, Math.min(0.3, v)) * (Math.abs(v) < 0.05 ? 0 : 1), 0.3);
  const fillProjPc = useCallback((st: string, pc: ProjPC | null) => {
    if (cmp === 'res') return pc ? RES_COLOR[pc.res] : '#cfcac2';
    if (cmp === 'variance') return pc ? VAR(pc.variance) : '#e4e0da';
    return seq(cmpScale.t(cmpVal(by[st], 'proj')) * 0.999);
  }, [cmp, cmpScale, cmpVal, by]); // eslint-disable-line react-hooks/exhaustive-deps
  const fillCurPc = useCallback((p: PcProps) => cmp === 'res' ? RES_COLOR[p.res] : cmp === 'variance' ? '#e4e0da' : seq(cmpScale.t(cmpVal(by[p.st], 'cur')) * 0.999), [cmp, cmpScale, cmpVal, by]);
  const tooltipAc = useCallback((i: number, pc: ProjPC | null) => {
    const a = ACS[i].properties, r = by[a.st], pl = plans[a.st];
    if (!pc || !pl) return `<div class="tt"><b>${esc(a.name)}</b><div class="tt-c">${esc(r.s.name)} · still drawing…</div></div>`;
    const pp = polsbyPopper(pc);
    return `<div class="tt"><div class="tt-k">Projected · illustrative</div><b>${esc(r.s.name)} projected PC ${pc.no} of ${pl.seats}</b>
    <div class="tt-c">Hovering AC ${a.ac} ${esc(a.name)} (${esc(a.d)})</div>
    <table><tr><td>Assembly segments</td><td>${pc.acs.length}</td></tr>
    <tr><td>2011 population (est.)</td><td>${Math.round(pc.pop).toLocaleString('en-IN')}</td></tr>
    <tr><td>Vs state average</td><td>${pct(pc.variance)}</td></tr>
    <tr><td>Reservation</td><td>${RES_LABEL[pc.res]}${pc.women ? ' + Women' : ''}</td></tr>
    <tr><td>Polsby-Popper</td><td>${pp.toFixed(3)}</td></tr>
    <tr><td>Districts</td><td>${pc.districts.length}${pc.contiguous ? '' : ' · NOT contiguous'}</td></tr></table></div>`;
  }, [by, plans]);
  const tooltipState = useCallback((st: string) => {
    const r = by[st], pl = plans[st];
    return `<div class="tt"><b>${esc(r.s.name)}</b><div class="tt-c">${r.cur} → ${r.proj} seats</div><div class="tt-c">${esc(pl?.why ?? 'Drawing…')}; boundaries not split.</div></div>`;
  }, [by, plans]);
  const fill = useCallback((p: PcProps) => (metric === 'res' ? RES_COLOR[p.res] : stateColor(p.st)), [metric, stateColor]);
  const dim = useCallback((p: PcProps) => resFilter.size > 0 && !resFilter.has(p.res), [resFilter]);
  const tooltip = useCallback((p: PcProps) => {
    const r = by[p.st];
    return `<div class="tt"><b>${esc(p.name)}</b><div class="tt-c">${esc(r.s.name)} · PC ${p.no} · ${RES_LABEL[p.res]} today</div>
    <table><tr><td>State seats</td><td>${r.cur} → ${r.proj} (${pct(r.change, 0)})</td></tr>
    <tr><td>Pop per MP (2011)</td><td>${fmtPop(r.ppmCur)} → ${fmtPop(r.ppmProj)}</td></tr>
    <tr><td>SC / ST seats</td><td>${r.s.cur_sc}/${r.s.cur_st} → ${r.sc}/${r.st}</td></tr>
    <tr><td>Women's seats</td><td>${r.women}</td></tr>
    <tr><td>Frozen vs pop-based</td><td>${r.frozen} vs ${popBy[p.st].popBased}</td></tr></table></div>`;
  }, [by, popBy]);

  const exp = async (k: 'csv' | 'geo' | 'proj') => {
    const r = k === 'csv'
      ? await saveFile(`delimitation_${sc.total}_${sc.method}_states.csv`, stateCSV(rows, sc), 'text/csv')
      : k === 'geo' ? await saveFile(`lok_sabha_pcs_with_${sc.total}_${sc.method}.geojson`, pcGeoJSON(rows, sc), 'application/geo+json')
      : await saveFile(`projected_pcs_${sc.total}_${sc.method}_illustrative.geojson`, projGeoJSON(plans, sc, mergeAcs, acLabel), 'application/geo+json');
    setMsg(r === 'saved' ? 'Export ready.' : r === 'declined' ? 'Download was declined.' : 'Download is not available here.');
  };
  const set = (p: Partial<Scenario>) => setSc((s) => ({ ...s, ...p }));

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="bg-ink px-[max(3vw,16px)] pb-8 pt-9 text-white">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[13px] text-lime"><span className="h-2 w-2 rounded-full bg-lime" />Scenario explorer · Lok Sabha delimitation</div>
        <h1 className="max-w-[24ch] text-[clamp(30px,4vw,52px)] font-semibold leading-[1.05]">India Delimitation 2026: Current vs. Projected Lok Sabha Seats</h1>
        <p className="mt-3 max-w-[85ch] text-[16px] font-light text-white/80">
          At <b>{sc.total}</b> seats shared <b>{sc.method === 'frozen' ? 'in frozen proportions' : sc.method === 'pop2011' ? 'by 2011 Census population' : 'by 2026 population estimates'}</b>, the average MP would represent {fmtPop(T.ppmProj)} people instead of {fmtPop(T.ppmCur)}.
          {' '}{sel && <>{r0.s.name} goes from {r0.cur} to {r0.proj} seats.</>} The left map shows the real 543 constituencies; the right map draws an illustrative set of projected constituencies for this scenario.
        </p>
      </header>

      <section aria-label="Scenario" className="border-b lg:sticky lg:top-0 z-[1100] border-ink/10 bg-white/95 px-[max(3vw,16px)] py-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="min-w-[280px] flex-1">
            <div className="mb-1 flex items-baseline justify-between text-[13px] font-semibold"><span>Projected Lok Sabha size</span>
              <span className="flex items-center gap-1"><input aria-label="Total seats" type="number" min={543} max={1200} value={sc.total}
                onChange={(e) => set({ total: Math.max(543, Math.min(1200, +e.target.value || 543)) })} className="h-9 w-[5.5em] rounded-lg border border-ink/25 bg-white px-2 text-right text-[16px] font-semibold tabular-nums" /> seats</span></div>
            <input type="range" min={543} max={1200} value={sc.total} onChange={(e) => set({ total: +e.target.value })} className="w-full accent-[#197a56]" aria-label="Total seats slider" />
            <div className="mt-1 flex flex-wrap gap-1.5">
              {PRESETS.map((p) => <button key={p.n} aria-pressed={sc.total === p.n} onClick={() => set({ total: p.n })} className={`pill ${sc.total === p.n ? 'pill-on' : ''}`}>{p.l}</button>)}
            </div>
          </div>
          <div className="min-w-[280px]">
            <div className="mb-1 text-[13px] font-semibold">How seats are shared between states</div>
            <div className="seg grid grid-cols-3 text-[13px]">
              {(Object.keys(METHOD_LABEL) as Method[]).map((m) => (
                <button key={m} aria-pressed={sc.method === m} onClick={() => set({ method: m })} className={`min-h-[40px] px-2 font-medium leading-tight ${sc.method === m ? '' : 'hover:bg-ink/5'}`}>{METHOD_LABEL[m]}</button>
              ))}
            </div>
            <label className={`mt-1.5 flex items-center gap-2 text-[13px] ${sc.method === 'frozen' ? 'opacity-40' : ''}`}>
              <input type="checkbox" disabled={sc.method === 'frozen'} checked={sc.protect} onChange={(e) => set({ protect: e.target.checked })} className="h-4 w-4" />
              No state gets fewer seats than today
            </label>
          </div>
        </div>
        <p className="mt-1.5 text-[12px] text-ink/60">{METHOD_HINT[sc.method]}</p>
      </section>

      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 px-[max(3vw,16px)] pt-5 md:grid-cols-3 xl:grid-cols-6">
        {[
          ['Lok Sabha seats', `543 → ${T.proj}`, `${signed(T.proj - 543)} seats`],
          ['Avg population per MP', `${fmtPop(T.ppmCur)} → ${fmtPop(T.ppmProj)}`, 'Census 2011 population'],
          ['Inequality between states', `${T.inequality.toFixed(2)}×`, 'largest ÷ smallest pop per MP, states with 5+ seats'],
          ['SC seats', `${T.curSc} → ${T.sc}`, 'round(SC share × seats), per state'],
          ['ST seats', `${T.curSt} → ${T.st}`, 'round(ST share × seats), per state'],
          ["Women's reserved", `${T.women}`, `⅓ of GEN, SC, ST per state; ⅓ of ${T.proj} = ${Math.round(T.proj / 3)}`],
        ].map(([k, v, s]) => (
          <div key={k} className="card border-t-4 border-mint px-4 py-3">
            <div className="text-[13px] text-ink/60">{k}</div>
            <div className="slab text-[clamp(19px,1.8vw,25px)] font-semibold tabular-nums leading-tight">{v}</div>
            <div className="text-[12px] text-ink/55">{s}</div>
          </div>
        ))}
      </section>

      <main className="px-[max(3vw,16px)] py-5">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <div className="seg text-[13px]" role="group" aria-label="Map layout">
                {([['side', 'Side by side'], ['single', 'Single map']] as const).map(([k, l]) => <button key={k} aria-pressed={view === k} onClick={() => setView(k)} className="min-h-[34px] px-3 font-medium">{l}</button>)}
              </div>
              <button onClick={() => setFocus(focus ? '' : sel)} className="pill min-h-[36px]">{focus ? 'Show all India' : `Zoom to ${r0.s.name}`}</button>
              <span className="text-[13px] text-ink/60">{focus ? `Zoomed to ${by[focus].s.name}.` : 'Click a state, or pick one, to zoom in.'}</span>
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Map colour">
              <span className="mr-1 text-[13px] font-semibold text-ink/70">Colour by</span>
              {view === 'side'
                ? CMP.map((m) => <button key={m.id} role="tab" aria-selected={cmp === m.id} onClick={() => setCmp(m.id)} className={`pill ${cmp === m.id ? 'pill-on' : ''}`}>{m.label}</button>)
                : METRICS.map((m) => <button key={m.id} role="tab" aria-selected={metric === m.id} onClick={() => setMetric(m.id)} className={`pill ${metric === m.id ? 'pill-on' : ''}`}>{m.label}</button>)}
            </div>
            {view === 'side' ? (
              <>
                <div className="grid gap-2 md:grid-cols-2">
                  {(['cur', 'proj'] as const).map((side) => {
                    const fr = focus ? by[focus] : null;
                    const label = side === 'cur'
                      ? `Today · 543 seats${fr ? ` · ${fr.s.name}: ${fr.cur} seats, ${fmtPop(fr.ppmCur)} per MP` : ''}`
                      : `Projected (illustrative) · ${T.proj} seats${fr ? ` · ${fr.s.name}: ${fr.proj} seats, ${fmtPop(fr.ppmProj)} per MP` : ''}${progress < 1 ? ` · drawing ${Math.round(progress * 100)}%` : ''}`;
                    return (
                      <div key={side} className="relative h-[min(70vh,600px)] min-h-[380px] overflow-hidden rounded-2xl bg-[#e9e5df] shadow-[0_1px_2px_rgba(15,17,20,.08)]">
                        {side === 'cur'
                          ? <IndiaMap syncGroup="cmp" label={label} focus={focus} fill={fillCurPc} tooltip={tooltip} selected={sel} onSelect={setSel} dim={dim} />
                          : <ProjMap syncGroup="cmp" label={label} focus={focus} plans={plans} fillPc={fillProjPc} tooltipAc={tooltipAc} tooltipState={tooltipState} selected={sel} onSelect={setSel} />}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" aria-label="Legend">
                  <span className="font-semibold">{CMP.find((c) => c.id === cmp)!.label}:</span>
                  {cmp === 'res' ? (['GEN', 'SC', 'ST'] as const).map((r) => <span key={r} className="inline-flex items-center gap-1"><span className="inline-block h-3 w-5 border border-ink/15" style={{ background: RES_COLOR[r] }} />{RES_LABEL[r]}</span>)
                    : cmp === 'variance' ? ([[-0.25, '< −20%'], [-0.15, '−20 to −10%'], [-0.07, '−10 to −5%'], [0, '±5%'], [0.07, '+5 to +10%'], [0.15, '+10 to +20%'], [0.25, '> +20%']] as const).map(([v, l]) => <span key={l} className="inline-flex items-center gap-1"><span className="inline-block h-3 w-5 border border-ink/15" style={{ background: VAR(v) }} />{l}</span>)
                    : BLUE.map((c, i) => <span key={c} className="inline-flex items-center gap-1"><span className="inline-block h-3 w-5 border border-ink/15" style={{ background: c }} />{i === 0 || i === 3 || i === BLUE.length - 1 ? cmpScale.fmt(cmpScale.inv(i / (BLUE.length - 1))) : ''}</span>)}
                </div>
                <p className="mt-1 max-w-[110ch] text-[12px] text-ink/60">Right map: an <b>illustrative</b> redistricting built from whole Assembly Constituencies. White lines are projected seat borders. <a href="#how-boundaries" onClick={() => { const d = document.getElementById('how-boundaries') as HTMLDetailsElement | null; if (d) d.open = true; }} className="font-semibold text-deep underline">How are they drawn?</a></p>
                <HowItWorks />
              </>
            ) : (
              <>
                <div className="relative h-[min(78vh,720px)] min-h-[440px] overflow-hidden rounded-2xl bg-[#e9e5df] shadow-[0_1px_2px_rgba(15,17,20,.08)]">
                  <IndiaMap focus={focus} fill={fill} tooltip={tooltip} selected={sel} onSelect={setSel} dim={dim} />
                </div>
                <Legend metric={metric} maxChange={maxChange} maxAdded={maxAdded} ppmMin={ppmMin} ppmMax={ppmMax} maxDelta={maxDelta} />
              </>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
              <span className="font-semibold">Highlight current seats:</span>
              {(['GEN', 'SC', 'ST'] as const).map((f) => (
                <button key={f} aria-pressed={resFilter.has(f)} onClick={() => setResFilter((s) => { const n = new Set(s); n.has(f) ? n.delete(f) : n.add(f); return n; })} className={`pill ${resFilter.has(f) ? 'pill-on' : ''}`}>
                  <span className="mr-1 inline-block h-2.5 w-2.5" style={{ background: RES_COLOR[f] }} />{f}</button>
              ))}
              {resFilter.size > 0 && <button onClick={() => setResFilter(new Set())} className="pill">Clear</button>}
            </div>
          </div>
          <StatePanel r={r0} pop={popBy[sel]} onSelect={setSel} plan={plans[sel]} />
        </div>

        <section className="card mt-8 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[24px] font-semibold">Every State and UT at {T.proj} seats</h3>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => exp('csv')} className="pill min-h-[40px]">Download state table (.csv)</button>
              <button onClick={() => exp('geo')} className="pill min-h-[40px]">Download current constituencies with scenario (.geojson)</button>
              <button disabled={progress < 1} onClick={() => exp('proj')} className="pill min-h-[40px]">Download projected boundaries (.geojson)</button>
            </div>
          </div>
          {msg && <p role="status" className="text-[13px] text-ink/70">{msg}</p>}
          <StateTable rows={rows} popBy={popBy} sel={sel} onSelect={setSel} />
        </section>

        <section className="card mt-8 p-5">
          <Blocs rows={rows} popRows={popRows} total={T.proj} />
        </section>
        <Notes T={T} />
        <p className="mt-6 pb-4 text-[12px] text-ink/50">Independent analysis tool. Visual style inspired by contemporary consulting design; not affiliated with or endorsed by any firm.</p>
      </main>
    </div>
  );
}

function Legend({ metric, maxChange, maxAdded, ppmMin, ppmMax, maxDelta }: { metric: Metric; maxChange: number; maxAdded: number; ppmMin: number; ppmMax: number; maxDelta: number }) {
  let items: [string, string][];
  if (metric === 'res') items = (['GEN', 'SC', 'ST'] as const).map((r) => [RES_COLOR[r], RES_LABEL[r]]);
  else if (metric === 'delta') items = [[DIV_NEG[2], `${-maxDelta}`], [DIV_NEG[0], 'fewer if by population'], ['#e4e0da', 'same'], [DIV_POS[0], 'more if by population'], [DIV_POS[2], `+${maxDelta}`]];
  else {
    const lab = (t: number) => metric === 'change' ? pct(t * maxChange, 0) : metric === 'seats' ? `+${Math.round(t * t * maxAdded)}` : fmtPop(Math.exp(Math.log(ppmMin) + t * (Math.log(ppmMax) - Math.log(ppmMin))));
    items = BLUE.map((c, i) => [c, i === 0 || i === 3 || i === BLUE.length - 1 ? lab(i / (BLUE.length - 1)) : '']);
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" aria-label="Legend">
      {items.map(([c, l], i) => <span key={i} className="inline-flex items-center gap-1"><span className="inline-block h-3 w-5 border border-ink/15" style={{ background: c }} />{l}</span>)}
      <span className="text-ink/55">· White lines: current constituencies. Black lines: state borders. Click a state to inspect it.</span>
    </div>
  );
}

function StatePanel({ r, pop, onSelect, plan }: { r: Row; pop: Row; onSelect: (s: string) => void; plan?: StatePlan }) {
  const cells: [string, string, string][] = [
    ['Lok Sabha seats', `${r.cur} → ${r.proj}`, `${signed(r.proj - r.cur)} (${pct(r.change, 0)})`],
    ['Pop per MP', fmtPop(r.ppmProj), `was ${fmtPop(r.ppmCur)}`],
    ['SC seats', `${r.s.cur_sc} → ${r.sc}`, `${(r.s.sc_2011 / r.s.pop_2011 * 100).toFixed(1)}% SC population`],
    ['ST seats', `${r.s.cur_st} → ${r.st}`, `${(r.s.st_2011 / r.s.pop_2011 * 100).toFixed(1)}% ST population`],
    ["Women's seats", String(r.women), `of ${r.proj}`],
    ['Assembly seats', `${r.s.cur_ac} → ${Math.ceil(r.s.cur_ac * 1.5)}`, 'ceil(1.5×), per package'],
  ];
  const d = pop.popBased - r.frozen;
  return (
    <aside className="card self-start p-5" aria-label="Selected state">
      <label className="block text-[13px] font-semibold">State / UT
        <select value={r.s.code} onChange={(e) => onSelect(e.target.value)} className="ctl mt-1">
          {[...STATES].sort((a, b) => a.name.localeCompare(b.name)).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
        </select>
      </label>
      <h2 className="mt-3 text-[26px] font-semibold leading-tight">{r.s.name}</h2>
      <p className="text-[13px] text-ink/60">{r.s.type} · Census 2011 population {r.s.pop_2011.toLocaleString('en-IN')}</p>
      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-ink/10 bg-ink/10">
        {cells.map(([k, v, s]) => <div key={k} className="bg-white px-3 py-2"><div className="text-[12px] text-ink/60">{k}</div><div className="slab text-[19px] font-semibold tabular-nums leading-tight">{v}</div><div className="text-[12px] text-ink/55">{s}</div></div>)}
      </div>
      <p className="mt-3 text-[14px]">
        With seats shared by population instead of frozen shares, {r.s.name} would get <b>{pop.popBased}</b> seats instead of {r.frozen}
        {' '}(<b className={d > 0 ? 'text-[#197a56]' : d < 0 ? 'text-[#9e2f1e]' : ''}>{signed(d)}</b>).
      </p>
      <SeatBar label="Today" v={r.cur} max={Math.max(r.proj, pop.popBased, r.frozen)} c="#b9b3aa" />
      <SeatBar label="Frozen shares" v={r.frozen} max={Math.max(r.proj, pop.popBased, r.frozen)} c="#29ba74" />
      <SeatBar label="By population" v={pop.popBased} max={Math.max(r.proj, pop.popBased, r.frozen)} c="#295e7e" />
      <div className="mt-4 border-t border-ink/15 pt-3 text-[13px]">
        <div className="font-extrabold">Projected boundaries (illustrative)</div>
        {!plan ? <p className="text-ink/60">Drawing…</p> : !plan.drawn ? <p className="text-ink/60">Not split: {plan.why}.</p> : (
          <ul className="mt-1 space-y-0.5">
            <li>{plan.seats} seats from {plan.nAcs} Assembly Constituencies, {plan.minAcs === plan.maxAcs ? plan.minAcs : `${plan.minAcs}–${plan.maxAcs}`} per seat</li>
            <li>{plan.withinTol} of {plan.seats} within ±10% of the state average{plan.withinTol < plan.seats && plan.nAcs / plan.seats < 6 ? ' (whole-AC nesting limits how close seats can get)' : ''}</li>
            <li>{plan.pcs.filter((p) => !p.contiguous).length ? `${plan.pcs.filter((p) => !p.contiguous).length} not contiguous (islands or enclaves)` : 'All seats contiguous'}</li>
            <li>SC {plan.pcs.filter((p) => p.res === 'SC').length} · ST {plan.pcs.filter((p) => p.res === 'ST').length} · Women {plan.pcs.filter((p) => p.women).length}</li>
          </ul>
        )}
      </div>
    </aside>
  );
}

function SeatBar({ label, v, max, c }: { label: string; v: number; max: number; c: string }) {
  return (
    <div className="mt-1.5 grid grid-cols-[7.5em_minmax(0,1fr)_2.5em] items-center gap-2 text-[13px]">
      <span>{label}</span><span className="h-3.5 bg-ink/5"><span className="block h-full rounded-r" style={{ width: `${(v / max) * 100}%`, background: c }} /></span><span className="text-right tabular-nums">{v}</span>
    </div>
  );
}

function StateTable({ rows, popBy, sel, onSelect }: { rows: Row[]; popBy: Record<string, Row>; sel: string; onSelect: (s: string) => void }) {
  type K = 'name' | 'cur' | 'proj' | 'chg' | 'ppm' | 'pb' | 'sc' | 'st' | 'women';
  const [sort, setSort] = useState<{ k: K; d: 1 | -1 }>({ k: 'cur', d: -1 });
  const val = (r: Row, k: K): number | string => ({ name: r.s.name, cur: r.cur, proj: r.proj, chg: r.proj - r.cur, ppm: r.ppmProj, pb: popBy[r.s.code].popBased - r.frozen, sc: r.sc, st: r.st, women: r.women }[k]);
  const sorted = [...rows].sort((a, b) => { const x = val(a, sort.k), y = val(b, sort.k); return (x < y ? -1 : x > y ? 1 : 0) * sort.d; });
  const maxProj = Math.max(...rows.map((r) => r.proj));
  const H = ({ k, children, left }: { k: K; children: React.ReactNode; left?: boolean }) => (
    <th className={`cursor-pointer select-none whitespace-nowrap px-2 py-2 font-semibold ${left ? 'text-left' : 'text-right'}`} onClick={() => setSort({ k, d: sort.k === k ? (-sort.d as 1 | -1) : -1 })} aria-sort={sort.k === k ? (sort.d > 0 ? 'ascending' : 'descending') : 'none'}>
      {children}{sort.k === k ? (sort.d > 0 ? ' ↑' : ' ↓') : ''}
    </th>
  );
  return (
    <div className="scroll mt-3 max-h-[560px] overflow-y-auto border-y border-ink/15">
      <table className="w-full min-w-[820px] border-collapse text-[13px]">
        <thead className="sticky top-0 z-10 bg-white"><tr className="border-b-2 border-deep">
          <H k="name" left>State / UT</H><H k="cur">Now</H><H k="proj">Projected</H><th className="w-[22%] px-2 text-left font-semibold">Seats</th><H k="chg">Added</H><H k="ppm">Pop per MP</H><H k="pb">Pop-based vs frozen</H><H k="sc">SC</H><H k="st">ST</H><H k="women">Women</H>
        </tr></thead>
        <tbody>
          {sorted.map((r) => {
            const d = popBy[r.s.code].popBased - r.frozen;
            return (
              <tr key={r.s.code} onClick={() => onSelect(r.s.code)} className={`cursor-pointer border-b border-ink/10 hover:bg-ink/5 ${sel === r.s.code ? 'bg-mint/15' : ''}`}>
                <td className="px-2 py-1.5">{r.s.name}</td>
                <td className="px-2 text-right tabular-nums">{r.cur}</td>
                <td className="px-2 text-right font-bold tabular-nums">{r.proj}</td>
                <td className="px-2"><span className="relative block h-3 bg-ink/5"><span className="absolute inset-y-0 left-0 rounded-r bg-[#29ba74]" style={{ width: `${(r.proj / maxProj) * 100}%` }} /><span className="absolute inset-y-0 left-0 bg-[#b9b3aa]" style={{ width: `${(r.cur / maxProj) * 100}%` }} /></span></td>
                <td className="px-2 text-right tabular-nums">{signed(r.proj - r.cur)}</td>
                <td className="whitespace-nowrap px-2 text-right tabular-nums">{fmtPop(r.ppmProj)}</td>
                <td className={`px-2 text-right tabular-nums ${d > 0 ? 'text-[#197a56]' : d < 0 ? 'text-[#9e2f1e]' : 'text-ink/40'}`}>{signed(d)}</td>
                <td className="px-2 text-right tabular-nums">{r.s.cur_sc}→{r.sc}</td>
                <td className="px-2 text-right tabular-nums">{r.s.cur_st}→{r.st}</td>
                <td className="px-2 text-right tabular-nums">{r.women}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-2 py-1 text-[12px] text-ink/55">Bar: grey = today, blue = projected. Click a row to select the state.</p>
    </div>
  );
}

function Blocs({ rows, popRows, total }: { rows: Row[]; popRows: Row[]; total: number }) {
  const agg = (codes: string[], rs: Row[], f: (r: Row) => number) => rs.filter((r) => codes.includes(r.s.code)).reduce((a, r) => a + f(r), 0);
  const blocs = (Object.entries(BLOCS) as [string, string[]][]).map(([name, codes]) => ({
    name, codes, cur: agg(codes, rows, (r) => r.cur), frozen: agg(codes, rows, (r) => r.frozen), pop: agg(codes, popRows, (r) => r.popBased),
  }));
  const max = Math.max(...blocs.flatMap((b) => [b.frozen, b.pop]));
  const diffs = rows.map((r) => ({ r, d: popRows.find((p) => p.s.code === r.s.code)!.popBased - r.frozen })).filter((x) => x.d).sort((a, b) => b.d - a.d);
  const dmax = Math.max(...diffs.map((x) => Math.abs(x.d)), 1);
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 text-[24px] font-semibold leading-tight">North vs South: {total} seats two ways</h3>
        {blocs.map((b) => {
          const d = b.pop - b.frozen;
          return (
            <div key={b.name} className="mb-5">
              <div className="flex items-baseline justify-between"><span className="font-semibold">{b.name} <span className="text-[13px] font-normal text-ink/60">({b.codes.join(', ')})</span></span>
                <span className={`font-bold tabular-nums ${d > 0 ? 'text-[#197a56]' : 'text-[#9e2f1e]'}`}>{signed(d)} by population</span></div>
              <SeatBar label="Today" v={b.cur} max={max} c="#b9b3aa" />
              <SeatBar label="Frozen shares" v={b.frozen} max={max} c="#29ba74" />
              <SeatBar label="By population" v={b.pop} max={max} c="#295e7e" />
            </div>
          );
        })}
        <p className="text-[13px] text-ink/60">"By population" uses the population source and the no-loss setting chosen above (2011 Census unless "2026 estimate" is picked).</p>
      </div>
      <div>
        <h3 className="mb-2 text-[17px] font-extrabold">Seats gained or lost if shares followed population</h3>
        <div className="space-y-[3px]">
          {diffs.map(({ r, d }) => (
            <div key={r.s.code} className="grid grid-cols-[8em_minmax(0,1fr)_minmax(0,1fr)_2.6em] items-center gap-1 text-[13px]">
              <span className="truncate" title={r.s.name}>{r.s.name}</span>
              <span className="flex h-3 justify-end">{d < 0 && <span className="block h-full rounded-l bg-[#9e2f1e]" style={{ width: `${(-d / dmax) * 100}%` }} />}</span>
              <span className="flex h-3">{d > 0 && <span className="block h-full rounded-r bg-[#197a56]" style={{ width: `${(d / dmax) * 100}%` }} />}</span>
              <span className="text-right tabular-nums">{signed(d)}</span>
            </div>
          ))}
          {!diffs.length && <p className="text-[13px] text-ink/60">No difference at this size.</p>}
        </div>
      </div>
    </div>
  );
}

function Notes({ T }: { T: ReturnType<typeof totals> }) {
  return (
    <section className="card mt-8 p-5 text-[14px] leading-relaxed">
      <h3 className="mb-2 text-[24px] font-semibold">Sources and caveats</h3>
      <ul className="max-w-[95ch] list-disc space-y-1.5 pl-5">
        <li><b>Boundaries</b> are the real 543 Lok Sabha constituencies from DataMeet's <i>india_pc_2019_simplified</i> (MIT licence), further simplified for the web. Dadra & Nagar Haveli and Lakshadweep are tagged ST to match the 2008 Order.</li>
        <li><b>Projected boundaries are illustrative.</b> No Delimitation Commission has drawn them. The right-hand map groups real Assembly Constituencies (DataMeet, CC BY 2.5 India; some states still pre-2008 ACs) into the scenario's seat count per state with a seed-and-grow plus local-search algorithm: whole ACs only, contiguous, floor..ceil(ACs ÷ seats) ACs per seat, ±10% population target, compactness and district integrity. No AC-level census is bundled, so ACs are assumed equal in population within a state and SC/ST concentration is inferred from today's reserved seats. Because the package also expands Assemblies by 50%, real projected seats would nest in the new, smaller ACs, allowing closer population balance than shown here.</li>
        <li><b>Frozen shares</b> use the rounding-up divisor method: ceil(current × m). At 824 it reproduces the package's +50% rule exactly. Because of rounding, 1-seat UTs gain share (each becomes 2).</li>
        <li><b>Population-based</b> uses Huntington-Hill (the US House method), min. 1 seat, optionally never below today's seats. 2026 population figures are illustrative placeholders, not official projections.</li>
        <li><b>SC/ST and Women.</b> Reserved seats = round(group share × seats) per state, which ignores special provisions in the Northeast. Women = round(n/3) of GEN, SC and ST in each state: {T.women} here, against round({T.proj}/3) = {Math.round(T.proj / 3)} nationally.</li>
        <li><b>Census 2011</b> totals are transcribed; AP/Telangana and J&K/Ladakh splits are approximate. Verify before citing.</li>
      </ul>
    </section>
  );
}
