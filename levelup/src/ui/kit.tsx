import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as L from 'lucide-react';

// ── значки ──
const I: Record<string, L.LucideIcon> = { sun: L.Sun, moon: L.Moon, droplet: L.Droplet, activity: L.Activity, sparkles: L.Sparkles, shower: L.ShowerHead, snow: L.Snowflake, egg: L.EggFried, cup: L.CupSoda, book: L.BookOpen, languages: L.Languages, trees: L.Trees, pen: L.PenLine, home: L.House, list: L.ListChecks, wallet: L.Wallet, wind: L.Wind, apple: L.Apple, phone: L.Smartphone, zap: L.Zap, coffee: L.Coffee, gamepad: L.Gamepad2, shield: L.ShieldCheck, users: L.Users, utensils: L.Utensils, heart: L.Heart, stretch: L.PersonStanding, bed: L.Bed, star: L.Star, dumbbell: L.Dumbbell, trophy: L.Trophy, leaf: L.Leaf, calendar: L.Calendar, flag: L.Flag, target: L.Target, pill: L.Pill, plus: L.Plus, minus: L.Minus, check: L.Check, x: L.X, back: L.ChevronLeft, next: L.ChevronRight, grid: L.LayoutGrid, chart: L.ChartColumn, settings: L.Settings, trash: L.Trash2, edit: L.Pencil, play: L.Play, pause: L.Pause, clock: L.Clock, flame: L.Flame, smile: L.Smile, info: L.Info, download: L.Download, upload: L.Upload, share: L.Share2, cart: L.ShoppingCart, camera: L.Camera, image: L.Image, search: L.Search, bell: L.Bell, repeat: L.Repeat, skip: L.SkipForward, brain: L.Brain, piggy: L.PiggyBank, map: L.Map, sunrise: L.Sunrise, swap: L.ArrowLeftRight, laugh: L.Laugh, meh: L.Meh, frown: L.Frown, angry: L.Annoyed, music: L.Music, bat0: L.BatteryWarning, bat1: L.BatteryLow, bat2: L.BatteryMedium, bat3: L.BatteryFull, bat4: L.BatteryCharging, save: L.Save, rest: L.Armchair, undo: L.RotateCcw, volume: L.Volume2, briefcase: L.Briefcase, road: L.Route, wand: L.WandSparkles, chip: L.Cpu, footprints: L.Footprints, send: L.ArrowUp, hand: L.Hand };
export const ICONS = ['star', 'sun', 'moon', 'droplet', 'activity', 'dumbbell', 'heart', 'stretch', 'trees', 'book', 'languages', 'pen', 'brain', 'sparkles', 'apple', 'coffee', 'utensils', 'home', 'bed', 'wallet', 'phone', 'gamepad', 'shield', 'wind', 'music', 'users', 'flag', 'clock'];
export const Icon = ({ n, s = 20 }: { n: string; s?: number }) => { const C = I[n] ?? L.Star; return <C size={s} strokeWidth={2.1} aria-hidden />; };
export const c = (x: string) => ({ '--c': `var(--${x})` }) as CSSProperties;
export const Ic = ({ n, color = 'blue' }: { n: string; color?: string }) => <span className="ic" style={c(color)}><Icon n={n} /></span>;

// ── маршруты ──
const hash = () => location.hash.replace(/^#\/?/, '');
export const useRoute = () => decodeURIComponent(useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, hash)).split('/');
export const go = (p: string, replace = false) => { if (replace) { history.replaceState(null, '', `#/${p}`); dispatchEvent(new HashChangeEvent('hashchange')); } else location.hash = `#/${p}`; };
/** Переключатель, который хранит выбор в адресе: кнопка «Назад» и ссылки работают */
const depth = { n: 0 }; addEventListener('hashchange', () => depth.n++);
export const back = (to = '') => { if (depth.n > 0) { depth.n -= 2; history.back(); } else go(to, true); };

// ── разметка ──
export function Page({ title, sub, up, act, children }: { title: string; sub?: string; up?: string; act?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · LEVEL UP 365`; }, [title]);
  return <div className="page"><header className={`head ${up !== undefined ? 'sub' : ''}`}>{up !== undefined && <button className="ib" aria-label="Назад" onClick={() => back(up)}><Icon n="back" s={24} /></button>}<div style={{ flex: 1, minWidth: 0 }}><h1>{title}</h1>{sub && <p className="mut sm">{sub}</p>}</div>{act}</header>{children}</div>;
}
export const Card = ({ title, icon, color, act, children, list }: { title?: string; icon?: string; color?: string; act?: ReactNode; children: ReactNode; list?: boolean }) => (
  <section className={`card ${list ? 'list' : ''}`}>{title && <div className="ct" style={list ? { padding: '12px 16px 0', marginBottom: 4 } : undefined}>{icon && <span style={{ color: `var(--${color ?? 'accent'})`, flex: 'none', display: 'grid' }}><Icon n={icon} /></span>}<h2>{title}</h2>{act}</div>}{children}</section>);
export const Row = ({ icon, color, title, sub, right, onClick, done }: { icon?: string; color?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; done?: boolean }) => {
  const body = <><b>{title}</b>{sub && <small>{sub}</small>}</>;
  return <div className={`row ${done ? 'done' : ''}`}>{icon && <Ic n={icon} color={color} />}{onClick ? <button className="tx" onClick={onClick}>{body}</button> : <div className="tx">{body}</div>}{right ?? (onClick && <span className="chev"><Icon n="next" /></span>)}</div>;
};
export const Check = ({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) => <button className="ck" role="checkbox" aria-checked={on} aria-label={label} onClick={() => { navigator.vibrate?.(8); onClick(); }}><i><L.Check size={18} strokeWidth={3.2} /></i></button>;
export const Toggle = ({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) => <button className="tg" role="switch" aria-checked={on} aria-label={label} onClick={onClick} />;
export const Btn = ({ children, icon, kind = '', onClick, disabled, type = 'button' }: { children: ReactNode; icon?: string; kind?: string; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit' }) => <button type={type} className={`btn ${kind}`} onClick={onClick} disabled={disabled}>{icon && <Icon n={icon} />}{children}</button>;
export const IB = ({ n, label, onClick, flat, off }: { n: string; label: string; onClick: () => void; flat?: boolean; off?: boolean }) => <button className={`ib ${flat ? 'flat' : ''}`} aria-label={label} onClick={onClick} disabled={off}><Icon n={n} s={22} /></button>;
export function Seg<T extends string>({ v, set, opts, label }: { v: T; set: (v: T) => void; opts: readonly (readonly [T, string])[]; label: string }) {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = r.current?.querySelector<HTMLElement>('[aria-pressed=true]'); if (b && r.current) r.current.scrollTo({ left: b.offsetLeft - r.current.offsetLeft - 60 }); }, [v]);
  return <div className="seg" role="group" aria-label={label} ref={r}>{opts.map(([k, t]) => <button key={k} aria-pressed={k === v} onClick={() => set(k)}>{t}</button>)}</div>;
}
export const Chip = ({ on, onClick, children, icon }: { on: boolean; onClick: () => void; children: ReactNode; icon?: string }) => <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{icon && <Icon n={icon} s={18} />}{children}</button>;
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="fld"><span>{label}</span>{children}</label>;
export const Empty = ({ icon, children, act }: { icon: string; children: ReactNode; act?: ReactNode }) => <div className="empty"><Icon n={icon} s={34} /><div>{children}</div>{act}</div>;
export const Note = ({ children, icon = 'info' }: { children: ReactNode; icon?: string }) => <div className="note"><Icon n={icon} /><div>{children}</div></div>;
export const Stat = ({ icon, label, v, unit, color }: { icon: string; label: string; v: ReactNode; unit?: string; color?: string }) => <div className="stat" style={color ? c(color) : undefined}><span className="l"><Icon n={icon} s={16} />{label}</span><span className="v num">{v}{unit && <small> {unit}</small>}</span></div>;
export const Bar = ({ v, color }: { v: number; color?: string }) => <div className="bar" style={color ? c(color) : undefined}><i style={{ width: `${Math.max(0, Math.min(100, v))}%` }} /></div>;
export function Ring({ v, size = 96, w = 10, color = 'var(--accent)', track = 'var(--fill)', children }: { v: number; size?: number; w?: number; color?: string; track?: string; children?: ReactNode }) {
  const r = (size - w) / 2, l = 2 * Math.PI * r;
  return <div className="ring" style={{ width: size, height: size }}><svg width={size} height={size} role="img" aria-label={`${Math.round(v)}%`}><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={w} /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={l} strokeDashoffset={l * (1 - Math.min(100, Math.max(0, v)) / 100)} opacity={v > 0 ? 1 : 0} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg><div>{children}</div></div>;
}
export const Days = ({ v, set }: { v: number[]; set: (d: number[]) => void }) => <div className="chips">{['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((t, i) => <Chip key={t} on={v.includes(i)} onClick={() => set(v.includes(i) ? v.filter(x => x !== i) : [...v, i].sort())}>{t}</Chip>)}</div>;
const FACE = { mood: [['angry', 'Тяжело'], ['frown', 'Так себе'], ['meh', 'Нормально'], ['smile', 'Хорошо'], ['laugh', 'Отлично']], energy: [['bat0', 'Пусто'], ['bat1', 'Мало'], ['bat2', 'Средне'], ['bat3', 'Много'], ['bat4', 'Максимум']] } as const;
export const faceName = (k: 'mood' | 'energy', v?: number) => (v ? FACE[k][Math.round(v) - 1]?.[1] : undefined) ?? 'Нет данных';
export const Faces = ({ k, v, set }: { k: 'mood' | 'energy'; v?: number; set: (n: number) => void }) => <div className="face" role="group" aria-label={k === 'mood' ? 'Самочувствие' : 'Энергия'}>{FACE[k].map(([n, t], i) => <button key={n} type="button" aria-pressed={v === i + 1} onClick={() => set(i + 1)}><Icon n={n} s={24} />{t}</button>)}</div>;

// ── окна ──
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null), fn = useRef(close); fn.current = close;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null, k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); fn.current(); }
      if (e.key === 'Tab' && r.current) { const f = [...r.current.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href]')].filter(x => !x.hasAttribute('disabled')); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === r.current)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    };
    r.current?.focus(); document.body.style.overflow = 'hidden'; const el = r.current; el?.addEventListener('keydown', k);
    return () => { document.body.style.overflow = ''; el?.removeEventListener('keydown', k); prev?.focus?.(); };
  }, []);
  return createPortal(<div className="ov" onClick={e => e.target === e.currentTarget && close()}><div className="sheet" role="dialog" aria-modal aria-label={title} tabIndex={-1} ref={r} style={{ outline: 'none' }}><div className="sh"><h2>{title}</h2><IB n="x" label="Закрыть" onClick={close} /></div><div className="form">{children}</div></div></div>, document.body);
}
let push = (_: { t: string; undo?: () => void } | undefined) => {}, pushAsk = (_: Ask | undefined) => {};
interface Ask { t: string; d?: string; ok: string; red?: boolean; res: (v: boolean) => void }
export const toast = (t: string, undo?: () => void) => push({ t, undo });
/** Подтверждение своим окном: системное блокирует приложение */
export const ask = (t: string, ok: string, d?: string, red = true) => new Promise<boolean>(res => pushAsk({ t, d, ok, red, res }));
export function Toasts() {
  const [m, set] = useState<{ t: string; undo?: () => void }>(), [q, setQ] = useState<Ask>();
  useEffect(() => { push = set; pushAsk = setQ; }, []);
  useEffect(() => { if (!m) return; const id = setTimeout(() => set(undefined), m.undo ? 6000 : 3000); return () => clearTimeout(id); }, [m]);
  const end = (v: boolean) => { q?.res(v); setQ(undefined); };
  return <>{q && <Sheet title={q.t} close={() => end(false)}>{q.d && <p className="mut">{q.d}</p>}<div className="btns"><Btn kind="sec2" onClick={() => end(false)}>Отмена</Btn><Btn kind={q.red ? 'red' : ''} onClick={() => end(true)}>{q.ok}</Btn></div></Sheet>}{createPortal(<div aria-live="polite">{m && <div className="toast" key={m.t}><span>{m.t}</span>{m.undo && <button onClick={() => { m.undo!(); set(undefined); }}>Вернуть</button>}</div>}</div>, document.body)}</>;
}
/** Поле «добавить»: Enter или кнопка */
export function Adder({ ph, add, label }: { ph: string; add: (t: string) => void; label: string }) {
  const [t, set] = useState(''), ok = () => { if (t.trim()) { add(t.trim()); set(''); } };
  return <form className="add" onSubmit={e => { e.preventDefault(); ok(); }}><input value={t} onChange={e => set(e.target.value)} placeholder={ph} aria-label={label} maxLength={90} enterKeyHint="done" /><button className="btn soft" aria-label={`Добавить: ${label.toLowerCase()}`} type="submit" disabled={!t.trim()} style={{ padding: '0 16px' }}><Icon n="plus" /></button></form>;
}
export const money = (n: number, cur: string) => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n)} ${cur}`;
export const num = (s: string) => { const n = parseFloat(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
