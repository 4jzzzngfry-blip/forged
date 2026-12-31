import { useSyncExternalStore } from 'react';
import type { AppState, DayRecord, DiaryEntry, Habit, LogEntry, Meta, PlanParams, ScheduleItem, Settings, Task } from './types.ts';
import { loadAll, saveDiff } from './db.ts';
import { slotsOf, type DaySlot, type SlotsValue } from './slots.ts';
import { TOTAL_DAYS, addDays, dayNumber, diffDays, endDate, stageOf, todayIso, weekday } from './dates.ts';
import { buildGoals, buildHabits, buildPlan, buildSchedule, deriveParams, generateTasks, uid } from './plan.ts';
import { visible } from '../data/questions.ts';
import { STAGES } from '../data/areas.ts';

export const defaultSettings: Settings = { notifications: false, morning: '08:00', evening: '21:00', haptics: true, motion: true };
export const emptyState = (): AppState => ({
  meta: { id: 'app', schema: 1, startDate: todayIso(), promise: '', onboarded: false, answers: {}, settings: { ...defaultSettings } },
  draft: null, plan: null, habits: [], schedule: [], goals: [], log: [], days: {},
});

let state: AppState = emptyState();
let today = todayIso();
let ready = false;
let error: string | null = null;
const subs = new Set<() => void>();
let snap: { state: AppState; today: string; ready: boolean; error: string | null } = { state, today, ready, error };
const emit = () => { snap = { state, today, ready, error }; subs.forEach(f => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getSnap = () => snap;
export const useApp = () => useSyncExternalStore(subscribe, getSnap);

let queue: Promise<unknown> = Promise.resolve();
export function update(fn: (s: AppState) => AppState) {
  const prev = state;
  state = fn(prev);
  if (state === prev) return;
  const next = state;
  queue = queue.then(() => saveDiff(prev, next)).then(() => { if (error) { error = null; emit(); } }).catch(e => {
    console.error(e);
    error = 'Не удалось сохранить данные на устройстве. Освободи место и сделай резервную копию.';
    emit();
  });
  emit();
}
export const flushed = () => queue;

export async function init() {
  try {
    const d = await loadAll();
    const e = emptyState();
    state = { ...e, ...d, meta: { ...e.meta, ...(d.meta ?? {}), settings: { ...defaultSettings, ...(d.meta?.settings ?? {}) } } } as AppState;
  } catch (x) {
    console.error(x);
    error = 'Хранилище устройства недоступно. Возможно, включён приватный режим браузера.';
  }
  ready = true;
  rollover();
  emit();
}

/* ---------- Выборки ---------- */

export const habitOn = (h: Habit, date: string) => h.from <= date && (!h.archivedOn || date < h.archivedOn) && h.days.includes(weekday(date));

export function habitsFor(s: AppState, date: string): Habit[] {
  const sn = s.days[date]?.snap;
  return sn ? sn.h.map(id => s.habits.find(h => h.id === id)).filter((h): h is Habit => !!h) : s.habits.filter(h => habitOn(h, date));
}
export function itemOn(s: AppState, x: ScheduleItem, date: string): boolean {
  if (x.date) return x.date === date;
  const n = dayNumber(s.meta.startDate, date);
  if (n < 1 || n > TOTAL_DAYS) return false;
  if (x.from && date < x.from) return false;
  if (x.until && date >= x.until) return false;
  if (x.stage && stageOf(n) !== x.stage) return false;
  return !!x.days?.includes(weekday(date));
}
export const itemsFor = (s: AppState, date: string) => s.schedule.filter(x => itemOn(s, x, date)).sort((a, b) => a.start.localeCompare(b.start));
export const counted = (x: ScheduleItem) => !x.fixed && x.category !== 'reminder';
export const tasksFor = (s: AppState, date: string): Task[] => s.days[date]?.tasks ?? (s.plan ? generateTasks(s.plan, s.meta.startDate, date) : []);

export interface DayStat { done: number; total: number; pct: number; h: [number, number]; t: [number, number]; s: [number, number]; rest: boolean }
export function dayStat(s: AppState, date: string): DayStat {
  const r = s.days[date];
  const hs = habitsFor(s, date).map(h => h.id);
  const ss = r?.snap ? r.snap.s.map(x => x.id) : itemsFor(s, date).filter(counted).map(x => x.id);
  const ts = tasksFor(s, date);
  const h: [number, number] = [hs.filter(id => r?.habits[id]).length, hs.length];
  const t: [number, number] = [ts.filter(x => x.done).length, ts.length];
  const e: [number, number] = [ss.filter(id => r?.sessions[id]).length, ss.length];
  const done = h[0] + t[0] + e[0], total = h[1] + t[1] + e[1];
  return { done, total, pct: total ? Math.round(done / total * 100) : 0, h, t, s: e, rest: !!r?.rest };
}

export interface RangeStat { days: { date: string; pct: number; rest: boolean; future: boolean; st: DayStat }[]; pct: number; h: [number, number]; t: [number, number]; s: [number, number]; active: number; workouts: number }
export function rangeStat(s: AppState, from: string, to: string, now: string): RangeStat {
  const lo = s.meta.startDate, hi = endDate(lo);
  const days: RangeStat['days'] = [];
  const h: [number, number] = [0, 0], t: [number, number] = [0, 0], e: [number, number] = [0, 0];
  let active = 0, workouts = 0, done = 0, total = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const inside = d >= lo && d <= hi;
    const future = d > now || !inside;
    const st = future ? { done: 0, total: 0, pct: 0, h: [0, 0], t: [0, 0], s: [0, 0], rest: false } as DayStat : dayStat(s, d);
    days.push({ date: d, pct: st.pct, rest: st.rest, future, st });
    if (future) continue;
    workouts += workoutsDone(s, d);
    if (st.done) active++;
    ([[h, st.h], [t, st.t], [e, st.s]] as const).forEach(([x, y]) => { x[0] += y[0]; x[1] += st.rest ? y[0] : y[1]; });
    done += st.done;
    total += st.rest ? st.done : st.total; // день отдыха не портит процент
  }
  return { days, pct: total ? Math.round(done / total * 100) : 0, h, t, s: e, active, workouts };
}
function workoutsDone(s: AppState, date: string) {
  const r = s.days[date];
  if (!r) return 0;
  if (r.snap) return r.snap.s.filter(x => x.c === 'workout' && r.sessions[x.id]).length;
  return s.schedule.filter(x => x.category === 'workout' && r.sessions[x.id] && itemOn(s, x, date)).length;
}

const isRest = (s: AppState, d: string) => !!s.days[d]?.rest;
export function habitStreak(s: AppState, h: Habit, now: string): { cur: number; best: number; done: number; total: number } {
  let run = 0, best = 0, done = 0, total = 0;
  const from = h.from > s.meta.startDate ? h.from : s.meta.startDate;
  for (let d = from; d <= now; d = addDays(d, 1)) {
    const sn = s.days[d]?.snap;
    if (sn ? !sn.h.includes(h.id) : !habitOn(h, d)) continue;
    const ok = !!s.days[d]?.habits[h.id];
    if (ok) { run++; done++; total++; best = Math.max(best, run); }
    else if (d !== now && !isRest(s, d)) { run = 0; total++; }
  }
  return { cur: run, best, done, total };
}
/** Серия дней, закрытых минимум наполовину */
export function dayStreak(s: AppState, now: string) {
  let run = 0, best = 0;
  const end = endDate(s.meta.startDate) < now ? endDate(s.meta.startDate) : now;
  for (let d = s.meta.startDate; d <= end; d = addDays(d, 1)) {
    if (dayStat(s, d).pct >= 50) best = Math.max(best, ++run);
    else if (d !== now && !isRest(s, d)) run = 0;
  }
  return { cur: run, best };
}

/* ---------- Действия ---------- */

const blank = (date: string): DayRecord => ({ date, habits: {}, sessions: {} });
const withDay = (s: AppState, date: string, fn: (d: DayRecord) => DayRecord): AppState => ({ ...s, days: { ...s.days, [date]: fn(s.days[date] ?? blank(date)) } });
const logged = (s: AppState, kind: LogEntry['kind'], text: string): AppState => ({ ...s, log: [{ id: uid(), ts: Date.now(), kind, text }, ...s.log].slice(0, 1500) });
const setMeta = (s: AppState, m: Partial<Meta>): AppState => ({ ...s, meta: { ...s.meta, ...m } });

/** Фиксирует прошедшие дни: что было запланировано, то и остаётся в истории */
function finalize(s: AppState, now: string): AppState {
  if (!s.meta.onboarded || !s.plan) return s;
  const end = endDate(s.meta.startDate);
  let days = s.days, changed = false;
  for (let d = s.meta.startDate; d < now && d <= end; d = addDays(d, 1)) {
    if (days[d]?.snap) continue;
    if (!changed) { days = { ...days }; changed = true; }
    days[d] = {
      ...(s.days[d] ?? blank(d)),
      tasks: tasksFor(s, d),
      snap: { h: s.habits.filter(h => habitOn(h, d)).map(h => h.id), s: itemsFor(s, d).filter(counted).map(x => ({ id: x.id, c: x.category, t: x.title })) },
    };
  }
  return changed ? { ...s, days } : s;
}

function rollover() {
  today = todayIso();
  update(s => {
    let n = finalize(s, today);
    if (!n.meta.onboarded) return n;
    const day = dayNumber(n.meta.startDate, today);
    const st = stageOf(Math.min(TOTAL_DAYS, Math.max(1, day)));
    const seen = n.meta.settings.seenStage ?? 1;
    for (let k = seen + 1; k <= st; k++) if (!n.log.some(l => l.id === `stage-${n.meta.startDate}-${k}`)) {
      n = { ...n, log: [{ id: `stage-${n.meta.startDate}-${k}`, ts: Date.now(), kind: 'stage', text: `Начался этап ${k}: ${STAGES[k - 1].title.toLowerCase()}` }, ...n.log] };
    }
    return n;
  });
}
/** Вызывается по таймеру и при возвращении в приложение */
export function tick() { if (ready && todayIso() !== today) { rollover(); emit(); } }

export const actions = {
  settings: (p: Partial<Settings>) => update(s => setMeta(s, { settings: { ...s.meta.settings, ...p } })),
  info: (x: { name: string; age: string; future: string }) => update(s => logged(setMeta(s, { answers: { ...s.meta.answers, ...x } }), 'system', 'Изменена личная информация')),
  /** Расписание, которое пользователь написал словами: план перестраивается вокруг него */
  compose: (x: { slots: DaySlot[]; wake: string; bed: string; busy: [string, string] | null }) => update(s => {
    const a = s.meta.answers, weekly = x.slots.filter(y => !y.date).map(({ guess: _g, date: _d, ...y }) => y);
    const train = weekly.filter(y => y.kind === 'workout'), n = train.reduce((k, y) => k + y.days.length, 0);
    const answers = {
      ...a, wake: x.wake, bed: x.bed, ...(x.busy ? { busyStart: x.busy[0], busyEnd: x.busy[1] } : {}),
      trainAt: { days: [], time: '18:00', ...a.trainAt, text: '', slots: train }, busyMore: { days: [], time: '', text: '', slots: weekly.filter(y => y.kind !== 'workout') },
      ...(train.length && a.sportNow?.v?.[0] === 'never' ? { sportNow: { v: ['some'] } } : {}),
    };
    const p = s.plan!.params;
    const params = { ...p, wake: x.wake, bed: x.bed, workoutsPerWeek: n || (slotsOf(a, 'trainAt').length ? 3 : p.workoutsPerWeek) };
    const once: ScheduleItem[] = x.slots.filter(y => y.date).map(y => ({ id: uid(), title: y.name.trim(), category: y.kind === 'busy' ? 'personal' : y.kind, start: y.time, duration: y.min, date: y.date, reminder: true, before: 10, source: 'user', note: '' }));
    const b = applyPlan(setMeta(s, { answers }), params);
    return logged({ ...b, schedule: [...once, ...b.schedule] }, 'schedule', 'Расписание собрано по твоему описанию');
  }),
  chooseStart: (startDate: string) => update(s => setMeta(s, { startDate })),
  promise: (promise: string) => update(s => setMeta(s, { promise })),

  startSurvey: (retake: boolean, full = false) => update(s => ({ ...s, draft: { answers: retake ? s.meta.answers : {}, index: 0, started: true, full } })),
  fullSurvey: () => update(s => ({ ...s, draft: { answers: s.draft?.answers ?? {}, index: 0, started: true, full: true } })),
  draft: (answers: Record<string, any>, index: number) => update(s => ({ ...s, draft: { answers, index, started: true, full: s.draft?.full } })),
  cancelSurvey: () => update(s => ({ ...s, draft: null })),

  finishSurvey: () => update(s => {
    const raw = s.draft!.answers;
    const answers = Object.fromEntries(visible(raw).map(q => [q.id, raw[q.id] ?? (s.draft!.full ? q.def : undefined)]).filter(([, v]) => v !== undefined));
    const retake = s.meta.onboarded;
    const params = deriveParams(answers);
    if (retake) {
      let n = applyPlan({ ...setMeta(s, { answers }), draft: null }, params);
      const known = new Set(n.goals.map(g => g.title.toLowerCase()));
      const fresh = buildGoals(answers).filter(g => !known.has(g.title.toLowerCase()));
      const goals = n.goals.map(g => ({ ...g, main: g.title.toLowerCase() === String(answers.mainGoal).trim().toLowerCase() }));
      n = { ...n, goals: [...goals, ...fresh] };
      return logged(n, 'plan', 'Анкета пройдена заново, план обновлён');
    }
    const start = s.meta.startDate > todayIso() ? s.meta.startDate : todayIso();
    const n: AppState = {
      ...setMeta(s, { answers, onboarded: true, startDate: start, settings: { ...s.meta.settings, seenStage: 1, seenFinish: false } }),
      draft: null, days: {},
      plan: buildPlan(params, answers), habits: buildHabits(params, answers, start), schedule: buildSchedule(params, answers), goals: buildGoals(answers),
    };
    return logged(n, 'plan', 'Создан индивидуальный план на 365 дней');
  }),

  rebuild: (params: PlanParams, trainAt?: SlotsValue) => update(s => logged(applyPlan(trainAt ? setMeta(s, { answers: { ...s.meta.answers, trainAt } }) : s, params), 'plan', 'План изменён в настройках')),

  toggleHabit: (id: string, date: string) => update(s => withDay(s, date, d => ({ ...d, habits: flip(d.habits, id) }))),
  toggleSession: (id: string, date: string) => update(s => withDay(s, date, d => ({ ...d, sessions: flip(d.sessions, id) }))),
  rest: (date: string, rest: boolean) => update(s => withDay(s, date, d => ({ ...d, rest }))),
  diary: (date: string, id: string, x: DiaryEntry) => update(s => withDay(s, date, d => ({ ...d, diary: { ...d.diary, [id]: x } }))),
  note: (date: string, note: string) => update(s => withDay(s, date, d => ({ ...d, note }))),

  toggleTask: (id: string, date: string) => update(s => withDay(s, date, d => ({ ...d, tasks: tasksFor(s, date).map(t => t.id === id ? { ...t, done: !t.done, doneAt: t.done ? undefined : Date.now() } : t) }))),
  saveTask: (date: string, title: string, id?: string) => update(s => withDay(s, date, d => ({
    ...d, tasks: id ? tasksFor(s, date).map(t => t.id === id ? { ...t, title } : t) : [...tasksFor(s, date), { id: uid(), title, done: false, source: 'user' }],
  }))),
  removeTask: (date: string, id: string) => update(s => withDay(s, date, d => ({ ...d, tasks: tasksFor(s, date).filter(t => t.id !== id) }))),
  moveTask: (from: string, to: string, id: string) => update(s => {
    const t = tasksFor(s, from).find(x => x.id === id);
    if (!t || from === to) return s;
    const n = withDay(s, from, d => ({ ...d, tasks: tasksFor(s, from).filter(x => x.id !== id) }));
    return withDay(n, to, d => ({ ...d, tasks: [...tasksFor(n, to), { ...t, id: uid(), done: false, doneAt: undefined }] }));
  }),
  /** Копирует несделанное за вчера на сегодня; история вчерашнего дня не меняется */
  carry: (from: string, to: string) => update(s => {
    const have = new Set(tasksFor(s, to).map(t => t.title));
    const left = tasksFor(s, from).filter(t => !t.done && !have.has(t.title) && !/:(wk|cp)$/.test(t.id));
    const n = withDay(s, to, d => ({ ...d, tasks: [...tasksFor(s, to), ...left.map(t => ({ ...t, id: uid() }))] }));
    return setMeta(n, { settings: { ...n.meta.settings, carryDismissed: to } });
  }),

  saveHabit: (h: Habit, isNew: boolean) => update(s => logged(
    { ...s, habits: isNew ? [...s.habits, h] : s.habits.map(x => x.id === h.id ? { ...h, edited: true } : x) },
    'habit', `${isNew ? 'Новая привычка' : 'Изменена привычка'}: ${h.title}`)),
  archiveHabit: (id: string) => update(s => {
    const h = s.habits.find(x => x.id === id)!;
    return logged({ ...s, habits: s.habits.map(x => x.id === id ? { ...x, archivedOn: today, edited: true } : x) }, 'habit', `Завершена привычка: ${h.title}`);
  }),
  restoreHabit: (id: string) => update(s => logged({ ...s, habits: s.habits.map(x => x.id === id ? { ...x, archivedOn: undefined, from: x.from > today ? x.from : today } : x) }, 'habit', `Возвращена привычка: ${s.habits.find(x => x.id === id)!.title}`)),

  saveItem: (x: ScheduleItem, isNew: boolean) => update(s => logged(
    { ...s, schedule: isNew ? [...s.schedule, x] : s.schedule.map(y => y.id === x.id ? { ...x, source: 'user' } : y) },
    'schedule', `${isNew ? 'Добавлено в расписание' : 'Изменено в расписании'}: ${x.title}`)),
  removeItem: (id: string) => update(s => logged({ ...s, schedule: s.schedule.filter(x => x.id !== id) }, 'schedule', `Удалено из расписания: ${s.schedule.find(x => x.id === id)?.title}`)),

  saveGoal: (id: string | null, title: string, why: string) => update(s => logged(
    { ...s, goals: id ? s.goals.map(g => g.id === id ? { ...g, title, why } : g) : [...s.goals, { id: uid(), title, why, progress: 0, done: false, createdAt: Date.now() }] },
    'goal', `${id ? 'Изменена цель' : 'Новая цель'}: ${title}`)),
  goalProgress: (id: string, progress: number) => update(s => {
    const g = s.goals.find(x => x.id === id)!;
    const done = progress >= 100;
    const n = { ...s, goals: s.goals.map(x => x.id === id ? { ...x, progress, done, doneAt: done ? x.doneAt ?? Date.now() : undefined } : x) };
    return done && !g.done ? logged(n, 'goal', `Цель достигнута: ${g.title}`) : n;
  }),
  removeGoal: (id: string) => update(s => logged({ ...s, goals: s.goals.filter(g => g.id !== id) }, 'goal', `Удалена цель: ${s.goals.find(g => g.id === id)?.title}`)),

  stage: (no: number, fn: (x: NonNullable<AppState['plan']>['stages'][number]) => NonNullable<AppState['plan']>['stages'][number], text?: string) => update(s => {
    const n = { ...s, plan: { ...s.plan!, stages: s.plan!.stages.map(x => x.no === no ? fn(x) : x) } };
    return text ? logged(n, text.startsWith('Цель') ? 'goal' : 'plan', text) : n;
  }),

  startDate: (d: string) => update(s0 => { const s = shiftHabits(s0, d); return logged(finalize(setMeta(s, { startDate: d, settings: { ...s.meta.settings, seenStage: stageOf(Math.max(1, Math.min(365, dayNumber(d, today)))) } }), today), 'system', 'Изменена дата начала программы'); }),
  newYear: () => update(s => {
    const base = { ...s, days: Object.fromEntries(Object.entries(s.days).filter(([d]) => d !== today)), habits: s.habits.filter(h => !h.archivedOn) };
    const n = setMeta(base, { startDate: today, settings: { ...s.meta.settings, seenStage: 1, seenFinish: false } });
    return logged(applyPlan(n, s.plan!.params), 'system', 'Начат новый круг: 365 дней');
  }),
  replaceAll: (n: AppState) => { update(() => n); rollover(); },
  reset: () => update(() => emptyState()),
  log: (text: string) => update(s => logged(s, 'system', text)),
};

/** Если программа ещё не началась или переносится вперёд, привычки плана сдвигаются вместе с датой старта */
function shiftHabits(s: AppState, d: string): AppState {
  if (s.meta.startDate <= today && d <= today) return s;
  const by = diffDays(s.meta.startDate, d);
  return { ...s, habits: s.habits.map(h => h.source === 'plan' && !h.archivedOn ? { ...h, from: addDays(h.from, by) } : h) };
}

const flip = (m: Record<string, true>, id: string) => { const n = { ...m }; if (n[id]) delete n[id]; else n[id] = true; return n; };

/** Пересобирает план, сохраняя прогресс, историю и всё, что пользователь добавил или изменил сам */
function applyPlan(s0: AppState, params: PlanParams): AppState {
  const s = finalize(s0, today);
  const a = s.meta.answers, start = s.meta.startDate;
  const plan = buildPlan(params, a);
  s.plan?.stages.forEach((old, i) => {
    const st = plan.stages[i];
    const done = new Map(old.goals.filter(g => g.done).map(g => [g.title, g]));
    st.goals = st.goals.map(g => done.get(g.title) ?? g);
    const titles = new Set(st.goals.map(g => g.title));
    st.goals.push(...old.goals.filter(g => (g.done || g.id.startsWith('u_')) && !titles.has(g.title)));
    st.pool.push(...old.pool.filter(t => t.id.startsWith('u_')));
  });

  const want = buildHabits(params, a, start);
  const keep = new Set<string>();
  const habits = s.habits.map(h => {
    if (h.source === 'user' || h.edited) { if (h.key) keep.add(h.key); return h; }
    if (h.archivedOn) return h;
    const w = want.find(x => x.key === h.key);
    if (!w) return { ...h, archivedOn: today };
    keep.add(h.key!);
    return { ...w, id: h.id, from: h.from <= today ? h.from : w.from > today ? w.from : today };
  }).filter(h => !(h.archivedOn && h.from >= h.archivedOn && !Object.values(s.days).some(d => d.habits[h.id])));
  want.filter(w => !keep.has(w.key!)).forEach(w => habits.push({ ...w, from: w.from < today ? today : w.from }));

  const mine = s.schedule.filter(x => x.source === 'user');
  const schedule = [...mine, ...buildSchedule(params, a).filter(x => !mine.some(m => m.title === x.title && (!m.stage || m.stage === x.stage)))];
  // Отметки сегодняшних занятий переносим на такие же занятия нового расписания
  const r = s.days[today];
  let days = s.days;
  if (r) {
    const sessions: Record<string, true> = {}, diary: NonNullable<DayRecord['diary']> = {};
    for (const id of new Set([...Object.keys(r.sessions), ...Object.keys(r.diary ?? {})])) {
      const old = s.schedule.find(x => x.id === id);
      const now = schedule.find(x => x.id === id) ?? schedule.find(x => x.title === old?.title && x.stage === old?.stage && x.days?.includes(weekday(today)));
      if (now && r.sessions[id]) sessions[now.id] = true;
      if (r.diary?.[id]) diary[now?.id ?? id] = r.diary[id];
    }
    let tasks = r.tasks;
    if (tasks) {
      const kept = tasks.filter(t => t.done || t.source === 'user');
      const got = kept.filter(t => t.source === 'plan').length;
      const titles = new Set(kept.map(t => t.title));
      const fresh = generateTasks(plan, start, today).filter(t => !titles.has(t.title));
      tasks = [...kept, ...fresh.slice(0, Math.max(0, fresh.length - got))];
    }
    days = { ...s.days, [today]: { ...r, sessions, tasks, ...(r.diary ? { diary } : {}) } };
  }
  return { ...s, plan, habits, schedule, days };
}
