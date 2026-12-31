import { useEffect, useRef, useState } from 'react';
import { actions, useApp } from '../core/store.ts';
import { addDays, diffDays, endDate, fmt, nextNewYear } from '../core/dates.ts';
import { Ship, Sky } from '../ui/Rocket.tsx';
import { pickBackup } from './Data.tsx';
import { Field, Seg } from '../ui/kit.tsx';

const DEFAULT = 'Я обещаю себе не сдаваться и делать хотя бы маленький шаг каждый день.';

export function Welcome() {
  const { state, today } = useApp();
  const [text, setText] = useState(state.meta.promise || DEFAULT);
  const ny = nextNewYear(today);
  const [picked, setFrom] = useState(state.meta.startDate > today ? state.meta.startDate : diffDays(today, ny) <= 31 ? ny : today);
  const from = picked < today ? today : picked;
  const [other, setOther] = useState(from !== today && (from !== ny || diffDays(today, ny) > 60));
  const start = () => { actions.chooseStart(from); actions.promise(text.trim() || DEFAULT); actions.startSurvey(false); };
  return (
    <main className="app welcome">
      <div className="center wordmark">FORGED</div>
      <Sky />
      <div className="stack center" style={{ gap: 12 }}>
        <h1>Мы создали для тебя план, который поможет достичь твоих целей</h1>
        <p className="mut">Твоя новая версия начинается {from === today ? 'сегодня' : fmt(from)}.</p>
      </div>
      <div className="card hero row between">
        <div><div className="num" style={{ fontSize: 46, lineHeight: 1 }}>365</div><div className="sm" style={{ marginTop: 4 }}>дней</div></div>
        <div className="stack sm" style={{ gap: 8 }}>
          <div><span style={{ opacity: .8 }}>Начало</span><br /><b>{fmt(from, true)}</b></div>
          <div><span style={{ opacity: .8 }}>Завершение</span><br /><b>{fmt(endDate(from), true)}</b></div>
        </div>
      </div>
      <section className="stack"><span className="mut sm">Когда начинаем?</span>
        <Seg value={other ? 'other' : from === today ? 'today' : 'ny'} set={v => { setOther(v === 'other'); if (v !== 'other') setFrom(v === 'today' ? today : ny); }} options={[...(today === ny || diffDays(today, ny) > 60 ? [] : [['ny', fmt(ny)] as ['ny', string]]), ['today', 'Сегодня'], ['other', 'Другая дата']]} />
        {other && <Field label="Дата начала"><input className="inp" type="date" min={today} max={addDays(today, 365)} value={from} onChange={e => { const d = e.target.value; if (d >= today && d <= addDays(today, 365)) setFrom(d); }} /></Field>}
      </section>
      <label className="card promise stack">
        <span className="lbl">Моё обещание</span>
        <textarea value={text} maxLength={240} onChange={e => setText(e.target.value)} aria-label="Текст личного обещания" />
        <span className="lbl">Нажми на текст, чтобы написать своими словами</span>
      </label>
      <button className="btn" onClick={start}>НАЧАТЬ МОЮ ТРАНСФОРМАЦИЮ</button>
      <p className="center sm dim">Создай себя заново. Один день за другим.</p>
      <button className="link" style={{ justifySelf: 'center' }} onClick={pickBackup}>Восстановить из резервной копии</button>
    </main>
  );
}

const STEPS = ['Изучаю твои ответы', 'Подбираю безопасную нагрузку', 'Собираю привычки по этапам', 'Составляю расписание', 'Распределяю 365 дней'];
export function Building({ done }: { done: () => void }) {
  const [i, setI] = useState(0);
  const cb = useRef(done);
  cb.current = done;
  useEffect(() => { const t = setInterval(() => setI(x => x + 1), 620); return () => clearInterval(t); }, []);
  useEffect(() => { if (i >= STEPS.length) cb.current(); }, [i]);
  return (
    <main className="app build">
      <div style={{ animation: 'hover 3s ease-in-out infinite' }}><Ship size={110} /></div>
      <h1>Создаю твой план</h1>
      <div style={{ width: 260 }}><div className="bar"><i style={{ width: `${Math.min(100, (i + 1) / STEPS.length * 100)}%` }} /></div></div>
      <p className="mut" role="status">{STEPS[Math.min(i, STEPS.length - 1)]}</p>
    </main>
  );
}
