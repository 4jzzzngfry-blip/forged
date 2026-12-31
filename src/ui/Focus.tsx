import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { coach, dayOf, setCoach, setDay, watchCoach } from '../core/coach.ts';
import { getSnap } from '../core/store.ts';
import { buzz } from '../platform/notify.ts';
import { ask, toast, useBack } from './kit.tsx';
import { clock } from './Timer.tsx';

/** Фокус без телефона: время идёт по часам, уход из приложения виден. Блокировку экрана от другого приложения
 *  браузер не отличает, поэтому после возвращения спрашиваем */
export const startFocus = (min: number) => setCoach(c => c.run ? c : { ...c, run: { start: Date.now(), total: min * 60, away: 0, breaks: 0 } });
export function Focus() { const r = useSyncExternalStore(watchCoach, coach).run; return r ? <Screen /> : null; }
function Screen() {
  const r = coach().run!, [, tick] = useState(0), hid = useRef(r.left ?? 0), [back, setBack] = useState(0), over = useRef(false);
  const passed = Math.max(0, Math.round((Date.now() - r.start) / 1000) - r.away), left = Math.max(0, r.total - passed);
  const patch = (p: Partial<typeof r>) => setCoach(c => c.run ? { ...c, run: { ...c.run, ...p } } : c);
  const end = (sec: number) => { if (over.current) return; over.current = true; const { today } = getSnap(), m = Math.floor(sec / 60), d = dayOf(coach(), today), b = coach().run?.breaks ?? 0; if (m) setDay(today, { focus: (d.focus ?? 0) + m, breaks: (d.breaks ?? 0) + b }); setCoach(c => ({ ...c, run: null })); toast(m ? `${m} мин без телефона${b ? `, отвлечений: ${b}` : ', без отвлечений'}` : 'Фокус остановлен'); };
  const stop = async () => { if (passed < 60 || await ask('Закончить раньше?', `Прошло ${Math.floor(passed / 60)} мин. Я их запишу.`, 'Закончить')) end(passed); };
  useBack(stop);
  useEffect(() => { if (hid.current) { setBack(Math.round((Date.now() - hid.current) / 1000)); hid.current = 0; } const t = setInterval(() => tick(x => x + 1), 500); return () => clearInterval(t); }, []);
  useEffect(() => { const f = () => { if (document.visibilityState === 'hidden') { hid.current = Date.now(); patch({ left: hid.current }); } else if (hid.current) { const s = Math.round((Date.now() - hid.current) / 1000); hid.current = 0; patch({ left: undefined }); if (s >= 8) setBack(x => x + s); } }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => { let l: any, off = false; const get = () => { if (document.visibilityState === 'visible') (navigator as any).wakeLock?.request('screen').then((x: any) => { if (off) x.release(); else l = x; }).catch(() => {}); }; get(); document.addEventListener('visibilitychange', get); return () => { off = true; document.removeEventListener('visibilitychange', get); l?.release().catch(() => {}); }; }, []);
  useEffect(() => { if (!left && !back) { buzz(true); end(r.total); } });
  const R = 128, C = 2 * Math.PI * R;
  return createPortal(<div className="full focus" role="dialog" aria-modal aria-label="Фокус"><button className="ib" aria-label="Закончить фокус" onClick={stop}><X size={20} /></button>
    {back ? <div className="stack center" style={{ gap: 14 }}><h1>Тебя не было {back < 60 ? `${back} с` : `${Math.round(back / 60)} мин`}</h1><p className="mut">Отвечай честно, это нужно только тебе.</p><button className="btn" onClick={() => { patch({ left: undefined }); setBack(0); }}>Телефон просто лежал</button><button className="btn ghost" onClick={() => { patch({ away: r.away + back, breaks: r.breaks + 1, left: undefined }); setBack(0); toast('Честно. Это время не считаю, продолжаем'); }}>Экран меня отвлёк</button></div>
      : <><h2>Телефон лежит, дело идёт</h2><div className="dial3"><svg viewBox="0 0 280 280" aria-hidden><circle cx="140" cy="140" r={R} fill="none" stroke="rgba(132,166,255,.16)" strokeWidth="12" /><circle cx="140" cy="140" r={R} fill="none" stroke="#5B8CFF" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${C * left / r.total} ${C}`} transform="rotate(-90 140 140)" /></svg><b className="num" role="timer">{clock(left)}</b></div>
        <p className="mut sm">Положи телефон экраном вниз. Не закрывай FORGED: уход в другое приложение я замечу.{r.breaks > 0 && ` Отвлечений: ${r.breaks}.`}</p></>}
  </div>, document.body);
}
