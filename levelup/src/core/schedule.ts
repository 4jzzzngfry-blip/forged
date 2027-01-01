import { hhmm, mins } from './dates.ts';
import { PART, kindOf, type Found } from './nlp.ts';
import type { Cat, Owner } from './types.ts';
/** Расстановка дел по часам. Чистые функции: минуты от начала дня, после полуночи больше 1440 */
export interface Slot { s: number; e: number }
export interface Put { start: number; min: number; title: string; cat: Cat; key?: string; fixed?: boolean; suggest?: boolean; user: Owner; of?: number; note?: string; src?: 'ai' | 'rule' }
export interface Opt {
  wake: number; bed: number; from?: number; busy?: Slot[]; busyBoth?: Slot[]; skip?: string[]; help: boolean; variant?: number; road?: Record<string, number>; roadAll?: number; owner: Owner; kid?: boolean; wakeSet?: boolean;
}
export interface Laid { puts: Put[]; notes: string[]; left: string[] }
const up = (n: number) => Math.ceil(n / 5) * 5, clock = (m: number) => hhmm(m);
export const free = (l: Slot[], s: number, e: number) => l.every(x => x.e <= s || x.s >= e);
/** Ближайшее к ideal свободное место длиной len внутри [a, b] */
export function gap(busy: Slot[], len: number, a: number, b: number, ideal = a, pad = 0): number | undefined {
  let best: number | undefined; const ok = (s: number) => s >= a && s + len <= b && free(busy, s, s + len), at = [a, ideal, b - len, ...busy.flatMap(x => [x.e + pad, x.e, x.s - len - pad, x.s - len])].map(up);
  for (const s of at) if (ok(s) && (best === undefined || Math.abs(s - ideal) < Math.abs(best - ideal) || (Math.abs(s - ideal) === Math.abs(best - ideal) && s < best))) best = s;
  return best;
}
export type Item = Pick<Found, 'title' | 'kind' | 'cat' | 'min' | 'minSet' | 'start' | 'rel' | 'part' | 'after' | 'before' | 'then'> & { user: Owner; src?: 'ai' | 'rule'; note?: string };
const MEALS = ['breakfast', 'lunch', 'dinner'];
export function layout(items: Item[], o: Opt): Laid {
  const puts: Put[] = [], notes: string[] = [], left: string[] = [], v = o.variant ?? 0, lo = Math.max(o.wake, o.from ?? 0), pad = [10, 20, 5][v % 3];
  const occ = (who: Owner) => [...(o.busy ?? []), ...(who === 'both' ? o.busyBoth ?? [] : []), ...puts.map(p => ({ s: p.start, e: p.start + p.min }))];
  const way = (i: Item) => (i.kind?.go ? o.road?.[i.kind.k] ?? o.roadAll ?? (o.help ? i.kind.go : 0) : 0);
  const push = (i: Item, start: number, min: number, fixed: boolean) => { puts.push({ start, min, title: i.title, cat: i.cat, key: i.kind?.k, fixed, user: i.user, src: i.src, note: i.note }); return puts.length - 1; };
  /** Дорога туда и обратно; соседние дела вне дома делят одну дорогу */
  const roads = (n: number, w: number, both = true) => {
    if (!w) return; const p = puts[n], b = occ(p.user), e = p.start + p.min, sug = o.roadAll === undefined && o.road?.[p.key!] === undefined, r = (start: number, min: number, title: string) => min >= 5 && puts.push({ start, min, title, cat: 'road', user: p.user, of: n, suggest: sug });
    const near = (t: number, back: boolean) => puts.some(x => x.cat === 'road' && (back ? x.start >= t && x.start - t < 25 : t - (x.start + x.min) >= 0 && t - (x.start + x.min) < 25) && x.of !== n);
    const before = Math.max(o.from ?? 0, ...b.filter(x => x.e <= p.start).map(x => x.e)); if (!near(p.start, false)) { const w1 = Math.min(w, p.start - before); if (w1 === w || w1 >= 10) r(p.start - w1, w1, 'Дорога'); }
    if (both) { const next = Math.min(1e9, ...b.filter(x => x.s >= e).map(x => x.s)); if (!near(e, true)) { const w2 = Math.min(w, next - e); if (w2 === w || w2 >= 10) r(e, w2, 'Дорога обратно'); } }
  };
  // 1. Дела с точным временем
  const sch = (i: Item): Item => (i.start === undefined && i.kind && ['school', 'work', 'uni', 'exam'].includes(i.kind.k) ? { ...i, start: undefined } : i);
  const fixed = items.map(sch).filter(i => i.start !== undefined && i.rel === 'at').sort((a, b) => a.start! - b.start!);
  for (const i of fixed) {
    let s = i.start!; if (!free(occ(i.user), s, s + i.min)) { const g = gap(occ(i.user), i.min, s, o.bed, s); if (g === undefined) { left.push(i.title); continue; } notes.push(`«${i.title}» стоит в ${clock(g)}: в ${clock(s)} уже занято`); s = g; }
    push(i, s, i.min, true);
  }
  // 2. Школа и работа без времени: обычные часы, это предположение
  for (const i of items.filter(i => i.start === undefined && i.kind && ['school', 'work', 'uni', 'exam'].includes(i.kind.k))) {
    const k = i.kind!, base = Math.max(k.k === 'school' ? 510 : k.k === 'exam' ? 600 : 540, o.wake + 50 + way(i)), len = o.kid && k.k === 'school' && !i.minSet ? 270 : i.min, s = gap(occ(i.user), len, Math.max(up(base), o.from ?? 0), 1200, up(base));
    if (s === undefined) { const now = o.from ?? 0, sl = Math.min(len, 60); if (now < base + len && base + len - now >= sl && free(occ(i.user), up(now), base + len)) push(i, up(now), up(base + len) - up(now), true); else left.push(i.title); continue; }
    push(i, s, len, true); notes.push(`Время не указано: «${i.title}» стоит с ${clock(s)} до ${clock(s + len)}. Проверьте и поправьте`);
  }
  // «После работы заехать в магазин»: не возвращаемся домой между делами
  const chain = new Set<number>(), via = new Set<Item>();
  for (const i of items.filter(i => i.start === undefined && i.after && way(i) && !MEALS.includes(i.kind!.k))) {
    const n = puts.findIndex(p => p.key === i.after && p.cat !== 'road' && kindOf(p.key)?.go); if (n < 0 || chain.has(n)) continue;
    const e = puts[n].start + puts[n].min; if (!free(occ(i.user), e, e + 10 + i.min) || e + 10 + i.min > o.bed - 60) continue;
    puts.push({ start: e, min: 10, title: 'Дорога', cat: 'road', user: i.user, of: n, suggest: true }); push(i, e + 10, i.min, false); chain.add(n); via.add(i);
  }
  puts.map((p, n) => [p, n] as const).filter(([p]) => p.cat !== 'road').sort((a, b) => a[0].start - b[0].start).forEach(([p, n]) => roads(n, way({ kind: kindOf(p.key) } as Item), !chain.has(n)));
  const need = (k: string) => o.help && !o.skip?.includes(k) && !items.some(i => i.kind?.k === k), sug = (title: string, cat: Cat, start: number, min: number, key?: string) => puts.push({ start, min, title, cat, key, suggest: true, user: o.owner });
  // 3. Сборы утром и подготовка ко сну
  if (need('hygiene') && lo <= o.wake + 20 && free(occ(o.owner), up(lo), up(lo) + 15)) sug('Умыться и собраться', 'care', up(lo), 15, 'hygiene');
  if (need('sleepprep') && o.bed - 30 > lo && free(occ(o.owner), o.bed - 30, o.bed)) sug('Подготовка ко сну', 'care', o.bed - 30, 30, 'sleepprep');
  const end = puts.some(p => p.key === 'sleepprep') ? o.bed - 30 : o.bed;
  // 4. Еда: сначала обязательные окна, потом остальные дела вокруг неё
  const mealAt = (k: string, want?: Item) => {
    const ev = want?.part, W: Record<string, [number, number, number]> = { breakfast: [o.wake + 10, Math.max(660, o.wake + 180), o.wake + 20], lunch: [Math.max(705, o.wake + 180), 990, 780], dinner: [Math.min(1050, end - 120), Math.min(1290, end - 30), o.kid ? 1110 : 1140] };
    const [a, b, ideal] = W[k], len = want?.min ?? kindOf(k)!.min, who = want?.user ?? o.owner, l = occ(who), s = gap(l, len, Math.max(a, o.from ?? 0), b + len, Math.max(ideal, up(o.from ?? 0))) ?? gap(l, Math.min(len, 15), Math.max(a, o.from ?? 0), b + 15, ideal);
    void ev; if (s === undefined) { if (want) left.push(want.title); return; } const m = free(l, s, s + len) ? len : 15;
    if (want) { push(want, s, m, false); } else sug(kindOf(k)!.t, 'food', s, m, k);
  };
  for (const k of MEALS) { const w = items.find(i => i.kind?.k === k && !(i.start !== undefined && i.rel === 'at')); if (w) { if (w.start === undefined && !w.after && !w.then) mealAt(k, w); } else if (need(k) && !(k === 'breakfast' && lo > Math.max(660, o.wake + 180)) && !(k === 'lunch' && lo > 990) && !(k === 'dinner' && lo > 1260)) mealAt(k); }
  // 5. Остальное по порядку текста
  let cur = lo + 15; const flex = items.filter(i => !(i.start !== undefined && i.rel === 'at') && !(i.kind && ['school', 'work', 'uni', 'exam'].includes(i.kind.k)) && !via.has(i) && !puts.some(p => p.key && MEALS.includes(p.key) && p.key === i.kind?.k && p.title === i.title));
  const light = flex.reduce((n, i) => n + i.min, 0) < (end - lo) * .35;
  const walkOrder = items.map(i => ({ i, f: flex.includes(i) }));
  for (const { i, f } of walkOrder) {
    if (!f) { const p = puts.find(p => p.title === i.title && p.cat === i.cat); if (p && (i.start === undefined || i.rel === 'at')) cur = Math.max(cur, p.start + p.min); continue; }
    const w = way(i), full = i.min, win = i.part ? PART[i.part] : i.kind?.win ?? [lo, end], anchor = i.after ? puts.filter(p => p.key === i.after || (p.cat === 'road' && p.of !== undefined && puts[p.of].key === i.after)).reduce((m, p) => Math.max(m, p.start + p.min), 0) : 0, pre = i.before && i.before !== 'sleep' ? puts.find(p => p.key === i.before)?.start : undefined;
    let a = Math.max(lo, win[0], anchor ? anchor + 5 : 0, i.rel === 'after' && i.start !== undefined ? i.start : 0), b = Math.min(end, Math.max(win[1] + (i.part ? 0 : 30), a + full + 1), pre ?? 1e9, i.rel === 'before' && i.start !== undefined ? i.start : 1e9); if (anchor && !i.part) b = Math.min(end, pre ?? 1e9);
    if (i.part === 'вечер' && end - a < full) a = Math.max(lo, end - 300);
    // После еды перед спортом нужен небольшой отдых
    const l0 = occ(i.user), ate = i.cat === 'sport' && i.kind?.k !== 'warmup' ? puts.filter(p => p.cat === 'food' && p.min > 15).map(p => ({ s: p.start, e: p.start + p.min + 45 })) : [], l = [...l0, ...ate];
    const tail = (x: number) => x + 2 * w, ideal = i.before === 'sleep' ? end - full : Math.max(a, cur + (light && !i.then ? 15 : pad) + (v % 3 === 1 && !i.part ? 20 : 0)) + (i.part === 'вечер' && v % 3 === 2 ? 30 : 0);
    const tryIn = (list: Slot[], len: number, x: number, y: number) => { const g = gap(list, tail(len), x, y, Math.max(x, Math.min(ideal, y - tail(len))), 5); return g === undefined ? undefined : g + w; };
    // Сначала позже предыдущего дела, затем любое место в окне, затем весь день, затем короче
    const c = Math.min(Math.max(a, cur + 5), b); let len = full, s = (i.before === 'sleep' ? undefined : tryIn(l, len, c, b)) ?? tryIn(l, len, a, b) ?? tryIn(l0, len, a, b);
    if (s === undefined) s = tryIn(l0, len, Math.max(lo, anchor, i.rel === 'after' ? i.start! : 0), Math.min(end, pre ?? 1e9, i.rel === 'before' ? i.start! : 1e9));
    if (s === undefined && !i.minSet && full > 25) { len = up(full * .6); s = tryIn(l0, len, Math.max(lo, anchor), Math.min(end, pre ?? 1e9)); if (s !== undefined) notes.push(`«${i.title}» короче обычного: день плотный`); }
    if (s === undefined) { left.push(i.title); continue; }
    const n = push(i, s, len, i.rel !== 'at'); puts[n].fixed = false; roads(n, w); cur = s + len + (puts.some(p => p.of === n) ? w : 0);
  }
  // 6. Короткий перерыв после долгой сосредоточенной работы, если место есть
  if (o.help) for (const p of puts.filter(p => p.cat === 'study' && p.min >= 45 && p.min < 200 && !kindOf(p.key)?.go)) { const e = p.start + p.min; if (e + 10 <= end && free(occ(p.user), e, e + 10) && puts.some(x => x.start >= e + 10 && x.start < e + 60)) puts.push({ start: e, min: 10, title: 'Перерыв', cat: 'rest', suggest: true, user: p.user, key: 'break', of: puts.indexOf(p) }); }
  const spare = o.bed - lo - puts.reduce((n, p) => n + p.min, 0); if (spare < 90 && puts.length > 5 && o.bed - lo > 300) notes.push('День получился плотным. Можно написать: «сделай полегче»');
  if (left.length) notes.push(`Не поместилось: ${left.join(', ')}. Лучше перенести на другой день`);
  return { puts, notes, left };
}

/** Сдвигает мешающие дела на ближайшее свободное место. pinned остаётся там, куда его поставил человек */
export interface Mov { id: string; s: number; min: number; fixed?: boolean; of?: string; done?: boolean; both?: boolean }
export function settle(all: Mov[], pinned: string[], o: { wake: number; bed: number; from?: number; busyBoth?: Slot[] }) {
  const pin = new Set(pinned), moved = new Map<string, number>(), stuck: string[] = [], put: Slot[] = [], root = (x: Mov) => (x.of ? all.find(y => y.id === x.of) ?? x : x), isHard = (x: Mov) => { const r = root(x); return pin.has(r.id) || !!r.fixed || !!r.done || !!x.done; };
  const hard = all.filter(isHard); hard.forEach(x => put.push({ s: x.s, e: x.s + x.min }));
  for (const x of hard) if (!x.of && !pin.has(x.id) && all.some(y => pin.has(root(y).id) && y.s < x.s + x.min && x.s < y.s + y.min)) stuck.push(x.id);
  const pack = all.filter(x => !isHard(x) && root(x) === x).sort((a, b) => a.s - b.s).map(x => { const kids = all.filter(k => k.of === x.id), a = Math.min(x.s, ...kids.map(k => k.s)); return { x, kids, a, e: Math.max(x.s + x.min, ...kids.map(k => k.s + k.min)) }; });
  const other = (x: Mov) => (x.both ? o.busyBoth ?? [] : []), away: typeof pack = [];
  // Сначала остаётся всё, что никому не мешает, и только потом переезжает остальное
  for (const p of pack) if (free([...put, ...other(p.x)], p.a, p.e)) put.push({ s: p.a, e: p.e }); else away.push(p);
  for (const p of away) {
    const len = p.e - p.a, s = gap([...put, ...other(p.x)], len, Math.max(o.wake, o.from ?? 0), o.bed, p.a); if (s === undefined) { stuck.push(p.x.id); continue; }
    put.push({ s, e: s + len }); if (s !== p.a) [p.x, ...p.kids].forEach(k => moved.set(k.id, k.s + s - p.a));
  }
  return { moved, stuck };
}
/** Минуты блока; ночные часы до подъёма относятся к концу этого дня */
export const abs = (t: string, wake: number) => { const m = mins(t); return m < wake - 240 && m < 300 ? m + 1440 : m; };
