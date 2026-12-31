/** Точки тела MediaPipe: 33 штуки. p — на кадре (x уже умножен на соотношение сторон), w — в метрах, центр в тазу, y вниз */
export interface P { x: number; y: number; z: number; v: number }
export interface Frame { t: number; p: P[]; w: P[] }
export const NOSE = 0, LS = 11, RS = 12, LE = 13, RE = 14, LW = 15, RW = 16, LH = 23, RH = 24, LK = 25, RK = 26, LA = 27, RA = 28;
export const BONES: [number, number][] = [[LS, RS], [LS, LE], [LE, LW], [RS, RE], [RE, RW], [LS, LH], [RS, RH], [LH, RH], [LH, LK], [LK, LA], [RH, RK], [RK, RA]];
const deg = 180 / Math.PI;
export const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, v: Math.min(a.v, b.v) });
export const dist2 = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** Угол в суставе b, градусы */
export function angle(a: P, b: P, c: P) {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const n = Math.hypot(...u) * Math.hypot(...v);
  return n ? Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / n, -1, 1)) * deg : 180;
}
/** Наклон отрезка от вертикали: 0 — стоит, 90 — лежит */
export const tilt = (top: P, low: P) => Math.atan2(Math.hypot(top.x - low.x, top.z - low.z), Math.abs(top.y - low.y)) * deg;
export const seen = (f: Frame, ids: number[], min = .5) => ids.every(i => f.p[i].v >= min);
/** Та сторона тела, которую камера видит лучше */
export const side = (f: Frame) => [LS, LE, LW, LH, LK, LA].reduce((s, i) => s + f.p[i].v - f.p[i + 1].v, 0) >= 0 ? 0 : 1;

/** Сглаживание: убирает дрожь точек, быстрые удары не запаздывают */
export class Smooth {
  private last: Frame | null = null;
  push(f: Frame): Frame {
    const l = this.last;
    if (!l || f.t - l.t > 400) return this.last = f;
    const mix = (n: P[], o: P[], k: number) => n.map((a, i) => { const b = o[i], arm = i >= LE && i <= RW, g = clamp((arm ? .72 : .5) + Math.hypot(a.x - b.x, a.y - b.y) * k, .45, 1), m = (x: number, y: number) => y + (x - y) * g; return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), v: a.v }; });
    return this.last = { t: f.t, p: mix(f.p, l.p, 9), w: mix(f.w, l.w, 4) };
  }
}
