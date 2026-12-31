import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { AppState, Habit } from '../core/types.ts';
import { coach } from '../core/coach.ts';
import { actions, dayStat, defaultSettings, getSnap } from '../core/store.ts';
import { getBackup, putBackup } from '../core/db.ts';
import { addDays, endDate, todayIso, weekday, dayNumber } from '../core/dates.ts';
import { STAGES } from '../data/areas.ts';

export const native = Capacitor.isNativePlatform();

export const serialize = (s: AppState) => JSON.stringify({ app: 'FORGED', schema: 1, exportedAt: new Date().toISOString(), data: s, coach: coach() });

const DATE = /^\d{4}-\d\d-\d\d$/;
export function parseBackup(text: string): AppState {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error('Это не файл резервной копии: содержимое не читается.'); }
  const d = j?.data;
  if (j?.app !== 'FORGED' || !d) throw new Error('Этот файл создан не приложением FORGED.');
  if (j.schema !== 1) throw new Error('Копия создана более новой версией приложения. Сначала обнови FORGED.');
  const ok = DATE.test(d.meta?.startDate) && typeof d.meta.answers === 'object'
    && ['habits', 'schedule', 'goals', 'log'].every(k => Array.isArray(d[k])) && typeof d.days === 'object' && d.days
    && (!d.meta.onboarded || (Array.isArray(d.plan?.stages) && d.plan.stages.length === 4 && d.plan.params))
    && d.habits.every((h: any) => h.id && Array.isArray(h.days) && DATE.test(h.from))
    && Object.entries(d.days).every(([k, v]: any) => DATE.test(k) && v?.habits && v?.sessions);
  if (!ok) throw new Error('Файл копии повреждён или неполный. Текущие данные не изменены.');
  return { ...d, draft: null, meta: { ...d.meta, settings: { ...defaultSettings, ...d.meta.settings } } };
}

const base64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
/** Отдаёт файл пользователю. false — пользователь отменил отправку */
export async function deliver(name: string, text: string | Blob, mime: string): Promise<boolean> {
  if (native) {
    const { uri } = await Filesystem.writeFile(typeof text === 'string' ? { path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 } : { path: name, data: await base64(text), directory: Directory.Cache });
    try { await Share.share({ title: name, files: [uri], dialogTitle: 'Куда сохранить файл' }); return true; }
    catch (e: any) { if (/cancel/i.test(String(e?.message))) return false; throw e; }
  }
  const file = new File([text], name, { type: mime });
  if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e: any) { if (e?.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

export async function exportJson() {
  const ok = await deliver(`FORGED-копия-${todayIso()}.json`, serialize(getSnap().state), 'application/json');
  if (ok) actions.settings({ lastBackup: Date.now() });
  return ok;
}

export async function exportCsv() {
  const { state: s, today } = getSnap();
  const q = (x: unknown) => { let v = String(x ?? ''); if (/^[=+\-@]/.test(v)) v = `'${v}`; return `"${v.replace(/"/g, '""')}"`; };
  const rows = [['Дата', 'День', 'Выполнено, %', 'Привычки', 'Привычек всего', 'Задачи', 'Задач всего', 'Занятия', 'Занятий всего', 'День отдыха', 'Заметка']];
  const end = endDate(s.meta.startDate);
  for (let d = s.meta.startDate; d <= today && d <= end; d = addDays(d, 1)) {
    const x = dayStat(s, d);
    rows.push([d, dayNumber(s.meta.startDate, d), x.pct, ...x.h, ...x.t, ...x.s, x.rest ? 'да' : '', s.days[d]?.note ?? ''].map(String));
  }
  return deliver(`FORGED-история-${todayIso()}.csv`, '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv');
}

/** Календарь .ics: напоминания в системном календаре работают даже при закрытом приложении */
export function buildIcs(s: AppState, today: string): string {
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FORGED//RU', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:FORGED'];
  const esc = (x: string) => x.replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
  const BY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const dt = (d: string, t: string) => `${d.replace(/-/g, '')}T${t.replace(':', '')}00`;
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const start = s.meta.startDate, end = endDate(start);
  const ev = (id: string, title: string, note: string, t: string, dur: number, before: number, from: string, to: string, days?: number[]) => {
    let d = from < today ? today : from;
    if (days) while (d <= to && !days.includes(weekday(d))) d = addDays(d, 1);
    if (d > to) return;
    out.push('BEGIN:VEVENT', `UID:${id}@forged`, `DTSTAMP:${stamp}`, `DTSTART:${dt(d, t)}`, `DURATION:PT${dur}M`, `SUMMARY:${esc(title)}`);
    if (note) out.push(`DESCRIPTION:${esc(note)}`);
    if (days) out.push(`RRULE:FREQ=WEEKLY;BYDAY=${days.map(x => BY[x]).join(',')};UNTIL=${dt(to, '23:59')}`);
    out.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:-PT${before}M`, 'END:VALARM', 'END:VEVENT');
  };
  for (const x of s.schedule) {
    if (!x.reminder) continue;
    if (x.date) { ev(x.id, x.title, x.note ?? '', x.start, x.duration, x.before, x.date, x.date); continue; }
    const st = x.stage ? STAGES[x.stage - 1] : null;
    ev(x.id, x.title, x.note ?? '', x.start, x.duration, x.before, x.from ?? (st ? addDays(start, st.from - 1) : start), st ? addDays(start, st.to - 1) : end, x.days);
  }
  for (const h of s.habits as Habit[]) if (h.reminder && h.time && !h.archivedOn) ev(h.id, h.title, h.note ?? '', h.time, 10, 0, h.from, end, h.days);
  out.push('END:VCALENDAR');
  // RFC 5545: строка не длиннее 75 байт
  const enc = new TextEncoder();
  return out.map(l => { let r = '', n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 73) { r += '\r\n '; n = 1; } r += c; n += b; } return r; }).join('\r\n') + '\r\n';
}
export const exportIcs = () => { const { state, today } = getSnap(); return deliver('FORGED-расписание.ics', buildIcs(state, today), 'text/calendar'); };

/** Автокопия раз в день: внутри базы и, на телефоне, отдельным файлом в «Документы/FORGED» */
export async function autoBackup() {
  const { state } = getSnap();
  if (!state.meta.onboarded) return;
  const key = `auto-${weekday(todayIso())}`;
  try {
    const last = await getBackup('auto-date');
    if (last === todayIso()) return;
    const text = serialize(state);
    await putBackup(key, text);
    await putBackup('auto-latest', text);
    await putBackup('auto-date', todayIso());
    if (native) {
      const w = (directory: Directory) => Filesystem.writeFile({ path: `FORGED/forged-${key}.json`, data: text, directory, encoding: Encoding.UTF8, recursive: true });
      await w(Directory.Documents).catch(() => w(Directory.Data));
    }
  } catch (e) { console.warn('Автокопия не создана', e); }
}
export const latestAuto = () => getBackup('auto-latest');
