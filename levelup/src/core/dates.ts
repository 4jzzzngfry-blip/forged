import type { ISO } from './types.ts';
const p2 = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date): ISO => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** Полдень, чтобы перевод часов не сдвигал дату */
export const parse = (s: ISO) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = (): ISO => iso(new Date());
export const add = (s: ISO, n: number): ISO => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a: ISO, b: ISO) => Math.round((+parse(b) - +parse(a)) / 864e5);
/** День недели: 0 = понедельник */
export const dow = (s: ISO) => (parse(s).getDay() + 6) % 7;
export const monday = (s: ISO) => add(s, -dow(s));
export const range = (a: ISO, b: ISO): ISO[] => { const r: ISO[] = []; for (let d = a; d <= b; d = add(d, 1)) r.push(d); return r; };
export const monthEnd = (ym: string): ISO => { const [y, m] = ym.split('-').map(Number); return iso(new Date(y, m, 0, 12)); };
export const addMonth = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); return iso(new Date(y, m - 1 + n, 1, 12)).slice(0, 7); };
export const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const MON = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const monthName = (ym: string) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const long = (s: ISO) => parse(s).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
export const short = (s: ISO) => parse(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
export const full = (s: ISO) => parse(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
export const now = () => { const d = new Date(); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hhmm = (m: number) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${p2(Math.floor(x / 60))}:${p2(x % 60)}`; };
/** Длительность сна в минутах, через полночь */
export const sleepMin = (bed: string, wake: string) => (mins(wake) - mins(bed) + 1440) % 1440;
export const dur = (m: number) => `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}`;
/** Склонение: plural(3, 'день', 'дня', 'дней') */
export const plural = (n: number, one: string, few: string, many: string) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
