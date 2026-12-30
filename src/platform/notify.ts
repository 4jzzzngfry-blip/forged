import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import type { AppState } from '../core/types.ts';
import { getSnap, habitsFor, itemsFor } from '../core/store.ts';
import { addDays, dayNumber, parse, toMin, todayIso } from '../core/dates.ts';
import { native } from './backup.ts';

export interface Due { at: Date; title: string; body: string }

/** Ближайшие напоминания из расписания и привычек */
export function upcoming(s: AppState, from: Date, days: number): Due[] {
  const out: Due[] = [];
  const add = (date: string, min: number, title: string, body: string) => {
    const at = parse(date);
    at.setHours(0, min, 0, 0);
    if (at > from) out.push({ at, title, body });
  };
  const t0 = todayIso();
  for (let i = 0; i < days; i++) {
    const d = addDays(t0, i), r = s.days[d];
    if (r?.rest) continue;
    for (const x of itemsFor(s, d)) if (x.reminder && !r?.sessions[x.id]) add(d, toMin(x.start) - x.before, x.title, x.before ? `Начало в ${x.start}` : x.note ?? 'Пора');
    for (const h of habitsFor(s, d)) if (h.reminder && h.time && !r?.habits[h.id]) add(d, toMin(h.time), h.title, 'Привычка ждёт отметки');
  }
  return out.sort((a, b) => +a.at - +b.at);
}

export async function askPermission(): Promise<boolean> {
  if (native) {
    const ok = (await LocalNotifications.requestPermissions()).display === 'granted';
    return ok;
  }
  if (!('Notification' in window)) return false;
  return (await Notification.requestPermission()) === 'granted';
}

let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> = Promise.resolve();
export function syncNotifications() {
  if (!native) return;
  clearTimeout(timer);
  timer = setTimeout(() => { running = running.then(run).catch(e => console.warn('Уведомления', e)); }, 800);
}
async function run() {
  const { state: s, today } = getSnap();
  const old = await LocalNotifications.getPending();
  if (old.notifications.length) await LocalNotifications.cancel({ notifications: old.notifications.map(n => ({ id: n.id })) });
  const day = dayNumber(s.meta.startDate, today);
  if (!s.meta.onboarded || !s.meta.settings.notifications || day > 365) return;
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
  await LocalNotifications.createChannel?.({ id: 'forged', name: 'Напоминания FORGED', importance: 4, visibility: 1 }).catch(() => {});
  const at = (t: string) => { const m = toMin(t); return { hour: Math.floor(m / 60), minute: m % 60 }; };
  const base = { channelId: 'forged', smallIcon: 'ic_stat_forged', iconColor: '#2F6BFF' };
  // Утро и вечер повторяются без участия приложения, даже если его долго не открывали
  const list: LocalNotificationSchema[] = [
    { ...base, id: 1, title: 'План на сегодня готов', body: 'Открой FORGED и начни с главного.', schedule: { on: at(s.meta.settings.morning), allowWhileIdle: true } },
    { ...base, id: 2, title: 'Как прошёл день?', body: 'Отметь привычки и задачи, это займёт минуту.', schedule: { on: at(s.meta.settings.evening), allowWhileIdle: true } },
  ];
  const cap = Capacitor.getPlatform() === 'ios' ? 58 : 200;
  upcoming(s, new Date(), 21).slice(0, cap).forEach((x, i) => list.push({ ...base, id: 100 + i, title: x.title, body: x.body, schedule: { at: x.at, allowWhileIdle: true } }));
  await LocalNotifications.schedule({ notifications: list });
}

/** Веб-версия: напоминания, пока приложение открыто */
export function webReminders(show: (d: Due) => void) {
  if (native) return () => {};
  let last = new Date();
  const t = setInterval(() => {
    const now = new Date(), { state: s } = getSnap();
    if (s.meta.onboarded && s.meta.settings.notifications && +now - +last < 600000)
      upcoming(s, last, 1).filter(x => x.at <= now).forEach(show);
    last = now;
  }, 20000);
  return () => clearInterval(t);
}

export function buzz(strong = false) {
  if (!getSnap().state.meta.settings.haptics) return;
  if (native) Haptics.impact({ style: strong ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => {});
  else navigator.vibrate?.(strong ? 25 : 10);
}
