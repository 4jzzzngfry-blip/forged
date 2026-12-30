import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import type { AppState, DiaryEntry } from '../core/types.ts';
import { actions } from '../core/store.ts';
import { addDays, fmt } from '../core/dates.ts';
import { Field, Sheet, toast } from '../ui/kit.tsx';

export const EFFORT = ['Легко', 'Спокойно', 'Рабочая', 'Тяжело', 'На пределе'];
export const diaryText = (d: DiaryEntry) => [d.e ? EFFORT[d.e - 1] : '', d.n?.trim()].filter(Boolean).join(' · ');

export interface DiaryRow extends DiaryEntry { date: string; id: string }
export const diaryRows = (s: AppState): DiaryRow[] => Object.values(s.days).flatMap(d => Object.entries(d.diary ?? {}).map(([id, x]) => ({ ...x, id, date: d.date }))).filter(x => diaryText(x)).sort((a, b) => b.date.localeCompare(a.date));
/** Последняя запись о такой же тренировке: от неё удобно отталкиваться */
export const lastTime = (s: AppState, title: string, before: string) => diaryRows(s).find(x => x.t === title && x.date < before);
/** Три и больше тяжёлых тренировок за семь дней — повод сбавить */
export const heavyWeek = (s: AppState, today: string) => diaryRows(s).filter(x => x.date > addDays(today, -7) && x.date <= today && (x.e ?? 0) >= 4).length;

export function DiarySheet({ s, id, title, date, onClose }: { s: AppState; id: string; title: string; date: string; onClose: () => void }) {
  const old = s.days[date]?.diary?.[id], prev = lastTime(s, title, date);
  const [e, setE] = useState(old?.e), [n, setN] = useState(old?.n ?? '');
  return <Sheet title={title} onClose={onClose}>
    <p className="mut">Как прошла тренировка?</p>
    <div className="stack" role="radiogroup" aria-label="Насколько было тяжело">{EFFORT.map((t, i) => <button key={t} role="radio" aria-checked={e === i + 1} className={`opt ${e === i + 1 ? 'on' : ''}`} style={{ minHeight: 48, padding: '8px 14px' }} onClick={() => setE(e === i + 1 ? undefined : i + 1)}><span className="row" style={{ gap: 4 }} aria-hidden>{[1, 2, 3, 4, 5].map(k => <span key={k} style={{ width: 6, height: 8 + k * 3, borderRadius: 3, background: k <= i + 1 ? '#fff' : 'rgba(160,190,255,.25)' }} />)}</span><span className="grow">{t}</span></button>)}</div>
    <Field label="Что было: упражнения, веса, результат"><textarea className="inp" value={n} maxLength={600} placeholder="Например: жим 60×8, 3 подхода; 5 раундов в парах" onChange={x => setN(x.target.value)} /></Field>
    {prev && <p className="sm mut break">Прошлый раз, {fmt(prev.date)}: {diaryText(prev)}</p>}
    <button className="btn" disabled={!e && !n.trim() && !old} onClick={() => { actions.diary(date, id, { t: title, e, n: n.trim() || undefined }); toast('Записано в дневник'); onClose(); }}>Сохранить</button>
  </Sheet>;
}

export function DiaryList({ s, today }: { s: AppState; today: string }) {
  const [more, setMore] = useState(5), [open, setOpen] = useState<DiaryRow | null>(null);
  const rows = diaryRows(s), hard = heavyWeek(s, today);
  return <section className="stack"><h2>Дневник тренировок</h2>
    {hard >= 3 && <div className="card sm" style={{ borderColor: 'rgba(255,180,84,.4)' }}><b style={{ color: 'var(--warm)' }}>Тяжёлых тренировок за 7 дней: {hard}</b><p className="mut" style={{ marginTop: 4 }}>Следующую сделай лёгкой и выспись. Если усталость не проходит, поговори с тренером.</p></div>}
    {rows.slice(0, more).map(x => <button key={x.date + x.id} className="item tap" onClick={() => setOpen(x)}><span className="ico"><NotebookPen size={20} /></span><span className="body"><span className="ttl" style={{ display: 'block' }}>{x.t}</span><span className="tag break">{fmt(x.date)} · {diaryText(x)}</span></span></button>)}
    {!rows.length && <div className="card mut sm">Отметь тренировку и нажми «Как прошло?». Здесь появятся твои записи: нагрузка, веса, результаты.</div>}
    {rows.length > more && <button className="link" onClick={() => setMore(more + 20)}>Показать ещё</button>}
    {open && <DiarySheet s={s} id={open.id} title={open.t} date={open.date} onClose={() => setOpen(null)} />}
  </section>;
}
