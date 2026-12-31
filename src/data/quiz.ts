import type { Answers } from '../core/types.ts';
import { slotsOf, type Slot } from '../core/slots.ts';
import { QUESTIONS, SPORTS, type Question } from './questions.ts';

/** Быстрый квиз на старте: только нажатия, писать ничего не нужно. Подробная анкета остаётся по желанию */
const base = (id: string) => QUESTIONS.find(q => q.id === id)!;
const area = (id: string) => (a: Answers) => (a.areas?.v ?? []).includes(id);
const q = (id: string, x: Partial<Question> = {}): Question => ({ ...base(id), ...x });

export const QUIZ: Question[] = [
  q('areas', { title: 'Что хочешь прокачать за год?', hint: 'Выбери главное, лучше от 3 до 6.' }),
  q('age', { type: 'age', hint: 'Чтобы нагрузка и сон подходили тебе.' }),
  q('occupation', { title: 'Чем занимаешься?' }),
  q('busyStart', { title: 'Во сколько начинается учёба или работа?', times: ['07:30', '08:00', '08:30', '09:00', '10:00', '12:00', '13:00', '14:00'] }),
  q('busyEnd', { title: 'А во сколько заканчивается?', times: ['12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'] }),
  q('sportNow', { title: 'Как у тебя со спортом?' }),
  q('sports', { title: 'Какой спорт выбираешь?', hint: 'Можно несколько.' }),
  q('trainAt', { type: 'train', title: 'Когда тренировки?', hint: 'Нажми дни, потом время. Две тренировки в день? Выбери два времени. Не знаешь точно? Просто продолжай, план подберёт сам.' }),
  q('wake', { title: 'Во сколько встаёшь?', times: ['05:30', '06:00', '06:30', '07:00', '07:30', '08:00', '09:00', '10:00'] }),
  q('bed', { title: 'Во сколько ложишься?', hint: 'Если поздно, план сдвинет отбой плавно.', times: ['21:00', '22:00', '22:30', '23:00', '23:30', '00:00', '01:00', '02:00'] }),
  q('quit', { title: 'Что мешает больше всего?', hint: 'Для каждого в плане будет замена.' }),
  q('free', { title: 'Сколько свободного времени в день?', hint: undefined }),
  q('subjects', { title: 'Какие предметы подтянуть?', show: area('school') }),
  q('langs', { title: 'Какой язык учишь?', hint: undefined, show: area('languages') }),
  q('code', { title: 'Какой у тебя уровень в программировании?', options: [{ v: 'zero', t: 'Начинаю с нуля' }, { v: 'cont', t: 'Уже есть основа' }], show: area('coding') }),
  q('mainGoal', { type: 'goal', title: 'Какая цель самая главная?', hint: 'Весь план будет держать её в центре. Потом можно поменять.' }),
  q('consider', { title: 'Что ещё учесть?', hint: 'Если ничего, просто продолжай.' }),
  q('name', { title: 'Как к тебе обращаться?', hint: 'Последний шаг. Можно пропустить.', required: false }),
];
export const quizList = (a: Answers) => QUIZ.filter(x => !x.show || x.show(a));

const GOALS: Record<string, string[]> = {
  discipline: ['Стать дисциплинированным человеком'], activity: ['Двигаться каждый день'], strength: ['Стать сильнее и выносливее'],
  learning: ['Прочитать 12 книг'], school: ['Подтянуть оценки'], languages: ['Свободно говорить на новом языке'], coding: ['Сделать свой проект в программировании'],
  business: ['Запустить своё дело'], finance: ['Накопить деньги и вести бюджет'], confidence: ['Стать увереннее в себе'], productivity: ['Доводить дела до конца'],
  time: ['Всё успевать без спешки'], sleep: ['Наладить сон и режим'], habits: ['Закрепить пять полезных привычек'], growth: ['Стать лучшей версией себя'],
};
const SPORT_GOALS: Record<string, string> = { martial: 'Выступить на соревнованиях', gym: 'Набрать форму в зале', swim: 'Научиться хорошо плавать', run: 'Пробежать 10 километров', bike: 'Проехать 50 километров на велосипеде', team: 'Стать сильным игроком команды' };
export const goalOptions = (a: Answers): string[] => {
  const sports = a.sportNow?.v?.[0] === 'never' ? [] : (a.sports?.v ?? []) as string[];
  return [...new Set([...((a.areas?.v ?? []) as string[]).flatMap(x => GOALS[x] ?? []), ...sports.flatMap(x => SPORT_GOALS[x] ?? []), 'Стать лучшей версией себя'])];
};

/** Выбранные виды спорта для экрана с временем тренировок */
export const pickedSports = (a: Answers): string[] => {
  const t = ((a.sports?.v ?? []) as string[]).map(v => SPORTS.find(x => x.v === v)?.t ?? '').filter(Boolean);
  const own = String(a.sports?.own ?? '').trim();
  if (own) t.push(own[0].toUpperCase() + own.slice(1));
  return t.length ? t : ['Тренировка'];
};
/** Занятия спортом, который пользователь убрал из выбора, больше не нужны */
export const dropSports = (a: Answers): Answers => {
  const keep = pickedSports(a), known = SPORTS.map(x => x.t);
  return a.trainAt?.slots ? { ...a, trainAt: { ...a.trainAt, slots: slotsOf(a, 'trainAt').filter((s: Slot) => !known.includes(s.name) || keep.includes(s.name)) } } : a;
};
