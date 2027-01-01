import { add, today } from './dates.ts';
import * as P from './plan.ts';
import { autoDone, day, all, get, mine, onDate, patch, put, raw, save, seal, setup, settings, toggle, uid, user, water } from './store.ts';
import type { Item } from './stats.ts';
import type { Goal, Habit, ISO, User, UserId } from './types.ts';

/** Отметка любого пункта плана */
export function mark(u: UserId, d: ISO, i: Pick<Item, 'kind' | 'id' | 'done'>, on = !i.done) {
  if (i.kind === 'habit') {
    const h = raw('habits', i.id); toggle(u, d, i.id, on);
    if (h?.key === 'glass') water(u, d, (day(u, d).water ?? 0) + (on ? 1 : -1));
    return;
  }
  if (i.kind === 'session') return finish(i.id, on);
  if (i.kind === 'event') { const e = get('events', i.id); return e && patch('events', i.id, { done: { ...e.done, [u]: on } }); }
  if (i.kind === 'task') return patch('tasks', i.id, { done: on });
  return toggle(u, d, i.kind === 'step' ? 'step' : `p:${i.id}`, on);
}
/** Завершает тренировку и двигает подходящую спортивную цель */
export function finish(id: string, on: boolean, x: Partial<{ feel: number; note: string; log: { ex: string; sets: { n: number; kg?: number }[] }[]; minutes: number }> = {}) {
  const s = get('sessions', id); if (!s) return;
  const was = s.status === 'done'; patch('sessions', id, { ...x, status: on ? 'done' : 'plan', doneAt: on ? Date.now() : undefined });
  if (was === on) return;
  const g = mine('goals', s.user, false).filter(g => g.area === 'fitness'), by = (re: RegExp) => g.find(y => re.test(y.title));
  const t = s.kind === 'strength' ? by(/силов/i) : s.kind === 'cardio' ? by(/кардио/i) : by(/гибкость|осанк/i), hit = t ?? by(/активные|спорта/i);
  if (hit) patch('goals', hit.id, { value: Math.max(0, hit.value + (on ? 1 : -1)) });
}
export const goalValue = (g: Goal) => (g.user === 'both' ? Object.values(g.by ?? {}).reduce((a, b) => a + (b ?? 0), 0) : g.value);
export function bumpGoal(g: Goal, u: UserId, n: number) {
  if (g.user === 'both') { const by = { ...g.by, [u]: Math.max(0, (g.by?.[u] ?? 0) + n) }; return patch('goals', g.id, { by, done: Object.values(by).reduce((a, b) => a + b, 0) >= g.target }); }
  const v = Math.max(0, g.value + n); return patch('goals', g.id, { value: v, done: v >= g.target });
}
/** Удаление привычки сохраняет её историю: она просто перестаёт действовать с сегодняшнего дня */
export const dropHabit = (h: Habit) => { seal(); return patch('habits', h.id, { gone: true }); };
/** Создаёт или обновляет профиль и весь его план на 365 дней */
export async function createUser(u: User, joint: string[], start: ISO) {
  const p = P.build(u, start), t = today();
  const have = new Set(all('goals').map(g => g.id));
  await save([{ t: 'users', rec: u }, ...p.habits.map(rec => ({ t: 'habits' as const, rec: { ...rec, start: rec.start < t && t > start ? add(t, Math.max(0, Math.round((+new Date(rec.start) - +new Date(start)) / 864e5))) : rec.start } })), ...p.sessions.filter(s => s.date >= t || start > t).map(rec => ({ t: 'sessions' as const, rec })), ...p.steps.map(rec => ({ t: 'steps' as const, rec })), ...p.goals.map(rec => ({ t: 'goals' as const, rec })), ...p.skills.map(rec => ({ t: 'skills' as const, rec })), ...P.jointGoals(joint).filter(g => !have.has(g.id)).map(rec => ({ t: 'goals' as const, rec }))]);
}
/** Пересобирает план по новым ответам: прошлое и свои записи не трогает, меняет только будущее */
export async function rebuild(u: User, what: { habits: boolean; train: boolean; steps: boolean }) {
  seal(); const st = settings().start, t = today(), from = t > st ? t : st, ops: Parameters<typeof save>[0] = [{ t: 'users', rec: u }], p = P.build(u, st);
  if (what.train) {
    const old = all('sessions').filter(s => s.user === u.id && s.auto && s.status === 'plan' && s.date >= from), ids = new Set<string>();
    P.sessions(u, st, from, add(st, 364)).forEach(rec => { if (raw('sessions', rec.id)?.status === 'done') return; ids.add(rec.id); ops.push({ t: 'sessions', rec }); });
    old.filter(s => !ids.has(s.id)).forEach(s => ops.push({ t: 'sessions', rec: { ...s, gone: true } }));
  }
  if (what.habits) {
    const ids = new Set(p.habits.map(h => h.id));
    const before = new Set(user(u.id) ? P.habits(user(u.id)!, st).map(h => h.id) : []);
    p.habits.forEach(h => { const o = get('habits', h.id); if (!o && raw('habits', h.id) && before.has(h.id)) return; /* удалено вручную */ ops.push({ t: 'habits', rec: o ? { ...o, time: h.time, note: h.note } : { ...h, start: h.start < from ? from : h.start } }); });
    mine('habits', u.id).filter(h => /-(h|m)-/.test(h.id) && !ids.has(h.id)).forEach(h => ops.push({ t: 'habits', rec: { ...h, gone: true } }));
    p.skills.forEach(s => !get('skills', s.id) && ops.push({ t: 'skills', rec: s })); p.goals.forEach(g => !get('goals', g.id) && ops.push({ t: 'goals', rec: g }));
  }
  if (what.steps) p.steps.filter(s => s.date >= from && !day(u.id, s.date).done.step).forEach(rec => ops.push({ t: 'steps', rec }));
  await save(ops);
}
export const addTask = (u: UserId, d: ISO, title: string) => put('tasks', { id: uid(), user: u, date: d, title, done: false });
/** Запись практики навыка; английский и навыки отмечают свои привычки */
export function practise(u: UserId, skill: string, minutes: number, note?: string, d: ISO = today()) {
  const s = get('skills', skill); put('practice', { id: uid(), user: u, skill, date: d, minutes, note }); autoDone(u, s?.kind === 'english' ? 'english' : 'skill', d);
  const g = mine('goals', u, false).find(g => g.area === 'skill' && g.title === s?.title && g.unit === 'часов');
  if (g) { const h = mine('practice', u).filter(p => p.skill === skill).reduce((n, p) => n + p.minutes, 0) / 60; patch('goals', g.id, { value: Math.round(h * 10) / 10 }); }
}
export const setStart = async (start: ISO) => {
  await setup({ start });
  for (const u of all('users')) { const p = P.build(u, start);
    await save([...onlyAuto(u.id).map(s => ({ t: 'sessions' as const, rec: { ...s, gone: true } })), ...p.sessions.filter(s => raw('sessions', s.id)?.status !== 'done').map(rec => ({ t: 'sessions' as const, rec })), ...p.steps.map(rec => ({ t: 'steps' as const, rec })),
      ...mine('habits', u.id).map(h => { const n = p.habits.find(x => x.id === h.id); return n ? { t: 'habits' as const, rec: { ...h, start: n.start } } : undefined; }).filter(x => !!x)]);
  }
};
const onlyAuto = (u: UserId) => all('sessions').filter(s => s.user === u && s.auto && s.status === 'plan');
export const addMeal = (u: UserId, d: ISO, r: { id: string; title: string; type: string }) => put('events', { id: uid(), user: u, date: d, time: ({ breakfast: '08:00', lunch: '13:00', dinner: '19:00', snack: '16:00', smoothie: '07:40' } as Record<string, string>)[r.type], title: r.title, kind: 'meal', recipe: r.id, done: {} });
export const mealsOn = (u: UserId, d: ISO) => onDate('events', u, d).filter(e => e.kind === 'meal');
export const nameOf = (u: UserId) => user(u)?.name ?? P.USERS[u];
