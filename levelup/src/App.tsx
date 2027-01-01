import { useEffect, useState } from 'react';
import { isLoaded, loadError, me, other, seal, settings, setup, useDB, user } from './core/store.ts';
import { today } from './core/dates.ts';
import { Btn, Icon, Ic, Page, Toasts, go, toast, useRoute } from './ui/kit.tsx';
import { auto } from './platform/backup.ts';
import { Onboarding } from './screens/Onboarding.tsx';
import { Ava, Plan, Today } from './screens/Today.tsx';
import { Morning } from './screens/Morning.tsx';
import { Fitness, RunPage, SessionPage } from './screens/Fitness.tsx';
import { Food, RecipePage, Shop, Week } from './screens/Food.tsx';
import { Health } from './screens/Health.tsx';
import { Mind } from './screens/Mind.tsx';
import { Money } from './screens/Money.tsx';
import { Calendar } from './screens/Calendar.tsx';
import { HabitPage, Habits } from './screens/Habits.tsx';
import { Progress, Together } from './screens/Progress.tsx';
import { MyPlan } from './screens/MyPlan.tsx';
import { AddUser, EditSurvey, Settings } from './screens/Settings.tsx';
import type { UserId } from './core/types.ts';

const SEC = [['calendar', 'calendar', 'blue', 'Календарь', 'Весь 2027 год'], ['morning', 'sunrise', 'orange', 'Утро', 'Программа по шагам'], ['fit', 'dumbbell', 'green', 'Тренировки', 'Программа и история'], ['food', 'utensils', 'red', 'Питание', 'Рецепты и продукты'], ['health', 'heart', 'pink', 'Здоровье', 'Сон, вода, энергия'], ['mind', 'brain', 'purple', 'Мышление', 'Книги, навыки, дневник'], ['money', 'wallet', 'yellow', 'Финансы', 'Накопления и уроки'], ['habits', 'repeat', 'teal', 'Привычки', 'Всё можно изменить'], ['plan', 'map', 'blue', 'План года', '365 шагов и этапы'], ['settings', 'settings', 'indigo', 'Настройки', 'Копии и напоминания']] as const;
const TABS = [['', 'home', 'Сегодня'], ['my', 'wand', 'Мой план'], ['more', 'grid', 'Разделы'], ['progress', 'chart', 'Прогресс'], ['together', 'users', 'Вместе']] as const;
const pick = <T extends string>(x: string | undefined, l: readonly T[]) => l.find(y => y === x);
const More = () => <Page title="Разделы"><div className="tiles">{SEC.map(([p, i, c, t, s]) => <a key={p} className="tile" href={`#/${p}`}><Ic n={i} color={c} /><div><b>{t}</b><small>{s}</small></div></a>)}</div></Page>;
function Screen({ r }: { r: string[] }) {
  const [a, b, c] = r;
  switch (a) {
    case '': case undefined: return <Today />;
    case 'more': return <More />; case 'my': return <MyPlan week={b === 'week'} date={b === 'week' ? c : b} />; case 'morning': return <Morning />;
    case 'plan': return <Page title="План года" up="more"><Plan key={b} date={b} /></Page>;
    case 'fit': return b === 'session' && c ? <SessionPage id={c} /> : <Fitness tab={pick(b, ['plan', 'lib', 'ex', 'log'] as const)} />;
    case 'food': return b === 'r' && c ? <RecipePage key={c} id={c} /> : b === 'week' ? <Week /> : b === 'shop' ? <Shop /> : <Food tab={pick(b, ['breakfast', 'lunch', 'dinner', 'snack', 'smoothie', 'easy', 'fav'] as const)} />;
    case 'health': return <Health tab={pick(b, ['day', 'charts', 'hygiene', 'pills'] as const)} />;
    case 'mind': return <Mind tab={pick(b, ['goals', 'books', 'english', 'skills', 'diary', 'evening'] as const)} />;
    case 'money': return <Money tab={pick(b, ['save', 'log', 'learn', 'joint'] as const)} />;
    case 'calendar': return <Calendar date={b} />;
    case 'habits': return b && b !== 'group' ? <HabitPage id={b} /> : <Habits group={b === 'group' ? c as 'morning' : undefined} />;
    case 'progress': return <Progress key={b === 'all' ? '' : b} tab={pick(b, ['all', 'week', 'month'] as const)} at={c} />;
    case 'together': return <Together />; case 'settings': return <Settings />;
    default: return <Page title="Страница не найдена"><Btn onClick={() => go('')}>На главную</Btn></Page>;
  }
}
/** Сообщения живут отдельно от экранов, поэтому не пропадают при переходах */
export const App = () => <><Body /><Toasts /></>;
function Body() {
  useDB(); const r = useRoute(), key = r.slice(0, r[0] === 'calendar' || r[0] === 'my' ? 1 : r[0] === 'food' || r[0] === 'fit' || r[0] === 'habits' ? 3 : 2).join('/'), [d, setD] = useState(today());
  useEffect(() => { scrollTo(0, 0); }, [key]);
  // Полночь: закрываем вчерашний день и открываем новый
  useEffect(() => { const f = () => { const t = today(); if (t !== d && settings().ready) { seal(); auto().catch(() => {}); setD(t); } }; const i = setInterval(f, 15e3); document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f); }; }, [d]);
  if (loadError()) return <div className="ob"><div className="body" style={{ justifyContent: 'center' }}><h1>Не удалось открыть базу данных</h1><p className="mut">Проверьте, что браузер не в режиме инкогнито и на устройстве есть свободное место. Данные не удалены.</p><Btn onClick={() => location.reload()}>Повторить</Btn></div></div>;
  if (!isLoaded()) return null;
  if (!settings().ready) return <Onboarding />;
  const u = me(), o = other(u.id);
  if (r[0] === 'settings' && r[1] === 'survey') return <EditSurvey />;
  if (r[0] === 'settings' && r[1] === 'add' && (r[2] === 'son' || r[2] === 'dad')) return <AddUser id={r[2] as UserId} />;
  if (r[0] === 'fit' && r[1] === 'run' && r[2]) return <RunPage key={r[2]} id={r[2]} />;
  const cur = (p: string) => (r[0] === p ? 'page' as const : undefined), sub = SEC.some(s => s[0] === r[0]);
  return <div className="app"><nav className="side" aria-label="Разделы"><div className="logo">LEVEL UP <em>365</em></div>{TABS.filter(t => t[0] !== 'more').map(([p, i, t]) => <a key={p} href={`#/${p}`} aria-current={cur(p)}><Icon n={i} />{t}</a>)}<div style={{ height: 12 }} />{SEC.map(([p, i, , t]) => <a key={p} href={`#/${p}`} aria-current={cur(p)}><Icon n={i} />{t}</a>)}<span className="sp" />{user(o) && <button className="btn sec2" onClick={() => { setup({ active: o }); toast(`Профиль: ${user(o)!.name}`); }}><Ava u={o} sm />{user(o)!.name}</button>}</nav>
    <main key={`${u.id}/${key}/${d}`}><Screen r={r} /></main><nav className="tabs" aria-label="Основное меню">{TABS.map(([p, i, t]) => <a key={p} href={`#/${p}`} aria-current={cur(p) ?? (p === 'more' && sub ? 'page' : undefined)}><Icon n={i} s={24} />{t}</a>)}</nav></div>;
}
