import { LA, LE, LH, LK, LS, LW, RA, RH, RK, RS, RW, angle, clamp, dist2, mid, seen, side, type Frame, type P } from './body.ts';
import { Reader } from './fight.ts';
import { figure } from './figure.ts';
import { LEGS, MOVES, lying, needLine, upright, type Cue, type Ev, type Move, type Scan } from './moves.ts';
import { STAND, Steps, motion } from './sports.ts';
import { weak, type BodyScan, type Coach, type ExId, type Mode, type Trait, type Zone } from '../../src/core/coach.ts';

const full = (f: Frame) => !seen(f, [LS, RS, LH, RH], .4) ? 'Встань так, чтобы тебя было видно' : !seen(f, [LK, RK, LA, RA], .35) ? LEGS : '';
const knee = (w: P[], s: number) => angle(w[LH + s], w[LK + s], w[LA + s]), T = (p: P[]) => Math.max(.08, dist2(mid(p[LS], p[RS]), mid(p[LH], p[RH])));
/** Наклон корпуса вбок, градусы со знаком */
const lateral = (w: P[]) => { const a = mid(w[LS], w[RS]), b = mid(w[LH], w[RH]); return Math.atan2(a.x - b.x, b.y - a.y) * 57.3; };

class Lunge implements Move {
  gauge = 0; private low = 180; private down = false; private lean = 0; private t0 = 0;
  need(f: Frame) { return full(f); }
  update(f: Frame): Ev[] {
    const k = Math.min(knee(f.w, 0), knee(f.w, 1)), top = Math.max(knee(f.w, 0), knee(f.w, 1)); this.gauge = clamp((165 - k) / 60, 0, 1);
    if (!this.down) { if (k < 138) { this.down = true; this.low = k; this.lean = 0; this.t0 = f.t; } return []; }
    this.low = Math.min(this.low, k); this.lean = Math.max(this.lean, upright(f)); if (k < 154 || top < 154) return [];
    this.down = false; if (f.t - this.t0 < 350) return []; if (this.low > 128) return [{ kind: 'cue', cue: 'deeper' }];
    let score = 100, cue: Cue | undefined; if (this.low > 114) { score -= 20; cue = 'deeper'; } if (this.lean > 32) { score -= 25; cue ??= 'back'; } if (f.t - this.t0 < 650) { score -= 15; cue ??= 'slow'; }
    return [{ kind: 'rep', score, cue }];
  }
}
class Knees implements Move {
  gauge = 0; private s = new Steps(); private said = 0;
  need(f: Frame) { return full(f); }
  update(f: Frame): Ev[] { const step = this.s.feed(f), lift = this.s.lift; this.gauge = clamp(lift / .5, 0, 1); if (!step) return []; const low = lift < .2 && f.t - this.said > 5000; if (low) this.said = f.t; return [{ kind: 'rep', score: Math.round(clamp(55 + lift * 130, 55, 100)), cue: low ? 'kneesUp' : undefined }]; }
}
class Arms implements Move {
  gauge = 0; private up = false; private best = 0; private t0 = 0; private goal: number;
  constructor(b?: BodyScan) { this.goal = b?.raw.armL ? clamp(Math.min(b.raw.armL, b.raw.armR ?? 180) - 8, 105, 165) : 148; }
  need(f: Frame) { return seen(f, [LS, RS, LW, RW, LH, RH], .35) ? '' : 'Встань так, чтобы было видно руки'; }
  update(f: Frame): Ev[] {
    const w = f.w, a = Math.min(angle(w[LH], w[LS], w[LW]), angle(w[RH], w[RS], w[RW])); this.gauge = clamp((a - 25) / (this.goal - 25), 0, 1);
    if (!this.up) { if (a > 80) { this.up = true; this.best = a; this.t0 = f.t; } return []; } this.best = Math.max(this.best, a); if (a > 50) return []; this.up = false;
    let score = 100, cue: Cue | undefined; if (this.best < this.goal) { score -= clamp((this.goal - this.best) * 1.3, 10, 45); cue = 'hands'; } if (f.t - this.t0 < 650) { score -= 15; cue ??= 'slow'; } return [{ kind: 'rep', score: Math.round(score), cue }];
  }
}
class Side implements Move {
  gauge = 0; private at = 0; private best = 0;
  need(f: Frame) { return seen(f, [LS, RS, LH, RH], .4) ? '' : 'Встань так, чтобы тебя было видно'; }
  update(f: Frame): Ev[] {
    const l = lateral(f.w), s = Math.sign(l), a = Math.abs(l); this.gauge = clamp(a / 28, 0, 1);
    if (!this.at) { if (a > 12) { this.at = s; this.best = a; } return []; } if (s === this.at) this.best = Math.max(this.best, a); if (a > 7 && s === this.at) return []; this.at = 0;
    return [{ kind: 'rep', score: this.best > 22 ? 100 : 75, cue: this.best > 22 ? undefined : 'bendMore' }];
  }
}
/** Стойка на одной ноге: секунды идут, пока вторая нога поднята. Сторону меняем на середине */
export class Balance implements Move {
  gauge = 0; leg: 0 | 1 | -1 = -1; private acc = 0; private last = 0; private hx: number[] = []; private said = 0; sway = 0;
  need(f: Frame) { return full(f); }
  update(f: Frame): Ev[] {
    const dt = this.last ? Math.min(200, f.t - this.last) : 0; this.last = f.t; const p = f.p, d = (p[RA].y - p[LA].y) / T(p); this.leg = Math.abs(d) < .13 ? -1 : d > 0 ? 1 : 0; if (this.leg < 0) { this.gauge = 0; this.hx = []; return []; }
    this.hx.push(mid(p[LS], p[RS]).x / T(p)); if (this.hx.length > 24) this.hx.shift(); this.sway = Math.max(...this.hx) - Math.min(...this.hx); this.gauge = clamp(1 - this.sway / .5, 0, 1); this.acc += dt; if (this.acc < 1000) return []; this.acc -= 1000;
    const cue = this.sway > .32 && f.t - this.said > 6000; if (cue) this.said = f.t; return [{ kind: 'rep', score: Math.round(clamp(108 - this.sway * 120, 45, 100)), cue: cue ? 'steady' : undefined }];
  }
}
class Bridge implements Move {
  gauge = 0; private up = false; private best = 0; private t0 = 0;
  need(f: Frame) { return needLine(f); }
  update(f: Frame): Ev[] {
    if (!lying(f) && upright(f) < 35) { this.up = false; return []; } const s = side(f), a = angle(f.w[LS + s], f.w[LH + s], f.w[LK + s]); this.gauge = clamp((a - 115) / 55, 0, 1);
    if (!this.up) { if (a > 146) { this.up = true; this.best = a; this.t0 = f.t; } return []; } this.best = Math.max(this.best, a); if (a > 134) return []; this.up = false;
    let score = 100, cue: Cue | undefined; if (this.best < 160) { score -= 20; cue = 'hipsUp'; } if (f.t - this.t0 < 500) { score -= 15; cue ??= 'slow'; } return [{ kind: 'rep', score, cue }];
  }
}
class Shadow implements Move {
  gauge = 0; r = new Reader(); private said = 0;
  need(f: Frame) { return this.r.need(f); }
  update(f: Frame): Ev[] { const e = this.r.update(f); this.gauge = Math.max(...this.r.ext); return e.map(x => { const say = x.cue && f.t - this.said > 5000; if (say) this.said = f.t; return { kind: 'rep' as const, score: x.score, cue: say ? x.cue : undefined }; }); }
}

export interface Ex { name: string; how: string; unit: [string, string, string]; base: number; max: number; sec?: boolean; floor?: boolean; tempo: number; hits: Zone[]; good: Trait[]; make(b?: BodyScan): Move }
const old = (b?: BodyScan): Scan | undefined => b?.raw.squat ? { squat: b.raw.squat, armL: b.raw.armL ?? 170, armR: b.raw.armR ?? 170, at: b.at } : undefined, S: Ex['unit'] = ['секунда', 'секунды', 'секунд'], R: Ex['unit'] = ['повтор', 'повтора', 'повторов'];
export const EX: Record<ExId, Ex> = {
  arms: { name: 'Подъём рук', how: 'Руки через стороны вверх до конца и плавно вниз', unit: R, base: 10, max: 16, tempo: 3, hits: ['shoulder'], good: ['shoulders', 'posture'], make: b => new Arms(b) },
  side: { name: 'Наклоны в стороны', how: 'Тянись рукой вниз по ноге, таз на месте. По очереди', unit: R, base: 12, max: 20, tempo: 2, hits: ['back'], good: ['posture', 'even'], make: () => new Side() },
  knees: { name: 'Высокие колени', how: 'Шагай на месте и поднимай колени к поясу', unit: ['шаг', 'шага', 'шагов'], base: 30, max: 80, tempo: .6, hits: ['knee'], good: ['power', 'balance'], make: () => new Knees() },
  squat: { name: 'Приседания', how: 'Ноги на ширине плеч. Вниз плавно, колени по носкам', unit: MOVES.squat.unit, base: 10, max: 30, tempo: 3, hits: ['knee', 'back'], good: ['legs', 'power'], make: b => MOVES.squat.make(old(b)) },
  lunge: { name: 'Выпады назад', how: 'Шаг назад, опустись, вернись. Ноги по очереди', unit: ['выпад', 'выпада', 'выпадов'], base: 8, max: 24, tempo: 3.2, hits: ['knee'], good: ['power', 'even', 'balance', 'legs'], make: () => new Lunge() },
  jack: { name: 'Прыжки', how: 'Ноги в стороны, руки над головой, потом обратно', unit: MOVES.jack.unit, base: 16, max: 50, tempo: 1.2, hits: ['knee', 'back', 'shoulder'], good: ['power'], make: b => MOVES.jack.make(old(b)) },
  bal: { name: 'Баланс', how: 'Стой на одной ноге. На середине скажу сменить', unit: S, base: 30, max: 60, sec: true, tempo: 1, hits: ['knee'], good: ['balance', 'even'], make: () => new Balance() },
  box: { name: 'Бой с тенью', how: 'Бей как хочешь: джебы, хуки, апперкоты. Руки у подбородка', unit: MOVES.box.unit, base: 40, max: 120, tempo: .8, hits: ['shoulder', 'wrist'], good: ['power', 'even'], make: () => new Shadow() },
  push: { name: 'Отжимания', how: 'Тело прямое, грудь к полу. Тяжело? Делай с колен', unit: MOVES.push.unit, base: 6, max: 25, floor: true, tempo: 3, hits: ['shoulder', 'wrist', 'back'], good: ['posture'], make: () => MOVES.push.make() },
  plank: { name: 'Планка', how: 'Локти под плечами, тело прямой линией', unit: S, base: 20, max: 60, sec: true, floor: true, tempo: 1, hits: ['shoulder', 'back'], good: ['posture'], make: () => MOVES.plank.make() },
  bridge: { name: 'Мостик', how: 'Лёжа на спине, стопы на полу. Подними таз и задержи', unit: R, base: 10, max: 20, floor: true, tempo: 3, hits: [], good: ['posture', 'legs'], make: () => new Bridge() },
};
export interface SetPlan { id: ExId; n: number; warm?: boolean; rest: number }
/** Собирает занятие: разминка, упор на слабые места скана, в конце пол, чтобы телефон переставлять один раз */
export function program(c: Coach, mode: Mode, day: string, pain?: Zone): SetPlan[] {
  const w = weak(c.scans.at(-1), 3), no = (id: ExId) => !!pain && (pain === 'other' ? !['arms', 'side'].includes(id) : EX[id].hits.includes(pain)), k = mode === 'full' ? 1 : mode === 'light' ? .75 : .6;
  const n = (id: ExId, f = 1) => Math.max(4, Math.round((c.lvl[id] ?? EX[id].base) * k * f)), recent = c.work.slice(-2).flatMap(x => x.ex.map(e => e.id)); let h = 5; for (const x of day) h = (h * 33 + x.charCodeAt(0)) >>> 0;
  const rank = (ids: ExId[]) => ids.filter(id => !no(id)).map((id, i) => ({ id, v: w.reduce((s, t, j) => s + (EX[id].good.includes(t) ? 3 - j : 0), 0) - (recent.includes(id) ? 1.2 : 0) + ((h >> i * 3) % 7) / 10 })).sort((a, b) => b.v - a.v).map(x => x.id);
  const warm = (['arms', 'side', 'knees'] as ExId[]).filter(id => !no(id)).slice(0, mode === 'full' ? 3 : 2).map(id => ({ id, n: Math.max(6, Math.round(EX[id].base * .7)), warm: true, rest: 8 }));
  if (mode === 'easy') return [...warm, ...rank(['bal', 'bridge', 'arms', 'side']).slice(0, 2).map(id => ({ id, n: n(id), rest: 20 }))].sort((a, b) => +!!EX[a.id].floor - +!!EX[b.id].floor);
  const main = rank(['squat', 'lunge', 'box', 'jack', 'bal']).slice(0, mode === 'full' ? 3 : 2), floor = rank(['push', 'plank', 'bridge']).slice(0, mode === 'full' ? 2 : 1), out: SetPlan[] = [...warm];
  for (let r = 0; r < 2; r++) for (const id of main) out.push({ id, n: n(id, r ? 1 : .9), rest: mode === 'full' ? 30 : 35 }); for (const id of floor) out.push({ id, n: n(id), rest: 35 }); return out;
}
/** Меняет нагрузку: после подхода и на следующий раз. felt: 0 — легко, 1 — нормально, 2 — тяжело */
export function adapt(id: ExId, level: number, done: number, goal: number, tech: number, felt: 0 | 1 | 2) {
  const e = EX[id]; let k = 1; if (done < goal * .75 || felt === 2) k = .85; else if (tech < 65) k = .92; else if (felt === 0 && tech >= 78) k = 1.15; else if (tech >= 85) k = 1.05;
  const step = e.sec || e.base > 25 ? 2 : 1, x = level * k; return clamp(k > 1 ? Math.max(level + step, Math.round(x)) : k < 1 ? Math.min(level - step, Math.round(x)) : level, Math.max(4, Math.round(e.base * .4)), e.max);
}

/** Поза упражнения для 3D-тренера. t — секунды */
export function poseOf(id: ExId | 'idle', t: number): P[] {
  const ease = (x: number) => (1 - Math.cos(x * 2 * Math.PI)) / 2, w = STAND.map(q => ({ ...q })), S0 = w[LS].y, arm = (s: number, x: number, y: number, z = -.1) => { const m = s ? -1 : 1; w[LW + s] = { x: m * x, y: S0 + y, z, v: 1 }; w[LE + s] = { x: m * (.2 + (x - .2) * .5 + .04), y: S0 + y / 2 + .03, z: z / 2 + .02, v: 1 }; };
  if (id === 'squat' || id === 'push' || id === 'plank') return figure(id, t / 2.8 % 1); if (id === 'jack') return figure('jack', t / 1.3 % 1);
  if (id === 'box') { const c = t / .85, hand = Math.floor(c) % 2, h = c % 1, go = h < .5 ? Math.sin(h * 2 * Math.PI) : 0, b = figure('box', 0); for (const k of [0, 1]) { const m = k ? -1 : 1, S = b[LS + k], e = k === hand ? go : 0; b[LW + k] = { x: S.x - m * (.1 + .05 * e), y: S.y - .03, z: S.z - .24 - .28 * e, v: 1 }; b[LE + k] = { x: S.x + m * .07 * (1 - e * .6), y: S.y + .14 * (1 - e * .8), z: S.z - .11 - .14 * e, v: 1 }; } return b; }
  if (id === 'knees') return motion('sprint', t, 1.7);
  if (id === 'arms') { const a = (12 + ease(t / 3 % 1) * 156) * Math.PI / 180; for (const s of [0, 1]) { const m = s ? -1 : 1; w[LE + s] = { x: m * (.18 + Math.sin(a) * .27), y: S0 + Math.cos(a) * .27, z: 0, v: 1 }; w[LW + s] = { x: m * (.18 + Math.sin(a) * .52), y: S0 + Math.cos(a) * .52, z: 0, v: 1 }; } return w; }
  if (id === 'side') { const l = Math.sin(t * 1.7) * .42, H = (w[LH].y + w[RH].y) / 2; for (let i = 0; i < 23; i++) { const y = w[i].y - H, x = w[i].x; w[i] = { ...w[i], x: x * Math.cos(l) - y * Math.sin(l), y: H + x * Math.sin(l) + y * Math.cos(l) }; } return w; }
  if (id === 'lunge') { const c = t / 3.2, s = Math.floor(c) % 2, a = ease(c % 1), o = 1 - s; for (const i of [0, ...Array.from({ length: 14 }, (_, k) => LS + k)]) w[i] = { ...w[i], y: w[i].y + a * .3 }; w[LK + s] = { ...w[LK + s], y: w[LK + s].y + a * .03, z: -a * .3 }; w[LA + s] = { ...w[LA + s], z: -a * .26 }; w[LK + o] = { ...w[LK + o], y: w[LK + o].y + a * .26, z: a * .16 }; w[LA + o] = { ...w[LA + o], y: w[LA + o].y - a * .06, z: a * .52 }; const Y = S0 + a * .3; for (const k of [0, 1]) { const m = k ? -1 : 1; w[LE + k] = { x: m * .3, y: Y + .2, z: .05, v: 1 }; w[LW + k] = { x: m * .16, y: Y + .42, z: -.06, v: 1 }; } return w; }
  if (id === 'bal') { const s = Math.floor(t / 4) % 2, sw = Math.sin(t * 2.2) * .02; w[LK + s] = { ...w[LK + s], y: w[LK + s].y - .3, z: -.32 }; w[LA + s] = { ...w[LA + s], y: w[LA + s].y - .36, z: -.14 }; arm(0, .55, .1 + sw, 0); arm(1, .55, .1 - sw, 0); return w; }
  if (id === 'bridge') { const a = ease(t / 3 % 1); for (const s of [0, 1]) { const z = s ? -.17 : .17; w[LS + s] = { x: -.5, y: -.1, z, v: 1 }; w[LE + s] = { x: -.24, y: -.05, z: z * 1.7, v: 1 }; w[LW + s] = { x: 0, y: -.05, z: z * 1.7, v: 1 }; w[LH + s] = { x: 0, y: -.12 - a * .26, z: z * .6, v: 1 }; w[LK + s] = { x: .27, y: -.46 - a * .03, z: z * .6, v: 1 }; w[LA + s] = { x: .33, y: -.05, z: z * .6, v: 1 }; } w[0] = { x: -.72, y: -.12, z: 0, v: 1 }; return w; }
  const b = Math.sin(t * 1.6) * .008; arm(0, .27 + b, .46, -.06); arm(1, .27 + b, .46, -.06); return w;
}
