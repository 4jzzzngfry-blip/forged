import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, X } from 'lucide-react';
import { actions, useApp } from '../core/store.ts';
import { BLOCKS, busyDay, isAnswered, visible, type Question } from '../data/questions.ts';
import { ask, Days, useBack } from '../ui/kit.tsx';
import { dropSports, goalOptions, pickedSports, quizList } from '../data/quiz.ts';
import { TrainPicker } from '../ui/TrainPicker.tsx';
import { SlotsEditor, applyText } from '../ui/Slots.tsx';
import { buzz } from '../platform/notify.ts';

export function Survey({ onDone }: { onDone: () => void }) {
  const { state } = useApp();
  const { answers, index } = state.draft!;
  const retake = state.meta.onboarded;
  const full = !!state.draft!.full, list = full ? visible(answers) : quizList(answers);
  // Обязательный вопрос без ответа пропустить нельзя, даже если список вопросов изменился
  const miss = full ? -1 : list.findIndex(x => !isAnswered(x, answers));
  const i = Math.min(index, list.length - 1, miss < 0 ? Infinity : miss);
  const q = list[i];
  const [dir, setDir] = useState<'fwd' | 'bwd'>('fwd');
  const mid = useRef<HTMLDivElement>(null);
  const ok = isAnswered(q, answers);
  const last = i === list.length - 1;

  useEffect(() => { mid.current?.scrollTo(0, 0); }, [q.id]);
  const set = (v: any) => actions.draft({ ...answers, [q.id]: v }, i);
  const going = useRef(0);
  useEffect(() => () => clearTimeout(going.current), [q.id]);
  /** В квизе один вариант — одно нажатие: дальше переходим сами */
  const choose = (v: any) => {
    const a = { ...answers, [q.id]: v };
    actions.draft(a, i); buzz(); clearTimeout(going.current);
    if (!last && isAnswered(q, a)) going.current = window.setTimeout(() => { setDir('fwd'); actions.draft(a, i + 1); }, 230);
  };
  const next = () => {
    if (!ok) return;
    clearTimeout(going.current);
    buzz();
    // Текст ещё не разложен на карточки: сначала показываем, что получилось
    if (q.type === 'slots' && answers[q.id]?.text?.trim()) { const r = applyText(answers[q.id], slotName(q)); if (r) set(r); return; }
    let a = answers[q.id] === undefined && q.def !== undefined ? { ...answers, [q.id]: q.def } : answers;
    if (!full && q.id === 'sports') a = dropSports(a);
    actions.draft(a, last ? i : i + 1);
    setDir('fwd');
    if (last) onDone();
  };
  const close = async () => { if (await ask('Выйти из анкеты?', retake ? 'Текущий план останется без изменений, новые ответы не сохранятся.' : 'Ответы этой анкеты будут удалены.', 'Выйти', true)) actions.cancelSurvey(); };
  const back = () => { if (i === 0) { close(); return; } clearTimeout(going.current); setDir('bwd'); actions.draft(answers, i - 1); };
  useBack(back);

  const group = (x: Question) => full ? x.block : Math.floor(list.indexOf(x) / list.length * 6);
  const blocks = [...new Set(list.map(group))];
  return (
    <div className="survey" role="dialog" aria-label="Анкета">
      <div className="top">
        <div className="row between">
          <div className="grow"><b>{full ? BLOCKS[q.block] : 'Быстрый квиз'}</b><div className="dim sm">Вопрос {i + 1} из {list.length}</div></div>
          <button className="ib" aria-label="Закрыть анкету" onClick={close}><X size={20} /></button>
        </div>
        <div className="ticks" role="progressbar" aria-valuenow={i + 1} aria-valuemin={1} aria-valuemax={list.length} aria-label="Прохождение анкеты">
          {blocks.map(b => { const at = list.map((x, k) => [x, k] as const).filter(([x]) => group(x) === b).map(([, k]) => k); const w = Math.max(0, Math.min(1, (i + 1 - at[0]) / at.length)); return <i key={b} style={{ '--w': `${w * 100}%` } as any} />; })}
        </div>
      </div>
      <div className="mid" ref={mid}>
        <div className={dir} key={q.id}>
          <div className="stack" style={{ gap: 8 }}><h1>{q.title}</h1>{q.hint && <p className="mut">{q.hint}</p>}</div>
          {full ? <Input q={q} v={answers[q.id]} set={set} next={next} /> : <QuizInput q={q} a={answers} set={set} choose={choose} next={next} />}
          {!full && !retake && i === 0 && <button className="link" style={{ alignSelf: 'center' }} onClick={() => { setDir('fwd'); actions.fullSurvey(); }}>Хочу ответить подробно</button>}
        </div>
      </div>
      <div className="foot">
        <button className="btn ghost" style={{ width: 'auto' }} onClick={back}><ArrowLeft size={19} />Назад</button>
        <button className="btn grow" disabled={!ok} onClick={next}>{last ? 'Создать мой план' : !full && !q.required && !answered(answers[q.id]) ? 'Пропустить' : 'Продолжить'}</button>
      </div>
    </div>
  );
}

const answered = (v: any) => typeof v === 'object' && v ? !!(v.v?.length || v.own?.trim() || v.slots?.length) : !!v;
function QuizInput({ q, a, set, choose, next }: { q: Question; a: Record<string, any>; set: (v: any) => void; choose: (v: any) => void; next: () => void }) {
  const v = a[q.id];
  const [own, setOwn] = useState(!!(v?.own?.trim()));
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 } as const, big = { minHeight: 58, padding: '8px 2px', fontSize: 17, fontWeight: 700, textAlign: 'center' } as const;
  if (q.type === 'age') return <div className="stack">
    <div style={grid}>{Array.from({ length: 12 }, (_, k) => String(k + 12)).map(n => <button key={n} className={`chip ${String(v) === n ? 'on' : ''}`} aria-pressed={String(v) === n} style={big} onClick={() => choose(n)}>{n}</button>)}</div>
    <select className="inp" aria-label="Другой возраст" value={v && (+v < 12 || +v > 23) ? v : ''} onChange={e => e.target.value && choose(e.target.value)}><option value="">Другой возраст</option>{Array.from({ length: 94 }, (_, k) => k + 7).filter(n => n < 12 || n > 23).map(n => <option key={n} value={n}>{n}</option>)}</select>
  </div>;
  if (q.times) { const cur = v ?? q.def, other = !q.times.includes(cur); return <div className="stack">
    <div style={grid}>{q.times.map(t => <button key={t} className={`chip ${cur === t ? 'on' : ''}`} aria-pressed={cur === t} style={big} onClick={() => choose(t)}>{t}</button>)}</div>
    <label className="row between card" style={{ padding: '10px 14px' }}><span className="mut">Другое время</span><input className="inp" type="time" style={{ width: 'auto' }} value={other ? cur : ''} aria-label="Другое время" onChange={e => e.target.value && set(e.target.value)} /></label>
  </div>; }
  if (q.type === 'train') return <TrainPicker v={v ?? q.def} set={set} sports={pickedSports(a)} busy={busyDay(a) && a.busyStart && a.busyEnd ? [a.busyStart, a.busyEnd] : undefined} />;
  if (q.type === 'goal') { const list = goalOptions(a), mine = !!v && !list.includes(v); return <div className="stack">
    {list.map(t => <button key={t} role="radio" aria-checked={v === t} className={`opt tap ${v === t ? 'on' : ''}`} onClick={() => choose(t)}><span className="grow">{t}</span><i><Check size={15} strokeWidth={3.6} /></i></button>)}
    {own || mine ? <input className="inp" value={mine ? v : ''} maxLength={200} placeholder="Моя главная цель…" aria-label="Моя главная цель" onChange={e => set(e.target.value)} /> : <button className="link" onClick={() => setOwn(true)}>Свой вариант</button>}
  </div>; }
  if (q.type === 'single') return <Input q={{ ...q, own: undefined }} v={v} set={x => x.v.length ? choose(x) : set(x)} next={next} />;
  if (q.type === 'multi') return <><Input q={{ ...q, own: own ? q.own : undefined }} v={v} set={set} next={next} />{q.own && !own && <button className="link" onClick={() => setOwn(true)}>Свой вариант</button>}</>;
  return <Input q={q} v={v} set={set} next={next} />;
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
