import { useState, type ReactNode } from 'react';
import { Bell, ChevronRight, ClipboardList, Database, HeartHandshake, RefreshCcw, SlidersHorizontal, Target, Trash2, UserRound, Zap, Gamepad2 } from 'lucide-react';
import { wipeCoach } from '../core/coach.ts';
import { openCamera } from './Coach.tsx';
import { actions, useApp } from '../core/store.ts';
import { addDays, dayNumber, endDate, fmt } from '../core/dates.ts';
import { QUESTIONS, answerText, BLOCKS } from '../data/questions.ts';
import { Field, Full, Sheet, Toggle, ask, toast } from '../ui/kit.tsx';
import { GoalList } from './Goals.tsx';
import { PlanView, Tune } from './Plan.tsx';
import { Data } from './Data.tsx';
import { askPermission } from '../platform/notify.ts';
import { exportIcs, exportJson, native } from '../platform/backup.ts';

type View = 'info' | 'answers' | 'goals' | 'settings' | 'plan' | 'tune' | 'data' | 'promise' | null;
export function Profile() {
  const { state: s, today } = useApp();
  const [v, setV] = useState<View>(null);
  const a = s.meta.answers, close = () => setV(null);
  const Row = ({ icon, t, sub, on }: { icon: ReactNode; t: string; sub?: string; on: () => void }) => <button className="item tap" onClick={on}><span className="ico">{icon}</span><span className="body"><span className="ttl" style={{ display: 'block' }}>{t}</span>{sub && <span className="tag">{sub}</span>}</span><ChevronRight size={19} className="dim" /></button>;
  const quiz = async () => { if (await ask('Пройти квиз заново?', 'Прежние ответы уже отмечены, поменяй нужные. План обновится в конце, история и прогресс сохранятся.', 'Начать')) actions.startSurvey(true); };
  const retake = async () => { if (await ask('Пройти анкету заново?', 'Прежние ответы уже будут заполнены, поправь нужные. План обновится в конце, история и прогресс сохранятся.', 'Начать')) actions.startSurvey(true, true); };
  const reset = async () => {
    if (!await ask('Стереть все данные?', 'Прогресс, привычки, цели и ответы будут удалены с этого устройства. Сначала сохрани резервную копию.', 'Продолжить', true)) return;
    if (await ask('Точно стереть?', 'Отменить это действие нельзя.', 'Стереть всё', true)) { wipeCoach(); try { localStorage.removeItem('arena-1'); } catch { /* нечего стирать */ } actions.reset(); }
  };
  return (
    <main className="page">
      <h1>Профиль</h1>
      <button className="card hero row tap" onClick={() => setV('info')}>
        <span className="num" style={{ width: 62, height: 62, borderRadius: 20, background: '#fff', color: '#1D49CF', display: 'grid', placeItems: 'center', fontSize: 26, flex: 'none' }}>{(String(a.name ?? '').trim()[0] ?? 'F').toUpperCase()}</span>
        <span className="grow"><b className="break" style={{ fontSize: 19 }}>{String(a.name ?? '').trim() || 'Мой профиль'}</b><span className="sm" style={{ display: 'block', opacity: .85 }}>{s.meta.startDate > today ? `Старт ${fmt(s.meta.startDate, true)}` : `День ${Math.min(365, dayNumber(s.meta.startDate, today))} из 365`}</span></span><ChevronRight size={20} />
      </button>
      {s.meta.promise && <button className="card promise stack tap" onClick={() => setV('promise')}><span className="lbl">Моё обещание</span><b className="break">{s.meta.promise}</b></button>}
      <div className="stack">
        <Row icon={<UserRound size={21} />} t="Личная информация" sub={`Возраст: ${a.age}, старт ${fmt(s.meta.startDate, true)}`} on={() => setV('info')} />
        <Row icon={<Target size={21} />} t="Мои цели" sub={`Достигнуто ${s.goals.filter(g => g.done).length} из ${s.goals.length}`} on={() => setV('goals')} />
        <Row icon={<ClipboardList size={21} />} t="Мой план" sub="Этапы, цели и задачи" on={() => setV('plan')} />
        <Row icon={<SlidersHorizontal size={21} />} t="Изменить план" sub="Направления, нагрузка, режим" on={() => setV('tune')} />
        <Row icon={<Zap size={21} />} t="Пройти квиз заново" sub="Пара минут, только варианты" on={quiz} />
        <Row icon={<RefreshCcw size={21} />} t="Пройти анкету заново" sub="Подробная, по желанию" on={retake} />
        <Row icon={<Bell size={21} />} t="Настройки" sub="Напоминания, анимации, дата начала" on={() => setV('settings')} />
        <Row icon={<Database size={21} />} t="Данные и копии" sub="Резервная копия, перенос, экспорт" on={() => setV('data')} />
        <Row icon={<HeartHandshake size={21} />} t="Мои ответы" sub="Всё, что ты рассказал о себе" on={() => setV('answers')} />
        {!native && <Row icon={<Gamepad2 size={21} />} t="Игры" sub="Бокс и спорт перед камерой" on={() => openCamera('games')} />}
      </div>
      <button className="btn danger" onClick={reset}><Trash2 size={19} />Стереть все данные</button>
      <p className="center dim xs">FORGED 3.0. Работает без интернета, аккаунта и подписок.</p>
      {v === 'info' && <Info onClose={close} />}
      {v === 'promise' && <Promise2 onClose={close} />}
      {v === 'goals' && <Full title="Мои цели" onClose={close}><GoalList /></Full>}
      {v === 'plan' && <PlanView onClose={close} />}
      {v === 'tune' && <Tune onClose={close} />}
      {v === 'data' && <Data onClose={close} />}
      {v === 'settings' && <SettingsView onClose={close} />}
      {v === 'answers' && <Full title="Мои ответы" onClose={close}>{BLOCKS.map((b, i) => { const qs = QUESTIONS.filter(q => q.block === i && a[q.id] !== undefined); return qs.length > 0 && <section className="card stack" key={b}><h2>{b}</h2>{qs.map(q => <div key={q.id}><p className="mut sm">{q.title}</p><p className="break">{answerText(q, a)}</p></div>)}</section>; })}<button className="btn ghost" onClick={() => { close(); retake(); }}>Изменить ответы</button></Full>}
    </main>
  );
}

function Info({ onClose }: { onClose: () => void }) {
  const { state: s } = useApp();
  const [name, setName] = useState(String(s.meta.answers.name ?? '')), [age, setAge] = useState(String(s.meta.answers.age ?? '')), [future, setFuture] = useState(String(s.meta.answers.future ?? ''));
  const n = Number(age), ok = n >= 7 && n <= 100;
  const save = () => { actions.info({ name: name.trim(), age, future }); toast('Сохранено'); onClose(); };
  return <Sheet title="Личная информация" onClose={onClose}>
    <Field label="Имя"><input className="inp" value={name} maxLength={60} onChange={e => setName(e.target.value)} /></Field>
    <Field label="Возраст"><input className="inp" inputMode="numeric" value={age} onChange={e => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} /></Field>
    <Field label="Каким я вижу себя через год"><textarea className="inp" value={future} maxLength={600} onChange={e => setFuture(e.target.value)} /></Field>
    <p className="dim xs">Новый возраст повлияет на нагрузку после пересборки плана.</p>
    <button className="btn" disabled={!ok} onClick={save}>Сохранить</button>
  </Sheet>;
}
function Promise2({ onClose }: { onClose: () => void }) {
  const { state: s } = useApp();
  const [t, setT] = useState(s.meta.promise);
  return <Sheet title="Моё обещание" onClose={onClose}><Field label="Обещание себе"><textarea className="inp" value={t} maxLength={240} onChange={e => setT(e.target.value)} /></Field><button className="btn" disabled={!t.trim()} onClick={() => { actions.promise(t.trim()); onClose(); }}>Сохранить</button></Sheet>;
}

function SettingsView({ onClose }: { onClose: () => void }) {
  const { state: s, today } = useApp();
  const c = s.meta.settings;
  const notif = async (v: boolean) => {
    if (v && !await askPermission()) { toast('Уведомления запрещены. Разреши их для FORGED в настройках телефона.'); return; }
    actions.settings({ notifications: v });
  };
  const start = async (d: string) => {
    if (!d || d > addDays(today, 365) || d === s.meta.startDate) return;
    if (dayNumber(d, today) > 365) { toast('С этой даты прошло больше года. Выбери более позднюю.'); return; }
    if (await ask('Изменить дату начала?', `Программа начнётся ${fmt(d, true)} и закончится ${fmt(endDate(d), true)}. ${d > today ? 'До старта приложение покажет обратный отсчёт. Отметки, сделанные раньше этой даты, не войдут в статистику.' : `Сегодня станет днём ${dayNumber(d, today)}.`}`, 'Изменить')) actions.startDate(d);
  };
  return <Full title="Настройки" onClose={onClose}>
    <section className="card stack"><h2>Напоминания</h2>
      <Toggle on={c.notifications} set={notif} label="Уведомления" sub={native ? 'Работают без интернета, даже когда приложение закрыто' : 'В этой версии приходят, пока приложение открыто'} />
      {c.notifications && native && <div className="row"><div className="grow"><Field label="Утром"><input className="inp" type="time" value={c.morning} onChange={e => e.target.value && actions.settings({ morning: e.target.value })} /></Field></div><div className="grow"><Field label="Вечером"><input className="inp" type="time" value={c.evening} onChange={e => e.target.value && actions.settings({ evening: e.target.value })} /></Field></div></div>}
      {!native && <><p className="mut sm">Чтобы телефон напоминал при закрытом приложении, перенеси расписание в системный календарь.</p><button className="btn ghost" onClick={() => exportIcs().then(ok => ok && toast('Файл календаря готов'))}>Перенести в календарь</button></>}
    </section>
    <section className="card stack"><h2>Интерфейс</h2>
      <Toggle on={c.motion} set={motion => actions.settings({ motion })} label="Анимации" />
      <Toggle on={c.haptics} set={haptics => actions.settings({ haptics })} label="Вибрация при отметках" />
    </section>
    <section className="card stack"><h2>Программа</h2><Field label="Дата начала"><input className="inp" type="date" max={addDays(today, 365)} value={s.meta.startDate} onChange={e => start(e.target.value)} /></Field><p className="mut sm">Завершение: {fmt(endDate(s.meta.startDate), true)}</p></section>
    <button className="btn ghost" onClick={() => exportJson().then(ok => ok && toast('Копия создана'))}>Создать резервную копию</button>
  </Full>;
}
