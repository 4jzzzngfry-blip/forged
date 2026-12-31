import { BONES, LH, LS, NOSE, RH, RS, mid, type P } from './body.ts';
import { figure, project } from './figure.ts';
import type { MoveId } from './moves.ts';

export type Map2 = (p: { x: number; y: number }) => [number, number];
/** Светящийся скелет: широкая полупрозрачная линия и тонкая яркая сверху */
export function skeleton(c: CanvasRenderingContext2D, p: P[], m: Map2, w: number, color: string, head = 0, all = false) {
  const ok = (i: number) => all || p[i].v > .35;
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [k, col] of [[2.6, color + '44'], [1, color], [.35, '#ffffff']] as const) {
    c.lineWidth = w * k; c.strokeStyle = col; c.beginPath();
    for (const [a, b] of BONES) if (ok(a) && ok(b)) { c.moveTo(...m(p[a])); c.lineTo(...m(p[b])); }
    if (ok(LS) && ok(LH)) { c.moveTo(...m(mid(p[LS], p[RS]))); c.lineTo(...m(mid(p[LH], p[RH]))); }
    c.stroke();
    if (head && ok(NOSE)) { const [x, y] = m(p[NOSE]); c.beginPath(); c.arc(x, y, head, 0, 7); c.stroke(); }
  }
}
const VIEW: Record<MoveId, { yaw: number; s: number; cx: number; cy: number }> = {
  box: { yaw: .5, s: .5, cx: .5, cy: .92 }, squat: { yaw: .75, s: .5, cx: .5, cy: .92 }, jack: { yaw: 0, s: .44, cx: .5, cy: .95 },
  push: { yaw: .25, s: .55, cx: .2, cy: .72 }, plank: { yaw: .25, s: .55, cx: .22, cy: .72 },
};
/** Человечек показывает упражнение */
export function demo(cv: HTMLCanvasElement, id: MoveId, phase: number, color = '#5B8CFF') {
  const r = Math.min(3, devicePixelRatio || 1), n = cv.clientWidth || 60;
  if (cv.width !== Math.round(n * r)) cv.width = cv.height = Math.round(n * r);
  const c = cv.getContext('2d')!, W = cv.width;
  c.clearRect(0, 0, W, W);
  skeleton(c, project(figure(id, phase), VIEW[id]), q => [q.x * W, q.y * W], W * .035, color, W * .055, true);
}
/** То же для видов спорта: готовая поза */
export function demoPose(cv: HTMLCanvasElement, w: P[], color: string) {
  const r = Math.min(3, devicePixelRatio || 1), n = cv.clientWidth || 60; if (cv.width !== Math.round(n * r)) cv.width = cv.height = Math.round(n * r);
  const c = cv.getContext('2d')!, W = cv.width; c.clearRect(0, 0, W, W); skeleton(c, project(w, { yaw: .45, s: .42, cx: .5, cy: .95 }), q => [q.x * W, q.y * W], W * .035, color, W * .05, true);
}
