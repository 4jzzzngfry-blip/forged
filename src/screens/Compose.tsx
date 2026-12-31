import { useState } from 'react';
import { CalendarPlus, Trash2, WandSparkles } from 'lucide-react';
import { actions, useApp } from '../core/store.ts';
import { clash, parseDay, slotsOf, type DaySlot, type Kind } from '../core/slots.ts';
import { fmtFull, fromMin, toMin } from '../core/dates.ts';
import { busyDay } from '../data/questions.ts';
import { Days, Field, Full, toast } from '../ui/kit.tsx';

const KINDS: [Kind, string][] = [['workout', 'Тренировка'], ['study', 'Учёба'], ['personal', 'Личное'], ['busy', 'Занят']];

/** Пользователь пишет свой день словами, приложение собирает расписание и расставляет вокруг него план */
export function Compose({ onClose }: { onClose: () => void }) {
  const { state: s, today } = useApp();
  const a = s.meta.answers, p = s.plan!.params, school = busyDay(a);
  const [text, setText] = useState(''), [wake, setWake] = useState(p.wake), [bed, setBed] = useState(p.bed);
  const [busy, setBusy] = useState<[string, string] | null>(school && a.busyStart && a.busyEnd ? [a.busyStart, a.busyEnd] : null);
  const [slots, setSlots] = useState<DaySlot[]>([
    ...(a.sportNow?.v?.[0] === 'never' ? [] : slotsOf(a, 'trainAt')).map(x => ({ ...x, kind: 'workout' as const })),
    ...slotsOf(a, 'busyMore').map(x => ({ ...x, kind: x.kind ?? 'busy' as const })),
  ]);
  const up = (id: string, x: Partial<DaySlot>) => setSlots(slots.map(y => y.id === id ? { ...y, ...x, guess: false } : y));
  const build = () => {
    const r = parseDay(text, today, busy?.[1]);
    if (!r.slots.length && !r.wake && !r.bed && !r.busy) { toast('Не вижу времени. Напиши, например: «бокс в 18:00»'); return; }
    if (r.wake) setWake(r.wake);
    if (r.bed) setBed(r.bed);
    const add = [...r.slots];
    if (r.busy) { if (school) setBusy(r.busy); else add.unshift({ id: `b${Date.now()}`, name: 'Учёба или работа', kind: 'busy', days: [0, 1, 2, 3, 4], time: r.busy[0], min: (toMin(r.busy[1]) - toMin(r.busy[0]) + 1440) % 1440 || 360 }); }
    // Написал о том же занятии заново — новое время заменяет старое
    const names = new Set(add.filter(x => !x.date).map(x => x.name.toLowerCase()));
    setSlots([...slots.filter(x => x.date || !names.has(x.name.toLowerCase())), ...add]);
    setText(''); toast(r.slots.some(x => x.guess) ? 'Готово. Дни не указаны, поставил будни' : 'Готово. Проверь и сохрани');
  };
  const ok = !text.trim() && slots.every(x => x.name.trim() && (x.date || x.days.length));
  const save = () => { actions.compose({ slots, wake, bed, busy }); toast('Расписание собрано'); onClose(); };
  const list = [...slots].sort((x, y) => x.time.localeCompare(y.time));
  return <Full title="Моё расписание" onClose={onClose}>
    <p className="mut">Напиши или надиктуй свой день обычными словами. Приложение соберёт расписание и поставит вокруг него учёбу, прогулки и отдых из плана.</p>
    <textarea className="inp" style={{ minHeight: 132 }} value={text} maxLength={1000} aria-label="Расскажи о своём дне" placeholder="Например: встаю в 7, школа с 8:30 до 15:00, зал в 16 по пн, ср и пт, бокс с 18:00 до 19:30 каждый день, спать в 23" onChange={e => setText(e.target.value)} />
    <button className="btn" disabled={!text.trim()} onClick={build}><WandSparkles size={20} />Собрать расписание</button>
    <section className="card stack"><h2>Режим</h2>
      <div className="row"><div className="grow" style={{ minWidth: 0 }}><Field label="Подъём"><input className="inp" type="time" value={wake} onChange={e => e.target.value && setWake(e.target.value)} /></Field></div><div className="grow" style={{ minWidth: 0 }}><Field label="Обычный отбой"><input className="inp" type="time" value={bed} onChange={e => e.target.value && setBed(e.target.value)} /></Field></div></div>
      {busy && <div className="row"><div className="grow" style={{ minWidth: 0 }}><Field label="Учёба или работа с"><input className="inp" type="time" value={busy[0]} onChange={e => e.target.value && setBusy([e.target.value, busy[1]])} /></Field></div><div className="grow" style={{ minWidth: 0 }}><Field label="до, по будням"><input className="inp" type="time" value={busy[1]} onChange={e => e.target.value && setBusy([busy[0], e.target.value])} /></Field></div></div>}
    </section>
    {list.length > 0 && <h2>Занятия</h2>}
    {list.map(x => <section className="card stack" key={x.id} style={{ gap: 12 }} aria-label={x.name}>
      <div className="row"><input className="inp grow" style={{ minWidth: 0 }} value={x.name} maxLength={60} aria-label="Название занятия" onChange={e => up(x.id, { name: e.target.value })} /><button className="ib" aria-label={`Удалить: ${x.name}`} onClick={() => setSlots(slots.filter(y => y.id !== x.id))}><Trash2 size={19} /></button></div>
      <div className="wrap" style={{ gap: 6 }}>{KINDS.map(([k, t]) => <button key={k} aria-pressed={x.kind === k} className={`chip ${x.kind === k ? 'on' : ''}`} style={{ fontSize: 13.5, padding: '6px 11px' }} onClick={() => up(x.id, { kind: k })}>{t}</button>)}</div>
      {x.date ? <p className="mut sm">Один раз: {fmtFull(x.date)}</p> : <Days value={x.days} set={days => up(x.id, { days })} />}
      {!x.date && x.guess && <p className="dim xs">Дни не указаны, поэтому стоят будни. Поправь, если нужно.</p>}
      {!x.date && !x.days.length && <p className="sm" style={{ color: 'var(--warm)' }}>Отметь хотя бы один день.</p>}
      <div className="row"><div className="grow" style={{ minWidth: 0 }}><Field label="Начало"><input className="inp" type="time" value={x.time} onChange={e => e.target.value && up(x.id, { time: e.target.value })} /></Field></div><div className="grow" style={{ minWidth: 0 }}><Field label="Конец"><input className="inp" type="time" value={fromMin(toMin(x.time) + x.min)} onChange={e => { if (!e.target.value) return; const m = (toMin(e.target.value) - toMin(x.time) + 1440) % 1440; if (m >= 5) up(x.id, { min: m }); }} /></Field></div></div>
    </section>)}
    {clash(slots) && <p className="sm" style={{ color: 'var(--warm)' }}>Некоторые занятия пересекаются по времени. Проверь начало и конец.</p>}
    <button className="btn white" disabled={!ok} onClick={save}><CalendarPlus size={20} />Сохранить расписание</button>
    <p className="dim xs center">Привычки, отметки и история останутся на месте.</p>
  </Full>;
}
