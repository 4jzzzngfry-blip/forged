import { add, diff, dow, monthEnd, range, today } from './dates.ts';
import { all, day, habitsOn, mine, onDate, settings, user } from './store.ts';
import type { ISO, UserId } from './types.ts';

export interface Item { key: string; kind: 'habit' | 'session' | 'event' | 'step' | 'task' | 'pill'; id: string; title: string; sub?: string; icon: string; time: string; done: boolean; counts: boolean; to?: string; color: string }
export const HUE: Record<string, string> = { morning: 'orange', health: 'teal', hygiene: 'blue', mind: 'purple', fitness: 'green', finance: 'yellow', home: 'brown', evening: 'indigo', quit: 'red', strength: 'green', cardio: 'red', mobility: 'teal', stretch: 'purple', recovery: 'blue', event: 'blue', meal: 'orange', joint: 'pink', study: 'purple', step: 'pink', task: 'blue', pill: 'teal' };
const ICON: Record<string, string> = { strength: 'dumbbell', cardio: 'heart', mobility: 'activity', stretch: 'stretch', recovery: 'leaf', event: 'calendar', meal: 'utensils', joint: 'users', study: 'book' };
const LINK: Record<string, string> = { read: 'mind/books', english: 'mind/english', journal: 'mind/diary', reflect: 'mind/evening', skill: 'mind/skills', water: 'health', breakfast: 'food/breakfast', smoothie: 'food/smoothie', money: 'money', warmup: 'morning' };

/** Всё, что запланировано на день, одним списком */
export function items(u: UserId, d: ISO): Item[] {
  const x = day(u, d), r: Item[] = [];
  for (const h of habitsOn(u, d)) r.push({ key: `h:${h.id}`, kind: 'habit', id: h.id, title: h.title, sub: h.note, icon: h.icon, time: h.time, done: !!x.done[h.id], counts: !h.optional, to: h.key ? LINK[h.key] : undefined, color: HUE[h.group] });
  for (const s of onDate('sessions', u, d)) if (s.status !== 'skip') r.push({ key: `s:${s.id}`, kind: 'session', id: s.id, title: s.title, sub: `${s.minutes} мин`, icon: ICON[s.kind], time: s.time, done: s.status === 'done', counts: true, to: `fit/session/${s.id}`, color: HUE[s.kind] });
  for (const e of onDate('events', u, d)) r.push({ key: `e:${e.id}`, kind: 'event', id: e.id, title: e.title, sub: e.note, icon: ICON[e.kind], time: e.time, done: !!e.done[u], counts: e.kind !== 'meal', to: e.recipe ? `food/r/${e.recipe}` : undefined, color: HUE[e.kind] });
  for (const s of onDate('steps', u, d)) r.push({ key: 'step', kind: 'step', id: s.id, title: s.title, sub: 'Шаг дня', icon: 'flag', time: '', done: !!x.done.step, counts: true, to: `plan/${d}`, color: 'pink' });
  for (const t of onDate('tasks', u, d)) r.push({ key: `t:${t.id}`, kind: 'task', id: t.id, title: t.title, sub: 'Цель дня', icon: 'target', time: '', done: t.done, counts: true, color: 'blue' });
  for (const p of mine('pills', u)) if (p.on) r.push({ key: `p:${p.id}`, kind: 'pill', id: p.id, title: p.title, sub: p.note || 'Напоминание', icon: 'pill', time: p.time, done: !!x.done[`p:${p.id}`], counts: false, color: 'teal' });
  return r.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}
export interface Stat { total: number; ok: number; pct: number; rest: boolean; live: boolean }
/** День учитывается, если он внутри программы и не в будущем */
export function stat(u: UserId, d: ISO): Stat {
  const s = settings(), from = [s.start, user(u)?.created ?? s.start].sort()[1], live = d >= from && d <= today();
  const l = items(u, d).filter(i => i.counts), ok = l.filter(i => i.done).length;
  return { total: l.length, ok, pct: l.length ? Math.round(ok / l.length * 100) : 0, rest: !!day(u, d).restDay, live };
}
export function sum(u: UserId, a: ISO, b: ISO) {
  const days = range(a, b).map(d => ({ d, ...stat(u, d) })), live = days.filter(x => x.live), t = today();
  // Незаконченный сегодняшний день не портит средний процент, пока есть другие дни
  const good = live.filter(x => !x.rest && x.total), past = good.filter(x => x.d !== t || x.pct === 100), cnt = past.length ? past : good;
  const ok = live.reduce((n, x) => n + x.ok, 0), total = cnt.reduce((n, x) => n + x.total, 0), okc = cnt.reduce((n, x) => n + x.ok, 0);
  return { days, live, ok, total, pct: total ? Math.round(okc / total * 100) : 0, full: cnt.filter(x => x.pct === 100).length };
}
export const week = (u: UserId, mon: ISO) => sum(u, mon, add(mon, 6));
export const month = (u: UserId, ym: string) => sum(u, `${ym}-01`, monthEnd(ym));
/** Серия привычки: пропускает дни, когда она не запланирована, и дни отдыха */
export function streak(u: UserId, id: string) {
  const s = settings(), t = today(); let cur = 0, best = 0, open = true, run = 0;
  for (let d = t; d >= s.start; d = add(d, -1)) {
    const x = day(u, d); if (!habitsOn(u, d).some(h => h.id === id)) continue;
    if (x.done[id]) { run++; if (open) cur = run; best = Math.max(best, run); }
    else if (d === t || x.restDay) continue;
    else { open = false; run = 0; }
  }
  return { cur, best };
}
/** Серия дней, где выполнено не меньше 60% плана */
export function dayStreak(u: UserId) {
  let n = 0;
  for (let d = today(); d >= settings().start; d = add(d, -1)) { const x = stat(u, d); if (!x.live) break; if (x.rest || !x.total) continue; if (x.pct >= 60) n++; else if (d !== today()) break; }
  return n;
}
export function habitRate(u: UserId, id: string, a: ISO, b: ISO) {
  let plan = 0, ok = 0; const t = today();
  for (const d of range(a, b > t ? t : b)) { if (!stat(u, d).live || !habitsOn(u, d).some(h => h.id === id)) continue; const x = day(u, d); if (x.done[id]) { plan++; ok++; } else if (!x.restDay) plan++; }
  return { plan, ok, pct: plan ? Math.round(ok / plan * 100) : 0 };
}
/** Числа отчёта за период */
export function report(u: UserId, a: ISO, b: ISO) {
  const s = sum(u, a, b), inR = (d: ISO) => d >= a && d <= b, ds = range(a, b).map(d => day(u, d)), avg = (l: number[]) => l.length ? l.reduce((x, y) => x + y, 0) / l.length : 0;
  const ses = mine('sessions', u).filter(x => inR(x.date)), done = ses.filter(x => x.status === 'done'), hs = new Map<string, string>();
  s.live.forEach(x => habitsOn(u, x.d).forEach(h => hs.set(h.id, h.title)));
  const habits = [...hs].map(([id, title]) => ({ id, title, ...habitRate(u, id, a, b) })).filter(h => h.plan).sort((x, y) => y.pct - x.pct);
  const sl = ds.filter(x => x.bed && x.wake).map(x => { const [bh, bm] = x.bed!.split(':').map(Number), [wh, wm] = x.wake!.split(':').map(Number); return (wh * 60 + wm - bh * 60 - bm + 1440) % 1440; });
  const passed = s.live.length || 1;
  return {
    ...s, habits, sessions: done.length, planned: ses.filter(x => x.status !== 'skip').length, trainMin: done.reduce((n, x) => n + x.minutes, 0), sleep: avg(sl), mood: avg(ds.flatMap(x => x.mood ?? [])), energy: avg(ds.flatMap(x => x.energy ?? [])),
    water: ds.reduce((n, x) => n + (x.water ?? 0), 0) / passed, study: mine('practice', u).filter(x => inR(x.date)).reduce((n, x) => n + x.minutes, 0),
    steps: ds.filter(x => x.done.step).length, entries: mine('entries', u).filter(x => inR(x.date)).length,
    saved: all('deposits').filter(x => x.user === u && inR(x.date)).reduce((n, x) => n + x.amount, 0),
  };
}
export const weekIndex = (d: ISO) => Math.floor(diff(add(settings().start, -dow(settings().start)), d) / 7);
