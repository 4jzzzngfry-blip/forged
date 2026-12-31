export const TOTAL_DAYS = 365;
const pad = (n: number) => String(n).padStart(2, '0');

export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Полдень — чтобы переход на летнее время не сдвигал дату */
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const todayIso = () => iso(new Date());
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const diffDays = (a: string, b: string) => {
  const u = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((u(b) - u(a)) / 86400000);
};
/** 0 = понедельник */
export const weekday = (s: string) => (parse(s).getDay() + 6) % 7;
export const dayNumber = (start: string, date: string) => diffDays(start, date) + 1;
export const endDate = (start: string) => addDays(start, TOTAL_DAYS - 1);
/** Первый понедельник года: 4 января 2027. Неделя программы совпадает с обычной */
const firstMonday = (y: number) => { const d = `${y}-01-01`; return addDays(d, (7 - weekday(d)) % 7); };
export const nextNewYear = (today: string) => { const y = Number(today.slice(0, 4)), d = firstMonday(y); return d >= today ? d : firstMonday(y + 1); };
export const weekStart = (s: string) => addDays(s, -weekday(s));

export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
export const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
export const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WD_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

export const fmt = (s: string, year = false) => {
  const d = parse(s);
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`;
};
export const fmtFull = (s: string) => `${WD_FULL[weekday(s)]}, ${fmt(s)}`;

export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMin = (n: number) => { const x = ((Math.round(n) % 1440) + 1440) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };

export const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b > 1 && b < 5) return few;
  return many;
};
export const daysWord = (n: number) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
export const duration = (m: number) => m < 60 ? `${m} мин` : m % 60 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${m / 60} ч`;

export const stageOf = (day: number): 1 | 2 | 3 | 4 => day <= 30 ? 1 : day <= 90 ? 2 : day <= 180 ? 3 : 4;
export const daysText = (days: number[]) => {
  const k = [...days].sort((a, b) => a - b).join('');
  if (k === '0123456') return 'Каждый день';
  if (k === '01234') return 'По будням';
  if (k === '56') return 'По выходным';
  return [...days].sort((a, b) => a - b).map(d => WD[d]).join(', ');
};
