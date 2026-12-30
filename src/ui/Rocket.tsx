import { useMemo } from 'react';
import { STAGES } from '../data/areas.ts';

export function Ship({ size = 150 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.5} viewBox="0 0 120 180" aria-hidden>
      <defs>
        <linearGradient id="body" x1="0" x2="1"><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#E3ECFF" /><stop offset="1" stopColor="#8FB0F5" /></linearGradient>
        <linearGradient id="fin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5B8CFF" /><stop offset="1" stopColor="#1C46C9" /></linearGradient>
        <linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#CFE0FF" /><stop offset=".35" stopColor="#5B8CFF" /><stop offset="1" stopColor="#2F6BFF" stopOpacity="0" /></linearGradient>
      </defs>
      <path className="flame" d="M42 122h36c2 22-10 34-18 56-8-22-20-34-18-56z" fill="url(#fl)" />
      <path className="flame b" d="M50 122h20c1 12-5 20-10 32-5-12-11-20-10-32z" fill="#fff" opacity=".9" />
      <path d="M34 74 14 104c-3 5-3 12-1 20l23-13zM86 74l20 30c3 5 3 12 1 20l-23-13z" fill="url(#fin)" />
      <path d="M60 4c20 18 30 42 30 68 0 18-4 34-10 48H40C34 106 30 90 30 72 30 46 40 22 60 4z" fill="url(#body)" />
      <path d="M60 4c9 8 16 17 21 28H39C44 21 51 12 60 4z" fill="url(#fin)" />
      <circle cx="60" cy="62" r="13" fill="#12307F" /><circle cx="60" cy="62" r="9" fill="#5B8CFF" /><path d="M54 58a8 8 0 0 1 8-4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M43 120h34l-4 8H47z" fill="#1C3A94" /><path d="M58 92h4v28h-4z" fill="#5B8CFF" />
    </svg>
  );
}

export function Sky() {
  const stars = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ left: `${(i * 37.7) % 100}%`, height: 10 + (i * 13) % 34, opacity: .15 + (i % 5) * .13, animationDuration: `${1.3 + (i % 7) * .32}s`, animationDelay: `${-(i * .37) % 3}s` })), []);
  return <div className="sky" aria-hidden>{stars.map((s, i) => <span key={i} className="star" style={s} />)}<div className="ship"><Ship size={132} /></div></div>;
}

const P = [[8, 74], [120, 74], [210, 62], [312, 12]];
const at = (t: number) => {
  const m = 1 - t, b = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t], d = [-3 * m * m, 3 * m * m - 6 * m * t, 6 * m * t - 3 * t * t, 3 * t * t];
  const f = (k: number[], i: number) => k.reduce((a, v, j) => a + v * P[j][i], 0);
  return { x: f(b, 0), y: f(b, 1), a: Math.atan2(f(d, 1), f(d, 0)) * 180 / Math.PI };
};
/** Траектория года: ракета стоит там, где сегодня находится пользователь */
export function Flight({ day }: { day: number }) {
  const k = Math.max(0, Math.min(1, (day - 1) / 364));
  const pts = (to: number) => Array.from({ length: 61 }, (_, i) => at(to * i / 60)).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  const r = at(k);
  return (
    <svg viewBox="0 0 330 98" style={{ width: '100%', display: 'block', overflow: 'visible' }} role="img" aria-label={`День ${day} из 365`}>
      <path d={pts(1)} fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" />
      {k > 0 && <path d={pts(k)} fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />}
      {STAGES.slice(1).map(s => { const p = at((s.from - 1) / 364); return <g key={s.no}><circle cx={p.x} cy={p.y} r="4.5" fill={day >= s.from ? '#fff' : '#1A3FB8'} stroke="#fff" strokeWidth="2" /><text x={p.x} y={p.y + 19} textAnchor="middle" fontSize="10.5" fill="#D5E1FF" fontWeight="600">{s.from}</text></g>; })}
      <text x="312" y="34" textAnchor="middle" fontSize="10.5" fill="#D5E1FF" fontWeight="600">365</text>
      <g transform={`translate(${r.x} ${r.y}) rotate(${r.a + 90}) translate(-10 -17)`}><path d="M7 26h6l-3 9z" fill="#A9C5FF" /><path d="M5 14 0 22l5-1zM15 14l5 8-5-1z" fill="#8FB4FF" /><path d="M10 0c5 5 6 10 6 15 0 4-1 8-2 11H6c-1-3-2-7-2-11 0-5 1-10 6-15z" fill="#fff" /><circle cx="10" cy="12" r="2.6" fill="#2F6BFF" /></g>
    </svg>
  );
}
