import { useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight, Plus, Trash2, WandSparkles } from 'lucide-react';
import type { Category, ScheduleItem } from '../core/types.ts';
import { actions, getSnap, itemsFor, rangeStat, useApp } from '../core/store.ts';
import { MONTHS, MONTHS_SHORT, WD, addDays, dayNumber, daysText, endDate, fmt, fmtFull, parse, stageOf, todayIso, weekStart, weekday } from '../core/dates.ts';
import { CATEGORY, uid } from '../core/plan.ts';
import { STAGES } from '../data/areas.ts';
import { Bar, Days, Empty, Field, Seg, Sheet, Toggle, ask, toast } from '../ui/kit.tsx';
import { HeatKey, heat } from '../ui/charts.tsx';
import { Compose } from './Compose.tsx';
import { DaySheet, ItemRow } from './rows.tsx';
import { exportIcs } from '../platform/backup.ts';
import { askPermission } from '../platform/notify.ts';

const CATS: Category[] = ['workout', 'study', 'personal', 'reminder'];
export const monthDays = (m: string) => { const y = parse(`${m}-01`); return new Date(y.getFullYear(), y.getMonth() + 1, 0).getDate(); };
export const shiftMonth = (m: string, k: number) => { const y = parse(`${m}-01`); const d = new Date(y.getFullYear(), y.getMonth() + k, 1, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
/** Календарные месяцы программы: обычно 13, если старт не первого числа */
export const programMonths = (start: string) => { const out: string[] = []; for (let m = start.slice(0, 7); m <= endDate(start).slice(0, 7); m = shiftMonth(m, 1)) out.push(m); return out; };

export function Schedule() {
  const { state: s, today } = useApp();
  const [tab, setTab] = useState<'week' | 'month' | 'year'>('week'), [compose, setCompose] = useState(false);
  const [date, setDate] = useState(today), [cat, setCat] = useState<Category | 'all'>('all');
  const [edit, setEdit] = useState<ScheduleItem | 'new' | null>(null), [day, setDay] = useState<string | null>(null);
  const ws = weekStart(date), month = date.slice(0, 7);
  const list = itemsFor(s, date).filter(x => cat === 'all' || x.category === cat);
  const cats = (d: string) => [...new Set(itemsFor(s, d).filter(x => !x.fixed).map(x => x.category))];
  const n = dayNumber(s.meta.startDate, today);
  const firstOf = (k: number) => { const m = shiftMonth(month, k); return m === today.slice(0, 7) ? today : `${m}-01`; };
  return (
    <main className="page">
      <header className="row between"><h1>Расписание</h1><button className="btn small" onClick={() => setEdit('new')}><Plus size={18} />Добавить</button></header>
      <button className="card hero row tap" style={{ width: '100%' }} onClick={() => setCompose(true)}><span className="ico" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}><WandSparkles size={21} /></span><span className="grow"><b style={{ display: 'block' }}>Написать своё расписание</b><span className="sm" style={{ opacity: .88 }}>Расскажи о своём дне, приложение всё расставит</span></span><ChevronRight size={20} /></button>
      {compose && <Compose onClose={() => setCompose(false)} />}
      <Seg value={tab} set={setTab} options={[['week', 'Неделя'], ['month', 'Месяц'], ['year', '365 дней']]} />

      {tab !== 'year' && <>
        <div className="row between">
          <button className="ib" aria-label={tab === 'week' ? 'Предыдущая неделя' : 'Предыдущий месяц'} onClick={() => setDate(tab === 'week' ? addDays(date, -7) : firstOf(-1))}><ChevronLeft size={21} /></button>
          <button className="center" onClick={() => setDate(today)}><b>{tab === 'week' ? `${fmt(ws)} – ${fmt(addDays(ws, 6))}` : `${MONTHS[parse(date).getMonth()]} ${date.slice(0, 4)}`}</b>{date !== today && <span className="xs" style={{ display: 'block', color: 'var(--sky)' }}>К сегодняшнему дню</span>}</button>
          <button className="ib" aria-label={tab === 'week' ? 'Следующая неделя' : 'Следующий месяц'} onClick={() => setDate(tab === 'week' ? addDays(date, 7) : firstOf(1))}><ChevronRight size={21} /></button>
        </div>
        {tab === 'week' && <div className="week">{WD.map((w, i) => { const d = addDays(ws, i); return <button key={w} aria-pressed={d === date} className={`wd ${d === date ? 'on' : ''} ${d === today ? 'today' : ''}`} onClick={() => setDate(d)}>{w}<b>{parse(d).getDate()}</b><span className="dots">{cats(d).slice(0, 4).map(c => <i key={c} style={{ background: d === date ? '#fff' : `var(--${c})` }} />)}</span></button>; })}</div>}
        {tab === 'month' && <div className="card"><div className="cal">{WD.map(w => <span key={w}>{w}</span>)}{Array.from({ length: weekday(`${month}-01`) }, (_, i) => <i key={`x${i}`} />)}{Array.from({ length: monthDays(month) }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`; return <button key={d} aria-label={fmtFull(d)} aria-pressed={d === date} className={`cd ${d === today ? 'today' : ''} ${d === date ? 'sel' : ''}`} onClick={() => setDate(d)}>{i + 1}<span className="dots">{cats(d).slice(0, 4).map(c => <i key={c} style={{ background: `var(--${c})` }} />)}</span></button>; })}</div></div>}

        <div className="wrap">{(['all', ...CATS] as const).map(c => <button key={c} aria-pressed={cat === c} className={`chip ${cat === c ? 'on' : ''}`} style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 7 }} onClick={() => setCat(c)}>{c !== 'all' && <span className="dot" style={{ background: cat === c ? '#fff' : `var(--${c})` }} />}{c === 'all' ? 'Все' : { workout: 'Тренировки', study: 'Учёба', personal: 'Личное', reminder: 'Напоминания' }[c]}</button>)}</div>
        <section className="stack">
          <div className="row between"><h2>{date === today ? 'Сегодня' : fmtFull(date).replace(/^./, c => c.toUpperCase())}</h2><button className="link" onClick={() => setDay(date)}>День целиком</button></div>
          {list.map(x => date <= today && !s.days[date]?.snap ? <ItemRow key={x.id} s={s} x={x} date={date} onEdit={() => setEdit(x)} /> : <ItemRow key={x.id} s={s} x={{ ...x, fixed: true }} date={date} onEdit={() => setEdit(x)} />)}
          {!list.length && <Empty t="На этот день ничего не запланировано." />}
        </section>
        <button className="btn ghost" onClick={() => exportIcs().then(ok => ok && toast('Файл календаря готов')).catch(() => toast('Не удалось создать файл'))}><CalendarPlus size={20} />Перенести в календарь телефона</button>
      </>}

      {tab === 'year' && <>
        <section className="card hero stack">
          <div className="row between center">{[[Math.max(0, Math.min(365, n - 1)), 'прошло'], [Math.max(0, Math.min(365, 366 - n)), 'осталось'], [stageOf(Math.min(365, n)), 'этап']].map(([v, t]) => <div key={t} className="grow"><div className="num" style={{ fontSize: 30 }}>{v}</div><div className="sm" style={{ opacity: .85 }}>{t}</div></div>)}</div>
          <p className="sm center" style={{ opacity: .85 }}>{fmt(s.meta.startDate, true)} – {fmt(endDate(s.meta.startDate), true)}</p>
        </section>
        <div className="years">{programMonths(s.meta.startDate).map(m => {
          const from = `${m}-01`, to = `${m}-${monthDays(m)}`, r = rangeStat(s, from, to, today);
          return <button key={m} className="card tap" style={{ padding: 11 }} onClick={() => { setDate(m === today.slice(0, 7) ? today : from < s.meta.startDate ? s.meta.startDate : from); setTab('month'); }}>
            <div className="row between xs" style={{ marginBottom: 7, gap: 4 }}><b>{MONTHS_SHORT[parse(from).getMonth()]}</b><span className="mut">{from <= today ? `${r.pct}%` : ''}</span></div>
            <div className="mini">{Array.from({ length: weekday(from) }, (_, i) => <i key={`x${i}`} style={{ background: 'none' }} />)}{r.days.map(d => { const inside = d.date >= s.meta.startDate && d.date <= endDate(s.meta.startDate); return <i key={d.date} style={{ background: !inside ? 'none' : d.future ? undefined : heat(d.pct), boxShadow: d.date === today ? '0 0 0 1.5px #fff' : undefined }} />; })}</div>
          </button>;
        })}</div>
        <HeatKey />
        <section className="card stack"><h3>Этапы</h3>{STAGES.map(x => { const a = addDays(s.meta.startDate, x.from - 1), b = addDays(s.meta.startDate, x.to - 1), len = x.to - x.from + 1; return <div key={x.no} className="stack" style={{ gap: 6 }}><div className="row between sm"><b>{x.no}. {x.title}</b><span className="mut" style={{ whiteSpace: 'nowrap' }}>{x.from}–{x.to}</span></div><Bar v={Math.max(0, Math.min(100, (n - x.from + 1) / len * 100))} /><span className="dim xs">{fmt(a)} – {fmt(b)}</span></div>; })}</section>
      </>}

      {edit && <ItemForm x={edit === 'new' ? undefined : edit} date={date} onClose={() => setEdit(null)} />}
      {day && <DaySheet s={s} date={day} now={today} onClose={() => setDay(null)} />}
    </main>
  );
}

function ItemForm({ x, date, onClose }: { x?: ScheduleItem; date: string; onClose: () => void }) {
  const [f, set] = useState<ScheduleItem>(x ?? { id: uid(), title: '', category: 'workout', start: '18:00', duration: 45, date: date < todayIso() ? todayIso() : date, reminder: true, before: 10, source: 'user', note: '' });
  const p = (y: Partial<ScheduleItem>) => set({ ...f, ...y });
  const weekly = !f.date;
  const save = async () => {
    const y = { ...f, title: f.title.trim(), note: f.note?.trim() };
    if (weekly && !x) y.from = todayIso();
    actions.saveItem(y, !x);
    onClose();
    if (y.reminder && !getSnap().state.meta.settings.notifications && await askPermission()) actions.settings({ notifications: true });
  };
  return (
    <Sheet title={x ? 'Изменить' : 'Новая запись'} onClose={onClose}>
      {x?.stage && <p className="mut sm">Запись действует на этапе {x.stage}. {daysText(x.days ?? [])}.</p>}
      <div className="wrap">{CATS.map(c => <button key={c} aria-pressed={f.category === c} className={`chip ${f.category === c ? 'on' : ''}`} onClick={() => p({ category: c })}>{CATEGORY[c]}</button>)}</div>
      <Field label="Название"><input className="inp" value={f.title} maxLength={80} placeholder="Например: плавание" onChange={e => p({ title: e.target.value })} /></Field>
      <Seg value={weekly ? 'w' : 'o'} set={v => p(v === 'w' ? { date: undefined, days: f.days ?? [weekday(f.date ?? date)] } : { date: f.date ?? (date < todayIso() ? todayIso() : date), days: undefined, stage: undefined })} options={[['o', 'Один раз'], ['w', 'Каждую неделю']]} />
      {weekly ? <Days value={f.days ?? []} set={days => p({ days })} /> : <Field label="Дата"><input className="inp" type="date" value={f.date} onChange={e => e.target.value && p({ date: e.target.value })} /></Field>}
      <div className="row"><div className="grow"><Field label="Начало"><input className="inp" type="time" value={f.start} onChange={e => e.target.value && p({ start: e.target.value })} /></Field></div>
        {f.category !== 'reminder' && <div className="grow"><Field label="Длительность, мин"><input className="inp" inputMode="numeric" value={f.duration || ''} onChange={e => p({ duration: Math.min(720, Number(e.target.value.replace(/\D/g, ''))) })} /></Field></div>}</div>
      <Field label="Заметка (необязательно)"><input className="inp" value={f.note ?? ''} maxLength={200} onChange={e => p({ note: e.target.value })} /></Field>
      <Toggle on={f.reminder} set={v => p({ reminder: v })} label="Напоминать" />
      {f.reminder && <div className="wrap">{[0, 10, 30, 60].map(m => <button key={m} aria-pressed={f.before === m} className={`chip ${f.before === m ? 'on' : ''}`} onClick={() => p({ before: m })}>{m === 0 ? 'В момент начала' : m === 60 ? 'За час' : `За ${m} мин`}</button>)}</div>}
      <button className="btn" disabled={!f.title.trim() || (f.category !== 'reminder' && f.duration < 1) || (weekly && !f.days?.length)} onClick={save}>{x ? 'Сохранить' : 'Добавить'}</button>
      {x && <button className="btn danger" onClick={async () => { if (await ask('Удалить запись?', f.date ? 'Она исчезнет из расписания.' : 'Она исчезнет из всех следующих недель. История прошедших дней сохранится.', 'Удалить', true)) { actions.removeItem(x.id); onClose(); } }}><Trash2 size={19} />Удалить</button>}
    </Sheet>
  );
}
