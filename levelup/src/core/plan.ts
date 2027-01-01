import { ACQUIRE, JOINT_SPEC, QUIT, RITUALS, type Opt } from '../data/survey.ts';
import { TPL, maxDays, tplById } from '../data/fitness.ts';
import * as M from '../data/steps.ts';
import { add, diff, dow, hhmm, mins, monday } from './dates.ts';
import type { Goal, Habit, ISO, Session, Skill, Step, Survey, User, UserId, WKind } from './types.ts';

type New<T> = Omit<T, 'upd'>;
export interface Plan { habits: New<Habit>[]; sessions: New<Session>[]; steps: New<Step>[]; goals: New<Goal>[]; skills: New<Skill>[] }
const ALL = [0, 1, 2, 3, 4, 5, 6];

const at = (s: Survey, o: Pick<Opt, 'at' | 'off'>) => hhmm(Math.min(1439, ({ wake: mins(s.wake), day: 13 * 60, eve: 18 * 60, bed: mins(s.bed) < 720 ? mins(s.bed) + 1440 : mins(s.bed) })[o.at] + o.off));
/** Утренняя программа: семь шагов от времени подъёма. Прохладный душ выключен, его включают только по желанию */
function morning(u: User): Omit<New<Habit>, 'start' | 'order'>[] {
  const w = mins(u.survey.wake), h = (key: string, title: string, icon: string, off: number, minutes: number, note: string, x: Partial<Habit> = {}) => ({ id: `${u.id}-m-${key}`, user: u.id, title, icon, group: 'morning' as const, time: hhmm(w + off), days: ALL, on: true, minutes, note, key, ...x });
  return [
    h('wake', 'Проснуться вовремя', 'sun', 0, 1, `Подъём в ${u.survey.wake}. Не получилось ровно? Ничего, день только начался`), h('glass', 'Выпить стакан воды', 'droplet', 2, 1, 'Отметка добавит стакан к дневной цели'), h('warmup', 'Лёгкая разминка', 'activity', 5, 5, 'Плечи, шея, спина, колени. Мягко и без рывков'),
    h('wash', 'Умыться и почистить зубы', 'sparkles', 12, 5, 'Две минуты на зубы'), h('shower', 'Комфортный душ', 'shower', 18, 8, 'Тёплая вода, приятная тебе'),
    h('cold', 'Прохладное завершение душа', 'snow', 25, 1, 'Только по желанию. Пропускай при простуде, проблемах с сердцем и просто если не хочется', { optional: true, on: false }),
    h('breakfast', 'Полезный завтрак', 'egg', 28, 15, 'Выбери в библиотеке то, что любишь'), h('smoothie', 'Утренний смузи', 'cup', 40, 5, 'Тридцать рецептов в разделе «Питание»'),
  ];
}
/** Шаблоны недели по числу занятий: нагрузка чередуется с лёгкими днями */
const WEEK: Record<number, WKind[]> = { 1: ['strength'], 2: ['strength', 'cardio'], 3: ['strength', 'cardio', 'strength'], 4: ['strength', 'cardio', 'strength', 'mobility'], 5: ['strength', 'cardio', 'strength', 'stretch', 'cardio'] };
export function sessions(u: User, start: ISO, from: ISO, to: ISO): New<Session>[] {
  const s = u.survey, days = [...s.trainDays].sort((a, b) => a - b).slice(0, maxDays(u.age, s.exp)); if (!days.length) return [];
  let kinds = [...WEEK[days.length]];
  const g = s.fitGoals, has = (x: string) => (g as string[]).includes(x);
  if (has('endurance') && !has('strength')) kinds = kinds.map((k, i) => (k === 'strength' && i > 0 ? 'cardio' : k));
  if ((has('mobility') || has('posture')) && !has('strength')) kinds = kinds.map((k, i) => (i === kinds.length - 1 ? 'mobility' : k));
  // Три дня подряд: средний всегда лёгкий
  days.forEach((d, i) => { if (i > 1 && days[i - 1] === d - 1 && days[i - 2] === d - 2 && kinds[i - 1] !== 'mobility') kinds[i - 1] = 'stretch'; });
  const place = (w: number, i: number): 'home' | 'gym' => (u.age < 13 || s.place === 'home' ? 'home' : s.place === 'gym' ? 'gym' : (w + i) % 2 ? 'home' : 'gym');
  const out: New<Session>[] = [], count: Record<string, number> = {}, base = s.exp === 'none' ? 0 : s.exp === 'some' ? 1 : 2, cap = u.age < 13 || u.age >= 60 ? 2 : u.age < 18 ? 3 : 4, w0 = monday(start);
  for (let d = start; d <= to; d = add(d, 1)) {
    const i = days.indexOf(dow(d)); if (i < 0) continue;
    const w = Math.floor(diff(w0, d) / 7), light = w % 4 === 3, pl = place(w, i), kind = light && kinds[i] === 'cardio' ? 'recovery' : kinds[i];
    let pool = TPL.filter(t => t.kind === kind && (t.place === 'any' || t.place === pl) && (!t.minAge || u.age >= t.minAge) && t.id !== 'home-db' && t.id !== 'evening');
    const fit = pool.filter(t => t.goals.some(x => g.includes(x))); if (fit.length > 1) pool = fit;
    if (s.limits.some(l => l === 'knees' || l === 'heart' || l === 'asthma')) { const calm = pool.filter(t => t.id !== 'run-int' && t.id !== 'circuit'); if (calm.length) pool = calm; }
    const n = count[kind] = (count[kind] ?? -1) + 1, t = pool[n % pool.length]; if (!t || d < from) continue;
    const level = Math.max(0, Math.min(cap, base + Math.floor(w / 10)) - (light ? 1 : 0));
    out.push({ id: `${u.id}-w-${d}`, user: u.id, date: d, time: s.trainTime, tpl: t.id, title: t.t, kind: t.kind, place: pl, minutes: t.min, level, status: 'plan', auto: true, note: light ? 'Лёгкая неделя: нагрузка меньше, чтобы тело восстановилось' : undefined });
  }
  return out;
}
/** 365 личных шагов: у каждого дня недели своя тема, тексты собраны из ответов анкеты */
export function steps(u: User, start: ISO): New<Step>[] {
  const s = u.survey, skills = s.skills.length ? s.skills : ['Новый навык'], n: Record<string, number> = {}, off = u.id === 'dad' ? 5 : 0;
  const pick = (k: string, l: [string, string][], xs?: string[], shift = off) => { const i = n[k] = (n[k] ?? -1) + 1, [t, w] = l[(Math.floor(i / (xs?.length || 1)) + shift) % l.length]; return [t.replace('{x}', xs?.[i % xs.length] ?? ''), w] as const; };
  return Array.from({ length: 365 }, (_, i) => {
    const date = add(start, i), d = dow(date); let r: readonly [string, string];
    if (i === 0) r = ['Запиши, зачем тебе этот год', 'Причина поможет в трудные дни'] as const;
    else if (i === 364) r = ['Подведи итоги года и отпразднуйте вместе', 'Ты прошёл все 365 дней. Это было непросто'] as const;
    else r = d === 0 ? pick('skill', M.SKILL, skills, 0) : d === 1 ? pick('health', M.HEALTH) : d === 2 ? (s.quit.length && (!s.changes.length || i % 14 < 7) ? pick('quit', M.QUITS, s.quit, 0) : s.changes.length ? pick('change', M.CHANGE, s.changes, 0) : pick('mind2', M.MIND, undefined, 13)) : d === 3 ? pick('mind', M.MIND) : d === 4 ? pick('money', M.MONEY) : d === 5 ? pick('joint', M.TOGETHER, undefined, 0) : pick('review', M.REVIEW, undefined, 0);
    return { id: `${u.id}-d-${i + 1}`, user: u.id, date, n: i + 1, area: i === 0 || i === 364 ? 'Веха' : M.AREA[d], title: r[0], why: r[1], joint: d === 5 || undefined };
  });
}
const clean = (l: string[]) => [...new Set(l.map(x => x.trim()).filter(Boolean))];
/** Привычки: утро с первого дня, остальные добавляются по одной, чтобы не перегрузить */
export function habits(u: User, start: ISO): New<Habit>[] {
  const s = u.survey, out: New<Habit>[] = morning(u).map((h, i) => ({ ...h, start, order: i }));
  const ids = new Set<string>(); let n = 0;
  const put = (o: Opt & { swap?: string }, wave: number) => {
    const title = o.swap ?? o.t, slug = `${u.id}-h-${title.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').slice(0, 40)}`; if (ids.has(slug)) return; ids.add(slug);
    if (o.key && out.some(h => h.key === o.key)) return;
    out.push({ id: slug, user: u.id, title, icon: o.i, group: o.g, time: at(s, o), days: o.days ?? ALL, start: add(start, wave), on: true, minutes: o.min, note: o.note ?? (o.swap ? `Вместо: ${o.t.toLowerCase()}` : undefined), key: o.key, order: 20 + n++ });
  };
  const find = (l: (Opt & { swap?: string })[], t: string, g: Opt['g']): Opt & { swap?: string } => l.find(o => o.t === t) ?? (g === 'quit' ? { t, swap: `День без: ${t.toLowerCase()}`, i: 'shield', g, at: 'day', off: 0 } : { t, i: 'star', g, at: 'eve', off: 0 });
  const acq = clean(s.acquire).map(t => find(ACQUIRE, t, 'mind')), quit = clean(s.quit).map(t => find(QUIT, t, 'quit')), rit = clean(s.rituals).map(t => find(RITUALS, t, 'evening'));
  if (s.skills.includes('Английский') && !acq.some(o => o.key === 'english')) acq.push(ACQUIRE.find(o => o.key === 'english')!);
  if (s.skills.some(x => x !== 'Английский') && !acq.some(o => o.key === 'skill')) acq.push(ACQUIRE.find(o => o.key === 'skill')!);
  const mix: (Opt & { swap?: string })[] = []; for (let i = 0; i < Math.max(acq.length, quit.length, rit.length); i++) [acq[i], quit[i], rit[i]].forEach(o => o && mix.push(o));
  mix.forEach((o, i) => put(o, i < 3 ? 0 : (i - 2) * 7));
  put({ t: 'Вечерняя рефлексия', i: 'moon', g: 'evening', at: 'bed', off: -35, min: 5, key: 'reflect' }, 0);
  return out;
}
export function goals(u: User): New<Goal>[] {
  const s = u.survey, r: New<Goal>[] = [], g = (area: Goal['area'], title: string, target: number, unit: string, i: number) => r.push({ id: `${u.id}-g-${area}-${i}`, user: u.id, area, title, target, unit, value: 0 });
  s.changes.forEach((t, i) => g('life', t, 10, 'баллов', i)); s.skills.forEach((t, i) => g('skill', t, 50, 'часов', i));
  const F: Record<string, string> = { strength: 'Силовые занятия за год', endurance: 'Кардио-занятия за год', mobility: 'Занятия на гибкость', energy: 'Активные занятия за год', posture: 'Занятия для осанки', sport: 'Занятия для своего спорта' };
  const perWeek = Math.min(s.trainDays.length, maxDays(u.age, s.exp));
  s.fitGoals.forEach((f, i) => perWeek && g('fitness', F[f], Math.max(12, Math.round(perWeek * 52 / Math.max(1, s.fitGoals.length) / 10) * 10), 'занятий', i));
  return r;
}
export const jointGoals = (titles: string[]): New<Goal>[] => clean(titles).map(t => { const p = JOINT_SPEC[t] ?? { target: 10, unit: 'раз', area: 'life' as const }; return { id: `both-g-${t.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').slice(0, 50)}`, user: 'both' as const, title: t, target: p.target, unit: p.unit, area: p.area, value: 0, by: {} }; });
export function build(u: User, start: ISO): Plan {
  return { habits: habits(u, start), sessions: sessions(u, start, start, add(start, 364)), steps: steps(u, start), goals: goals(u), skills: u.survey.skills.map((t, i) => ({ id: `${u.id}-s-${i}`, user: u.id, title: t, weekly: u.age < 13 ? 45 : 60, kind: t === 'Английский' ? 'english' as const : 'skill' as const })) };
}
/** Рекомендуемый сон по возрасту, часы (AASM и National Sleep Foundation) */
export const sleepNorm = (age: number): [number, number] => (age < 13 ? [9, 12] : age < 18 ? [8, 10] : age < 65 ? [7, 9] : [7, 8]);
export const USERS: Record<UserId, string> = { son: 'Сын', dad: 'Папа' };
export const tplTitle = (id: string) => tplById[id]?.t ?? 'Тренировка';
