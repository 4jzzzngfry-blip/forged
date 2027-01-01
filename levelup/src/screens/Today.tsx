import { useState } from 'react';
import { PHASES } from '../data/steps.ts';
import { QUOTES } from '../data/quotes.ts';
import { add, diff, long, mins, now, plural, short, today } from '../core/dates.ts';
import { addTask, mark, mealsOn, nameOf } from '../core/actions.ts';
import { del, dayN, day, endDate, get, me, onDate, other, put, setDay, settings, setup, uid, undel, user } from '../core/store.ts';
import { dayStreak, items, stat, type Item } from '../core/stats.ts';
import type { Ev, ISO, Owner, UserId } from '../core/types.ts';
import { PlanCard } from './MyPlan.tsx';
import { Adder, Bar, Btn, Card, Check, Empty, Field, IB, Ic, Icon, Ring, Row, Seg, Sheet, Stat, go, toast } from '../ui/kit.tsx';

export const Ava = ({ u, sm }: { u: UserId; sm?: boolean }) => <span className={`ava ${sm ? 'sm' : ''}`} style={{ '--c': u === 'son' ? '#1f6fd0' : '#c2500f' } as React.CSSProperties}>{nameOf(u)[0]?.toUpperCase()}</span>;
export function ItemRow({ i, u, d }: { i: Item; u: UserId; d: ISO }) {
  const future = d > today(), edit = i.kind === 'habit' ? `habits/${i.id}` : undefined;
  return <div className={`row ${i.done ? 'done' : ''}`}><Ic n={i.icon} color={i.color} /><button className="tx" onClick={() => go(i.to ?? edit ?? (i.kind === 'pill' ? 'health/pills' : `calendar/${d}`))}><b>{i.title}</b><small>{[i.time, i.sub, !i.counts && i.kind === 'habit' ? 'по желанию' : ''].filter(Boolean).join(' · ')}</small></button>
    {(i.kind === 'task' || i.kind === 'event') && <IB flat n="trash" label={`Удалить: ${i.title}`} onClick={() => { const t = i.kind === 'task' ? 'tasks' : 'events'; del(t, i.id); toast('Удалено', () => undel(t, i.id)); }} />}
    {future ? null : <Check on={i.done} label={i.title} onClick={() => mark(u, d, i)} />}</div>;
}
export function EventForm({ d, close, e }: { d: ISO; close: () => void; e?: Ev }) {
  const u = settings().active, [f, set] = useState({ title: e?.title ?? '', date: e?.date ?? d, time: e?.time ?? '18:00', user: e?.user ?? (u as Owner), note: e?.note ?? '' });
  return <Sheet title={e ? 'Изменить событие' : 'Новое событие'} close={close}><Field label="Название"><input value={f.title} onChange={x => set({ ...f, title: x.target.value })} maxLength={90} placeholder="Что запланировать" /></Field><div className="g2"><Field label="Дата"><input type="date" value={f.date} onChange={x => x.target.value && set({ ...f, date: x.target.value })} /></Field><Field label="Время"><input type="time" value={f.time} onChange={x => set({ ...f, time: x.target.value })} /></Field></div>
    <Seg<Owner> label="Для кого" v={f.user} set={user => set({ ...f, user })} opts={[[u, 'Только мне'], ['both', 'Нам обоим']]} /><Field label="Заметка"><input value={f.note} onChange={x => set({ ...f, note: x.target.value })} maxLength={200} /></Field>
    <Btn icon="check" disabled={!f.title.trim()} onClick={() => { put('events', { ...(e ?? { id: uid(), done: {} }), kind: f.user === 'both' ? 'joint' : e && e.kind !== 'joint' ? e.kind : 'event', ...f, title: f.title.trim(), note: f.note.trim() || undefined }); toast(e ? 'Событие изменено' : 'Добавлено в календарь'); close(); }}>Сохранить</Btn></Sheet>;
}
export function Today() {
  const u = settings().active, d = today(), n = dayN(d), m = me(), l = items(u, d), s = stat(u, d), x = day(u, d), [ev, setEv] = useState(false), [all, setAll] = useState(false), h = new Date().getHours(), t = mins(now());
  const hi = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер', habits = l.filter(i => i.kind === 'habit' && i.counts), hd = habits.filter(i => i.done).length;
  const before = n < 1, after = n > 365, next = l.filter(i => !i.done && i.time && mins(i.time) >= t - 15).slice(0, 3), step = onDate('steps', u, d)[0], phase = PHASES[Math.min(11, Math.max(0, Math.floor((n - 1) / 30.42)))], open = l.filter(i => !i.done && i.kind !== 'step'), closed = l.filter(i => i.done && i.kind !== 'step'), o = other(u), ou = user(o), ses = onDate('sessions', u, d).find(z => z.status === 'plan');
  const list = [...open, ...(all ? closed : [])], q = QUOTES[Math.abs(diff('2027-01-01', d)) % QUOTES.length];
  return <div className="page"><header className="head"><div style={{ flex: 1, minWidth: 0 }}><p className="mut sm">{long(d)[0].toUpperCase() + long(d).slice(1)}</p><h1>{hi}, {m.name}</h1></div>{ou && <button className="ib" aria-label={`Переключить на профиль: ${ou.name}`} onClick={() => { setup({ active: o }); toast(`Профиль: ${ou.name}`); }}><Icon n="swap" /></button>}<button aria-label="Профиль и настройки" onClick={() => go('settings')}><Ava u={u} /></button></header>
    <div className="cols"><div>
      <section className={`hero ${u}`}><div className="tx">{before ? <><p>Старт программы</p><h2>через {1 - n} {plural(1 - n, 'день', 'дня', 'дней')}</h2><p style={{ marginTop: 6 }}>День 1: {short(settings().start)}. Сегодня можно осмотреться</p></> : after ? <><p>Программа завершена</p><h2>365 дней позади</h2><p style={{ marginTop: 6 }}>Привычки продолжают работать. Новый год можно начать в настройках</p></> : <><p>День трансформации</p><h2 className="num">{n} из 365</h2><p style={{ marginTop: 6 }}>Этап «{phase[0]}». {phase[1]}</p></>}<div style={{ marginTop: 12 }}><div className="bar" style={{ background: '#ffffff3d' }}><i style={{ width: `${Math.min(100, Math.max(0, n / 365 * 100))}%`, background: '#fff' }} /></div></div></div>
        <Ring v={s.pct} size={104} w={11} color="#fff" track="#ffffff38"><b style={{ fontSize: 25 }} className="num">{s.pct}%</b><br /><small>{s.ok} из {s.total}</small></Ring></section>
      <PlanCard />
      {before && <Btn kind="soft w" onClick={() => go('plan')}>Посмотреть план года</Btn>}
      {h < 12 && !before && l.some(i => i.color === 'orange' && !i.done) && <button className="card tap" onClick={() => go('morning')}><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Ic n="sunrise" color="orange" /><div style={{ flex: 1 }}><b>Утренняя программа</b><div className="mut sm">Пройти шаги по очереди</div></div><Icon n="play" /></div></button>}
      {!before && step && <section className="card"><div className="ct"><Ic n="flag" color="pink" /><span>Шаг дня<br /><small className="mut" style={{ fontWeight: 450 }}>{step.area}</small></span><Check on={!!x.done.step} label="Шаг дня выполнен" onClick={() => mark(u, d, { kind: 'step', id: step.id, done: !!x.done.step })} /></div><p className="b" style={{ fontSize: 19, lineHeight: 1.3 }}>{step.title}</p><p className="mut sm" style={{ marginTop: 6 }}>{step.why}</p></section>}
      {!before && <section className="card list"><div className="ct" style={{ padding: '14px 16px 0' }}><span>Задачи на сегодня</span><IB flat n="plus" label="Добавить событие" onClick={() => setEv(true)} /></div>
        {x.restDay && <div style={{ padding: '0 16px 8px' }} className="mut sm">День отдыха: серии сохраняются, процент не влияет на отчёты.</div>}
        {list.map(i => <ItemRow key={i.key} i={i} u={u} d={d} />)}{!l.length && <Empty icon="list">На сегодня ничего не запланировано</Empty>}{!!l.length && !open.length && !all && <Empty icon="trophy">Всё на сегодня сделано. Отличная работа</Empty>}
        {!!closed.length && <div style={{ padding: '0 16px' }}><button className="link" onClick={() => setAll(!all)}>{all ? 'Скрыть выполненные' : `Показать выполненные: ${closed.length}`}</button></div>}
        <div style={{ padding: '8px 16px 14px' }}><Adder ph="Добавить цель на сегодня" label="Цель на сегодня" add={z => addTask(u, d, z)} /></div></section>}
    </div><div>
      <div className="g2"><Stat icon="check" color="green" label="Привычки" v={hd} unit={`из ${habits.length}`} /><Stat icon="flame" color="orange" label="Серия" v={dayStreak(u)} unit={plural(dayStreak(u), 'день', 'дня', 'дней')} /></div>
      {!before && <Card title="Дальше по плану" icon="clock" list>{next.length ? next.map(i => <Row key={i.key} icon={i.icon} color={i.color} title={i.title} sub={i.time} onClick={() => go(i.to ?? `calendar/${d}`)} />) : <div className="row"><span className="mut">На сегодня ближайших дел нет</span></div>}{ses && <div style={{ padding: '6px 16px 14px' }}><Btn kind="soft w" icon="play" onClick={() => go(`fit/run/${ses.id}`)}>Начать тренировку</Btn></div>}</Card>}
      <Card title="Меню сегодня" icon="utensils" color="orange" act={<button className="link" onClick={() => go('food/week')}>Меню недели</button>}>{mealsOn(u, d).length ? <p>{mealsOn(u, d).map(e => e.title).join(', ')}</p> : <><p className="mut sm">Блюда ещё не выбраны.</p><Btn kind="soft small" onClick={() => go('food/breakfast')}>Выбрать блюдо</Btn></>}</Card>
      {ou && !before && <Card title={`Рядом: ${ou.name}`} icon="users" color="indigo" act={<button className="link" onClick={() => go('together')}>Вместе</button>}><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Ava u={o} sm /><div style={{ flex: 1 }}><Bar v={stat(o, d).pct} color={o} /></div><b className="num">{stat(o, d).pct}%</b></div></Card>}
      <section className="card"><p className="quote">{q}</p></section>
      {!before && !after && <Btn kind="sec2 w" icon="rest" onClick={() => { setDay(u, d, { restDay: !x.restDay }); toast(x.restDay ? 'Обычный день' : 'День отдыха включён'); }}>{x.restDay ? 'Отменить день отдыха' : 'Сегодня день отдыха'}</Btn>}
    </div></div>{ev && <EventForm d={d} close={() => setEv(false)} />}</div>;
}
/** 365 шагов с этапами и правкой каждого дня */
export function Plan({ date }: { date?: string }) {
  const u = settings().active, st = settings().start, cur = Math.min(364, Math.max(0, dayN(date ?? today()) - 1)), [w, setW] = useState(Math.floor(cur / 7)), [ed, setEd] = useState<string>(), e = ed ? get('steps', ed) : undefined, [t, setT] = useState('');
  const list = Array.from({ length: 7 }, (_, i) => w * 7 + i).filter(i => i < 365).map(i => onDate('steps', u, add(st, i))[0]).filter(x => !!x), ph = Math.min(11, Math.floor(w * 7 / 30.42));
  return <><header className="head"><IB n="back" label="Предыдущая неделя" off={w <= 0} onClick={() => setW(Math.max(0, w - 1))} /><div style={{ flex: 1, textAlign: 'center' }}><b>Неделя {w + 1} из 53</b><div className="mut sm">{short(add(st, w * 7))} – {short(add(st, Math.min(364, w * 7 + 6)))}</div></div><IB n="next" label="Следующая неделя" off={w >= 52} onClick={() => setW(Math.min(52, w + 1))} /></header>
    <section className={`hero ${u}`}><div className="tx"><p>Этап {ph + 1} из 12</p><h2>{PHASES[ph][0]}</h2><p style={{ marginTop: 6 }}>{PHASES[ph][1]}</p></div></section>
    <Card list>{list.map(s => <div className={`row ${day(u, s.date).done.step ? 'done' : ''}`} key={s.id} style={s.date === (date ?? today()) ? { background: 'color-mix(in srgb,var(--accent) 7%,transparent)' } : undefined}><span className="ic num b" style={{ '--c': s.joint ? 'var(--indigo)' : 'var(--pink)' } as React.CSSProperties}>{s.n}</span><button className="tx" onClick={() => { setEd(s.id); setT(s.title); }}><b>{s.title}</b><small>{short(s.date)} · {s.area}</small></button>{s.date <= today() && <Check on={!!day(u, s.date).done.step} label={s.title} onClick={() => mark(u, s.date, { kind: 'step', id: s.id, done: !!day(u, s.date).done.step })} />}</div>)}</Card>
    <Card title="Все этапы года" icon="map" list>{PHASES.map((p, i) => <Row key={p[0]} icon={i < ph ? 'check' : i === ph ? 'flag' : 'star'} color={i <= ph ? 'pink' : 'blue'} title={`${i + 1}. ${p[0]}`} sub={p[1]} onClick={() => { setW(Math.ceil(i * 30.42 / 7)); scrollTo({ top: 0, behavior: 'smooth' }); }} />)}</Card><p className="mut sm" style={{ textAlign: 'center' }}>Последний день программы: {short(endDate())}</p>
    {e && <Sheet title={`День ${e.n}`} close={() => setEd(undefined)}><p className="mut">{e.why}</p><Field label="Шаг этого дня"><textarea value={t} onChange={x => setT(x.target.value)} maxLength={200} /></Field><Btn icon="check" disabled={!t.trim()} onClick={() => { put('steps', { ...e, title: t.trim() }); setEd(undefined); toast('Шаг изменён'); }}>Сохранить</Btn></Sheet>}</>;
}
