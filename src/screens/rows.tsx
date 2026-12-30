import { useState } from 'react';
import { CalendarArrowUp, Flame, MoreVertical, NotebookPen, Trash2 } from 'lucide-react';
import type { AppState, Habit, ScheduleItem, Task } from '../core/types.ts';
import { actions, counted, dayStat, dayStreak, getSnap, habitStreak, habitsFor, itemsFor, tasksFor } from '../core/store.ts';
import { addDays, dayNumber, daysWord, duration, fmtFull, fromMin, stageOf, toMin } from '../core/dates.ts';
import { areaTitle, CATEGORY } from '../core/plan.ts';
import { Check2, Field, Sheet, Toggle, party, toast } from '../ui/kit.tsx';
import { Ico } from '../ui/icons.tsx';
import { DiarySheet, diaryText, lastTime } from './Diary.tsx';
import { buzz } from '../platform/notify.ts';

/** Поздравление, когда день закрыт полностью */
export function celebrate(date: string, act: () => void) {
  const before = dayStat(getSnap().state, date).pct;
  act();
  const after = dayStat(getSnap().state, date).pct;
  buzz(after === 100);
  if (before < 100 && after === 100) {
    const { state, today } = getSnap(), n = dayStreak(state, today).cur;
    party(date === today && n > 1 ? `${daysWord(n)} подряд. Так и держи!` : 'Каждое дело сделано. Так и держи!');
  }
}
export const levelOf = (s: AppState, h: Habit, date: string) => h.levels?.[stageOf(Math.min(365, Math.max(1, dayNumber(s.meta.startDate, date)))) - 1] ?? h.note ?? '';

export function HabitRow({ s, h, date, now, onOpen }: { s: AppState; h: Habit; date: string; now: string; onOpen?: () => void }) {
  const on = !!s.days[date]?.habits[h.id];
  const st = habitStreak(s, h, now);
  return (
    <div className={`item ${on ? 'done' : ''}`}>
      <button className="row body tap" onClick={onOpen} disabled={!onOpen}>
        <span className="ico"><Ico n={h.icon} /></span>
        <span className="body"><span className="ttl" style={{ display: 'block' }}>{h.title}</span><span className="tag break">{levelOf(s, h, date)}{h.time ? ` · ${h.time}` : ''}</span></span>
      </button>
      {st.cur > 1 && <span className="tag" style={{ color: 'var(--warm)', fontWeight: 700 }} aria-label={`Серия ${daysWord(st.cur)}`}><Flame size={15} />{st.cur}</span>}
      <Check2 on={on} label={`Отметить привычку: ${h.title}`} onClick={() => celebrate(date, () => actions.toggleHabit(h.id, date))} />
    </div>
  );
}

export function TaskRow({ t, date, now }: { t: Task; date: string; now: string }) {
  const [edit, setEdit] = useState(false);
  return (
    <div className={`item ${t.done ? 'done' : ''}`}>
      <Check2 sq on={t.done} label={`Отметить задачу: ${t.title}`} onClick={() => celebrate(date, () => actions.toggleTask(t.id, date))} />
      <span className="body"><span className="ttl" style={{ display: 'block' }}>{t.title}</span><span className="tag">{areaTitle(t.area)}</span></span>
      <button className="ib plain" style={{ margin: '-6px -8px' }} aria-label={`Действия с задачей: ${t.title}`} onClick={() => setEdit(true)}><MoreVertical size={19} /></button>
      {edit && <TaskSheet date={date} now={now} t={t} onClose={() => setEdit(false)} />}
    </div>
  );
}

export function TaskSheet({ date, now, t, onClose }: { date: string; now: string; t?: Task; onClose: () => void }) {
  const [title, setTitle] = useState(t?.title ?? '');
  const [day, setDay] = useState(date);
  const save = () => { actions.saveTask(day, title.trim(), t?.id); onClose(); };
  const tomorrow = addDays(now, 1);
  return (
    <Sheet title={t ? 'Задача' : 'Новая задача'} onClose={onClose}>
      <Field label="Что нужно сделать"><textarea className="inp" value={title} maxLength={160} onChange={e => setTitle(e.target.value)} placeholder="Например: подготовить доклад" /></Field>
      {!t && <Field label="День"><input className="inp" type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} /></Field>}
      <button className="btn" disabled={!title.trim()} onClick={save}>{t ? 'Сохранить' : 'Добавить задачу'}</button>
      {t && !t.done && date < now && <button className="btn ghost" onClick={() => { actions.moveTask(date, now, t.id); toast('Задача перенесена на сегодня'); onClose(); }}><CalendarArrowUp size={19} />Перенести на сегодня</button>}
      {t && !t.done && date >= now && date !== tomorrow && <button className="btn ghost" onClick={() => { actions.moveTask(date, tomorrow, t.id); toast('Задача перенесена на завтра'); onClose(); }}><CalendarArrowUp size={19} />Перенести на завтра</button>}
      {t && <button className="btn danger" onClick={() => { actions.removeTask(date, t.id); toast('Задача удалена'); onClose(); }}><Trash2 size={19} />Удалить</button>}
    </Sheet>
  );
}

/** Тренировка отмечена — предлагаем записать, как прошло; ещё нет — напоминаем прошлый результат */
export function DiaryLine({ s, id, title, date, on }: { s: AppState; id: string; title: string; date: string; on: boolean }) {
  const [open, setOpen] = useState(false);
  const d = s.days[date]?.diary?.[id], text = d && diaryText(d), prev = !on && !text ? lastTime(s, title, date) : undefined;
  if (!on && !text) return prev ? <p className="dim xs break" style={{ flexBasis: '100%' }}>Прошлый раз: {diaryText(prev)}</p> : null;
  return <><button className="link break" style={{ flexBasis: '100%', minHeight: 36, fontSize: 14 }} aria-label={text ? `Изменить запись: ${title}` : `Как прошло: ${title}`} onClick={() => setOpen(true)}><NotebookPen size={16} style={{ flex: 'none' }} />{text || 'Как прошло?'}</button>{open && <DiarySheet s={s} id={id} title={title} date={date} onClose={() => setOpen(false)} />}</>;
}

export function ItemRow({ s, x, date, onEdit }: { s: AppState; x: ScheduleItem; date: string; onEdit?: () => void }) {
  const on = !!s.days[date]?.sessions[x.id];
  return (
    <div className={`item ${on ? 'done' : ''}`} style={x.category === 'workout' ? { flexWrap: 'wrap' } : undefined}>
      <button className="row body tap" onClick={onEdit} disabled={!onEdit}>
        <span style={{ width: 50, flex: 'none' }}><b className="num" style={{ fontSize: 14 }}>{x.start}</b><span className="dim xs" style={{ display: 'block' }}>{x.category === 'reminder' ? '' : fromMin(toMin(x.start) + x.duration)}</span></span>
        <span style={{ width: 4, alignSelf: 'stretch', borderRadius: 4, background: `var(--${x.category})`, flex: 'none' }} />
        <span className="body"><span className="ttl" style={{ display: 'block' }}>{x.title}</span><span className="tag">{CATEGORY[x.category]}{x.category !== 'reminder' && ` · ${duration(x.duration)}`}</span>{x.note && <span className="dim xs break" style={{ display: 'block', marginTop: 3 }}>{x.note}</span>}</span>
      </button>
      {counted(x) && <Check2 on={on} label={`Отметить занятие: ${x.title}`} onClick={() => celebrate(date, () => actions.toggleSession(x.id, date))} />}
      {counted(x) && x.category === 'workout' && <DiaryLine s={s} id={x.id} title={x.title} date={date} on={on} />}
    </div>
  );
}

/** Подробности любого дня: можно отметить прошедший день и оставить заметку */
export function DaySheet({ s, date, now, onClose }: { s: AppState; date: string; now: string; onClose: () => void }) {
  const n = dayNumber(s.meta.startDate, date), r = s.days[date], st = dayStat(s, date), future = date > now;
  const inside = n >= 1 && n <= 365;
  const [note, setNote] = useState(r?.note ?? '');
  const [add, setAdd] = useState(false);
  const habits = habitsFor(s, date), tasks = tasksFor(s, date), items = itemsFor(s, date);
  const past = r?.snap?.s ?? [];
  return (
    <Sheet title={fmtFull(date).replace(/^./, c => c.toUpperCase())} onClose={() => { if (note !== (r?.note ?? '')) actions.note(date, note); onClose(); }}>
      <p className="mut">{inside ? `День ${n} из 365, этап ${stageOf(n)}${future ? '' : r?.rest ? ' · день отдыха' : ` · выполнено ${st.pct}%`}` : 'Этот день вне программы'}</p>
      {inside && !future && <Toggle on={!!r?.rest} set={v => actions.rest(date, v)} label="День отдыха" sub="Болезнь, поездка или восстановление. Серии и статистика не пострадают." />}
      {inside && !future && habits.length > 0 && <><h3>Привычки</h3><div className="stack">{habits.map(h => <HabitRow key={h.id} s={s} h={h} date={date} now={now} />)}</div></>}
      <div className="row between"><h3>Задачи</h3><button className="link" onClick={() => setAdd(true)}>Добавить</button></div>
      <div className="stack">{tasks.map(t => future ? <div className="item" key={t.id}><span className="body"><span className="ttl">{t.title}</span><br /><span className="tag">{areaTitle(t.area)}</span></span></div> : <TaskRow key={t.id} t={t} date={date} now={now} />)}{!tasks.length && <p className="dim sm">Задач нет.</p>}</div>
      {(r?.snap ? past.length : items.length) > 0 && <><h3>Занятия</h3><div className="stack">{r?.snap
        ? past.map(x => <div key={x.id} className={`item ${r.sessions[x.id] ? 'done' : ''}`} style={{ flexWrap: 'wrap' }}><span className="dot" style={{ background: `var(--${x.c})` }} /><span className="body ttl">{x.t}</span><Check2 on={!!r.sessions[x.id]} label={`Отметить занятие: ${x.t}`} onClick={() => actions.toggleSession(x.id, date)} />{x.c === 'workout' && <DiaryLine s={s} id={x.id} title={x.t} date={date} on={!!r.sessions[x.id]} />}</div>)
        : items.map(x => future ? <div key={x.id} className="item"><b className="num" style={{ fontSize: 14 }}>{x.start}</b><span className="dot" style={{ background: `var(--${x.category})` }} /><span className="body ttl">{x.title}</span></div> : <ItemRow key={x.id} s={s} x={x} date={date} />)}</div></>}
      <Field label="Заметка дня"><textarea className="inp" value={note} maxLength={1000} placeholder="Мысли, выводы, благодарности" onChange={e => setNote(e.target.value)} onBlur={() => note !== (r?.note ?? '') && actions.note(date, note)} /></Field>
      {add && <TaskSheet date={date} now={now} onClose={() => setAdd(false)} />}
    </Sheet>
  );
}

