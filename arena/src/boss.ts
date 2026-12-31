/** Боссы — то, что мешает жить. Рисунки собраны из фигур прямо в коде */
export interface Boss { name: string; line: string; a: string; b: string; shape: string; extra: string; eye: number }
const horn = (c: string) => `<path d="M52 62 34 22l38 24zM148 62l18-40-38 24z" fill="${c}"/>`;
export const BOSSES: Boss[] = [
  { name: 'Лень', line: 'Полежи ещё чуть-чуть…', a: '#8E7BFF', b: '#4A2FD0', eye: 13, shape: 'M100 34c48 0 74 34 74 78 0 40-22 62-74 62s-74-22-74-62c0-44 26-78 74-78z', extra: '' },
  { name: 'Залипатель', line: 'Ещё одно видео, и всё', a: '#39D0FF', b: '#0B66D8', eye: 19, shape: 'M58 30h84c14 0 22 8 22 22v98c0 14-8 22-22 22H58c-14 0-22-8-22-22V52c0-14 8-22 22-22z', extra: '<rect x="84" y="38" width="32" height="6" rx="3" fill="#04245A" opacity=".6"/>' },
  { name: 'Отговоркин', line: 'Начнёшь с понедельника', a: '#FF9C5B', b: '#D63A1E', eye: 15, shape: 'M100 30c30 0 40 18 58 36 20 20 18 62-4 86-22 22-86 22-108 0-22-24-24-66-4-86 18-18 28-36 58-36z', extra: horn('#FFD9A8') },
  { name: 'Полуночник', line: 'Спать? Рано ещё', a: '#5C78FF', b: '#1B1F78', eye: 20, shape: 'M100 36c52 0 78 30 76 74-2 42-30 64-76 64s-74-22-76-64c-2-44 24-74 76-74z', extra: '<path d="M36 70 24 26l40 26zM164 70l12-44-40 26z" fill="#2C35A8"/>' },
  { name: 'Сомнение', line: 'У тебя не получится', a: '#54E3B0', b: '#0B7A63', eye: 14, shape: 'M100 28c40 0 58 26 62 62 4 34 12 60-4 80-10 10-20-4-30 4s-18 8-28 0-18-12-28-4-20 4-30-6c-16-20-8-42-4-74 4-36 22-62 62-62z', extra: '' },
  { name: 'Король Диван', line: 'Никто меня не сдвинет', a: '#FF6FA5', b: '#9C1C5E', eye: 15, shape: 'M100 48c56 0 82 24 82 66s-26 62-82 62-82-20-82-62 26-66 82-66z', extra: '<path d="M62 54 56 14l24 18 20-24 20 24 24-18-6 40z" fill="#FFD166"/>' },
];
export const bossAt = (k: number) => BOSSES[k % BOSSES.length];
export const bossHp = (k: number) => Math.min(2600, 700 + k * 190);
export function bossSvg(k: number, mood: 'ok' | 'hurt' | 'dead' = 'ok') {
  const b = bossAt(k), id = `g${k}${mood}`, e = b.eye;
  const eye = (x: number) => mood === 'ok' ? `<circle cx="${x}" cy="98" r="${e}" fill="#fff"/><circle class="pu" cx="${x}" cy="101" r="${e * .5}" fill="#0A0F26"/>` : `<path d="M${x - e} ${98 - e}l${2 * e} ${2 * e}m0-${2 * e}l-${2 * e} ${2 * e}" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="${b.a}"/><stop offset="1" stop-color="${b.b}"/></linearGradient></defs>${b.extra.startsWith('<path') ? b.extra : ''}<path d="${b.shape}" fill="url(#${id})"/><path d="M60 58c10-12 24-16 36-16" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".45"/>${b.extra.startsWith('<path') ? '' : b.extra}${eye(72)}${eye(128)}${mood === 'ok' ? `<path d="M56 ${80 - e * .4}l30 8M144 ${80 - e * .4}l-30 8" stroke="#0A0F26" stroke-width="8" stroke-linecap="round"/><path d="M74 136q26 18 52 0" stroke="#0A0F26" stroke-width="8" stroke-linecap="round" fill="none"/>` : '<ellipse cx="100" cy="142" rx="16" ry="12" fill="#0A0F26"/>'}</svg>`;
}
