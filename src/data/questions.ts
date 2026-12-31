import type { Answers } from '../core/types.ts';
import { AREAS } from './areas.ts';
import { slotsOf, slotsOk } from '../core/slots.ts';
import { daysText, duration } from '../core/dates.ts';

export interface Opt { v: string; t: string }
export interface Question {
  id: string;
  block: number;
  title: string;
  hint?: string;
  type: 'text' | 'long' | 'number' | 'single' | 'multi' | 'scale' | 'time' | 'slots' | 'age' | 'goal' | 'train';
  /** Готовые варианты времени в быстром квизе */
  times?: string[];
  options?: Opt[];
  /** Поле для собственного ответа */
  own?: string;
  placeholder?: string;
  required?: boolean;
  min?: number; max?: number;
  ends?: [string, string];
  def?: any;
  show?: (a: Answers) => boolean;
}

export const BLOCKS = ['О тебе', 'Цели на год', 'Привычки, от которых откажешься', 'Физическое развитие', 'Режим дня', 'Дисциплина', 'Образование', 'Итоговые вопросы'];

const o = (...x: [string, string][]): Opt[] => x.map(([v, t]) => ({ v, t }));
const occ = (a: Answers) => (a.occupation?.v ?? []) as string[];
export const busyDay = (a: Answers) => occ(a).some(x => x === 'study' || x === 'work');
const trains = (a: Answers) => a.sportNow?.v?.[0] !== 'never';
const ownTimes = (a: Answers) => trains(a) && slotsOf(a, 'trainAt').length > 0;
const learner = (a: Answers) => occ(a).includes('study') || (a.areas?.v ?? []).includes('school');

export const SPORTS = o(['martial', 'Единоборства'], ['gym', 'Тренажёрный зал'], ['swim', 'Плавание'], ['run', 'Бег'], ['bike', 'Велосипед'], ['home', 'Домашние тренировки'], ['team', 'Командные виды спорта']);
export const LANGS = o(['en', 'Английский'], ['de', 'Немецкий'], ['es', 'Испанский'], ['fr', 'Французский'], ['zh', 'Китайский'], ['it', 'Итальянский'], ['tr', 'Турецкий'], ['ru', 'Русский']);
export const SUBJECTS = o(['math', 'Математика'], ['phys', 'Физика'], ['chem', 'Химия'], ['bio', 'Биология'], ['lang', 'Родной язык'], ['lit', 'Литература'], ['foreign', 'Иностранный язык'], ['hist', 'История'], ['soc', 'Обществознание'], ['geo', 'География'], ['it', 'Информатика']);

/** Ответы с вариантами хранятся как { v: string[], own?: string } */
export const QUESTIONS: Question[] = [
  { id: 'name', block: 0, title: 'Как тебя зовут?', hint: 'Так приложение будет обращаться к тебе.', type: 'text', placeholder: 'Твоё имя', required: true },
  { id: 'age', block: 0, title: 'Сколько тебе лет?', hint: 'От возраста зависят нагрузка, отдых и норма сна.', type: 'number', min: 7, max: 100, required: true },
  { id: 'goals', block: 0, title: 'Какие у тебя главные цели?', hint: 'Напиши каждую с новой строки. Они появятся в твоём списке целей.', type: 'long', placeholder: 'Например:\nвыучить английский до уверенного уровня\nпробежать 5 км' },
  { id: 'dayType', block: 0, title: 'Как выглядит твой обычный день?', type: 'single', options: o(['packed', 'Плотный, почти всё расписано'], ['calm', 'Размеренный, есть запас времени'], ['chaos', 'Хаотичный, без чёткого режима'], ['varied', 'Каждый день разный']), own: 'Опиши своими словами', required: true },
  { id: 'free', block: 0, title: 'Сколько свободного времени у тебя есть в день?', hint: 'План займёт только часть этого времени.', type: 'single', options: o(['20', 'Меньше 30 минут'], ['45', '30–60 минут'], ['90', '1–2 часа'], ['150', '2–3 часа'], ['240', 'Больше 3 часов']), required: true },
  { id: 'occupation', block: 0, title: 'Чем ты сейчас занимаешься?', hint: 'Можно выбрать несколько.', type: 'multi', options: o(['study', 'Учёба'], ['work', 'Работа'], ['own', 'Своё дело'], ['home', 'Дом и семья'], ['search', 'Ищу себя']), own: 'Другое', required: true },

  { id: 'areas', block: 1, title: 'Что ты хочешь изменить за следующие 365 дней?', hint: 'Лучше всего работает фокус на 3–6 направлениях.', type: 'multi', options: AREAS.map(a => ({ v: a.id, t: a.title })), own: 'Своя цель', required: true },

  { id: 'quit', block: 2, title: 'От каких привычек хочешь отказаться?', hint: 'Для каждой в плане появится полезная замена.', type: 'multi', options: o(['phone', 'Слишком много времени в телефоне'], ['procrast', 'Постоянное откладывание дел'], ['mess', 'Беспорядок в расписании'], ['focus', 'Недостаток концентрации'], ['late', 'Позднее засыпание'], ['skip', 'Пропуск запланированных задач'], ['games', 'Чрезмерное увлечение играми'], ['irregular', 'Отсутствие регулярности']), own: 'Другое' },

  { id: 'sportNow', block: 3, title: 'Занимаешься ли ты спортом?', type: 'single', options: o(['yes', 'Да, регулярно'], ['some', 'Иногда'], ['no', 'Сейчас нет, но хочу'], ['never', 'Не хочу тренировок, только лёгкое движение']), required: true },
  { id: 'sports', block: 3, title: 'Каким спортом занимаешься или хочешь заниматься?', hint: 'Можно выбрать несколько.', type: 'multi', options: SPORTS, own: 'Другое', required: true, show: a => a.sportNow?.v?.[0] !== 'never' },
  { id: 'trainAt', block: 3, title: 'Когда у тебя тренировки?', hint: 'Расскажи своими словами: какие, в какие дни и во сколько. Можно несколько в день. Текст удобно надиктовать микрофоном на клавиатуре.', type: 'slots', placeholder: 'Например: по будням зал в 8 утра и бокс с 18:00 до 19:30', def: { days: [], time: '18:00', slots: [] }, show: trains },
  { id: 'sportFreq', block: 3, title: 'Сколько раз в неделю тренируешься сейчас?', type: 'single', options: o(['1', '1 раз'], ['2', '2 раза'], ['3', '3 раза'], ['4', '4 раза'], ['5', '5 раз'], ['6', '6 раз и больше']), required: true, show: a => ['yes', 'some'].includes(a.sportNow?.v?.[0]) && !ownTimes(a) },
  { id: 'coach', block: 3, title: 'Есть ли у тебя тренер?', type: 'single', options: o(['yes', 'Да, занимаюсь с тренером'], ['no', 'Нет, занимаюсь самостоятельно']), required: true, show: a => a.sportNow?.v?.[0] !== 'never' },
  { id: 'gym', block: 3, title: 'Есть ли доступ к спортивному залу?', type: 'single', options: o(['yes', 'Да'], ['no', 'Нет']), required: true, show: a => a.sportNow?.v?.[0] !== 'never' },
  { id: 'skills', block: 3, title: 'Какие навыки хочешь развивать?', type: 'multi', options: o(['strength', 'Сила'], ['endurance', 'Выносливость'], ['flex', 'Гибкость'], ['speed', 'Скорость'], ['coord', 'Координация'], ['tech', 'Техника'], ['posture', 'Осанка']), own: 'Другое' },
  { id: 'sportMin', block: 3, title: 'Сколько времени можешь выделять на физическую активность за раз?', type: 'single', options: o(['15', '15 минут'], ['30', '30 минут'], ['45', '45 минут'], ['60', '1 час'], ['90', '1,5 часа']), required: true, show: a => !ownTimes(a) },

  { id: 'wake', block: 4, title: 'Во сколько обычно просыпаешься?', type: 'time', def: '07:00', required: true },
  { id: 'bed', block: 4, title: 'Во сколько ложишься спать?', hint: 'Если отбой слишком поздний, план будет сдвигать его плавно.', type: 'time', def: '23:00', required: true },
  { id: 'busyStart', block: 4, title: 'Во сколько начинается учёба или работа?', type: 'time', def: '08:30', required: true, show: busyDay },
  { id: 'busyEnd', block: 4, title: 'Во сколько заканчиваются занятия?', type: 'time', def: '15:00', required: true, show: busyDay },
  { id: 'busyMore', block: 4, title: 'Что ещё стоит у тебя в расписании?', hint: 'Репетитор, кружок, курсы, подработка. План не займёт это время. Если ничего нет, просто продолжай.', type: 'slots', placeholder: 'Например: репетитор по математике во вторник с 16:00 до 17:30', def: { days: [], time: '', slots: [] } },
  { id: 'freeAt', block: 4, title: 'Когда у тебя свободное время?', type: 'multi', options: o(['morning', 'Утром'], ['day', 'Днём'], ['evening', 'Вечером'], ['weekend', 'В выходные']), required: true },
  { id: 'studyNow', block: 4, title: 'Сколько времени сейчас уделяешь обучению?', hint: 'Самостоятельно, кроме уроков и работы.', type: 'single', options: o(['0', 'Почти нисколько'], ['20', 'До 30 минут в день'], ['45', '30–60 минут в день'], ['90', 'Больше часа в день']), required: true },

  { id: 'selfDisc', block: 5, title: 'Насколько ты считаешь себя дисциплинированным?', type: 'scale', min: 1, max: 10, ends: ['Совсем нет', 'Полностью'], def: 5, required: true },
  { id: 'distract', block: 5, title: 'Что больше всего отвлекает?', type: 'multi', options: o(['social', 'Социальные сети'], ['video', 'Короткие видео'], ['games', 'Игры'], ['chat', 'Переписки'], ['people', 'Люди вокруг'], ['thoughts', 'Собственные мысли'], ['noise', 'Шум']), own: 'Другое' },
  { id: 'obstacle', block: 5, title: 'Что мешает достигать целей?', type: 'multi', options: o(['noplan', 'Нет чёткого плана'], ['motiv', 'Пропадает мотивация'], ['tired', 'Усталость'], ['fear', 'Страх ошибиться'], ['time', 'Не хватает времени'], ['perfect', 'Перфекционизм'], ['alone', 'Нет поддержки']), own: 'Другое' },
  { id: 'schedEase', block: 5, title: 'Насколько легко тебе придерживаться расписания?', type: 'scale', min: 1, max: 5, ends: ['Очень трудно', 'Легко'], def: 3, required: true },
  { id: 'character', block: 5, title: 'Что ты хотел бы изменить в своём характере и привычках?', type: 'multi', options: o(['patience', 'Больше терпения'], ['calm', 'Больше спокойствия'], ['brave', 'Больше смелости'], ['order', 'Больше порядка'], ['resp', 'Больше ответственности'], ['social', 'Больше открытости']), own: 'Своими словами' },

  { id: 'grades', block: 6, title: 'Хочешь ли улучшить оценки?', type: 'single', options: o(['yes', 'Да'], ['keep', 'Хочу сохранить текущий уровень'], ['no', 'Нет, это не для меня']), required: true, show: learner },
  { id: 'subjects', block: 6, title: 'Какие предметы хочешь подтянуть?', type: 'multi', options: SUBJECTS, own: 'Другой предмет', show: a => learner(a) && a.grades?.v?.[0] !== 'no' },
  { id: 'langs', block: 6, title: 'Какие языки хочешь изучать?', hint: 'Если языки не нужны, просто продолжай.', type: 'multi', options: LANGS, own: 'Другой язык' },
  { id: 'code', block: 6, title: 'Хочешь ли изучать программирование?', type: 'single', options: o(['zero', 'Да, с нуля'], ['cont', 'Да, уже есть основа'], ['no', 'Нет']), required: true },
  { id: 'studyMin', block: 6, title: 'Сколько времени готов уделять обучению в день?', type: 'single', options: o(['0', 'Пока не готов'], ['15', '15 минут'], ['30', '30 минут'], ['45', '45 минут'], ['60', '1 час'], ['90', '1,5 часа'], ['120', '2 часа']), required: true },

  { id: 'mainGoal', block: 7, title: 'Какую самую важную цель хочешь достичь за год?', hint: 'Одну. Весь план будет держать её в центре.', type: 'long', placeholder: 'Моя главная цель…', required: true },
  { id: 'future', block: 7, title: 'Каким хочешь видеть себя через 365 дней?', hint: 'Приложение напомнит эти слова на каждом рубеже.', type: 'long', placeholder: 'Через год я…' },
  { id: 'keyHabit', block: 7, title: 'Какая привычка должна стать частью твоей жизни?', type: 'text', placeholder: 'Например: читать перед сном' },
  { id: 'consider', block: 7, title: 'Что ещё нужно учесть при создании плана?', type: 'multi', options: o(['health', 'Есть ограничения по здоровью'], ['weekend', 'Лёгкие выходные'], ['gentle', 'Начать очень плавно'], ['hard', 'Хочу больше задач'], ['exams', 'Впереди экзамены']), own: 'Расскажи подробнее' },
];

export const visible = (a: Answers) => QUESTIONS.filter(q => !q.show || q.show(a));

export const isAnswered = (q: Question, a: Answers): boolean => {
  const v = a[q.id];
  if (q.type === 'train') return true;
  if (q.type === 'slots') return !!v?.text?.trim() || slotsOk(v);
  if (!q.required) return true;
  switch (q.type) {
    case 'text': case 'long': case 'goal': return !!String(v ?? '').trim();
    case 'number': case 'age': { const n = Number(v); return Number.isInteger(n) && n >= (q.min ?? 0) && n <= (q.max ?? 1e9); }
    case 'single': case 'multi': return !!(v?.v?.length || v?.own?.trim());
    default: return true;
  }
};

export const answerText = (q: Question, a: Answers): string => {
  const v = a[q.id];
  if (v == null || v === '') return '—';
  if (q.type === 'single' || q.type === 'multi') {
    const t = (v.v ?? []).map((x: string) => q.options!.find(z => z.v === x)?.t ?? x);
    if (v.own?.trim()) t.push(v.own.trim());
    return t.join(', ') || '—';
  }
  if (q.type === 'slots') {
    if (v.slots?.length) return v.slots.map((x: any) => `${x.name}: ${daysText(x.days).toLowerCase()}, ${x.time}, ${duration(x.min)}`).join('; ');
    if (!v.time) return '—';
    const w = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    return `${v.days?.length ? v.days.map((d: number) => w[d]).join(', ') : 'Дни подберёт план'} · ${v.time}`;
  }
  if (q.type === 'scale') return `${v} из ${q.max}`;
  return String(v);
};
