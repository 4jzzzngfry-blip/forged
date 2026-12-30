import { useState } from 'react';
import { Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { PlanParams, Stage } from '../core/types.ts';
import { actions, rangeStat, useApp } from '../core/store.ts';
import { addDays, dayNumber, daysText, duration, fmt, stageOf } from '../core/dates.ts';
import { slotsOk, type SlotsValue } from '../core/slots.ts';
import { Flight } from '../ui/Rocket.tsx';
import { SlotsEditor } from '../ui/Slots.tsx';
import { areaTitle, trainingLimits, uid } from '../core/plan.ts';
import { AREAS } from '../data/areas.ts';
import { Bar, Check2, Empty, Field, Full, Seg, Sheet, Toggle, ask, toast } from '../ui/kit.tsx';
import { Ico } from '../ui/icons.tsx';

export function PlanView({ onClose }: { onClose: () => void }) {
  const { state: s, today } = useApp();
  const n = Math.min(365, dayNumber(s.meta.startDate, today));
  const [no, setNo] = useState(String(stageOf(n)) as '1' | '2' | '3' | '4');
  const [tune, setTune] = useState(false), [pool, setPool] = useState(20);
  const [edit, setEdit] = useState<{ kind: 'goal' | 'task'; id?: string; title: string } | null>(null);
  const st = s.plan!.stages[Number(no) - 1];
  const from = addDays(s.meta.startDate, st.from - 1), to = addDays(s.meta.startDate, st.to - 1);
  const r = from <= today ? rangeStat(s, from, to < today ? to : today, today) : null;
  const passed = Math.max(0, Math.min(1, (n - st.from + 1) / (st.to - st.from + 1))) * 100;
  const habits = s.habits.filter(h => !h.archivedOn && h.from <= to);
  const items = s.schedule.filter(x => !x.date && (!x.stage || x.stage === st.no)).sort((a, b) => a.start.localeCompare(b.start));
  return (
    <Full title="План на 365 дней" onClose={onClose} right={<button className="ib" aria-label="Настроить план" onClick={() => setTune(true)}><SlidersHorizontal size={20} /></button>}>
      <Seg value={no} set={v => { setNo(v); setPool(20); }} options={[['1', '1–30'], ['2', '31–90'], ['3', '91–180'], ['4', '181–365']]} />
      <section className="card hero stack">
        <div className="sm" style={{ opacity: .85 }}>Этап {st.no} · {fmt(from)} – {fmt(to, true)}</div>
        <h1 style={{ fontSize: 23 }}>{st.title}</h1><p className="sm">{st.focus}</p>
        <Flight day={Math.max(1, n)} /><Bar v={passed} />
      </section>
      <section className="stack"><div className="row between"><h2>Цели этапа</h2><button className="link" onClick={() => setEdit({ kind: 'goal', title: '' })}><Plus size={18} />Добавить</button></div>
        {st.goals.map(g => <div className={`item ${g.done ? 'done' : ''}`} key={g.id}><Check2 sq on={g.done} label={`Отметить цель этапа: ${g.title}`} onClick={() => actions.stage(st.no, x => ({ ...x, goals: x.goals.map(y => y.id === g.id ? { ...y, done: !y.done, doneAt: y.done ? undefined : Date.now() } : y) }), g.done ? undefined : `Цель этапа ${st.no} выполнена: ${g.title}`)} /><span className="body ttl">{g.title}</span><button className="ib plain" style={{ margin: '-6px -8px' }} aria-label={`Изменить цель: ${g.title}`} onClick={() => setEdit({ kind: 'goal', id: g.id, title: g.title })}><Pencil size={17} /></button></div>)}
      </section>
      <section className="stack"><h2>Привычки этапа</h2>{habits.map(h => <div className="item" key={h.id}><span className="ico"><Ico n={h.icon} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>{h.title}</span><span className="tag break">{h.levels?.[st.no - 1] ?? h.note ?? daysText(h.days)}</span></span></div>)}{!habits.length && <Empty t="Привычек на этом этапе нет." />}</section>
      <section className="stack"><h2>Расписание этапа</h2><div className="card stack">{items.map(x => <div className="row sm" key={x.id} style={{ alignItems: 'baseline' }}><b style={{ width: 46 }}>{x.start}</b><span className="dot" style={{ background: `var(--${x.category})` }} /><span className="grow break">{x.title}<span className="dim xs" style={{ display: 'block' }}>{daysText(x.days ?? [])}{x.category !== 'reminder' && `, ${duration(x.duration)}`}</span></span></div>)}{!items.length && <p className="mut sm">Пока пусто.</p>}</div><p className="dim xs">Менять записи можно на вкладке «Расписание».</p></section>
      <section className="stack"><div className="row between"><h2>Задачи этапа</h2><button className="link" onClick={() => setEdit({ kind: 'task', title: '' })}><Plus size={18} />Добавить</button></div>
        <p className="mut sm">Каждый день приложение берёт из этого списка {st.perDay} {st.perDay === 1 ? 'задачу' : st.perDay < 5 ? 'задачи' : 'задач'}{st.perWeekend !== st.perDay ? `, в выходные ${st.perWeekend}` : ''}. Удали лишнее, добавь своё.</p>
        {st.pool.slice(0, pool).map(t => <div className="item" key={t.id} style={{ padding: '10px 12px' }}><span className="body"><span className="ttl" style={{ display: 'block', fontSize: 15 }}>{t.title}</span><span className="tag">{areaTitle(t.area)}</span></span><button className="ib plain" style={{ margin: '-6px -8px' }} aria-label={`Изменить: ${t.title}`} onClick={() => setEdit({ kind: 'task', id: t.id, title: t.title })}><Pencil size={17} /></button></div>)}
        {st.pool.length > pool && <button className="btn ghost" onClick={() => setPool(999)}>Показать все задачи: {st.pool.length}</button>}
        {!st.pool.length && <Empty t="Список пуст. Добавь хотя бы одну задачу." />}
      </section>
      <section className="card stack"><h2>Контроль прогресса</h2>{r ? <><div className="row between"><span className="mut">Выполнено за этап</span><b className="num">{r.pct}%</b></div><Bar v={r.pct} /><p className="sm mut">Цели этапа: {st.goals.filter(g => g.done).length} из {st.goals.length}. Тренировок: {r.workouts}.</p></> : <p className="mut sm">Этап начнётся {fmt(from)}.</p>}{st.checks.map(c => <p className="sm" key={c}>• {c}</p>)}</section>
      {s.plan!.notes.length > 0 && <section className="card stack"><h2>Что учтено</h2>{s.plan!.notes.map(x => <p className="sm mut break" key={x}>{x}</p>)}</section>}
      <button className="btn ghost" onClick={() => setTune(true)}><SlidersHorizontal size={19} />Настроить план</button>
      {tune && <Tune onClose={() => setTune(false)} />}
      {edit && <EditSheet st={st} e={edit} onClose={() => setEdit(null)} />}
    </Full>
  );
}

function EditSheet({ st, e, onClose }: { st: Stage; e: { kind: 'goal' | 'task'; id?: string; title: string }; onClose: () => void }) {
  const [t, setT] = useState(e.title), goal = e.kind === 'goal';
  const id = `u_${uid()}`, title = t.trim();
  const save = () => {
    actions.stage(st.no, x => goal
      ? { ...x, goals: e.id ? x.goals.map(g => g.id === e.id ? { ...g, id: g.id.startsWith('u_') ? g.id : id, title } : g) : [...x.goals, { id, title, done: false }] }
      : { ...x, pool: e.id ? x.pool.map(g => g.id === e.id ? { ...g, id: g.id.startsWith('u_') ? g.id : id, title } : g) : [{ id, title, area: 'user' }, ...x.pool] },
      `${goal ? 'Цель этапа' : 'Задача этапа'} ${st.no} ${e.id ? 'изменена' : 'добавлена'}: ${title}`);
    onClose();
  };
  const del = () => { actions.stage(st.no, x => goal ? { ...x, goals: x.goals.filter(g => g.id !== e.id) } : { ...x, pool: x.pool.filter(g => g.id !== e.id) }, `${goal ? 'Цель этапа' : 'Задача этапа'} ${st.no} удалена: ${e.title}`); onClose(); };
  return <Sheet title={goal ? 'Цель этапа' : 'Задача этапа'} onClose={onClose}>
    <Field label="Текст"><textarea className="inp" value={t} maxLength={200} onChange={x => setT(x.target.value)} /></Field>
    <button className="btn" disabled={!title} onClick={save}>{e.id ? 'Сохранить' : 'Добавить'}</button>
    {e.id && <button className="btn danger" onClick={del}><Trash2 size={19} />Удалить</button>}
  </Sheet>;
}

const Step = ({ label, v, set, min, max, step = 1, f = String }: { label: string; v: number; set: (n: number) => void; min: number; max: number; step?: number; f?: (n: number) => string }) => (
  <div className="row between" style={{ flexWrap: "wrap" }}><span style={{ flex: "1 1 112px" }}>{label}</span><span className="row" style={{ marginLeft: "auto" }}><button className="ib" aria-label={`${label}: меньше`} disabled={v <= min} style={{ opacity: v <= min ? .35 : 1 }} onClick={() => set(Math.max(min, v - step))}>−</button><b style={{ width: 72, textAlign: 'center' }}>{f(v)}</b><button className="ib" aria-label={`${label}: больше`} disabled={v >= max} style={{ opacity: v >= max ? .35 : 1 }} onClick={() => set(Math.min(max, v + step))}>+</button></span></div>
);

export function Tune({ onClose }: { onClose: () => void }) {
  const { state: s } = useApp();
  const [p, set] = useState<PlanParams>(s.plan!.params);
  const up = (x: Partial<PlanParams>) => set({ ...p, ...x });
  const lim = trainingLimits(s.meta.answers), never = s.meta.answers.sportNow?.v?.[0] === 'never';
  const [tr, setTr] = useState<SlotsValue>(s.meta.answers.trainAt ?? { days: [], time: '18:00', slots: [] });
  const own = !never && !!tr.slots?.length;
  const save = async () => {
    if (!await ask('Пересобрать план?', 'Привычки, расписание и задачи обновятся с сегодняшнего дня. Вся история, твои цели и всё, что ты добавил или изменил сам, останется. Удалённые стандартные задачи вернутся.', 'Пересобрать')) return;
    const n = tr.slots?.reduce((k, x) => k + x.days.length, 0) ?? 0;
    actions.rebuild(own ? { ...p, workoutsPerWeek: n } : { ...p, workoutsPerWeek: Math.min(p.workoutsPerWeek, lim.days) }, never ? undefined : tr); toast('План обновлён'); onClose();
  };
  return <Full title="Настроить план" onClose={onClose}>
    <section className="stack"><h2>Направления</h2><div className="wrap">{AREAS.map(a => { const on = p.areas.includes(a.id); return <button key={a.id} aria-pressed={on} className={`chip ${on ? 'on' : ''}`} onClick={() => up({ areas: on ? p.areas.filter(x => x !== a.id) : [...p.areas, a.id] })}>{a.title}</button>; })}</div>{!p.areas.length && <p className="sm" style={{ color: 'var(--warm)' }}>Выбери хотя бы одно направление.</p>}</section>
    <section className="card stack"><h2>Нагрузка</h2>
      <Step label="Задач в день" v={p.tasksPerDay} set={v => up({ tasksPerDay: v })} min={1} max={6} />
      {!own && <><Step label="Тренировок в неделю" v={Math.min(p.workoutsPerWeek, lim.days)} set={v => up({ workoutsPerWeek: v })} min={0} max={lim.days} />
      <Step label="Одна тренировка" v={p.workoutMinutes} set={v => up({ workoutMinutes: v })} min={10} max={lim.min} step={5} f={duration} /></>}
      <Step label="Обучение в день" v={p.studyMinutes} set={v => up({ studyMinutes: v })} min={0} max={180} step={15} f={v => v ? duration(v) : 'нет'} />
      <Toggle on={p.lightWeekends} set={v => up({ lightWeekends: v })} label="Лёгкие выходные" sub="Одна задача в субботу и воскресенье" />
      <p className="dim xs">{own ? 'Тренировки идут по твоему графику ниже.' : 'Верхние границы тренировок зависят от возраста и ответов о здоровье.'}</p>
    </section>
    {!never && <section className="stack"><h2>Мои тренировки</h2><p className="mut sm">Напиши своими словами или добавь вручную. В день может быть несколько.</p><SlotsEditor v={tr} set={setTr} name="Тренировка" placeholder="Например: по будням зал в 8 утра и бокс в 18:00" /></section>}
    <section className="card stack"><h2>Режим</h2><div className="row"><div className="grow"><Field label="Подъём"><input className="inp" type="time" value={p.wake} onChange={e => e.target.value && up({ wake: e.target.value })} /></Field></div><div className="grow"><Field label="Обычный отбой"><input className="inp" type="time" value={p.bed} onChange={e => e.target.value && up({ bed: e.target.value })} /></Field></div></div></section>
    <button className="btn" disabled={!p.areas.length || (!never && !slotsOk(tr))} onClick={save}>Пересобрать план</button>
  </Full>;
}
