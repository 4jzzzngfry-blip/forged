import type { Group } from '../core/types.ts';
/** Варианты анкеты. У привычек сразу указано, как они попадут в расписание */
export interface Opt { t: string; i: string; g: Group; at: 'wake' | 'day' | 'eve' | 'bed'; off: number; min?: number; days?: number[]; key?: string; note?: string }
const all = [0, 1, 2, 3, 4, 5, 6], wd = [0, 1, 2, 3, 4];
export const ACQUIRE: Opt[] = [
  { t: 'Читать каждый день', i: 'book', g: 'mind', at: 'bed', off: -60, min: 15, key: 'read' },
  { t: 'Учить английский', i: 'languages', g: 'mind', at: 'eve', off: 30, min: 15, days: wd, key: 'english' },
  { t: 'Пить достаточно воды', i: 'droplet', g: 'health', at: 'day', off: 0, key: 'water', note: 'Отметится само, когда наберётся цель' },
  { t: 'Гулять на свежем воздухе', i: 'trees', g: 'fitness', at: 'eve', off: 0, min: 30 },
  { t: 'Вести дневник', i: 'pen', g: 'evening', at: 'bed', off: -40, min: 5, key: 'journal' },
  { t: 'Держать порядок в комнате', i: 'home', g: 'home', at: 'eve', off: 60, min: 10 },
  { t: 'Планировать завтрашний день', i: 'list', g: 'evening', at: 'bed', off: -45, min: 5 },
  { t: 'Записывать расходы', i: 'wallet', g: 'finance', at: 'bed', off: -75, min: 3, key: 'money' },
  { t: 'Медитация и дыхание', i: 'wind', g: 'mind', at: 'wake', off: 25, min: 5 },
  { t: 'Есть овощи и фрукты', i: 'apple', g: 'health', at: 'day', off: 60 },
  { t: 'Ложиться вовремя', i: 'moon', g: 'evening', at: 'bed', off: 0, key: 'bed' },
  { t: 'Развивать навык', i: 'sparkles', g: 'mind', at: 'eve', off: -30, min: 20, days: [1, 3, 5], key: 'skill' },
];
export const QUIT: (Opt & { swap: string })[] = [
  { t: 'Телефон перед сном', swap: 'Телефон на зарядке вне кровати за час до сна', i: 'phone', g: 'quit', at: 'bed', off: -60 },
  { t: 'Листать ленту без цели', swap: 'Соцсети только в выбранное время', i: 'phone', g: 'quit', at: 'day', off: 0 },
  { t: 'Откладывать дела', swap: 'Одно важное дело сделать первым', i: 'zap', g: 'quit', at: 'day', off: -240 },
  { t: 'Поздно ложиться', swap: 'Приглушить свет и начать готовиться ко сну', i: 'moon', g: 'quit', at: 'bed', off: -30 },
  { t: 'Пропускать завтрак', swap: 'Сесть за стол утром без спешки', i: 'coffee', g: 'quit', at: 'wake', off: 50 },
  { t: 'Сладкие газировки каждый день', swap: 'Вода или несладкий напиток к обеду', i: 'droplet', g: 'quit', at: 'day', off: 0 },
  { t: 'Слишком долгие игры', swap: 'Игры по таймеру, потом перерыв с движением', i: 'gamepad', g: 'quit', at: 'eve', off: 0 },
  { t: 'Сидеть без перерывов', swap: 'Вставать и двигаться каждый час', i: 'activity', g: 'quit', at: 'day', off: 120, days: wd },
  { t: 'Вспыльчивость', swap: 'Пауза на 10 вдохов перед ответом', i: 'wind', g: 'quit', at: 'day', off: 180 },
  { t: 'Импульсивные покупки', swap: 'Сутки паузы перед незапланированной покупкой', i: 'wallet', g: 'quit', at: 'day', off: 200 },
  { t: 'Курение или вейп', swap: 'Прожить день без никотина', i: 'shield', g: 'quit', at: 'day', off: -120, note: 'С отказом помогает врач: можно не справляться в одиночку' },
];
export const RITUALS: Opt[] = [
  { t: 'Утренняя зарядка вместе', i: 'users', g: 'morning', at: 'wake', off: 12, min: 7, days: [5, 6] },
  { t: 'Семейный ужин без телефонов', i: 'utensils', g: 'home', at: 'eve', off: 75 },
  { t: 'Три благодарности вечером', i: 'heart', g: 'evening', at: 'bed', off: -30, min: 3 },
  { t: 'Вечерняя прогулка', i: 'trees', g: 'fitness', at: 'eve', off: 100, min: 20, days: [1, 3, 6] },
  { t: 'Чашка чая и разговор', i: 'coffee', g: 'home', at: 'bed', off: -90, min: 15, days: [2, 4, 6] },
  { t: 'Растяжка перед сном', i: 'stretch', g: 'evening', at: 'bed', off: -25, min: 7 },
  { t: 'Час тишины с книгой', i: 'book', g: 'mind', at: 'eve', off: 90, min: 30, days: [6] },
  { t: 'Застелить кровать', i: 'bed', g: 'morning', at: 'wake', off: 3, min: 2 },
];
export const SKILLS = ['Английский', 'Программирование', 'Гитара или другой инструмент', 'Кулинария', 'Рисование и дизайн', 'Публичные выступления', 'Фото и видео', 'Шахматы', 'Работа руками и ремонт', 'Навыки общения', 'Финансовая грамотность', 'Вождение и техника'];
export const CHANGES = ['Больше энергии днём', 'Больше уверенности', 'Спокойнее относиться к стрессу', 'Больше времени с семьёй', 'Порядок в делах', 'Лучше учиться или работать', 'Меньше экранов', 'Новые знакомства', 'Стабильный режим', 'Своё дело или проект'];
export const JOINT = ['Тренироваться вместе каждую неделю', 'Накопить на совместную поездку', 'Прочитать одну книгу вдвоём', 'Сходить в поход', 'Вместе научиться готовить 12 блюд', 'Пробежать или пройти 5 км вместе', 'Раз в неделю быть вдвоём без телефонов', 'Сделать проект своими руками'];
/** Числовые цели для совместных вариантов */
export const JOINT_SPEC: Record<string, { target: number; unit: string; area: 'life' | 'fitness' | 'money' }> = {
  'Тренироваться вместе каждую неделю': { target: 52, unit: 'недель', area: 'fitness' }, 'Накопить на совместную поездку': { target: 50000, unit: '', area: 'money' }, 'Прочитать одну книгу вдвоём': { target: 1, unit: 'книга', area: 'life' },
  'Сходить в поход': { target: 1, unit: 'поход', area: 'life' }, 'Вместе научиться готовить 12 блюд': { target: 12, unit: 'блюд', area: 'life' }, 'Пробежать или пройти 5 км вместе': { target: 5, unit: 'км', area: 'fitness' },
  'Раз в неделю быть вдвоём без телефонов': { target: 52, unit: 'недель', area: 'life' }, 'Сделать проект своими руками': { target: 1, unit: 'проект', area: 'life' },
};
export const FIT = [
  { v: 'strength', t: 'Стать сильнее', i: 'dumbbell' }, { v: 'endurance', t: 'Развить выносливость', i: 'heart' }, { v: 'mobility', t: 'Гибкость и подвижность', i: 'stretch' },
  { v: 'energy', t: 'Больше энергии', i: 'zap' }, { v: 'posture', t: 'Осанка и здоровая спина', i: 'activity' }, { v: 'sport', t: 'Подготовка к своему спорту', i: 'trophy' },
] as const;
export const LIMITS = [{ v: 'knees', t: 'Колени' }, { v: 'back', t: 'Спина' }, { v: 'shoulders', t: 'Плечи' }, { v: 'heart', t: 'Сердце или давление' }, { v: 'asthma', t: 'Астма' }, { v: 'other', t: 'Другое' }] as const;
export const ALLERGY = [{ v: 'milk', t: 'Молочное' }, { v: 'nuts', t: 'Орехи' }, { v: 'gluten', t: 'Глютен' }, { v: 'egg', t: 'Яйца' }, { v: 'fish', t: 'Рыба' }, { v: 'soy', t: 'Соя' }] as const;
export const DAYS_ALL = all;
