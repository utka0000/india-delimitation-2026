export const RES_COLOR = { GEN: '#d6d1c9', SC: '#f2a93b', ST: '#197a56' } as const;
export const RES_LABEL = { GEN: 'General', SC: 'SC reserved', ST: 'ST reserved' } as const;

export const BLUE = ['#eef7f1', '#d0ebdb', '#a6dabb', '#74c69a', '#3ead7a', '#22915f', '#197a56', '#03522d'];
export const seqIdx = (t: number) => Math.max(0, Math.min(BLUE.length - 1, Math.floor(t * BLUE.length)));
export const seq = (t: number) => BLUE[seqIdx(t)];

export const DIV_NEG = ['#f6c3b5', '#e0745a', '#9e2f1e'];
export const DIV_POS = ['#b8e3c9', '#29ba74', '#197a56'];
export const divColor = (v: number, max: number) => {
  if (v === 0) return '#e4e0da';
  const k = Math.min(2, Math.floor((Math.abs(v) / (max || 1)) * 3 - 1e-9));
  return v > 0 ? DIV_POS[k] : DIV_NEG[k];
};
export const isDark = (c: string) => ['#3ead7a', '#22915f', '#197a56', '#03522d', '#9e2f1e', '#e0745a'].includes(c);

export const fmtPop = (n: number) => (n >= 1e7 ? `${(n / 1e7).toFixed(2)} cr` : n >= 1e5 ? `${(n / 1e5).toFixed(1)} lakh` : Math.round(n).toLocaleString('en-IN'));
export const pct = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(d)}%`;
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
