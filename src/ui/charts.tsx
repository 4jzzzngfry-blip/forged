import { useState } from 'react';

export interface Pt { label: string; full: string; v: number; off?: boolean; rest?: boolean }

/** Столбцы «процент выполнения». Нажатие или наведение показывает точное значение */
export function Bars({ data, every = 1 }: { data: Pt[]; every?: number }) {
  const [on, setOn] = useState<number | null>(null);
  const W = 340, H = 150, L = 36, step = (W - L) / data.length, w = Math.min(24, step - 2);
  const y = (v: number) => H - v / 100 * (H - 8);
  const p = on == null ? null : data[on];
  return (
    <div>
      <div style={{ position: 'relative' }} onPointerLeave={() => setOn(null)}>
        <svg viewBox={`0 0 ${W} ${H + 22}`} style={{ width: '100%', display: 'block', touchAction: 'pan-y' }} role="img" aria-label="График процента выполнения">
          {[0, 50, 100].map(g => <g key={g}><line x1={L} x2={W} y1={y(g)} y2={y(g)} stroke="rgba(132,166,255,.16)" /><text x={L - 6} y={y(g) + 4} textAnchor="end" fontSize="10.5" fill="#7E91C2">{g}%</text></g>)}
          {data.map((d, i) => {
            const x = L + step * i + (step - w) / 2, h = d.off ? 0 : Math.max(d.v ? 3 : 2, d.v / 100 * (H - 8)), r = Math.min(4, w / 2, h);
            return <g key={i} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
              {!d.off && <path d={`M${x} ${H}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} fill={d.v ? on === i ? '#8FB4FF' : '#3B7BFF' : 'rgba(132,166,255,.35)'} />}
              <rect x={L + step * i} y={0} width={step} height={H + 22} fill="transparent" />
              {i % every === 0 && <text x={x + w / 2} y={H + 16} textAnchor="middle" fontSize="10.5" fill="#A3B4DC">{d.label}</text>}
            </g>;
          })}
        </svg>
        {p && <div className="tip" style={{ left: `${Math.min(82, Math.max(18, (L + step * (on! + .5)) / W * 100))}%`, top: `${Math.max(18, y(p.off ? 0 : p.v) / (H + 22) * 100 - 3)}%` }}>{p.full}: {p.off ? 'нет данных' : p.rest ? 'день отдыха' : `${p.v}%`}</div>}
      </div>
      <details><summary>Показать таблицей</summary><table><thead><tr><th>Период</th><th>Выполнено</th></tr></thead><tbody>{data.filter(d => !d.off).map((d, i) => <tr key={i}><td>{d.full}</td><td>{d.rest ? 'отдых' : `${d.v}%`}</td></tr>)}</tbody></table></details>
    </div>
  );
}
export const heat = (v: number) => v <= 0 ? 'rgba(132,166,255,.13)' : v < 34 ? '#1C3A85' : v < 67 ? '#2A5BD8' : v < 100 ? '#5B8CFF' : '#A9C5FF';
export const HeatKey = () => <div className="row xs dim" style={{ gap: 5, justifyContent: 'center' }}>меньше {[0, 20, 50, 80, 100].map(v => <i key={v} style={{ width: 13, height: 13, borderRadius: 4, background: heat(v) }} />)} больше</div>;
