import { useEffect, useState } from 'react';
import { Check, ChevronRight, HardDriveDownload, NotebookPen, Play, Plus, Rocket, Swords, Trophy, WandSparkles } from 'lucide-react';
import { actions, counted, dayStat, dayStreak, habitsFor, itemsFor, tasksFor, useApp } from '../core/store.ts';
import { TOTAL_DAYS, WD, addDays, dayNumber, daysWord, duration, weekStart, weekday, endDate, fmt, fmtFull, fromMin, stageOf, toMin } from '../core/dates.ts';
import { STAGES } from '../data/areas.ts';
import { Bar, Empty, Field, Ring, ask, toast } from '../ui/kit.tsx';
import { Flight } from '../ui/Rocket.tsx';
import { DaySheet, HabitRow, ItemRow, TaskRow, TaskSheet, celebrate } from './rows.tsx';
import { diaryText, lastTime } from './Diary.tsx';
import { Compose } from './Compose.tsx';
import { Recap, lastWeek } from './Recap.tsx';
import { startTimer } from '../ui/Timer.tsx';
import { HabitDetail } from './Habits.tsx';
import { exportJson, native } from '../platform/backup.ts';

/** Арена живёт рядом и сохраняется отдельно: без интернета открываем, только если она уже загружена */
async function openArena() {
  const have = await caches?.keys().then(k => k.some(x => x.startsWith('arena-'))).catch(() => false);
  if (navigator.onLine || have) location.href = './arena/'; else toast('Для первого запуска Арены нужен интернет');
}

export function Home({ openPlan }: { openPlan: () => void }) {
  const { state: s, today } = useApp();
  const [add, setAdd] = useState(false), [day, setDay] = useState(false), [habit, setHabit] = useState<string | null>(null);
  const n = dayNumber(s.meta.startDate, today), over = n > TOTAL_DAYS, before = n < 1;
  const st = dayStat(s, today), stage = STAGES[stageOf(Math.min(365, n)) - 1];
  const habits = habitsFor(s, today), tasks = tasksFor(s, today);
  const items = itemsFor(s, today);
  const [past, setPast] = useState<string | null>(null), [showRecap, setShowRecap] = useState(false);
  const recap = !over && !before && weekday(today) < 3 && s.meta.settings.recap !== weekStart(today) ? lastWeek(s, today) : null;
  const h = new Date().getHours();
  const hi = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
  const name = String(s.meta.answers.name ?? '').trim();

  const yest = addDays(today, -1);
  const have = new Set(tasks.map(t => t.title));
  const left = n > 1 && !over && s.meta.settings.carryDismissed !== today ? tasksFor(s, yest).filter(t => !t.done && !have.has(t.title) && !/:(wk|cp)$/.test(t.id)) : [];
  // Сколько дней подряд до сегодня не было ни одной отметки
  let gap = 0;
  while (gap < n - 1 && !s.days[addDays(today, -1 - gap)]?.rest && dayStat(s, addDays(today, -1 - gap)).done === 0) gap++;
  const lastCopy = s.meta.settings.lastBackup;
  const needCopy = n > 7 && (!lastCopy || Date.now() - lastCopy > 14 * 864e5);
  const streak = dayStreak(s, today).cur;

  const arena = !native && <button className="item tap" style={{ background: 'linear-gradient(120deg, rgba(47,107,255,.5), rgba(47,107,255,.16))', borderColor: 'rgba(143,180,255,.4)' }} onClick={openArena}><span className="ico"><Swords size={21} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>Арена</span><span className="tag">Бокс и 9 видов спорта перед камерой</span></span><ChevronRight size={20} /></button>;
  return (
    <main className="page">
      <header className="row between">
        <div className="grow"><p className="mut sm">{fmtFull(today).replace(/^./, c => c.toUpperCase())}</p><h1 className="break">{hi}{name && <>,<br />{name}</>}</h1></div>
        <button className="ib" aria-label="Заметка дня и день отдыха" onClick={() => setDay(true)}><NotebookPen size={20} /></button>
      </header>

      {before && arena}
      {over ? <Finish /> : before ? <Countdown n={1 - n} openPlan={openPlan} /> : <section className="card hero stack" style={{ gap: 14 }}>
        <div className="row between">
          <div>
            <div className="sm" style={{ opacity: .85 }}>День программы</div>
            <div className="num" style={{ fontSize: 42, lineHeight: 1.1 }}>{n}<span style={{ fontSize: 20, opacity: .7 }}>/365</span></div>
            <div className="sm" style={{ marginTop: 4 }}>{streak > 1 ? `${daysWord(streak)} подряд` : `Осталось ${daysWord(TOTAL_DAYS - n + 1)}`}</div>
          </div>
          <Ring v={st.pct} size={92}><b className="num" style={{ fontSize: 21, lineHeight: 1 }}>{st.pct}%</b><span className="xs" style={{ opacity: .85 }}>сегодня</span></Ring>
        </div>
        <WeekStrip open={setPast} />
        <button className="row tap" style={{ width: '100%', minHeight: 48, padding: '8px 12px', borderRadius: 14, background: 'rgba(255,255,255,.13)' }} aria-label="Посмотреть полный план" onClick={openPlan}><span className="grow sm"><b>Этап {stage.no}. {stage.title}</b><br /><span style={{ opacity: .85 }}>Посмотреть полный план</span></span><ChevronRight size={20} /></button>
      </section>}
      {!before && arena}
      {!over && !before && <NowCard />}
      {recap && <button className="item tap" onClick={() => setShowRecap(true)}><span className="ico"><Trophy size={21} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>Итоги недели готовы</span><span className="tag">Выполнено {recap.r.pct}% плана</span></span><ChevronRight size={19} className="dim" /></button>}
      {!over && gap >= 2 && <section className="card stack"><h3>С возвращением!</h3><p className="mut sm">Пропуск {daysWord(gap)} не отменяет сделанного. Программа продолжается с дня {n}. Начни с одной привычки.</p></section>}
      {gap < 2 && left.length > 0 && <section className="card stack"><h3>Вчера остались задачи: {left.length}</h3><p className="mut sm">Перенести их на сегодня или отпустить?</p>
        <div className="row"><button className="btn small grow" onClick={() => { actions.carry(yest, today); toast('Задачи добавлены в сегодняшний план'); }}>Перенести</button><button className="btn ghost small grow" onClick={() => actions.settings({ carryDismissed: today })}>Отпустить</button></div></section>}
      {needCopy && <button className="item tap" onClick={() => exportJson().then(ok => ok && toast('Копия создана')).catch(() => toast('Не удалось создать копию'))}><span className="ico"><HardDriveDownload size={21} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>Сохрани резервную копию</span><span className="tag">Так годовой прогресс точно не потеряется</span></span><ChevronRight size={19} className="dim" /></button>}

      {!over && !before && <>
        <section className="stack">
          <div className="row between"><h2>Привычки</h2><span className="mut sm">{st.h[0]} из {st.h[1]}</span></div>
          {habits.map(x => <HabitRow key={x.id} s={s} h={x} date={today} now={today} onOpen={() => setHabit(x.id)} />)}
          {!habits.length && <Empty t="На сегодня привычек нет. Добавь свою на вкладке «Привычки»." />}
        </section>
        <section className="stack">
          <div className="row between"><h2>Задачи на сегодня</h2><button className="link" onClick={() => setAdd(true)}><Plus size={18} />Добавить</button></div>
          {tasks.map(t => <TaskRow key={t.id} t={t} date={today} now={today} />)}
          {!tasks.length && <Empty t="Список пуст. Добавь одно важное дело." />}
        </section>
        {items.length > 0 && <section className="stack">
          <h2>Расписание на сегодня</h2>
          {items.map(x => <ItemRow key={x.id} s={s} x={x} date={today} />)}
        </section>}
      </>}
      {past && <DaySheet s={s} date={past} now={today} onClose={() => setPast(null)} />}
      {showRecap && <Recap s={s} today={today} onClose={() => { setShowRecap(false); actions.settings({ recap: weekStart(today) }); }} />}
      {add && <TaskSheet date={today} now={today} onClose={() => setAdd(false)} />}
      {day && <DaySheet s={s} date={today} now={today} onClose={() => setDay(false)} />}
      {habit && <HabitDetail id={habit} onClose={() => setHabit(null)} />}
    </main>
  );
}

/** Неделя одним взглядом: сколько выполнено в каждый день */
function WeekStrip({ open }: { open: (d: string) => void }) {
  const { state: s, today } = useApp();
  const ws = weekStart(today), r = 13, c = 2 * Math.PI * r;
  return <div className="week">{WD.map((w, i) => {
    const d = addDays(ws, i), n = dayNumber(s.meta.startDate, d), off = d > today || n < 1, v = off ? 0 : dayStat(s, d).pct, rest = !!s.days[d]?.rest;
    return <button key={w} disabled={off} onClick={() => open(d)} aria-label={`${fmt(d)}${off ? '' : rest ? ', день отдыха' : `, ${v}%`}`} style={{ display: 'grid', justifyItems: 'center', gap: 4, minHeight: 50, opacity: off ? .45 : 1 }}>
      <span className="xs" style={{ fontWeight: d === today ? 800 : 500, opacity: d === today ? 1 : .85 }}>{w}</span>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden><g style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}><circle cx="16" cy="16" r={r} fill={v === 100 ? '#fff' : 'none'} stroke="rgba(255,255,255,.24)" strokeWidth="4" />{v > 0 && <circle cx="16" cy="16" r={r} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * v / 100} ${c}`} />}</g>{v === 100 ? <path d="m10.5 16.5 3.7 3.7 7.3-7.6" fill="none" stroke="#1F4FE0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /> : rest ? <text x="16" y="20" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">zz</text> : d === today && <circle cx="16" cy="16" r="3.5" fill="#fff" />}</svg>
    </button>;
  })}</div>;
}

/** Одно дело, которым стоит заняться прямо сейчас */
function NowCard() {
  const { state: s, today } = useApp();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 20000); return () => clearInterval(t); }, []);
  const now = new Date().getHours() * 60 + new Date().getMinutes(), st = dayStat(s, today);
  const done = (id: string) => !!s.days[today]?.sessions[id], items = itemsFor(s, today).filter(x => !done(x.id)), end = (x: typeof items[number]) => toMin(x.start) + x.duration;
  const live = items.filter(x => toMin(x.start) <= now && now < end(x)).sort((a, b) => Number(counted(b)) - Number(counted(a)))[0], next = items.find(x => toMin(x.start) > now);
  if (s.days[today]?.rest) return <section className="card stack"><h3>Сегодня день отдыха</h3><p className="mut sm">Восстановление тоже часть плана. Серии не пострадают.</p></section>;
  const x = live ?? next;
  const after = live && next ? <p className="dim sm">Дальше в {next.start}: {next.title}</p> : null;
  const h = habitsFor(s, today).find(y => !s.days[today]?.habits[y.id]), t = tasksFor(s, today).find(y => !y.done);
  const todo = t ? { title: t.title, tag: 'Задача', go: () => actions.toggleTask(t.id, today) } : h ? { title: h.title, tag: 'Привычка', go: () => actions.toggleHabit(h.id, today) } : null;
  // Далёкое занятие не заслоняет дела, которые можно сделать уже сейчас
  if (x && (live || toMin(x.start) - now <= 90 || (!todo && counted(x)))) {
    const wait = toMin(x.start) - now, prev = x.category === 'workout' ? lastTime(s, x.title, today) : undefined;
    return <section className="card now stack" aria-label="Что сейчас">
      <div className="row between"><span className="tag" style={{ color: 'var(--sky)', fontWeight: 700 }}><span className={`dot ${live ? 'beat' : ''}`} style={{ background: `var(--${x.category})` }} />{live ? 'Сейчас' : `Дальше, через ${duration(wait)}`}</span><span className="mut sm">{x.start}{x.category !== 'reminder' && ` – ${fromMin(end(x))}`}</span></div>
      <h2 className="break">{x.title}</h2>
      {x.category === 'reminder' && x.note && <p className="mut sm">{x.note}</p>}
      {prev && <p className="mut sm break">Прошлый раз: {diaryText(prev)}</p>}
      {live && x.category !== 'reminder' && <Bar v={(now - toMin(x.start)) / x.duration * 100} />}
      {counted(x) && <div className="row"><button className="btn small grow" onClick={() => startTimer({ title: x.title, date: today, kind: 'session', id: x.id }, live ? Math.max(5, end(x) - now) : x.duration)}><Play size={18} />Начать</button><button className="btn ghost small grow" onClick={() => celebrate(today, () => actions.toggleSession(x.id, today))}><Check size={18} />Готово</button></div>}
      {after}
    </section>;
  }
  if (st.total && st.done === st.total) return <section className="card now stack"><h2>День закрыт на 100%</h2><p className="mut sm">Всё сделано. Отдыхай и ложись вовремя.</p></section>;
  return todo && <section className="card now stack" aria-label="Что сейчас"><div className="row between"><span className="tag" style={{ color: 'var(--sky)', fontWeight: 700 }}>Начни с этого</span><span className="mut sm">{todo.tag}</span></div><h2 className="break">{todo.title}</h2><button className="btn ghost small" onClick={() => celebrate(today, todo.go)}><Check size={18} />Готово</button>{x && <p className="dim sm">Дальше в {x.start}: {x.title}</p>}</section>;
}

function Countdown({ n, openPlan }: { n: number; openPlan: () => void }) {
  const { state: s, today } = useApp();
  const [compose, setCompose] = useState(false);
  const d = s.meta.startDate, first = itemsFor(s, d).filter(x => x.category !== 'reminder');
  const now = async () => { if (await ask('Начать сегодня?', `Сегодня станет первым днём, а программа закончится ${fmt(endDate(today), true)}.`, 'Начать сегодня')) { actions.startDate(today); toast('Поехали! Это твой первый день'); } };
  return <>
    <section className="card hero stack" style={{ gap: 14 }}>
      <div><div className="sm" style={{ opacity: .85 }}>До старта</div><div className="num" style={{ fontSize: 42, lineHeight: 1.1 }}>{daysWord(n)}</div><div className="sm" style={{ marginTop: 4 }}>{fmt(d, true)} – {fmt(endDate(d), true)}</div></div>
      <Flight day={1} />
      <p className="sm">План готов. {fmtFull(d).replace(/^./, c => c.toUpperCase())} программа начнётся сама.</p>
      <button className="btn white" onClick={openPlan}>Посмотреть полный план<ChevronRight size={19} /></button>
    </section>
    <section className="stack"><h2>Твой первый день</h2>
      {first.map(x => <div className="item" key={x.id}><b className="num" style={{ fontSize: 14 }}>{x.start}</b><span className="dot" style={{ background: `var(--${x.category})` }} /><span className="body ttl">{x.title}</span></div>)}
      {habitsFor(s, d).map(h => <div className="item" key={h.id}><span className="body ttl">{h.title}</span><span className="tag">привычка</span></div>)}
    </section>
    <button className="btn" onClick={() => setCompose(true)}><WandSparkles size={19} />Написать своё расписание</button>
    {compose && <Compose onClose={() => setCompose(false)} />}
    <Field label="Дата старта"><input className="inp" type="date" min={today} max={addDays(today, 365)} value={d} onChange={e => { const v = e.target.value; if (v >= today && v <= addDays(today, 365) && v !== d) { actions.startDate(v); toast(`Старт перенесён на ${fmt(v)}`); } }} /></Field>
    <button className="btn ghost" onClick={now}>Не ждать, начать сегодня</button>
  </>;
}

function Finish() {
  const { state: s } = useApp();
  return <section className="card hero stack" style={{ gap: 14 }}>
    <div className="num" style={{ fontSize: 42, lineHeight: 1.1 }}>365/365</div>
    <Flight day={365} />
    <h2>Год пройден. Получилось!</h2>
    <p className="sm">Программа завершилась {fmt(endDate(s.meta.startDate), true)}. Вся история осталась в разделах «Прогресс» и «Расписание».</p>
    {s.meta.answers.future && <p className="sm break">Твои слова в начале пути: «{s.meta.answers.future}»</p>}
    <button className="btn white" onClick={async () => { if (await ask('Начать новый год?', 'Отсчёт начнётся с сегодняшнего дня. Привычки, цели и свои записи в расписании сохранятся. Статистика начнётся заново, поэтому сначала сделай резервную копию.', 'Начать новый год')) actions.newYear(); }}><Rocket size={19} />Начать новые 365 дней</button>
    <button className="btn ghost" onClick={() => exportJson().then(ok => ok && toast('Копия создана'))}>Сохранить копию этого года</button>
  </section>;
}
