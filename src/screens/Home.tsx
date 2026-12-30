import { useState } from 'react';
import { ChevronRight, HardDriveDownload, NotebookPen, Plus, Rocket } from 'lucide-react';
import { actions, counted, dayStat, dayStreak, habitsFor, itemsFor, tasksFor, useApp } from '../core/store.ts';
import { TOTAL_DAYS, addDays, dayNumber, daysWord, endDate, fmt, fmtFull, fromMin, stageOf, toMin } from '../core/dates.ts';
import { STAGES } from '../data/areas.ts';
import { Empty, Ring, ask, toast } from '../ui/kit.tsx';
import { Flight } from '../ui/Rocket.tsx';
import { DaySheet, HabitRow, ItemRow, TaskRow, TaskSheet } from './rows.tsx';
import { HabitDetail } from './Habits.tsx';
import { exportJson } from '../platform/backup.ts';

export function Home({ openPlan }: { openPlan: () => void }) {
  const { state: s, today } = useApp();
  const [add, setAdd] = useState(false), [day, setDay] = useState(false), [habit, setHabit] = useState<string | null>(null);
  const n = dayNumber(s.meta.startDate, today), over = n > TOTAL_DAYS, before = n < 1;
  const st = dayStat(s, today), stage = STAGES[stageOf(Math.min(365, n)) - 1];
  const habits = habitsFor(s, today), tasks = tasksFor(s, today);
  const nowMin = fromMin(new Date().getHours() * 60 + new Date().getMinutes());
  // Идущие сейчас и будущие; отмеченные уходят из списка
  const next = itemsFor(s, today).filter(x => !(s.days[today]?.sessions[x.id]) && (toMin(x.start) + x.duration > toMin(nowMin))).slice(0, 3);
  const later = next.length ? [] : itemsFor(s, addDays(today, 1)).filter(counted).slice(0, 2);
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

  return (
    <main className="page">
      <header className="row between">
        <div className="grow"><p className="mut sm">{fmtFull(today).replace(/^./, c => c.toUpperCase())}</p><h1 className="break">{hi}{name && <>,<br />{name}</>}</h1></div>
        <button className="ib" aria-label="Заметка дня и день отдыха" onClick={() => setDay(true)}><NotebookPen size={20} /></button>
      </header>

      {over ? <Finish /> : before ? <Countdown n={1 - n} openPlan={openPlan} /> : <section className="card hero stack" style={{ gap: 14 }}>
        <div className="row between">
          <div>
            <div className="sm" style={{ opacity: .85 }}>День программы</div>
            <div className="num" style={{ fontSize: 42, lineHeight: 1.1 }}>{n}<span style={{ fontSize: 20, opacity: .7 }}>/365</span></div>
            <div className="sm" style={{ marginTop: 4 }}>{streak > 1 ? `${daysWord(streak)} подряд` : `Осталось ${daysWord(TOTAL_DAYS - n + 1)}`}</div>
          </div>
          <Ring v={st.pct}><b className="num" style={{ fontSize: 23, lineHeight: 1 }}>{st.pct}%</b><span className="xs" style={{ opacity: .85 }}>сегодня</span></Ring>
        </div>
        <Flight day={n} />
        <div className="sm"><b>Этап {stage.no}. {stage.title}</b><br /><span style={{ opacity: .85 }}>{stage.focus}</span></div>
        <button className="btn white" onClick={openPlan}>Посмотреть полный план<ChevronRight size={19} /></button>
      </section>}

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
        <section className="stack">
          <h2>{next.length || !later.length ? 'Ближайшие занятия' : 'Занятия завтра'}</h2>
          {next.map(x => <ItemRow key={x.id} s={s} x={x} date={today} />)}
          {later.map(x => <div className="item" key={x.id}><b className="num" style={{ fontSize: 14 }}>{x.start}</b><span className="dot" style={{ background: `var(--${x.category})` }} /><span className="body ttl">{x.title}</span></div>)}
          {!next.length && !later.length && <Empty t="Занятий больше нет. Время отдохнуть." />}
        </section>
      </>}
      {add && <TaskSheet date={today} now={today} onClose={() => setAdd(false)} />}
      {day && <DaySheet s={s} date={today} now={today} onClose={() => setDay(false)} />}
      {habit && <HabitDetail id={habit} onClose={() => setHabit(null)} />}
    </main>
  );
}

function Countdown({ n, openPlan }: { n: number; openPlan: () => void }) {
  const { state: s, today } = useApp();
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
