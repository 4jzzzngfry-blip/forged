import { Share2 } from 'lucide-react';
import type { AppState } from '../core/types.ts';
import { habitOn, rangeStat } from '../core/store.ts';
import { WD_FULL, addDays, fmt, plural, weekStart, weekday } from '../core/dates.ts';
import { Sheet, toast } from '../ui/kit.tsx';
import { Bars } from '../ui/charts.tsx';
import { shareCard } from '../platform/share.ts';

/** Прошедшая неделя, если в ней было хотя бы три дня программы */
export function lastWeek(s: AppState, today: string) {
  const from = addDays(weekStart(today), -7), to = addDays(from, 6), r = rangeStat(s, from, to, addDays(today, -1));
  return r.days.filter(d => !d.future).length >= 3 && r.active > 0 ? { from, to, r } : null;
}

export function Recap({ s, today, onClose }: { s: AppState; today: string; onClose: () => void }) {
  const w = lastWeek(s, today);
  if (!w) return null;
  const { from, to, r } = w, before = rangeStat(s, addDays(from, -7), addDays(from, -1), today);
  const cmp = before.days.filter(d => !d.future).length >= 3 ? r.pct - before.pct : null;
  const best = r.days.filter(d => !d.future && d.st.total).sort((a, b) => b.pct - a.pct)[0];
  const hs = s.habits.map(h => {
    let done = 0, all = 0;
    for (const d of r.days) if (!d.future && !d.rest && (s.days[d.date]?.snap ? s.days[d.date].snap!.h.includes(h.id) : habitOn(h, d.date))) { all++; if (s.days[d.date]?.habits[h.id]) done++; }
    return { h, done, all, k: all ? done / all : 0 };
  }).filter(x => x.all >= 2).sort((a, b) => b.k - a.k);
  const top = hs[0], low = hs.length > 1 ? hs[hs.length - 1] : undefined;
  const line = (t: string, v: string) => <div className="row between" style={{ alignItems: 'baseline' }}><span className="mut sm">{t}</span><b className="break" style={{ textAlign: 'right', maxWidth: '62%' }}>{v}</b></div>;
  return <Sheet title="Итоги недели" onClose={onClose}>
    <p className="mut">{fmt(from)} – {fmt(to)}</p>
    <section className="card hero"><div className="num" style={{ fontSize: 46, lineHeight: 1.1 }}>{r.pct}%</div><p className="sm">плана выполнено{cmp ? `, на ${Math.abs(cmp)} п. п. ${cmp > 0 ? 'выше' : 'ниже'}, чем неделей раньше` : ''}</p></section>
    <Bars data={r.days.map(d => ({ label: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][weekday(d.date)], full: fmt(d.date), v: d.pct, off: d.future, rest: d.rest }))} />
    <section className="card stack">
      {line('Тренировок', String(r.workouts))}
      {line('Задач сделано', `${r.t[0]} из ${r.t[1]}`)}
      {best && line('Лучший день', `${WD_FULL[weekday(best.date)]}, ${best.pct}%`)}
      {top && top.k > 0 && line('Сильная привычка', `${top.h.title}, ${top.done} из ${top.all}`)}
    </section>
    {low && low.k < .7 && low !== top && <p className="mut sm">Фокус на эту неделю: «{low.h.title}». На прошлой получилось {low.done} {plural(low.done, 'раз', 'раза', 'раз')} из {low.all}. Попробуй привязать её к делу, которое ты уже делаешь каждый день.</p>}
    <button className="btn" onClick={onClose}>Вперёд, новая неделя</button>
    <button className="btn ghost" onClick={() => shareCard(s, today).then(ok => ok && toast('Карточка готова')).catch(() => toast('Не удалось создать картинку'))}><Share2 size={19} />Поделиться прогрессом</button>
  </Sheet>;
}
