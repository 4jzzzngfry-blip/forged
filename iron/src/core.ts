/** IRON: данные, план на день, уровни и разбор заданий. Всё считается на телефоне, без сети и без ИИ */
import { addDays, diffDays, fromMin, toMin, weekday } from '../../src/core/dates.ts';
import { kindOf, parseDay, type Kind } from '../../src/core/slots.ts';

export type Attr = 'power' | 'mind' | 'will' | 'energy';
export const ATTR: Record<Attr, { name: string; c: string }> = { power: { name: 'Сила', c: '#ff6b6b' }, mind: { name: 'Ум', c: '#f3c443' }, will: { name: 'Дисциплина', c: '#5d93ff' }, energy: { name: 'Энергия', c: '#2cc7a0' } };
export type Goal = 'strong' | 'fit' | 'tech' | 'will' | 'mind' | 'phone' | 'sleep' | 'calm';
export type Block = 'phone' | 'lazy' | 'chaos' | 'tired' | 'drop' | 'shy';
export interface Me { age: number; h: number; w: number; goals: Goal[]; block: Block[]; busy?: { name: string; from: string; to: string }; sport?: { names: string[]; days: number[]; times: string[] }; wake: string; bed: string }
export interface Own { id: string; name: string; time?: string; min?: number; days: number[]; date?: string; from: string; attr: Attr; kind: Kind; cut?: string[] }
export type Feel = 'great' | 'ok' | 'low' | 'pain';
export interface Run { id: string; name: string; end: number; total: number; date: string }
export interface State { v: 1; me: Me | null; start: string; own: Own[]; done: Record<string, Record<string, [number, Attr]>>; count: Record<string, Record<string, number>>; pct: Record<string, number>; feel: Record<string, { f: Feel; zone?: string }>; lv: Record<string, { n: number; at: string }>; on: string[]; off: string[]; weights: { d: string; w: number }[]; rank: number; run?: Run | null; saved?: string }
export const fresh = (): State => ({ v: 1, me: null, start: '', own: [], done: {}, count: {}, pct: {}, feel: {}, lv: {}, on: [], off: [], weights: [], rank: 0 });
export const okState = (s: any): s is State => !!s && s.v === 1 && Array.isArray(s.own) && s.own.every((o: any) => typeof o?.id === 'string' && typeof o.name === 'string' && Array.isArray(o.days) && o.attr in ATTR) && ['done', 'count', 'pct', 'feel', 'lv'].every(k => s[k] && typeof s[k] === 'object') && Array.isArray(s.weights) && (!s.me || typeof s.me.age === 'number' && Array.isArray(s.me.goals) && Array.isArray(s.me.block) && /^\d\d:\d\d$/.test(s.me.wake) && /^\d\d:\d\d$/.test(s.me.bed));

/* ---------- Ежедневные привычки: каждая растёт вместе с человеком ---------- */
export type Act = 'timer' | 'count' | 'check' | 'camera' | 'scan' | 'plan';
export interface Habit { name: string; why: string; attr: Attr; act: Act; steps: number[]; unit: [string, string, string]; when?: 'morning' | 'day' | 'evening' | 'night'; fit: (Goal | Block)[] }
const MIN: [string, string, string] = ['минута', 'минуты', 'минут'];
export const HABITS: Record<string, Habit> = {
  bed: { name: 'Заправить кровать', why: 'Первая победа за две минуты', attr: 'will', act: 'check', steps: [], unit: MIN, when: 'morning', fit: ['will', 'lazy', 'drop'] },
  charge: { name: 'Зарядка', why: 'Разбудить тело', attr: 'power', act: 'timer', steps: [3, 5, 7, 10], unit: MIN, when: 'morning', fit: ['strong', 'fit', 'tired', 'lazy'] },
  water: { name: 'Вода', why: 'Понемногу за весь день', attr: 'energy', act: 'count', steps: [4, 5, 6, 7], unit: ['стакан', 'стакана', 'стаканов'], fit: ['fit', 'strong', 'tech', 'tired'] },
  study: { name: 'Учёба без отвлечений', why: 'Один предмет, телефон в сторону', attr: 'mind', act: 'timer', steps: [15, 25, 35, 45], unit: MIN, when: 'day', fit: ['mind', 'mind', 'lazy'] },
  phone: { name: 'Без телефона', why: 'Положи экраном вниз и займись делом', attr: 'will', act: 'timer', steps: [20, 30, 45, 60, 90], unit: MIN, when: 'day', fit: ['phone', 'phone', 'phone'] },
  walk: { name: 'Прогулка', why: 'Свежий воздух, быстрый шаг', attr: 'energy', act: 'check', steps: [10, 15, 20, 30, 40], unit: MIN, when: 'day', fit: ['fit', 'calm', 'tired'] },
  read: { name: 'Чтение', why: 'Книга вместо ленты', attr: 'mind', act: 'timer', steps: [5, 10, 15, 20, 30], unit: MIN, when: 'evening', fit: ['mind', 'phone', 'calm'] },
  calm: { name: 'Спокойное дыхание', why: 'Вдох на 4, выдох на 6', attr: 'energy', act: 'timer', steps: [2, 3, 5], unit: MIN, when: 'evening', fit: ['calm', 'calm', 'shy', 'sleep'] },
  plan: { name: 'План на завтра', why: 'Запиши три дела', attr: 'will', act: 'plan', steps: [], unit: MIN, when: 'evening', fit: ['will', 'chaos', 'chaos', 'drop'] },
  sleep: { name: 'Телефон в сторону, спать', why: 'Сон делает тебя сильнее', attr: 'energy', act: 'check', steps: [], unit: MIN, when: 'night', fit: ['sleep', 'sleep', 'sleep', 'tired', 'tired', 'phone'] },
};
export const goalOf = (s: State, k: string) => { const h = HABITS[k]; return h.steps.length ? h.steps[Math.min(h.steps.length - 1, s.lv[k]?.n ?? 0)] : 0; };
/** Сначала три привычки, потом четыре, потом пять: больше сразу никто не держит */
export const habitRoom = (day: number) => day < 8 ? 3 : day < 15 ? 4 : 5;
export function habitsOf(s: State, date: string): string[] {
  const me = s.me!, want = [...me.goals, ...me.block] as string[], keys = Object.keys(HABITS).filter(k => !s.off.includes(k)), out = s.on.filter(k => HABITS[k] && !s.off.includes(k)), room = habitRoom(diffDays(s.start, date) + 1);
  const val = (k: string) => HABITS[k].fit.filter(x => want.includes(x)).length + (out.some(o => HABITS[o].attr === HABITS[k].attr) ? 0 : .6);
  while (out.length < room) { const k = keys.filter(x => !out.includes(x)).sort((a, b) => val(b) - val(a))[0]; if (!k) break; out.push(k); }
  return out;
}
/** Раз в неделю: получается — чуть больше, не получается — чуть меньше */
export function grow(s: State, today: string): { s: State; up: string[]; down: string[] } {
  if (!s.me || today < s.start) return { s, up: [], down: [] };
  const lv = { ...s.lv }, up: string[] = [], down: string[] = [];
  for (const k of habitsOf(s, today)) {
    const h = HABITS[k]; if (!h.steps.length) continue; const c = lv[k]; if (!c) { lv[k] = { n: 0, at: today }; continue; }
    if (diffDays(c.at, today) < 7) continue; const n = Array.from({ length: 7 }, (_, i) => addDays(today, -1 - i)).filter(d => s.done[d]?.[k]).length;
    const to = Math.max(0, Math.min(h.steps.length - 1, c.n + (n >= 5 ? 1 : n <= 2 ? -1 : 0))); if (to > c.n) up.push(k); if (to < c.n) down.push(k); lv[k] = { n: to, at: today };
  }
  return { s: { ...s, lv }, up, down };
}

/* ---------- План дня ---------- */
export interface Row { id: string; name: string; sub: string; time?: string; min?: number; attr: Attr; act: Act; kind: 'busy' | 'own' | 'habit' | 'train'; sport?: boolean; goal?: number; unit?: [string, string, string]; xp: number }
const bedMin = (me: Me) => { const b = toMin(me.bed); return b < 600 ? b + 1440 : b; };
export const ownOn = (s: State, d: string) => s.own.filter(o => o.date ? o.date === d : o.days.includes(weekday(d)) && d >= o.from && !o.cut?.includes(d));
const sportsOn = (s: State, d: string) => ownOn(s, d).filter(o => o.kind === 'workout').length;
/** Дни тренировок с камерой: только там, где нет своих, и не больше трёх в неделю */
export function trainDays(s: State): number[] {
  const own = new Set(s.own.filter(o => o.kind === 'workout' && !o.date).flatMap(o => o.days)), free = [0, 1, 2, 3, 4, 5, 6].filter(d => !own.has(d)), want = Math.min(free.length, Math.max(1, 3 - own.size)), out: number[] = [];
  const gap = (a: number, b: number) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);
  while (out.length < want) { const rest = free.filter(d => !out.includes(d)).sort((a, b) => (Math.min(...[...out, 9].map(x => x === 9 ? 3 : gap(b, x))) - Math.min(...[...out, 9].map(x => x === 9 ? 3 : gap(a, x)))) || a - b); out.push(rest[0]); }
  return out.sort();
}
export function dayRows(s: State, d: string): Row[] {
  const me = s.me!; if (!me) return []; const wd = weekday(d), rows: Row[] = [], wake = toMin(me.wake), bed = bedMin(me), taken: [number, number][] = [];
  if (me.busy && wd < 5) { const a = toMin(me.busy.from), b = toMin(me.busy.to), len = b > a ? b - a : b + 1440 - a; rows.push({ id: 'busy', name: me.busy.name, sub: `до ${me.busy.to}`, time: me.busy.from, min: len, attr: 'mind', act: 'check', kind: 'busy', xp: 0 }); taken.push([a - 30, a + len + 30]); }
  for (const o of ownOn(s, d)) { if (o.time) { const a = toMin(o.time); taken.push([a - 10, a + (o.min ?? 30) + 20]); } const busy = o.kind === 'busy', w = o.kind === 'workout'; rows.push({ id: o.id, name: o.name, sub: o.time && o.min ? `до ${fromMin(toMin(o.time) + o.min)}` : o.min ? `${o.min} мин` : 'Твоё задание', time: o.time, min: o.min, attr: o.attr, act: !busy && !w && o.min && o.min <= 180 && !o.time ? 'timer' : 'check', kind: busy ? 'busy' : 'own', sport: w, goal: o.min, unit: MIN, xp: busy ? 0 : w ? 20 : 10 }); }
  if (d < s.start) return sort(rows, wake);
  /** Ближайшее свободное место после from */
  const slot = (from: number, len: number, end = bed - 40) => { let t = Math.max(from, wake + 15); for (let i = 0; i < 40; i++) { const hit = taken.find(([a, b]) => t < b && t + len > a); if (!hit) break; t = hit[1]; } t = Math.ceil(t / 5) * 5; if (t + len > end) return undefined; taken.push([t, t + len + 10]); return fromMin(t); };
  const after = me.busy && wd < 5 ? toMin(me.busy.to) + 60 : wake + 180, n = sportsOn(s, d);
  if (!n && trainDays(s).includes(wd)) rows.push({ id: 'train', name: 'Тренировка с камерой', sub: 'Покажу, посчитаю и поправлю', time: slot(after, 20), min: 15, attr: 'power', act: 'camera', kind: 'train', xp: 30 });
  if (n > 1) rows.push({ id: 'rest', name: 'Восстановление', sub: 'Поесть, растянуться 5 минут, без нагрузки', attr: 'energy', act: 'check', kind: 'habit', xp: 10 });
  for (const k of habitsOf(s, d)) {
    const h = HABITS[k], g = goalOf(s, k), len = h.act === 'count' ? 0 : g || 5; let time: string | undefined;
    if (k === 'sleep') time = fromMin(bed - 30); else if (h.when === 'morning') time = slot(wake + (k === 'bed' ? 15 : 20), len, wake + 90); else if (h.when === 'day') time = slot(after + 40, len); else if (h.when === 'evening') time = slot(bed - (k === 'read' ? 90 : k === 'plan' ? 75 : 60), len, bed - 30);
    rows.push({ id: k, name: h.name, sub: h.why, time, min: h.act === 'timer' ? g : undefined, goal: g || undefined, unit: h.unit, attr: h.attr, act: h.act, kind: 'habit', xp: 10 });
  }
  return sort(rows, wake);
}
const sort = (r: Row[], wake: number) => { const k = (x: Row) => { if (!x.time) return 5000; const t = toMin(x.time); return t < wake - 120 ? t + 1440 : t; }; return r.sort((a, b) => k(a) - k(b)); };
export const isDone = (s: State, d: string, id: string) => !!s.done[d]?.[id];
export const todo = (s: State, d: string) => dayRows(s, d).filter(r => r.kind !== 'busy');
export const percent = (s: State, d: string) => { const r = todo(s, d); return r.length ? Math.round(r.filter(x => isDone(s, d, x.id)).length / r.length * 100) : 0; };
const stamp = (s: State, d: string): State => ({ ...s, pct: { ...s.pct, [d]: percent(s, d) } });
export function mark(s: State, d: string, id: string, yes: boolean, xp?: [number, Attr]): State {
  const r = xp ? null : dayRows(s, d).find(x => x.id === id), day = { ...s.done[d] }; if (yes) { const v = xp ?? (r ? [r.xp, r.attr] as [number, Attr] : null); if (!v) return s; day[id] = v; } else delete day[id];
  delete day.all; let n: State = { ...s, done: { ...s.done, [d]: day } }; if (percent(n, d) === 100) n = { ...n, done: { ...n.done, [d]: { ...day, all: [25, 'will'] } } };
  return stamp(n, d);
}
export function bump(s: State, d: string, id: string, by: number): State {
  const r = dayRows(s, d).find(x => x.id === id); if (!r?.goal) return s; const c = Math.max(0, Math.min(r.goal, (s.count[d]?.[id] ?? 0) + by)), n: State = { ...s, count: { ...s.count, [d]: { ...s.count[d], [id]: c } } }; return mark(n, d, id, c >= r.goal);
}
export const xpOf = (s: State) => Object.values(s.done).reduce((a, d) => a + Object.values(d).reduce((x, [v]) => x + v, 0), 0);
export const attrs = (s: State) => { const o: Record<Attr, number> = { power: 0, mind: 0, will: 0, energy: 0 }; for (const d of Object.values(s.done)) for (const [v, a] of Object.values(d)) o[a] += v; return o; };
/** Уровень черты: каждый следующий дольше предыдущего */
export const attrLevel = (xp: number) => { let l = 1, need = 40; while (xp >= need) { xp -= need; l++; need += 20; } return { l, k: xp / need }; };
export const RANKS: [string, number, string][] = [['Железо', 0, '#aab4c8'], ['Бронза', 300, '#dd9560'], ['Серебро', 900, '#dfe6f5'], ['Золото', 2000, '#f3c443'], ['Платина', 4000, '#7fe3e0'], ['Титан', 7500, '#8fa8ff']];
export const rankOf = (xp: number) => RANKS.reduce((n, r, i) => xp >= r[1] ? i : n, 0);
/** Серия: день засчитан, если сделана половина. Сегодняшний день серию не рвёт, день болезни тоже */
export function streak(s: State, today: string) { let n = 0, d = today; if ((s.pct[d] ?? 0) < 50) d = addDays(d, -1); for (let i = 0; i < 2000 && d >= s.start; i++, d = addDays(d, -1)) { if ((s.pct[d] ?? 0) >= 50) n++; else if (s.feel[d]?.f !== 'pain') break; } return n; }

/* ---------- Что делать сейчас ---------- */
export interface Now { kind: 'feel' | 'live' | 'soon' | 'do' | 'scan' | 'done' | 'night' | 'wait'; title: string; text: string; btn?: string; row?: Row }
const inside = (m: number, a: number, len: number) => m >= a && m < a + len;
export const verb = (r: Row) => r.act === 'camera' ? 'Начать тренировку' : r.act === 'timer' ? `Начать, ${r.goal ?? r.min} мин` : r.act === 'count' ? '+1 стакан' : r.act === 'plan' ? 'Записать' : 'Сделано';
export function now(s: State, d: string, m: number, scanAge: number | null, skip: string[] = []): Now {
  const me = s.me!, rows = dayRows(s, d), open = rows.filter(r => r.kind !== 'busy' && !isDone(s, d, r.id)), bed = bedMin(me), wake = toMin(me.wake), late = m < wake - 90 ? m + 1440 : m;
  if (late >= bed + 10) return { kind: 'night', title: 'Пора спать', text: 'Остальное сделаешь завтра. Сейчас важнее сон.', row: open.find(r => r.id === 'sleep'), btn: open.some(r => r.id === 'sleep') ? 'Ложусь' : undefined };
  if (!s.feel[d] && !skip.includes('feel')) return { kind: 'feel', title: 'Как ты сегодня?', text: 'Подстрою нагрузку под тебя.' };
  const live = rows.find(r => r.time && r.min && (r.kind === 'busy' || r.sport) && !isDone(s, d, r.id) && inside(m, toMin(r.time), r.min)); if (live && !skip.includes(live.id)) return { kind: 'live', title: live.name, text: live.kind === 'busy' ? `Идёт ${live.sub}. Телефон в карман, остальное потом.` : `Идёт ${live.sub}. Работай на технику.`, row: live.kind === 'busy' ? undefined : live, btn: live.kind === 'busy' ? undefined : 'Тренировка сделана' };
  const soon = rows.find(r => r.time && (r.kind === 'busy' || r.kind === 'own') && !isDone(s, d, r.id) && toMin(r.time) > m && toMin(r.time) - m <= 40); if (soon && !skip.includes(soon.id)) return { kind: 'soon', title: soon.name, text: `Через ${toMin(soon.time!) - m} мин, в ${soon.time}. Собирайся.` };
  if ((scanAge === null || scanAge >= 7) && !skip.includes('scan') && s.feel[d]?.f !== 'pain') return { kind: 'scan', title: scanAge === null ? 'Дай посмотрю на тебя' : 'Пора сравнить', text: scanAge === null ? 'Две минуты перед камерой, и тренировки станут под твоё тело.' : 'Прошла неделя. Проверим, что изменилось в твоём теле.', btn: 'Скан тела' };
  const can = open.filter(r => !skip.includes(r.id) && !(r.time && toMin(r.time) > m + 30)), rank = (r: Row) => (r.time ? 0 : 1) + (r.act === 'count' ? 2 : 0), next = can.sort((a, b) => rank(a) - rank(b))[0];
  if (next) return { kind: 'do', title: next.name, text: next.sub === 'Твоё задание' ? 'Это задание от тебя. Закрой его сейчас.' : `${next.sub}.`, row: next, btn: verb(next) };
  if (!open.length) return { kind: 'done', title: 'День закрыт', text: 'Всё сделано. Отдыхай, это тоже часть работы.' };
  const later = open.filter(r => r.time && toMin(r.time) > m)[0]; if (later) return { kind: 'wait', title: 'Пока свободно', text: `Дальше в ${later.time}: ${later.name.toLowerCase()}.` };
  return { kind: 'wait', title: 'Всё, что осталось, ниже', text: 'Выбери любое дело из списка.' };
}

/* ---------- Задания своими словами ---------- */
export interface Draft { name: string; time?: string; min?: number; days: number[]; date?: string; kind: Kind }
export interface Told { list: Draft[]; wake?: string; bed?: string }
const DAYW: [RegExp, number][] = [[/^(пн|понедельник\S*)$/, 0], [/^(вт|вторник\S*)$/, 1], [/^(ср|сред[уаы]|средам)$/, 2], [/^(чт|четверг\S*)$/, 3], [/^(пт|пятниц\S*)$/, 4], [/^(сб|суббот\S*)$/, 5], [/^(вс|воскресен\S*)$/, 6]];
const dayOfWord = (w: string) => DAYW.find(([r]) => r.test(w))?.[1];
const E = '(?=$|[\\s,.;!?])', B = '(^|[\\s,(])', NUMW = 'час|два|три|четыре|пять|шесть|семь|восемь|девять|десять|одиннадцать|двенадцать';
const TIMED = new RegExp(`\\d{1,2}:\\d\\d|${B}(в|с|к|до|около)\\s+(\\d{1,2}|${NUMW})(?!\\d|\\s*(раз|мин|подход|стр|км|задач|урок|упр|слов|%))${E}|${B}\\d{1,2}\\s+(утра|дня|вечера|ночи)${E}|${B}(утром|днем|днём|вечером)${E}`, 'i');
const LEAD = /^(ну\s+|так\s+|короче\s+|ещ[её]\s+|и\s+|потом\s+|а\s+)*((мне|я|надо|нужно|хочу|должен|должна|буду|добавь|добавить|поставь|запиши|напомни|пожалуйста|задание|задачу|чтобы|чтоб)\s+)*/i;
const cap = (x: string) => (x[0]?.toUpperCase() ?? '') + x.slice(1);
/** «В пятницу» — один раз, «по пятницам» — каждую неделю */
const ONCE = /(^|\s)во?\s+(понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)(?=$|[\s,.])/i;
const nextDay = (today: string, wd: number) => addDays(today, (wd - weekday(today) + 7) % 7);
export function tell(text: string, today: string, me?: Me | null): Told {
  const out: Told = { list: [] }, segs = text.replace(/[–—]/g, '-').replace(/(\d)\.(\d\d)(?!\d)/g, '$1:$2').split(/[,;\n!?]|\.(?!\d)/).map(x => x.trim().replace(LEAD, '').trim()).filter(Boolean); let flow: string[] = [];
  const flush = () => { if (!flow.length) return; const r = parseDay(flow.join(', '), today, me?.busy?.to ?? '15:00'); flow = []; if (r.wake) out.wake = r.wake; if (r.bed) out.bed = r.bed; if (r.busy) out.list.push({ name: 'Занятия', time: r.busy[0], min: Math.max(30, toMin(r.busy[1]) - toMin(r.busy[0])), days: [0, 1, 2, 3, 4], kind: 'busy' }); for (const x of r.slots) out.list.push({ name: x.name, time: x.time, min: x.min, days: x.date || x.guess && x.kind !== 'workout' && x.kind !== 'busy' ? [] : x.days, date: x.date ?? (x.guess && x.kind !== 'workout' && x.kind !== 'busy' ? today : undefined), kind: x.kind }); };
  const onlyDays = (x: string) => x.toLowerCase().split(/\s+/).every(w => ['по', 'в', 'и', 'каждый', 'каждую', 'день', 'будням', 'будни', 'выходным', 'выходные', 'ежедневно'].includes(w) || dayOfWord(w) !== undefined);
  for (const seg of segs) {
    const once = ONCE.exec(seg);
    if (TIMED.test(seg) && once) { flush(); const wd = dayOfWord(once[2].toLowerCase())!, r = tell(seg.replace(once[0], ' ').trim(), today, me); out.list.push(...r.list.map(x => ({ ...x, days: [], date: nextDay(today, wd) }))); continue; }
    if (TIMED.test(seg) || onlyDays(seg)) { flow.push(seg); continue; }
    flush(); let t = ` ${seg} `, days: number[] = [], date: string | undefined; const cut = (r: RegExp) => { const m = r.exec(t); if (m) t = t.replace(m[0], ' '); return m; };
    if (once) { cut(ONCE); date = nextDay(today, dayOfWord(once[2].toLowerCase())!); }
    const rel = cut(/\s(сегодня|послезавтра|завтра)(?=\s)/i); if (rel) date = addDays(today, { сегодня: 0, завтра: 1, послезавтра: 2 }[rel[1].toLowerCase()]!);
    if (cut(/\s(каждый день|ежедневно)(?=\s)/i)) days = [0, 1, 2, 3, 4, 5, 6]; else if (cut(/\s(по будням|в будни)(?=\s)/i)) days = [0, 1, 2, 3, 4]; else if (cut(/\s(по выходным|в выходные)(?=\s)/i)) days = [5, 6]; else { const m = /\sпо((\s+(и\s+)?(пн|вт|ср|чт|пт|сб|вс|понедельникам|вторникам|средам|четвергам|пятницам|субботам|воскресеньям))+)(?=\s)/i.exec(t); if (m) { t = t.replace(m[0], ' '); days = m[1].toLowerCase().split(/\s+/).map(dayOfWord).filter(x => x !== undefined) as number[]; } }
    const mm = /(\d{1,3})\s*(мин|минут)/i.exec(t), hh = /\s(\d)\s*(час|ч(?=\s))/i.exec(t), min = mm ? +mm[1] : hh ? +hh[1] * 60 : /полчаса/i.test(t) ? 30 : undefined, name = cap(t.replace(/\s+/g, ' ').trim()).slice(0, 70); if (!name) continue;
    out.list.push({ name, min: min && min <= 300 ? min : undefined, days, date: days.length ? undefined : date ?? today, kind: kindOf(name) === 'busy' ? 'study' : kindOf(name) });
  }
  flush(); return out;
}
export const attrOf = (k: Kind): Attr => k === 'workout' ? 'power' : k === 'study' ? 'mind' : 'will';
let seq = 0; const uid = () => `o${Date.now().toString(36)}${(seq++).toString(36)}`;
export const addDraft = (s: State, x: Draft, today: string): State => ({ ...s, own: [...s.own, { id: uid(), name: x.name.trim(), time: x.time, min: x.min, days: x.days, date: x.days.length ? undefined : x.date ?? today, from: today, kind: x.kind, attr: attrOf(x.kind) }] });
/** Своё занятие заменяет старое с тем же названием, если стоит в те же дни */
export function addAll(s: State, t: Told, today: string): State {
  let n = s; if (n.me && (t.wake || t.bed)) n = { ...n, me: { ...n.me, wake: t.wake ?? n.me.wake, bed: t.bed ?? n.me.bed } };
  for (const x of t.list) { if (!x.name.trim()) continue; if (x.kind === 'busy' && x.name === 'Занятия' && n.me && x.time) { n = { ...n, me: { ...n.me, busy: { name: n.me.busy?.name ?? 'Занятия', from: x.time, to: fromMin(toMin(x.time) + (x.min ?? 360)) } } }; continue; } n = addDraft(n, x, today); }
  return stamp(n, today);
}
export function begin(me: Me, today: string, old?: State | null): State {
  const base = old?.me ? { ...old, me, own: old.own.filter(o => !o.id.startsWith('sp')) } : { ...fresh(), me, start: today }, own: Own[] = [];
  const sp = me.sport; if (sp?.names.length && sp.days.length) sp.times.slice(0, 3).forEach((time, i) => own.push({ id: `sp${i}`, name: sp.names[i % sp.names.length], time, min: 90, days: sp.days, from: today, kind: 'workout', attr: 'power' }));
  const s: State = { ...base, own: [...own, ...base.own], weights: [...base.weights.filter(x => x.d !== today), { d: today, w: me.w }] }; return stamp(grow(s, today).s, today);
}
