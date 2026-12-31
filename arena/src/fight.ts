import { LE, LH, LS, LW, NOSE, RE, RH, RS, RW, clamp, dist2, mid, seen, type Frame } from './body.ts';
import type { Attack } from './fighter.ts';
import type { Cue } from './moves.ts';

export interface Punch { hand: 0 | 1; kind: 'straight' | 'hook'; score: number; cue?: Cue }
interface Arm { low: number; peak: number; armed: boolean; at: number; hist: { t: number; x: number; out: number; z: number; y: number }[] }

/** Читает тело: удары, уклоны, нырок и блок. Порог удара подстраивается под руки игрока */
export class Reader {
  /** Голова относительно стойки, в ширинах плеч: x > 0 — игрок ушёл вправо, y > 0 — присел */
  x = 0; y = 0; block = false; ext: [number, number] = [0, 0]; private sw = 0; private bx = 0; private by = 0; private n = 0;
  private arms: Arm[] = [0, 1].map(() => ({ low: .45, peak: .8, armed: false, at: 0, hist: [] }));
  need(f: Frame) { return seen(f, [NOSE, LS, RS, LW, RW], .3) ? '' : 'Встань так, чтобы было видно голову и руки'; }
  update(f: Frame): Punch[] {
    const p = f.p, w = f.w, c = mid(p[LS], p[RS]), hips = mid(p[LH], p[RH]), wide = Math.max(dist2(p[LS], p[RS]), dist2(c, hips) * .62), out: Punch[] = [];
    this.sw = this.sw ? this.sw + (wide - this.sw) * .04 : wide; const head = p[NOSE];
    if (!this.n++) { this.bx = head.x; this.by = head.y; }
    const x = -(head.x - this.bx) / this.sw, y = (head.y - this.by) / this.sw;
    // Стойка медленно едет за игроком, но не догоняет уклон
    const k = this.n < 15 ? .3 : Math.abs(x) < .25 && y < .2 ? .06 : .008; this.bx += (head.x - this.bx) * k; this.by += (head.y - this.by) * (y < 0 ? .15 : k);
    this.x = x; this.y = y; const up = [LW, RW].map(i => p[i].y < c.y + this.sw * .25 && dist2(p[i], head) < this.sw * 1.05);
    for (const h of [0, 1] as const) {
      const [S, E, W] = h ? [RS, RE, RW] : [LS, LE, LW], a = this.arms[h], len = Math.max(.35, Math.hypot(w[S].x - w[E].x, w[S].y - w[E].y, w[S].z - w[E].z) + Math.hypot(w[E].x - w[W].x, w[E].y - w[W].y, w[E].z - w[W].z));
      const dx = w[W].x - w[S].x, dy = w[W].y - w[S].y, dz = w[W].z - w[S].z, ext = Math.hypot(dx, dz) / len, high = dy < .26 && dy > -.45, sink = () => dy - Math.min(...a.hist.map(q => q.y)) > .09;
      // Направление внутрь: левая бьёт вправо, правая влево
      const own = w[S].x >= (w[LS].x + w[RS].x) / 2 ? 1 : -1, inn = -dx * own;
      // Рука опущена: это не удар, ждём возвращения в стойку
      if (dy > .3) { a.armed = false; a.at = f.t + 250; a.hist = []; this.ext[h] = 0; continue; }
      if (dy < .15) a.low += (ext - a.low) * (ext < a.low ? .35 : .006); a.peak = Math.max(ext, a.peak - .0012, .62, a.low + .32); this.ext[h] = clamp((ext - a.low) / Math.max(.2, a.peak - a.low), 0, 1);
      a.hist.push({ t: f.t, x: inn, out: ext, z: dz, y: dy }); while (a.hist[0].t < f.t - 320) a.hist.shift();
      const span = Math.max(.22, a.peak - a.low), was = Math.min(...a.hist.map(q => q.out)), swing = inn - Math.min(...a.hist.map(q => q.x)), fwd = Math.max(...a.hist.map(q => q.z)) - dz;
      if (!a.armed) { if (f.t - a.at > 230 && ext < a.low + span * .5 && swing < .12) a.armed = true; continue; }
      if (!high || p[W].v < .25 || sink()) continue;
      const straight = ext > a.low + span * .62 && ext - was > span * .32 && (fwd > .12 || Math.max(...a.hist.map(q => q.x)) - inn < .08), hook = swing > .26 && swing > fwd * 1.3 && Math.abs(dy) < .24;
      if (!straight && !hook) continue;
      a.armed = false; a.at = f.t; let score = 100, cue: Cue | undefined; const other = h ? LW : RW;
      if (p[other].y > c.y + this.sw * .55) { score -= 25; cue = 'guard'; }
      if (straight && !hook && ext < a.low + span * .72 && ext < .6) { score -= 15; cue ??= 'reach'; }
      out.push({ hand: h, kind: hook || swing > .16 && swing > fwd * 1.3 ? 'hook' : 'straight', score, cue });
    }
    this.block = up[0] && up[1] && this.ext[0] < .6 && this.ext[1] < .6;
    return out;
  }
}
/** Подъём после нокдауна: три раза поднять руки над головой и опустить */
export class Rise {
  n = 0; private up = false;
  update(f: Frame) { const p = f.p, hi = p[LW].y < p[NOSE].y && p[RW].y < p[NOSE].y, lo = p[LW].y > p[LS].y - .02 && p[RW].y > p[RS].y - .02; if (hi) this.up = true; else if (lo && this.up) { this.up = false; this.n++; } return this.n; }
}

export type Shout = 'dodge' | 'block' | 'hurt' | 'land' | 'guarded' | 'combo' | 'open' | 'warn' | 'down' | 'ko' | 'rise' | 'lost';
export interface Beat { kind: Shout; dmg?: number; attack?: Attack; heavy?: boolean; punch?: Punch }
export interface Rival { hp: number; power: number; speed: number }
const COMBOS: (0 | 1)[][] = [[0, 1], [0, 0, 1], [1, 0], [0, 1, 0], [1, 0, 1], [0, 1, 0, 1]];

/** Правила боя: соперник замахивается, бьёт, потом раскрывается. Время в секундах, без графики — чтобы проверять тестами */
export class Bout {
  me = 100; foe: number; attack: { kind: Attack; t: number; wind: number; heavy: boolean; max: number; duck: number; guard: boolean } | null = null;
  open = 0; call: (0 | 1)[] = []; step = 0; fell = 0; down: { t: number } | null = null; over: 'win' | 'loss' | null = null; streak = 0; best = 0; landed = 0; dodged = 0; blocked = 0; taken = 0;
  private wait = 2.2; private queue = 0; private r: Rival; private rnd: () => number;
  constructor(r: Rival, hp = r.hp, rnd: () => number = Math.random) { this.r = r; this.foe = hp; this.rnd = rnd; }
  /** Начало раунда */
  bell() { this.attack = null; this.open = 0; this.call = []; this.wait = 1.8; this.queue = 0; }
  private expose(sec: number) { this.open = sec; const max = 2 + Math.min(2, Math.floor(this.r.speed * 1.4)), l = COMBOS.filter(c => c.length <= max); this.call = l[Math.floor(this.rnd() * l.length)]; this.step = 0; this.wait = sec + .5 + this.rnd(); this.queue = 0; }
  update(dt: number, me: { x: number; y: number; block: boolean }): Beat[] {
    if (this.over || this.down) { if (this.down) { this.down.t -= dt; if (this.down.t <= 0) { this.down = null; this.over = 'loss'; return [{ kind: 'lost' }]; } } return []; }
    const out: Beat[] = [];
    if (this.open > 0) { this.open -= dt; if (this.open <= 0) { this.open = 0; this.call = []; } }
    const a = this.attack;
    if (a) {
      const before = a.t; a.t += dt;
      if (a.t > a.wind - .3) { a.max = Math.max(a.max, Math.abs(me.x)); a.duck = Math.max(a.duck, me.y); }
      const land = a.wind + .13; if (before < land && a.t >= land) {
        const hook = a.kind.startsWith('hook'), dodge = a.duck > .42 || !hook && a.max > .34;
        this.attack = null;
        if (dodge) { this.dodged++; this.expose(2.5); out.push({ kind: 'dodge', attack: a.kind }); }
        else {
          const raw = (a.heavy ? 22 : hook ? 14 : 10) * this.r.power, ok = me.block && !a.heavy, dmg = Math.round(ok ? raw * .15 : raw);
          this.me = Math.max(0, this.me - dmg); this.taken += dmg; if (ok) this.blocked++; else this.streak = 0;
          out.push({ kind: ok ? 'block' : 'hurt', dmg, attack: a.kind, heavy: a.heavy });
          if (!this.me) { this.fell++; this.queue = 0; if (this.fell > 2) { this.over = 'loss'; out.push({ kind: 'lost' }); } else { this.down = { t: 14 }; out.push({ kind: 'down' }); } return out; }
          if (!this.queue) { if (ok || this.rnd() < .4) { this.expose(ok ? 2.1 : 1.2); out.push({ kind: 'open' }); } else this.wait = .9; } else this.wait = .34;
        }
      }
    } else if (!this.open || this.wait > 0) this.wait -= dt;
    if (!this.attack && !this.open && this.wait <= 0) {
      if (!this.queue) this.queue = 1 + Math.floor(this.rnd() * Math.min(3, .8 + this.r.speed * 1.3));
      this.queue--; const u = this.rnd(), heavy = this.r.speed > .85 && !this.queue && this.rnd() < .18, hook = heavy || u > .62, side = this.rnd() < .5 ? 'L' : 'R';
      this.attack = { kind: `${hook ? 'hook' : 'jab'}${side}` as Attack, t: 0, wind: (heavy ? 1.15 : hook ? .95 : .8) / this.r.speed, heavy, max: 0, duck: 0, guard: false };
      out.push({ kind: 'warn', attack: this.attack.kind, heavy });
    }
    return out;
  }
  punch(p: Punch): Beat[] {
    if (this.over || this.down) return [];
    const out: Beat[] = [], open = this.open > 0; this.landed++;
    if (!open) this.streak = 0; else { this.streak++; this.best = Math.max(this.best, this.streak); }
    let dmg = (open ? p.kind === 'hook' ? 13 : 11 : 2) * p.score / 100 * (1 + Math.min(this.streak, 12) * .05);
    if (open && this.call.length) { if (p.hand === this.call[this.step]) { this.step++; if (this.step === this.call.length) { dmg += 14 + this.call.length * 6; this.call = []; this.open = Math.min(this.open, .7); out.push({ kind: 'combo' }); } } else this.step = p.hand === this.call[0] ? 1 : 0; }
    dmg = Math.round(dmg); this.foe = Math.max(0, this.foe - dmg); out.unshift({ kind: open ? 'land' : 'guarded', dmg, punch: p });
    if (!this.foe) { this.over = 'win'; this.attack = null; out.push({ kind: 'ko' }); }
    return out;
  }
  /** Поднялся после нокдауна */
  rise() { if (this.down) { this.down = null; this.me = 45; this.bell(); } }
}
export const RIVALS = [
  { name: 'Новичок', skin: 0, shorts: '#16306f', band: '#e9eefc', glove: '#b81f2d', hair: true, size: .98 },
  { name: 'Левша', skin: 3, shorts: '#8e1822', band: '#e9eefc', glove: '#1a1d27', hair: true, size: .99 },
  { name: 'Молот', skin: 2, shorts: '#14161f', band: '#c5202e', glove: '#c5202e', hair: true, size: 1.04 },
  { name: 'Тень', skin: 1, shorts: '#0d0f16', band: '#2F6BFF', glove: '#e6eaf5', hair: false, size: 1 },
  { name: 'Титан', skin: 2, shorts: '#0f5a3f', band: '#e9eefc', glove: '#14161f', hair: false, size: 1.07 },
  { name: 'Чемпион', skin: 1, shorts: '#b98a1e', band: '#14161f', glove: '#c99a2e', hair: false, size: 1.04 },
];
export const rivalAt = (k: number) => RIVALS[k % RIVALS.length];
export const lap = (k: number) => Math.floor(k / RIVALS.length) + 1;
export const rivalHp = (k: number) => Math.min(1500, 480 + k * 100);
export const strength = (k: number): Rival => ({ hp: rivalHp(k), power: Math.min(1.5, .75 + k * .09), speed: Math.min(1.45, .8 + k * .07) });
