import { useState } from 'react';
import { Plus, Trash2, WandSparkles } from 'lucide-react';
import { clash, parseSlots, type Slot, type SlotsValue } from '../core/slots.ts';
import { fromMin, toMin } from '../core/dates.ts';
import { Days, Field, toast } from './kit.tsx';

/** Превращает написанный текст в карточки. null — во фразе нет времени */
export function applyText(v: SlotsValue, name: string): SlotsValue | null {
  const got = parseSlots(v.text ?? '', 60, name);
  if (!got.length) { toast('Не вижу времени. Напиши, например: «бокс в 18:00 по пн и ср»'); return null; }
  toast(got.some(x => !x.days.length) ? 'Проверь карточки и отметь дни' : 'Проверь, всё ли верно');
  return { ...v, text: '', slots: [...(v.slots ?? []), ...got] };
}

export function SlotsEditor({ v, set, name, placeholder }: { v: SlotsValue; set: (v: SlotsValue) => void; name: string; placeholder?: string }) {
  const slots = v.slots ?? [];
  const up = (id: string, p: Partial<Slot>) => set({ ...v, slots: slots.map(x => x.id === id ? { ...x, ...p } : x) });
  const [n, setN] = useState(0);
  const blank = () => { setN(n + 1); set({ ...v, slots: [...slots, { id: `m${Date.now().toString(36)}${n}`, name, days: [], time: '18:00', min: 60 }] }); };
  return <div className="stack" style={{ gap: 14 }}>
    <textarea className="inp" style={{ minHeight: 96 }} value={v.text ?? ''} maxLength={600} placeholder={placeholder} aria-label="Расскажи своими словами" onChange={e => set({ ...v, text: e.target.value })} />
    {!!v.text?.trim() && <button type="button" className="btn" onClick={() => { const r = applyText(v, name); if (r) set(r); }}><WandSparkles size={19} />Разложить по расписанию</button>}
    {slots.map((x, i) => <section className="card stack" key={x.id} style={{ gap: 12 }} aria-label={`Занятие ${i + 1}`}>
      <div className="row"><input className="inp grow" style={{ minWidth: 0 }} value={x.name} maxLength={60} aria-label="Название занятия" placeholder="Название" onChange={e => up(x.id, { name: e.target.value })} /><button type="button" className="ib" aria-label={`Удалить: ${x.name || 'занятие'}`} onClick={() => set({ ...v, slots: slots.filter(y => y.id !== x.id) })}><Trash2 size={19} /></button></div>
      <Days value={x.days} set={days => up(x.id, { days })} />
      {!x.days.length && <p className="sm" style={{ color: 'var(--warm)' }}>Отметь хотя бы один день.</p>}
      <div className="row"><div className="grow" style={{ minWidth: 0 }}><Field label="Начало"><input className="inp" type="time" value={x.time} onChange={e => e.target.value && up(x.id, { time: e.target.value })} /></Field></div>
        <div className="grow" style={{ minWidth: 0 }}><Field label="Конец"><input className="inp" type="time" value={fromMin(toMin(x.time) + x.min)} onChange={e => { if (!e.target.value) return; const m = (toMin(e.target.value) - toMin(x.time) + 1440) % 1440; if (m >= 5) up(x.id, { min: m }); }} /></Field></div></div>
    </section>)}
    {clash(slots) && <p className="sm" style={{ color: 'var(--warm)' }}>Некоторые занятия пересекаются по времени. Проверь начало и конец.</p>}
    <button type="button" className="btn ghost" onClick={blank}><Plus size={19} />Добавить вручную</button>
  </div>;
}
