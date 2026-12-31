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
