import { useEffect, useState, useSyncExternalStore } from 'react';
import { Check, Minus, Pause, Play, Plus, TimerReset } from 'lucide-react';
import { actions, getSnap } from '../core/store.ts';
import { buzz } from '../platform/notify.ts';
import { celebrate } from '../screens/rows.tsx';
import { Full, toast } from './kit.tsx';

/** Таймер считает по часам, поэтому не сбивается, если свернуть или перезапустить приложение */
export interface Run { title: string; total: number; end?: number; left: number; date: string; kind: 'session' | 'habit'; id: string; rang?: boolean }
const KEY = 'forged-timer';
const read = (): Run | null => { try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return r && r.total > 0 && r.title ? r : null; } catch { return null; } };
let run = read(), open = false;
const subs = new Set<() => void>();
let snap = { run, open };
const set = (r: Run | null, o = open) => {
  run = r; open = o; snap = { run, open };
  try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* таймер останется только в памяти */ }
  subs.forEach(f => f());
};
const useRun = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => snap);
export const leftOf = (r: Run) => Math.max(0, r.end ? Math.round((r.end - Date.now()) / 1000) : r.left);
export const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
export const stopTimer = () => set(null, false);

let audio: AudioContext | null = null;
function beep() {
  if (!audio) return;
  const t = audio.currentTime;
  [0, .28, .56].forEach((d, i) => {
    const o = audio!.createOscillator(), g = audio!.createGain();
    o.frequency.value = [660, 880, 1175][i]; o.connect(g).connect(audio!.destination);
    g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(.35, t + d + .03); g.gain.exponentialRampToValueAtTime(.0001, t + d + .5);
    o.start(t + d); o.stop(t + d + .55);
  });
}
/** Звук на iPhone разрешён только после нажатия, поэтому готовим его при старте */
const unlock = () => { try { audio ??= new AudioContext(); audio.resume(); } catch { audio = null; } };

export function startTimer(x: Pick<Run, 'title' | 'date' | 'kind' | 'id'>, minutes: number) {
  unlock();
  if (run && run.id === x.id && run.date === x.date) { set(run, true); return; }
  set({ ...x, total: minutes * 60, left: minutes * 60, end: Date.now() + minutes * 60000 }, true);
}
const isDone = (r: Run) => { const d = getSnap().state.days[r.date]; return !!(r.kind === 'habit' ? d?.habits[r.id] : d?.sessions[r.id]); };

export function TimerHost() {
  const { run: r, open: o } = useRun();
  const [, tick] = useState(0);
  const going = !!r?.end;
  useEffect(() => {
    if (!going) return;
    const f = () => { tick(x => x + 1); if (run?.end && !run.rang && leftOf(run) === 0) { set({ ...run, end: undefined, left: 0, rang: true }); beep(); buzz(true); toast(`Время вышло: ${run.title}`); } };
    f(); const t = setInterval(f, 500);
    return () => clearInterval(t);
  }, [going]);
  // Пока таймер открыт, экран не гаснет
  useEffect(() => {
    if (!o || !going) return;
    let lock: { release: () => Promise<void> } | null = null, off = false;
    const get = () => { if (document.visibilityState === 'visible') (navigator as any).wakeLock?.request('screen').then((l: any) => { if (off) l.release(); else lock = l; }).catch(() => {}); };
    get(); document.addEventListener('visibilitychange', get);
    return () => { off = true; document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}); };
  }, [o, going]);
  if (!r) return null;
  const left = leftOf(r), k = 1 - left / r.total, R = 128, C = 2 * Math.PI * R;
  if (!o) return <button className="pill tap" onClick={() => set(r, true)} aria-label={`Открыть таймер: ${r.title}`}><span className="grow break">{r.title}</span><b className="num">{clock(left)}</b></button>;
  const add = (m: number) => { const n = Math.max(60, left + m * 60); set({ ...r, rang: false, total: Math.max(60, r.total + m * 60), left: n, end: r.end ? Date.now() + n * 1000 : undefined }); };
  const finish = () => {
    const all = getSnap().state.schedule;
    // План могли пересобрать, пока шёл таймер: тогда ищем то же занятие по названию
    const id = r.kind === 'habit' || all.some(x => x.id === r.id) ? r.id : all.find(x => x.title === r.title)?.id;
    if (!id) { set(null, false); toast('Этого занятия больше нет в плане'); return; }
    if (!isDone({ ...r, id })) celebrate(r.date, () => (r.kind === 'habit' ? actions.toggleHabit : actions.toggleSession)(id, r.date));
    set(null, false); toast('Отлично! Отмечено в плане дня');
  };
  return <Full title="Таймер" onClose={() => set(r, false)}>
    <h1 className="center break">{r.title}</h1>
    <div style={{ position: 'relative', width: 'min(74vw, 300px)', margin: '6px auto', aspectRatio: '1' }}>
      <svg viewBox="0 0 280 280" style={{ width: '100%', rotate: '-90deg', display: 'block' }} aria-hidden>
        <circle cx="140" cy="140" r={R} fill="none" stroke="rgba(132,166,255,.16)" strokeWidth="14" />
        {k > 0 && <circle cx="140" cy="140" r={R} fill="none" stroke="#5B8CFF" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${C * k} ${C}`} style={{ transition: 'stroke-dasharray .5s linear' }} />}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center' }}><div className="num" role="timer" style={{ fontSize: left >= 3600 ? 40 : 52, lineHeight: 1.1 }}>{clock(left)}</div><p className="mut sm">{left === 0 ? 'время вышло' : r.end ? 'идёт' : 'пауза'}</p></div>
    </div>
    <div className="row" style={{ justifyContent: 'center' }}>
      <button className="ib" aria-label="Убавить 5 минут" disabled={left <= 60} onClick={() => add(-5)}><Minus size={21} /></button>
      <button className="btn" style={{ width: 170 }} onClick={() => { unlock(); if (left === 0) set({ ...r, rang: false, left: r.total, end: Date.now() + r.total * 1000 }); else set(r.end ? { ...r, end: undefined, left } : { ...r, end: Date.now() + left * 1000 }); }}>{left === 0 ? <><TimerReset size={20} />Ещё раз</> : r.end ? <><Pause size={20} />Пауза</> : <><Play size={20} />Дальше</>}</button>
      <button className="ib" aria-label="Добавить 5 минут" onClick={() => add(5)}><Plus size={21} /></button>
    </div>
    <button className="btn white" onClick={finish}><Check size={20} />Готово, отметить</button>
    <button className="btn ghost" onClick={stopTimer}>Остановить без отметки</button>
    <p className="dim xs center">Можно вернуться в приложение, время продолжит идти. Звук прозвучит, если FORGED открыт на экране.</p>
  </Full>;
}
