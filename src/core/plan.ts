/**
 * Движок плана FORGED. Чистые функции без сети и без ИИ:
 * ответы анкеты → параметры → этапы, привычки, расписание, задачи каждого дня.
 */
import type { Answers, Category, Goal, Habit, Plan, PlanParams, PoolTask, ScheduleItem, Stage, StageNo, Task } from './types.ts';
import { AREA, AREAS, STAGES } from '../data/areas.ts';
import { LANGS, SPORTS, SUBJECTS, busyDay } from '../data/questions.ts';
import { doubleDays, slotsOf } from './slots.ts';
import { addDays, dayNumber, duration, fromMin, stageOf, toMin, weekday } from './dates.ts';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const vals = (a: Answers, id: string): string[] => a[id]?.v ?? [];
const one = (a: Answers, id: string): string | undefined => vals(a, id)[0];
const own = (a: Answers, id: string): string => (a[id]?.own ?? '').trim();
const has = (a: Answers, id: string, v: string) => vals(a, id).includes(v);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const names = (a: Answers, id: string, opts: { v: string; t: string }[]) => {
  const t = vals(a, id).map(v => opts.find(x => x.v === v)?.t ?? v);
  return own(a, id) ? [...t, own(a, id)] : t;
};
export const ageOf = (a: Answers) => clamp(Number(a.age) || 18, 7, 100);

/** Рекомендуемая длительность сна по возрасту, минуты */
export const sleepNeed = (age: number) => age <= 12 ? 600 : age <= 17 ? 540 : 480;

/** Верхние границы нагрузки: возраст, опыт, здоровье */
export function trainingLimits(a: Answers) {
  const age = ageOf(a);
  const careful = has(a, 'consider', 'health');
  const byAge = age < 13 ? { days: 4, min: 45 } : age < 18 ? { days: 5, min: 75 } : age < 60 ? { days: 5, min: 90 } : { days: 4, min: 45 };
  return careful ? { days: Math.min(3, byAge.days), min: Math.min(30, byAge.min) } : byAge;
}

/** Тренировки, которые пользователь назвал сам. Их время, дни и длительность план не меняет */
export const ownTraining = (a: Answers) => one(a, 'sportNow') === 'never' ? [] : slotsOf(a, 'trainAt');

export function deriveParams(a: Answers): PlanParams {
  const areas = vals(a, 'areas').filter(x => AREA[x]);
  if ((vals(a, 'langs').length || own(a, 'langs')) && !areas.includes('languages')) areas.push('languages');
  if (['zero', 'cont'].includes(one(a, 'code') ?? '') && !areas.includes('coding')) areas.push('coding');
  if (one(a, 'grades') === 'yes' && !areas.includes('school')) areas.push('school');
  if (!areas.length) areas.push('discipline', 'habits');

  const free = Number(one(a, 'free') ?? 90);
  let tasks = free <= 20 ? 2 : free <= 90 ? 3 : free <= 150 ? 4 : 5;
  if (one(a, 'dayType') === 'packed') tasks--;
  if (has(a, 'consider', 'gentle')) tasks--;
  if (has(a, 'consider', 'hard')) tasks++;
  if (Number(a.selfDisc ?? 5) <= 3) tasks--;
  const lim = trainingLimits(a);

  const now = Number(one(a, 'sportFreq') ?? 0);
  const never = one(a, 'sportNow') === 'never';
  const mine = ownTraining(a).reduce((n, x) => n + x.days.length, 0);
  const picked = (a.trainAt?.days ?? []).length;
  const workouts = never ? 0 : mine || clamp(picked || (now ? now + 1 : 3), 2, lim.days);

  return {
    areas,
    tasksPerDay: clamp(tasks, 1, 6),
    lightWeekends: has(a, 'consider', 'weekend'),
    workoutsPerWeek: workouts,
    workoutMinutes: clamp(Number(one(a, 'sportMin') ?? 30), 10, lim.min),
    studyMinutes: clamp(Number(one(a, 'studyMin') ?? 30), 0, 180),
    wake: a.wake ?? '07:00',
    bed: a.bed ?? '23:00',
  };
}

/** Плавный сдвиг отбоя: треть пути на 1-м этапе, две трети на 2-м, цель на 3-м */
export function bedTargets(p: PlanParams, age: number): string[] {
  const wake = toMin(p.wake);
  let bed = toMin(p.bed);
  if (bed <= wake) bed += 1440;
  const ideal = wake + 1440 - sleepNeed(age);
  const gap = Math.max(0, bed - ideal);
  const r5 = (n: number) => Math.round(n / 5) * 5;
  return [1 / 3, 2 / 3, 1, 1].map(k => fromMin(r5(bed - gap * k)));
}

/** Сколько тренировок и по сколько минут на каждом этапе */
export function trainingRamp(p: PlanParams, a: Answers): { n: number; min: number }[] {
  if (!p.workoutsPerWeek) return [1, 2, 3, 4].map(() => ({ n: 0, min: 0 }));
  const lim = trainingLimits(a);
  const n = Math.min(p.workoutsPerWeek, lim.days);
  const now = Number(one(a, 'sportFreq') ?? 0);
  const m = Math.min(p.workoutMinutes, lim.min);
  const coach = one(a, 'coach') === 'yes';
  // С тренером число занятий определяет тренер — берём как есть
  const first = coach && now ? Math.min(n, now) : clamp(now || 2, 1, n);
  const r5 = (x: number) => Math.max(10, Math.round(x / 5) * 5);
  const beginner = now < 2 && !coach;
  return [
    { n: first, min: beginner ? r5(m * 0.6) : r5(m * (coach ? 1 : 0.85)) },
    { n: Math.min(n, first + 1), min: beginner ? r5(m * 0.8) : m },
    { n, min: m },
    { n, min: m },
  ];
}

const SPORT_FOCUS: Record<string, [string, string, string, string]> = {
  martial: ['стойка, перемещения, базовая техника', 'связки и координация', 'техника в движении, выносливость', 'тактика и стабильная техника'],
  gym: ['техника базовых движений с лёгким весом', 'всё тело, умеренный вес', 'плавный рост нагрузки, запас 2–3 повтора', 'циклы: 3 недели работы, 1 лёгкая'],
  swim: ['дыхание и положение тела', 'техника гребка, короткие отрезки', 'длинные спокойные отрезки', 'разные стили и ровный темп'],
  run: ['чередуй бег и ходьбу', 'лёгкий бег в разговорном темпе', 'одна длинная спокойная пробежка в неделю', 'ровный темп и своя дистанция'],
  bike: ['лёгкое катание, посадка', 'ровный темп', 'более длинные маршруты', 'разнообразный рельеф'],
  home: ['приседания, отжимания в упрощении, корпус', 'круговая тренировка без спешки', 'сложнее варианты упражнений', 'свой комплекс и поддержание формы'],
  team: ['базовые навыки, координация', 'игра и командное взаимодействие', 'скорость решений, выносливость', 'стабильная игровая практика'],
};
const SKILL_TASKS: Record<string, string> = {
  strength: 'Сделай 2 подхода упражнения на силу с идеальной техникой', endurance: 'Добавь 10 минут спокойной работы на выносливость',
  flex: 'Растяни основные группы мышц 10 минут', speed: 'Сделай 5 коротких ускорений после хорошей разминки', coord: 'Поработай над балансом и координацией 5 минут',
  tech: 'Разбери одно техническое движение в медленном темпе', posture: 'Сделай комплекс для осанки 7 минут',
};

/** Равномерно раскладывает n тренировок по неделе, оставляя дни восстановления */
const SPREAD: Record<number, number[]> = { 1: [2], 2: [1, 4], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 3, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
export function pickDays(n: number, wanted: number[]): number[] {
  if (!n) return [];
  if (!wanted.length) return SPREAD[clamp(n, 1, 6)];
  const w = [...new Set(wanted)].sort((x, y) => x - y);
  if (w.length <= n) {
    const rest = [...SPREAD[clamp(n, 1, 6)], 0, 1, 2, 3, 4, 5].filter(d => !w.includes(d));
    return [...w, ...new Set(rest)].slice(0, n).sort((x, y) => x - y);
  }
  // Из желаемых дней берём равномерно
  return Array.from({ length: n }, (_, i) => w[Math.floor(i * w.length / n)]);
}

type Busy = [number, number][];
/** Ближайшее свободное окно к желаемому времени внутри бодрствования */
export function findSlot(busy: Busy, want: number, dur: number, lo: number, hi: number): number | null {
  const ok = (s: number) => s >= lo && s + dur <= hi && busy.every(([x, y]) => s + dur <= x || s >= y);
  for (let d = 0; d <= 1440; d += 5) {
    if (ok(want + d)) return want + d;
    if (ok(want - d)) return want - d;
  }
  return null;
}

export function buildSchedule(p: PlanParams, a: Answers): ScheduleItem[] {
  const age = ageOf(a);
  const beds = bedTargets(p, age);
  const ramp = trainingRamp(p, a);
  const out: ScheduleItem[] = [];
  const add = (x: Partial<ScheduleItem> & Pick<ScheduleItem, 'title' | 'category' | 'start' | 'duration'>) =>
    out.push({ id: uid(), reminder: true, before: 10, source: 'plan', ...x });

  const wake = toMin(p.wake);
  const isBusy = busyDay(a) && a.busyStart && a.busyEnd;
  const bs = isBusy ? toMin(a.busyStart) : 0, be = isBusy ? toMin(a.busyEnd) : 0;
  if (isBusy) {
    const study = has(a, 'occupation', 'study');
    add({ title: study ? (has(a, 'occupation', 'work') ? 'Учёба и работа' : 'Учёба') : 'Работа', category: study ? 'study' : 'personal', start: a.busyStart, duration: (be - bs + 1440) % 1440 || 480, days: [0, 1, 2, 3, 4], fixed: true, reminder: false, before: 30 });
  }

  const mine = ownTraining(a), extra = slotsOf(a, 'busyMore');
  for (const x of mine) add({ title: x.name.trim(), category: 'workout', start: x.time, duration: x.min, days: [...x.days], before: 30, note: 'Твоя тренировка. Разминка в начале, заминка в конце.' });
  for (const x of extra) {
    const k = x.kind ?? 'busy', cat = k === 'busy' ? /репетит|курс|урок|язык|англ|школ|уч[её]б|подготов|лекц|матем|физик/i.test(x.name) ? 'study' : 'personal' : k;
    add({ title: x.name.trim(), category: cat, start: x.time, duration: x.min, days: [...x.days], fixed: k === 'busy', before: k === 'busy' ? 30 : 10 });
  }

  const freeAt = vals(a, 'freeAt');
  const pref = freeAt.includes('evening') ? 18 * 60 + 30 : freeAt.includes('day') ? 14 * 60 : freeAt.includes('morning') ? wake + 45 : 18 * 60 + 30;
  const trainWant = toMin(a.trainAt?.time ?? '18:00');
  const sports = names(a, 'sports', SPORTS);
  const sportIds = [...vals(a, 'sports'), ...(own(a, 'sports') ? ['own'] : [])];
  const coach = one(a, 'coach') === 'yes';
  const noGym = one(a, 'gym') === 'no';

  for (const st of [1, 2, 3, 4] as StageNo[]) {
    let bed = toMin(beds[st - 1]);
    if (bed <= wake) bed += 1440;
    const lo = wake + 20, hi = Math.min(bed - 45, 1435);
    const busyOf = (d: number): Busy => {
      if (!isBusy || d > 4) return [];
      return be > bs ? [[bs - 20, be + 20]] : [[bs - 20, 1440], [0, be + 20]];
    };
    const day: Busy[] = Array.from({ length: 7 }, (_, d) => [...busyOf(d), ...[...mine, ...extra].filter(x => x.days.includes(d)).map(x => [toMin(x.time) - 15, toMin(x.time) + x.min + 15] as [number, number])]);
    /** Группирует одинаковое время в один повторяющийся пункт */
    const place = (days: number[], want: number, dur: number, base: Omit<ScheduleItem, 'id' | 'start' | 'duration' | 'days' | 'reminder' | 'before' | 'source'>, top = hi) => {
      const by = new Map<number, number[]>();
      for (const d of days) {
        const s = findSlot(day[d], want, dur, lo, top);
        if (s == null) continue; // в этот день нет окна — не перегружаем
        day[d].push([s - 10, s + dur + 10]);
        by.set(s, [...(by.get(s) ?? []), d]);
      }
      for (const [s, ds] of by) add({ ...base, start: fromMin(s), duration: dur, days: ds });
    };

    // Тренировки: заканчиваем минимум за 1,5 часа до сна
    const { n, min } = ramp[st - 1];
    const days = mine.length ? [...new Set(mine.flatMap(x => x.days))] : pickDays(n, a.trainAt?.days ?? []);
    if (n && !mine.length && sports.length) {
      sports.forEach((name, i) => {
        const mine = days.filter((_, k) => k % sports.length === i);
        if (!mine.length) return;
        let id = sportIds[i], title = name;
        if (id === 'gym' && noGym) { id = 'home'; title = 'Силовая тренировка дома'; }
        const focus = SPORT_FOCUS[id]?.[st - 1] ?? 'разминка, основная часть в комфортном темпе, заминка';
        place(mine, trainWant, min, {
          title, category: 'workout', stage: st,
          note: coach ? `Работай по программе тренера. Акцент этапа: ${focus}.` : `Акцент: ${focus}. Разминка 5–10 минут, заминка 5 минут.`,
        }, Math.min(bed - 90, 1435));
      });
    }
    // Лёгкое движение в дни без тренировок
    const restDays = [0, 1, 2, 3, 4, 5, 6].filter(d => !days.includes(d));
    const walk = n ? restDays.filter((_, i) => i % 2 === 0) : restDays;
    if (p.areas.includes('activity') || !n) place(walk, pref - 60, n ? 20 : [20, 25, 30, 30][st - 1], { title: 'Прогулка и лёгкое движение', category: 'workout', stage: st, note: 'Спокойный темп, в котором легко разговаривать.' });

    // Обучение
    if (p.studyMinutes) {
      const k = [0.6, 0.8, 1, 1][st - 1];
      const now = Number(one(a, 'studyNow') ?? 0);
      const mins = Math.max(10, Math.round(Math.max(p.studyMinutes * k, Math.min(now, p.studyMinutes)) / 5) * 5);
      const topics: string[] = [];
      if (one(a, 'grades') !== 'no') topics.push(...names(a, 'subjects', SUBJECTS));
      topics.push(...names(a, 'langs', LANGS).map(x => `${x} язык`));
      if (p.areas.includes('coding')) topics.push('Программирование');
      if (p.areas.includes('business')) topics.push('Бизнес: теория и практика');
      if (p.areas.includes('finance')) topics.push('Финансовая грамотность');
      if (!topics.length) topics.push('Время обучения');
      const slots = p.lightWeekends ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5];
      // Больше тем, чем дней — делим время между двумя темами в день
      const perDay = topics.length > slots.length && mins >= 40 ? 2 : 1;
      const byTopic = new Map<string, number[]>();
      slots.forEach((d, i) => { for (let j = 0; j < perDay; j++) { const t = topics[(i * perDay + j) % topics.length]; byTopic.set(t, [...(byTopic.get(t) ?? []), d]); } });
      for (const [t, ds] of byTopic) place([...new Set(ds)], pref, Math.round(mins / perDay / 5) * 5, { title: t, category: 'study', stage: st, note: mins / perDay > 30 ? 'Делай паузу 5 минут каждые 25–30 минут.' : 'Один подход без отвлечений.' });
    }

    // Обзор недели и подготовка ко сну
    place([6], 18 * 60, 20, { title: 'Обзор недели', category: 'personal', stage: st, note: 'Что получилось? Что мешало? Что изменю?' });
    add({ title: 'Подготовка ко сну', category: 'reminder', stage: st, start: fromMin(bed - 30), duration: 30, days: [0, 1, 2, 3, 4, 5, 6], before: 0, note: `Отбой в ${fromMin(bed)}. Экраны в сторону, план на завтра готов.` });
  }
  return out;
}

export function buildHabits(p: PlanParams, a: Answers, start: string): Habit[] {
  const age = ageOf(a);
  const beds = bedTargets(p, age);
  const all = [0, 1, 2, 3, 4, 5, 6];
  const wanted: Habit[] = [];
  const add = (key: string, title: string, icon: string, levels: string[], extra: Partial<Habit> = {}) => {
    if (wanted.some(h => h.key === key)) return;
    wanted.push({ id: uid(), key, title, icon, levels, days: all, reminder: false, source: 'plan', from: start, ...extra });
  };
  const eve = fromMin(toMin(beds[0]) - 60);
  const kid = age < 18;

  // 1. То, что пользователь назвал сам, важнее всего
  const kh = String(a.keyHabit ?? '').trim();
  // Время напоминания — только если оно понятно из самих слов
  const khTime = /сном|вечер|ночь/i.test(kh) ? eve : /утр|подъ[её]м|завтрак/i.test(kh) ? fromMin(toMin(p.wake) + 30) : undefined;
  if (kh) add('key', kh, 'star', ['Минимальная версия, хотя бы 5 минут', 'Полная версия большую часть недели', 'Полная версия каждый день', 'Это часть тебя'], khTime ? { reminder: true, time: khTime } : {});

  const twice = doubleDays(ownTraining(a));
  if (twice.length) add('recover', 'Восстановление между тренировками', 'heart', ['Поесть, выпить воды, отдохнуть', 'Поесть, отдохнуть, лёгкая растяжка', 'Поесть, отдохнуть, растяжка 10 минут', 'Полное восстановление без спешки'], { days: twice });

  // 2. Замены нежелательным привычкам
  const q = vals(a, 'quit');
  if (q.includes('late') || p.areas.includes('sleep')) add('sleep', 'Отбой вовремя', 'moon', beds.map(b => `В кровати до ${b}`), { reminder: true, time: fromMin(toMin(beds[0]) - 30) });
  if (q.includes('phone') || has(a, 'distract', 'social') || has(a, 'distract', 'video')) add('phone', 'Время без телефона', 'phoneoff', ['30 минут подряд', '1 час подряд', '2 часа подряд', '2 часа и утро без ленты']);
  if (q.includes('procrast')) add('first', 'Главное дело первым', 'target', ['Начать хотя бы на 5 минут', 'Начать до полудня', 'Закончить до обеда', 'Закончить до обеда']);
  if (q.includes('mess') || p.areas.includes('time') || one(a, 'dayType') === 'chaos' || Number(a.schedEase ?? 3) <= 2) add('plan', 'План на завтра с вечера', 'clipboard', ['3 дела на завтра', '3 дела со временем', 'План по блокам', 'План по блокам'], { reminder: true, time: eve });
  if (q.includes('focus') || p.areas.includes('productivity')) add('focus', 'Блок концентрации', 'zap', ['15 минут без отвлечений', '25 минут', '2 раза по 25 минут', '3 раза по 25 минут'], { days: [0, 1, 2, 3, 4] });
  if (q.includes('skip')) add('review', 'Сверка плана вечером', 'check', ['Отметить сделанное', 'Перенести несделанное осознанно', 'Найти одну причину пропуска', 'Закрыть день без хвостов'], { reminder: true, time: eve });
  if (q.includes('games')) add('games', 'Игры только после дел', 'gamepad', ['Сначала главная задача', 'До 1,5 часов в день', 'До 1 часа в день', 'До 1 часа, один день без игр']);
  if (q.includes('irregular')) add('min', 'Минимум дня', 'repeat', ['Хотя бы одно дело из плана', 'Хотя бы две привычки', 'Хотя бы половина плана', 'Хотя бы половина плана']);
  if (own(a, 'quit')) add('quit-own', `День без: ${own(a, 'quit')}`, 'shield', ['Замечать и записывать', 'Реже, чем вчера', 'Большинство дней недели', 'Полностью свободен']);

  // 3. По направлениям
  const ar = (x: string) => p.areas.includes(x);
  if (ar('activity') || ar('strength') || one(a, 'sportNow') === 'never') add('move', 'Зарядка или разминка', 'activity', ['5 минут', '7 минут', '10 минут', '10–15 минут'], { reminder: true, time: fromMin(toMin(p.wake) + 10) });
  if (ar('languages')) add('lang', 'Язык каждый день', 'languages', ['5 минут повторения', '10 минут', '15 минут', '15 минут живой речи']);
  if (ar('coding')) add('code', 'Немного кода', 'code', ['10 минут', '15 минут', '25 минут', '25 минут над проектом'], { days: [0, 1, 2, 3, 4] });
  if (ar('school')) add('repeat', 'Повторить материал дня', 'graduation', ['5 минут', '10 минут', '10 минут без подсказок', '15 минут'], { days: [0, 1, 2, 3, 4] });
  if (ar('learning') || ar('growth') || ar('business')) add('read', 'Чтение', 'book', ['5 страниц', '10 страниц', '15 страниц', '20 страниц']);
  if (ar('finance')) add('money', 'Записать траты', 'wallet', ['Все траты за день', 'Траты по категориям', 'Сверка с бюджетом', 'Сверка с бюджетом']);
  if (ar('confidence') || ar('growth') || has(a, 'obstacle', 'motiv') || has(a, 'obstacle', 'fear')) add('wins', 'Три победы дня', 'trophy', ['Записать одну', 'Записать три', 'Три и один урок', 'Три и один урок']);
  if (ar('discipline')) add('bedmake', 'Заправить кровать', 'bed', ['Сразу после подъёма', 'И навести порядок на столе', 'Утренний порядок за 5 минут', 'Утренний порядок за 5 минут']);
  if (has(a, 'character', 'calm') || has(a, 'character', 'patience') || has(a, 'distract', 'thoughts')) add('calm', 'Спокойное дыхание', 'wind', ['2 минуты', '3 минуты', '5 минут', '5–10 минут']);
  add('water', 'Вода в течение дня', 'droplet', ['Стакан после подъёма', 'Стакан к каждому приёму пищи', 'Пить по жажде, вода под рукой', 'Пить по жажде, вода под рукой']);
  add('wakeup', 'Подъём в своё время', 'sun', [`Встать к ${p.wake}, запас 30 минут`, `Встать к ${p.wake}, запас 15 минут`, `Встать в ${p.wake}`, `Встать в ${p.wake}, даже в выходной ± час`]);
  if (kid && age < 13) add('family', 'Рассказать взрослым, как прошёл день', 'users', ['Пара слов', 'Одна победа и одна трудность', 'Обсудить план недели', 'Обсудить план недели']);

  // Новые привычки подключаются по этапам: 4 → 6 → 7 → 8
  const gentle = has(a, 'consider', 'gentle') || Number(a.selfDisc ?? 5) <= 3;
  const cap = gentle ? [3, 5, 6, 7] : [4, 6, 7, 8];
  return wanted.slice(0, cap[3]).map((h, i) => {
    const s = cap.findIndex(c => i < c);
    return { ...h, from: addDays(start, STAGES[s].from - 1) };
  });
}

function extraPool(p: PlanParams, a: Answers, st: StageNo): [string, string][] {
  const x: [string, string][] = [];
  const mg = String(a.mainGoal ?? '').trim();
  if (mg) {
    x.push(['main', ['Запиши первый маленький шаг к главной цели и сделай его', 'Удели главной цели 20 минут', 'Удели главной цели 30 минут', 'Сделай заметный шаг к главной цели'][st - 1]]);
    x.push(['main', ['Определи, как поймёшь, что главная цель достигнута', 'Убери одно препятствие на пути к главной цели', 'Сверь прогресс главной цели с планом', 'Проверь, что осталось до главной цели'][st - 1]]);
  }
  const og = own(a, 'areas');
  if (og) x.push(['own', `${['Сделай первый шаг', 'Удели 15 минут', 'Продвинься дальше', 'Доведи до результата часть'][st - 1]}: ${og}`]);
  for (const s of one(a, 'grades') === 'no' ? [] : names(a, 'subjects', SUBJECTS)) x.push(['school', [`${s}: разбери одну непонятную тему`, `${s}: реши или разбери 5 заданий`, `${s}: проведи себе мини-проверку`, `${s}: повтори тему прошлого месяца`][st - 1]]);
  for (const l of names(a, 'langs', LANGS)) x.push(['languages', [`${l}: выучи 7 слов`, `${l}: прочитай короткий текст`, `${l}: послушай 10 минут речи`, `${l}: поговори или запиши рассказ голосом`][st - 1]]);
  if (one(a, 'code') === 'zero' && st === 1) x.push(['coding', 'Выбери первый язык программирования и пройди вводный урок'], ['coding', 'Напиши программу, которая здоровается по имени']);
  if (p.workoutsPerWeek) for (const s of vals(a, 'skills')) if (SKILL_TASKS[s]) x.push(['strength', SKILL_TASKS[s]]);
  if (own(a, 'skills')) x.push(['strength', `Удели 10 минут навыку: ${own(a, 'skills')}`]);
  const d: Record<string, string> = { social: 'Убери социальные сети с первого экрана телефона', video: 'Проведи день без коротких видео', games: 'Поставь время окончания игры до её начала', chat: 'Отвечай на сообщения два раза в день, а не постоянно', people: 'Договорись с близкими о часе тишины', thoughts: 'Выпиши все мысли на бумагу и выбери одну для действия', noise: 'Подготовь тихое место для работы' };
  for (const v of vals(a, 'distract')) x.push(['productivity', d[v]]);
  if (own(a, 'distract')) x.push(['productivity', `Придумай, как убрать отвлечение: ${own(a, 'distract')}`]);
  const b: Record<string, string> = { noplan: 'Запиши следующий конкретный шаг для каждой цели', motiv: 'Перечитай обещание и вспомни, зачем начал', tired: 'Устрой 20 минут настоящего отдыха без экрана', fear: 'Сделай черновик, которому можно быть плохим', time: 'Найди в дне свободные 15 минут и займи их важным', perfect: 'Закончи дело на «достаточно хорошо»', alone: 'Расскажи близкому человеку о своей цели' };
  for (const v of vals(a, 'obstacle')) x.push(['discipline', b[v]]);
  if (own(a, 'obstacle')) x.push(['discipline', `Запиши один способ обойти помеху: ${own(a, 'obstacle')}`]);
  const c: Record<string, string> = { patience: 'Доведи медленное дело до конца без спешки', calm: 'Перед ответом в споре сделай три медленных вдоха', brave: 'Сделай одно дело, которое немного пугает', order: 'Наведи порядок в одном ящике или папке', resp: 'Выполни обещание, данное другому человеку', social: 'Напиши или позвони тому, с кем давно не общался' };
  for (const v of vals(a, 'character')) x.push(['growth', c[v]]);
  if (own(a, 'character')) x.push(['growth', `Сделай маленький шаг: ${own(a, 'character')}`]);
  if (has(a, 'consider', 'exams')) x.push(['school', 'Повтори одну тему к экзамену'], ['school', 'Реши один экзаменационный вариант или его часть']);
  return x;
}

export function buildPlan(p: PlanParams, a: Answers, seed = Math.floor(Math.random() * 1e9)): Plan {
  const age = ageOf(a);
  const beds = bedTargets(p, age);
  const ramp = trainingRamp(p, a);
  const mine = ownTraining(a), count = mine.reduce((n, x) => n + x.days.length, 0);
  const mg = String(a.mainGoal ?? '').trim();
  const stages: Stage[] = STAGES.map((s, i) => {
    const st = s.no as StageNo;
    const goals: string[] = [];
    if (mg) goals.push([`Главная цель: определить первые шаги («${mg}»)`, 'Главная цель: пройти первую четверть пути', 'Главная цель: пройти половину пути', `Главная цель достигнута: «${mg}»`][i]);
    if (mine.length) goals.push(`Держать свой график: ${count} ${count % 10 === 1 && count % 100 !== 11 ? 'тренировка' : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? 'тренировки' : 'тренировок'} в неделю`);
    else if (ramp[i].n) goals.push(`Тренироваться ${ramp[i].n} ${ramp[i].n === 1 ? 'раз' : ramp[i].n < 5 ? 'раза' : 'раз'} в неделю по ${duration(ramp[i].min)}`);
    if (p.areas.includes('sleep') || has(a, 'quit', 'late')) goals.push(`Отбой не позже ${beds[i]}`);
    p.areas.forEach(x => goals.push(AREA[x].goals[i]));
    if (own(a, 'areas')) goals.push(`${['Начать', 'Закрепить', 'Развить', 'Завершить'][i]}: ${own(a, 'areas')}`);

    const pool: [string, string][] = [...extraPool(p, a, st)];
    p.areas.forEach(x => {
      AREA[x].tasks[i].forEach(t => pool.push([x, t]));
      if (st === 4) AREA[x].tasks[2].forEach(t => pool.push([x, t])); // самый длинный этап — больше разнообразия
    });
    const seen = new Set<string>();
    const per = clamp(p.tasksPerDay - (st === 1 && p.tasksPerDay > 2 ? 1 : 0), 1, 6);
    return {
      no: st, title: s.title, from: s.from, to: s.to, focus: s.focus,
      goals: goals.map(title => ({ id: uid(), title, done: false })),
      pool: pool.filter(([, t]) => t && !seen.has(t) && seen.add(t)).map(([area, title]) => ({ id: uid(), title, area })),
      perDay: per,
      perWeekend: p.lightWeekends ? 1 : per,
      checks: [
        ['Выполнять не менее 50% плана', 'Выполнять не менее 60% плана', 'Выполнять не менее 70% плана', 'Держать 70% плана на длинной дистанции'][i],
        'Обзор недели каждое воскресенье',
        `Контрольная точка на ${s.to}-й день`,
      ],
    };
  });

  const notes: string[] = [];
  if (mine.length) notes.push('Твои тренировки стоят в расписании так, как указано в анкете, новых план не добавляет.');
  if (doubleDays(mine).length) notes.push('В дни с двумя тренировками хотя бы одну делай лёгкой, а между ними ешь и отдыхай. Если сил всё меньше или сон стал хуже, снизь нагрузку и обсуди её с тренером.');
  if (mine.length && new Set(mine.flatMap(x => x.days)).size === 7) notes.push('В твоей неделе нет дня без тренировок. Телу нужен хотя бы один: обсуди с тренером, какой день освободить.');
  if (age < 18) notes.push((mine.length ? 'Техника важнее веса и рекордов.' : 'Нагрузка подобрана с учётом возраста: техника важнее веса и рекордов, есть дни отдыха.') + ' Новые тренировки обсуди с родителями или тренером.');
  if (age >= 60) notes.push('Нагрузка умеренная, упор на подвижность и равновесие. Перед началом тренировок посоветуйся с врачом.');
  if (has(a, 'consider', 'health')) notes.push('Есть ограничения по здоровью, ' + (mine.length ? 'поэтому свои тренировки' : 'поэтому тренировки короче и реже; их') + ' согласуй с врачом до начала.');
  if (p.workoutsPerWeek) notes.push('Боль, головокружение или сильная усталость — сигнал остановиться. День отдыха не ломает прогресс.');
  if (toMin(beds[2]) !== toMin(p.bed)) notes.push(`Отбой сдвигается плавно: ${beds[0]} → ${beds[1]} → ${beds[2]}. Для твоего возраста ориентир — около ${duration(sleepNeed(age))} сна.`);
  if (own(a, 'consider')) notes.push(`Твои пожелания: ${own(a, 'consider')}`);
  if (p.areas.length > 6) notes.push('Направлений много, поэтому задачи по ним чередуются. Оставь 3–6 главных в настройках плана, если хочешь двигаться быстрее.');
  return { createdAt: Date.now(), seed, params: p, stages, notes };
}

export function buildGoals(a: Answers): Goal[] {
  const g: Goal[] = [];
  const add = (title: string, main = false) => {
    const t = title.trim().replace(/^[-•*\d.)\s]+(?=\D)/, '').trim();
    if (t && !g.some(x => x.title.toLowerCase() === t.toLowerCase())) g.push({ id: uid(), title: t, main, progress: 0, done: false, createdAt: Date.now() });
  };
  if (a.mainGoal) add(String(a.mainGoal), true);
  String(a.goals ?? '').split(/\n|;/).forEach(x => add(x));
  if (own(a, 'areas')) add(own(a, 'areas'));
  return g;
}

/* ---------- Задачи конкретного дня ---------- */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Перемешивает запас задач и чередует направления, чтобы день не был однообразным */
function deck(pool: PoolTask[], seed: number): PoolTask[] {
  const r = rng(seed);
  const by = new Map<string, PoolTask[]>();
  for (const t of [...pool].map(t => ({ t, k: r() })).sort((x, y) => x.k - y.k).map(x => x.t)) by.set(t.area, [...(by.get(t.area) ?? []), t]);
  const out: PoolTask[] = [];
  let last = '';
  for (let i = 0; i < pool.length; i++) {
    const groups = [...by.entries()].filter(([, l]) => l.length).sort((x, y) => y[1].length - x[1].length);
    const g = groups.find(([k]) => k !== last) ?? groups[0];
    out.push(g[1].shift()!);
    last = g[0];
  }
  return out;
}

const CHECKPOINTS: Record<number, string> = {
  1: 'Прочитай свой план и скажи себе: «Я начинаю»',
  30: 'Контрольная точка: 30 дней. Отметь цели этапа и запиши выводы',
  90: 'Контрольная точка: 90 дней. Отметь цели этапа и запиши выводы',
  180: 'Контрольная точка: 180 дней. Отметь цели этапа и запиши выводы',
  365: 'Финиш! Перечитай обещание и запиши, каким ты стал',
};

export function generateTasks(plan: Plan, start: string, date: string): Task[] {
  const day = dayNumber(start, date);
  if (day < 1 || day > 365) return [];
  const st = plan.stages[stageOf(day) - 1];
  const wd = weekday(date);
  const out: Task[] = [];
  const push = (id: string, title: string, area?: string) => out.push({ id: `${date}:${id}`, title, area, done: false, source: 'plan' });
  if (CHECKPOINTS[day]) push('cp', CHECKPOINTS[day], 'main');
  else if (wd === 6) push('wk', 'Подведи итоги недели и выбери три фокуса на следующую', 'growth');

  const n = st.pool.length;
  if (n) {
    const want = Math.min(wd > 4 ? st.perWeekend : st.perDay, n);
    // Номер первой задачи этого дня с учётом разного числа задач в будни и выходные
    let idx = 0;
    for (let d = st.from; d < day; d++) idx += Math.min((weekday(start) + d - 1) % 7 > 4 ? st.perWeekend : st.perDay, n);
    const decks = new Map<number, PoolTask[]>();
    const used = new Set<string>();
    for (let guard = 0; used.size < want && guard < n * 3; guard++, idx++) {
      const c = Math.floor(idx / n);
      if (!decks.has(c)) decks.set(c, deck(st.pool, plan.seed + st.no * 7919 + c * 104729));
      const t = decks.get(c)![idx % n];
      if (used.has(t.id)) continue;
      used.add(t.id);
      push(t.id, t.title, t.area);
    }
  }
  return out;
}

export const areaTitle = (id?: string) => !id ? 'Личное' : id === 'main' ? 'Главная цель' : id === 'own' ? 'Своя цель' : id === 'user' ? 'Моя задача' : AREAS.find(x => x.id === id)?.title ?? 'Личное';
export const CATEGORY: Record<Category, string> = { workout: 'Тренировка', study: 'Учёба', personal: 'Личное', reminder: 'Напоминание' };
