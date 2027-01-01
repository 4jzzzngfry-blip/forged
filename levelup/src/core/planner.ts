import { add, dow, hhmm, long, mins, monday, now as clockNow, short, today } from './dates.ts';
import { clean, dates as readDates, detect, kindOf, minutes, norm, overlap, parse, partOf, pickTitle, plainTimes, same, split, times, who, PART, type Found, type Kind, type Parsed, type People, type Who } from './nlp.ts';
import { abs, gap, layout, settle, type Item, type Mov, type Put, type Slot } from './schedule.ts';
import { autoDone, all, endDate, get, mine, onDate, other, save, uid, user } from './store.ts';
import type { Block, Cat, DayPlan, DayType, ISO, Owner, UserId } from './types.ts';

/** Ответ модели: дела из текста и изменения расписания */
export interface AiItem { text: string; title: string; kind: string; min: number }
export type AiOpName = 'перенести' | 'длительность' | 'удалить' | 'добавить' | 'легче' | 'выходной';
export interface AiOp { op: AiOpName; task: number; title: string; kind: string; min: number; who: string }
export interface Brain { ready: () => boolean; extract: (text: string, temp?: number) => Promise<AiItem[]>; edit: (text: string, list: string[]) => Promise<AiOp[]> }
type Ops = Parameters<typeof save>[0];
export const AICAT: Record<string, Cat> = { школа: 'study', работа: 'work', тренировка: 'sport', еда: 'food', учёба: 'study', хобби: 'hobby', отдых: 'rest', прогулка: 'walk', дом: 'home', встреча: 'meet', здоровье: 'health', дела: 'other' };
export const people = (u: UserId): People => ({ self: u, names: { son: user('son')?.name, dad: user('dad')?.name }, pair: !!user(other(u)) });
export const blocksOn = (u: UserId, d: ISO): Block[] => { const w = mins(planOf(u, d)?.wake ?? user(u)?.survey.wake ?? '07:00'); return [...onDate('blocks', u, d)].sort((a, b) => abs(a.start, w) - abs(b.start, w) || (a.of ? -1 : 1)); };
export const planOf = (u: UserId, d: ISO) => get('plans', `${u}|${d}`) as DayPlan | undefined;
const base = (u: UserId, d: ISO) => { const s = user(u)?.survey, w = mins(planOf(u, d)?.wake ?? s?.wake ?? '07:00'), b = mins(planOf(u, d)?.bed ?? s?.bed ?? '23:00'); return { wake: w, bed: b <= w ? b + 1440 : b }; };
export const clockOf = base;
const slots = (l: Block[], wake: number): Slot[] => l.map(b => { const s = abs(b.start, wake); return { s, e: s + b.min }; });
/** События календаря тоже занимают время */
const events = (u: UserId, d: ISO) => onDate('events', u, d).filter(e => e.kind !== 'meal' && e.time).map(e => ({ s: mins(e.time), e: mins(e.time) + 60 }));

/** Соединяет текст, разобранный точными правилами, с ответом модели. Выдуманное моделью отбрасывается, пропущенное ею остаётся */
export function blend(p: Parsed, ai: AiItem[], ppl: People): Parsed {
  const used = new Map<Found, AiItem[]>();
  for (const a of ai) {
    if (!a.text || R_SLEEP.test(norm(a.text))) continue;
    const best = p.items.map(f => ({ f, n: Math.max(overlap(a.text, f.text), overlap(a.title, `${f.text} ${f.title}`) * .9) })).sort((x, y) => y.n - x.n)[0];
    if (best && best.n >= .5) used.set(best.f, [...(used.get(best.f) ?? []), a]);
  }
  const items = p.items.flatMap(f => {
    const l = used.get(f); if (!l) return [f];
    const own = (a: AiItem, part: boolean): Found => {
      const t = clean(a.title.replace(/[.,"«»]+/g, ' '), ppl), ok = t && !/[a-z]{3}/i.test(t.replace(/[а-я]/gi, '') && '') && norm(t).split(' ').filter(w => w.length > 3).every(w => norm(f.text).split(/[^а-яa-z0-9]+/).some(v => same(w, v)) || (f.kind?.re.test(w) ?? false)) && t.split(' ').length <= 6;
      const mineT = clean(times(readDates(f.text, '2027-01-01').rest).rest, ppl), full = overlap(mineT, t) > .99 || mineT.split(' ').length > 5;
      const kind = part ? detect(a.text) ?? f.kind : f.kind, min = f.minSet && !part ? f.min : kind ? kind.min : Math.round(Math.max(15, Math.min(180, a.min || 40)) / 5) * 5;
      return { ...f, kind, title: kind ? (ok && full && t.length >= 4 ? pickTitle(kind, t) : part ? kind.t : f.title) : ok && full ? t : f.title, cat: (kind?.k === 'pickup' ? undefined : kind?.cat) ?? AICAT[a.kind] ?? 'other', min };
    };
    // Модель нашла в одном куске два разных дела
    const two = l.filter((a, i) => l.findIndex(b => detect(b.text)?.k === detect(a.text)?.k && overlap(a.text, b.text) > .6) === i);
    if (two.length > 1 && two.every(a => detect(a.text)) && new Set(two.map(a => detect(a.text)!.k)).size === two.length) return two.map((a, i) => ({ ...own(a, true), start: i ? undefined : f.start, then: i > 0 || f.then }));
    return [own(l[0], false)];
  });
  return { ...p, items };
}
const R_SLEEP = /(?<![а-я])(?:просн|просып|встан|подъем|лечь спать|лягу|отбой)/;

export interface Made { dates: ISO[]; engine: 'ai' | 'rule'; notes: string[]; week: boolean; undo: () => void; found: number }
const weekly = (f: Found) => (['reading', 'english', 'walk', 'diary', 'warmup', 'meditate', 'stretch'].includes(f.kind?.k ?? ''));
/** Снимок дней для отмены */
const memo = (ids: { u: UserId; d: ISO }[]) => {
  const key = new Set(ids.flatMap(x => [`${x.u}|${x.d}`, `both|${x.d}`])), was = all('blocks').filter(b => key.has(`${b.user}|${b.date}`)), plans = ids.map(x => planOf(x.u, x.d)).filter(x => !!x);
  return () => { const ops: Ops = all('blocks').filter(b => key.has(`${b.user}|${b.date}`) && !was.some(w => w.id === b.id)).map(rec => ({ t: 'blocks' as const, rec: { ...rec, gone: true } })); was.forEach(rec => ops.push({ t: 'blocks', rec: { ...rec, gone: false } })); ids.forEach(x => { const p = planOf(x.u, x.d); if (p && !plans.some(q => q!.id === p.id)) ops.push({ t: 'plans', rec: { ...p, gone: true } }); }); plans.forEach(rec => ops.push({ t: 'plans', rec: rec! })); save(ops); };
};
const toBlocks = (puts: Put[], d: ISO, u: UserId, src: 'ai' | 'rule'): Block[] => {
  const ids = puts.map(() => uid());
  return puts.map((p, i) => ({ id: ids[i], upd: 0, user: p.user, date: d, start: hhmm(p.start), min: p.min, title: p.title, note: p.note, cat: p.cat, key: p.key, fixed: p.fixed || undefined, src: p.suggest ? 'suggest' : p.src ?? src, by: u, done: {}, of: p.of === undefined ? undefined : ids[p.of] }));
};
/** Связывает тренировку и еду с остальными разделами */
function link(u: UserId, d: ISO, l: Block[]) {
  const s = onDate('sessions', u, d).find(x => x.status === 'plan'), t = l.find(b => b.cat === 'sport' && ['training', 'gym'].includes(b.key ?? '')); if (s && t && !t.session) { t.session = s.id; if (!t.note) t.note = `По программе: ${s.title}`; }
  const meals = onDate('events', u, d).filter(e => e.kind === 'meal' && e.recipe);
  for (const b of l) if (b.cat === 'food' && !b.note) { const h = mins(b.start), m = meals.filter(e => Math.abs(mins(e.time) - h) < 100).sort((x, y) => Math.abs(mins(x.time) - h) - Math.abs(mins(y.time) - h))[0]; if (m) b.note = m.title; }
}
/** Дела, которые остаются при новом создании: сделанные, повторяющиеся, чужие общие и, по желанию, изменённые вручную */
const keep = (u: UserId, b: Block, mineToo: boolean) => !!b.done[u] || !!b.rep || (b.user === 'both' && b.by !== u) || (mineToo && b.src === 'user');

export function plan(u: UserId, text: string, o: { date: ISO; week?: ISO; ai?: AiItem[]; variant?: number; keepMine?: boolean; joint?: boolean; now?: { d: ISO; t: number } }): Made {
  const t = o.now?.d ?? today(), clock = o.now?.t ?? mins(clockNow()), ppl = people(u); let p = parse(text, t, ppl); const engine = o.ai?.length ? 'ai' : 'rule'; if (o.ai?.length) p = blend(p, o.ai, ppl);
  if (o.joint && ppl.pair) p = { ...p, items: p.items.map(i => (i.who === 'other' ? i : { ...i, who: 'both' as const })) };
  const notes: string[] = []; let days: ISO[], week = !!o.week || p.weekly;
  if (week) {
    const first = o.week ? monday(o.week) : p.week === 1 ? add(monday(t), 7) : p.week === 0 || p.days.length ? monday(t) : monday(o.date), every = Array.from({ length: 7 }, (_, i) => add(first, i));
    days = every.filter(d => d >= t); const need = new Set([...p.items.flatMap(i => i.days), ...p.free]);
    // «Во вторник и четверг», когда эти дни уже прошли: берём ближайшие
    if (p.week === undefined && !o.week && need.size) { days = [...new Set([...need].map(n => add(t, (n - dow(t) + 7) % 7)))].sort(); week = days.length > 1; }
    else if (!days.length) days = every.map(d => add(d, 7)); else if (days.length < 7) notes.push(`Прошедшие дни недели пропущены, план начинается с ${short(days[0])}`);
  } else {
    const d = p.dates.length ? [...p.dates].sort() : p.days.length ? p.days.map(n => add(t, (n - dow(t) + 7) % 7)).sort() : [o.date]; days = d.filter(x => x >= t); if (!days.length) { days = [o.date < t ? t : o.date]; notes.push('Этот день уже прошёл, план составлен на ближайший'); }
    if (days[0] === t && !p.dates.length && !p.days.length && clock > 22 * 60) { days = [add(t, 1)]; notes.push('Сегодня уже поздно, план составлен на завтра'); }
    days = [...new Set(days)];
  }
  const ou = other(u), undo = memo(days.flatMap(d => (ppl.pair ? [{ u, d }, { u: ou, d }] : [{ u, d }]))), ops: Ops = [], anyDays = p.items.some(i => i.days.length || i.dates.length);
  const load = new Map(days.map(d => [d, p.items.filter(i => i.days.includes(dow(d))).reduce((n, i) => n + i.min, 0)]));
  const isFree = (d: ISO) => (p.free.includes(dow(d)) || p.freeDates.includes(d)) && !p.items.some(i => i.dates.includes(d) || i.days.includes(dow(d)));
  const spread = new Map<Found, ISO>();
  const forDay = (d: ISO) => p.items.filter(i => {
    if (isFree(d)) return false; if (i.dates.length) return i.dates.includes(d) || (!days.some(x => i.dates.includes(x)) && d === days[0]); if (i.days.length) return i.days.includes(dow(d)); if (!week && days.length === 1) return true; if (i.every || (week && weekly(i))) return true;
    if (!week) return anyDays ? d === days[0] : true; if (i.kind?.k === 'school' || i.kind?.k === 'work' || i.kind?.k === 'homework' || i.kind?.k === 'uni') return dow(d) < 5;
    if (!spread.has(i)) { const x = days.filter(y => !isFree(y)).sort((a, b) => load.get(a)! - load.get(b)! || a.localeCompare(b))[0]; spread.set(i, x); load.set(x, (load.get(x) ?? 0) + i.min); } return spread.get(i) === d;
  });
  let found = 0;
  for (const d of days) {
    const s = user(u)!.survey, off = isFree(d), list = forDay(d), dflt = mins(s.wake), bd = mins(s.bed), had = blocksOn(u, d).filter(b => keep(u, b, !!o.keepMine)), titles = new Set(had.map(b => b.key ?? norm(b.title)));
    const type: DayType = off ? 'free' : p.type ?? (list.some(i => i.kind?.k === 'school') ? 'school' : list.some(i => i.kind?.k === 'work' && i.who !== 'other') ? 'work' : 'custom');
    let wake = p.wake ?? Math.max(300, Math.min(660, dflt + (p.early < 0 ? -30 : p.early > 0 ? 60 : 0))), bed = p.bed ?? (bd < 300 ? bd + 1440 : bd); if (bed <= wake) bed += 1440;
    const first = Math.min(...list.filter(i => i.start !== undefined && i.rel === 'at' && i.who !== 'other').map(i => i.start! - (i.kind?.go ? p.road[i.kind.k] ?? i.kind.go : 0)));
    if (first - 45 < wake && first > 120) { const w = Math.max(180, Math.floor((first - 45) / 5) * 5); if (p.wake === undefined) { wake = w; notes.push(`Подъём в ${hhmm(w)}: первое дело начинается рано`); } }
    const mineL = list.filter(i => i.who !== 'other' || !ppl.pair).filter(i => !titles.has(i.kind?.k ?? norm(i.title))), his = ppl.pair ? list.filter(i => i.who === 'other') : [];
    const it = (i: Found, who: Owner): Item => ({ ...i, user: who, src: engine }), from = d === t ? Math.ceil(clock / 5) * 5 : undefined, oth = ppl.pair ? blocksOn(ou, d).filter(b => b.user === ou) : [];
    const day = layout(off ? [] : mineL.map(i => it(i, i.who === 'both' && ppl.pair ? 'both' : u)), { wake, bed, from: from !== undefined && from > wake ? from : undefined, busy: [...slots(had, wake), ...events(u, d)], busyBoth: [...slots(oth.filter(b => b.fixed || b.rep || b.done[ou]), wake), ...(ppl.pair ? events(ou, d) : [])], skip: [...p.skip, ...had.map(b => b.key ?? '')], help: !off, variant: o.variant, road: p.road, roadAll: p.roadAll, owner: u, kid: user(u)!.age < 11 });
    const nb = toBlocks(day.puts, d, u, engine); link(u, d, nb); found += list.length;
    blocksOn(u, d).filter(b => !had.includes(b) && !had.some(h => h.id === b.of)).forEach(rec => ops.push({ t: 'blocks', rec: { ...rec, gone: true } })); nb.forEach(rec => ops.push({ t: 'blocks', rec }));
    const dn = day.notes; if (sleepShort(u, wake, bed)) dn.push(`Сна получается ${dur(1440 - bed + wake)}. Для возраста ${user(u)!.age} лучше хотя бы ${user(u)!.age < 18 ? 8 : 7} часов`);
    ops.push({ t: 'plans', rec: { id: `${u}|${d}`, user: u, date: d, text, engine, wake: hhmm(wake), bed: hhmm(bed), type, notes: dn, left: day.left, variant: o.variant ?? 0, week: week || undefined } });
    // Дела второго участника встают в его собственный день
    if (his.length) {
      const c = base(ou, d), a = layout(his.map(i => it(i, ou)), { wake: Math.min(c.wake, ...his.filter(i => i.start !== undefined).map(i => i.start! - 60)), bed: c.bed, from, busy: [...slots(blocksOn(ou, d), c.wake), ...nb.filter(b => b.user === 'both').map(b => ({ s: abs(b.start, c.wake), e: abs(b.start, c.wake) + b.min })), ...events(ou, d)], help: false, road: p.road, owner: ou }); toBlocks(a.puts, d, u, engine).forEach(rec => ops.push({ t: 'blocks', rec })); notes.push(...a.notes);
    }
    if (ppl.pair && p.freeDates.length === 0 && off === false && nb.some(b => b.user === 'both')) ops.push(...reflow(ou, d, nb.filter(b => b.user === 'both'), nb.filter(b => b.user === 'both').map(b => b.id), true).ops);
    if (days.length === 1) notes.push(...dn); else dn.filter(n => /Не помест|уже занято/.test(n)).forEach(n => notes.push(`${short(d)}: ${n}`));
  }
  save(dedupe(ops)); return { dates: days, engine, notes: [...new Set(notes)], week: days.length > 1, undo, found };
}
const dur = (m: number) => `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}`;
const sleepShort = (u: UserId, wake: number, bed: number) => 1440 - bed + wake < (user(u)!.age < 18 ? 480 : 420);
/** Последняя версия каждой записи: одна пачка может менять дело дважды */
const dedupe = (ops: Ops): Ops => [...new Map(ops.map(o => [`${o.t}/${o.rec.id}`, o])).values()];

/** Подвигает дела дня вокруг закреплённых. extra: ещё не сохранённые дела */
function reflow(u: UserId, d: ISO, extra: Block[], pinned: string[], lockBoth = false): { ops: Ops; stuck: Block[]; moved: Block[] } {
  const c = base(u, d), ids = new Set(extra.map(b => b.id)), l = [...blocksOn(u, d).filter(b => !ids.has(b.id)), ...extra.filter(b => !b.gone)], ou = other(u);
  const m: Mov[] = l.map(b => ({ id: b.id, s: abs(b.start, c.wake), min: b.min, fixed: b.fixed || !!b.rep || (lockBoth && b.user === 'both'), of: b.of, done: Object.values(b.done).some(Boolean), both: b.user === 'both' })), r = settle(m, pinned, { ...c, busyBoth: user(ou) ? slots(blocksOn(ou, d).filter(b => b.user === ou), c.wake) : [] });
  const ch = l.filter(b => r.moved.has(b.id)).map(b => ({ ...b, start: hhmm(r.moved.get(b.id)!) }));
  return { ops: ch.map(rec => ({ t: 'blocks', rec })), stuck: l.filter(b => r.stuck.includes(b.id)), moved: ch.filter(b => !b.of) };
}
/** Сохраняет дело и раздвигает остальные. Дорога едет вместе с делом */
export function putBlock(u: UserId, b: Block, o: { moveRest?: boolean } = {}) {
  const was = get('blocks', b.id) as Block | undefined, ids = b.user === 'both' || was?.user === 'both' ? (['son', 'dad'] as UserId[]).filter(x => user(x)) : [b.user as UserId], undo = memo([...new Set([b.date, was?.date ?? b.date])].flatMap(d => ids.map(x => ({ u: x, d })))), ops: Ops = [{ t: 'blocks', rec: b }], pack = [b]; void u;
  if (was) for (const k of all('blocks').filter(x => x.of === b.id)) {
    const before = mins(k.start) < mins(was.start), rec = { ...k, date: b.date, user: b.user, start: hhmm(before ? mins(b.start) - k.min : mins(b.start) + b.min) }; ops.push({ t: 'blocks', rec }); pack.push(rec);
  }
  let moved: Block[] = [], stuck: Block[] = [];
  if (o.moveRest !== false) for (const [i, x] of ids.entries()) { const r = reflow(x, b.date, pack, [b.id], i > 0); ops.push(...r.ops); pack.push(...r.ops.map(o => o.rec as Block).filter(y => y.user === 'both')); moved.push(...r.moved); stuck.push(...r.stuck); }
  save(dedupe([...ops])); moved = [...new Map(moved.map(x => [x.id, x])).values()]; stuck = [...new Map(stuck.map(x => [x.id, x])).values()].filter(x => x.id !== b.id); return { undo, moved, stuck };
}
export function removeBlock(b: Block, scope: 'one' | 'next' = 'one') {
  const l = scope === 'next' && b.rep ? all('blocks').filter(x => x.rep === b.rep && x.date >= b.date) : [b], ids = new Set(l.map(x => x.id)), gone = [...l, ...all('blocks').filter(x => x.of && ids.has(x.of))]; save(gone.map(rec => ({ t: 'blocks' as const, rec: { ...rec, gone: true } })));
  return () => save(gone.map(rec => ({ t: 'blocks' as const, rec: { ...rec, gone: false } })));
}
/** Повтор: копии дела на будущие дни до конца программы */
export function repeat(b: Block, days: number[]) {
  const rep = b.rep ?? uid(), old = all('blocks').filter(x => x.rep === rep && x.date > b.date), ops: Ops = old.filter(x => !Object.values(x.done).some(Boolean)).map(rec => ({ t: 'blocks' as const, rec: { ...rec, gone: true } })), end = [endDate(), add(b.date, 364)].sort()[0], us = (b.user === 'both' ? ['son', 'dad'] : [b.user]) as UserId[];
  save(ops); const fresh: Ops = [{ t: 'blocks', rec: { ...b, rep: days.length ? rep : undefined, fixed: days.length ? true : b.fixed } }]; let n = 0;
  if (days.length) for (let d = add(b.date, 1); d <= end; d = add(d, 1)) if (days.includes(dow(d))) { const x: Block = { ...b, id: uid(), date: d, rep, fixed: true, done: {}, of: undefined, session: undefined, src: 'user' }; fresh.push({ t: 'blocks', rec: x }); n++; for (const u of us) if (user(u) && blocksOn(u, d).length) fresh.push(...reflow(u, d, [x], [x.id]).ops); }
  save(dedupe(fresh)); return n;
}
/** Меняет это дело и все следующие повторы */
export function patchNext(b: Block, p: Partial<Block>) { save(all('blocks').filter(x => x.rep === b.rep && x.date > b.date && !Object.values(x.done).some(Boolean)).map(rec => ({ t: 'blocks' as const, rec: { ...rec, ...p } }))); }
/** Отметка в плане отмечает и связанную привычку */
export function markBlock(u: UserId, b: Block) { const on = !b.done[u]; save([{ t: 'blocks', rec: { ...b, done: { ...b.done, [u]: on } } }]); const h = kindOf(b.key)?.habit; if (h && b.date <= today()) autoDone(u, h, b.date, on || blocksOn(u, b.date).some(x => x.id !== b.id && x.key === b.key && x.done[u])); }
export function overlaps(l: Block[], wake: number) { const r = new Set<string>(), s = l.map(b => ({ b, s: abs(b.start, wake) })); for (const x of s) for (const y of s) if (x.b.id < y.b.id && x.s < y.s + y.b.min && y.s < x.s + x.b.min) { r.add(x.b.id); r.add(y.b.id); } return r; }
/** Добавляет дело в свободное место дня */
export function place(u: UserId, d: ISO, f: { title: string; kind?: Kind; cat: Cat; min: number; start?: number; part?: Found['part']; before?: string; after?: string; rel?: Found['rel']; user: Owner; note?: string; src: Block['src'] }): { block: Block; moved: Block[]; stuck: Block[]; undo: () => void } | undefined {
  const c = base(u, d), ou = other(u), us = (f.user === 'both' ? [u, ou] : [f.user]) as UserId[], l = us.flatMap(x => blocksOn(x, d)), bedAt = l.find(b => b.key === 'sleepprep'), end = bedAt ? abs(bedAt.start, c.wake) : c.bed, from = d === today() ? Math.ceil(mins(clockNow()) / 5) * 5 : 0; let s = f.start !== undefined && (f.rel ?? 'at') === 'at' ? f.start : undefined;
  if (s !== undefined && s < c.wake - 240 && s < 300) s += 1440;
  const fixed = s !== undefined;
  if (s === undefined) {
    const o = [...slots(l, c.wake), ...us.flatMap(x => events(x, d))], A = f.after ? Math.max(0, ...l.filter(b => b.key === f.after || l.some(p => p.id === b.of && p.key === f.after)).map(b => abs(b.start, c.wake) + b.min)) : 0, B0 = f.before && f.before !== 'sleep' ? l.find(b => b.key === f.before) : undefined, w = f.part ? PART[f.part] : f.kind?.win ?? [c.wake, end];
    const lo = Math.max(c.wake, from, A, f.rel === 'after' ? f.start ?? 0 : 0), hi = Math.min(end, B0 ? abs(B0.start, c.wake) : 9e9, f.rel === 'before' ? f.start ?? 9e9 : 9e9), a = A || f.before ? lo : Math.max(lo, w[0]), ideal = f.before ? hi - f.min : a;
    s = gap(o, f.min, a, A || f.before ? hi : Math.min(hi, w[1] + 30), ideal, 5) ?? gap(o, f.min, lo, hi, ideal, 5);
    // Перед сном всегда можно подвинуть остальное
    if (s === undefined && f.before === 'sleep') s = end - f.min; if (s === undefined) return;
  }
  const b: Block = { id: uid(), upd: 0, user: f.user, date: d, start: hhmm(s), min: f.min, title: f.title, cat: f.cat, key: f.kind?.k, note: f.note, fixed: fixed || undefined, src: f.src, by: u, done: {} }; return { block: b, ...putBlock(u, b) };
}

// ── правка словами ──
const B = '(?<![а-яa-z0-9])', VERB: [EditOp['op'], RegExp][] = [
  ['remove', new RegExp(`${B}(?:удал|убер|убра(?:ть|л)|отмен|выкин|вычеркн|исключ|не хочу|не буду|не надо|не нужн|без(?![а-я]))`)], ['swap', new RegExp(`${B}поменя[а-я]* местами`)], ['move', new RegExp(`${B}(?:перенес|перенос|передвин|сдвин|перестав|подвин|отлож|постав[а-я]* .*(?:на|в|перед|после)(?![а-я])|начн)`)],
  ['replace', new RegExp(`${B}замени`)], ['dur', new RegExp(`${B}(?:сократ|продли|укорот|увелич|удлин|покороче|подольше|короче|длиннее)`)], ['add', new RegExp(`${B}(?:добав|встав|запиш|заплан|включи|впиши|еще |хочу|хотим|надо|нужно|давай)`)],
];
export interface EditOp { op: 'remove' | 'move' | 'add' | 'dur' | 'light' | 'off' | 'swap' | 'replace'; target?: Block; to?: Block; find?: string; text: string; user: Owner; day: ISO }
const LIGHT = /полегче|на минималках|разбит[а-я]*(?![а-я])|заболе|болею|без сил|выдох|упрости|полегч|облегч|разгруз|мало времени|нет времени|нет сил|устал|посвободн|поменьше дел|не успева|спокойнее/;
/** Ищет дело, о котором говорит человек */
export function target(l: Block[], text: string): Block | undefined {
  const n = norm(text), k = detect(n), pt = partOf(n), c = l.filter(b => b.cat !== 'road' || /дорог/.test(n)).map(b => { const h = mins(b.start); let s = k && b.key === k.k ? 1 : 0; s = Math.max(s, overlap(b.title, n)); if (!s && k && k.cat === b.cat && ['sport'].includes(b.cat)) s = .55; if (!s && /трениров|спорт/.test(n) && b.cat === 'sport') s = .6; if (!s && k && b.cat === k.cat && k.k === 'training') s = .6; if (s && pt) s += (pt === 'утро' ? h < 720 : pt === 'вечер' ? h >= 1020 : h >= 720 && h < 1020) ? .2 : -.3; if (s && b.key === 'break') s -= .3; return { b, s }; }).filter(x => x.s >= .5).sort((a, b) => b.s - a.s || a.b.start.localeCompare(b.b.start));
  return c[0]?.b;
}
const sayDay = (d: ISO) => (d === today() ? 'сегодня' : d === add(today(), 1) ? 'завтра' : long(d));
export interface Edited { done: string[]; miss: string[]; dates: ISO[]; engine: 'ai' | 'rule'; undo?: () => void; users: UserId[] }
export async function edit(u: UserId, view: ISO, source: string, brain?: Brain): Promise<Edited> {
  const t = today(), ppl = people(u), text = plainTimes(source), r: Edited = { done: [], miss: [], dates: [], engine: 'rule', users: [] }, undos: (() => void)[] = [], all0 = readDates(text, t), dayOf = (x: { dates: ISO[]; days: number[] }) => x.dates[0] ?? (x.days.length ? (monday(view) <= t ? add(t, (x.days[0] - dow(t) + 7) % 7) : add(monday(view), x.days[0])) : undefined);
  const day0 = dayOf(all0) ?? view, w0 = who(text, ppl), us = (w: Who): UserId[] => (w === 'both' ? [u, other(u)] : w === 'other' ? [other(u)] : [u]).filter(x => user(x)) as UserId[];
  const hit = (d: ISO, l: UserId[], s: string, un?: () => void) => { r.done.push(s); if (!r.dates.includes(d)) r.dates.push(d); l.forEach(x => r.users.includes(x) || r.users.push(x)); if (un) undos.push(un); };
  const list = (d: ISO, l: UserId[]) => [...new Map(l.flatMap(x => blocksOn(x, d)).map(b => [b.id, b])).values()];
  const light = (d: ISO, l: UserId[]) => { for (const x of l) { const n = lighten(x, d); if (n) hit(d, [x], `${l.length > 1 ? `${user(x)!.name}: ` : ''}${n.text}`, n.undo); else r.miss.push(`${user(x)!.name}: на этот день плана нет или облегчать нечего`); } };
  const dayOff = (d: ISO, l: UserId[]) => { for (const x of l) { const n = offDay(x, d); hit(d, [x], `${l.length > 1 || x !== u ? `${user(x)!.name}: ` : ''}${n.text}`, n.undo); } };
  const move = (b: Block, s: string, d: ISO, full = text): boolean => {
    const dd = readDates(s, t), tm = times(dd.rest), n = norm(tm.rest), c = base(b.user === 'both' ? u : b.user, b.date), cur = abs(b.start, c.wake); void full; let to: number | undefined, day = b.date;
    const nd = dayOf(dd); if (nd && nd !== b.date) day = nd;
    if (/поз(?:же|днее)|вперед/.test(n)) to = cur + (tm.min ?? 60); else if (/раньше|пораньше/.test(n)) to = cur - (tm.min ?? 60); else if (tm.start) to = minutes(tm.start, { kind: kindOf(b.key), part: partOf(s), wake: c.wake, prev: !tm.start.exact && b.cat !== 'food' && cur > 780 ? cur : undefined });
    else {
      const rel = new RegExp(`${B}(после|перед|до) ([а-я ]+)`).exec(n), l = list(day, us(b.user === 'both' ? 'both' : b.user === u ? 'me' : 'other')).filter(x => x.id !== b.id), a = rel && !/сн[ао]/.test(rel[2]) ? target(l, rel[2]) : undefined;
      if (rel && /сн[ао]/.test(rel[2])) to = (l.find(x => x.key === 'sleepprep') ? abs(l.find(x => x.key === 'sleepprep')!.start, c.wake) : c.bed) - b.min; else if (a) to = rel![1] === 'после' ? Math.max(...l.filter(x => x.id === a.id || x.of === a.id).map(x => abs(x.start, c.wake) + x.min)) + 5 : abs(a.start, c.wake) - b.min;
      else { const p = partOf(s); if (p) { const o = slots(l.filter(x => x.of !== b.id), c.wake); to = gap(o, b.min, Math.max(c.wake, PART[p][0]), Math.min(c.bed, PART[p][1]), Math.max(c.wake + 20, PART[p][0]), 5) ?? Math.max(c.wake + 20, PART[p][0]); } else if (day !== b.date) to = cur; }
    }
    if (to === undefined) return false; if (to < 0 || to > 1439 + 240) return false;
    const x = putBlock(u, { ...b, date: day, start: hhmm(to), fixed: true, src: 'user', rep: day !== b.date ? undefined : b.rep }); hit(day, us(b.user === 'both' ? 'both' : b.user === u ? 'me' : 'other'), `«${b.title}» теперь ${day !== b.date ? `${sayDay(day)} ` : ''}в ${hhmm(to)}${x.moved.length ? `. Подвинулось: ${x.moved.map(m => `${m.title} на ${m.start}`).join(', ')}` : ''}${x.stuck.length ? `. Пересекается с делом «${x.stuck[0].title}»` : ''}`, x.undo); return true;
  };
  const addOne = (s: string, d: ISO, w: Who, ai?: { title: string; kind: string; min: number }) => {
    const body = s.replace(/(?<![а-яёa-z])(?:добавь(?:те)?|добавить|вставь|впиши|включи|запиши|запланируй|поставь|ещ[её])(?![а-яё])/gi, ' '), q = parse(body, t, ppl), rest = times(readDates(body, t).rest), cl = ai ? clean(ai.title, ppl) : ''; let any = false; const src = 'user' as const; // новый вариант плана такие дела не убирает
    const fs = q.items.length ? q.items : cl ? [{ title: cl, kind: detect(cl), cat: AICAT[ai!.kind] ?? 'other', min: rest.min ?? (ai!.min || 40), start: rest.start ? minutes(rest.start, { part: partOf(s) }) : undefined, rel: rest.start?.rel ?? 'at', part: partOf(s) } as Found] : [];
    for (const f of fs) {
      const day = dayOf(f) ?? d, old = f.kind && ['breakfast', 'lunch', 'dinner'].includes(f.kind.k) ? blocksOn(u, day).find(b => b.key === f.kind!.k && b.user === u && !b.done[u]) : undefined; if (old) undos.push(removeBlock(old)); // второй завтрак не нужен: новый заменяет прежний
      const ok = cl && overlap(cl, s) >= .6, title = f.kind ? pickTitle(f.kind, ok ? cl : clean(f.title, ppl)) : ok ? cl : f.title, x = place(u, dayOf(f) ?? d, { title, kind: f.kind, cat: f.kind?.cat ?? (ai ? AICAT[ai.kind] : undefined) ?? f.cat, min: f.minSet ? f.min : f.kind?.min ?? (ai?.min ? Math.max(10, Math.min(180, ai.min)) : f.min), start: f.start, rel: f.rel, part: f.part, before: f.before, after: f.after, user: (w ?? f.who) === 'both' ? 'both' : (w ?? f.who) === 'other' ? other(u) : u, src });
      if (!x) { r.miss.push(`Для дела «${title}» нет свободного места. Назовите время или уберите что-нибудь`); any = true; continue; }
      hit(x.block.date, us(w ?? f.who), `«${title}» ${x.block.date !== view ? `${sayDay(x.block.date)} ` : ''}в ${x.block.start}, ${x.block.min} мин${x.block.user === 'both' ? ', у обоих' : ''}${x.moved.length ? `. Подвинулось: ${x.moved.map(m => `${m.title} на ${m.start}`).join(', ')}` : ''}${x.stuck.length ? `. Пересекается с делом «${x.stuck[0].title}»` : ''}`, x.undo); any = true;
    }
    return any;
  };
  const dur1 = (b: Block, s: string) => { const tm = times(s), n = norm(s), less = /сократ|укорот|короче|меньше/.test(n), by = new RegExp(`${B}на \\S*\\s*\\S*(?:мин|час)`).test(n), v = tm.min ? (by ? b.min + (less ? -tm.min : tm.min) : tm.min) : Math.round(b.min * (less ? .66 : 1.33) / 5) * 5, min = Math.max(5, Math.min(900, v)), x = putBlock(u, { ...b, min, src: 'user' }); hit(b.date, us(b.user === 'both' ? 'both' : b.user === u ? 'me' : 'other'), `«${b.title}»: ${min} мин${x.moved.length ? `. Подвинулось: ${x.moved.map(m => m.title).join(', ')}` : ''}`, x.undo); };
  const rm = (b: Block) => { hit(b.date, us(b.user === 'both' ? 'both' : b.user === u ? 'me' : 'other'), `Убрано: «${b.title}»`, removeBlock(b)); };
  const finish = () => { const l = undos.reverse(); r.undo = l.length ? () => l.forEach(f => f()) : undefined; return r; };

  const n0 = norm(text); let open: string[] = [];
  if (LIGHT.test(n0)) { light(day0, us(w0)); return finish(); }
  if (/(?<![а-я])выходной/.test(n0) && !/(?:добав|перенес|удал)/.test(n0)) { dayOff(day0, us(w0)); return finish(); }
  const sw = /поменя[а-я]* местами (.+?) (?:и|с|со) (.+)/.exec(n0), rp = /замени[а-я]* (.+?) на (.+)/.exec(n0);
  if (sw) { const l = list(day0, us(w0)), a = target(l, sw[1]), b = target(l.filter(x => x !== a), sw[2]); if (a && b) { const [f, z] = [a, b].sort((x, y) => x.start.localeCompare(y.start)), e = mins(z.start) + z.min, un1 = putBlock(u, { ...z, start: f.start, src: 'user' }, { moveRest: false }), un2 = putBlock(u, { ...f, start: hhmm(e - f.min), src: 'user' }); hit(day0, us(w0), `«${a.title}» и «${b.title}» поменялись местами`, () => { un2.undo(); un1.undo(); }); return finish(); } }
  if (rp) { const a = target(list(day0, us(w0)), rp[1]); if (a) { const k = detect(rp[2]), ttl = pickTitle(k, clean(times(rp[2]).rest, ppl)); const x = putBlock(u, { ...a, title: ttl, key: k?.k, cat: k?.cat ?? 'other', min: times(rp[2]).min ?? a.min, src: 'user', session: undefined, note: undefined }); hit(day0, us(w0), `Вместо «${a.title}» теперь «${ttl}»`, x.undo); return finish(); } }
  let last: EditOp['op'] | undefined, when: ISO | undefined;
  const frag = split(text).flat();
  for (const s of frag) {
    const n = norm(s), dd = readDates(s, t), day = dayOf(dd), v = VERB.find(([, re]) => re.test(n))?.[0], op = v ?? last, w = who(s, ppl) ?? w0, moveTo = op === 'move' ? undefined : day; if (moveTo) when = moveTo;
    const d = when ?? (op === 'move' && frag.length < 2 && day && !target(list(view, us(w)), s) ? day : op === 'move' ? view : day0), pool = list(d, us(w)), low = new RegExp(`${B}(?:после|перед|до) `).exec(n), prev = /(?<![а-я])(?:ее|его|их|это|эту|этот)(?![а-я])/.test(n) ? open.at(-1) : undefined, key = op === 'move' && low ? n.slice(0, low.index) : n, b = target(pool, key) ?? (prev && op && op !== 'add' ? target(pool, norm(prev)) : undefined) ?? (op === 'move' && day ? target(list(day, us(w)), key) : undefined);
    if (op) last = op; if (prev && b && target([b], n) !== b) open.pop(); // «трубу не потяну, выкинь её»
    if (op === 'remove' && b) rm(b); else if (op === 'move' && b && move(b, s, d)) void 0; else if (op === 'dur' && b) dur1(b, s);
    else if (op === 'add' && /(?:добав|встав|впиши|запиш|заплан|включи)/.test(frag.map(norm).join(' ')) && addOne(s, d, w)) void 0;
    else if (op === 'move' && v && !b && /постав/.test(n) && addOne(s, day ?? d, w)) void 0;
    else if (norm(s).length > 2) open.push(s);
  }
  // Что правила не поняли, разбирает модель
  if (open.length && brain?.ready()) {
    const q = open.join(', '), l = list(day0, us(w0)).filter(b => b.cat !== 'road').sort((a, b) => a.start.localeCompare(b.start)); let ops: AiOp[] = []; try { ops = await brain.edit(q, l.map(b => `${b.start} ${b.title}`)); } catch (e) { console.warn('ИИ не ответил', e); }
    const n = r.done.length; for (const o of ops) {
      let b: Block | undefined = l[o.task - 1]; const s = ops.length > 1 ? open.find(x => (b ? target([b], x) : overlap(o.title, x) > .4)) ?? q : q, named = target(l, s); if (named && ops.length === 1 && o.op !== 'добавить') b = named;
      // Модель меняет только то, о чём человек сказал: иначе она может убрать лишнее
      if (b && o.op !== 'добавить' && target([b], s) !== b) b = undefined; const w = who(s, ppl) ?? (o.who === 'вместе' && ppl.pair ? w0 : w0);
      if (o.op === 'легче') light(day0, us(w0)); else if (o.op === 'выходной') dayOff(day0, us(w0)); else if (o.op === 'добавить' && o.title && overlap(o.title, q) >= .5) addOne(s, day0, w, o); else if (b && o.op === 'удалить') rm(b); else if (b && o.op === 'перенести') move(b, s, day0); else if (b && o.op === 'длительность') dur1(b, s);
    }
    if (r.done.length > n) { r.engine = 'ai'; open = []; }
  }
  // Без модели: просьба с понятным новым делом становится добавлением
  for (const s of open) { const ok = new RegExp(`${B}(?:хочу|хотим|надо|нужно|еще|давай)`).test(norm(text)) && !!parse(s, t, ppl).items.length && !VERB.slice(0, 5).some(([, re]) => re.test(norm(s))) && addOne(s, day0, who(s, ppl) ?? w0); if (!ok) r.miss.push(`Не понял: «${s}»`); }
  return finish();
}
const IMPORTANT = new Set<Cat>(['study', 'work', 'food', 'health', 'road', 'care']);
/** «Полегче»: важное остаётся, остальное короче, одно-два необязательных дела уходят */
export function lighten(u: UserId, d: ISO) {
  const l = blocksOn(u, d).filter(b => !b.done[u]), soft = l.filter(b => !IMPORTANT.has(b.cat) && b.user === u && b.key !== 'break'), undo = memo([{ u, d }, { u: other(u), d }].filter(x => user(x.u))); if (!soft.length) return;
  const drop = soft.filter(b => !b.fixed && (kindOf(b.key)?.low || b.cat === 'home' || b.cat === 'hobby' || b.cat === 'other')).sort((a, b) => b.min - a.min).slice(0, Math.max(1, Math.floor(soft.length / 3))).filter(() => soft.length > 1), ids = new Set(drop.map(b => b.id)), cut: string[] = [], ops: Ops = [];
  for (const b of blocksOn(u, d)) if (ids.has(b.id) || (b.of && ids.has(b.of))) ops.push({ t: 'blocks', rec: { ...b, gone: true } });
  for (const b of soft) if (!ids.has(b.id) && b.min > 20) { const min = Math.max(15, Math.round(b.min * .66 / 5) * 5); cut.push(b.title); ops.push({ t: 'blocks', rec: { ...b, min } }); blocksOn(u, d).filter(x => x.of === b.id && mins(x.start) > mins(b.start)).forEach(x => ops.push({ t: 'blocks', rec: { ...x, start: hhmm(mins(b.start) + min) } })); }
  if (!ops.length) return; save(ops); return { undo, text: `День стал легче${drop.length ? `. Убрано: ${drop.map(b => b.title).join(', ')}` : ''}${cut.length ? `. Короче: ${cut.join(', ')}` : ''}` };
}
/** Выходной: работа и учёба уходят, остальное остаётся */
export function offDay(u: UserId, d: ISO) {
  const undo = memo([{ u, d }]), l = blocksOn(u, d), x = new Set(l.filter(b => ['school', 'work', 'uni', 'homework', 'tutor'].includes(b.key ?? '') && !b.done[u]).map(b => b.id)), p = planOf(u, d), c = base(u, d);
  const ops: Ops = l.filter(b => x.has(b.id) || (b.of && x.has(b.of))).map(rec => ({ t: 'blocks' as const, rec: { ...rec, gone: true } })); ops.push({ t: 'plans', rec: { id: `${u}|${d}`, user: u, date: d, text: p?.text ?? 'Выходной', engine: p?.engine ?? 'rule', wake: hhmm(c.wake), bed: hhmm(c.bed), type: 'off', notes: [], left: [], variant: p?.variant ?? 0 } }); save(ops);
  return { undo, text: `${d === today() ? 'Сегодня' : cap(sayDay(d))} выходной${x.size ? `. Убрано: ${l.filter(b => x.has(b.id)).map(b => b.title).join(', ')}` : ''}` };
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Что ещё можно добавить: предлагаем, а не навязываем */
export function ideas(u: UserId, d: ISO): { key: string; title: string; min: number; cat: Cat; why: string }[] {
  const p = planOf(u, d), l = blocksOn(u, d), has = (...k: string[]) => l.some(b => k.includes(b.key ?? '')), r: ReturnType<typeof ideas> = [], c = base(u, d), used = l.reduce((n, b) => n + b.min, 0); if (!p || d < today() || used > (c.bed - c.wake) * .8) return r;
  const s = onDate('sessions', u, d).find(x => x.status === 'plan'); if (s && !l.some(b => b.cat === 'sport')) r.push({ key: 'training', title: 'Тренировка', min: s.minutes, cat: 'sport', why: `По программе: ${s.title}` });
  if (!has('breakfast', 'lunch', 'dinner')) r.push({ key: 'lunch', title: 'Обед', min: 35, cat: 'food', why: 'В плане нет еды' });
  if (!has('sleepprep')) r.push({ key: 'sleepprep', title: 'Подготовка ко сну', min: 30, cat: 'care', why: 'Чтобы лечь вовремя' });
  if (!l.some(b => b.cat === 'walk' || b.cat === 'sport')) r.push({ key: 'walk', title: 'Прогулка', min: 30, cat: 'walk', why: 'В дне мало движения' });
  if (!l.some(b => b.cat === 'rest' && b.key !== 'break')) r.push({ key: 'rest', title: 'Отдых', min: 30, cat: 'rest', why: 'Время без дел' });
  if (!has('reading') && mine('habits', u).some(h => h.key === 'read' && h.on)) r.push({ key: 'reading', title: 'Чтение', min: 20, cat: 'hobby', why: 'Есть в ваших привычках' });
  return r.slice(0, 3);
}
export function addIdea(u: UserId, d: ISO, i: ReturnType<typeof ideas>[number]) { const c = base(u, d), x = place(u, d, { title: i.title, kind: kindOf(i.key), cat: i.cat, min: i.min, before: i.key === 'sleepprep' ? 'sleep' : undefined, user: u, src: 'suggest' }); if (x && i.key === 'sleepprep') save([{ t: 'blocks', rec: { ...x.block, key: 'sleepprep', start: hhmm(c.bed - i.min) } }]); if (x) { const l = [get('blocks', x.block.id) as Block]; link(u, d, l); save([{ t: 'blocks', rec: l[0] }]); } return x; }
export const gapsOf = (l: Block[], wake: number, bed: number) => { const r: Slot[] = []; let c = wake; for (const b of l) { const s = abs(b.start, wake); if (s - c >= 30) r.push({ s: c, e: s }); c = Math.max(c, s + b.min); } if (bed - c >= 30) r.push({ s: c, e: bed }); return r; };
export const weekOf = (d: ISO) => Array.from({ length: 7 }, (_, i) => add(monday(d), i));


/** Шаблоны дней: обычный текст, который можно править как угодно */
export const TEMPLATES: { t: DayType; n: string; i: string; c: string; text: (u: UserId) => string }[] = [
  { t: 'school', n: 'Школьный день', i: 'book', c: 'blue', text: u => `Школьный день. Подъём в ${hhmm(Math.min(mins(W(u)), 430))}, завтрак, школа с 8:30 до 14:00, после школы обед и отдых, потом домашка на час, вечером прогулка и чтение 30 минут, сон в ${B0(u)}` },
  { t: 'work', n: 'Рабочий день', i: 'zap', c: 'indigo', text: u => `Рабочий день. Подъём в ${hhmm(Math.min(mins(W(u)), 440))}, зарядка 10 минут, работа с 9:00 до 18:00, вечером ужин, прогулка и чтение 30 минут, сон в ${B0(u)}` },
  { t: 'off', n: 'Выходной', i: 'coffee', c: 'teal', text: u => `Выходной. Хочу выспаться, неспешный завтрак, уборка 40 минут, днём прогулка на час, вечером фильм, сон в ${B0(u)}` },
  { t: 'train', n: 'День тренировок', i: 'dumbbell', c: 'green', text: u => `День тренировок. Подъём в ${W(u)}, зарядка 10 минут, днём тренировка на 50 минут, после тренировки отдых 40 минут, вечером растяжка 15 минут, сон в ${B0(u)}` },
  { t: 'recovery', n: 'День восстановления', i: 'leaf', c: 'purple', text: u => `День восстановления. Хочу выспаться, днём спокойная прогулка 40 минут, дневной сон 30 минут, вечером растяжка 15 минут и чтение, сон в ${B0(u)}` },
  { t: 'family', n: 'Семейный день', i: 'users', c: 'pink', text: u => `Семейный день. Мы ${u === 'son' ? 'с папой' : 'с сыном'} вместе готовим завтрак в 9:30, днём прогулка на полтора часа, потом вместе обед, вечером настольные игры и фильм, сон в ${B0(u)}` },
  { t: 'free', n: 'Свободный день', i: 'sun', c: 'orange', text: u => `Свободный день. Без обязательных дел, днём прогулка 45 минут, вечером отдых на час, сон в ${B0(u)}` },
];
const W = (u: UserId) => user(u)?.survey.wake ?? '07:00', B0 = (u: UserId) => user(u)?.survey.bed ?? '23:00';
