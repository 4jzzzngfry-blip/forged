import { useEffect, useState } from 'react';
import { CalendarDays, ChartNoAxesColumnIncreasing, PersonStanding, UserRound } from 'lucide-react';
import { App as Cap } from '@capacitor/app';
import { actions, getSnap, tick, useApp } from './core/store.ts';
import { dayNumber, fmt, stageOf } from './core/dates.ts';
import { STAGES } from './data/areas.ts';
import { Overlays, Sheet, goBack, toast } from './ui/kit.tsx';
import { TimerHost } from './ui/Timer.tsx';
import { Building, Welcome } from './screens/Welcome.tsx';
import { Survey } from './screens/Survey.tsx';
import { Home } from './screens/Home.tsx';
import { Coach } from './screens/Coach.tsx';
import { Habits } from './screens/Habits.tsx';
import { Schedule } from './screens/Schedule.tsx';
import { Progress } from './screens/Progress.tsx';
import { Profile } from './screens/Profile.tsx';
import { PlanView } from './screens/Plan.tsx';
import { autoBackup, native } from './platform/backup.ts';
import { askPermission, syncNotifications, webReminders } from './platform/notify.ts';

const TABS = [['home', 'Тренер', PersonStanding], ['day', 'Мой день', CalendarDays], ['progress', 'Прогресс', ChartNoAxesColumnIncreasing], ['profile', 'Профиль', UserRound]] as const;
type Tab = typeof TABS[number][0];
/** Адрес с #day сразу открывает «Мой день» */
const START: Tab = location.hash === '#day' ? 'day' : 'home';
const PARTS = [['today', 'Сегодня'], ['habits', 'Привычки'], ['schedule', 'Расписание']] as const;

export function App() {
  const { state: s, today, ready, error } = useApp();
  const [tab, setTab] = useState<Tab>(START), [part, setPart] = useState<typeof PARTS[number][0]>('today'), [plan, setPlan] = useState(false), [building, setBuilding] = useState(false);

  useEffect(() => {
    const wake = () => { if (document.visibilityState === 'visible') { tick(); autoBackup(); syncNotifications(); } };
    document.addEventListener('visibilitychange', wake);
    const t = setInterval(tick, 15000);
    const stop = webReminders(d => { toast(`${d.title}. ${d.body}`); if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.getRegistration().then(r => r?.showNotification(d.title, { body: d.body, icon: './icon-192.png' })); });
    return () => { document.removeEventListener('visibilitychange', wake); clearInterval(t); stop(); };
  }, []);
  useEffect(() => {
    if (!native) return;
    const h = Cap.addListener('backButton', () => { if (goBack()) return; setTab(t => { if (t === 'home') Cap.minimizeApp(); return 'home'; }); });
    return () => { h.then(x => x.remove()); };
  }, []);
  useEffect(() => { if (ready) syncNotifications(); }, [ready, s.schedule, s.habits, s.days, s.meta.settings, s.meta.startDate, today]);
  useEffect(() => { if (ready && s.meta.onboarded) autoBackup(); }, [ready, today, s.meta.onboarded]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, part, s.meta.onboarded]);

  if (!ready) return <div className="glow" />;
  const cls = s.meta.settings.motion ? '' : 'still';
  document.body.className = cls;

  const finish = () => {
    const first = !s.meta.onboarded;
    actions.finishSurvey();
    setBuilding(false); setTab(START); setPlan(true);
    toast(first ? getSnap().state.meta.startDate > today ? `План готов. Старт ${fmt(getSnap().state.meta.startDate)}!` : 'План готов. Это твой первый день!' : 'План обновлён');
    if (first && native) askPermission().then(ok => ok && actions.settings({ notifications: true }));
  };

  let body;
  if (building) body = <Building done={finish} />;
  else if (s.draft) body = <Survey onDone={() => setBuilding(true)} />;
  else if (!s.meta.onboarded) body = <Welcome />;
  else {
    const st = stageOf(Math.min(365, dayNumber(s.meta.startDate, today)));
    body = <div className="app">
      {tab === 'home' && <Coach openDay={() => { setPart('today'); setTab('day'); }} />}
      {tab === 'day' && <><div className="parts" aria-label="Мой день">{PARTS.map(([id, t]) => <button key={id} className={part === id ? 'on' : ''} aria-pressed={part === id} onClick={() => setPart(id)}>{t}</button>)}</div>{part === 'today' ? <Home openPlan={() => setPlan(true)} /> : part === 'habits' ? <Habits /> : <Schedule />}</>}
      {tab === 'progress' && <Progress />}
      {tab === 'profile' && <Profile />}
      <nav className="nav" aria-label="Разделы">{TABS.map(([id, t, I]) => <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><I size={21} strokeWidth={2.2} />{t}</button>)}</nav>
      {plan && <PlanView onClose={() => setPlan(false)} />}
      {(s.meta.settings.seenStage ?? 1) < st && <NewStage no={st} />}
    </div>;
  }
  return <><div className="glow" />{error && <div role="alert" style={{ background: '#7A1F2B', padding: 'calc(var(--top) + 10px) 18px 10px', fontSize: 14, fontWeight: 600 }}>{error}</div>}{body}{s.meta.onboarded && !s.draft && !building && <TimerHost />}<Overlays /></>;
}

function NewStage({ no }: { no: 1 | 2 | 3 | 4 }) {
  const { state: s } = useApp();
  const st = STAGES[no - 1], ok = () => actions.settings({ seenStage: no });
  const goals = s.plan!.stages[no - 2]?.goals ?? [];
  return <Sheet title={`Этап ${no} начинается`} onClose={ok}>
    <section className="card hero stack"><h2>{st.title}</h2><p className="sm">{st.focus}</p></section>
    <p className="mut">На прошлом этапе выполнено целей: {goals.filter(g => g.done).length} из {goals.length}. Незакрытые можно отметить в полном плане.</p>
    {s.meta.answers.future && <p className="break">Помни, к чему идёшь: «{s.meta.answers.future}»</p>}
    <button className="btn" onClick={ok}>Продолжить путь</button>
  </Sheet>;
}
