import type { Slot, SlotsValue } from '../core/slots.ts';
import { clash } from '../core/slots.ts';
import { duration, toMin } from '../core/dates.ts';
import { Days } from './kit.tsx';

const TIMES = ['07:00', '08:00', '10:00', '12:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];
const LONG = [30, 45, 60, 90, 120];
let seq = 0;

/** Дни и время тренировок одними нажатиями. Два выбранных времени — две тренировки в день */
export function TrainPicker({ v, set, sports, busy }: { busy?: [string, string]; v: SlotsValue; set: (v: SlotsValue) => void; sports: string[] }) {
  const slots = v.slots ?? [];
  const put = (name: string, days: number[], times: string[], min: number) => {
    const old = slots.filter(x => x.name === name);
    const mine: Slot[] = days.length ? times.map(t => ({ id: old.find(x => x.time === t)?.id ?? `q${Date.now().toString(36)}${seq++}`, name, days, time: t, min })) : [];
    set({ ...v, days: [], slots: [...slots.filter(x => x.name !== name), ...mine] });
  };
  return <div className="stack" style={{ gap: 14 }}>
    {sports.map(name => {
      const my = slots.filter(x => x.name === name), days = my[0]?.days ?? [], times = my.map(x => x.time), min = my[0]?.min ?? 60;
      const all = [...new Set([...TIMES, ...times])].sort();
      return <section className="card stack" key={name} aria-label={name} style={{ gap: 12 }}>
        <h3 className="break">{name}</h3>
        <Days value={days} set={d => put(name, d, times.length ? times : ['18:00'], min)} />
        {days.length > 0 && <>
          <div className="wrap" style={{ gap: 6 }} role="group" aria-label="Время начала">{all.map(t => { const on = times.includes(t); return <button key={t} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} style={{ padding: '8px 11px' }} onClick={() => { const n = on ? times.filter(x => x !== t) : [...times, t].sort(); if (n.length) put(name, days, n, min); }}>{t}</button>; })}</div>
          <div className="wrap" style={{ gap: 6 }} role="group" aria-label="Длительность">{[...new Set([...LONG, min])].sort((a, b) => a - b).map(m => <button key={m} className={`chip ${m === min ? 'on' : ''}`} aria-pressed={m === min} style={{ padding: '8px 11px', fontSize: 14 }} onClick={() => put(name, days, times, m)}>{duration(m)}</button>)}</div>
          {times.length > 1 && <p className="mut sm">В эти дни тренировок: {times.length}</p>}
        </>}
      </section>;
    })}
    {busy && toMin(busy[1]) > toMin(busy[0]) && slots.some(x => x.days.some(d => d < 5) && toMin(x.time) < toMin(busy[1]) && toMin(x.time) + x.min > toMin(busy[0])) && <p className="sm" style={{ color: 'var(--warm)' }}>Тренировка попадает на учёбу или работу ({busy[0]}–{busy[1]}). Проверь время.</p>}
    {clash(slots) && <p className="sm" style={{ color: 'var(--warm)' }}>Некоторые тренировки пересекаются. Проверь дни и время.</p>}
  </div>;
}
