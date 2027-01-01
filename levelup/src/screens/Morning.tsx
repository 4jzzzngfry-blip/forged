import { useEffect, useRef, useState } from 'react';
import { today } from '../core/dates.ts';
import { mark } from '../core/actions.ts';
import { day, habitsOn, mine, patch, settings } from '../core/store.ts';
import type { Habit } from '../core/types.ts';
import { Bar, Btn, Check, IB, Ic, Icon, Note, Page, Ring, Row, Toggle, go, toast } from '../ui/kit.tsx';

/** Обратный отсчёт от времени окончания: не сбивается, если экран погас */
export function useTimer(sec: number, onEnd: () => void, run0 = false) {
  const [end, setEnd] = useState<number | undefined>(run0 ? Date.now() + sec * 1000 : undefined), [left, setLeft] = useState(sec), fn = useRef(onEnd); fn.current = onEnd;
  useEffect(() => { if (!end) return; const f = () => { const l = Math.max(0, Math.ceil((end - Date.now()) / 1000)); setLeft(l); if (!l) { setEnd(undefined); beep(); fn.current(); } }; f(); const i = setInterval(f, 250); document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f); }; }, [end]);
  return { left, on: !!end, start: () => setEnd(Date.now() + (left || sec) * 1000), pause: () => setEnd(undefined), reset: (s = sec, go = false) => { setLeft(s); setEnd(go && s ? Date.now() + s * 1000 : undefined); } };
}
let ac: AudioContext | undefined;
export const arm = () => { try { ac ??= new AudioContext(); ac.resume(); } catch { /* без звука */ } };
export function beep() { navigator.vibrate?.([120, 60, 120]); if (!ac) return; [0, .22].forEach(t => { const o = ac!.createOscillator(), g = ac!.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.18, ac!.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ac!.currentTime + t + .18); o.connect(g).connect(ac!.destination); o.start(ac!.currentTime + t); o.stop(ac!.currentTime + t + .2); }); }
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export function useAwake(on: boolean) { useEffect(() => { if (!on || !('wakeLock' in navigator)) return; let w: WakeLockSentinel | undefined, off = false; const f = () => document.visibilityState === 'visible' && navigator.wakeLock.request('screen').then(x => { if (off) x.release(); else w = x; }).catch(() => {}); f(); document.addEventListener('visibilitychange', f); return () => { off = true; document.removeEventListener('visibilitychange', f); w?.release().catch(() => {}); }; }, [on]); }

const WARM = [['Плечи', 'Круги плечами назад и вперёд'], ['Шея', 'Мягкие наклоны вправо и влево, без кругов'], ['Спина', 'Потянись вверх, затем наклонись вперёд'], ['Таз', 'Плавные круги в обе стороны'], ['Колени', 'Десять неглубоких приседаний'], ['Дыхание', 'Глубокий вдох, медленный выдох']];
function Step({ h, next, stop, i, n }: { h: Habit; next: (ok: boolean) => void; stop: () => void; i: number; n: number }) {
  const warm = h.key === 'warmup', len = (h.minutes ?? 1) * 60, t = useTimer(len, () => toast(`${h.title}: время вышло`)), at = warm ? Math.min(WARM.length - 1, Math.floor((len - t.left) / (len / WARM.length))) : 0, timed = ['warmup', 'wash', 'shower'].includes(h.key ?? '') || (h.minutes ?? 0) >= 2;
  return <div className="full" role="dialog" aria-modal aria-label="Утренняя программа"><div className="head"><div style={{ flex: 1 }}><Bar v={i / n * 100} color="orange" /></div><span className="mut sm num">{i + 1} из {n}</span><IB n="x" label="Закрыть" onClick={stop} /></div>
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 18, textAlign: 'center', padding: '20px 0' }} key={h.id}>
      {timed ? <Ring v={(1 - t.left / len) * 100} size={220} w={14} color="var(--orange)"><span className="clock" style={{ fontSize: 52 }}>{mmss(t.left)}</span></Ring> : <span style={{ color: 'var(--orange)' }}><Icon n={h.icon} s={96} /></span>}
      <h1 style={{ fontSize: 30, lineHeight: 1.15 }}>{h.title}</h1>{warm && t.on ? <p style={{ fontSize: 19 }}><b>{WARM[at][0]}.</b> {WARM[at][1]}</p> : <p className="mut">{h.note}</p>}
      {timed && <Btn kind="sec2" icon={t.on ? 'pause' : 'play'} onClick={() => { arm(); if (t.on) t.pause(); else t.start(); }}>{t.on ? 'Пауза' : t.left < len ? 'Продолжить' : 'Запустить таймер'}</Btn>}
      {(h.key === 'smoothie' || h.key === 'breakfast') && <Btn kind="soft" icon="utensils" onClick={() => { stop(); go(h.key === 'smoothie' ? 'food/smoothie' : 'food/breakfast'); }}>Рецепты и нужные продукты</Btn>}</div>
    <div className="btns"><Btn kind="sec2" onClick={() => next(false)}>Пропустить</Btn><Btn icon="check" onClick={() => next(true)}>Готово</Btn></div></div>;
}
export function Morning() {
  const u = settings().active, d = today(), x = day(u, d), list = habitsOn(u, d).filter(h => h.group === 'morning'), ok = list.filter(h => x.done[h.id] && !h.optional).length, total = list.filter(h => !h.optional).length, [run, setRun] = useState<{ ids: string[]; i: number }>(), cold = mine('habits', u).find(h => h.key === 'cold'), ready = list.length > 0;
  useAwake(!!run); const cur = run && list.find(h => h.id === run.ids[run.i]);
  const next = (good: boolean) => { if (!run || !cur) return; if (good && !x.done[cur.id]) mark(u, d, { kind: 'habit', id: cur.id, done: false }); if (run.i + 1 >= run.ids.length) { setRun(undefined); toast('Утро завершено. Хорошего дня'); } else setRun({ ...run, i: run.i + 1 }); };
  return <Page title="Утро" up="more" act={<IB n="edit" label="Изменить привычки утра" onClick={() => go('habits/group/morning')} />}>
    <section className={`hero ${u}`}><div className="tx"><p>Утренняя программа</p><h2>{ok === total && total ? 'Утро выполнено' : `${ok} из ${total} шагов`}</h2><p style={{ marginTop: 6 }}>Около {list.reduce((n, h) => n + (h.minutes ?? 0), 0)} минут</p></div><Ring v={total ? ok / total * 100 : 0} size={92} color="#fff" track="#ffffff38"><Icon n="sunrise" s={30} /></Ring></section>
    {ready ? <Btn icon="play" onClick={() => { arm(); const ids = list.filter(h => !x.done[h.id]).map(h => h.id); setRun({ ids: ids.length ? ids : list.map(h => h.id), i: 0 }); }}>{ok && ok < total ? 'Продолжить утро' : 'Пройти по шагам'}</Btn> : <Note>Утренние привычки начнут действовать с первого дня программы. Добавить свои можно кнопкой с карандашом.</Note>}
    <section className="card list">{list.map(h => <div className={`row ${x.done[h.id] ? 'done' : ''}`} key={h.id}><Ic n={h.icon} color="orange" /><button className="tx" onClick={() => go(h.key === 'smoothie' ? 'food/smoothie' : h.key === 'breakfast' ? 'food/breakfast' : `habits/${h.id}`)}><b>{h.title}</b><small>{h.time}{h.optional ? ' · по желанию' : ''}{h.note ? ` · ${h.note}` : ''}</small></button><Check on={!!x.done[h.id]} label={h.title} onClick={() => mark(u, d, { kind: 'habit', id: h.id, done: !!x.done[h.id] })} /></div>)}</section>
    {cold && <section className="card list"><Row icon="snow" color="teal" title="Прохладный душ в конце" sub="Необязательно. На процент дня не влияет" right={<Toggle on={cold.on} label="Прохладный душ" onClick={() => patch('habits', cold.id, { on: !cold.on })} />} /></section>}
    {cur && <Step key={cur.id} h={cur} i={run!.i} n={run!.ids.length} next={next} stop={() => setRun(undefined)} />}</Page>;
}
