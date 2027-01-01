import { add, dow, hhmm, monday } from './dates.ts';
import type { Cat, DayType, ISO } from './types.ts';
/** Разбор русского текста: даты, время, длительность, участники, дела. Работает без интернета и без модели */
export interface Kind { k: string; re: RegExp; t: string; cat: Cat; min: number; win: [number, number]; go?: number; low?: boolean; habit?: string; pm?: boolean; am?: boolean }
const K = (k: string, re: string, t: string, cat: Cat, min: number, a: number, b: number, x: Partial<Kind> = {}): Kind => ({ k, re: new RegExp(`(?<![а-яa-z])(?:${re})`), t, cat, min, win: [a * 60, b * 60], ...x });
/** Известные дела. Порядок важен: сначала более точные */
export const KINDS: Kind[] = [
  K('pickup', 'забрать|забер[уе]|отвезти|отвезу|отвести|подвезти|проводить (?!время)|встретить [а-я]+ (?:с|из) ', 'Забрать', 'other', 30, 8, 21.5), K('prep', '(?:под)?готовиться|подготовк[а-я]* к (?!сн)', 'Подготовка', 'study', 60, 9, 21.5),
  K('breakfast', 'завтрак|позавтрак', 'Завтрак', 'food', 25, 6, 11.5, { am: true }), K('smoothie', 'смузи', 'Приготовить смузи', 'food', 15, 6, 20), K('dinner', 'ужин|поужин', 'Ужин', 'food', 30, 17.5, 21.5, { pm: true }),
  K('lunch', 'обед(?!н)|пообед', 'Обед', 'food', 35, 12, 16), K('snack', 'перекус|полдник', 'Перекус', 'food', 15, 10, 20),
  K('homework', 'домашк|домашн[а-я]* (?:задани|работ)|дз(?![а-я])|(?:дела|сдела|доде)[а-я]* (?:\\S+ )?урок|уроки (?:сделать|делать|выучить)', 'Домашнее задание', 'study', 60, 9, 21.5),
  K('exam', 'экзамен|контрольн|егэ|огэ', 'Экзамен', 'study', 120, 8, 18, { go: 20, am: true }),
  K('english', 'английск|инглиш', 'Английский', 'study', 30, 9, 21.5, { habit: 'english' }), K('tutor', 'репетитор', 'Репетитор', 'study', 60, 10, 20, { go: 15 }),
  K('school', 'школ|гимнази|лице[йяюе]|уроки(?![а-я])', 'Школа', 'study', 330, 8, 15, { go: 20, am: true }), K('uni', 'универ|институт|колледж|пары(?![а-я])|лекци', 'Учёба', 'study', 300, 8, 17, { go: 40, am: true }),
  K('warmup', 'зарядк|разминк', 'Зарядка', 'sport', 10, 5, 12, { am: true }), K('stretch', 'растяжк|потянуться|йог[аойеу]', 'Растяжка', 'sport', 15, 7, 22),
  K('run', 'пробежк|побега|бегать|бегом|бег(?![а-я])', 'Пробежка', 'sport', 30, 7, 20.5), K('pool', 'бассейн|поплава|плавани', 'Бассейн', 'sport', 60, 9, 21, { go: 20 }),
  K('gym', 'спортзал|тренаж|качалк|фитнес|зал(?:е|а)?(?![а-я])', 'Спортзал', 'sport', 75, 9, 20.5, { go: 20 }), K('sport', 'футбол|баскетбол|волейбол|хоккей|теннис|бокс|борьб|карате|дзюдо|самбо|секци|каток|лыж', 'Спорт', 'sport', 75, 10, 20.5, { go: 20 }),
  K('training', 'трен[иь]р|потренир|позанима[а-я]* спорт', 'Тренировка', 'sport', 50, 9, 20.5), K('bike', 'велосип[а-я]* (?:прогул|поезд)|(?:поката|ката)[а-я]* (?:на )?вело|велопрогулк', 'Велопрогулка', 'sport', 60, 10, 20),
  K('doctor', 'врач|доктор|зубн|стоматолог|поликлин|анализ|больниц', 'Врач', 'health', 45, 9, 19, { go: 25 }), K('barber', 'постри|стрич|стрижк|подстри|парикмах|барбер', 'Стрижка', 'care', 45, 10, 20, { go: 15 }),
  K('bath', 'бан[яюеи](?![а-я])|саун', 'Баня', 'rest', 120, 14, 22, { pm: true }), K('shower', 'душ(?![аи])|ванн', 'Душ', 'care', 15, 6, 23), K('hygiene', 'умы|почистить зубы|чистить зубы', 'Умыться и почистить зубы', 'care', 10, 5, 24),
  K('reading', 'чтени|почита|читать|книг|книж', 'Чтение', 'hobby', 30, 9, 23, { habit: 'read' }), K('diary', 'дневник', 'Дневник', 'hobby', 10, 18, 24, { habit: 'journal' }), K('meditate', 'медитац|медитир|дыхательн', 'Медитация', 'rest', 10, 6, 23),
  K('fishing', 'рыбалк|рыбач|порыбач', 'Рыбалка', 'rest', 240, 5, 20, { go: 40 }), K('cinema', 'в кино(?![а-я])|кинотеатр|театр|концерт|музе[йяюе]|цирк|выставк', 'Кино или театр', 'rest', 150, 12, 21, { go: 30, pm: true }),
  K('film', 'фильм|кино(?![а-я])|сериал|мульт|телевизор', 'Фильм', 'rest', 110, 17, 23, { pm: true }), K('games', 'приставк|поигра|играть в|игр[аыу](?![а-я])|настол[кь]|шахмат', 'Игры', 'rest', 60, 14, 21.5, { low: true }),
  K('walk', 'прогул|погуля|гуля', 'Прогулка', 'walk', 45, 9, 21), K('dog', '(?:выгул|соба[кч])', 'Погулять с собакой', 'walk', 30, 6, 23), K('nap', 'вздремн|подремать|дневной сон|поспать днем', 'Дневной сон', 'rest', 30, 13, 17),
  K('shopping', 'магазин|продукт[аыо]|закуп|покупк|супермаркет|за хлебом', 'Магазин', 'home', 40, 9, 21, { go: 10 }), K('cooking', 'приготов(?!ит[а-я]*с)|готовить(?!с)|готовк|испеч|пожарить', 'Готовка', 'home', 40, 9, 20), K('cleaning', 'уборк|убрать|убирать|прибрать|пропылесос|помыть пол|помыть посуд|порядок', 'Уборка', 'home', 40, 9, 21, { low: true }),
  K('laundry', 'стирк|постира|погладить', 'Стирка', 'home', 30, 9, 21, { low: true }), K('repair', 'почини|ремонт|смастери', 'Ремонт', 'home', 60, 10, 20.5, { low: true }), K('dacha', 'дач[аеуи]', 'Дача', 'home', 240, 9, 20, { go: 60 }),
  K('call', 'позвон|созвон|звонок', 'Звонок', 'meet', 20, 10, 21.5), K('birthday', 'день рождени|дня рождени|днюх|праздник', 'День рождения', 'meet', 180, 12, 22, { go: 25 }), K('meet', 'встре[тч]|с друзьями|к друг|в гости|свидани|собрани|совещани', 'Встреча', 'meet', 90, 10, 21, { go: 25 }),
  K('music', 'гитар|пианин|фортепиан|скрипк|барабан|вокал|репетиц', 'Музыка', 'hobby', 45, 10, 21), K('draw', 'рисова|порису|рисунок', 'Рисование', 'hobby', 45, 10, 21.5), K('code', 'программир|кодить|покодить', 'Программирование', 'hobby', 60, 10, 22), K('skill', 'навык', 'Развитие навыка', 'hobby', 40, 10, 21.5, { habit: 'skill' }),
  K('work', 'работ|офис|смен[аеуы](?![а-я])', 'Работа', 'work', 540, 9, 18, { go: 40, am: true }), K('plan', 'спланир|планирован', 'Планирование', 'other', 15, 9, 23), K('rest', 'отдых|отдохн|расслаб|полежать|ничего не дела', 'Отдых', 'rest', 45, 12, 22.5, { low: true }),
];
export const kindOf = (k?: string) => KINDS.find(x => x.k === k);
export const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
export const detect = (s: string) => { const n = norm(s); return KINDS.find(k => k.re.test(n)); };
const B = '(?<![а-яa-z0-9])', E = '(?![а-яa-z0-9])', R = (s: string, f = '') => new RegExp(`${B}(?:${s})${E}`, f.includes('i') ? f : `i${f}`);

// ── числа и время словами ──
const ORD = ['перв', 'втор', 'треть', 'четверт', 'пят', 'шест', 'седьм', 'восьм', 'девят', 'десят', 'одиннадцат', 'двенадцат'];
const NUM: [RegExp, number][] = ([['двух|два|две|двум', 2], ['трех|трем|три', 3], ['четыре|четырех|четырем', 4], ['пять|пяти', 5], ['шесть|шести', 6], ['семь|семи', 7], ['восемь|восьми', 8], ['девять|девяти', 9], ['десять|десяти', 10], ['одиннадцать|одиннадцати', 11], ['двенадцать|двенадцати', 12], ['пятнадцать|пятнадцати', 15], ['двадцать пять', 25], ['двадцать|двадцати', 20], ['тридцать|тридцати', 30], ['сорок|сорока', 40], ['сорок пять', 45], ['пятьдесят|пятидесяти', 50]] as [string, number][]).sort((a, b) => +b[0].includes(' ') - +a[0].includes(' ')).map(([s, n]) => [R(s, 'g'), n]);
export function plainTimes(src: string) {
  let s = src.replace(/ё/g, 'е').replace(/Ё/g, 'Е').replace(/[–—]/g, '-').replace(/[«»"]/g, '').replace(/[ \t]+/g, ' ');
  s = s.replace(new RegExp(`${B}(?:в |к )?(?:пол|половин[аеу])[ -]?(${ORD.join('|')})(?:ого|ьего|его|ого)${E}`, 'gi'), (_, o) => `в ${ORD.indexOf(o.toLowerCase()) || 12}:30`);
  for (const [re, n] of NUM) s = s.replace(re, String(n));
  s = s.replace(R('без (четверти|\\d+)(?: минут)? (\\d{1,2}|час)', 'g'), (_, a, h) => { const m = (h === 'час' ? 1 : +h) * 60 - (a === 'четверти' ? 15 : +a), x = Math.floor(m / 60) || 12; return `${x}:${String(m % 60).padStart(2, '0')}`; });
  s = s.replace(new RegExp(`${B}(в|к|до|с|со|после) (\\d{1,2}) ([0-5][05])(?![\\d:.])(?!\\s*(?:мин|час|д(?:ня|ней)|раз|ч(?![а-я])|[а-я]+ря|[а-я]+ля|марта|мая|июня|августа))`, 'gi'), '$1 $2:$3');
  // «по вторникам и четвергам» остаётся одним куском
  const day = `(?:в |во |на |по )?(?:${DAYW.join('|')})`; s = s.replace(new RegExp(`(${B}${day})(?:,? и |, )(?=${day}${E})`, 'gi'), '$1 + ');
  return s.replace(R('в полдень', 'g'), 'в 12:00').replace(R('(?:в )?полночь', 'g'), 'в 00:00').replace(R('(в|к|ко|до|после|с) час(?:у|а)?(?= дня| ночи|[,.;]| и | до |$)', 'g'), '$1 1').replace(R('(в|к|до|после) обед[ау]?(?= в )', 'g'), 'обед');
}
export interface Time { h: number; m: number; am?: boolean; exact?: boolean; rel: 'at' | 'after' | 'before' }
export interface Times { start?: Time; end?: Time; min?: number; rest: string }
const MARK = '(?:\\s*(?:часов|часа|час|ч)(?![а-я]))?(?:\\s*(утра|дня|вечера|ночи))?', HM = '(\\d{1,2})(?:[:.](\\d{2}))?';
const mk = (h: string, m: string | undefined, mark: string | undefined, rel: Time['rel'] = 'at'): Time | undefined => {
  let H = +h; const M = +(m ?? 0); if (H > 24 || M > 59) return;
  if (mark) { if (mark === 'утра') H = H === 12 ? 0 : H; else if (mark === 'ночи') H = H === 12 ? 24 : H >= 9 && H < 12 ? H + 12 : H; else if (H < 12) H += 12; return { h: H, m: M, exact: true, rel }; }
  return { h: H, m: M, exact: H > 12 || H === 0 || h.length === 2 && h[0] === '0', rel };
};
/** Достаёт время и длительность, а rest остаётся без них */
export function times(src: string): Times {
  let s = ` ${src} `; const o: Times = { rest: '' }, cut = (re: RegExp, f: (m: RegExpExecArray) => boolean | void) => { const m = re.exec(s); if (m && f(m) !== false) { s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`; return true; } return false; };
  // «с 9 до 18», «18:00-19:30»; «15-20 минут» остаётся длительностью
  cut(new RegExp(`${B}(?:с |со |от |в )?${HM}${MARK}\\s*(?:до|-|по)\\s*${HM}${MARK}${E}(?!\\s*(?:мин|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря))`, 'i'), m => { const a = mk(m[1], m[2], m[3]), b = mk(m[4], m[5], m[6]); if (!a || !b) return false; o.start = a; o.end = b; });
  const D = (re: string, f: (m: RegExpExecArray) => number) => o.min === undefined && cut(new RegExp(`(?<![а-яa-z0-9:.])(?:на |по |в течение |минимум |примерно |около )?(?:${re})${E}`, 'i'), m => { const n = Math.round(f(m)); if (n < 5 || n > 900) return false; o.min = n; });
  const P = '(?<!(?:в|к|ко|до|после|с|со) )';
  D(`${P}(\\d+(?:[.,]5)?)\\s*(?:часов|часа|час|ч)\\s*(?:и\\s*)?(\\d+)\\s*(?:минут[аы]?|мин)`, m => parseFloat(m[1].replace(',', '.')) * 60 + +m[2]);
  D('полчас(?:а|ика|ик)', () => 30); D('полтора часа|час[- ]полтора', () => 90); D('пар[уы] часов|часа 2', () => 120); D('(?:\\d+-)?(\\d+)\\s*(?:минут(?:ы|у|ок|ки)?|мин)', m => +m[1]); D('минут (\\d+)', m => +m[1]); D('часа (\\d)', m => +m[1] * 60);
  D(`${P}(\\d+(?:[.,]5)?)\\s*(?:часов|часа|час|ч)(?!\\s*(?:утра|дня|вечера|ночи))`, m => parseFloat(m[1].replace(',', '.')) * 60);
  D('(?<!(?:в|к|ко|до|после|с|за) )(?:1 )?(?:час|часик|часок)', () => 60);
  if (!o.start) {
    const NO = '(?!\\s*(?:класс|кабинет|этаж|раз|дом|минут|мин(?![а-я])|%|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря))';
    cut(new RegExp(`${B}(?:часов |часам |примерно |около |где-то )*(в|во|к|ко|на|около|с|со|после|до|с начала)\\s+(?:часов |часам )?${HM}${MARK}${E}${NO}`, 'i'), m => { const p = m[1].toLowerCase(), t = mk(m[2], m[3], m[4], p === 'после' ? 'after' : p === 'до' ? 'before' : 'at'); if (!t) return false; o.start = t; });
    if (!o.start) cut(new RegExp(`${B}(?:часам )?к (\\d{1,2})(?= |$)${NO}`, 'i'), m => { o.start = mk(m[1], undefined, undefined); return !!o.start; });
    if (!o.start) cut(new RegExp(`${B}(\\d{1,2})(?::(\\d{2}))?\\s*(?:часов\\s*)?(утра|дня|вечера|ночи)${E}`, 'i'), m => { o.start = mk(m[1], m[2], m[3]); return !!o.start; });
    if (!o.start) cut(new RegExp(`${B}(\\d{1,2}):(\\d{2})${E}`), m => { o.start = mk(m[1], m[2], undefined); return !!o.start; });
  }
  o.rest = s.replace(/\s+/g, ' ').trim(); return o;
}
export type Part = 'утро' | 'день' | 'вечер' | 'ночь';
export const PART: Record<Part, [number, number]> = { утро: [5 * 60, 12 * 60], день: [12 * 60, 17 * 60], вечер: [17 * 60 + 30, 26 * 60], ночь: [21 * 60, 27 * 60] };
export const partOf = (s: string): Part | undefined => { const n = norm(s); return R('утром|с утра|утренн[а-я]*|поутру').test(n) ? 'утро' : R('вечером|вечерн[а-я]*|под вечер').test(n) ? 'вечер' : R('днем|дневн[а-я]*|после обеда').test(n) ? 'день' : R('ночью').test(n) ? 'ночь' : undefined; };
/** «В 7» без уточнения: утро или вечер решает смысл дела и порядок в тексте */
export function minutes(t: Time, x: { kind?: Kind; part?: Part; wake?: number; prev?: number } = {}): number {
  let h = t.h; const w = x.wake ?? 420;
  if (!t.exact && h <= 12) {
    if (x.part === 'вечер' || x.part === 'ночь') h += h === 12 ? 12 : h < 5 && x.part === 'ночь' ? 24 : 12; else if (x.part === 'день') h += h < 8 ? 12 : 0; else if (x.part !== 'утро') {
      if (h < 12 && x.kind?.pm && h * 60 + 720 <= 1439) h += 12; else if (h * 60 + t.m < w && h < 12 && !x.kind?.am) h += 12; else if (h < 12 && !x.kind?.am && x.prev !== undefined && x.prev > h * 60 + t.m && (h + 12) * 60 >= x.prev) h += 12;
    }
  }
  return h * 60 + t.m;
}

// ── даты ──
const DAYW = ['понедельник[а-я]*|пн', 'вторник[а-я]*|вт', 'сред(?:а|у|ы|е|ам)|ср', 'четверг[а-я]*|чт', 'пятниц[а-я]*|пт', 'суббот[а-я]*|сб', 'воскресень[а-я]*|вс'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export interface Dates { days: number[]; dates: ISO[]; every: boolean; week?: 0 | 1; rest: string }
export function dates(src: string, now: ISO): Dates {
  let s = ` ${src} `; const o: Dates = { days: [], dates: [], every: false, rest: '' }, cut = (re: RegExp, f: (m: RegExpExecArray) => void) => { let m; while ((m = re.exec(s))) { f(m); s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`; } }, day = (n: number) => { if (!o.days.includes(n)) o.days.push(n); }, date = (d: ISO) => { if (!o.dates.includes(d)) o.dates.push(d); };
  cut(R('(?:на |в )?(?:следующ[а-я]* недел[а-я]*)'), () => { o.week = 1; }); cut(R('(?:на |в )?(?:эт[а-я]* |всю |весь |текущ[а-я]* )?недел[юеяи]'), () => { o.week ??= 0; });
  cut(R(`(?:на |в )?(\\d{1,2})(?:-?го)? (${MONTHS.join('|')})(?: (\\d{4}))?`), m => { const mo = String(MONTHS.indexOf(m[2].toLowerCase()) + 1).padStart(2, '0'), y = m[3] ?? now.slice(0, 4), d = `${y}-${mo}-${m[1].padStart(2, '0')}`; date(d < now && !m[3] ? `${+y + 1}${d.slice(4)}` : d); });
  cut(R('(?:на )?(?<!(?:в|к|с|до|после) )(\\d{1,2})\\.(0[1-9]|1[0-2])(?:\\.(\\d{4}))?'), m => { const y = m[3] ?? now.slice(0, 4), d = `${y}-${m[2]}-${m[1].padStart(2, '0')}`; if (+m[1] > 0 && +m[1] < 32) date(d < now && !m[3] ? `${+y + 1}${d.slice(4)}` : d); });
  cut(R('(?:на )?послезавтра'), () => date(add(now, 2))); cut(R('(?:на )?завтра(?:шн[а-я]*)?'), () => date(add(now, 1))); cut(R('(?:на )?сегодня(?:шн[а-я]*)?'), () => date(now)); cut(R('через (\\d+) д(?:ня|ней|ень)'), m => date(add(now, +m[1]))); cut(R('через неделю'), () => date(add(now, 7)));
  cut(R(`(?:с )?(${DAYW.join('|')})\\s*(?:по|до|-)\\s*(${DAYW.join('|')})`), m => { const f = (x: string) => DAYW.findIndex(w => R(w).test(x)), a = f(m[1]), b = f(m[2]); for (let i = a; ; i = (i + 1) % 7) { day(i); if (i === b) break; } });
  cut(R('(?:по |в |на )?(?:кажд[а-я]* )?будн[а-я]*(?: д[ен][а-я]*)?'), () => [0, 1, 2, 3, 4].forEach(day)); cut(R('(?:по |в |на |кажд[а-я]* )?выходны[ехм]{1,2}'), () => [5, 6].forEach(day));
  cut(R('кажд[а-я]* (день|утро|вечер)|ежедневно|все дни|по утрам|по вечерам'), m => { o.every = true; if (/утр/i.test(m[0])) s += ' утром '; if (/веч/i.test(m[0])) s += ' вечером '; });
  DAYW.forEach((w, i) => cut(R(`(?:в |во |на |по |кажд[а-я]* |ближайш[а-я]* |эт[а-я]* )*(?:${w})`), () => day(i)));
  o.days.sort(); o.rest = s.replace(/ \+/g, ' ').replace(/\s+/g, ' ').trim(); return o;
}
/** Ближайшая дата с таким днём недели, сегодняшний день подходит */
export const nextDow = (now: ISO, n: number, week?: 0 | 1) => (week ? add(add(monday(now), 7), n) : add(now, (n - dow(now) + 7) % 7));

// ── участники ──
export type Who = 'me' | 'other' | 'both' | undefined;
export interface People { self: 'son' | 'dad'; names?: { son?: string; dad?: string }; pair: boolean }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const rel = (p: People) => { const o = p.self === 'son' ? 'dad' : 'son', nm = norm(p.names?.[o] ?? ''), st = nm.length > 3 ? nm.slice(0, -1) : nm, n = nm.length > 2 && /^[а-я-]+$/.test(nm) ? `|${st}[а-я]{0,3}` : ''; return o === 'dad' ? { ins: `пап(?:ой|ою|кой)|отцом|бат(?:ей|ю)${n}`, gen: `папы|отца|бати${n}`, nom: `папа|отец|батя${nm && n ? `|${nm}` : ''}`, dat: `папе|отцу${n}` } : { ins: `сын(?:ом|ишкой|очком|улей)|ребенком${n}`, gen: `сына|ребенка${n}`, nom: `сын|ребенок${nm && n ? `|${nm}` : ''}`, dat: `сыну|ребенку${n}` }; };
export function who(s: string, p: People): Who {
  if (!p.pair) return; const r = rel(p), n = norm(s);
  if (R(`вместе|вдвоем|совместн[а-я]*|общ(?:ий|ая|ее)|с (?:моим |моей )?(?:${r.ins})|мы|нам|у нас|наш[а-я]*`).test(n)) return 'both';
  if (R(`у (?:моего )?(?:${r.gen})|^(?:а |и |еще )?(?:${r.nom})|(?:${r.nom}) (?:будет|хочет|идет|едет|работает|поедет|пойдет|должен|завтра|сегодня|в)|(?:${r.dat}) (?:надо|нужно|пора|завтра|сегодня|поставь|добавь)`).test(n) || new RegExp(`(?:добав|постав|запиш)[а-я]* (?:${r.dat})${E}`).test(n)) return 'other';
  return R('я|мне|у меня|сам|мой|моя|мою').test(n) ? 'me' : undefined;
}

// ── очистка названия ──
const STOP = 'только|лишь|я|мы|мне|нам|у меня|у нас|ну|вот|а|и|но|хочу|хотим|хотел[а-я]* бы|хотелось бы|надо|нужно|необходимо|буду|будем|будет|планирую|планируем|собираюсь|собираемся|потом|затем|дальше|после этого|после чего|еще|также|тоже|обязательно|сначала|наконец|в конце|перед этим|немного|немножко|чуть-чуть|желательно|можно|давай|пожалуйста|утром|с утра|днем|вечером|под вечер|ночью|вместе|вдвоем|пораньше|попозже|примерно|где-то|около|часов|просто|хорошо бы|неплохо бы|плюс|весь день|весь|оставить|там|как-нибудь|успеть|должен|должна|должны|сам|время|времени|на|в|во|к|с|по|для|за';
export function clean(s: string, p?: People) {
  let t = s.replace(/[()!?;:]/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  const inner = STOP.replace(/\|на\|в\|во\|к\|с\|по\|для\|за$/, '').replace(/\|(?:весь|время|времени|оставить)(?=\|)/g, '');
  t = t.replace(R(inner, 'g'), ' ');
  if (p?.pair) { const r = rel(p); t = t.replace(R(`с (?:${r.ins})|у (?:${r.gen})`, 'g'), ' ').replace(new RegExp(`^\\s*(?:${r.nom})${E}`, 'i'), ' '); }
  t = t.replace(/\s+/g, ' ').trim(); for (let i = 0; i < 4; i++) { t = t.replace(new RegExp(`^(?:${STOP})(?: |$)`, 'i'), '').trim(); if (!/^(?:позвонить|встреча)/i.test(t)) t = t.replace(/ (?:на|в|во|к|с|по|для|за|и|а|до|после|перед)$/i, '').trim(); }
  return t.length > 1 ? cap(t.slice(0, 60)) : '';
}
const words = (s: string) => norm(s).split(/[^а-яa-z0-9]+/).filter(w => w.length > 2);
/** Одинаковый корень: «тренировку» и «тренировка» */
export const same = (a: string, b: string) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; const m = Math.min(a.length, b.length); return i >= 3 && i >= Math.min(m, Math.max(m - 2, 3)) && i >= Math.max(a.length, b.length) - 4; };
export const overlap = (a: string, b: string) => { const x = words(a), y = words(b); return x.length ? x.filter(w => y.some(v => same(w, v))).length / x.length : 0; };

// ── дела ──
export interface Found {
  text: string; title: string; kind?: Kind; cat: Cat; min: number; minSet: boolean; start?: number; end?: number; rel: Time['rel']; part?: Part; who: Who; days: number[]; dates: ISO[]; every: boolean;
  /** После или перед каким делом: ключ дела, 'sleep' или время */
  after?: string; before?: string; then: boolean; neg?: boolean;
}
export interface Parsed { items: Found[]; wake?: number; bed?: number; early: number; free: number[]; freeDates: ISO[]; skip: string[]; type?: DayType; week?: 0 | 1; weekly: boolean; dates: ISO[]; days: number[]; road: Record<string, number>; roadAll?: number }
const INF = /(?:ть|ти|чь|ться|тись)(?![а-я])/, WAKE = R('просн[а-я]*|просып[а-я]*|встан[а-я]*|вста(?:ть|ю|ем|вать)|подъем[а-я]*|разбуд[а-я]*'), BED = R('спать|отбой|засн[а-я]*|уснуть|(?:лечь|ложусь|лягу|ляжем|ложиться|ложимся|лечь)(?: пораньше| попозже)?|сон');
const TYPES: [DayType, RegExp][] = [['school', R('школьный день')], ['work', R('рабочий день')], ['train', R('день тренировок|тренировочный день|спортивный день')], ['recovery', R('день восстановления|восстановительный день|разгрузочный день')], ['family', R('семейный день')], ['free', R('свободный день')], ['off', R('выходной(?: день)?')]];
const bedMin = (t: Time) => { const h = t.exact ? t.h : t.h >= 6 && t.h < 12 ? t.h + 12 : t.h; return (h < 6 ? h + 24 : h === 12 && !t.exact ? 24 : h) * 60 + t.m; };
export function split(text: string) {
  return text.replace(/(\d)[.,](\d)/g, '$1·$2').split(/(?<=[.!?\n;])\s*/).map(s => s.split(/\s*[,;\n]\s*|\s+(?=(?:потом|затем|после этого|после чего|а также|плюс)(?![а-я]))|\s+(?:и|а)\s+(?!мин)|\s+-\s+(?=[а-я])/i).map(x => x.replace(/·/g, '.').replace(/[.!?;]+$/, '').trim()).filter(Boolean)).filter(s => s.length);
}
export function parse(source: string, now: ISO, p: People): Parsed {
  const o: Parsed = { items: [], early: 0, free: [], freeDates: [], skip: [], weekly: false, dates: [], days: [], road: {} }, text = plainTimes(source);
  let wk = 420, prev: number | undefined, crew: Who, ctx: { days: number[]; dates: ISO[] } = { days: [], dates: [] }, hold: Part | undefined; const pend: { days: number[]; dates: ISO[]; every: boolean } = { days: [], dates: [], every: false };
  for (const [k, re] of TYPES) if (re.test(norm(text))) { o.type = k; break; }
  for (const sent of split(text)) {
    if (crew === 'other') crew = undefined;
    let lead = true;
    for (const raw of sent) {
      const d = dates(raw, now); if (d.week !== undefined) o.week = d.week;
      const w = who(raw, p); if (w) crew = w; const pt = partOf(d.rest), t = times(d.rest), body = norm(t.rest);
      d.days.forEach(x => o.days.includes(x) || o.days.push(x)); d.dates.forEach(x => o.dates.includes(x) || o.dates.push(x));
      const firstDay = (d.days.length || d.dates.length) && !/[а-я]{4,}/i.test(raw.slice(0, Math.max(0, raw.search(new RegExp(`${B}(?:в |во |на |по )?(?:${[...DAYW, 'завтра', 'сегодня', 'послезавтра', '\\d+ [а-я]+'].join('|')})`, 'i')))).replace(/сначала|потом|затем/gi, ''));
      // «оставить свободным», «выходной в среду»
      if (R('свободн[а-я]*|выходной|ничего не (?:делать|планировать)').test(body) && !detect(body.replace(/свободн[а-я]*|выходной/g, '')) && !clean(body.replace(/свободн[а-я]*|выходн[а-я]*|ничего не (?:делать|планировать)/g, ''), p).includes(' ')) {
        o.free.push(...d.days); o.freeDates.push(...d.dates); if (!d.days.length && !d.dates.length && ctx.days.length) o.free.push(...ctx.days); continue;
      }
      if (R('(?:весь|полный|целый) день (?:отдых[а-я]*|отдохн[а-я]*|ничего не дела[а-я]*)').test(body)) { o.type = 'recovery'; continue; }
      const road = /(?:дорог|ехать|езд|добира|идти до|пути)/.test(body) && t.min && !/вело/.test(body);
      if (road) { const k = detect(body.replace(/дорог[а-я]*/g, '')); if (k) o.road[k.k] = t.min!; else { const l = o.items.at(-1)?.kind; if (l?.go) o.road[l.k] = t.min!; else o.roadAll = t.min; } continue; }
      if (R('не хочу|не буду|не надо|не нужно|без|не будет|отменили|отменяется').test(body)) { const k = detect(body); if (k) { o.skip.push(k.k); continue; } }
      if (WAKE.test(body) && !BED.test(body)) { if (t.start) { o.wake = (t.start.exact ? t.start.h : t.start.h === 12 ? 12 : t.start.h) * 60 + t.start.m; wk = o.wake; prev = o.wake; } else if (R('пораньше|рано|раньше').test(body)) o.early = -1; else if (R('попозже|поздно|позже').test(body)) o.early = 1; if (lead && (d.days.length || d.dates.length)) ctx = { days: d.days, dates: d.dates }; lead = false; continue; }
      if (R('выспаться|поспать подольше').test(body)) { o.early = 1; continue; }
      const before = /(?:перед|до) (?:сном|сна|отбо[а-я]+)/.exec(body); let b = before ? body.replace(before[0], ' ') : body;
      if (BED.test(b) && !/поспать|дневной/.test(b) && !detect(b)) { if (t.start) o.bed = bedMin(t.start); continue; }
      // «после школы», «перед школой»
      let after: string | undefined, bef: string | undefined = before ? 'sleep' : undefined, rest = t.rest;
      if (before) rest = norm(rest).replace(before[0], ' ');
      const a = new RegExp(`${B}(после|перед|до) ([а-я]+(?: [а-я]+)?)`, 'i').exec(rest);
      if (a && !before) { const one = a[2].split(' ')[0], k = detect(a[2]) ?? detect(one), full = k && !detect(one) ? a[2] : one; if (k) { if (/после/i.test(a[1])) after = k.k; else bef = k.k; rest = rest.replace(`${a[1]} ${full}`, ' '); b = norm(rest); } }
      const kind = detect(b), ttl = clean(rest, p), has = !!kind || !!ttl, then = R('потом|затем|после этого|после чего|дальше').test(body);
      if (!has) {
        // Только день, время или часть суток: относится к соседнему делу
        if (lead) { if (d.days.length || d.dates.length) ctx = { days: [...new Set([...pend.days, ...d.days])], dates: [...new Set([...pend.dates, ...d.dates])] }; pend.days = ctx.days; pend.dates = ctx.dates; if (pt) hold = pt; continue; }
        const l = o.items.at(-1); if (l) { l.days.push(...d.days.filter(x => !l.days.includes(x))); l.dates.push(...d.dates.filter(x => !l.dates.includes(x))); if (d.every) l.every = true; if (t.start && l.start === undefined) { l.start = minutes(t.start, { kind: l.kind, part: pt ?? l.part, wake: wk, prev }); l.rel = t.start.rel; } if (t.min && !l.minSet) { l.min = t.min; l.minSet = true; } if (pt) l.part ??= pt; }
        continue;
      }
      // «ужин и десерт»: существительное без глагола продолжает предыдущее дело
      const l = o.items.at(-1);
      if (!kind && l && !lead && !t.start && !t.min && !d.days.length && !INF.test(b) && ttl.split(' ').length < 3 && new RegExp(`(?:и|а) ${raw.slice(0, 12).replace(/[^а-яa-z0-9 ]/gi, '.')}`, 'i').test(text) && !l.kind?.go && !/(?:юсь|ую|аю|яю|ем|им|ешь|ит|ет|у меня)(?![а-я])/.test(b)) { l.title = `${l.title} и ${ttl.toLowerCase()}`.slice(0, 60); l.text += ` и ${raw}`; continue; }
      if (firstDay && lead !== false || (firstDay && (d.days.length || d.dates.length))) ctx = { days: d.days, dates: d.dates };
      if (pend.days.length || pend.dates.length) { d.days = [...new Set([...pend.days, ...d.days])]; d.dates = [...new Set([...pend.dates, ...d.dates])]; ctx = { days: d.days, dates: d.dates }; pend.days = []; pend.dates = []; }
      const own = d.days.length || d.dates.length || d.every, part = pt ?? (lead ? hold : undefined), min = t.min ?? kind?.min ?? 40, s = t.start ? minutes(t.start, { kind, part, wake: wk, prev }) : undefined;
      let e = t.end && s !== undefined ? minutes({ ...t.end, exact: t.end.exact }, { kind, part, wake: wk }) : undefined; if (e !== undefined && s !== undefined && e <= s) e = e + 720 > s && !t.end!.exact && e < 720 ? e + 720 : e + 1440;
      // «Уроки до двух», «работаю до 17»: это конец, а не начало
      if (kind && t.start?.rel === 'before' && ['school', 'work', 'uni'].includes(kind.k)) {
        const fin = s! < 600 && !t.start.exact ? s! + 720 : s!, x = o.items.find(i => i.kind?.k === kind.k && i.who === crew && (!d.dates.length || i.dates.join() === d.dates.join())), from = x?.start ?? (kind.k === 'school' ? 510 : 540);
        if (fin > from) { if (x) { x.start = from; x.end = fin; x.min = fin - from; x.minSet = true; } else o.items.push({ text: raw, title: pickTitle(kind, ttl), kind, cat: kind.cat, min: fin - from, minSet: true, start: from, end: fin, rel: 'at', part, who: crew, days: own ? d.days : [...ctx.days], dates: own ? d.dates : [...ctx.dates], every: d.every, after, before: bef, then }); prev = fin; lead = false; continue; }
      }
      const f: Found = { text: raw, title: pickTitle(kind, ttl), kind, cat: kind?.cat ?? 'other', min: e !== undefined ? e - s! : min, minSet: !!t.min || e !== undefined, start: s, end: e, rel: t.start?.rel ?? 'at', part, who: crew, days: own ? d.days : [...ctx.days], dates: own ? d.dates : [...ctx.dates], every: d.every || pend.every, after, before: bef, then };
      // «вернёмся к двум» уточняет конец предыдущего дела
      if (l && s !== undefined && R('верн[а-я]*|возвра[а-я]*|закончу|закончим|закончится|до дома').test(b)) { const f2 = s > (l.start ?? 0) ? s : s + 720; if (l.start !== undefined) { l.min = Math.max(15, f2 - l.start); l.end = f2; l.minSet = true; } prev = f2; lead = false; continue; }
      if (s !== undefined && f.rel === 'at') prev = s + f.min; if (WAKE.test(body)) { lead = false; continue; }
      o.items.push(f); lead = false; if (!pt) hold = undefined;
    }
  }
  const dd = new Set(o.items.flatMap(i => i.days)); o.weekly = o.week !== undefined || dd.size > 2 || (dd.size === 2 && !(dd.has(5) && dd.has(6) && o.items.every(i => i.days.length !== 1))) || dd.size > 1 || o.items.some(i => i.every) && !o.dates.length;
  o.items.forEach(i => { i.days.sort(); }); return o;
}
/** Своё название, если оно точнее общего: «Созвон с Димой», а не «Звонок» */
export function pickTitle(kind: Kind | undefined, own: string) {
  if (!kind) return own || 'Дело'; if (!own) return kind.t;
  const extra = words(own).filter(w => !kind.re.test(w) && !/^(?:сход|пойд|поед|сдела|дела|хо[дт]|занят|провес|занима|принять|посмотр|приготов|почита|сесть|утренн|вечерн|совместн|лег|хорош)/.test(w));
  const generic = ['training', 'school', 'work', 'homework', 'breakfast', 'lunch', 'dinner', 'reading', 'walk', 'rest', 'english'].includes(kind.k);
  return extra.length && !(generic && extra.length < 1) ? own : kind.t;
}
export const showT = (m: number) => hhmm(m);
