import { TABLES, snaps } from '../db/db.ts';
import { today } from '../core/dates.ts';
import { dump, merge, restore, settings, setup } from '../core/store.ts';
import type { DB, Table, UserId } from '../core/types.ts';
type Data = Partial<{ [T in Table]: DB[T][] }>;
interface File365 { app: 'levelup365'; v: 1; at: number; kind: 'full' | 'profile'; user?: UserId; start?: string; currency?: string; data: Data }

const text = (f: File365) => JSON.stringify(f);
export const full = (): File365 => ({ app: 'levelup365', v: 1, at: Date.now(), kind: 'full', data: dump() });
/** Файл для второго телефона: один профиль и общее. Дневник и вечерние записи не передаются */
export function profile(u: UserId): File365 {
  const d = dump(), out: Data = {};
  for (const t of TABLES) {
    if (t === 'entries' || t === 'settings' || t === 'shop') continue;
    const l = (d[t] as { user?: string; id: string }[]).filter(r => (t === 'users' ? r.id === u : t === 'recipes' || r.user === u || r.user === 'both'));
    (out as Record<string, unknown>)[t] = t === 'days' ? l.map(r => { const { good, better, thanks, tomorrow, note, ...x } = r as unknown as DB['days']; void good; void better; void thanks; void tomorrow; void note; return x; }) : l;
  }
  return { app: 'levelup365', v: 1, at: Date.now(), kind: 'profile', user: u, start: settings().start, currency: settings().currency, data: out };
}
/** Отдаёт файл: на телефоне через «Поделиться», иначе скачивает */
export async function give(name: string, body: string, type = 'application/json', share = true): Promise<boolean> {
  const f = new File([body], name, { type }), phone = matchMedia('(pointer: coarse)').matches;
  if (share && phone && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return true; } catch (e) { if ((e as Error).name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30e3); return true;
}
export async function saveFull() { const ok = await give(`level-up-365-${today()}.json`, text(full())); if (ok) await setup({ lastBackup: Date.now() }); return ok; }
export const saveProfile = (u: UserId) => give(`level-up-${u === 'son' ? 'syn' : 'papa'}-${today()}.json`, text(profile(u)));
export function read(s: string): File365 {
  let f: File365; try { f = JSON.parse(s); } catch { throw new Error('Это не файл LEVEL UP 365 или он повреждён'); }
  if (f?.app !== 'levelup365' || typeof f.data !== 'object' || !f.data) throw new Error('Это не файл LEVEL UP 365');
  if (f.v > 1) throw new Error('Файл создан более новой версией приложения. Сначала обновите приложение');
  for (const [t, l] of Object.entries(f.data)) if (!TABLES.includes(t as Table) || !Array.isArray(l) || l.some(r => !r || typeof r.id !== 'string')) throw new Error('Файл повреждён: данные прочитать не удалось');
  if (f.kind === 'full' && !f.data.users?.length) throw new Error('В копии нет ни одного профиля');
  if (f.kind === 'profile' && (f.user !== 'son' && f.user !== 'dad')) throw new Error('В файле не указан профиль');
  return f;
}
export async function apply(f: File365) {
  if (f.kind === 'full') { if (settings().ready) await snap('before'); await restore(f.data); return 'Данные восстановлены'; }
  if (!settings().ready) await setup({ start: f.start!, currency: f.currency ?? '₽', active: f.user!, ready: true });
  const n = await merge(f.data, f.user!); return n ? `Профиль обновлён, записей: ${n}` : 'Всё уже совпадает';
}
export const snap = (id = today()) => snaps.put({ id, at: Date.now(), json: text(full()) });
/** Автокопия раз в день */
export const auto = async () => { if (!settings().ready) return; const l = await snaps.all(); if (!l.some(s => s.id === today())) await snap(); };
export const snapshots = async () => (await snaps.all()).sort((a, b) => b.at - a.at);
