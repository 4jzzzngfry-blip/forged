import type { AppState, ScheduleItem } from './types.ts';
import { counted, dayStat, habitsFor, itemsFor, tasksFor } from './store.ts';
import { addDays, dayNumber, diffDays, duration, toMin } from './dates.ts';
import { TRAITS, dayOf, weak, type Coach, type Mode } from './coach.ts';

/** Что тренер советует прямо сейчас. Обычные правила, без сети и ИИ: первое подходящее — самое важное */
export type Kind = 'feel' | 'live' | 'busy' | 'soon' | 'scan' | 'train' | 'task' | 'habit' | 'screen' | 'sleep' | 'focus' | 'review' | 'done' | 'rest';
export interface Tip { key: string; kind: Kind; title: string; text: string; btn: string; ref?: string; item?: ScheduleItem; mode?: Mode; min?: number }
const pick = (d: string, k: string, a: string[]) => { let h = 7; for (const c of d + k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return a[h % a.length]; };

/** Нагрузка на сегодня: учитывает самочувствие, свои тренировки и вчерашний день */
export function load(s: AppState, c: Coach, d: string): { mode: Mode; why: string } {
  const f = dayOf(c, d).feel, own = itemsFor(s, d).filter(x => x.category === 'workout').length, y = addDays(d, -1);
  const hard = Object.values(s.days[y]?.diary ?? {}).some(e => (e.e ?? 0) >= 5) || c.work.some(w => w.at === y && w.hard >= 2);
  if (f?.pain === 'other' || s.days[d]?.rest) return { mode: 'easy', why: 'Сегодня только лёгкая разминка, без нагрузки.' };
  if (own >= 2) return { mode: 'easy', why: 'У тебя сегодня две тренировки, поэтому со мной только восстановление.' };
  if (f && (f.sleep === 0 || f.energy === 0)) return { mode: 'light', why: f.sleep === 0 ? 'Сна было мало, поэтому беру вполсилы.' : 'Сил мало, поэтому беру вполсилы.' };
  if (hard) return { mode: 'light', why: 'Вчера было тяжело. Сегодня легче, чтобы тело восстановилось.' };
  if (own === 1) return { mode: 'light', why: 'Своя тренировка сегодня уже есть. Со мной коротко, на технику.' };
  return { mode: 'full', why: f?.energy === 2 ? 'Силы есть. Поработаем по-настоящему.' : 'Нормальный день для тренировки.' };
}
export const minutes = (m: Mode) => m === 'full' ? 15 : m === 'light' ? 10 : 6;

export function advise(s: AppState, c: Coach, today: string, now: number): Tip[] {
  const day = dayOf(c, today), skip = new Set(day.skip ?? []), out: Tip[] = [], add = (t: Tip) => { if (!skip.has(t.key)) out.push(t); };
  const params = s.plan?.params, bedRaw = toMin(params?.bed ?? '23:00'), bed = bedRaw < 300 ? bedRaw + 1440 : bedRaw, wake = toMin(params?.wake ?? '07:00'), t = now < Math.min(300, wake - 30) ? now + 1440 : now;
  const items = itemsFor(s, today), done = (x: ScheduleItem) => !!s.days[today]?.sessions[x.id], end = (x: ScheduleItem) => toMin(x.start) + x.duration;
  const n = dayNumber(s.meta.startDate, today), live = n >= 1 && n <= 365, last = c.scans.at(-1);
  const night = t >= bed - 60, first = itemsFor(s, addDays(today, 1)).find(x => x.category !== 'reminder');
  const screen: Tip = { key: 'screen', kind: 'screen', title: 'Сколько сегодня ушло на телефон?', text: 'Посмотри: Настройки → Экранное время. Скажи честно, я не ругаюсь, я считаю.', btn: 'Записать' };
  if (night) {
    if (day.screen === undefined) add(screen);
    add({ key: 'sleep', kind: 'sleep', title: t >= bed ? 'Всё, спать!' : 'Закругляемся', text: `${t >= bed ? 'Время отбоя уже прошло. ' : `Отбой через ${duration(Math.max(5, bed - t))}. `}Телефон на зарядку подальше от кровати.${first ? ` Завтра первым в ${first.start}: ${first.title.toLowerCase()}.` : ''}`, btn: 'Ложусь' });
  }
  if (!day.feel && !night) add({ key: 'feel', kind: 'feel', title: pick(today, 'f', ['Как ты сегодня?', 'Проверка перед стартом', 'Сначала расскажи, как ты']), text: 'Три нажатия, и я подберу нагрузку под твоё состояние.', btn: '' });
  const nowItem = items.filter(x => x.category !== 'reminder' && toMin(x.start) <= now && now < end(x) && !done(x)).sort((a, b) => +counted(b) - +counted(a))[0];
  if (nowItem) counted(nowItem)
    ? add({ key: `l${nowItem.id}`, kind: 'live', title: `Сейчас: ${nowItem.title}`, text: `До конца ${duration(Math.max(1, end(nowItem) - now))}. ${nowItem.category === 'workout' ? 'Работай технично, силы распредели на всю тренировку.' : 'Телефон в сторону, одно дело за раз.'}`, btn: 'Начать', ref: nowItem.id, item: nowItem })
    : add({ key: `b${nowItem.id}`, kind: 'busy', title: `Идёт: ${nowItem.title}`, text: `До конца ${duration(Math.max(1, end(nowItem) - now))}. Убери телефон, я прослежу за временем.`, btn: 'Включить фокус', item: nowItem });
  if (!last && !night) add({ key: 'scan', kind: 'scan', title: 'Дай посмотрю на тебя', text: 'Встань перед камерой на две минуты. Проверю осанку, подвижность, баланс и ноги. После этого тренировки будут под тебя.', btn: 'Начать скан' });
  const next = items.find(x => x.category !== 'reminder' && toMin(x.start) > now && !done(x));
  if (next && toMin(next.start) - now <= 45) add({ key: `n${next.id}`, kind: 'soon', title: `Через ${duration(toMin(next.start) - now)}: ${next.title}`, text: next.category === 'workout' ? 'Собери форму и воду, выходи без спешки.' : 'Подготовь всё заранее, чтобы начать вовремя.', btn: 'Ясно', item: next });
  const worked = c.work.some(w => w.at === today), plan = load(s, c, today), focus = weak(last);
  if (!worked && !night && t < bed - 75) { const own = plan.mode === 'full' ? items.find(x => x.category === 'workout' && x.source === 'plan' && !done(x)) : undefined; add({ key: 'train', kind: 'train', title: plan.mode === 'easy' ? 'Восстановимся за 6 минут' : pick(today, 't', ['Встаём. Я считаю, ты делаешь', 'Время подвигаться', 'Твоя тренировка готова']), text: `${plan.why}${focus[0] && plan.mode !== 'easy' ? ` Упор: ${TRAITS[focus[0]].name.toLowerCase()}.` : ''}`, btn: `Начать, ${minutes(plan.mode)} минут`, mode: plan.mode, min: minutes(plan.mode), item: own, ref: own?.id }); }
  if (live && !s.days[today]?.rest) {
    for (const x of tasksFor(s, today).filter(x => !x.done).slice(0, 4)) add({ key: `t${x.id}`, kind: 'task', title: x.title, text: pick(today, x.id, ['Одно дело. Сделай и нажми «Готово».', 'Начни с пяти минут, дальше пойдёт само.', 'Закроем это сейчас, чтобы не тянуть.']), btn: 'Готово', ref: x.id });
    for (const h of habitsFor(s, today).filter(h => !s.days[today]?.habits[h.id]).slice(0, 4)) add({ key: `h${h.id}`, kind: 'habit', title: h.title, text: 'Маленький шаг, который держит серию.', btn: 'Сделано', ref: h.id });
  }
  if (!night && !nowItem && (day.focus ?? 0) < 25) add({ key: 'focus', kind: 'focus', title: '25 минут без телефона', text: 'Выбери одно дело. Если уйдёшь в другое приложение, я замечу.', btn: 'Включить фокус' });
  if (!night && day.screen === undefined && now >= 1140) add(screen);
  if (last && diffDays(last.at, today) >= 14 && !night) add({ key: 'scan', kind: 'scan', title: 'Пора проверить, что изменилось', text: 'Прошлый скан был больше двух недель назад. Сравним.', btn: 'Начать скан' });
  if (last && !night && !c.reviews.some(r => diffDays(r.at, today) < 7)) add({ key: 'review', kind: 'review', title: 'Покажи технику', text: 'Сними удары или упражнение. Скажу, что хорошо, а что исправить.', btn: 'Разобрать' });
  const st = dayStat(s, today);
  out.push({ key: 'done', kind: 'done', title: live && st.total && st.done === st.total ? 'День закрыт на 100%' : 'На сейчас всё', text: worked ? 'Тренировка сделана. Отдохни, поешь и ложись вовремя.' : 'Отдохни от экрана. Вернёшься, скажу, что дальше.', btn: '' });
  return out;
}
