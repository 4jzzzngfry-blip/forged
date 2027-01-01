/** Instant-quote engine: templates, pricing, link encoding. No DOM here, so it can be tested in Node. */
export type Lang = 'en' | 'ru';
export type Channel = 'w' | 'm' | 'e';
type L = [en: string, ru: string];
type Opt = [label: L, usd: number];
type Group =
  | { t: 'pick' | 'add'; name: L; opts: Opt[] }
  | { t: 'qty'; name: L; usd: number; min: number; max: number; def: number; step?: number };
export type Template = { name: L; min: number; groups: Group[] };
/** What a link carries. o: changed rows by index, [label, price], or 0 when the row is hidden */
export type Config = { t: string; l: Lang; n: string; p: string; s: Channel; c: string; a: string; m?: number; o: Record<number, [string, number] | 0>; x?: 1 };
export type Row = { i: number; label: string; price: number; off: boolean };
export type View = { kind: 'pick' | 'add' | 'qty'; name: string; rows: Row[]; min: number; max: number; def: number; step: number };

const pick = (name: L, ...opts: Opt[]): Group => ({ t: 'pick', name, opts });
const add = (...opts: Opt[]): Group => ({ t: 'add', name: ['Extras', 'Дополнительно'], opts });
const qty = (name: L, usd: number, min: number, max: number, def: number, step = 1): Group => ({ t: 'qty', name, usd, min, max, def, step });

export const TEMPLATES: Record<string, Template> = {
  clean: { name: ['House cleaning', 'Уборка'], min: 90, groups: [
    pick(['Type of cleaning', 'Вид уборки'], [['Regular', 'Поддерживающая'], 60], [['Deep clean', 'Генеральная'], 130], [['Move-out', 'Перед переездом'], 170]),
    qty(['Bedrooms', 'Комнаты'], 25, 0, 8, 2), qty(['Bathrooms', 'Санузлы'], 30, 1, 6, 1),
    add([['Inside the oven', 'Духовка внутри'], 30], [['Inside the fridge', 'Холодильник внутри'], 30], [['Interior windows', 'Окна изнутри'], 45])] },
  detail: { name: ['Car detailing', 'Детейлинг'], min: 60, groups: [
    pick(['Package', 'Услуга'], [['Exterior wash', 'Мойка кузова'], 60], [['Interior detail', 'Химчистка салона'], 140], [['Full detail', 'Полный комплекс'], 220]),
    pick(['Vehicle', 'Автомобиль'], [['Sedan or coupe', 'Седан или купе'], 0], [['SUV', 'Кроссовер'], 30], [['Truck or van', 'Внедорожник или фургон'], 50]),
    add([['Pet hair removal', 'Удаление шерсти'], 40], [['Engine bay', 'Моторный отсек'], 45], [['Hand wax', 'Ручной воск'], 60])] },
  move: { name: ['Moving', 'Переезды'], min: 200, groups: [
    pick(['Home size', 'Размер жилья'], [['Studio', 'Студия'], 250], [['1 bedroom', '1 комната'], 380], [['2 bedrooms', '2 комнаты'], 560], [['3+ bedrooms', '3 комнаты и больше'], 850]),
    qty(['Distance, miles', 'Расстояние, км'], 3, 5, 200, 10, 5), qty(['Flights of stairs', 'Этажи без лифта'], 35, 0, 10, 0),
    add([['Packing', 'Упаковка вещей'], 180], [['Furniture assembly', 'Сборка мебели'], 90], [['Piano or safe', 'Пианино или сейф'], 200])] },
  lawn: { name: ['Lawn care', 'Уход за участком'], min: 45, groups: [
    pick(['Yard size', 'Размер участка'], [['Small', 'Маленький'], 45], [['Medium', 'Средний'], 65], [['Large', 'Большой'], 100]),
    qty(['Bushes to trim', 'Кусты для стрижки'], 12, 0, 30, 0),
    add([['Edging', 'Кромка газона'], 15], [['Leaf cleanup', 'Уборка листьев'], 60], [['Fertilizer', 'Удобрение'], 50])] },
  paint: { name: ['Painting', 'Покраска'], min: 250, groups: [
    pick(['What to paint', 'Что красим'], [['Walls only', 'Только стены'], 100], [['Walls and ceiling', 'Стены и потолок'], 220], [['Walls, ceiling, trim', 'Стены, потолок, плинтусы'], 340]),
    qty(['Rooms', 'Комнаты'], 280, 1, 12, 1),
    add([['Wall repair', 'Ремонт стен'], 120], [['Moving furniture', 'Перестановка мебели'], 70], [['Paint included', 'С нашей краской'], 90])] },
};
/** Example prices only need a believable size in each currency; the studio tells the seller to replace them */
export const CURRENCIES: Record<string, number> = { $: 1, '€': 1, '£': 1, '₽': 50, '₸': 250 };
export const CHANNELS: Channel[] = ['w', 'm', 'e'];

export const blank = (): Config => ({ t: 'clean', l: 'en', n: '', p: '', s: 'w', c: '$', a: '#1557ff', o: {} });
const say = (l: L, c: Config) => l[c.l === 'ru' ? 1 : 0];

/** Every group with the owner's labels and prices applied. Hidden rows stay, marked off, so the studio can restore them */
export function views(c: Config): View[] {
  let i = 0;
  const k = CURRENCIES[c.c];
  const row = (label: L, usd: number): Row => {
    const o = c.o[i], r = { i, label: o ? o[0] : say(label, c), price: o ? o[1] : usd * k, off: o === 0 };
    i++; return r;
  };
  return TEMPLATES[c.t].groups.map(g => g.t === 'qty'
    ? { kind: 'qty', name: say(g.name, c), rows: [row(g.name, g.usd)], min: g.min, max: g.max, def: g.def, step: g.step ?? 1 }
    : { kind: g.t, name: say(g.name, c), rows: g.opts.map(([l, p]) => row(l, p)), min: 0, max: 1, def: 0, step: 1 });
}
export const shown = (c: Config) => views(c).map(v => ({ ...v, rows: v.rows.filter(r => !r.off) })).filter(v => v.rows.length);
export const minOf = (c: Config) => c.m ?? TEMPLATES[c.t].min * CURRENCIES[c.c];

export type Choice = Record<number, number>;
export function start(c: Config): Choice {
  const s: Choice = {};
  for (const v of shown(c)) v.rows.forEach((r, k) => { s[r.i] = v.kind === 'qty' ? v.def : v.kind === 'pick' && k === 0 ? 1 : 0; });
  return s;
}
export type Quote = { lines: { label: string; n: number; sum: number }[]; low: number; high: number; floor: boolean };
export function quote(c: Config, s: Choice): Quote {
  const lines: Quote['lines'] = [];
  for (const v of shown(c)) for (const r of v.rows) if (s[r.i] > 0) lines.push({ label: r.label, n: v.kind === 'qty' ? s[r.i] : 1, sum: r.price * s[r.i] });
  const sum = lines.reduce((a, l) => a + l.sum, 0), low = Math.max(sum, minOf(c)), step = low >= 5000 ? 100 : 5;
  return { lines, low, high: Math.ceil(low * 1.15 / step) * step, floor: sum < low };
}
export const money = (n: number, c: Config) => {
  const t = (Math.round(n * 100) / 100).toLocaleString(c.l === 'ru' ? 'ru-RU' : 'en-US');
  return '$€£'.includes(c.c) ? c.c + t : `${t} ${c.c}`;
};

const mail = /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/;
/** Phone as international digits, or an email. Empty string when it can't be used */
export function contact(c: Config): string {
  if (c.s === 'e') return mail.test(c.p.trim()) ? c.p.trim() : '';
  let d = c.p.replace(/\D/g, '');
  if (!c.p.trim().startsWith('+')) {
    if (d.length === 10 && c.c === '$') d = '1' + d;
    if (d.length === 11 && d[0] === '8' && (c.c === '₽' || c.c === '₸')) d = '7' + d.slice(1);
  }
  return d.length >= 10 && d.length <= 15 && d[0] !== '0' ? d : '';
}
export function sendUrl(c: Config, text: string, subject: string): string {
  const to = contact(c), body = encodeURIComponent(text);
  if (!to) return '';
  return c.s === 'w' ? `https://wa.me/${to}?text=${body}` : c.s === 'm' ? `sms:+${to}?&body=${body}` : `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${body}`;
}

export function pack(c: Config): string {
  const b = new TextEncoder().encode(JSON.stringify(c));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Links come from anywhere, so every field is checked before use */
export function unpack(h: string): Config | null {
  try {
    const r = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(h.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))));
    const d = blank(), str = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '', num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e8;
    if (!r || typeof r !== 'object' || !Object.hasOwn(TEMPLATES, r.t)) return null;
    const o: Config['o'] = {};
    for (const [k, v] of Object.entries(r.o ?? {})) if (/^\d{1,2}$/.test(k)) { if (v === 0) o[+k] = 0; else if (Array.isArray(v) && num(v[1])) o[+k] = [str(v[0], 60), v[1]]; }
    return { t: r.t, l: r.l === 'ru' ? 'ru' : 'en', n: str(r.n, 60), p: str(r.p, 80), s: CHANNELS.includes(r.s) ? r.s : d.s, c: Object.hasOwn(CURRENCIES, r.c) ? r.c : d.c, a: /^#[0-9a-f]{6}$/i.test(r.a) ? r.a : d.a, ...(num(r.m) ? { m: r.m } : {}), o, ...(r.x === 1 ? { x: 1 as const } : {}) };
  } catch { return null; }
}
/** Black or white text, whichever reads better on the accent colour */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const l = .2126 * r + .7152 * g + .0722 * b;
  return 1.05 / (l + .05) >= (l + .05) / .0533 ? '#ffffff' : '#10182b';
}
export const esc = (s: string) => s.replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);
