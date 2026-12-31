import assert from 'node:assert/strict';
import { Smooth, LW, RW, LE, RE } from '../arena/src/body.ts';
import { Box, MOVES, Scanner, type Ev, type MoveId, type Scan } from '../arena/src/moves.ts';
import { figure, frameOf, type Dev } from '../arena/src/figure.ts';

const FPS = 25;
/** n повторов с дрожью точек, как у настоящей камеры */
function run(id: MoveId, n: number, sec: number, dev: Dev = {}, scan?: Scan, yaw = 0): Ev[] {
  const m = MOVES[id].make(scan), sm = new Smooth(), out: Ev[] = [], N = Math.round(sec * FPS);
  const j = (a: number) => (Math.random() - .5) * a;
  for (let i = 0; i <= n * N + 10; i++) {
    const w = figure(id, Math.min(n, i / N) % 1, dev).map(p => ({ ...p, x: p.x + j(.015), y: p.y + j(.015), z: p.z + j(.03) })), f = sm.push(frameOf(1000 + i * 1000 / FPS, w, { yaw }));
    assert.equal(m.need(f), ''); out.push(...m.update(f));
  }
  return out;
}
const reps = (e: Ev[]) => e.filter(x => x.kind === 'rep') as Extract<Ev, { kind: 'rep' }>[];
const cues = (e: Ev[]) => e.flatMap(x => x.kind === 'miss' ? [] : x.cue ?? []);
const most = (e: Ev[], c: string, n: number) => assert.ok(cues(e).filter(x => x === c).length >= n, `${c}: ${cues(e)}`);

for (let k = 0; k < 15; k++) {
  for (const [id, sec] of [['squat', 2.2], ['jack', 1.1], ['push', 2]] as const) {
    const e = run(id, 10, sec); assert.equal(reps(e).length, 10, `${id}: ${reps(e).length}`);
    assert.ok(reps(e).reduce((s, x) => s + x.score, 0) / 10 > 88, `${id} чистая техника: ${reps(e).map(x => x.score)} ${cues(e)}`);
  }
  most(run('squat', 6, 2.2, { depth: 118 }), 'deeper', 5); assert.equal(reps(run('squat', 6, 2.2, { depth: 134 })).length, 0);
  most(run('squat', 6, 2.2, { knees: .5 }), 'knees', 5); most(run('squat', 6, 2.2, { lean: 68 }), 'chest', 5); most(run('squat', 6, .75), 'slow', 4);
  most(run('jack', 6, 1.1, { arms: 115 }), 'hands', 5); most(run('jack', 6, 1.1, { feet: .1 }), 'wide', 4);
  most(run('push', 6, 2, { hips: -.17 }), 'hipsUp', 5); most(run('push', 6, 2, { hips: .17 }), 'hipsDown', 5); assert.equal(reps(run('push', 6, 2, { depth: 128 })).length, 0);
  const pl = reps(run('plank', 1, 10)).length; assert.ok(pl >= 9 && pl <= 11, `планка ${pl}`);
  assert.ok(reps(run('plank', 1, 10, { hips: -.25 })).length === 0); most(run('plank', 1, 10, { hips: -.25 }), 'hipsUp', 2);
}
// Стоя на месте или сидя ничего не засчитывается
for (const id of ['squat', 'jack', 'push', 'plank'] as MoveId[]) { const m = MOVES[id].make(), s = new Smooth(); let n = 0; for (let i = 0; i < 500; i++) n += m.update(s.push(frameOf(i * 40, figure('box', 0).map(p => ({ ...p, x: p.x + (Math.random() - .5) * .02 }))))).length; assert.equal(n, 0, id); }
// Под личный скан: кому трудно глубоко, тому засчитывается его глубина
assert.equal(cues(run('squat', 6, 2.2, { depth: 112 }, { squat: 110, armL: 170, armR: 170, at: '' })).filter(x => x === 'deeper').length, 0);

// Бокс: бот бьёт нужной рукой, прячется под балку
function box(bot: 'good' | 'wrong' | 'idle' | 'noguard') {
  const m = new Box(1), out: Ev[] = [], pos: Record<number, { x: number; y: number }> = {};
  for (let i = 0; i < 40 * FPS; i++) {
    const w = figure('box', 0, { guard: bot !== 'noguard' }), f = frameOf(1000 + i * 40, w);
    if (m.bar && bot === 'good') f.p = f.p.map((q, k) => k < 23 ? { ...q, y: q.y + .12 } : q);
    const go = m.target && bot !== 'idle' ? (bot === 'wrong' ? m.target.hand ? LW : RW : m.target.hand ? RW : LW) : 0;
    for (const h of [LW, RW]) { const to = go === h && m.target ? m.target : f.p[h], c = pos[h] ?? f.p[h]; pos[h] = { x: c.x + (to.x - c.x) * .3, y: c.y + (to.y - c.y) * .3 }; f.p[h] = { ...f.p[h], ...pos[h] }; const e = h === LW ? LE : RE; if (go === h) f.w[h] = { ...f.w[e], x: f.w[e].x * 2.2 }; }
    out.push(...m.update(f));
  }
  return out;
}
const g = box('good'); assert.ok(reps(g).length > 25, `ударов ${reps(g).length}`); assert.equal(g.filter(x => x.kind === 'miss').length, 0);
assert.equal(reps(box('idle')).length, 0); assert.equal(reps(box('wrong')).length, 0, 'не та рука'); most(box('noguard'), 'guard', 10);

// Скан тела
const sc = new Scanner(), s2 = new Smooth(); let t = 0; const feed = (w: ReturnType<typeof figure>, n: number) => { for (let i = 0; i < n; i++) sc.update(s2.push(frameOf(t += 40, w))); };
feed(figure('jack', 0), 60); assert.equal(sc.step, 1); feed(figure('jack', .5, { feet: 0 }), 60); assert.equal(sc.step, 2); feed(figure('squat', .5, { depth: 95 }), 60); assert.equal(sc.step, 3);
const r = sc.result('x'); assert.ok(Math.abs(r.squat - 95) < 8 && r.armL > 140 && r.armR > 140, JSON.stringify(r));
console.log(`✓ Движок арены: счёт повторов, ошибки техники, бокс (${reps(g).length} ударов), скан тела`);

/* Бой: удары, уклоны, правила */
{
  const { Reader, Bout, Rise, strength } = await import('../arena/src/fight.ts'); const { LS, RS, LH, RH, NOSE } = await import('../arena/src/body.ts');
  type Do = 'jabL' | 'jabR' | 'hookL' | 'hookR' | 'rest' | 'drop' | 'raise';
  /** Стойка и удары в сторону камеры: x игрока слева от него — плюс */
  const pose = (d: Do, k: number) => {
    const w = figure('box', 0), e = Math.sin(Math.min(1, k) * Math.PI), y = w[LS].y;
    for (const s of [0, 1]) { const m = s ? -1 : 1, S = w[LS + s]; let q = [S.x - m * .1, y - .02, S.z - .24]; const me = d.endsWith(s ? 'R' : 'L');
      if (d.startsWith('jab') && me) q = [q[0] - m * .06 * e, q[1], S.z - .24 - .29 * e];
      if (d.startsWith('hook') && me) { const a = k < .35 ? k / .35 : Math.max(0, 1 - (k - .35) / .3), o = k < .35 ? 0 : k < .65 ? (k - .35) / .3 : 1 - (k - .65) / .35; q = [S.x + m * .2 * a - m * (.1 + .22 * o), y, S.z - .24 - .06 * o]; }
      if (d === 'drop' || d === 'raise') { const u = d === 'drop' ? k : 1 - k; q = [S.x - m * .1 * (1 - u), y - .02 + .5 * u, S.z - .24 * (1 - u)]; }
      w[LW + s] = { x: q[0], y: q[1], z: q[2], v: 1 }; w[LE + s] = { x: S.x + m * .07, y: (S.y + q[1]) / 2 + .12, z: (S.z + q[2]) / 2, v: 1 }; }
    return w;
  };
  const go = (list: Do[], sec = .5, noise = .02) => { const r = new Reader(), sm = new Smooth(), out: string[] = []; let t = 1000; const step = (d: Do, k: number) => { const f = sm.push(frameOf(t += 1000 / 28, pose(d, k).map(p => ({ ...p, x: p.x + (Math.random() - .5) * noise, y: p.y + (Math.random() - .5) * noise, z: p.z + (Math.random() - .5) * noise * 1.5 })))); assert.equal(r.need(f), ''); for (const p of r.update(f)) out.push((p.kind === 'hook' ? 'hook' : 'jab') + 'LR'[p.hand]); }; for (let i = 0; i < 30; i++) step('rest', 0); for (const d of list) { const n = Math.round(sec * 28); for (let i = 0; i < n; i++) step(d, i / n); for (let i = 0; i < 7; i++) step('rest', 0); } return out; };
  const { batch, CAMS, trial } = await import('./punch.ts'); const seen: string[] = [];
  for (const [id, c] of Object.entries(CAMS)) { const b = batch(c, 60); assert.ok(b.hit > .97, `${id}: засчитано ${b.hit}`); assert.ok(b.type > .72, `${id}: вид удара ${b.type}`); assert.ok(b.extra < .02, `${id}: лишних ${b.extra}`); assert.ok(b.lag < 140, `${id}: задержка ${b.lag}`); seen.push(`${Math.round(b.hit * 100)}%`); assert.equal(Array.from({ length: 6 }, () => trial([], c, 8000).extra).reduce((x, y) => x + y), 0, 'в покое ударов нет'); }
  for (let n = 0; n < 60; n++) { assert.deepEqual(go(['rest', 'rest', 'rest', 'rest', 'rest', 'rest']), [], 'в стойке ударов нет'); const o = go(['drop', 'raise', 'drop', 'raise'], .4); assert.ok(o.length === 0, `опустил руки: ${o}`); }
  // Уклон, нырок, блок
  const r = new Reader(); const f0 = (dx: number, dy: number) => { const f = frameOf(0, pose('rest', 0)); f.p = f.p.map((q, i) => i < 23 ? { ...q, x: q.x - dx * .15, y: q.y + dy * .15 } : q); return f; };
  for (let i = 0; i < 40; i++) r.update({ ...f0(0, 0), t: i * 36 }); assert.ok(r.block, 'блок'); assert.ok(Math.abs(r.x) < .05);
  for (let i = 0; i < 10; i++) r.update({ ...f0(.6, 0), t: 1500 + i * 36 }); assert.ok(r.x > .34, `уклон вправо ${r.x}`); for (let i = 0; i < 10; i++) r.update({ ...f0(0, .8), t: 2000 + i * 36 }); assert.ok(r.y > .42, `нырок ${r.y}`);
  void RS; void LH; void RH;
  const up = new Rise(); for (let i = 0; i < 3; i++) for (const y of [-.4, .4]) { const f = frameOf(0, pose('rest', 0)); for (const k of [LW, RW]) f.p[k] = { ...f.p[k], y: f.p[NOSE].y + y }; up.update(f); } assert.equal(up.n, 3);
  // Соперники проходимы: кто уходит от ударов и бьёт в открытого — побеждает, кто стоит — проигрывает
  const play = (lvl: number, bot: 'pro' | 'mid' | 'idle' | 'block' | 'spam', sec = 180) => { const b = new Bout(strength(lvl)); let t = 0, next = 0, react = 0; const D = 1 / 30; while (!b.over && t < sec) { t += D; const a = b.attack, p = bot === 'pro' ? .93 : bot === 'mid' ? .6 : 0; if (a && a.t < D * 1.5) react = Math.random(); const dodge = a && react < p && a.t > .35; const hook = a?.kind.startsWith('hook'); b.update(D, { x: dodge && !hook ? .6 : 0, y: dodge && hook ? .7 : 0, block: bot === 'block' || bot === 'mid' }); if (b.down) b.rise(); if ((bot === 'spam' || (bot === 'pro' || bot === 'mid') && (b.open || !a && Math.random() < .3)) && t > next) { next = t + (bot === 'pro' ? .42 : .6); b.punch({ hand: Math.random() < .5 ? 0 : 1, kind: (['straight', 'straight', 'hook', 'upper'] as const)[Math.floor(Math.random() * 4)], score: 90 }); } } return b; };
  const N = 40, wins = (l: number, bot: Parameters<typeof play>[1]) => Array.from({ length: N }, () => play(l, bot)).filter(b => b.over === 'win').length;
  const w0 = wins(0, 'mid'), w5 = wins(5, 'pro'); assert.ok(w0 > N * .8, `новичок: ${w0}/${N}`); assert.ok(w5 > N * .5, `чемпион: ${w5}/${N}`); assert.equal(wins(0, 'idle'), 0);
  assert.ok(Array.from({ length: 20 }, () => play(0, 'idle')).every(b => b.over === 'loss'), 'стоять и пропускать нельзя'); assert.ok(play(0, 'block').me > 0);
  const s3 = wins(4, 'spam'); console.log('  побед:', w0, w5, 'махая без защиты', s3); assert.ok(s3 < N * .5, `махать без защиты невыгодно: ${s3}/${N}`);
  console.log(`✓ Бой: быстрые удары при плохой камере засчитаны: ${seen.join(', ')}, уклон, нырок, блок; побед у среднего игрока ${w0}/${N}, у сильного над чемпионом ${w5}/${N}`);
}
