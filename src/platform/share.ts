import type { AppState } from '../core/types.ts';
import { dayStreak, rangeStat } from '../core/store.ts';
import { addDays, dayNumber, endDate, plural } from '../core/dates.ts';
import { deliver } from './backup.ts';

/** Рисует карточку прогресса 1080×1350 прямо на устройстве. Имени, целей и заметок на ней нет */
export async function drawCard(s: AppState, today: string): Promise<Blob> {
  const W = 1080, H = 1350, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d')!;
  const head = '"Unbounded Variable", sans-serif', body = '"Onest Variable", sans-serif';
  await Promise.all([document.fonts.load(`800 60px ${head}`, 'FORGED 0123456789 День'), document.fonts.load(`600 36px ${body}`, 'дней подряд')]).catch(() => {});
  const g = x.createLinearGradient(0, 0, W * .5, H);
  g.addColorStop(0, '#2A63F6'); g.addColorStop(.42, '#132E86'); g.addColorStop(1, '#060D22');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const lo = s.meta.startDate, n = Math.max(0, Math.min(365, dayNumber(lo, today)));
  const all = rangeStat(s, lo, endDate(lo), today), closed = rangeStat(s, lo, endDate(lo), addDays(today, -1)), streak = dayStreak(s, today);
  const text = (t: string, px: number, py: number, f: string, col = '#fff', al: CanvasTextAlign = 'left') => { x.font = f; x.fillStyle = col; x.textAlign = al; x.fillText(t, px, py); };
  text('FORGED', 80, 142, `900 54px ${head}`);
  text('День', 80, 290, `600 44px ${body}`, '#C9DAFF');
  text(String(n), 72, 482, `800 210px ${head}`);
  const w = x.measureText(String(n)).width;
  text('/365', 92 + w, 482, `800 64px ${head}`, 'rgba(255,255,255,.6)');
  const st: [string, string][] = [[`${(closed.days.some(d => !d.future) ? closed : all).pct}%`, 'плана выполнено'], [String(streak.best), `${plural(streak.best, 'день', 'дня', 'дней')} подряд, рекорд`], [String(all.workouts), plural(all.workouts, 'тренировка', 'тренировки', 'тренировок')]];
  st.forEach(([v, t], i) => { const px = 80 + i * 312; text(v, px, 640, `800 64px ${head}`); text(t, px, 690, `500 27px ${body}`, '#C9DAFF'); });
  const cols = 25, gap = 8, sz = (W - 160 - gap * (cols - 1)) / cols;
  all.days.forEach((d, i) => {
    const px = 80 + (i % cols) * (sz + gap), py = 734 + Math.floor(i / cols) * (sz + gap - 1.5);
    x.fillStyle = d.future ? 'rgba(160,190,255,.12)' : `rgba(255,255,255,${.2 + d.pct / 100 * .8})`;
    x.beginPath(); x.roundRect(px, py, sz, sz - 1.5, 7); x.fill();
  });
  text('Создай себя заново. Один день за другим.', W / 2, 1318, `500 28px ${body}`, '#8FB4FF', 'center');
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Картинка не создана')), 'image/png'));
}
export const shareCard = async (s: AppState, today: string) => deliver(`FORGED-день-${Math.max(0, dayNumber(s.meta.startDate, today))}.png`, await drawCard(s, today), 'image/png');
