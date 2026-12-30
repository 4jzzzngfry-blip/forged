import { useState } from 'react';
import { Play, Flame, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { startTimer } from '../ui/Timer.tsx';
import type { Habit } from '../core/types.ts';
import { actions, getSnap, habitOn, habitStreak, habitsFor, useApp } from '../core/store.ts';
import { MONTHS, WD, addDays, dayNumber, daysText, fmt, parse, stageOf, todayIso, weekStart, weekday } from '../core/dates.ts';
import { uid } from '../core/plan.ts';
import { Days, Empty, Field, Full, Seg, Sheet, Toggle, ask, toast } from '../ui/kit.tsx';
import { Ico, PICK } from '../ui/icons.tsx';
import { HabitRow, levelOf } from './rows.tsx';
import { askPermission } from '../platform/notify.ts';

export function Habits() {
  const { state: s, today } = useApp();
  const [tab, setTab] = useState<'today' | 'all' | 'past'>('today');
  const [open, setOpen] = useState<string | null>(null), [add, setAdd] = useState(false);
  const [date, setDate] = useState(today);
  const d = date > today ? today : date;
  const ws = weekStart(today);
  const list = habitsFor(s, d);
  const active = s.habits.filter(h => !h.archivedOn);
  const now = active.filter(h => h.from <= today), soon = active.filter(h => h.from > today), past = s.habits.filter(h => h.archivedOn);
  return (
    <main className="page">
      <header className="row between"><h1>Привычки</h1><button className="btn small" onClick={() => setAdd(true)}><Plus size={18} />Создать</button></header>
      <Seg value={tab} set={setTab} options={[['today', 'По дням'], ['all', 'Все'], ['past', 'Завершённые']]} />
      {tab === 'today' && <>
        <div className="week">{WD.map((w, i) => { const x = addDays(ws, i), hs = habitsFor(s, x), n = hs.filter(h => s.days[x]?.habits[h.id]).length; return <button key={w} disabled={x > today || x < s.meta.startDate} style={x > today || x < s.meta.startDate ? { opacity: .4 } : undefined} aria-pressed={x === d} className={`wd ${x === d ? 'on' : ''} ${x === today ? 'today' : ''}`} onClick={() => setDate(x)}>{w}<b>{parse(x).getDate()}</b><span>{x > today || x < s.meta.startDate ? '–' : `${n}/${hs.length}`}</span></button>; })}</div>
        <div className="stack">{list.map(h => <HabitRow key={h.id} s={s} h={h} date={d} now={today} onOpen={() => setOpen(h.id)} />)}{!list.length && <Empty t="На этот день привычек нет." />}</div>
      </>}
      {tab === 'all' && <>
        <div className="stack">{now.map(h => { const st = habitStreak(s, h, today); return <button key={h.id} className="item tap" onClick={() => setOpen(h.id)}><span className="ico"><Ico n={h.icon} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>{h.title}</span><span className="tag">{daysText(h.days)} · выполнено {st.done} из {st.total}</span></span><span className="tag" style={{ color: 'var(--warm)', fontWeight: 700 }}><Flame size={15} />{st.cur}</span></button>; })}{!now.length && <Empty t="Активных привычек нет." />}</div>
        {soon.length > 0 && <section className="stack"><h2>Подключатся позже</h2>{soon.map(h => <button key={h.id} className="item tap" onClick={() => setOpen(h.id)}><span className="ico"><Ico n={h.icon} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>{h.title}</span><span className="tag">С {fmt(h.from)}, этап {stageOf(Math.max(1, Math.min(365, dayNumber(s.meta.startDate, h.from))))}</span></span></button>)}</section>}
      </>}
      {tab === 'past' && <div className="stack">{past.map(h => <button key={h.id} className="item tap" onClick={() => setOpen(h.id)}><span className="ico"><Ico n={h.icon} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>{h.title}</span><span className="tag">Завершена {fmt(h.archivedOn!)}</span></span></button>)}{!past.length && <Empty t="Здесь появятся привычки, которые ты завершишь. Их история сохранится." />}</div>}
      {open && <HabitDetail id={open} onClose={() => setOpen(null)} />}
      {add && <HabitForm onClose={() => setAdd(false)} />}
    </main>
  );
}

export function HabitDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { state: s, today } = useApp();
  const [edit, setEdit] = useState(false);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const h = s.habits.find(x => x.id === id);
  if (!h) return null;
  const st = habitStreak(s, h, today);
  const mins = Number(/(\d+)(?:–\d+)? мин/.exec(levelOf(s, h, today))?.[1] ?? 0);
  const first = `${month}-01`, lead = weekday(first), y = parse(first);
  const len = new Date(y.getFullYear(), y.getMonth() + 1, 0).getDate();
  const shift = (k: number) => { const d = new Date(y.getFullYear(), y.getMonth() + k, 1, 12); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  return (
    <Full title="Привычка" onClose={onClose} right={!h.archivedOn && <button className="ib" aria-label="Изменить привычку" onClick={() => setEdit(true)}><Pencil size={19} /></button>}>
      <section className="card hero row"><span className="ico" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}><Ico n={h.icon} /></span><div className="grow"><h2 className="break">{h.title}</h2><p className="sm break">{h.from > today ? `Начнётся ${fmt(h.from)}` : levelOf(s, h, today)}</p></div></section>
      {mins > 0 && habitOn(h, today) && !s.days[today]?.habits[h.id] && <button className="btn" onClick={() => startTimer({ title: h.title, date: today, kind: 'habit', id: h.id }, mins)}><Play size={19} />Запустить таймер, {mins} мин</button>}
      <div className="stats">
        <div className="card"><div className="num">{st.cur}</div><div className="mut sm">текущая серия, дней</div></div>
        <div className="card"><div className="num">{st.best}</div><div className="mut sm">лучшая серия, дней</div></div>
        <div className="card"><div className="num">{st.done}</div><div className="mut sm">всего выполнений</div></div>
        <div className="card"><div className="num">{st.total ? Math.round(st.done / st.total * 100) : 0}%</div><div className="mut sm">регулярность</div></div>
      </div>
      <section className="card stack">
        <div className="row between"><button className="ib" aria-label="Предыдущий месяц" disabled={month <= s.meta.startDate.slice(0, 7)} style={{ opacity: month <= s.meta.startDate.slice(0, 7) ? .3 : 1 }} onClick={() => shift(-1)}>‹</button><h3>{MONTHS[y.getMonth()]} {y.getFullYear()}</h3><button className="ib" aria-label="Следующий месяц" disabled={month >= today.slice(0, 7)} style={{ opacity: month >= today.slice(0, 7) ? .3 : 1 }} onClick={() => shift(1)}>›</button></div>
        <div className="cal">{WD.map(w => <span key={w}>{w}</span>)}{Array.from({ length: lead }, (_, i) => <i key={`x${i}`} />)}{Array.from({ length: len }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`, sn = s.days[d]?.snap;
          const due = d >= s.meta.startDate && (sn ? sn.h.includes(h.id) : habitOn(h, d)), on = !!s.days[d]?.habits[h.id];
          return <button key={d} disabled={!due || d > today} aria-label={`${fmt(d)}${on ? ', выполнено' : ''}`} aria-pressed={on} className={`cd ${due ? '' : 'out'} ${d === today ? 'today' : ''}`} style={on ? { background: 'var(--blue)' } : undefined} onClick={() => actions.toggleHabit(h.id, d)}>{i + 1}</button>;
        })}</div>
        <p className="dim xs center">Нажми на прошедший день, чтобы исправить отметку</p>
      </section>
      {h.levels && <section className="card stack"><h3>Планка по этапам</h3>{h.levels.map((l, i) => <div className="row sm" key={i} style={{ alignItems: 'baseline' }}><b style={{ width: 58 }}>Этап {i + 1}</b><span className="grow mut break">{l}</span></div>)}</section>}
      {h.archivedOn
        ? <button className="btn" onClick={() => { actions.restoreHabit(h.id); toast('Привычка снова активна'); }}><RotateCcw size={19} />Вернуть привычку</button>
        : <button className="btn danger" onClick={async () => { if (await ask('Завершить привычку?', 'Она исчезнет из ежедневного списка. История и статистика сохранятся, вернуть привычку можно в любой момент.', 'Завершить', true)) { actions.archiveHabit(h.id); onClose(); } }}><Trash2 size={19} />Завершить привычку</button>}
      {edit && <HabitForm h={h} onClose={() => setEdit(false)} />}
    </Full>
  );
}

function HabitForm({ h, onClose }: { h?: Habit; onClose: () => void }) {
  const [f, set] = useState<Habit>(h ?? { id: uid(), title: '', icon: 'star', days: [0, 1, 2, 3, 4, 5, 6], reminder: false, source: 'user', from: todayIso(), note: '' });
  const p = (x: Partial<Habit>) => set({ ...f, ...x });
  const save = async () => {
    const x = { ...f, title: f.title.trim(), note: f.note?.trim() };
    actions.saveHabit(x, !h);
    onClose();
    if (x.reminder && !getSnap().state.meta.settings.notifications && await askPermission()) actions.settings({ notifications: true });
  };
  return (
    <Sheet title={h ? 'Изменить привычку' : 'Новая привычка'} onClose={onClose}>
      <Field label="Название"><input className="inp" value={f.title} maxLength={60} placeholder="Например: читать 10 страниц" onChange={e => p({ title: e.target.value })} /></Field>
      <div className="field"><span>Иконка</span><div className="wrap">{PICK.map(n => <button key={n} className={`chip ${f.icon === n ? 'on' : ''}`} style={{ width: 44, padding: 0, display: 'grid', placeItems: 'center' }} aria-label={`Иконка ${PICK.indexOf(n) + 1}`} aria-pressed={f.icon === n} onClick={() => p({ icon: n })}><Ico n={n} s={20} /></button>)}</div></div>
      <div className="field"><span>Дни</span><Days value={f.days} set={days => p({ days })} /></div>
      {f.levels
        ? <div className="field"><span>Планка на каждый этап</span><div className="stack">{f.levels.map((l, i) => <input key={i} className="inp" value={l} maxLength={90} aria-label={`Планка, этап ${i + 1}`} placeholder={`Этап ${i + 1}`} onChange={e => p({ levels: f.levels!.map((x, k) => k === i ? e.target.value : x) })} />)}</div></div>
        : <Field label="Сколько или как (необязательно)"><input className="inp" value={f.note ?? ''} maxLength={90} placeholder="Например: 10 минут" onChange={e => p({ note: e.target.value })} /></Field>}
      <Toggle on={f.reminder} set={v => p({ reminder: v, time: f.time ?? '19:00' })} label="Напоминать" />
      {f.reminder && <Field label="Время"><input className="inp" type="time" value={f.time ?? '19:00'} onChange={e => e.target.value && p({ time: e.target.value })} /></Field>}
      {!h && <Field label="Дата начала"><input className="inp" type="date" min={todayIso()} value={f.from} onChange={e => e.target.value && p({ from: e.target.value })} /></Field>}
      <button className="btn" disabled={!f.title.trim() || !f.days.length} onClick={save}>{h ? 'Сохранить' : 'Создать привычку'}</button>
    </Sheet>
  );
}

