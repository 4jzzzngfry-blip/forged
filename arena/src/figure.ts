import { LA, LE, LH, LK, LS, LW, NOSE, RA, type Frame, type P } from './body.ts';
import type { MoveId } from './moves.ts';

/** Человечек-подсказка: показывает упражнение. Координаты как у камеры: метры, y вниз, человек смотрит на нас.
 *  k — фаза 0–1, dev — отклонения техники (нужны тестам) */
const R = Math.PI / 180;
export interface Dev { depth?: number; knees?: number; lean?: number; arms?: number; feet?: number; hips?: number; guard?: boolean }
export function figure(id: MoveId, k: number, dev: Dev = {}): P[] {
  const w: P[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 1 }));
  const at = (i: number, x: number, y: number, z: number) => { w[i] = { x, y, z, v: 1 }; };
  const both = (i: number, x: number, y: number, z: number) => { at(i, x, y, z); at(i + 1, -x, y, z); };
  const ease = (1 - Math.cos(k * 2 * Math.PI)) / 2; // 0 → 1 → 0
  if (id === 'push' || id === 'plank') {
    const e = id === 'push' ? 172 - ease * (172 - (dev.depth ?? 85)) : 90, up = .28, fo = .26;
    const h = id === 'plank' ? .3 : Math.sqrt(up * up + fo * fo - 2 * up * fo * Math.cos(e * R)), L = 1.34, a = Math.asin(h / L);
    // Голова слева: x растёт к стопам
    const pt = (d: number, s: number): [number, number, number] => [d * Math.cos(a), -h + d * Math.sin(a), s];
    for (const s of [0, 1]) {
      const z = s ? .18 : -.18, sag = -(dev.hips ?? 0);
      at(LS + s, ...pt(0, z));
      const [hx, hy] = pt(.5, z); at(LH + s, hx, hy + sag, z * .6); const [kx, ky] = pt(.92, z); at(LK + s, kx, ky + sag * .5, z * .6); at(LA + s, ...pt(L, z * .6));
      if (id === 'plank') { at(LE + s, 0, 0, z); at(LW + s, -.26, 0, z); } else {
        const b = Math.acos((up * up + h * h - fo * fo) / (2 * up * h || 1)) || 0; at(LE + s, Math.sin(b) * up, -h + Math.cos(b) * up, z); at(LW + s, 0, 0, z);
      }
    }
    at(NOSE, -.2, -h - .02, 0);
    return w;
  }
  const knee = id === 'squat' ? 176 - ease * (176 - (dev.depth ?? 88)) : id === 'box' ? 168 : 174;
  const a = (180 - knee) * .4 * R, b = (180 - knee) * .6 * R, open = id === 'jack' ? ease : 0, foot = .13 + open * (dev.feet ?? .25);
  const ky = -.42 * Math.cos(a), kz = -.42 * Math.sin(a), hy = ky - .42 * Math.cos(b), hz = kz + .42 * Math.sin(b);
  both(LA, foot, 0, 0); both(LK, foot * (dev.knees !== undefined ? 1 - ease * (1 - dev.knees) : 1.05), ky, kz); both(LH, .11, hy, hz);
  const lean = id === 'squat' ? (dev.lean ?? 34) * ease * R : 0, sy = hy - .5 * Math.cos(lean), sz = hz - .5 * Math.sin(lean);
  both(LS, .18, sy, sz); at(NOSE, 0, sy - .24 * Math.cos(lean), sz - .24 * Math.sin(lean) - .06);
  if (id === 'squat') { both(LE, .2, sy + .12, sz - .22); both(LW, .1, sy + .05, sz - .44); }
  else if (id === 'jack') { const r = (12 + open * ((dev.arms ?? 165) - 12)) * R; both(LE, .18 + Math.sin(r) * .28, sy + Math.cos(r) * .28, sz); both(LW, .18 + Math.sin(r) * .53, sy + Math.cos(r) * .53, sz); }
  else for (const s of [0, 1]) {
    const m = s ? -1 : 1, go = Math.max(0, Math.sin((k * 2 + s) * 2 * Math.PI / 2)), low = dev.guard === false && go === 0;
    const wx = .1 + go * .42, wy = low ? .45 : -.1 - go * .03, wz = -.18 - go * .05;
    at(LE + s, m * (.24 + go * .1), sy + .2 - go * .15, sz - .06); at(LW + s, m * wx, sy + wy, sz + wz);
  }
  return w;
}
/** Проекция на кадр: s — сколько кадра занимает метр, yaw — поворот камеры */
export function project(w: P[], o: { cx?: number; cy?: number; s?: number; yaw?: number } = {}): P[] {
  const { cx = .3, cy = .9, s = .42, yaw = 0 } = o, c = Math.cos(yaw), n = Math.sin(yaw);
  return w.map(q => ({ x: cx + (q.x * c + q.z * n) * s, y: cy + q.y * s, z: q.z, v: q.v }));
}
export const frameOf = (t: number, w: P[], o?: Parameters<typeof project>[1]): Frame => ({ t, p: project(w, o), w });
export const FEET = [LA, RA];
