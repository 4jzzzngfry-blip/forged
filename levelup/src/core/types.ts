/** Все сущности базы данных LEVEL UP 365 */
export type UserId = 'son' | 'dad';
export type Owner = UserId | 'both';
/** Дата вида 2027-01-31 в часовом поясе устройства */
export type ISO = string;
/** Общие поля: id, время изменения (нужно для объединения копий) и метка удаления */
export interface Rec { id: string; upd: number; gone?: boolean }

export type Exp = 'none' | 'some' | 'regular';
export type Place = 'home' | 'gym' | 'both';
export type FitGoal = 'strength' | 'endurance' | 'mobility' | 'energy' | 'sport' | 'posture';
export type Limit = 'knees' | 'back' | 'shoulders' | 'heart' | 'asthma' | 'other';
export type Allergen = 'milk' | 'nuts' | 'gluten' | 'egg' | 'fish' | 'soy';

/** Ответы анкеты. Списки хранят тексты: готовые варианты и свои */
export interface Survey {
  acquire: string[]; quit: string[]; fitGoals: FitGoal[]; exp: Exp; place: Place; trainDays: number[]; trainTime: string;
  limits: Limit[]; allergies: Allergen[]; wake: string; bed: string; skills: string[]; changes: string[]; rituals: string[]; joint: string[];
}
export interface User extends Rec { id: UserId; name: string; age: number; survey: Survey; waterGoal: number; created: ISO }

export type Group = 'morning' | 'health' | 'hygiene' | 'mind' | 'fitness' | 'finance' | 'home' | 'evening' | 'quit';
export interface Habit extends Rec {
  user: UserId; title: string; icon: string; group: Group; time: string; days: number[];
  /** С какого дня действует: привычки добавляются постепенно */
  start: ISO; end?: ISO;
  /** Необязательная: не влияет на процент дня */
  optional?: boolean; on: boolean; minutes?: number; note?: string; order: number; key?: string;
}
export interface Ev extends Rec { user: Owner; date: ISO; time: string; title: string; kind: 'event' | 'meal' | 'joint' | 'study'; note?: string; recipe?: string; done: Partial<Record<UserId, boolean>> }

export type WKind = 'strength' | 'cardio' | 'mobility' | 'stretch' | 'recovery';
export interface SetLog { ex: string; sets: { n: number; kg?: number }[] }
export interface Session extends Rec {
  user: UserId; date: ISO; time: string; tpl: string; title: string; kind: WKind; place: 'home' | 'gym'; minutes: number; level: number;
  status: 'plan' | 'done' | 'skip'; feel?: number; note?: string; log?: SetLog[]; auto?: boolean; doneAt?: number;
}
export interface Day extends Rec {
  user: UserId; date: ISO; done: Record<string, number>;
  /** Сколько было запланировано и сделано: фиксируется, чтобы правка привычек не меняла прошлое */
  plan?: { total: number; ok: number; ids?: string[] };
  water?: number; bed?: string; wake?: string; mood?: number; energy?: number; rest?: number; restDay?: boolean;
  good?: string; better?: string; thanks?: string; tomorrow?: string; note?: string;
}
export interface Step extends Rec { user: UserId; date: ISO; n: number; area: string; title: string; why: string; joint?: boolean }
export interface Task extends Rec { user: UserId; date: ISO; title: string; done: boolean }
export interface Goal extends Rec { user: Owner; area: 'life' | 'skill' | 'fitness' | 'money' | 'quit'; title: string; target: number; unit: string; value: number; due?: ISO; by?: Partial<Record<UserId, number>>; done?: boolean }
export interface Entry extends Rec { user: UserId; date: ISO; text: string; mood?: number }
export interface Book extends Rec { user: UserId; title: string; author: string; pages: number; read: number; state: 'want' | 'now' | 'done'; finished?: ISO }
export interface Skill extends Rec { user: UserId; title: string; weekly: number; kind: 'skill' | 'english' }
export interface Practice extends Rec { user: UserId; skill: string; date: ISO; minutes: number; note?: string }
/** Карточка английского слова: коробка Лейтнера и дата следующего показа */
export interface Word extends Rec { user: UserId; en: string; ru: string; box: number; due: ISO; own?: boolean }
export interface Money extends Rec { user: Owner; date: ISO; type: 'out' | 'in'; amount: number; cat: string; note?: string }
export interface Saving extends Rec { user: Owner; title: string; target: number; due?: ISO }
export interface Deposit extends Rec { saving: string; user: UserId; date: ISO; amount: number }
export interface Lesson extends Rec { user: UserId; lesson: string; date: ISO }
export interface Pill extends Rec { user: UserId; title: string; time: string; by: 'doctor' | 'adult'; note?: string; on: boolean }
export interface Fav extends Rec { user: UserId; recipe: string }
export interface Recipe extends Rec { title: string; type: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'smoothie'; minutes: number; serves: number; items: string[]; steps: string[]; img?: string; easy?: boolean; own?: boolean; en?: string; tip?: string }
export interface Shop extends Rec { title: string; done: boolean }
export type Cat = 'study' | 'work' | 'sport' | 'food' | 'hobby' | 'rest' | 'walk' | 'home' | 'meet' | 'health' | 'care' | 'road' | 'other';
/** Дело в «Моём плане». user: 'both' видно в обоих расписаниях */
export interface Block extends Rec {
  user: Owner; date: ISO; start: string; min: number; title: string; note?: string; cat: Cat; key?: string;
  /** Время названо человеком: само не сдвигается */
  fixed?: boolean; src: 'ai' | 'rule' | 'user' | 'suggest'; by: UserId; done: Partial<Record<UserId, boolean>>;
  /** Дорога относится к делу of, повторы связаны общим rep */
  of?: string; rep?: string; session?: string;
}
export type DayType = 'school' | 'work' | 'off' | 'train' | 'recovery' | 'family' | 'free' | 'custom';
export interface DayPlan extends Rec { user: UserId; date: ISO; text: string; engine: 'ai' | 'rule'; wake: string; bed: string; type: DayType; notes: string[]; left: string[]; variant: number; week?: boolean }
export interface Settings extends Rec {
  start: ISO; active: UserId; currency: string; theme: 'auto' | 'light' | 'dark'; notify: boolean; lead: number; lastBackup?: number; ready: boolean;
  timer?: { end: number; label: string };
}
export interface Snapshot extends Rec { at: number; json: string }

/** Таблицы базы и их типы */
export interface DB {
  users: User; habits: Habit; events: Ev; sessions: Session; days: Day; steps: Step; tasks: Task; goals: Goal; entries: Entry; books: Book; skills: Skill; practice: Practice;
  words: Word; money: Money; savings: Saving; deposits: Deposit; lessons: Lesson; pills: Pill; favs: Fav; recipes: Recipe; shop: Shop; blocks: Block; plans: DayPlan; settings: Settings;
}
export type Table = keyof DB;
