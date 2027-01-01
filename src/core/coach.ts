import type { MoveId } from '../../arena/src/moves.ts';
/** Память тренера: скан тела, тренировки, самочувствие и экран. Общая для плана и камеры, хранится только на устройстве */
export type Zone = 'knee' | 'back' | 'shoulder' | 'wrist' | 'other';
export type ExId = MoveId | 'lunge' | 'knees' | 'arms' | 'side' | 'bal' | 'bridge';
export type Mode = 'full' | 'light' | 'easy';
export type Trait = 'posture' | 'shoulders' | 'legs' | 'balance' | 'power' | 'even';
export interface Feel { sleep: 0 | 1 | 2; energy: 0 | 1 | 2; pain?: Zone }
export interface BodyScan { id: string; at: string; s: Partial<Record<Trait, number>>; raw: Partial<Record<'shoulder' | 'head' | 'lean' | 'armL' | 'armR' | 'squat' | 'knees' | 'balL' | 'balR' | 'reps', number>>; pose?: number[] }
export interface Work { id: string; at: string; min: number; tech: number; sets: number; mode: Mode; ex: { id: ExId; n: number; tech: number }[]; hard: number; item?: string; seen?: boolean }
export interface Review { id: string; at: string; kind: string; score: number; n: number; good: string[]; fix: string[]; m: Record<string, number> }
export interface CoachDay { feel?: Feel; screen?: number; focus?: number; breaks?: number; skip?: string[]; chal?: boolean }
export interface FocusRun { start: number; total: number; away: number; breaks: number; left?: number }
export interface Coach { v: 1; scans: BodyScan[]; work: Work[]; reviews: Review[]; lvl: Partial<Record<ExId, number>>; days: Record<string, CoachDay>; limit: number; ask?: { mode: Mode; min: number; pain?: Zone; item?: string; name?: string }; run?: FocusRun | null; mute?: boolean }
/** IRON хранит свою память отдельно */
export const COACH_KEY: string = (globalThis as any).__coachKey ?? 'coach-1';
const fresh = (): Coach => ({ v: 1, scans: [], work: [], reviews: [], lvl: {}, days: {}, limit: 180 });
const okCoach = (c: any): c is Coach => !!c && c.v === 1 && ['scans', 'work', 'reviews'].every(k => Array.isArray(c[k])) && typeof c.days === 'object';
export function readCoach(): Coach { try { const c = JSON.parse(localStorage.getItem(COACH_KEY) ?? 'null'); return okCoach(c) ? { ...fresh(), ...c } : fresh(); } catch { return fresh(); } }
let cur: Coach | null = null; const subs = new Set<() => void>();
export const coach = () => cur ??= readCoach();
export const watchCoach = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function setCoach(f: (c: Coach) => Coach) { cur = f(readCoach()); cur = { ...cur, scans: cur.scans.slice(-60), work: cur.work.slice(-500), reviews: cur.reviews.slice(-120) }; try { localStorage.setItem(COACH_KEY, JSON.stringify(cur)); } catch { /* память переполнена */ } subs.forEach(x => x()); }
/** Камера пишет в ту же память: перечитываем при возвращении */
export const refreshCoach = () => { const n = readCoach(); if (JSON.stringify(n) !== JSON.stringify(cur)) { cur = n; subs.forEach(x => x()); } };
export const putCoach = (c: unknown) => { if (okCoach(c)) setCoach(() => ({ ...fresh(), ...(c as Coach), run: null })); };
export const wipeCoach = () => { cur = fresh(); try { localStorage.removeItem(COACH_KEY); } catch { /* нечего стирать */ } subs.forEach(x => x()); };
export const dayOf = (c: Coach, d: string): CoachDay => c.days[d] ?? {};
export const setDay = (d: string, p: Partial<CoachDay>) => setCoach(c => ({ ...c, days: { ...c.days, [d]: { ...c.days[d], ...p } } }));

export const TRAITS: Record<Trait, { name: string; low: string; ok: string; how: string }> = {
  posture: { name: 'Осанка', low: 'Голова или плечи уходят от ровной линии', ok: 'Стоишь ровно', how: 'Мостик, планка и подъёмы рук' },
  shoulders: { name: 'Плечи', low: 'Руки не доходят до конца вверх', ok: 'Руки поднимаются свободно', how: 'Плавные подъёмы рук каждый день' },
  legs: { name: 'Подвижность ног', low: 'Присед пока неглубокий', ok: 'Приседаешь глубоко', how: 'Медленные приседания без спешки' },
  balance: { name: 'Баланс', low: 'На одной ноге пока качает', ok: 'Стоишь уверенно', how: 'Стойка на одной ноге по 20 секунд' },
  power: { name: 'Выносливость ног', low: 'Есть куда расти', ok: 'Ноги выносливые', how: 'Приседания и выпады' },
  even: { name: 'Симметрия', low: 'Левая и правая стороны работают по-разному', ok: 'Обе стороны работают одинаково', how: 'Выпады и баланс, начиная со слабой стороны' },
};
/** Самые слабые места последнего скана: с них начинается тренировка */
export const weak = (s?: BodyScan, n = 2) => s ? (Object.entries(s.s) as [Trait, number][]).sort((a, b) => a[1] - b[1]).filter(x => x[1] < 80).slice(0, n).map(x => x[0]) : [];
export const scanScore = (s: BodyScan) => { const v = Object.values(s.s); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0; };
/** Из чего складывается день: движение, фокус, экран и план */
export function dayPoints(c: Coach, d: string, planPct: number, ownDone: number) {
  const x = dayOf(c, d), moved = c.work.some(w => w.at === d) || ownDone > 0;
  return { move: moved ? 35 : 0, focus: Math.round(Math.min(1, (x.focus ?? 0) / 45) * 20), screen: x.screen === undefined ? 0 : x.screen <= c.limit ? 20 : x.screen <= c.limit * 1.25 ? 10 : 0, plan: Math.round(planPct / 4) };
}
