import { BellSlot, GroupOption, UserRole } from '../types';

/**
 * Резервный список групп (актуальный список всегда загружается из таблицы `public.groups` в Supabase).
 */
export const AVAILABLE_GROUPS: GroupOption[] = [
  {
    id: '24290907/1091',
    name: '24290907/1091',
    subtitle: 'Основная учебная группа',
  },
];

export const DEFAULT_GROUP_ID = AVAILABLE_GROUPS[0].id;

export const ROLE_META: Record<
  UserRole,
  { label: string; badgeClass: string; description: string }
> = {
  admin: {
    label: 'Администратор',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    description: 'Полный доступ + выдача ролей и создание групп',
  },
  starosta: {
    label: 'Староста',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
    description: 'Управление расписанием, оценками, явкой, ДЗ и очередями',
  },
  deputy: {
    label: 'Зам. старосты',
    badgeClass:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
    description: 'Помощник старосты: те же права управления журналом и ДЗ',
  },
  student: {
    label: 'Студент',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    description: 'Просмотр расписания и журнала, ДЗ, очередь, материалы, опросы',
  },
};

export function canManageRole(role?: UserRole | null): boolean {
  return role === 'admin' || role === 'starosta' || role === 'deputy';
}

export const DEFAULT_BELL_SLOTS: BellSlot[] = [
  { number: 1, start: '08:30', end: '10:00', breakAfterMin: 15 },
  { number: 2, start: '10:15', end: '11:45', breakAfterMin: 30 },
  { number: 3, start: '12:15', end: '13:45', breakAfterMin: 15 },
  { number: 4, start: '14:00', end: '15:30', breakAfterMin: 15 },
  { number: 5, start: '15:45', end: '17:15', breakAfterMin: 10 },
  { number: 6, start: '17:25', end: '18:55', breakAfterMin: 0 },
];

export const DAYS_OF_WEEK = [
  { id: 1, short: 'Пн', full: 'Понедельник' },
  { id: 2, short: 'Вт', full: 'Вторник' },
  { id: 3, short: 'Ср', full: 'Среда' },
  { id: 4, short: 'Чт', full: 'Четверг' },
  { id: 5, short: 'Пт', full: 'Пятница' },
  { id: 6, short: 'Сб', full: 'Суббота' },
] as const;

export const SUBJECT_COLORS: Record<
  string,
  { bg: string; text: string; border: string; dot: string; solid: string }
> = {
  indigo: {
    bg: 'bg-indigo-50 dark:bg-indigo-950/50',
    text: 'text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-200 dark:border-indigo-800/70',
    dot: 'bg-indigo-500',
    solid: 'bg-indigo-600 text-white',
  },
  emerald: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/50',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-800/70',
    dot: 'bg-emerald-500',
    solid: 'bg-emerald-600 text-white',
  },
  sky: {
    bg: 'bg-sky-50 dark:bg-sky-950/50',
    text: 'text-sky-700 dark:text-sky-300',
    border: 'border-sky-200 dark:border-sky-800/70',
    dot: 'bg-sky-500',
    solid: 'bg-sky-600 text-white',
  },
  violet: {
    bg: 'bg-violet-50 dark:bg-violet-950/50',
    text: 'text-violet-700 dark:text-violet-300',
    border: 'border-violet-200 dark:border-violet-800/70',
    dot: 'bg-violet-500',
    solid: 'bg-violet-600 text-white',
  },
  amber: {
    bg: 'bg-amber-50 dark:bg-amber-950/50',
    text: 'text-amber-700 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-800/70',
    dot: 'bg-amber-500',
    solid: 'bg-amber-600 text-white',
  },
  rose: {
    bg: 'bg-rose-50 dark:bg-rose-950/50',
    text: 'text-rose-700 dark:text-rose-300',
    border: 'border-rose-200 dark:border-rose-800/70',
    dot: 'bg-rose-500',
    solid: 'bg-rose-600 text-white',
  },
  teal: {
    bg: 'bg-teal-50 dark:bg-teal-950/50',
    text: 'text-teal-700 dark:text-teal-300',
    border: 'border-teal-200 dark:border-teal-800/70',
    dot: 'bg-teal-500',
    solid: 'bg-teal-600 text-white',
  },
};

export const LESSON_TYPE_META = {
  lecture: {
    label: 'Лекция',
    short: 'Лек',
    className:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  practice: {
    label: 'Практика',
    short: 'Пр',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  lab: {
    label: 'Лабораторная',
    short: 'Лаб',
    className:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
  exam: {
    label: 'Зачёт / Экз',
    short: 'Экз',
    className:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
} as const;

export const ATTENDANCE_META = {
  P: {
    label: 'Был',
    short: '',
    category: 'present' as const,
    className:
      'border-transparent bg-transparent text-slate-300 hover:border-slate-200 hover:bg-slate-50 dark:text-slate-600 dark:hover:border-slate-700 dark:hover:bg-slate-800/60',
    hours: 0,
  },
  B: {
    label: 'Больничный / справка (уваж.)',
    short: 'Б',
    category: 'excused' as const,
    className:
      'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-300',
    hours: 2,
  },
  Z: {
    label: 'Заявление (уваж.)',
    short: 'З',
    category: 'excused' as const,
    className:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300',
    hours: 2,
  },
  U: {
    label: 'Уважительная',
    short: 'У',
    category: 'excused' as const,
    className:
      'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-300',
    hours: 2,
  },
  N: {
    label: 'Без уваж. причины (неуваж.)',
    short: 'Н',
    category: 'unexcused' as const,
    className:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300',
    hours: 2,
  },
  O: {
    label: 'Объяснительная (считается как неуваж.)',
    short: 'О',
    category: 'unexcused' as const,
    className:
      'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800/80 dark:bg-orange-950/60 dark:text-orange-300',
    hours: 2,
  },
} as const;

export const ATTENDANCE_CYCLE_ORDER = ['P', 'N', 'B', 'Z', 'O'] as const;

export const MATERIAL_CATEGORY_META = {
  notes: { label: 'Конспекты', color: 'indigo' },
  guide: { label: 'Методички', color: 'sky' },
  tickets: { label: 'Билеты', color: 'rose' },
  template: { label: 'Шаблоны отчётов', color: 'emerald' },
  other: { label: 'Разное', color: 'amber' },
} as const;

export const CONTROL_TYPE_LABELS = {
  exam: 'Экзамен',
  diff_credit: 'Диф. зачёт',
  credit: 'Зачёт',
} as const;
