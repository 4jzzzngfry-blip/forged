import { LA, LH, LK, LS, LW, NOSE, RA, RH, RK, RS, RW, angle, clamp, dist2, mid, seen, type Frame, type P } from './body.ts';
import { LEGS, MOVES, upright, type Move } from './moves.ts';
import type { BodyScan, Trait } from '../../src/core/coach.ts';

/** Скан тела: шесть коротких заданий. Оценивает движение и положение, не внешность и не вес */
export const STEPS = [
  { t: 'Встань прямо', s: 'Лицом к камере, руки вдоль тела', k: 1 }, { t: 'Повернись боком', s: 'Стой как обычно, смотри вперёд', k: 1 }, { t: 'Лицом ко мне, руки вверх', s: 'Тянись вверх до конца, без боли', k: 1 },
  { t: 'Присядь и замри', s: 'Глубоко, насколько удобно', k: 1 }, { t: 'Стой на левой ноге', s: 'Держись, сколько сможешь, до 15 секунд', k: 1 }, { t: 'Теперь на правой', s: 'Держись, сколько сможешь, до 15 секунд', k: 1 }, { t: 'Приседай 20 секунд', s: 'В своём темпе, техника важнее числа', k: 1 },
] as const;
const avg = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0;
const slope = (a: P, b: P) => Math.atan2(a.y - b.y, Math.abs(a.x - b.x)) * 57.3;
export class FullScan {
  step = 0; hold = 0; left = 20; reps = 0; bal = 0; skipped = new Set<number>(); private last = 0; private tilt: number[] = []; private head: number[] = []; private lean: number[] = []; private L = 0; private R = 0; private low = 180; private kn: number[] = []; private bl = [0, 0]; private fall = 0; private front = 0; private sq: Move; private poses: P[][] = []; private seenLow = false;
  constructor() { this.sq = MOVES.squat.make(); }
  need(f: Frame) { if (this.step === 1) return seen(f, [NOSE], .3) && Math.max(f.p[LH].v, f.p[RH].v) > .4 ? '' : 'Встань так, чтобы тебя было видно'; return !seen(f, [NOSE, LS, RS, LH, RH], .45) ? 'Встань так, чтобы тебя было видно' : !seen(f, [LK, RK, LA, RA], .35) ? LEGS : ''; }
  skip() { this.skipped.add(this.step); this.next(); }
  private next() { this.step++; this.hold = 0; this.bal = 0; this.fall = 0; this.seenLow = false; this.last = 0; }
  update(f: Frame): 'next' | 'rep' | '' {
    const w = f.w, p = f.p, dt = this.last ? Math.min(150, f.t - this.last) : 0; this.last = f.t; const torso = Math.max(.08, dist2(mid(p[LS], p[RS]), mid(p[LH], p[RH]))), wide = Math.abs(p[LS].x - p[RS].x) / torso, k = (angle(w[LH], w[LK], w[LA]) + angle(w[RH], w[RK], w[RA])) / 2, was = this.step;
    const add = (ok: boolean, need: number) => { this.hold = clamp(this.hold + (ok ? dt : -dt * .7) / need, 0, 1); if (this.hold >= 1) this.next(); };
    if (was === 0) { const ok = k > 158 && upright(f) < 18 && wide > .35 && p[LW].y > p[LS].y; if (ok) { this.front = Math.max(this.front, wide); this.tilt.push(slope(p[LS], p[RS]) - slope(p[LH], p[RH])); this.poses.push(w); } add(ok, 2200); }
    else if (was === 1) { const ok = wide < Math.max(.2, this.front * .5) && k > 150; if (ok) { const s = p[7].v > p[8].v ? 0 : 1, face = Math.sign(p[NOSE].x - mid(p[7], p[8]).x) || 1, e = p[7 + s], sh = p[LS + s], h = p[LH + s]; this.head.push((e.x - sh.x) * face / torso); this.lean.push(Math.atan2((sh.x - h.x) * face, h.y - sh.y) * 57.3); } add(ok, 2200); }
    else if (was === 2) { const l = angle(w[LH], w[LS], w[LW]), r = angle(w[RH], w[RS], w[RW]); if (l > 90 && r > 90) { this.L = Math.max(this.L, l); this.R = Math.max(this.R, r); } add(l > 105 && r > 105, 1800); }
    else if (was === 3) { if (k < 150) { this.low = Math.min(this.low, k); this.seenLow = true; const feet = Math.abs(w[LA].x - w[RA].x); if (k < this.low + 12 && feet > .14) this.kn.push(Math.abs(w[LK].x - w[RK].x) / feet); } add(this.seenLow && k < 142 && k < this.low + 14, 1500); }
    else if (was === 4 || was === 5) { const s = was - 4, d = (p[RA].y - p[LA].y) / torso, lifted = s === 0 ? d < -.12 : d > .12; if (lifted) { this.bal += dt; this.fall = 0; this.bl[s] = Math.max(this.bl[s], this.bal); } else if (this.bal > 900) { this.fall += dt; if (this.fall > 700) { if (this.bl[s] > 5000 || this.hold >= .5) { this.next(); return 'next'; } this.bal = 0; this.hold = .5; } } if (this.bal >= 15000) this.next(); }
    else if (was === 6) { this.left -= dt / 1000; let r = false; for (const e of this.sq.update(f)) if (e.kind === 'rep') { this.reps++; r = true; } if (this.left <= 0) this.next(); else if (r) return 'rep'; }
    return this.step !== was ? 'next' : '';
  }
  get done() { return this.step >= STEPS.length; }
  result(id: string, at: string): BodyScan {
    const no = (i: number) => this.skipped.has(i), raw: BodyScan['raw'] = {}, s: Partial<Record<Trait, number>> = {}, c = (x: number) => Math.round(clamp(x, 15, 100)), r1 = (x: number) => Math.round(x * 10) / 10;
    if (!no(0) && this.tilt.length) raw.shoulder = r1(med(this.tilt)); if (!no(1) && this.head.length) { raw.head = Math.round(med(this.head) * 100) / 100; raw.lean = r1(med(this.lean)); }
    if (raw.shoulder !== undefined || raw.head !== undefined) s.posture = c(100 - Math.max(0, Math.abs(raw.shoulder ?? 0) - 2) * 7 - Math.max(0, (raw.head ?? 0) - .14) * 170 - Math.max(0, Math.abs(raw.lean ?? 0) - 6) * 3);
    if (!no(2) && this.L) { raw.armL = Math.round(this.L); raw.armR = Math.round(this.R); s.shoulders = c(100 - (168 - Math.min(this.L, this.R)) * 1.6); }
    if (!no(3) && this.low < 175) { raw.squat = Math.round(this.low); if (this.kn.length) raw.knees = Math.round(med(this.kn) * 100) / 100; s.legs = c(100 - (this.low - 90) * 1.15 - (raw.knees !== undefined && raw.knees < .75 ? 12 : 0)); }
    if (!no(4)) raw.balL = r1(this.bl[0] / 1000); if (!no(5)) raw.balR = r1(this.bl[1] / 1000); const b = [raw.balL, raw.balR].filter((x): x is number => x !== undefined); if (b.length) s.balance = c(avg(b) / 15 * 100);
    if (!no(6)) { raw.reps = this.reps; s.power = c(this.reps / 14 * 100); }
    const d = [raw.armL !== undefined ? Math.abs(raw.armL - raw.armR!) * 2.2 : null, b.length === 2 ? Math.abs(b[0] - b[1]) * 5 : null].filter((x): x is number => x !== null); if (d.length) s.even = c(104 - Math.max(...d));
    const P0 = this.poses.at(-1), n = this.poses.length, pose = P0 && n ? P0.slice(0, 33).flatMap((_, i) => ['x', 'y', 'z'].map(a => Math.round(avg(this.poses.slice(-20).map(q => q[i][a as 'x'])) * 1000) / 1000)) : undefined;
    return { id, at, s, raw, pose };
  }
}
/** Что говорит скан простыми словами: сначала главное */
export function findings(b: BodyScan, prev?: BodyScan): string[] {
  const r = b.raw, o: string[] = [];
  if (r.head !== undefined && r.head > .2) o.push('Голова уходит вперёд. Так бывает, когда долго смотришь в телефон вниз. Держи экран на уровне глаз.');
  if (r.shoulder !== undefined && Math.abs(r.shoulder) > 4) o.push(`${r.shoulder > 0 ? 'Левое' : 'Правое'} плечо чуть ниже. Рюкзак носи на двух плечах.`);
  if (r.armL !== undefined && Math.abs(r.armL - r.armR!) >= 12) o.push(`${r.armL < r.armR! ? 'Левая' : 'Правая'} рука поднимается ниже. Разминай плечи плавно.`); else if (r.armL !== undefined && Math.min(r.armL, r.armR!) < 150) o.push('Плечам не хватает подвижности. Добавил подъёмы рук в разминку.');
  if (r.squat !== undefined && r.squat > 115) o.push('Присед пока неглубокий. Глубину наращиваем постепенно, без боли.'); if (r.knees !== undefined && r.knees < .75) o.push('В приседе колени сходятся внутрь. Веди их по носкам.');
  if (r.balL !== undefined && r.balR !== undefined && Math.abs(r.balL - r.balR) >= 4) o.push(`На ${r.balL < r.balR ? 'левой' : 'правой'} ноге держишься меньше. Начинай баланс с неё.`);
  if (prev) for (const [k, n] of [['posture', 'Осанка стала ровнее'], ['balance', 'Баланс вырос'], ['power', 'Ноги стали выносливее'], ['legs', 'Присед стал глубже'], ['shoulders', 'Плечи двигаются свободнее']] as const) if ((b.s[k] ?? 0) - (prev.s[k] ?? 999) >= 8) o.unshift(`${n} с прошлого скана.`);
  return o.slice(0, 4);
}
