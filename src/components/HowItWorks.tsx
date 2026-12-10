/** Explainer: how the illustrative projected boundaries are generated, with a 4-step diagram. */
const COLS = 4, ROWS = 3, CELL = 40, PAD = 6;
// deterministic jitter so the "constituencies" look irregular
const jit = (r: number, c: number, k: number) => (Math.sin(r * 12.9898 + c * 78.233 + k * 37.719) * 43758.5453) % 1;
const V = Array.from({ length: ROWS + 1 }, (_, r) => Array.from({ length: COLS + 1 }, (_, c) => {
  const edgeX = c === 0 || c === COLS, edgeY = r === 0 || r === ROWS;
  return [PAD + c * CELL + (edgeX ? 0 : jit(r, c, 1) * 11), PAD + r * CELL + (edgeY ? 0 : jit(r, c, 2) * 11)] as const;
}));
const cellPts = (r: number, c: number) => [V[r][c], V[r][c + 1], V[r + 1][c + 1], V[r + 1][c]].map((p) => p.join(',')).join(' ');
const center = (r: number, c: number) => [0, 1].map((i) => (V[r][c][i] + V[r][c + 1][i] + V[r + 1][c + 1][i] + V[r + 1][c][i]) / 4);

// final seats: A = left/top, B = right, C = middle (each 4 touching pieces)
const SEAT: Record<number, 'A' | 'B' | 'C'> = { 0: 'A', 1: 'A', 4: 'A', 8: 'A', 2: 'B', 3: 'B', 7: 'B', 11: 'B', 5: 'C', 6: 'C', 9: 'C', 10: 'C' };
const COL = { A: '#29ba74', B: '#295e7e', C: '#f2a93b', none: '#d6d1c9' };
const W = PAD * 2 + COLS * CELL, H = PAD * 2 + ROWS * CELL;

function Panel({ step }: { step: 0 | 1 | 2 | 3 }) {
  const fillOf = (i: number) => {
    const s = SEAT[i];
    if (step === 1) return i === 0 ? COL.A : COL.none;
    if (step === 2) return s === 'A' ? COL.A : i === 3 ? COL.B : COL.none;
    if (step === 3) return COL[s];
    return COL.none;
  };
  const seed = step === 1 ? [0] : step === 2 ? [3] : [];
  const borders: string[] = [];
  if (step === 3) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (c < COLS - 1 && SEAT[i] !== SEAT[i + 1]) borders.push(`M${V[r][c + 1].join(',')}L${V[r + 1][c + 1].join(',')}`);
      if (r < ROWS - 1 && SEAT[i] !== SEAT[i + COLS]) borders.push(`M${V[r + 1][c].join(',')}L${V[r + 1][c + 1].join(',')}`);
    }
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden>
      {Array.from({ length: ROWS * COLS }, (_, i) => {
        const r = Math.floor(i / COLS), c = i % COLS;
        return <polygon key={i} points={cellPts(r, c)} fill={fillOf(i)} stroke="#fff" strokeWidth={1.4} strokeLinejoin="round" />;
      })}
      {borders.length > 0 && <path d={borders.join('')} stroke="#0f1114" strokeWidth={3.2} strokeLinecap="round" fill="none" />}
      {step === 3 && <rect x={PAD} y={PAD} width={COLS * CELL} height={ROWS * CELL} fill="none" stroke="#0f1114" strokeWidth={3.2} />}
      {seed.map((i) => { const [x, y] = center(Math.floor(i / COLS), i % COLS); return <g key={i}><circle cx={x} cy={y} r={7} fill="#9af77d" stroke="#0f1114" strokeWidth={1.6} /><circle cx={x} cy={y} r={2} fill="#0f1114" /></g>; })}
      {step === 3 && (['A', 'B', 'C'] as const).map((s) => {
        const at = { A: 4, B: 7, C: 5 }[s];
        const [x, y] = s === 'C' ? [0, 1].map((k) => (center(1, 1)[k] + center(1, 2)[k]) / 2) : center(Math.floor(at / COLS), at % COLS);
        return <text key={s} x={x} y={y + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill="#fff" stroke="#0f1114" strokeWidth={0.6} paintOrder="stroke">{s}</text>;
      })}
    </svg>
  );
}

const STEPS: [string, string][] = [
  ['1. Start with the pieces', 'Every Assembly Constituency (AC) in the state is a grey piece. The scenario sets how many Lok Sabha seats the state gets.'],
  ['2. Plant a seed', 'Seat A starts from a piece on the state’s edge. Target size = state population ÷ seats, within ±10%.'],
  ['3. Grow, then start the next', 'Touching ACs are added until A reaches its target. Seat B is then seeded on the edge of what is left.'],
  ['4. Every piece has a seat', 'When all ACs are assigned, the outer edges of each group are the new seat boundaries (thick lines).'],
];

export default function HowItWorks() {
  return (
    <details className="card mt-3 overflow-hidden" id="how-boundaries">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-5 py-3">
        <span className="slab text-[18px] font-semibold">How are projected boundaries drawn?</span>
        <span className="rounded-full bg-deep px-3 py-1 text-[13px] font-medium text-white">Show method</span>
      </summary>
      <div className="border-t border-ink/10 px-5 pb-5 pt-4 text-[14px] leading-relaxed">
        <p className="max-w-[95ch]">
          The right-hand map uses a <b>greedy region-growing districting heuristic</b> (also called seed-and-grow or flood-fill).
          It builds each new Lok Sabha seat by joining whole, touching Assembly Constituencies, one seat at a time, until every piece of the state belongs to a seat.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <figure key={t} className="m-0">
              <div className="rounded-xl bg-paper p-2"><Panel step={i as 0 | 1 | 2 | 3} /></div>
              <figcaption className="mt-2"><div className="font-semibold">{t}</div><div className="text-[13px] text-ink/70">{d}</div></figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-ink/55">Diagram: 12 schematic constituencies grouped into 3 seats. Lime dot = seed.</p>

        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            <h4 className="h4">The rules each seat follows</h4>
            <ul className="list-disc space-y-1 pl-5">
              <li><b>Seat count</b> per state comes from the scenario you pick (House size and allocation method).</li>
              <li><b>Equal size:</b> target population = state population ÷ seats, aiming for ±10%.</li>
              <li><b>Contiguous:</b> a piece can only join a seat it touches, so no seat has detached parts.</li>
              <li><b>Whole ACs:</b> each seat takes between floor and ceil of (ACs ÷ seats) whole ACs; no AC is split.</li>
              <li><b>Compact and tidy:</b> growth prefers pieces close to the seat’s centre and in the same district.</li>
              <li><b>Polish:</b> afterwards, border ACs are moved or swapped between neighbouring seats when that improves balance or shape, and the best of a few runs is kept.</li>
              <li><b>Reservations:</b> ST seats go to the seats with the most ST population, SC seats to high-SC seats spread across the state, and ⅓ of each category is reserved for women.</li>
            </ul>
          </div>
          <div>
            <h4 className="h4">Caveats</h4>
            <ul className="list-disc space-y-1 pl-5">
              <li><b>Illustrative, not official.</b> No Delimitation Commission has drawn these seats.</li>
              <li><b>Equal population per AC is assumed</b>, because AC-level census data isn’t bundled. SC/ST concentration is inferred from today’s reserved seats.</li>
              <li><b>ACs are never split</b>, so some states can’t reach ±10%. Uttar Pradesh has 403 ACs for 120 seats, so seats get 3 or 4 ACs, about −10% or +19% of target. The real package also grows Assemblies by 50%, which would allow closer balance.</li>
              <li><b>Greedy, not optimal.</b> More rigorous methods include <b>ReCom</b> (Markov-chain sampling of many valid plans) and <b>integer programming</b> (solving for a provably best plan under the constraints).</li>
            </ul>
          </div>
        </div>
      </div>
    </details>
  );
}
