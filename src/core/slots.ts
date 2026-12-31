/** Занятия, о которых пользователь рассказал сам. Разбор текста работает на устройстве, без сети и без ИИ */
import type { Answers } from './types.ts';
import { addDays, fromMin, toMin } from './dates.ts';

export interface Slot { id: string; name: string; days: number[]; time: string; min: number; kind?: 'workout' | 'study' | 'personal' | 'busy' }
export interface SlotsValue { days: number[]; time: string; slots?: Slot[]; text?: string }
export const slotsOf = (a: Answers, id: string): Slot[] => (a[id]?.slots ?? []) as Slot[];
export const slotsOk = (v: SlotsValue | undefined) => !v?.text?.trim() && (v?.slots ?? []).every(x => x.name.trim() && x.days.length && x.min > 0);

const ALL = [0, 1, 2, 3, 4, 5, 6];
const DAY: [RegExp, number[]][] = [
  [/^(пн|понедельник.*)$/, [0]], [/^(вт|вторник.*)$/, [1]], [/^(ср|сред[аыуе]|средам)$/, [2]], [/^(чт|четверг.*)$/, [3]],
  [/^(пт|пятниц.*)$/, [4]], [/^(сб|суббот.*)$/, [5]], [/^(вс|воскресен.*)$/, [6]],
  [/^(ежедневно|каждыйдень)$/, ALL], [/^(будн.*|будни)$/, [0, 1, 2, 3, 4]], [/^выходн.*$/, [5, 6]],
];
const WORDS: Record<string, number> = { час: 1, два: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, одиннадцать: 11, двенадцать: 12, двух: 2, трех: 3, четырех: 4, пяти: 5, шести: 6, семи: 7, восьми: 8, девяти: 9, десяти: 10 };
const PART: Record<string, 'am' | 'day' | 'eve' | 'night'> = { утра: 'am', утром: 'am', дня: 'day', днем: 'day', вечера: 'eve', вечером: 'eve', ночи: 'night', ночью: 'night' };
const ROUGH: Record<string, number> = { утром: 480, днем: 840, вечером: 1080 };
const STOP = new Set('у меня мне есть я и а но в с к до на по от за около примерно где-то это еще также там потом затем тоже хожу занимаюсь тренируюсь иду тренировка тренировки тренировку тренировок треня трени треню тренинг первая вторая третья первую вторую раз раза день дня неделю каждый каждую все бывает обычно начинается начинаю длится идет минут минуты мин час часа часов ч - — :'.split(' '));

interface Part { days: number[]; start?: number; end?: number; min?: number; name: string; dayLast: boolean; lead?: boolean; train?: boolean }
const at = (h: number, m: number, p?: string) => {
  let x = h;
  if (p === 'eve' && h < 12) x = h + 12;
  else if (p === 'day' && h < 8) x = h + 12;
  else if (p === 'night' && h === 12) x = 0;
  return (x % 24) * 60 + m;
};

/** Один кусок фразы: дни, время, длительность, название */
function clause(tokens: string[]): Part[] {
  const low = tokens.map(t => t.toLowerCase().replace(/ё/g, 'е'));
  const used = low.map(() => false);
  const p: Part = { days: [], name: '', dayLast: false };
  const except: number[] = [];
  const dayAt = (i: number) => DAY.find(([r]) => r.test(low[i] ?? ''))?.[1];
  let hint: string | undefined;

  for (let i = 0; i < low.length; i++) {
    if (/^кажд/.test(low[i]) && low[i + 1] === 'день') { p.days.push(...ALL); used[i] = used[i + 1] = true; i++; continue; }
    if (/^кроме$/.test(low[i])) { used[i] = true; const d = dayAt(i + 1); if (d) { except.push(...d); used[i + 1] = true; i++; } continue; }
    const d = dayAt(i);
    if (d) {
      used[i] = true; if (!low.slice(0, i).some((x, k) => !used[k] && !STOP.has(x))) p.lead = true; p.dayLast = !low.slice(i + 1).some(x => !STOP.has(x));
      const link = low[i + 1], e = dayAt(i + 2);
      if (d.length === 1 && e?.length === 1 && (link === '-' || (link === 'по' && low[i - 1] === 'с'))) {
        for (let k = d[0]; ; k = (k + 1) % 7) { p.days.push(k); if (k === e[0]) break; }
        used[i + 1] = used[i + 2] = true; i += 2;
      } else p.days.push(...d);
    }
  }
  if (except.length) p.days = (p.days.length ? p.days : ALL).filter(d => !except.includes(d));

  const read = (i: number) => {
    const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(low[i] ?? '');
    const h = m ? +m[1] : low[i] === 'час' ? NaN : WORDS[low[i]];
    if (h === undefined || !(h <= 24) || (m?.[2] && +m[2] > 59)) return null;
    let j = i + 1, hours = false, mins = false;
    if (/^(час|часа|часов|ч)$/.test(low[j] ?? '')) { hours = true; j++; } else if (/^(минут.*|мин)$/.test(low[j] ?? '')) { mins = true; j++; }
    const part = low[j] && ['утра', 'дня', 'вечера', 'ночи'].includes(low[j]) ? PART[low[j]] : undefined;
    if (part) j++;
    return { h, m: +(m?.[2] ?? 0), exact: !!m?.[2], hours, mins, part, next: j };
  };
  const eat = (a: number, b: number) => { for (let k = a; k < b; k++) used[k] = true; };

  const firstName = low.findIndex((x, i) => !used[i] && !STOP.has(x) && !/^\d/.test(x) && WORDS[x] === undefined && !PART[x]);
  const isMark = (i: number) => ROUGH[low[i]] !== undefined || /^\d/.test(low[i]) || WORDS[low[i]] !== undefined;
  /** Делит кусок с двумя занятиями: по порядку «время — название» или «название — время» */
  const split = (i: number) => {
    let cut = i;
    while (cut > 0 && STOP.has(low[cut - 1]) && !used[cut - 1]) cut--;
    if (firstName >= 0 && firstName < low.findIndex((_, k) => isMark(k))) while (cut > 0 && !used[cut - 1]) cut--;
    return [...clause(tokens.slice(0, cut)), ...clause(tokens.slice(cut))];
  };
  for (let i = 0; i < low.length; i++) {
    if (used[i]) continue;
    if (low[i] === 'час' && p.start !== undefined) { p.min = 60; used[i] = true; continue; }
    if (/^полчаса$/.test(low[i])) { p.min = 30; used[i] = true; continue; }
    if (/^(полтора|полторы)$/.test(low[i])) { p.min = 90; used[i] = true; if (/^час/.test(low[i + 1] ?? '')) used[i + 1] = true; continue; }
    if (ROUGH[low[i]] !== undefined) { if (hint) return split(i); hint = low[i]; used[i] = true; continue; }
    const half = /^(\d)[.,]5$/.exec(low[i]);
    if (half && /^ч/.test(low[i + 1] ?? '')) { p.min = +half[1] * 60 + 30; eat(i, i + 2); continue; }
    if (/^\d{2,3}$/.test(low[i]) && /^мин/.test(low[i + 1] ?? '')) { p.min = +low[i]; eat(i, i + 2); i++; continue; }
    const t = read(i);
    if (!t) continue;
    if (/^раза?$/.test(low[t.next] ?? '')) { eat(i, t.next + 1); continue; }
    if (t.mins) { p.min = t.h; eat(i, t.next); i = t.next - 1; continue; }
    const prep = low[i - 1];
    if (t.hours && !t.part && !t.exact && t.h <= 8 && (prep === 'на' || prep === 'по' || (p.start !== undefined && !['в', 'с', 'к', 'до'].includes(prep)))) { p.min = t.h * 60; eat(i, t.next); i = t.next - 1; continue; }
    const isTime = t.exact || t.part || ['в', 'с', 'к', 'до', 'около', 'на'].includes(prep) || (low[t.next] === '-' && !!read(t.next + 1)) || (i === 0 && !t.hours && /^\d/.test(low[i]) && !/^трен/.test(low[t.next] ?? ''));
    if (!isTime) { if (t.hours && t.h >= 1 && t.h <= 6) p.min = t.h * 60; if (t.hours) eat(i, t.next); continue; }
    if (prep === 'до' && p.start !== undefined) { eat(i, t.next); i = t.next - 1; p.end = at(t.h, t.m, t.part); continue; }
    if (p.start !== undefined) return split(i); // второе время — отдельное занятие
    let start = at(t.h, t.m, t.part), next = t.next, end: number | undefined, endPart: string | undefined;
    if (['до', '-'].includes(low[next] ?? '')) {
      const e = read(next + 1);
      if (e && !e.mins) { end = at(e.h, e.m, e.part); endPart = e.part; next = e.next; if (!t.part && endPart && at(t.h, t.m, endPart) < end) start = at(t.h, t.m, endPart); }
    }
    if (!t.exact && !t.part && !endPart && t.h >= 1 && t.h <= 5) { start = (t.h + 12) * 60; if (end !== undefined && end < 720) end += 720; }
    eat(i, next); p.start = start; if (end !== undefined) p.end = end;
    i = next - 1;
  }
  if (hint) {
    if (p.start === undefined) p.start = ROUGH[hint];
    else if (hint === 'вечером' && p.start < 720) { p.start += 720; if (p.end !== undefined && p.end < 720) p.end += 720; }
  }
  if (p.start !== undefined && p.end !== undefined && p.end <= p.start && p.end + 720 > p.start && p.end < 720) p.end += 720;
  if (p.start !== undefined && p.end !== undefined && p.start >= 1200 && p.end <= 600) p.end += 1440;
  const words = tokens.map((t, i) => ({ t, i })).filter(({ i }) => !used[i]);
  const junk = (x: { i: number }) => STOP.has(low[x.i]) || /^\d+$/.test(low[x.i]);
  while (words.length && junk(words[0])) words.shift();
  while (words.length && junk(words[words.length - 1])) words.pop();
  p.name = words.map(x => x.t).join(' ').trim();
  p.train = low.some(x => /^трен/.test(x));
  p.days = [...new Set(p.days)].sort((x, y) => x - y);
  return [p];
}

let seq = 0;
/** «По будням зал в 8 утра и бокс с 18:00 до 19:30» → карточки занятий. Дни, которых нет в тексте, остаются пустыми.
 * strict — рассказ о целом дне: дни переходят на следующие занятия, только если названы впереди */
export function parseSlots(text: string, defMin = 60, defName = 'Тренировка', strict = false): Slot[] {
  const clean = (strict ? text.replace(/:(?!\d)/g, ' , ').replace(/[;!?\n]|\.(?!\d)/g, ' , ¶ , ') : text).replace(/[–—−]/g, '-').replace(/(\d)\s*-\s*(\d)/g, '$1 - $2').replace(/([а-яё])-(?=(?:пн|вт|ср|чт|пт|сб|вс)(?![а-яё]))/gi, '$1 - ')
    .replace(/(\d)[.](\d\d)(?!\d)/g, '$1:$2').replace(/(\d),5(?=\s*ч)/g, '$1.5').replace(/(\d)(ч|мин|час)/gi, '$1 $2').replace(/:(?!\d)/g, ' ')
    .replace(/[,;!?()\n]|\.(?!\d)/g, ' | ').replace(/\s(и|а|потом|затем|плюс|ещё|еще)(?=\s)/gi, ' | ');
  const parts = clean.split('|').map(x => x.trim().split(/\s+/).filter(Boolean)).filter(x => x.length).flatMap(x => x[0] === '¶' ? [{ days: [], name: '¶', dayLast: false }] : clause(x));

  const out: (Part & { own: boolean })[] = [];
  let days: number[] = [], name = '', carry: number[] = [], header = false;
  const lastTimed = parts.reduce((n, p, i) => p.start !== undefined ? i : n, -1);
  parts.forEach((p, i) => {
    const prev = out[out.length - 1];
    if (p.name === '¶') { if (!header) carry = []; name = ''; return; }
    if (p.start === undefined) {
      if (p.min && prev && !p.name) prev.min = p.min;
      if (p.days.length) { if (prev && !p.name && (prev.dayLast || i > lastTimed)) prev.days = [...new Set([...prev.days, ...p.days])].sort((x, y) => x - y); else days.push(...p.days); }
      if (p.name) { if (prev && !prev.name) prev.name = p.name; else name = p.name; }
      return;
    }
    const d = [...new Set([...days, ...p.days])].sort((x, y) => x - y);
    if (strict && d.length) { header = days.length > 0 && !p.days.length; carry = header || p.lead ? d : []; }
    out.push({ ...p, days: d.length ? d : strict ? carry : prev?.days ?? [], name: p.name || (strict && p.train ? 'Тренировка' : name), own: d.length > 0 });
    days = []; name = '';
  });
  // «Зал в 8 и бокс в 18 по будням»: дни в конце относятся и к предыдущим занятиям
  const known = strict ? [] : out.find(x => x.days.length)?.days ?? [];
  return out.slice(0, 20).map((x, i) => {
    const nm = x.name || out.slice(0, i).reverse().find(y => y.name)?.name || defName;
    const min = x.end !== undefined && x.end > x.start! ? x.end - x.start! : x.min ?? defMin;
    return { id: `s${Date.now().toString(36)}${seq++}`, name: (nm[0].toUpperCase() + nm.slice(1)).slice(0, 60), days: [...(x.days.length ? x.days : known)], time: fromMin(x.start!), min: Math.min(720, Math.max(5, min)) };
  });
}

/** Есть ли занятия, которые накладываются друг на друга */
export const clash = (s: Slot[]) => s.some((x, i) => s.slice(i + 1).some(y => x.days.some(d => y.days.includes(d)) && toMin(x.time) < toMin(y.time) + y.min && toMin(y.time) < toMin(x.time) + x.min));
export const doubleDays = (s: Slot[]) => ALL.filter(d => s.filter(x => x.days.includes(d)).length > 1);

/* ---------- Рассказ о целом дне ---------- */
export type Kind = 'workout' | 'study' | 'personal' | 'busy';
export interface DaySlot extends Slot { kind: Kind; date?: string; guess?: boolean }
export interface DayText { slots: DaySlot[]; wake?: string; bed?: string; busy?: [string, string] }

const SPORT = /(^|\s)(зал|качал|бокс|кикбокс|трен|борьб|бег|пробеж|плав|бассейн|футбол|баскет|волейб|мма|карате|самбо|дзюдо|единоб|джиу|тхэк|спорт|йог|растяж|зарядк|вело|теннис|хокке|гимнастик|кроссфит|турник|спарринг|грэпп|грепп|муай|айкидо|ушу|секци|танц)/i;
const STUDY = /репетит|курс|урок|домашк|домашн|язык|англ|немец|франц|испан|китай|казах|русск|уч[её]б|учить|подготов|лекц|матем|физик|хими|биолог|истори|геогр|информ|программ|код|чтен|читать|книг|экзам|егэ|огэ|ент/i;
const BUSY = /^(в\s)?(школ|уч[её]б|универ|колледж|лице|гимнази|институт|пары|работ|смена)/i;
export const kindOf = (name: string): Kind => BUSY.test(name) ? 'busy' : SPORT.test(name) ? 'workout' : STUDY.test(name) ? 'study' : 'personal';

/** «Встаю в 7, школа с 8:30 до 15, в 18 бокс, спать в 23» → подъём, отбой и занятия */
export function parseDay(text: string, today: string, busyEnd = '15:00'): DayText {
  const out: DayText = { slots: [] };
  for (const s of parseSlots(text, 60, 'Дело', true)) {
    const m = toMin(s.time), weekend = s.days.length > 0 && s.days.every(d => d > 4);
    if (/^(вста|просып|подъ[её]м|проснут)/i.test(s.name)) { if (!weekend) out.wake ??= s.time; continue; }
    if (/^(лож|лечь|спать|сплю|сон|отбой|засып)/i.test(s.name)) {
      if (weekend || out.bed) continue;
      out.bed = fromMin(m >= 480 && m <= 720 ? m + 720 : m);
      if (s.min > 180) out.wake = fromMin(toMin(out.bed) + s.min);
      continue;
    }
    const when = /(^|\s)(сегодня|послезавтра|завтра)(?=\s|$)/i.exec(s.name);
    const name = when ? s.name.replace(when[0], ' ').trim().replace(/^(в|к|на|с)\s+/i, '').replace(/\s+/g, ' ') || 'Дело' : s.name;
    const kind = kindOf(name);
    if (when) { out.slots.push({ ...s, name: name[0].toUpperCase() + name.slice(1), kind, days: [], date: addDays(today, { сегодня: 0, завтра: 1, послезавтра: 2 }[when[2].toLowerCase()]!) }); continue; }
    let min = s.min === 60 && /завтрак|обед|ужин|душ|зарядк/i.test(name) ? 30 : s.min;
    if (kind === 'busy' && min === 60) min = toMin(busyEnd) > m + 60 ? toMin(busyEnd) - m : 360;
    const days = s.days.length ? s.days : [0, 1, 2, 3, 4];
    if (kind === 'busy' && !out.busy && days.join('') === '01234') { out.busy = [s.time, fromMin(m + min)]; continue; }
    out.slots.push({ ...s, min, kind, days, guess: !s.days.length });
  }
  return out;
}
