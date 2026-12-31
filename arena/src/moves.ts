import { LA, LE, LH, LK, LS, LW, NOSE, RA, RE, RH, RK, RS, RW, angle, clamp, dist2, mid, seen, side, tilt, type Frame, type P } from './body.ts';

export type MoveId = 'box' | 'squat' | 'jack' | 'push' | 'plank';
/** Данные скана: под них подстраивается глубина и размах */
export interface Scan { squat: number; armL: number; armR: number; at: string }
export type Ev = { kind: 'rep'; score: number; cue?: Cue; x?: number; y?: number } | { kind: 'cue'; cue: Cue } | { kind: 'miss' };
export type Cue = keyof typeof CUES;
/** Короткая команда голосом и пояснение для итогов */
export const CUES = {
  deeper: ['Ниже', 'Опускайся ниже, насколько можешь без боли'],
  chest: ['Грудь выше', 'Держи грудь выше, не заваливайся вперёд'],
  knees: ['Колени наружу', 'Направляй колени в стороны носков, не своди внутрь'],
  slow: ['Медленнее', 'Делай плавно: быстрые повторы ломают технику'],
  up: ['Выпрямись до конца', 'Заканчивай повтор полностью, встав прямо'],
  hands: ['Руки выше', 'Поднимай руки до конца над головой'],
  wide: ['Ноги шире', 'Прыгай ногами шире плеч'],
  hipsUp: ['Подними таз', 'Не проваливай поясницу, напряги пресс'],
  hipsDown: ['Опусти таз', 'Тело должно быть прямой линией от плеч до пяток'],
  reach: ['Дотягивайся', 'Веди удар до цели, почти выпрямляя руку'],
  guard: ['Держи защиту', 'Пока одна рука бьёт, вторая у подбородка'],
  kneesUp: ['Колени выше', 'Поднимай колени почти до уровня пояса'],
  bendMore: ['Наклон глубже', 'Тянись рукой вниз по ноге, таз на месте'],
  steady: ['Держи корпус', 'Смотри в одну точку, напряги пресс и ягодицы'],
  back: ['Спину ровно', 'Держи корпус вертикально, шагай шире'],
  duck: ['Приседай под удар', 'Уходи вниз ногами, а не наклоном спины'],
} as const;

export interface Move {
  /** 0–1: насколько выполнен текущий повтор, для шкалы */
  gauge: number;
  /** Чего не видно камере; пусто — всё в кадре */
  need(f: Frame): string;
  update(f: Frame): Ev[];
}
export const LEGS = 'Отойди назад: не видно ног', BODY = 'Встань так, чтобы тебя было видно', LINE = 'Поставь телефон сбоку, чтобы было видно всё тело';
export const upright = (f: Frame) => tilt(mid(f.w[LS], f.w[RS]), mid(f.w[LH], f.w[RH]));

class Squat implements Move {
  gauge = 0; private low = 180; private t0 = 0; private down = false; private lean = 0; private knee = 9;
  private goal: number;
  constructor(scan?: Scan) { this.goal = scan ? clamp(scan.squat + 12, 85, 125) : 105; }
  need(f: Frame) { return !seen(f, [LS, RS, LH, RH]) ? BODY : !seen(f, [LK, RK, LA, RA], .4) ? LEGS : ''; }
  update(f: Frame): Ev[] {
    const w = f.w, k = (angle(w[LH], w[LK], w[LA]) + angle(w[RH], w[RK], w[RA])) / 2;
    this.gauge = clamp((165 - k) / (165 - this.goal), 0, 1);
    if (upright(f) > 70) return [];
    if (!this.down) { if (k < 145) { this.down = true; this.low = k; this.t0 = f.t; this.lean = 0; this.knee = 9; } return []; }
    if (k < this.low) this.low = k;
    if (k < this.goal + 25) {
      this.lean = Math.max(this.lean, upright(f));
      const feet = Math.abs(w[LA].x - w[RA].x);
      // Колени оцениваем только спереди: сбоку ширина стоп не видна
      if (feet > .15) this.knee = Math.min(this.knee, Math.abs(w[LK].x - w[RK].x) / feet);
    }
    if (k < 157) return [];
    this.down = false;
    if (this.low > this.goal + 22) return this.low < 138 ? [{ kind: 'cue', cue: 'deeper' }] : [];
    let score = 100, cue: Cue | undefined;
    const hit = (n: number, c: Cue) => { score -= n; cue ??= c; };
    if (this.low > this.goal + 4) hit(clamp((this.low - this.goal) * 1.8, 10, 40), 'deeper');
    if (this.knee < .72) hit(25, 'knees');
    if (this.lean > 52) hit(25, 'chest');
    if (f.t - this.t0 < 650) hit(20, 'slow');
    return [{ kind: 'rep', score: clamp(score, 30, 100), cue }];
  }
}

class Jack implements Move {
  gauge = 0; private open = false; private best = 0; private feet = 0; private t0 = 0;
  private reach: number;
  constructor(scan?: Scan) { this.reach = scan ? clamp(Math.min(scan.armL, scan.armR) - 15, 110, 160) : 145; }
  need(f: Frame) { return !seen(f, [LS, RS, LW, RW], .4) ? BODY : !seen(f, [LA, RA], .4) ? LEGS : ''; }
  update(f: Frame): Ev[] {
    const w = f.w, arm = Math.min(angle(w[LH], w[LS], w[LW]), angle(w[RH], w[RS], w[RW])), sw = Math.max(.2, Math.abs(w[LS].x - w[RS].x)), feet = Math.abs(w[LA].x - w[RA].x) / sw;
    this.gauge = clamp((arm - 30) / (this.reach - 30), 0, 1);
    if (!this.open) { if (arm > 85 && feet > 1.05) { this.open = true; this.best = arm; this.feet = feet; this.t0 = f.t; } return []; }
    this.best = Math.max(this.best, arm); this.feet = Math.max(this.feet, feet);
    if (arm > 55) return [];
    this.open = false;
    let score = 100, cue: Cue | undefined;
    if (this.best < this.reach) { score -= clamp((this.reach - this.best) * 1.2, 10, 40); cue = 'hands'; }
    if (this.feet < 1.35) { score -= 20; cue ??= 'wide'; }
    return f.t - this.t0 < 120 ? [] : [{ kind: 'rep', score: Math.max(30, score), cue }];
  }
}

/** Прямая ли линия плечи — таз — стопы. Плюс: таз высоко, минус: провис */
const bend = (f: Frame) => {
  const s = side(f), a = f.w[LS + s], h = f.w[LH + s], b = f.w[LA + s], off = 180 - angle(a, h, b);
  const k = Math.hypot(h.x - a.x, h.z - a.z) / (Math.hypot(b.x - a.x, b.z - a.z) || 1);
  return h.y < a.y + (b.y - a.y) * k ? off : -off;
};
export const lying = (f: Frame) => upright(f) > 48;
export const needLine = (f: Frame) => { const s = side(f); return seen(f, [LS + s, LH + s, LA + s], .4) ? '' : LINE; };

class Push implements Move {
  gauge = 0; private down = false; private low = 180; private worst = 0; private t0 = 0;
  need(f: Frame) { return needLine(f) || (seen(f, [LE + side(f), LW + side(f)], .35) ? '' : LINE); }
  update(f: Frame): Ev[] {
    if (!lying(f)) { this.down = false; this.gauge = 0; return []; }
    const s = side(f), e = angle(f.w[LS + s], f.w[LE + s], f.w[LW + s]), b = bend(f);
    this.gauge = clamp((155 - e) / 60, 0, 1);
    if (!this.down) { if (e < 135) { this.down = true; this.low = e; this.worst = 0; this.t0 = f.t; } return []; }
    this.low = Math.min(this.low, e); if (Math.abs(b) > Math.abs(this.worst)) this.worst = b;
    if (e < 148) return [];
    this.down = false;
    if (this.low > 122) return [{ kind: 'cue', cue: 'deeper' }];
    let score = 100, cue: Cue | undefined;
    if (Math.abs(this.worst) > 24) { score -= 30; cue = this.worst < 0 ? 'hipsUp' : 'hipsDown'; }
    if (this.low > 102) { score -= 20; cue ??= 'deeper'; }
    if (f.t - this.t0 < 500) { score -= 15; cue ??= 'slow'; }
    return [{ kind: 'rep', score, cue }];
  }
}

class Plank implements Move {
  gauge = 0; private acc = 0; private last = 0; private said = 0;
  need(f: Frame) { return needLine(f); }
  update(f: Frame): Ev[] {
    const dt = this.last ? Math.min(200, f.t - this.last) : 0; this.last = f.t;
    if (!lying(f)) { this.gauge = 0; return []; }
    const b = bend(f), good = Math.abs(b) < 22;
    this.gauge = clamp(1 - Math.abs(b) / 45, 0, 1);
    if (!good) { if (f.t - this.said > 3500) { this.said = f.t; return [{ kind: 'cue', cue: b < 0 ? 'hipsUp' : 'hipsDown' }]; } return []; }
    this.acc += dt;
    if (this.acc < 1000) return [];
    this.acc -= 1000;
    return [{ kind: 'rep', score: Math.round(clamp(104 - Math.abs(b), 70, 100)) }];
  }
}

export interface Target { x: number; y: number; r: number; hand: 0 | 1; born: number; life: number }
/** Бокс: цели появляются вокруг тебя, синяя — левой рукой, оранжевая — правой; под балку нужно присесть */
export class Box implements Move {
  gauge = 0; target: Target | null = null; bar: { y: number; born: number; life: number } | null = null;
  /** Видимая часть кадра: цели не выходят за край экрана */
  view = { x0: -9, x1: 9, y0: -9 };
  private n = 0; private next = 0; private sw = 0; private head = 0; private hand: 0 | 1 = 0; private low = 0;
  private rnd: () => number; private pace: number;
  constructor(pace = 1, rnd: () => number = Math.random) { this.pace = pace; this.rnd = rnd; }
  need(f: Frame) { return seen(f, [NOSE, LS, RS, LW, RW, LH, RH], .3) ? '' : BODY; }
  update(f: Frame): Ev[] {
    const p = f.p, c = mid(p[LS], p[RS]), hips = mid(p[LH], p[RH]), wide = Math.max(dist2(p[LS], p[RS]), dist2(c, hips) * .62);
    this.sw = this.sw ? this.sw + (wide - this.sw) * .05 : wide;
    if (!this.bar) this.head = this.head ? this.head + (p[NOSE].y - this.head) * (p[NOSE].y < this.head ? .2 : .03) : p[NOSE].y;
    if (!this.next) this.next = f.t + 500;
    if (this.bar) {
      this.low = Math.max(this.low, p[NOSE].y);
      const k = (f.t - this.bar.born) / this.bar.life;
      this.gauge = clamp((this.low - this.head) / (this.bar.y - this.head), 0, 1);
      if (k < 1) return [];
      const ok = p[NOSE].y > this.bar.y || this.low > this.bar.y;
      this.bar = null; this.next = f.t + 500;
      return ok ? [{ kind: 'rep', score: 100, x: p[NOSE].x, y: p[NOSE].y }] : [{ kind: 'miss' }, { kind: 'cue', cue: 'duck' }];
    }
    const t = this.target;
    if (!t) {
      if (f.t < this.next) return [];
      if (++this.n % 8 === 0) { this.low = 0; this.bar = { y: this.head + this.sw * .6, born: f.t, life: 1900 / this.pace }; return []; }
      this.hand = this.rnd() < .75 ? (1 - this.hand) as 0 | 1 : this.hand;
      const own = p[this.hand ? RS : LS].x >= c.x ? 1 : -1, kind = this.rnd();
      const [dx, dy] = kind < .5 ? [1.35, -.35] : kind < .75 ? [1.5, .15] : [.75, -1.35];
      const r = this.sw * .42, v = this.view;
      this.target = { x: clamp(c.x + own * dx * this.sw, v.x0 + r, Math.max(v.x0 + r, v.x1 - r)), y: Math.max(c.y + dy * this.sw, v.y0 + r), r, hand: this.hand, born: f.t, life: 2300 / this.pace };
      return [];
    }
    this.gauge = clamp(1 - (f.t - t.born) / t.life, 0, 1);
    const [W, E, S, O] = t.hand ? [RW, RE, RS, LW] : [LW, LE, LS, RW];
    // Кулак чуть дальше запястья
    const fist: P = { ...p[W], x: p[W].x + (p[W].x - p[E].x) * .3, y: p[W].y + (p[W].y - p[E].y) * .3 };
    if (Math.min(dist2(fist, t), dist2(p[W], t)) < t.r && f.t - t.born > 120) {
      this.target = null; this.next = f.t + 260 / this.pace;
      let score = 100, cue: Cue | undefined;
      if (p[O].y > mid(p[LS], p[LH]).y) { score -= 25; cue = 'guard'; }
      if (angle(f.w[S], f.w[E], f.w[W]) < 100) { score -= 15; cue ??= 'reach'; }
      score -= clamp((f.t - t.born) / t.life * 25 - 8, 0, 15);
      return [{ kind: 'rep', score: Math.round(score), cue, x: t.x, y: t.y }];
    }
    if (f.t - t.born > t.life) { this.target = null; this.next = f.t + 300; return [{ kind: 'miss' }]; }
    return [];
  }
}

export const MOVES: Record<MoveId, { name: string; how: string; dmg: number; unit: [string, string, string]; make: (scan?: Scan, pace?: number) => Move }> = {
  box: { name: 'Бокс', how: 'Бей по целям. Синяя — левой, оранжевая — правой. Под балку приседай', dmg: 10, unit: ['удар', 'удара', 'ударов'], make: (_s, pace) => new Box(pace) },
  squat: { name: 'Присед', how: 'Ноги на ширине плеч. Вниз до полной шкалы, потом встань прямо', dmg: 24, unit: ['присед', 'приседа', 'приседов'], make: s => new Squat(s) },
  jack: { name: 'Прыжки', how: 'Ноги в стороны, руки над головой, потом обратно', dmg: 10, unit: ['прыжок', 'прыжка', 'прыжков'], make: s => new Jack(s) },
  push: { name: 'Отжимания', how: 'Телефон на полу сбоку, в 2–3 метрах. Тело прямое, грудь к полу', dmg: 24, unit: ['отжимание', 'отжимания', 'отжиманий'], make: () => new Push() },
  plank: { name: 'Планка', how: 'Телефон на полу сбоку, в 2–3 метрах. Держи тело прямой линией', dmg: 9, unit: ['секунда', 'секунды', 'секунд'], make: () => new Plank() },
};

/** Скан: руки вверх и самый глубокий удобный присед */
export class Scanner {
  step: 0 | 1 | 2 | 3 = 0; hold = 0; private last = 0; private L = 0; private R = 0; private low = 180;
  need(f: Frame) { return !seen(f, [NOSE, LS, RS, LH, RH], .5) ? BODY : !seen(f, [LK, RK, LA, RA], .4) ? LEGS : ''; }
  update(f: Frame) {
    const w = f.w, dt = this.last ? Math.min(150, f.t - this.last) : 0; this.last = f.t;
    const k = (angle(w[LH], w[LK], w[LA]) + angle(w[RH], w[RK], w[RA])) / 2, l = angle(w[LH], w[LS], w[LW]), r = angle(w[RH], w[RS], w[RW]);
    const add = (ok: boolean, need: number) => { this.hold = clamp(this.hold + (ok ? dt : -dt) / need, 0, 1); if (this.hold < 1) return false; this.hold = 0; this.step++; return true; };
    if (this.step === 0) add(k > 155 && upright(f) < 20, 1500);
    else if (this.step === 1) { if (l > 90 && r > 90) { this.L = Math.max(this.L, l); this.R = Math.max(this.R, r); } add(l > 110 && r > 110, 1500); }
    else if (this.step === 2) { if (upright(f) < 60) this.low = Math.min(this.low, k); add(k < 140 && k < this.low + 14, 1300); }
  }
  result(at: string): Scan { return { squat: Math.round(this.low), armL: Math.round(this.L), armR: Math.round(this.R), at }; }
}
