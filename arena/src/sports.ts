import { LA, LH, LK, LS, LW, NOSE, RA, RH, RK, RS, RW, angle, clamp, dist2, mid, seen, type Frame, type P } from './body.ts';
import { figure } from './figure.ts';
import type { Icon } from './icons.ts';

/** Виды спорта на месте. Здесь только правила и чтение тела, без графики: всё проверяется тестами */
export type SportId = 'sprint' | 'hurdles' | 'swim' | 'ski' | 'tennis' | 'keeper' | 'basket' | 'rope' | 'lift';
export type Note = { k: 'good' | 'best' | 'bad' | 'step' | 'go'; text?: string };
export interface Game {
  /** Чего не видно; пусто — всё в кадре */
  need(f: Frame): string;
  feed(f: Frame): void;
  tick(dt: number): void;
  notes: Note[]; done: boolean; score: number; t: number;
  /** Главное число на табло и доля пути 0–1 */
  board(): string; part(): number;
}
export interface Sport { id: SportId; name: string; icon: Icon; line: string; how: string[]; low: boolean; unit: string; goals: [number, number, number][]; make(tier: number, rnd?: () => number): Game }

const LEGS = 'Отойди назад: не видно ног', BODY = 'Встань так, чтобы тебя было видно';
const upper = (f: Frame) => seen(f, [NOSE, LS, RS], .3) ? '' : BODY, full = (f: Frame) => upper(f) || (seen(f, [LK, RK], .3) ? '' : LEGS);
const torso = (p: P[]) => Math.max(.08, dist2(mid(p[LS], p[RS]), mid(p[LH], p[RH])));
abstract class Base implements Game {
  notes: Note[] = []; done = false; score = 0; t = 0; protected sw = 0; protected rnd: () => number;
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }
  need(f: Frame): string { return upper(f); }
  abstract feed(f: Frame): void; tick(dt: number) { this.t += dt; }
  abstract board(): string; abstract part(): number;
  protected note(k: Note['k'], text?: string) { this.notes.push({ k, text }); }
  /** Ширина плеч: общая мера для любого роста и расстояния */
  protected scale(p: P[]) { const w = Math.max(dist2(p[LS], p[RS]), torso(p) * .62); return this.sw = this.sw ? this.sw + (w - this.sw) * .05 : w; }
}

/** Шаги на месте: колени или стопы поднимаются по очереди */
export class Steps {
  n = 0; rate = 0; lift = 0; private side = 0; private at = 0; private base = 0; private amp = .12;
  feed(f: Frame) {
    const p = f.p, T = torso(p), feet = seen(f, [LA, RA], .35), d = ((feet ? p[RA].y - p[LA].y : 0) * .6 + (p[RK].y - p[LK].y) * (feet ? .4 : 1.2)) / T;
    this.base += (d - this.base) * .02; const v = d - this.base; this.amp = Math.max(Math.abs(v), this.amp * .985, .06); const th = clamp(this.amp * .3, .035, .12); let step = false;
    if (Math.abs(v) > th && Math.sign(v) !== this.side) {
      const gap = f.t - this.at; if (this.side && gap < 110) return false;
      if (this.side && gap < 900) { this.rate += (1000 / gap - this.rate) * (this.n < 4 ? .6 : .34); step = true; } this.lift = this.amp; this.side = Math.sign(v); this.at = f.t; this.n++;
    } else if (f.t - this.at > 420) this.rate *= .86;
    return step;
  }
}
/** Прыжок: всё тело разом идёт вверх. При беге на месте тело качается слабее */
export class Jump {
  n = 0; at = -9e9; air = false; /** Высота над полом в долях туловища */ h = 0; private base = 0; private last = 0; private need: number;
  constructor(need = .13) { this.need = need; }
  feed(f: Frame) {
    const p = f.p, y = (mid(p[LS], p[RS]).y * .5 + mid(p[LH], p[RH]).y * .5), T = torso(p); if (!this.base) { this.base = y; this.last = f.t; }
    const dt = Math.max(1, f.t - this.last); this.last = f.t; this.base += (y - this.base) * (y > this.base ? .12 : Math.min(1, dt / 1400));
    const up = (this.base - y) / T; this.h = clamp(up, 0, .6); if (!this.air && up > this.need) { this.air = true; this.at = f.t; this.n++; return true; }
    if (this.air && up < this.need * .5) this.air = false; return false;
  }
}

export interface Racer { x: number; v: number; time: number }
abstract class Race extends Base {
  x = 0; v = 0; rivals: Racer[]; readonly len: number; private limit: number;
  constructor(len: number, goals: number[], rnd?: () => number) { super(rnd); this.len = len; this.rivals = goals.map(g => ({ x: 0, v: 0, time: g })); this.limit = goals[2] * 2.2; }
  protected abstract speed(): number;
  tick(dt: number) {
    super.tick(dt); this.v += (this.speed() - this.v) * Math.min(1, dt * 2.6); this.x += this.v * dt;
    for (const r of this.rivals) { const T = r.time, a = 1.2, V = this.len / (T - a / 2); r.v = V * Math.min(1, this.t / a); r.x = this.t < a ? V * this.t * this.t / a / 2 : V * (this.t - a / 2); }
    if (this.x >= this.len || this.t > this.limit) { this.done = true; this.score = Math.round((this.x >= this.len ? this.t : this.t + (this.len - this.x)) * 100) / 100; }
  }
  place() { return 1 + this.rivals.filter(r => r.x > this.x).length; }
  board() { return this.t.toFixed(1).replace('.', ','); } part() { return clamp(this.x / this.len, 0, 1); }
}
export class Sprint extends Race {
  steps = new Steps(); jump = new Jump(.15); bars: { x: number; hit: boolean; past: boolean }[] = []; stun = 0; air = 0; private mile = 0;
  constructor(goals: number[], hurdles: boolean, rnd?: () => number) { super(100, goals, rnd); if (hurdles) for (let i = 0; i < 7; i++) this.bars.push({ x: 17 + i * 11.5, hit: false, past: false }); }
  need(f: Frame) { return full(f); }
  feed(f: Frame) { if (this.steps.feed(f)) this.note('step'); if (this.bars.length && this.jump.feed(f)) this.air = .75; }
  protected speed() { return this.stun > 0 ? 1.5 : this.steps.rate * (1.75 + clamp(this.steps.lift, 0, .5) * 1.1); }
  tick(dt: number) {
    this.stun = Math.max(0, this.stun - dt); this.air = Math.max(0, this.air - dt); if (this.air > .2) this.v = Math.max(this.v, 5); super.tick(dt);
    for (const b of this.bars) if (!b.past && this.x >= b.x) { b.past = true; if (this.air > 0) this.note('best', 'Чисто!'); else { b.hit = true; this.stun = .55; this.v *= .4; this.note('bad', 'Задел барьер'); } }
    if (!this.bars.length && this.x > (this.mile + 1) * 25 && ++this.mile < 4) this.note('good', `${this.mile * 25} метров`);
  }
}
/** Кроль: рука поднялась над головой и прошла вниз */
export class Swim extends Race {
  phase = 0; rate = 0; n = 0; private up = [false, false]; private at = 0; private last = -1;
  constructor(goals: number[], rnd?: () => number) { super(50, goals, rnd); }
  feed(f: Frame) {
    const p = f.p, s = this.scale(p);
    for (const h of [0, 1]) {
      const y = (p[h ? RS : LS].y - p[h ? RW : LW].y) / s;
      if (y > .75) this.up[h] = true;
      else if (y < -.35 && this.up[h]) { this.up[h] = false; const gap = f.t - this.at, k = h === this.last ? .5 : 1; this.last = h; this.at = f.t; this.n++; this.phase = h; if (gap > 90) this.rate += (Math.min(5, 1000 / Math.min(gap, 2500)) * k - this.rate) * (this.n < 3 ? .8 : .4); this.note('step'); }
    }
    if (f.t - this.at > 1100) this.rate *= .95;
  }
  protected speed() { return this.rate * .98; }
}
/** Слалом: голова влево и вправо — поворот, присел — быстрее */
export class Ski extends Base {
  x = 0; z = 0; v = 7; tuck = 0; lean = 0; gates: { z: number; x: number; state: 0 | 1 | 2 }[] = []; readonly len = 250; private bx = 0; private by = 0; private n = 0; private fine = 0;
  constructor(rnd?: () => number) { super(rnd); let s = 1; for (let i = 0; i < 20; i++) { this.gates.push({ z: 20 + i * 11.4, x: s * (1 + this.rnd() * 1), state: 0 }); s = this.rnd() < .82 ? -s : s; } }
  feed(f: Frame) { const p = f.p, s = this.scale(p), q = p[NOSE]; if (!this.n++) { this.bx = q.x; this.by = q.y; } const k = this.n < 12 ? .3 : .004; this.bx += (q.x - this.bx) * k; this.by += (q.y - this.by) * (q.y < this.by ? .1 : this.n < 12 ? .3 : .002); this.lean = clamp(-(q.x - this.bx) / s, -1.2, 1.2); this.tuck = clamp((q.y - this.by) / s / .8, 0, 1); }
  tick(dt: number) {
    super.tick(dt); this.v += (8.2 + this.tuck * 5 - this.v) * dt * 1.6; this.z += this.v * dt; this.x += (clamp(this.lean * 3.6, -2.8, 2.8) - this.x) * Math.min(1, dt * 5);
    for (const g of this.gates) if (!g.state && this.z >= g.z) { const ok = Math.abs(this.x - g.x) < 1.05; g.state = ok ? 1 : 2; if (ok) this.note('good'); else { this.fine += 1.5; this.v *= .7; this.note('bad', '+1,5 секунды'); } }
    if (this.z >= this.len) { this.done = true; this.score = Math.round((this.t + this.fine) * 100) / 100; }
  }
  board() { return (this.t + this.fine).toFixed(1).replace('.', ','); } part() { return clamp(this.z / this.len, 0, 1); }
}
/** Теннис: мяч летит к левой или правой руке, важен момент взмаха */
export class Tennis extends Base {
  ball: { side: 1 | -1; t: number; fly: number; hit: 0 | 1 | 2 | 3 } | null = null; n = 0; readonly total = 20; swing = 0; hand = 1; private wait = 1.2; private tier: number; private hist: { t: number; x: number; y: number }[][] = [[], []]; private last = -9;
  constructor(tier: number, rnd?: () => number) { super(rnd); this.tier = tier; }
  feed(f: Frame) {
    const p = f.p, s = this.scale(p), c = mid(p[LS], p[RS]);
    for (const h of [0, 1]) {
      const w = p[h ? RW : LW], H = this.hist[h]; H.push({ t: f.t, x: -(w.x - c.x) / s, y: (w.y - c.y) / s }); while (H[0].t < f.t - 260) H.shift(); const a = H[0], b = H[H.length - 1], go = Math.hypot(b.x - a.x, (b.y - a.y) * .7);
      if (go > .75 && Math.abs(b.x - a.x) > .4 && this.t - this.last > .42) { this.last = this.t; this.hand = h; this.stroke(H.some(q => q.x > .55) ? 1 : 0, H.some(q => q.x < -.55) ? 1 : 0); }
    }
  }
  private stroke(right: number, left: number) {
    this.swing = this.t; const b = this.ball; if (!b || b.hit) return; const off = b.t - b.fly, side = b.side > 0 ? right : left; if (off < -.42) return;
    if (!side) return; const k = Math.abs(off - .04); b.hit = k < .15 ? 3 : 2; this.score += b.hit === 3 ? 2 : 1; this.note(b.hit === 3 ? 'best' : 'good', b.hit === 3 ? 'Точно! +2' : 'Есть +1');
  }
  tick(dt: number) {
    super.tick(dt); const b = this.ball;
    if (b) { b.t += dt; if (!b.hit && b.t > b.fly + .34) { b.hit = 1; this.note('bad', 'Мимо'); } if (b.t > b.fly + (b.hit > 1 ? .8 : .5)) { this.ball = null; this.wait = .25; if (this.n >= this.total) this.done = true; } }
    else if ((this.wait -= dt) <= 0) { this.n++; this.ball = { side: this.rnd() < .5 ? 1 : -1, t: 0, fly: Math.max(.8, 1.45 - this.tier * .09 - this.n * .015), hit: 0 }; }
  }
  board() { return String(this.score); } part() { return this.n / this.total; }
}
/** Вратарь: успей рукой, ногой или корпусом туда, куда летит мяч */
export class Keeper extends Base {
  ball: { x: number; y: number; t: number; fly: number; state: 0 | 1 | 2 } | null = null; n = 0; readonly total = 15; hands: [number, number][] = [[-.4, 0], [.4, 0]]; body = 0; private wait = 1.2; private tier: number; private bx = 0; private by = 0; private f0 = 0; private near = 9;
  constructor(tier: number, rnd?: () => number) { super(rnd); this.tier = tier; }
  feed(f: Frame) {
    const p = f.p, s = this.scale(p), c = mid(p[LS], p[RS]); if (!this.f0++) { this.bx = c.x; this.by = c.y; } const k = this.f0 < 15 ? .3 : .004; this.bx += (c.x - this.bx) * k; this.by += (c.y - this.by) * k;
    const at = (q: P): [number, number] => [-(q.x - this.bx) / s, (this.by - q.y) / s]; this.hands = [at(p[LW]), at(p[RW])]; this.body = at(c)[0];
    const b = this.ball; if (!b || b.state || b.t < b.fly - .22) return;
    const parts: [number, number, number][] = [[...at(p[LW]), .62], [...at(p[RW]), .62], [...at(p[NOSE]), .45], [...at(c), .55], [...at(mid(p[LH], p[RH])), .5]]; if (p[LK].v > .4) parts.push([...at(p[LK]), .4], [...at(p[RK]), .4]);
    for (const [x, y, r] of parts) this.near = Math.min(this.near, Math.hypot(x - b.x, y - b.y) / r);
  }
  tick(dt: number) {
    super.tick(dt); const b = this.ball;
    if (b) { b.t += dt; if (!b.state && b.t > b.fly + .1) { const ok = this.near < 1; b.state = ok ? 1 : 2; if (ok) { this.score++; this.note('best', 'Отбил!'); } else this.note('bad', 'Гол'); } if (b.t > b.fly + .9) { this.ball = null; this.wait = .5; if (this.n >= this.total) this.done = true; } }
    else if ((this.wait -= dt) <= 0) { this.n++; this.near = 9; const a = this.rnd() * 6.283, w = this.rnd() < .5 ? -1 : 1; this.ball = { x: w * (.35 + this.rnd() * 1.15), y: Math.sin(a) * .75 + .15, t: 0, fly: Math.max(.75, 1.4 - this.tier * .1 - this.n * .012), state: 0 }; }
  }
  board() { return `${this.score}`; } part() { return this.n / this.total; }
}
/** Баскетбол: бросок обеими руками вверх, когда метка в центре */
export class Basket extends Base {
  readonly limit = 45; mark = 0; ball: { t: number; q: 0 | 2 | 3 } | null = null; shots = 0; ready = false; run = 0; private period: number;
  constructor(tier: number, rnd?: () => number) { super(rnd); this.period = Math.max(1.25, 1.9 - tier * .12); }
  feed(f: Frame) {
    const p = f.p, s = this.scale(p), y = [(p[LS].y - p[LW].y) / s, (p[RS].y - p[RW].y) / s], hi = Math.min(...y), lo = Math.max(...y); if (lo < .35) this.ready = true;
    if (this.ready && hi > .7 && !this.ball) { this.ready = false; this.shots++; const k = Math.abs(this.mark), q = k < .2 ? 3 : k < .5 ? 2 : 0; this.ball = { t: 0, q }; }
  }
  tick(dt: number) {
    super.tick(dt); this.mark = Math.sin(this.t / this.period * 6.283); const b = this.ball;
    if (b) { const was = b.t; b.t += dt; if (was < .75 && b.t >= .75) { this.score += b.q; this.run = b.q ? this.run + 1 : 0; this.note(b.q === 3 ? 'best' : b.q ? 'good' : 'bad', b.q === 3 ? 'Чисто! +3' : b.q ? 'Попал +2' : 'Мимо'); } if (b.t > 1.05) this.ball = null; }
    if (this.t > this.limit && !this.ball) this.done = true;
  }
  board() { return String(this.score); } part() { return clamp(this.t / this.limit, 0, 1); }
}
export class Rope extends Base {
  readonly limit = 40; jump = new Jump(.05); last = -9; rate = 0;
  need(f: Frame) { return full(f); }
  feed(f: Frame) { if (this.jump.feed(f)) { this.score++; const gap = this.t - this.last; if (gap < 1.4) this.rate += (1 / Math.max(.15, gap) - this.rate) * .3; this.last = this.t; this.note('step'); if (this.score % 20 === 0) this.note('best', `${this.score}!`); } }
  tick(dt: number) { super.tick(dt); if (this.t - this.last > 1) this.rate *= .97; if (this.t >= this.limit) this.done = true; }
  board() { return String(this.score); } part() { return clamp(this.t / this.limit, 0, 1); }
}
/** Штанга: подсел, встал, поднял над головой и удержал */
export class Lift extends Base {
  kg = 40; stage: 0 | 1 | 2 | 3 = 0; hold = 0; fails = 0; left = 14; bar = 0; knee = 180; private pause = 0;
  need(f: Frame) { return full(f); }
  get depth() { return Math.max(105, 122 - (this.kg - 40) / 10 * 1.5); } get keep() { return Math.min(2, 1 + (this.kg - 40) / 10 * .08); }
  feed(f: Frame) {
    const p = f.p, w = f.w, k = this.knee = (angle(w[LH], w[LK], w[LA]) + angle(w[RH], w[RK], w[RA])) / 2, s = this.scale(p), hi = Math.min((p[LS].y - p[LW].y) / s, (p[RS].y - p[RW].y) / s); if (this.pause > 0) return;
    if (this.stage === 0 && k < this.depth) { this.stage = 1; this.note('go'); } else if (this.stage === 1 && k > 155) { this.stage = 2; this.note('go'); } this.up = this.stage === 2 && hi > .8;
  }
  private up = false;
  tick(dt: number) {
    super.tick(dt); this.bar += ((this.pause > 0 && this.stage === 3 ? 1 : [0, .25, this.up ? 1 : .55, 1][this.stage]) - this.bar) * Math.min(1, dt * 9);
    if (this.pause > 0) { this.pause -= dt; if (this.pause <= 0) { this.stage = 0; this.hold = 0; this.up = false; if (this.fails >= 3 || this.score >= 160) this.done = true; } return; }
    this.left -= dt; if (this.up) { this.hold += dt; if (this.hold >= this.keep) { this.score = this.kg; this.kg += 10; this.stage = 3; this.pause = 1.1; this.left = Math.max(5.5, 14 - (this.kg - 40) / 10 * .85); this.note('best', `${this.score} кг!`); return; } } else this.hold = Math.max(0, this.hold - dt * 1.5);
    if (this.left <= 0) { this.fails++; this.left = Math.max(5.5, 14 - (this.kg - 40) / 10 * .85); this.pause = .8; this.stage = 0; this.note('bad', this.fails < 3 ? 'Не успел' : 'Третья ошибка'); }
  }
  board() { return `${this.kg} кг`; } part() { return clamp(this.hold / this.keep, 0, 1); }
}

/** Уровни турнира: золото открывает следующий */
export const TIERS = ['Двор', 'Город', 'Страна', 'Европа', 'Мир'];
export const RIVAL = ['Громов', 'Ветров', 'Соколов'];
const G = (a: number[], s: number, b: number): [number, number, number][] => a.map(g => [g, +(g + s).toFixed(1), +(g + b).toFixed(1)]);
export const SPORTS: Sport[] = [
  { id: 'sprint', name: 'Спринт 100 м', icon: 'zap', line: 'Беги на месте', how: ['Беги на месте, поднимай колени', 'Чем чаще шаг, тем быстрее бежишь'], low: true, unit: 'с', goals: G([19, 17, 15.2, 13.8, 12.6], 1.2, 2.8), make(t, r) { return new Sprint(this.goals[t], false, r); } },
  { id: 'hurdles', name: 'Барьеры', icon: 'up', line: 'Беги и прыгай', how: ['Беги на месте', 'Прыгай, когда барьер рядом'], low: true, unit: 'с', goals: G([22, 20, 18, 16.4, 15], 1.4, 3.2), make(t, r) { return new Sprint(this.goals[t], true, r); } },
  { id: 'swim', name: 'Плавание 50 м', icon: 'waves', line: 'Греби руками', how: ['Гребки кролем: рука вверх над головой и вниз', 'Руки по очереди, широкие круги'], low: true, unit: 'с', goals: G([38, 34, 30, 27, 24.5], 2.2, 5), make(t, r) { return new Swim(this.goals[t], r); } },
  { id: 'ski', name: 'Слалом', icon: 'mountain', line: 'Наклоняйся в ворота', how: ['Наклоняйся влево и вправо, чтобы попасть в ворота', 'Присядь, чтобы ехать быстрее'], low: true, unit: 'с', goals: G([33, 30, 27.5, 25.5, 24], 1.6, 4), make(_t, r) { return new Ski(r); } },
  { id: 'tennis', name: 'Теннис', icon: 'tennis', line: 'Отбивай взмахом', how: ['Взмахни рукой в ту сторону, куда летит мяч', 'Бей, когда круг сожмётся'], low: false, unit: 'очк.', goals: G([18, 22, 26, 30, 34], -4, -8), make(t, r) { return new Tennis(t, r); } },
  { id: 'keeper', name: 'Вратарь', icon: 'hand', line: 'Лови мячи', how: ['Дотянись руками туда, куда летит мяч', 'Можно шагать в сторону и приседать'], low: false, unit: 'сейвов', goals: G([8, 9, 10, 12, 14], -2, -4), make(t, r) { return new Keeper(t, r); } },
  { id: 'basket', name: 'Баскетбол', icon: 'ball', line: 'Бросай по кольцу', how: ['Руки у груди, потом резко вверх над головой', 'Бросай, когда метка в центре шкалы'], low: false, unit: 'очк.', goals: G([16, 22, 28, 34, 40], -5, -10), make(t, r) { return new Basket(t, r); } },
  { id: 'rope', name: 'Скакалка', icon: 'timer', line: '40 секунд прыжков', how: ['Прыгай невысоко и часто', 'Считаю каждый прыжок'], low: false, unit: 'прыжков', goals: G([45, 58, 70, 82, 95], -10, -20), make(_t, r) { return new Rope(r); } },
  { id: 'lift', name: 'Штанга', icon: 'dumbbell', line: 'Подсед и толчок', how: ['Присядь, встань и подними руки над головой', 'Держи, пока круг не заполнится. Вес воображаемый'], low: false, unit: 'кг', goals: G([70, 90, 110, 130, 150], -20, -30), make(_t, r) { return new Lift(r); } },
];
export const sportOf = (id: SportId) => SPORTS.find(s => s.id === id)!;
/** 0 — золото, 1 — серебро, 2 — бронза, 3 — без медали */
export const medal = (s: Sport, tier: number, score: number): 0 | 1 | 2 | 3 => { const i = s.goals[tier].findIndex(g => s.low ? score <= g : score >= g); return (i < 0 ? 3 : i) as 0 | 1 | 2 | 3; };
export const better = (s: Sport, a: number, b: number) => s.low ? a < b : a > b;
export const show = (s: Sport, v: number) => `${s.low ? v.toFixed(2).replace('.', ',') : v} ${s.unit}`;

export const STAND = figure('jack', 0);
/** Как двигаться: поза для подсказки и для тестов. t — секунды, k — темп в движениях за секунду */
export function motion(id: SportId, t: number, k = 1, stand: P[] = STAND): P[] {
  const w = stand.map(q => ({ ...q })), ph = t * k * Math.PI, set = (i: number, x: number, y: number, z = -.1) => { w[i] = { x, y, z, v: 1 }; }, S = w[LS].y, up = (d: number) => w.forEach((q, i) => { w[i] = { ...q, y: q.y - d }; });
  const arm = (s: number, x: number, y: number, z = -.1) => { const m = s ? -1 : 1; set(LW + s, m * x, S + y, z); set(LW - 2 + s, m * (.2 + (x - .2) * .5 + .05), S + y / 2 + .06, z / 2); };
  const run = () => { for (const s of [0, 1]) { const a = Math.max(0, Math.sin(ph + s * Math.PI)); w[LK + s] = { ...w[LK + s], y: w[LK + s].y - a * .22, z: -a * .25 }; w[LA + s] = { ...w[LA + s], y: w[LA + s].y - a * .28, z: a * .1 }; arm(s, .22, .28 - a * .22, -.15 - a * .1); } up(Math.abs(Math.sin(ph)) * .03); };
  if (id === 'sprint') run();
  else if (id === 'hurdles') { const c = t % 1.6; run(); if (c < .45) { up(Math.sin(c / .45 * Math.PI) * .24); } }
  else if (id === 'swim') for (const s of [0, 1]) { const a = ph + s * Math.PI; arm(s, .24, -Math.cos(a) * .5, -.12 - Math.max(0, Math.sin(a)) * .25); }
  else if (id === 'ski') { const l = Math.sin(ph) * .26; for (const i of [NOSE, LS, RS, LS + 2, RS + 2, LW, RW]) w[i] = { ...w[i], x: w[i].x - l * (i === NOSE ? 1.25 : 1), y: w[i].y + .06 }; for (const s of [0, 1]) { w[LW + s] = { ...w[LS + s], x: w[LS + s].x + (s ? -.12 : .12), y: S + .34, z: -.3 }; } }
  else if (id === 'tennis') { const c = t * k % 1, a = c < .3 ? c / .3 : 1 - (c - .3) / .7; arm(1, .62 - a * .95, .12 - a * .2, -.15 - a * .2); arm(0, .16, .2, -.2); }
  else if (id === 'keeper') { const a = Math.sin(ph), r = a > 0; for (const s of [0, 1]) arm(s, .2 + ((s === 0) === r ? .45 : .02) * Math.abs(a), -.05 - .3 * Math.abs(a), -.2); }
  else if (id === 'basket') { const c = t * k % 1, a = c < .55 ? 0 : c < .7 ? (c - .55) / .15 : c < .85 ? 1 : 1 - (c - .85) / .15; for (const s of [0, 1]) arm(s, .1, .08 - a * .62, -.2); }
  else if (id === 'rope') { up(Math.max(0, Math.sin(ph * 2)) * .07); for (const s of [0, 1]) arm(s, .34, .38, -.05); }
  else if (id === 'lift') { const c = t * k % 1, q = c < .3 ? Math.sin(c / .3 * Math.PI / 2) : c < .45 ? 1 - (c - .3) / .15 : 0, a = c < .5 ? 0 : c < .58 ? (c - .5) / .08 : c < .94 ? 1 : 1 - (c - .94) / .06, d = q * .36; for (const i of [NOSE, LS, RS, LH, RH]) w[i] = { ...w[i], y: w[i].y + d * (i === LH || i === RH ? 1 : 1), z: w[i].z + (i === LH || i === RH ? q * .22 : -q * .02) }; for (const s of [0, 1]) { w[LK + s] = { ...w[LK + s], y: w[LK + s].y + q * .08, z: -q * .34 }; const m = s ? -1 : 1; set(LW + s, m * .26, S + d + .02 - a * .58, -.15); set(LW - 2 + s, m * .28, S + d + .16 - a * .4, -.12); } }
  return w;
}
