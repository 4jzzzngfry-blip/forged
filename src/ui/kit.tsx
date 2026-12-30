import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, X } from 'lucide-react';
import { Ship } from './Rocket.tsx';

/* Стопка закрывающих функций: её использует системная кнопка «Назад» на Android */
const backs: (() => void)[] = [];
export const goBack = () => { const f = backs[backs.length - 1]; if (f) f(); return !!f; };
export function useBack(fn: () => void) {
  const r = useRef(fn);
  r.current = fn;
  useEffect(() => { const f = () => r.current(); backs.push(f); return () => { backs.splice(backs.indexOf(f), 1); }; }, []);
}
/** Фокус внутрь диалога при открытии и обратно при закрытии */
function useFocusIn() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus({ preventScroll: true }); return () => old?.focus?.({ preventScroll: true }); }, []);
  return ref;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useBack(onClose);
  const ref = useFocusIn();
  return createPortal(
    <div className="veil" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal aria-label={title} tabIndex={-1} ref={ref} style={{ outline: 'none' }}>
        <div className="grip" />
        <div className="in">
          <div className="row between"><h2 className="grow break">{title}</h2><button className="ib" aria-label="Закрыть" onClick={onClose}><X size={20} /></button></div>
          {children}
        </div>
      </div>
    </div>, document.body);
}

export function Full({ title, onClose, children, right }: { title: string; onClose: () => void; children: ReactNode; right?: ReactNode }) {
  useBack(onClose);
  const ref = useFocusIn();
  return createPortal(
    <div className="full" role="dialog" aria-modal aria-label={title} tabIndex={-1} ref={ref} style={{ outline: 'none' }}><div className="in">
      <div className="row"><button className="ib" aria-label="Назад" onClick={onClose}><ArrowLeft size={21} /></button><h2 className="grow">{title}</h2>{right}</div>
      {children}
    </div></div>, document.body);
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>;
export const Toggle = ({ on, set, label, sub }: { on: boolean; set: (v: boolean) => void; label: string; sub?: string }) => (
  <button className="row" role="switch" aria-checked={on} onClick={() => set(!on)} style={{ width: '100%', minHeight: 48 }}>
    <span className="grow"><b style={{ fontWeight: 600 }}>{label}</b>{sub && <span className="dim sm" style={{ display: 'block' }}>{sub}</span>}</span><span className={`sw ${on ? 'on' : ''}`} />
  </button>
);
export function Seg<T extends string>({ value, set, options }: { value: T; set: (v: T) => void; options: [T, string][] }) {
  return <div className="seg" role="tablist">{options.map(([v, t]) => <button key={v} role="tab" aria-selected={v === value} className={v === value ? 'on' : ''} onClick={() => set(v)}>{t}</button>)}</div>;
}
export const Check2 = ({ on, onClick, label, sq }: { on: boolean; onClick: () => void; label: string; sq?: boolean }) => (
  <button className={`ck ${on ? 'on' : ''} ${sq ? 'sq' : ''}`} role="checkbox" aria-checked={on} aria-label={label} onClick={onClick}><i><Check size={17} strokeWidth={3.4} /></i></button>
);
export const Bar = ({ v }: { v: number }) => <div className="bar"><i style={{ width: `${Math.min(100, v)}%` }} /></div>;
export function Ring({ v, size = 104, children }: { v: number; size?: number; children?: ReactNode }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} style={{ rotate: '-90deg', display: 'block' }} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="9" />
        {v > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * v / 100} ${c}`} style={{ transition: 'stroke-dasharray .7s var(--ease)' }} />}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  );
}
export function Days({ value, set }: { value: number[]; set: (d: number[]) => void }) {
  return <div className="week">{['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d, i) => { const on = value.includes(i); return <button key={d} type="button" aria-pressed={on} className={`chip ${on ? 'on' : ''}`} style={{ padding: 0, textAlign: 'center' }} onClick={() => set(on ? value.filter(x => x !== i) : [...value, i].sort())}>{d}</button>; })}</div>;
}
export const Empty = ({ t, children }: { t: string; children?: ReactNode }) => <div className="card center mut" style={{ display: 'grid', gap: 12, justifyItems: 'center', padding: 22 }}><span>{t}</span>{children}</div>;

/* Тосты и подтверждения */
type Ask = { title: string; text: string; ok: string; danger?: boolean; res: (v: boolean) => void };
let showToast: (t: string) => void = () => {}, showAsk: (a: Ask) => void = () => {};
export const toast = (t: string) => showToast(t);
let showParty: (sub: string) => void = () => {};
/** Праздник закрытого дня */
export const party = (sub: string) => showParty(sub);
export const ask = (title: string, text: string, ok: string, danger = false) => new Promise<boolean>(res => showAsk({ title, text, ok, danger, res }));
export function Overlays() {
  const [t, setT] = useState<{ t: string; k: number } | null>(null);
  const [a, setA] = useState<Ask | null>(null), [pt, setPt] = useState<string | null>(null);
  showParty = setPt;
  useEffect(() => { if (pt === null) return; const id = setTimeout(() => setPt(null), 3800); return () => clearTimeout(id); }, [pt]);
  showToast = x => setT({ t: x, k: Date.now() });
  showAsk = setA;
  useEffect(() => { if (!t) return; const id = setTimeout(() => setT(null), 3600); return () => clearTimeout(id); }, [t]);
  const end = (v: boolean) => { a?.res(v); setA(null); };
  return <>
    {pt !== null && createPortal(<button className="party" onClick={() => setPt(null)} aria-label="Закрыть поздравление">
      {Array.from({ length: 34 }, (_, i) => <i key={i} aria-hidden style={{ left: `${(i * 29.3) % 100}%`, background: ['#fff', '#8FB4FF', '#5B8CFF', '#FFB454'][i % 4], animationDelay: `${.5 + (i % 9) * .09}s`, rotate: `${i * 47}deg` }} />)}
      <span className="lift"><Ship size={104} /></span>
      <span className="stack center say" role="status"><b className="num" style={{ fontSize: 64, lineHeight: 1 }}>100%</b><span style={{ font: '700 21px/1.3 var(--head)' }}>День закрыт полностью</span><span className="mut">{pt}</span></span>
    </button>, document.body)}
    {t && createPortal(<div className="toast" role="status" key={t.k}>{t.t}</div>, document.body)}
    {a && <Sheet title={a.title} onClose={() => end(false)}>
      <p className="mut">{a.text}</p>
      <button className={`btn ${a.danger ? 'danger' : ''}`} onClick={() => end(true)}>{a.ok}</button>
      <button className="btn ghost" onClick={() => end(false)}>Отмена</button>
    </Sheet>}
  </>;
}
