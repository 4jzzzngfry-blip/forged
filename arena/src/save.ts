import type { SportId } from './sports.ts';
import type { Cue, MoveId, Scan } from './moves.ts';
/** Всё хранится только на этом устройстве */
export interface Best { reps: number; tech: number; n: number; cues: Partial<Record<Cue, number>>; last: number[] }
export interface Save { xp: number; boss: number; hp: number; wins: number; days: string[]; scan?: Scan; first?: Scan; moves: Partial<Record<MoveId, Best>>; mute: boolean; today: [string, number]; seen: MoveId[]; taught?: boolean; free?: boolean; sport?: Partial<Record<SportId, { best: number; tier: number; medals: [number, number, number]; n: number }>> }
const KEY = 'arena-1';
const fresh = (): Save => ({ xp: 0, boss: 0, hp: 0, wins: 0, days: [], moves: {}, mute: false, today: ['', 0], seen: [] });
export const save: Save = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return fresh(); } })();
export const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* память переполнена: игра продолжится без записи */ } };
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const need = (lvl: number) => 200 + lvl * 100;
export function level(xp = save.xp) { let l = 1; while (xp >= need(l)) { xp -= need(l); l++; } return { l, k: xp / need(l), left: need(l) - xp }; }
export function streak() {
  let n = 0; const d = new Date(), has = new Set(save.days);
  if (!has.has(day(d))) d.setDate(d.getDate() - 1);
  while (has.has(day(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
