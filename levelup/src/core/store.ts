import { useSyncExternalStore } from 'react';
import { TABLES, readAll, replaceAll, write } from '../db/db.ts';
import { add, dow, range, today } from './dates.ts';
import type { DB, Day, Habit, ISO, Owner, Session, Settings, Table, User, UserId } from './types.ts';

type Mem = { [T in Table]: Map<string, DB[T]> };
const mem = Object.fromEntries(TABLES.map(t => [t, new Map()])) as unknown as Mem;
let ver = 0, loaded = false, failed = '';
const subs = new Set<() => void>();
const bump = () => { ver++; idx.clear(); subs.forEach(f => f()); };
/** Подписывает компонент на любые изменения базы */
export const useDB = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => ver);
export const isLoaded = () => loaded, loadError = () => failed;
export const onError = { fn: (_: string) => {} };
export const uid = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// ── чтение ──
export const get = <T extends Table>(t: T, id: string) => { const r = mem[t].get(id) as DB[T] | undefined; return r?.gone ? undefined : r; };
/** Запись вместе с удалёнными: нужна для названий в истории */
export const raw = <T extends Table>(t: T, id: string) => mem[t].get(id) as DB[T] | undefined;
const idx = new Map<string, unknown>();
const memo = <R,>(k: string, f: () => R): R => { if (!idx.has(k)) idx.set(k, f()); return idx.get(k) as R; };
export const all = <T extends Table>(t: T) => memo(t, () => [...mem[t].values()].filter(r => !r.gone) as DB[T][]);
type Owned = { [T in Table]: DB[T] extends { user: Owner } ? T : never }[Table];
export const mine = <T extends Owned>(t: T, u: UserId, both = true) => memo(`${t}/${u}/${both}`, () => (all(t) as (DB[T] & { user: Owner })[]).filter(r => r.user === u || (both && r.user === 'both')));
type Dated = { [T in Table]: DB[T] extends { user: Owner; date: ISO } ? T : never }[Table];
export const onDate = <T extends Dated>(t: T, u: UserId, d: ISO) => (memo(`${t}@${u}`, () => { const m = new Map<ISO, DB[T][]>(); (mine(t, u) as (DB[T] & { date: ISO })[]).forEach(r => { const a = m.get(r.date); if (a) a.push(r); else m.set(r.date, [r]); }); return m; }).get(d) ?? []);
const DEF: Settings = { id: 'main', upd: 0, start: '2027-01-01', active: 'son', currency: '₽', theme: 'auto', notify: false, lead: 0, ready: false };
export const settings = (): Settings => get('settings', 'main') ?? DEF;
export const user = (u: UserId = settings().active) => get('users', u) as User | undefined;
export const me = () => user()!;
export const other = (u: UserId): UserId => (u === 'son' ? 'dad' : 'son');

// ── запись ──
let queue: Promise<unknown> = Promise.resolve();
const chan = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('levelup365');
type Op = { [T in Table]: { t: T; rec: Omit<DB[T], 'upd'> & { upd?: number } } }[Table];
/** Сохраняет пачку записей: сразу в память, затем в базу */
export function save(ops: Op[]) {
  if (!ops.length) return queue;
  const at = Date.now(), list = ops.map(o => ({ t: o.t, rec: { ...o.rec, upd: at } }));
  list.forEach(o => (mem[o.t] as Map<string, unknown>).set(o.rec.id, o.rec)); bump();
  queue = queue.then(() => write(list)).then(() => chan?.postMessage(1)).catch(e => { console.error(e); onError.fn('Не удалось сохранить: проверьте свободное место на устройстве'); });
  return queue;
}
export const put = <T extends Table>(t: T, rec: Omit<DB[T], 'upd'>) => save([{ t, rec } as unknown as Op]);
export const patch = <T extends Table>(t: T, id: string, p: Partial<DB[T]>) => { const r = raw(t, id); return r ? put(t, { ...r, ...p }) : queue; };
/** Удаление помечает запись: так оно доходит и до второго телефона */
export const del = (t: Table, id: string) => patch(t, id, { gone: true });
export const undel = (t: Table, id: string) => patch(t, id, { gone: false });
export const setup = (p: Partial<Settings>) => put('settings', { ...settings(), ...p });
export const flushed = () => queue;

const fill = (data: Partial<{ [T in Table]: DB[T][] }>) => TABLES.forEach(t => { mem[t].clear(); data[t]?.forEach(r => (mem[t] as Map<string, unknown>).set(r.id, r)); });
export async function init() {
  try { fill(await readAll()); loaded = true; if (settings().ready) seal(); } catch (e) { console.error(e); failed = String((e as Error)?.message ?? e); }
  bump();
  chan?.addEventListener('message', async () => { await queue; fill(await readAll()); bump(); });
}
export const dump = () => Object.fromEntries(TABLES.map(t => [t, [...mem[t].values()]])) as unknown as { [T in Table]: DB[T][] };
export async function restore(data: Partial<{ [T in Table]: DB[T][] }>) { await queue; await replaceAll(data); fill(data); if (settings().ready) seal(); bump(); chan?.postMessage(1); }

// ── дни ──
export const dayId = (u: UserId, d: ISO) => `${u}|${d}`;
export const day = (u: UserId, d: ISO): Day => get('days', dayId(u, d)) ?? { id: dayId(u, d), upd: 0, user: u, date: d, done: {} };
export const setDay = (u: UserId, d: ISO, p: Partial<Day>) => put('days', { ...day(u, d), ...p });
const active = (h: Habit, d: ISO) => h.on && h.start <= d && (!h.end || h.end >= d) && h.days.includes(dow(d));
/** Привычки дня. Для прошедших дней список заморожен, поэтому правки привычек не меняют историю */
export const habitsOn = (u: UserId, d: ISO): Habit[] => {
  const s = day(u, d).plan?.ids;
  return (s ? s.map(i => raw('habits', i)).filter(h => !!h) : mine('habits', u).filter(h => active(h, d))).sort((a, b) => a.time.localeCompare(b.time) || a.order - b.order);
};
/** Замораживает состав прошедших дней программы */
export function seal() {
  const t = today(), st = settings().start, ops: Op[] = [];
  if (st >= t) return;
  for (const u of all('users')) for (const d of range(st > u.created ? st : u.created, add(t, -1))) {
    const x = day(u.id, d); if (x.plan) continue;
    const ids = mine('habits', u.id).filter(h => active(h, d)).map(h => h.id);
    ops.push({ t: 'days', rec: { ...x, plan: { total: ids.length, ok: ids.filter(i => x.done[i]).length, ids } } });
  }
  save(ops);
}
export const toggle = (u: UserId, d: ISO, key: string, on?: boolean) => {
  const x = day(u, d), done = { ...x.done }, v = on ?? !done[key];
  if (v) done[key] = Date.now(); else delete done[key];
  return setDay(u, d, { done });
};
/** Отмечает связанную привычку, когда дело сделано в другом разделе */
export const autoDone = (u: UserId, key: string, d: ISO = today(), on = true) => habitsOn(u, d).filter(h => h.key === key && !!day(u, d).done[h.id] !== on).forEach(h => toggle(u, d, h.id, on));
export function water(u: UserId, d: ISO, n: number) {
  const w = Math.max(0, Math.min(30, n)); setDay(u, d, { water: w }); autoDone(u, 'water', d, w >= (user(u)?.waterGoal ?? 8));
}
export const session = (id: string) => get('sessions', id) as Session | undefined;
/** Программа: номер дня и последний день */
export const dayN = (d: ISO = today()) => Math.round((+new Date(d) - +new Date(settings().start)) / 864e5) + 1;
export const endDate = () => add(settings().start, 364);
/** Объединение с файлом второго телефона: для каждой записи побеждает более новая */
export function merge(data: Partial<{ [T in Table]: DB[T][] }>, from: UserId) {
  const list: { t: Table; rec: { id: string; upd: number } }[] = [];
  for (const t of TABLES) for (const r of (data[t] ?? []) as (DB[Table] & { user?: Owner })[]) {
    if (t === 'settings') continue;
    if (r.user && r.user !== from && r.user !== 'both') continue;
    const l = raw(t, r.id) as typeof r | undefined; let rec = !l || r.upd >= l.upd ? { ...r } : { ...l };
    if (l && t === 'days') { const a = l as Day, b = rec as Day; rec = { ...b, good: b.good ?? a.good, better: b.better ?? a.better, thanks: b.thanks ?? a.thanks, tomorrow: b.tomorrow ?? a.tomorrow, note: b.note ?? a.note } as typeof r; }
    // В общих целях и событиях вклад каждого хранится отдельно и не затирается
    if (l && t === 'goals' && r.user === 'both') { const a = l as DB['goals'], b = r as DB['goals'], by = { ...a.by, [from]: b.by?.[from] ?? 0 }; rec = { ...rec, by } as typeof r; }
    if (l && (t === 'events' || t === 'blocks') && r.user === 'both') { const a = l as DB['events'], b = r as DB['events']; rec = { ...rec, done: { ...a.done, [from]: !!b.done[from] } } as typeof r; }
    if (JSON.stringify(rec) !== JSON.stringify(l)) list.push({ t, rec });
  }
  list.forEach(o => (mem[o.t] as Map<string, unknown>).set(o.rec.id, o.rec)); bump();
  queue = queue.then(() => (list.length ? write(list) : undefined)).catch(e => { console.error(e); onError.fn('Не удалось сохранить данные из файла'); });
  return queue.then(() => list.length);
}
