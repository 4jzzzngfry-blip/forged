import { useState } from 'react';
import { Share2, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { dayStreak, habitStreak, rangeStat, useApp } from '../core/store.ts';
import { MONTHS, MONTHS_SHORT, WD, addDays, dayNumber, daysWord, endDate, fmt, parse, weekStart } from '../core/dates.ts';
import { Bar, Empty, Seg, toast } from '../ui/kit.tsx';
import { Bars, HeatKey, heat, type Pt } from '../ui/charts.tsx';
import { Ico } from '../ui/icons.tsx';
import { GoalList } from './Goals.tsx';
import { monthDays, programMonths, shiftMonth } from './Schedule.tsx';
import { DiaryList } from './Diary.tsx';
import { shareCard } from '../platform/share.ts';
import { DaySheet } from './rows.tsx';

type Tab = 'week' | 'month' | 'year';
export function Progress() {
  const { state: s, today } = useApp();
  const [tab, setTab] = useState<Tab>('week'), [off, setOff] = useState(0), [more, setMore] = useState(20), [day, setDay] = useState<string | null>(null);
  const lo = s.meta.startDate, hi = endDate(lo), last = today > hi ? hi : today < lo ? lo : today;
  let from: string, to: string, title: string, data: Pt[];
  const month = shiftMonth(last.slice(0, 7), off);
  if (tab === 'week') { from = addDays(weekStart(last), off * 7); to = addDays(from, 6); title = `${fmt(from)} – ${fmt(to)}`; }
  else if (tab === 'month') { from = `${month}-01`; to = `${month}-${monthDays(month)}`; title = `${MONTHS[parse(from).getMonth()]} ${month.slice(0, 4)}`; }
  else { from = lo; to = hi; title = 'Все 365 дней'; }
  const r = rangeStat(s, from, to, today);
  if (tab === 'year') data = programMonths(lo).map(m => { const x = rangeStat(s, `${m}-01`, `${m}-${monthDays(m)}`, today); return { label: MONTHS_SHORT[parse(`${m}-01`).getMonth()], full: `${MONTHS[parse(`${m}-01`).getMonth()]} ${m.slice(0, 4)}`, v: x.pct, off: `${m}-01` > today }; });
  else data = r.days.map((d, i) => ({ label: tab === 'week' ? WD[i] : String(parse(d.date).getDate()), full: fmt(d.date), v: d.pct, off: d.future, rest: d.rest }));
  const prev = tab === 'week' ? rangeStat(s, addDays(from, -7), addDays(from, -1), today) : tab === 'month' ? rangeStat(s, `${shiftMonth(month, -1)}-01`, `${shiftMonth(month, -1)}-${monthDays(shiftMonth(month, -1))}`, today) : null;
  // Сегодняшний день ещё идёт: в итог и сравнение берём только закрытые дни, а прошлый период — той же длины
  const inNow = today >= from && today <= to && today >= lo, closed = inNow ? rangeStat(s, from, to, addDays(today, -1)) : r;
  const len = closed.days.filter(d => !d.future).length, shown = len ? closed.pct : r.pct;
  const same = prev && tab !== 'year' && len ? rangeStat(s, prev.days[0].date, addDays(prev.days[0].date, Math.min(prev.days.length, len) - 1), today) : null;
  const hasPrev = !!same && same.days.every(d => !d.future), delta = hasPrev ? shown - same.pct : 0;
  const all = rangeStat(s, lo, hi, today), streak = dayStreak(s, today), n = Math.max(1, dayNumber(lo, today));
  const canBack = tab !== 'year' && from > lo, canFwd = tab !== 'year' && off < 0;
  const habits = s.habits.filter(h => h.from <= today).map(h => ({ h, st: habitStreak(s, h, today) })).filter(x => x.st.total).sort((a, b) => b.st.done / b.st.total - a.st.done / a.st.total);
  const fullDays = all.days.filter(d => !d.future && !d.rest && d.pct === 100).length;
  const awards: [string, string, string, number, number][] = [
    ['rocket', 'Старт', 'Первая отметка', all.active, 1], ['zap', 'Неделя в ритме', '7 дней подряд от 50%', streak.best, 7], ['shield', 'Месяц в ритме', '30 дней подряд от 50%', streak.best, 30],
    ['target', 'Чистый день', 'День на 100%', fullDays, 1], ['check', 'Сто задач', '100 выполненных задач', all.t[0], 100], ['dumbbell', 'В форме', '30 тренировок', all.workouts, 30],
    ['star', 'Этап 1', '30 дней программы', n - 1, 30], ['trophy', 'Этап 2', '90 дней программы', n - 1, 90], ['sprout', 'Полпути', '180 дней программы', n - 1, 180], ['heart', 'Перекован', 'Все 365 дней', n - 1, 365],
  ];
  return (
    <main className="page">
      <h1>Прогресс</h1>
      <Seg value={tab} set={t => { setTab(t); setOff(0); }} options={[['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год']]} />
      <section className="card stack">
        <div className="row between">
          <button className="ib" style={{ visibility: canBack ? 'visible' : 'hidden' }} aria-label="Раньше" onClick={() => setOff(off - 1)}><ChevronLeft size={21} /></button>
          <div className="center"><b>{title}</b></div>
          <button className="ib" style={{ visibility: canFwd ? 'visible' : 'hidden' }} aria-label="Позже" onClick={() => setOff(off + 1)}><ChevronRight size={21} /></button>
        </div>
        <div><span className="num" style={{ fontSize: 40, lineHeight: 1.1 }}>{shown}%</span><p className="mut sm">{inNow && !len ? 'выполнено сегодня, период только начался' : `плана выполнено${hasPrev && delta !== 0 ? `, на ${Math.abs(delta)} п. п. ${delta > 0 ? 'выше' : 'ниже'}, чем за столько же дней раньше` : ''}`}</p>{inNow && len > 0 && <p className="dim xs">Без сегодняшнего дня: он ещё идёт.</p>}</div>
        <Bars data={data} every={tab === 'month' ? 5 : data.length > 12 ? 2 : 1} />
      </section>
      <div className="stats">
        {([[`${r.h[0]}/${r.h[1]}`, 'привычек'], [`${r.t[0]}/${r.t[1]}`, 'задач'], [r.workouts, 'тренировок'], [r.active, 'активных дней']] as const).map(([v, t]) => <div className="card" key={t}><div className="num">{v}</div><div className="mut sm">{t}</div></div>)}
      </div>
      <section className="card row between"><div><h3>Дней подряд от 50%</h3><p className="mut sm">Лучшая серия: {daysWord(streak.best)}</p></div><div className="num" style={{ fontSize: 34 }}>{streak.cur}</div></section>

      <section className="stack"><h2>Карта года</h2><div className="card stack">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(13px, 1fr))', gap: 4 }}>{all.days.map(d => <button key={d.date} aria-label={`${fmt(d.date)}${d.future ? '' : `, ${d.pct}%`}`} onClick={() => setDay(d.date)} style={{ aspectRatio: '1', borderRadius: 4, background: d.future ? 'rgba(132,166,255,.07)' : heat(d.pct), boxShadow: d.date === today ? '0 0 0 2px #fff' : undefined }} />)}</div><HeatKey /></div></section>

      <button className="btn ghost" onClick={() => shareCard(s, today).then(ok => ok && toast('Карточка готова')).catch(() => toast('Не удалось создать картинку'))}><Share2 size={19} />Поделиться прогрессом</button>

      <DiaryList s={s} today={today} />

      <section className="stack"><h2>Привычки</h2>{habits.length ? <div className="card stack" style={{ gap: 14 }}>{habits.map(({ h, st }) => <div key={h.id} className="stack" style={{ gap: 6 }}><div className="row between sm"><span className="row grow" style={{ gap: 8 }}><Ico n={h.icon} s={16} /><b className="break">{h.title}</b></span><span className="mut">{Math.round(st.done / st.total * 100)}%</span></div><Bar v={st.done / st.total * 100} /></div>)}</div> : <Empty t="Отметь первую привычку, и здесь появится статистика." />}</section>

      <section className="stack"><h2>Цели на год</h2><GoalList /></section>

      <section className="stack"><h2>Достижения</h2><div className="stats">{awards.map(([ic, t, sub, v, need]) => { const ok = v >= need; return <div className="card" key={t} style={ok ? { background: 'linear-gradient(160deg,#2A63F6,#16348F)' } : undefined}><div className="row between" style={{ marginBottom: 8 }}><Ico n={ic} s={26} />{!ok && <Lock size={15} className="dim" />}</div><b>{t}</b><p className="sm" style={{ color: ok ? '#DCE7FF' : 'var(--mut)' }}>{sub}</p>{!ok && <p className="dim xs">{Math.max(0, v)} из {need}</p>}</div>; })}</div></section>

      <section className="stack"><h2>История изменений</h2><div className="card stack" style={{ gap: 12 }}>{s.log.slice(0, more).map(l => { const d = new Date(l.ts); return <div key={l.id} className="row" style={{ alignItems: 'baseline' }}><span className="dim xs" style={{ width: 76, flex: 'none' }}>{d.getDate()} {MONTHS_SHORT[d.getMonth()].toLowerCase()} {String(d.getHours()).padStart(2, '0')}:{String(d.getMinutes()).padStart(2, '0')}</span><span className="sm grow break">{l.text}</span></div>; })}{s.log.length > more && <button className="link" onClick={() => setMore(more + 40)}>Показать ещё</button>}</div></section>
      {day && <DaySheet s={s} date={day} now={today} onClose={() => setDay(null)} />}
    </main>
  );
}
