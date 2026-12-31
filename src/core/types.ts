export type Answers = Record<string, any>;
export type Category = 'workout' | 'study' | 'personal' | 'reminder';
export type StageNo = 1 | 2 | 3 | 4;

export interface Habit {
  id: string;
  /** Ключ встроенной логики: по нему привычка сохраняет историю при пересборке плана */
  key?: string;
  title: string;
  icon: string;
  days: number[]; // 0 = понедельник … 6 = воскресенье
  time?: string;
  reminder: boolean;
  /** Планка на каждый из четырёх этапов */
  levels?: string[];
  note?: string;
  source: 'plan' | 'user';
  from: string; // дата, с которой привычка активна
  archivedOn?: string;
  /** Пользователь правил привычку сам — пересборка плана её не трогает */
  edited?: boolean;
}

export interface ScheduleItem {
  id: string;
  title: string;
  category: Category;
  start: string;
  duration: number;
  days?: number[];
  date?: string;
  stage?: StageNo;
  reminder: boolean;
  before: number;
  note?: string;
  source: 'plan' | 'user';
  /** Учёба/работа по расписанию: показывается, но не входит в процент дня */
  fixed?: boolean;
  from?: string;
  until?: string;
}

export interface Task {
  id: string;
  title: string;
  area?: string;
  done: boolean;
  doneAt?: number;
  source: 'plan' | 'user';
}

export interface PoolTask { id: string; title: string; area: string }
export interface StageGoal { id: string; title: string; done: boolean; doneAt?: number }

export interface Stage {
  no: StageNo;
  title: string;
  from: number;
  to: number;
  focus: string;
  goals: StageGoal[];
  pool: PoolTask[];
  perDay: number;
  perWeekend: number;
  checks: string[];
}

export interface PlanParams {
  areas: string[];
  tasksPerDay: number;
  lightWeekends: boolean;
  workoutsPerWeek: number;
  workoutMinutes: number;
  studyMinutes: number;
  wake: string;
  bed: string;
}

export interface Plan {
  createdAt: number;
  seed: number;
  params: PlanParams;
  stages: Stage[];
  notes: string[];
}

export interface Goal {
  id: string;
  title: string;
  why?: string;
  main?: boolean;
  progress: number;
  done: boolean;
  doneAt?: number;
  createdAt: number;
}

/** Запись о тренировке: тяжесть от 1 до 5 и заметка */
export interface DiaryEntry { t: string; e?: number; n?: string }

export interface DayRecord {
  date: string;
  habits: Record<string, true>;
  sessions: Record<string, true>;
  tasks?: Task[];
  rest?: boolean;
  diary?: Record<string, DiaryEntry>;
  note?: string;
  /** Снимок того, что было запланировано. Создаётся, когда день завершён */
  snap?: { h: string[]; s: { id: string; c: Category; t: string }[] };
}

export interface LogEntry { id: string; ts: number; kind: 'goal' | 'habit' | 'plan' | 'schedule' | 'system' | 'stage'; text: string }

export interface Settings {
  notifications: boolean;
  morning: string;
  evening: string;
  haptics: boolean;
  motion: boolean;
  lastBackup?: number;
  carryDismissed?: string;
  seenStage?: number;
  seenFinish?: boolean;
  /** Понедельник недели, итоги которой уже показаны */
  recap?: string;
}

export interface Meta {
  id: 'app';
  schema: 1;
  startDate: string;
  promise: string;
  onboarded: boolean;
  answers: Answers;
  settings: Settings;
}

export interface AppState {
  meta: Meta;
  draft: { answers: Answers; index: number; started: boolean; /** Подробная анкета вместо быстрого квиза */ full?: boolean } | null;
  plan: Plan | null;
  habits: Habit[];
  schedule: ScheduleItem[];
  goals: Goal[];
  log: LogEntry[];
  days: Record<string, DayRecord>;
}
