import { LE, LH, LS, LW, NOSE, RE, RH, RS, RW, clamp, dist2, mid, seen, type Frame } from './body.ts';
import type { Attack } from './fighter.ts';
import type { Cue } from './moves.ts';

export interface Punch { hand: 0 | 1; kind: 'straight' | 'hook' | 'upper'; score: number; cue?: Cue }

interface Hand { hx: number; hy: number; hz: number; hd: number; d: number; armed: boolean; at: number; low: number; high: number; hist: { t: number; x: number; y: number; z: number; d: number; ext: number; seen: boolean }[] }
/** Читает тело: удары, уклоны, нырок и блок.
 *  Удар — это резкий уход кулака от его обычного места. Ждать полного выпрямления руки не нужно, поэтому ответ почти сразу,
 *  а возврат кулака не считается: расстояние до «дома» в этот момент уменьшается */
export class Reader {
  /** Голова относительно стойки, в ширинах плеч: x > 0 — игрок ушёл вправо, y > 0 — присел */
  x = 0; y = 0; block = false; ext: [number, number] = [0, 0]; private sw = 0; private bx = 0; private by = 0; private n = 0; private gone = 0;
  private arms: Hand[] = [0, 1].map(() => ({ hx: 0, hy: 0, hz: 0, hd: 0, d: 0, armed: false, at: 0, low: 0, high: 0, hist: [] }));
  /** Кулак в ударе смазан и на миг пропадает, это нормально: нужны только голова и плечи */
  need(f: Frame) { this.gone = seen(f, [NOSE, LS, RS], .3) ? 0 : this.gone + 1; return this.gone > 4 ? 'Встань так, чтобы было видно голову и руки' : ''; }
  update(f: Frame): Punch[] {
    if (this.gone) return [];
    const p = f.p, w = f.w, c = mid(p[LS], p[RS]), hips = mid(p[LH], p[RH]), wide = Math.max(dist2(p[LS], p[RS]), dist2(c, hips) * .62), out: Punch[] = [];
    this.sw = this.sw ? this.sw + (wide - this.sw) * .04 : wide; const head = p[NOSE];
    if (!this.n++) { this.bx = head.x; this.by = head.y; }
    const x = -(head.x - this.bx) / this.sw, y = (head.y - this.by) / this.sw;
    // Стойка медленно едет за игроком, но не догоняет уклон
    const k = this.n < 15 ? .3 : Math.abs(x) < .25 && y < .2 ? .06 : .008; this.bx += (head.x - this.bx) * k; this.by += (head.y - this.by) * (y < 0 ? .15 : k);
    this.x = x; this.y = y;
    const off = [LW, RW].map((i, h) => (p[i].y - p[h ? RS : LS].y) / this.sw), up = [LW, RW].map(i => p[i].y < c.y + this.sw * .3 && dist2(p[i], head) < this.sw * 1.15);
    for (const h of [0, 1] as const) {
      const [S, E, W] = h ? [RS, RE, RW] : [LS, LE, LW], a = this.arms[h], s = this.sw, own = p[S].x >= c.x ? 1 : -1;
      const len = Math.max(.35, Math.hypot(w[S].x - w[E].x, w[S].y - w[E].y, w[S].z - w[E].z) + Math.hypot(w[E].x - w[W].x, w[E].y - w[W].y, w[E].z - w[W].z));
      // Кулак относительно плеча: на экране (надёжно) и вглубь (примерно); локоть при прямом ударе поднимается к плечу
      const px = (p[W].x - p[S].x) * own / s, py = (p[W].y - p[S].y) / s, pz = (w[S].z - w[W].z) / .36, pe = (p[E].y - p[S].y) / s, ext = Math.hypot(w[W].x - w[S].x, w[W].z - w[S].z) / len;
      // Рука висит: это не удар, ждём возвращения в стойку
      a.low = py > 1.25 ? a.low || f.t : 0;
      if (a.low && f.t - a.low > 300) { a.armed = false; a.high = 0; a.hist = []; this.ext[h] = 0; continue; }
      // Скорость считаем по времени, а не по кадрам: иначе при 60 кадрах в секунду быстрый удар кажется неподвижным
      const H = a.hist, prev = H[H.length - 1], l = H.filter(q => f.t - q.t >= 30).at(-1) ?? prev, gap = l ? Math.max(1, f.t - l.t) : 36, still = l && Math.hypot(px - l.x, py - l.y) + Math.abs(pz - l.z) * .5 < .1 * clamp(gap / 36, .3, 1), per = (k: number) => 1 - (1 - k) ** (prev ? clamp((f.t - prev.t) / 36, .1, 1.5) : 1);
      if (!a.high) { a.high = f.t; a.hx = px; a.hy = py; a.hz = pz; a.hd = pe; }
      const d = Math.hypot(px - a.hx, (py - a.hy) * (py > a.hy ? .45 : .8), (pz - a.hz) * .8, Math.max(0, a.hd - pe) * 1.1);
      // Вытянутый кулак ещё не новая стойка: иначе возврат руки засчитается вторым ударом
      const rest = still && (d < .4 || f.t - a.at > 700), slow = per(rest ? .16 : .02); if (d < .55 || rest) { a.hx += (px - a.hx) * slow; a.hy += (py - a.hy) * slow; a.hz += (pz - a.hz) * slow; a.hd += (pe - a.hd) * slow; }
      H.push({ t: f.t, x: px, y: py, z: pz, d, ext, seen: p[W].v > .2 }); while (H[0].t < f.t - 380) H.shift(); a.d = d; this.ext[h] = clamp((d - .12) / .75, 0, 1);
      const lo = H.reduce((m, q) => q.t > f.t - 235 && q.d <= m.d ? q : m, H[H.length - 1]), dip = H.reduce((m, q) => q.y >= m.y ? q : m, H[H.length - 1]), rise = dip.y - py, rv = rise / (Math.max(16, f.t - dip.t) / 1000), dt = Math.max(16, f.t - lo.t) / 1000, go = d - lo.d, v = go / dt, dx = px - lo.x, dy = py - lo.y, dz = pz - lo.z, de = lo.ext;
      // Обе руки разом пошли вверх или вниз: это стойка, а не удар
      const O = this.arms[1 - h].hist, oy = O.length ? O.reduce((m, q) => q.t > f.t - 260 && Math.abs(q.y - off[1 - h]) > Math.abs(m) ? off[1 - h] - q.y : m, 0) : 1, both = !O.length || Math.abs(oy) > .32 && Math.abs(dy) > .25 && oy * dy > 0;
      let kind: Punch['kind'] | '' = '';
      // Апперкот: кулак нырнул вниз и резко пошёл вверх согнутой рукой
      if (O.length && Math.max(...O.map(q => q.y)) - off[1 - h] < .24 && rise > .42 && rv > 2.8 && py < .75 && dip.y > a.hy + .22 && f.t - a.high > 500 && f.t - a.at > 330) kind = 'upper';
      if (!kind) {
      if (!a.armed) { if (f.t - a.high > 350 && f.t - a.at > 130 && (d < .28 || l && d > l.d + .05 && H.some(q => q.t > a.at + 60 && q.d < d - .3))) a.armed = true; else continue; }
      if (both || rise > .24 && Math.max(...O.map(q => q.y)) - off[1 - h] > .24 || f.t - a.high < 380 || go < .24 || v < 2.2 || go < .34 && v < 3.4) continue;
      // Опускает руку или поднимает её в защиту
      if (dy > .16 && dy > Math.abs(dx) * 1.1 && dz < .3 && dy > go * .4 || dy < -.42 && Math.abs(dx) < .3 && dz < .3 && ext < de + .06) continue;
      kind = dx < -.3 && -dx > dz * 1.1 ? 'hook' : 'straight';
      }
      a.armed = false; a.at = f.t; let score = 100, cue: Cue | undefined; const other = p[h ? LW : RW];
      if (other.y > c.y + s * .7 && other.v > .4) { score -= 25; cue = 'guard'; }
      out.push({ hand: h, kind, score, cue });
    }
    this.block = up[0] && up[1] && this.arms[0].d < .5 && this.arms[1].d < .5;
    return out;
  }
}
/** Подъём после нокдауна: три раза поднять руки над головой и опустить */
export class Rise {
  n = 0; private up = false;
  update(f: Frame) { const p = f.p, hi = p[LW].y < p[NOSE].y && p[RW].y < p[NOSE].y, lo = p[LW].y > p[LS].y - .02 && p[RW].y > p[RS].y - .02; if (hi) this.up = true; else if (lo && this.up) { this.up = false; this.n++; } return this.n; }
}

export type Shout = 'dodge' | 'block' | 'hurt' | 'land' | 'guarded' | 'counter' | 'combo' | 'open' | 'warn' | 'down' | 'ko' | 'rise' | 'lost';
export interface Beat { kind: Shout; dmg?: number; attack?: Attack; heavy?: boolean; punch?: Punch; name?: string }
export interface Rival { hp: number; power: number; speed: number; skill: number }
export type Blow = 'j' | 'c' | 'hl' | 'hr' | 'ul' | 'ur';
export const blow = (p: Punch): Blow => p.kind === 'hook' ? p.hand ? 'hr' : 'hl' : p.kind === 'upper' ? p.hand ? 'ur' : 'ul' : p.hand ? 'c' : 'j';
export const BLOWS: Record<Blow, { name: string; dmg: number; past: number; air: number }> = {
  j: { name: 'Джеб', dmg: 6, past: .38, air: 5 }, c: { name: 'Прямой', dmg: 9, past: .4, air: 8 }, hl: { name: 'Левый хук', dmg: 10, past: .6, air: 10 }, hr: { name: 'Правый хук', dmg: 10, past: .6, air: 10 },
  ul: { name: 'Левый апперкот', dmg: 12, past: .62, air: 12 }, ur: { name: 'Правый апперкот', dmg: 12, past: .62, air: 12 },
};
/** Серии никто не диктует: игра сама узнаёт то, что придумал игрок. Длинные проверяются первыми */
const COMBOS: [string, (b: Blow[]) => boolean][] = [
  ['Ураган!', b => b.length >= 6], ['Четвёрка!', b => /j,c,h[lr],(c|h|u)/.test(b.slice(-4).join()) && b.length >= 4], ['Тройка!', b => /^j,c,(h|u)|^j,j,c/.test(b.slice(-3).join())],
  ['Апперкот и хук!', b => /^u[lr],h/.test(b.slice(-2).join())], ['Хуки с двух рук!', b => /^(hl,hr|hr,hl)$/.test(b.slice(-2).join())], ['Двойка!', b => b.slice(-2).join() === 'j,c'],
];

/** Правила боя: бей чем и когда хочешь. Соперник закрывается, бьёт сам и раскрывается. Время в секундах, без графики — чтобы проверять тестами */
export class Bout {
  me = 100; foe: number; attack: { kind: Attack; t: number; wind: number; heavy: boolean; max: number; duck: number } | null = null; air = 100;
  open = 0; fell = 0; down: { t: number } | null = null; over: 'win' | 'loss' | null = null; streak = 0; best = 0; landed = 0; clean = 0; dodged = 0; blocked = 0; taken = 0; used: Partial<Record<Blow, number>> = {};
  private wait = 2.2; private queue = 0; private r: Rival; private rnd: () => number; private t = 0; private chain: Blow[] = []; private last = -9;
  constructor(r: Rival, hp = r.hp, rnd: () => number = Math.random) { this.r = r; this.foe = hp; this.rnd = rnd; }
  /** Начало раунда */
  bell() { this.attack = null; this.open = 0; this.wait = 1.8; this.queue = 0; this.air = 100; this.chain = []; }
  private expose(sec: number) { this.open = sec; this.wait = sec + .4 + this.rnd(); this.queue = 0; }
  update(dt: number, me: { x: number; y: number; block: boolean }): Beat[] {
    if (this.over || this.down) { if (this.down) { this.down.t -= dt; if (this.down.t <= 0) { this.down = null; this.over = 'loss'; return [{ kind: 'lost' }]; } } return []; }
    const out: Beat[] = []; this.t += dt; this.air = Math.min(100, this.air + dt * 15); if (this.t - this.last > 1.3) this.streak = 0;
    if (this.open > 0) this.open = Math.max(0, this.open - dt);
    const a = this.attack;
    if (a) {
      const before = a.t; a.t += dt;
      if (a.t > a.wind - .3) { a.max = Math.max(a.max, Math.abs(me.x)); a.duck = Math.max(a.duck, me.y); }
      const land = a.wind + .13; if (before < land && a.t >= land) {
        const hook = a.kind.startsWith('hook'), dodge = a.duck > .42 || !hook && a.max > .34;
        this.attack = null;
        if (dodge) { this.dodged++; this.expose(2.2); out.push({ kind: 'dodge', attack: a.kind }); }
        else {
          const raw = (a.heavy ? 22 : hook ? 14 : 10) * this.r.power, ok = me.block && !a.heavy, dmg = Math.round(ok ? raw * .15 : raw);
          this.me = Math.max(0, this.me - dmg); this.taken += dmg; if (ok) this.blocked++; else { this.streak = 0; this.air = Math.max(0, this.air - 18); this.chain = []; }
          out.push({ kind: ok ? 'block' : 'hurt', dmg, attack: a.kind, heavy: a.heavy });
          if (!this.me) { this.fell++; this.queue = 0; if (this.fell > 2) { this.over = 'loss'; out.push({ kind: 'lost' }); } else { this.down = { t: 14 }; out.push({ kind: 'down' }); } return out; }
          if (!this.queue) { if (ok || this.rnd() < .35) { this.expose(ok ? 1.7 : 1); out.push({ kind: 'open' }); } else this.wait = .9; } else this.wait = .34;
        }
      }
    } else this.wait -= dt;
    if (!this.attack && !this.open && this.wait <= 0) {
      if (!this.queue) this.queue = 1 + Math.floor(this.rnd() * Math.min(3, .8 + this.r.speed * 1.3));
      this.queue--; const u = this.rnd(), heavy = this.r.speed > .85 && !this.queue && this.rnd() < .18, hook = heavy || u > .62, side = this.rnd() < .5 ? 'L' : 'R';
      this.attack = { kind: `${hook ? 'hook' : 'jab'}${side}` as Attack, t: 0, wind: (heavy ? 1.15 : hook ? .95 : .8) / this.r.speed, heavy, max: 0, duck: 0 };
      out.push({ kind: 'warn', attack: this.attack.kind, heavy });
    }
    return out;
  }
  punch(p: Punch): Beat[] {
    if (this.over || this.down) return [];
    const b = blow(p), k = BLOWS[b], out: Beat[] = []; this.landed++; this.used[b] = (this.used[b] ?? 0) + 1;
    this.chain = this.t - this.last < 1.1 ? [...this.chain, b].slice(-8) : [b]; this.last = this.t;
    // Встречный: удар в момент, когда соперник сам раскрылся на замахе
    const counter = !!this.attack && this.attack.t > .12, open = this.open > 0, clean = open || counter || this.rnd() < k.past - this.r.skill, tired = this.air < 14; this.air = Math.max(0, this.air - k.air);
    if (clean) { this.streak++; this.clean++; this.best = Math.max(this.best, this.streak); }
    let dmg = k.dmg * (clean ? 1 : .22) * (open ? 1.35 : counter ? 1.35 : 1) * p.score / 100 * (tired ? .4 : 1) * (1 + Math.min(this.streak, 12) * .03);
    const c = clean && !tired ? COMBOS.find(([, f]) => f(this.chain)) : null; if (c) { dmg += 4 + Math.min(6, this.chain.length) * 2; if (this.chain.length >= 6) this.chain = []; out.push({ kind: 'combo', name: c[0] }); }
    dmg = Math.max(1, Math.round(dmg)); this.foe = Math.max(0, this.foe - dmg);
    if (counter && b !== 'j' && !this.attack!.heavy && this.rnd() < .35) { this.attack = null; this.expose(.8); }
    out.unshift({ kind: counter && clean ? 'counter' : clean ? 'land' : 'guarded', dmg, punch: p, name: k.name });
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
export const rivalHp = (k: number) => Math.min(2400, 900 + k * 160);
export const strength = (k: number): Rival => ({ hp: rivalHp(k), power: Math.min(1.6, .8 + k * .11), speed: Math.min(1.45, .8 + k * .07), skill: Math.min(.25, k * .035) });
