import assert from 'node:assert/strict';
import { LS, LW, RW, Smooth, type P } from '../arena/src/body.ts';
import { figure, frameOf } from '../arena/src/figure.ts';
import { SPORTS, better, medal, motion, sportOf, type Game, type Keeper, type Rope, type Ski, type Sprint, type SportId, type Tennis } from '../arena/src/sports.ts';
const stand = figure('jack', 0);
/** Игра с дрожащей камерой 26 кадров в секунду; pose — что делает тело */
function play(id: SportId, tier: number, pose: (t: number, g: Game) => P[], max = 130): Game {
  const g = sportOf(id).make(tier), sm = new Smooth(); let t = 0, cam = 0; const j = (a: number) => (Math.random() - .5) * a;
  while (!g.done && t < max) { t += 1 / 60; g.tick(1 / 60); if ((cam += 1 / 60) > 1 / 26) { cam = 0; const f = sm.push(frameOf(5000 + t * 1000, pose(t, g).map(q => ({ ...q, x: q.x + j(.014), y: q.y + j(.014), z: q.z + j(.04) })))); assert.equal(g.need(f), '', id); g.feed(f); } }
  assert.ok(g.done, `${id} не закончилась`); return g;
}
const shift = (w: P[], x: number, y = 0) => w.map((q, i) => i < 23 ? { ...q, x: q.x - x * .36, y: q.y + y * .36 } : q);
const bots: Record<SportId, (skill: number) => (t: number, g: Game) => P[]> = {
  sprint: k => t => motion('sprint', t, 2.4 + k * 2.2, stand),
  hurdles: k => { let at = -9; return (t, g) => { const s = g as Sprint, b = s.bars.find(b => !b.past); if (b && b.x - s.x < s.v * .32 && t - at > .9) at = t; const w = motion('sprint', t, 2.6 + k * 2.2, stand), d = t - at < .42 ? Math.sin((t - at) / .42 * Math.PI) * .24 : 0; return w.map(q => ({ ...q, y: q.y - d })); }; },
  swim: k => t => motion('swim', t, 1 + k * 1.3, stand),
  ski: k => { let x = 0; return (t, g) => { if (t < .6) return stand; const s = g as Ski, n = s.gates.find(q => q.z > s.z + 1.5); x += ((n ? n.x / 3.6 : 0) - x) * .28; return shift(stand, x, .12 + k * .6); }; },
  tennis: k => { let at = -9, ball: unknown = null; return (t, g) => { const s = g as Tennis, b = s.ball; if (b && b !== ball && b.fly - b.t < .14 + (1 - k) * .25) { ball = b; at = t; } const side = b?.side ?? 1, a = Math.max(0, 1 - Math.abs(t - at - .14) / .14), w = stand.map(q => ({ ...q })); const h = side > 0 ? RW : LW, m = side > 0 ? -1 : 1; w[h] = { x: m * (.75 - a * .7), y: w[LS].y + .15, z: -.2, v: 1 }; return w; }; },
  keeper: k => { k = k ? 1 : -1.2; let x = 0, y = 0; return (_t, g) => { const b = (g as Keeper).ball, go = b && b.t > .3 - k * .1; x += ((go ? b.x : 0) - x) * (.14 + k * .1); y += ((go ? b.y : 0) - y) * (.14 + k * .1); const w = stand.map(q => ({ ...q })); for (const h of [LW, RW]) w[h] = { x: -x * .36, y: w[LS].y - y * .36, z: -.3, v: 1 }; return w; }; },
  basket: k => { let at = -9; return (t, g) => { const s = g as unknown as { mark: number; ball: unknown }; if (t - at > 1.5 && Math.abs(s.mark) < .45 + (1 - k) * .5 && !s.ball) at = t; const a = t - at < .5 ? Math.min(1, (t - at) / .12) : 0, w = stand.map(q => ({ ...q })); for (const h of [LW, RW]) w[h] = { ...w[h], x: h === LW ? .1 : -.1, y: w[LS].y + .1 - a * .65, z: -.2 }; return w; }; },
  rope: k => t => motion('rope', t, .9 + k * .45, stand),
  lift: k => t => motion('lift', t, .07 + k * .15, stand),
};
const rest: Partial<Record<SportId, number>> = {}; const line: string[] = [];
for (const s of SPORTS) {
  const hi = Array.from({ length: 6 }, () => play(s.id, 0, bots[s.id](1)).score), lo = Array.from({ length: 6 }, () => play(s.id, 0, bots[s.id](0)).score), idle = Array.from({ length: 3 }, () => play(s.id, 0, () => stand).score), avg = (a: number[]) => a.reduce((x, y) => x + y) / a.length;
  line.push(`${s.name}: сильный ${avg(hi).toFixed(1)}, новичок ${avg(lo).toFixed(1)}, стоя ${avg(idle).toFixed(1)} (золото ${s.goals[0][0]}…${s.goals[4][0]})`); rest[s.id] = avg(idle);
  if (process.env.V) { console.log(line.at(-1)); continue; }
  assert.ok(hi.filter(x => medal(s, 0, x) === 0).length >= 5, `${s.name}: сильный должен брать золото: ${hi}`); assert.ok(better(s, avg(hi), avg(lo)), `${s.name}: умение важно ${avg(hi)} ${avg(lo)}`); assert.ok(idle.every(x => medal(s, 0, x) === 3), `${s.name}: стоя медали нет: ${idle}`);
  
}
const r = play('rope', 0, t => motion('rope', t, 1, stand)) as Rope; assert.ok(Math.abs(r.score - 40) <= 3, `прыжков ${r.score} из 40`);
if (!process.env.V) console.log(`✓ Спорт: ${SPORTS.length} видов, движения читаются, умелый берёт золото, стоя на месте медали нет\n  ${line.join('\n  ')}`);
