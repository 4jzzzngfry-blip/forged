import { useEffect, useRef, useState, type ReactNode } from 'react';
export interface Series { name: string; color: string; v: (number | null)[] }
function useW() { const r = useRef<HTMLDivElement>(null), [w, set] = useState(320); useEffect(() => { const o = new ResizeObserver(e => set(Math.max(200, e[0].contentRect.width))); if (r.current) o.observe(r.current); return () => o.disconnect(); }, []); return [r, w] as const; }
const ticks = (max: number) => { const raw = max / 3 || 1, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw)!; return Array.from({ length: Math.ceil(max / s - 1e-9) + 1 }, (_, i) => +(i * s).toFixed(4)); };
const Table = ({ labels, series, fmt }: { labels: string[]; series: Series[]; fmt: (n: number) => string }) => <details className="tb"><summary>Показать таблицей</summary><div style={{ overflowX: 'auto' }}><table><thead><tr><th>Период</th>{series.map(s => <th key={s.name}>{s.name}</th>)}</tr></thead><tbody>{labels.map((l, i) => <tr key={i}><td>{l}</td>{series.map(s => <td key={s.name}>{s.v[i] === null || s.v[i] === undefined ? 'нет' : fmt(s.v[i]!)}</td>)}</tr>)}</tbody></table></div></details>;
/** Столбцы или линии с подсказкой, легендой и таблицей */
export function Chart({ kind, labels, full, series, max, fmt = String, h = 170, label }: { kind: 'bar' | 'line'; labels: string[]; full?: string[]; series: Series[]; max?: number; fmt?: (n: number) => string; h?: number; label: string }) {
  const [ref, w] = useW(), [hot, setHot] = useState<number>(), n = labels.length;
  const top = max ?? Math.max(1, ...series.flatMap(s => s.v.map(x => x ?? 0))), tk = max === 100 ? [0, 50, 100] : ticks(top), hi = Math.max(top, tk[tk.length - 1]);
  const pl = Math.max(28, Math.max(...tk.map(t => fmt(t).length)) * 7 + 6), pb = 22, pt = 10, iw = w - pl - 4, ih = h - pb - pt, step = iw / n, x = (i: number) => pl + step * (i + .5), y = (v: number) => pt + ih * (1 - v / hi), every = Math.ceil(n / Math.max(1, Math.floor(iw / 40)));
  const bw = Math.min(24, Math.max(2, (step * .7 - (series.length - 1) * 2) / series.length)), tot = bw * series.length + 2 * (series.length - 1);
  const move = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - pl) / step); setHot(i >= 0 && i < n ? i : undefined); };
  const names = full ?? labels, peak = hot === undefined ? 0 : Math.max(...series.map(s => s.v[hot] ?? 0));
  return <div><div ref={ref} style={{ position: 'relative' }}>
    <svg className="viz" height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHot(undefined)}>
      {tk.map(t => <g key={t}><line className="gl" x1={pl} x2={w} y1={y(t)} y2={y(t)} /><text x={pl - 6} y={y(t) + 4} textAnchor="end">{fmt(t)}</text></g>)}
      {labels.map((l, i) => i % every === 0 && <text key={i} x={x(i)} y={h - 5} textAnchor="middle">{l}</text>)}
      {hot !== undefined && kind === 'line' && <line x1={x(hot)} x2={x(hot)} y1={pt} y2={pt + ih} stroke="var(--ink3)" />}
      {kind === 'bar' ? series.map((s, k) => s.v.map((v, i) => { if (!v) return null; const bx = x(i) - tot / 2 + k * (bw + 2), by = y(v), bh = pt + ih - by, r = Math.min(4, bw / 2, bh); return <path key={`${k}-${i}`} d={`M${bx},${by + bh}v${-(bh - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${bh - r}z`} fill={s.color} opacity={hot === undefined || hot === i ? 1 : .45} />; }))
        : series.map((s, k) => { let d = '', pen = false; s.v.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i)},${y(v)}`; pen = true; }); return <g key={k}><path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />{s.v.map((v, i) => v !== null && (hot === i || n <= 14 || (s.v[i - 1] ?? null) === null && (s.v[i + 1] ?? null) === null) && <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={s.color} stroke="var(--card)" strokeWidth={2} />)}</g>; })}
    </svg>
    {hot !== undefined && <div className="tip" style={{ left: Math.min(w - 62, Math.max(62, x(hot))), top: Math.max(34, y(peak) - 8) }}><b>{names[hot]}</b>{series.map(s => <div key={s.name}>{series.length > 1 ? `${s.name}: ` : ''}{s.v[hot] === null ? 'нет данных' : fmt(s.v[hot]!)}</div>)}</div>}
  </div>{series.length > 1 && <div className="leg">{series.map(s => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>}<Table labels={names} series={series} fmt={fmt} /></div>;
}
/** Горизонтальные полосы с подписью значения */
export const HBars = ({ rows, color = 'var(--accent)' }: { rows: { id: string; t: string; v: number; s: string }[]; color?: string }) => { const m = Math.max(1, ...rows.map(r => r.v)); return <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{rows.map(r => <div key={r.id}><div style={{ display: 'flex', gap: 10, fontSize: 15, marginBottom: 5 }}><span style={{ flex: 1, minWidth: 0 }}>{r.t}</span><span className="mut num">{r.s}</span></div><div className="bar"><i style={{ width: `${r.v / m * 100}%`, background: color }} /></div></div>)}</div>; };
export const level = (p: number) => `var(--seq${p <= 0 ? 0 : p < 35 ? 1 : p < 65 ? 2 : p < 90 ? 3 : 4})`;
export const Legend = ({ children }: { children?: ReactNode }) => <div className="leg" style={{ alignItems: 'center', gap: 6 }}>Меньше{[0, 20, 50, 80, 100].map(p => <i key={p} style={{ background: level(p), margin: 0, width: 14, height: 14, borderRadius: 4 }} />)}Больше{children}</div>;
