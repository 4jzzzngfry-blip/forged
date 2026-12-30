import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, X } from 'lucide-react';
import { actions, useApp } from '../core/store.ts';
import { BLOCKS, isAnswered, visible, type Question } from '../data/questions.ts';
import { ask, Days, useBack } from '../ui/kit.tsx';
import { SlotsEditor, applyText } from '../ui/Slots.tsx';
import { buzz } from '../platform/notify.ts';

export function Survey({ onDone }: { onDone: () => void }) {
  const { state } = useApp();
  const { answers, index } = state.draft!;
  const retake = state.meta.onboarded;
  const list = visible(answers);
  const i = Math.min(index, list.length - 1);
  const q = list[i];
  const [dir, setDir] = useState<'fwd' | 'bwd'>('fwd');
  const mid = useRef<HTMLDivElement>(null);
  const ok = isAnswered(q, answers);
  const last = i === list.length - 1;

  useEffect(() => { mid.current?.scrollTo(0, 0); }, [q.id]);
  const set = (v: any) => actions.draft({ ...answers, [q.id]: v }, i);
  const next = () => {
    if (!ok) return;
    buzz();
    // Текст ещё не разложен на карточки: сначала показываем, что получилось
    if (q.type === 'slots' && answers[q.id]?.text?.trim()) { const r = applyText(answers[q.id], slotName(q)); if (r) set(r); return; }
    const a = answers[q.id] === undefined && q.def !== undefined ? { ...answers, [q.id]: q.def } : answers;
    actions.draft(a, last ? i : i + 1);
    setDir('fwd');
    if (last) onDone();
  };
  const close = async () => { if (await ask('Выйти из анкеты?', retake ? 'Текущий план останется без изменений, новые ответы не сохранятся.' : 'Ответы этой анкеты будут удалены.', 'Выйти', true)) actions.cancelSurvey(); };
  const back = () => { if (i === 0) { close(); return; } setDir('bwd'); actions.draft(answers, i - 1); };
  useBack(back);

  const blocks = [...new Set(list.map(x => x.block))];
  return (
    <div className="survey" role="dialog" aria-label="Анкета">
      <div className="top">
        <div className="row between">
          <div className="grow"><b>{BLOCKS[q.block]}</b><div className="dim sm">Вопрос {i + 1} из {list.length}</div></div>
          <button className="ib" aria-label="Закрыть анкету" onClick={close}><X size={20} /></button>
        </div>
        <div className="ticks" role="progressbar" aria-valuenow={i + 1} aria-valuemin={1} aria-valuemax={list.length} aria-label="Прохождение анкеты">
          {blocks.map(b => { const at = list.map((x, k) => [x, k] as const).filter(([x]) => x.block === b).map(([, k]) => k); const w = Math.max(0, Math.min(1, (i + 1 - at[0]) / at.length)); return <i key={b} style={{ '--w': `${w * 100}%` } as any} />; })}
        </div>
      </div>
      <div className="mid" ref={mid}>
        <div className={dir} key={q.id}>
          <div className="stack" style={{ gap: 8 }}><h1>{q.title}</h1>{q.hint && <p className="mut">{q.hint}</p>}</div>
          <Input q={q} v={answers[q.id]} set={set} next={next} />
        </div>
      </div>
      <div className="foot">
        <button className="btn ghost" style={{ width: 'auto' }} onClick={back}><ArrowLeft size={19} />Назад</button>
        <button className="btn grow" disabled={!ok} onClick={next}>{last ? 'Создать мой план' : 'Продолжить'}</button>
      </div>
    </div>
  );
}

const slotName = (q: Question) => q.id === 'trainAt' ? 'Тренировка' : 'Занятие';
function Input({ q, v, set, next }: { q: Question; v: any; set: (v: any) => void; next: () => void }) {
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); next(); } };
  switch (q.type) {
    case 'text': return <input className="inp big" value={v ?? ''} maxLength={60} placeholder={q.placeholder} aria-label={q.title} onKeyDown={enter} onChange={e => set(e.target.value)} />;
    case 'long': return <textarea className="inp" style={{ minHeight: 170 }} value={v ?? ''} maxLength={600} placeholder={q.placeholder} aria-label={q.title} onChange={e => set(e.target.value)} />;
    case 'number': return <div className="stack">
      <input className="inp big" inputMode="numeric" value={v ?? ''} placeholder="0" aria-label={q.title} onKeyDown={enter} onChange={e => set(e.target.value.replace(/\D/g, '').slice(0, 3))} />
      {v && !isAnswered(q, { [q.id]: v }) && <p className="sm" style={{ color: 'var(--warm)' }}>Укажи возраст от {q.min} до {q.max}.</p>}
    </div>;
    case 'time': return <input className="inp big" type="time" value={v ?? q.def} aria-label={q.title} onChange={e => e.target.value && set(e.target.value)} />;
    case 'slots': {
      const x = v ?? q.def;
      return <div className="stack" style={{ gap: 16 }}><SlotsEditor v={x} set={set} name={slotName(q)} placeholder={q.placeholder} />
        {q.id === 'trainAt' && !x.slots?.length && !x.text?.trim() && <section className="stack"><p className="mut sm">Точного графика нет? Отметь удобные дни и время, а виды спорта приложение распределит само.</p><Days value={x.days} set={days => set({ ...x, days })} /><input className="inp" type="time" value={x.time} aria-label="Время тренировки" onChange={e => e.target.value && set({ ...x, time: e.target.value })} /></section>}</div>;
    }
    case 'scale': {
      const n = q.max!, cur = v ?? q.def;
      return <div className="stack"><div className="scale" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>{Array.from({ length: n }, (_, k) => k + 1).map(k => <button key={k} aria-pressed={k === cur} className={k === cur ? 'on' : k < cur ? 'under' : ''} onClick={() => set(k)}>{k}</button>)}</div>
        <div className="row between sm mut"><span>1 — {q.ends![0].toLowerCase()}</span><span>{n} — {q.ends![1].toLowerCase()}</span></div></div>;
    }
    default: {
      const x = v ?? { v: [], own: '' }, multi = q.type === 'multi';
      const tap = (o: string) => { const on = x.v.includes(o); buzz(); set({ ...x, v: multi ? on ? x.v.filter((z: string) => z !== o) : [...x.v, o] : on ? [] : [o] }); };
      return <div className="stack">
        {q.options!.map(o => { const on = x.v.includes(o.v); return <button key={o.v} role={multi ? 'checkbox' : 'radio'} aria-checked={on} className={`opt tap ${on ? 'on' : ''} ${multi ? 'multi' : ''}`} onClick={() => tap(o.v)}><span className="grow">{o.t}</span><i><Check size={15} strokeWidth={3.6} /></i></button>; })}
        {q.own && <input className="inp" value={x.own ?? ''} maxLength={120} placeholder={`${q.own}…`} aria-label={q.own} onChange={e => set({ ...x, own: e.target.value })} />}
      </div>;
    }
  }
}
