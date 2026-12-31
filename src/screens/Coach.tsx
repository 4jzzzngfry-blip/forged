import { useEffect, useState, useSyncExternalStore } from 'react';
import { Activity, Check, ChevronRight, Hourglass, MoonStar, ScanLine, Smartphone, Target } from 'lucide-react';
import { actions, dayStat, dayStreak, getSnap, itemsFor, tick, useApp } from '../core/store.ts';
import { addDays, dayNumber, daysWord, duration, fmtFull, fromMin, toMin, weekday, WD } from '../core/dates.ts';
import { advise, load, minutes, type Tip } from '../core/advise.ts';
import { coach, dayOf, dayPoints, refreshCoach, scanScore, setCoach, setDay, watchCoach, type Feel, type Zone } from '../core/coach.ts';
import { Bar, Ring, Sheet, toast } from '../ui/kit.tsx';
import { Focus, startFocus } from '../ui/Focus.tsx';
import { startTimer } from '../ui/Timer.tsx';
import { celebrate } from './rows.tsx';
import { native } from '../platform/backup.ts';

export const useCoach = () => useSyncExternalStore(watchCoach, coach);
/** Часть с камерой обновляется отдельно. Без этого после обновления один раз открылась бы старая версия */
export async function freshCamera(slow?: () => void) {
  try {
    const r = await navigator.serviceWorker?.getRegistration('./arena/'); if (!r?.scope.endsWith('/arena/')) return;
    await Promise.race([r.update(), new Promise(f => setTimeout(f, 4000))]); const w = r.installing ?? r.waiting; if (!w) return; slow?.();
    await new Promise<void>(f => { const t = setTimeout(f, 60000), g = () => { if (w.state === 'activated' || w.state === 'redundant') { clearTimeout(t); f(); } }; w.addEventListener('statechange', g); g(); });
  } catch { /* нет сети: работаем с тем, что есть */ }
}
/** Камера живёт рядом: без интернета открываем, только если она уже загружена */
export async function openCamera(where: 'train' | 'scan' | 'review' | 'body' | 'games' | 'menu') {
  const have = await caches?.keys().then(k => k.some(x => x.startsWith('arena-'))).catch(() => false);
  if (have && navigator.onLine) await freshCamera(() => toast('Обновляю камеру, это до минуты'));
  if (navigator.onLine || have) location.href = `./arena/#${where}`; else toast('Для первого запуска камеры нужен интернет');
}
/** Тренировку с тренером засчитываем в план, если она заменила занятие по расписанию */
export function settle() {
  refreshCoach(); const { state: s, today } = getSnap(), c = coach(), fresh = c.work.filter(w => !w.seen); if (!fresh.length) return;
  setCoach(x => ({ ...x, work: x.work.map(w => ({ ...w, seen: true })) }));
  for (const w of fresh) if (w.item && w.at === today && itemsFor(s, today).some(x => x.id === w.item) && !getSnap().state.days[today]?.sessions[w.item]) actions.toggleSession(w.item, today);
  const last = fresh.at(-1)!; toast(`Записал: ${last.min} мин, техника ${last.tech}%`);
}
const POSE: Record<Tip['kind'], string> = { feel: 'hi', live: 'guard', busy: 'point', soon: 'point', scan: 'hi', train: 'guard', task: 'point', habit: 'point', screen: 'point', sleep: 'calm', focus: 'calm', review: 'guard', done: 'win', rest: 'calm' };

export function Coach({ openDay }: { openDay: () => void }) {
  const { state: s, today } = useApp(), c = useCoach(), [, beat] = useState(0), [screen, setScreen] = useState(false), [why, setWhy] = useState(false);
  useEffect(() => { if (navigator.onLine) freshCamera(); settle(); const f = () => { if (document.visibilityState === 'visible') { tick(); settle(); beat(x => x + 1); } }, t = setInterval(f, 20000); document.addEventListener('visibilitychange', f); addEventListener('pageshow', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); removeEventListener('pageshow', f); }; }, []);
  const d = new Date(), now = d.getHours() * 60 + d.getMinutes(), day = dayOf(c, today), tips = advise(s, c, today, now).filter(t => !native || !['scan', 'train', 'review'].includes(t.kind)), tip = tips[0];
  const own = itemsFor(s, today).filter(x => x.category === 'workout' && s.days[today]?.sessions[x.id]).length, p = dayPoints(c, today, dayStat(s, today).pct, own), score = Math.min(100, p.move + p.focus + p.screen + p.plan);
  const name = String(s.meta.answers.name ?? '').trim(), h = d.getHours(), hi = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер', n = dayNumber(s.meta.startDate, today), streak = dayStreak(s, today).cur, work = c.work.filter(w => w.at === today), last = c.scans.at(-1);
  const skip = () => { setDay(today, { skip: [...(day.skip ?? []), tip.key] }); };
  const go = (t: Tip) => {
    if (t.kind === 'scan') return openCamera('scan'); if (t.kind === 'review') return openCamera('review');
    if (t.kind === 'train') { setCoach(x => ({ ...x, ask: { mode: t.mode!, min: t.min!, pain: day.feel?.pain, item: t.item?.id, name: t.item?.title } })); return openCamera('train'); }
    if (t.kind === 'live') { const end = toMin(t.item!.start) + t.item!.duration; return startTimer({ title: t.item!.title, date: today, kind: 'session', id: t.item!.id }, Math.max(5, end - now)); }
    if (t.kind === 'busy') return startFocus(Math.max(5, Math.min(90, toMin(t.item!.start) + t.item!.duration - now))); if (t.kind === 'focus') return startFocus(25);
    if (t.kind === 'task') return celebrate(today, () => actions.toggleTask(t.ref!, today)); if (t.kind === 'habit') return celebrate(today, () => actions.toggleHabit(t.ref!, today));
    if (t.kind === 'screen') return setScreen(true); if (t.kind === 'sleep') toast('Спокойной ночи. Утром продолжим'); skip();
  };
  return <main className="page coach">
    <header className="row between"><div className="grow"><p className="mut sm">{fmtFull(today).replace(/^./, x => x.toUpperCase())}</p><h1 className="break">{hi}{name && `, ${name}`}</h1></div>
      <button onClick={() => setWhy(true)} aria-label={`Форма дня ${score} из 100. Подробнее`} className="tap"><Ring v={score} size={62}><b className="num" style={{ fontSize: 17 }}>{score}</b></Ring></button></header>
    <section className="card hero say3" aria-label="Тренер">
      <img key={tip.kind} src={`./coach-${POSE[tip.kind]}.webp`} alt="" width="340" height="385" /><div className="bubble stack" key={tip.key} aria-live="polite">
        <h2 className="break">{tip.title}</h2><p className="sm break">{tip.text}</p></div>
      <div className="act">{tip.kind === 'feel' ? <FeelPick today={today} /> : tip.kind !== 'done' ? <><button className="btn white" onClick={() => go(tip)}>{tip.btn}</button>{tips.length > 1 && <button className="btn clear" onClick={skip}>Другое</button>}</> : <><button className="btn white" onClick={openDay}>Открыть мой день</button>{!!day.skip?.length && <button className="btn clear" onClick={() => setDay(today, { skip: [] })}>Сначала</button>}</>}</div>
    </section>
    <div className="trio3">
      <button className="card tap" onClick={() => native ? openDay() : openCamera(work.length ? 'menu' : 'train')}><Activity size={20} /><b className="num">{work.reduce((x, w) => x + w.min, 0)}<small> мин</small></b><span>Движение</span></button>
      <button className="card tap" onClick={() => startFocus(25)}><Hourglass size={20} /><b className="num">{day.focus ?? 0}<small> мин</small></b><span>Без телефона</span></button>
      <button className={`card tap ${day.screen !== undefined && day.screen > c.limit ? 'over' : ''}`} onClick={() => setScreen(true)}><Smartphone size={20} /><b className="num">{day.screen === undefined ? '?' : hours(day.screen)}</b><span>Экран</span></button>
    </div>
    <Line now={now} openDay={openDay} />
    {!native && <section className="stack"><div className="duo"><button className="card row tap" onClick={() => openCamera(last ? 'body' : 'scan')}><span className="ico"><ScanLine size={21} /></span><span className="grow"><b>Скан тела</b><span className="tag">{last ? `Форма ${scanScore(last)} из 100` : 'Ещё не было'}</span></span></button><button className="card row tap" onClick={() => openCamera('review')}><span className="ico"><Target size={21} /></span><span className="grow"><b>Разбор</b><span className="tag">{c.reviews.length ? `Техника ${c.reviews.at(-1)!.score}%` : 'Проверь технику'}</span></span></button></div></section>}
    {screen && <Screen onClose={() => setScreen(false)} />}
    {why && <Sheet title={`Форма дня: ${score} из 100`} onClose={() => setWhy(false)}>
      {([['Движение', p.move, 35, 'Любая тренировка'], ['Без телефона', p.focus, 20, '45 минут фокуса'], ['Экран', p.screen, 20, `Не больше ${duration(c.limit)}`], ['План дня', p.plan, 25, 'Дела, привычки и занятия']] as const).map(([t, v, m, x]) => <div key={t} className="stack" style={{ gap: 6 }}><div className="row between"><b>{t}</b><span className="num sm">{v}/{m}</span></div><Bar v={v / m * 100} /><span className="dim sm">{x}</span></div>)}
      <p className="mut sm">{n < 1 ? `До старта программы ${daysWord(1 - n)}. Со мной можно заниматься уже сейчас.` : streak > 1 ? `${daysWord(streak)} подряд. Не обрывай серию.` : `День ${Math.min(365, n)} из 365.`}</p>
      {!native && <p className="mut sm">Нагрузка сегодня: {load(s, c, today).why.replace(/^./, x => x.toLowerCase())} {minutes(load(s, c, today).mode)} минут.</p>}
    </Sheet>}
    <Focus />
  </main>;
}
const hours = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

/** Самочувствие в три нажатия, без текста */
function FeelPick({ today }: { today: string }) {
  const [sleep, setSleep] = useState<Feel['sleep']>(), [energy, setEnergy] = useState<Feel['energy']>(), [where, setWhere] = useState(false);
  const row = <T extends 0 | 1 | 2>(t: string, v: T | undefined, set: (x: T) => void, a: string[]) => <div className="stack" style={{ gap: 6 }}><span className="sm">{t}</span><div className="tri">{a.map((x, i) => <button key={x} className={`chip ${v === i ? 'on' : ''}`} aria-pressed={v === i} onClick={() => set(i as T)}>{x}</button>)}</div></div>;
  const save = (pain?: Zone) => setDay(today, { feel: { sleep: sleep!, energy: energy!, pain } });
  if (sleep !== undefined && energy !== undefined) return <div className="stack" style={{ gridColumn: '1 / -1' }}><span className="sm">{where ? 'Где болит?' : 'Что-нибудь болит?'}</span>{where ? <><div className="wrap">{([['knee', 'Колено'], ['back', 'Спина'], ['shoulder', 'Плечо'], ['wrist', 'Запястье'], ['other', 'Другое']] as [Zone, string][]).map(([z, t]) => <button key={z} className="chip" onClick={() => save(z)}>{t}</button>)}</div><p className="xs">Обойду это место. Если боль сильная или не проходит, скажи взрослым и покажись врачу.</p></> : <div className="tri two"><button className="chip" onClick={() => save()}>Нет, всё в порядке</button><button className="chip" onClick={() => setWhere(true)}>Да</button></div>}</div>;
  return <div className="stack" style={{ gridColumn: '1 / -1' }}>{row('Сон', sleep, setSleep, ['Плохо', 'Так себе', 'Отлично'])}{row('Силы', energy, setEnergy, ['Мало', 'Нормально', 'Много'])}</div>;
}

/** Ближайшие дела и граница экрана перед сном: день с одного взгляда */
function Line({ now, openDay }: { now: number; openDay: () => void }) {
  const { state: s, today } = useApp(), done = s.days[today]?.sessions ?? {}, bed = toMin(s.plan?.params.bed ?? '23:00'), late = bed < 300 ? bed + 1440 : bed;
  const all = [...itemsFor(s, today).filter(x => x.category !== 'reminder').map(x => ({ id: x.id, at: toMin(x.start), end: toMin(x.start) + x.duration, t: x.title, c: x.category as string, ok: !!done[x.id] })), { id: 'off', at: late - 45, end: late, t: 'Телефон в сторону', c: 'reminder', ok: false }, { id: 'bed', at: late, end: late + 60, t: 'Отбой', c: 'reminder', ok: false }].filter(x => x.end > now).sort((a, b) => a.at - b.at).slice(0, 4);
  return <section className="card stack line"><div className="row between"><h3>Дальше сегодня</h3><button className="link" onClick={openDay}>Весь день<ChevronRight size={17} /></button></div>
    {all.map(x => <div key={x.id} className={`row ${x.at <= now ? 'on' : ''}`}><b className="num">{fromMin(x.at)}</b><i style={{ background: `var(--${x.c})` }} /><span className="grow break" style={x.ok ? { opacity: .55 } : undefined}>{x.t}</span>{x.ok ? <Check size={17} /> : x.at <= now ? <span className="tag">сейчас</span> : x.at - now <= 60 ? <span className="tag">через {duration(x.at - now)}</span> : null}{x.id === 'off' && <Smartphone size={16} />}{x.id === 'bed' && <MoonStar size={16} />}</div>)}
  </section>;
}

/** Экранное время: число берём из настроек телефона, лимит и неделю держим здесь */
function Screen({ onClose }: { onClose: () => void }) {
  const { today } = useApp(), c = useCoach(), day = dayOf(c, today), [v, setV] = useState(day.screen ?? 120), [how, setHow] = useState(false), set = (x: number) => setV(Math.max(0, Math.min(1080, x)));
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map(d => ({ d, v: dayOf(c, d).screen })), known = week.filter(x => x.v !== undefined), avg = known.length ? Math.round(known.reduce((a, x) => a + x.v!, 0) / known.length) : 0, max = Math.max(c.limit * 1.2, ...known.map(x => x.v!), 60);
  const save = () => { setDay(today, { screen: v }); toast(v <= c.limit ? 'В лимите. Так держать!' : `Больше лимита на ${duration(v - c.limit)}. Завтра отыграем`); onClose(); };
  return <Sheet title="Экранное время" onClose={onClose}>
    <div className="row" style={{ justifyContent: 'center', gap: 18 }}><button className="ib" aria-label="Меньше на 15 минут" onClick={() => set(v - 15)}>−</button><b className="num" style={{ fontSize: 40, minWidth: 130, textAlign: 'center' }} role="status">{hours(v)}</b><button className="ib" aria-label="Больше на 15 минут" onClick={() => set(v + 15)}>+</button></div>
    <div className="wrap" style={{ justifyContent: 'center' }}>{[60, 120, 180, 240, 300, 420].map(x => <button key={x} className={`chip ${x === v ? 'on' : ''}`} onClick={() => setV(x)}>{x / 60} ч</button>)}</div>
    <p className="mut sm">Число смотри на телефоне: Настройки → Экранное время. Сам я его прочитать не могу, Apple не разрешает.</p>
    <button className="btn" onClick={save}>Записать</button>
    <div className="row between"><span><b>Мой лимит</b><span className="dim sm" style={{ display: 'block' }}>на день</span></span><span className="row"><button className="ib" aria-label="Уменьшить лимит" onClick={() => setCoach(x => ({ ...x, limit: Math.max(30, x.limit - 15) }))}>−</button><b className="num">{hours(c.limit)}</b><button className="ib" aria-label="Увеличить лимит" onClick={() => setCoach(x => ({ ...x, limit: Math.min(720, x.limit + 15) }))}>+</button></span></div>
    {known.length > 0 && <div className="stack"><div className="row between"><b>Неделя</b><span className="mut sm">в среднем {duration(avg)}</span></div><div className="days7" style={{ '--p': c.limit / max } as React.CSSProperties} role="img" aria-label={week.map(x => `${WD[weekday(x.d)]}: ${x.v === undefined ? 'нет записи' : duration(x.v)}`).join(', ')}>{week.map(x => <div key={x.d}><small>{x.v === undefined ? '' : hours(x.v)}</small><i className={x.v !== undefined && x.v > c.limit ? 'over' : ''} style={{ height: `${(x.v ?? 0) / max * 100}%` }} /><span>{WD[weekday(x.d)]}</span></div>)}</div><p className="dim sm">Оранжевые дни выше лимита.</p></div>}
    <button className="link" aria-expanded={how} onClick={() => setHow(!how)}>Как заблокировать соцсети и игры</button>
    {how && <ol className="steps mut sm"><li>Открой Настройки → Экранное время.</li><li>Нажми «Лимиты приложений» → «Добавить лимит».</li><li>Выбери соцсети и игры, поставь время и включи «Блокировать в конце лимита».</li><li>В пункте «В покое» выбери время за 45 минут до сна.</li><li>Попроси того, кому доверяешь, придумать код-пароль. Так обойти лимит сложнее.</li></ol>}
  </Sheet>;
}
