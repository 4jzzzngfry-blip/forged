/* Удары как у живого человека: камера плохо видит глубину, рука смазана, кадры редкие, кулак возвращается не до конца */
import { Reader } from '../arena/src/fight.ts';
import { LE, LH, LS, LW, Smooth } from '../arena/src/body.ts';
import { figure, frameOf } from '../arena/src/figure.ts';
export interface Cam { fps: number; depth: number; blur: number; noise: number; back: number; low: number }
export type Hit = { h: 0 | 1; hook: boolean; up?: boolean; ms: number; gap: number };
export function trial(hits: Hit[], c: Cam, idle = 0) {
  const r = new Reader(), sm = new Smooth(), got: { t: number; h: number; k: string }[] = [], want: { t: number; h: number }[] = []; let now = 900; for (const x of hits) { now += x.gap; want.push({ t: now, h: x.h }); now += x.ms; }
  const n = (k = 1) => (Math.random() - .5) * c.noise * k, end = 1500 + now + 500 + idle;
  for (let T = 900; T < end; T += 1000 / c.fps * (.8 + Math.random() * .4)) {
    const at = T - 1500, w = figure('box', 0), y = w[LS].y; let vis = [1, 1];
    for (const s of [0, 1]) {
      const m = s ? -1 : 1, S = w[LS + s]; let ext = 0, hook = false, uk = -1;
      hits.forEach((x, i) => { if (x.h !== s) return; const a = at - want[i].t, k = a / x.ms, near = hits.some((z, j) => j !== i && z.h === s && Math.abs(want[j].t - want[i].t) < 700); if (k > 0 && k < 1 && x.up) uk = k; else if (k > 0 && k < 1) { const e = k < .42 ? k / .42 : 1 - (k - .42) / .58; ext = Math.max(e * e * (3 - 2 * e), near && k > .42 ? c.back : 0); hook = x.hook; } });
      const g = [S.x - m * .08, y - .02 + c.low, S.z - .2]; const sm1 = (z: number) => { z = Math.max(0, Math.min(1, z)); return z * z * (3 - 2 * z); }, dipY = uk < 0 ? 0 : uk < .4 ? sm1(uk / .4) * .24 : uk < .72 ? .24 - sm1((uk - .4) / .32) * .34 : -.1 * (1 - sm1((uk - .72) / .28)), fw = uk < 0 ? 0 : uk < .4 ? 0 : Math.sin((uk - .4) / .6 * Math.PI); if (uk >= 0) ext = 0;
      const q = uk >= 0 ? [g[0] - m * .09 * fw, g[1] + dipY, g[2] - .14 * fw * c.depth] : hook ? [g[0] + m * .12 * (1 - Math.abs(ext * 2 - 1)) - m * .34 * ext, y - .03 * ext + c.low * (1 - ext), S.z - .2 - .14 * ext * c.depth] : [g[0] - m * .05 * ext, y - .04 * ext + c.low * (1 - ext), S.z - .2 - .32 * ext * c.depth];
      w[LW + s] = { x: q[0] + n(), y: q[1] + n(), z: q[2] + n(2), v: 1 }; w[LE + s] = { x: S.x + m * (.08 + .05 * ext) + n(), y: S.y + .24 - .2 * ext + c.low * .4 * (1 - ext) + n(), z: (S.z + q[2]) / 2 + n(2), v: 1 }; vis[s] = Math.max(0, 1 - c.blur * ext * 1.1);
    }
    const f = frameOf(T, w); f.p[LW].v = vis[0]; f.p[LW + 1].v = vis[1]; void LH; const f2 = sm.push(f); if (r.need(f2)) continue; for (const p of r.update(f2)) got.push({ t: at, h: p.hand, k: p.kind });
  }
  let ok = 0, lag = 0, type = 0; const left = [...got]; for (const [i, x] of want.entries()) { const j = left.findIndex(g => g.h === x.h && g.t > x.t - 20 && g.t < x.t + hits[i].ms + 120); if (j >= 0) { ok++; if (left[j].k === (hits[i].up ? 'upper' : hits[i].hook ? 'hook' : 'straight')) type++; lag += left[j].t - x.t; left.splice(j, 1); } }
  return { want: want.length, ok, extra: left.length, lag, type };
}
export function batch(c: Cam, n = 40) { let w = 0, ok = 0, type = 0, extra = 0, lag = 0; for (let i = 0; i < n; i++) { let h: 0 | 1 = 0; const L: Hit[] = Array.from({ length: 12 }, () => { h = Math.random() < .75 ? (1 - h) as 0 | 1 : h; const k = Math.random(), up = k > .8; return { h, up, hook: k < .3, ms: (up ? 330 : 190) + Math.random() * 230, gap: 40 + Math.random() * 420 }; }); const r = trial(L, c); w += r.want; ok += r.ok; extra += r.extra; lag += r.lag; type += r.type; } return { hit: +(ok / w).toFixed(3), type: +(type / ok).toFixed(2), extra: extra / w, lag: Math.round(lag / ok) }; }
export const CAMS: Record<string, Cam> = { fast: { fps: 60, depth: .6, blur: .5, noise: .015, back: .1, low: 0 }, good: { fps: 30, depth: 1, blur: 0, noise: .015, back: 0, low: 0 }, flat: { fps: 28, depth: .35, blur: .5, noise: .02, back: .1, low: 0 }, blur: { fps: 24, depth: .5, blur: .85, noise: .025, back: .25, low: .05 }, slow: { fps: 18, depth: .6, blur: .7, noise: .025, back: .2, low: .1 }, low: { fps: 26, depth: .6, blur: .6, noise: .02, back: .1, low: .22 }, awful: { fps: 22, depth: .12, blur: .95, noise: .025, back: .3, low: .08 } };
if (process.argv[1]?.endsWith('punch.ts')) { for (const [k, c] of Object.entries(CAMS)) console.log(k, batch(c)); console.log('покой', CAMS && Object.values(CAMS).map(c => Array.from({ length: 10 }, () => trial([], c, 8000).extra).reduce((a, b) => a + b))); }
