import { add, mins, now, today } from '../core/dates.ts';
import { items } from '../core/stats.ts';
import { all, dayN, endDate, mine, settings } from '../core/store.ts';
import type { UserId } from '../core/types.ts';
export const supported = () => 'Notification' in window;
export const state = () => (supported() ? Notification.permission : 'unsupported');
const sent = new Set<string>();
export async function show(title: string, body: string) {
  const o = { body, icon: './icon-192.png', badge: './icon-192.png', tag: title };
  const r = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (r) await r.showNotification(title, o); else new Notification(title, o);
}
/** Пока приложение открыто: проверяет план каждые 20 секунд */
function tick() {
  const s = settings(); if (!s.notify || state() !== 'granted' || dayN() < 1) return;
  const d = today(), t = mins(now()) + s.lead;
  for (const u of all('users')) for (const i of items(u.id, d)) {
    if (!i.time || i.done) continue; const m = mins(i.time), k = `${u.id}${d}${i.key}`;
    if (t >= m && t - m < 3 && !sent.has(k)) { sent.add(k); show(i.title, `${u.name}, ${i.time}`).catch(() => {}); }
  }
  for (const b of all('blocks')) if (b.date === d && b.src !== 'suggest' && b.cat !== 'road') { const m = mins(b.start), who = b.user === 'both' ? all('users').filter(u => !b.done[u.id]) : all('users').filter(u => u.id === b.user && !b.done[u.id]); if (who.length && t >= m && t - m < 3 && !sent.has(b.id)) { sent.add(b.id); show(b.title, `${who.map(u => u.name).join(' и ')}, ${b.start}`).catch(() => {}); } }
}
export const start = () => { setInterval(tick, 20e3); tick(); };
const esc = (s: string) => s.replace(/[\\;,]/g, x => `\\${x}`).replace(/\n/g, '\\n');
/** Календарь .ics: привычки повторяются, тренировки и события идут отдельными датами. Напоминает сам телефон */
export function ics(u: UserId, parts: { habits: boolean; sessions: boolean; events: boolean; blocks?: boolean }): string {
  const s = settings(), t = today(), end = endDate(), D = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'], out: string[] = [], dt = (d: string, h: string) => `${d.replaceAll('-', '')}T${h.replace(':', '')}00`, stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const ev = (id: string, d: string, h: string, title: string, len: number, note = '', rule = '') => { const e = Math.min(1439, mins(h) + len); out.push('BEGIN:VEVENT', `UID:${id}@levelup365`, `DTSTAMP:${stamp}`, `DTSTART:${dt(d, h)}`, `DTEND:${dt(d, `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`)}`, `SUMMARY:${esc(title)}`, ...(note ? [`DESCRIPTION:${esc(note)}`] : []), ...(rule ? [rule] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:-PT${s.lead}M`, 'END:VALARM', 'END:VEVENT'); };
  const wd = (d: string) => (new Date(`${d}T12:00`).getDay() + 6) % 7;
  if (parts.habits) for (const h of mine('habits', u)) { if (!h.on || !h.days.length || (h.end && h.end < t)) continue; let d = [h.start, t, s.start].sort()[2]; while (!h.days.includes(wd(d))) d = add(d, 1); if (d <= end) ev(h.id, d, h.time, h.title, h.minutes ?? 10, h.note, `RRULE:FREQ=WEEKLY;BYDAY=${h.days.map(x => D[x]).join(',')};UNTIL=${(h.end ?? end).replaceAll('-', '')}T235959`); }
  if (parts.sessions) for (const x of mine('sessions', u)) if (x.date >= t && x.status === 'plan') ev(x.id, x.date, x.time, x.title, x.minutes, x.note);
  if (parts.events) for (const x of mine('events', u)) if (x.date >= t) ev(x.id, x.date, x.time || '09:00', x.title, 30, x.note);
  if (parts.blocks) for (const x of mine('blocks', u)) if (x.date >= t) ev(x.id, x.date, x.start, x.title, x.min, x.note);
  const fold = (l: string) => { const b = new TextEncoder().encode(l); if (b.length <= 74) return l; let r = '', n = 0; for (const ch of l) { const k = new TextEncoder().encode(ch).length; if (n + k > 74) { r += '\r\n '; n = 1; } r += ch; n += k; } return r; };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LEVEL UP 365//RU', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:LEVEL UP 365', ...out, 'END:VCALENDAR'].map(fold).join('\r\n');
}
