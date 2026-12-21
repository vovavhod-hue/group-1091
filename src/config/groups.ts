import { BellSlot, GroupOption, UserRole } from '../types';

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
      'border-[#2563eb]/25 bg-[#2563eb]/8 text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]',
    description: 'Полный доступ, выдача ролей и добавление групп',
  },
  starosta: {
    label: 'Староста',
    badgeClass:
      'border-[#171717]/15 bg-[#f4f4f5] text-[#171717] dark:border-[#ededed]/15 dark:bg-[#232325] dark:text-[#ededed]',
    description: 'Управление расписанием, оценками, посещаемостью, ДЗ и очередями',
  },
  deputy: {
    label: 'Зам. старосты',
    badgeClass:
      'border-[#171717]/12 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]',
    description: 'Помощник старосты: те же права управления журналом и ДЗ',
  },
  student: {
    label: 'Студент',
    badgeClass:
      'border-[#171717]/10 bg-transparent text-[#6b6b70] dark:border-[#ededed]/10 dark:text-[#85858b]',
    description: 'Просмотр расписания и журнала, ДЗ, очередь, материалы и опросы',
  },
};

export function canManageRole(role?: UserRole | null): boolean {
  return role === 'admin' || role === 'starosta' || role === 'deputy';
}

/** Пн–Пт: ИСПО СПбПУ — 1, 3, 4 курсы (на базе 9 кл.) / 2 курс (на базе 11 кл.) */
export const DEFAULT_BELL_SLOTS: BellSlot[] = [
  { number: 1, start: '09:00', end: '10:30', breakAfterMin: 15 },
  { number: 2, start: '10:45', end: '12:15', breakAfterMin: 35 },
  { number: 3, start: '12:50', end: '14:20', breakAfterMin: 10 },
  { number: 4, start: '14:30', end: '16:00', breakAfterMin: 10 },
  { number: 5, start: '16:10', end: '17:40', breakAfterMin: 0 },
];

/** Суббота: ИСПО СПбПУ (с 30.03.2026) */
export const SATURDAY_BELL_SLOTS: BellSlot[] = [
  { number: 1, start: '09:00', end: '10:30', breakAfterMin: 10 },
  { number: 2, start: '10:40', end: '12:10', breakAfterMin: 20 },
  { number: 3, start: '12:30', end: '14:00', breakAfterMin: 10 },
  { number: 4, start: '14:10', end: '15:40', breakAfterMin: 0 },
];

export function getBellSlotsForDay(dayOfWeek: number, weekdaySlots: BellSlot[]): BellSlot[] {
  return dayOfWeek === 6 ? SATURDAY_BELL_SLOTS : weekdaySlots;
}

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
    bg: 'bg-[#2563eb]/8 dark:bg-[#60a5fa]/12',
    text: 'text-[#1d4ed8] dark:text-[#93c5fd]',
    border: 'border-[#2563eb]/20 dark:border-[#60a5fa]/25',
    dot: 'bg-[#2563eb] dark:bg-[#60a5fa]',
    solid: 'bg-[#2563eb] text-white',
  },
  emerald: {
    bg: 'bg-[#16a34a]/8 dark:bg-[#4cc38a]/12',
    text: 'text-[#15803d] dark:text-[#4cc38a]',
    border: 'border-[#16a34a]/20 dark:border-[#4cc38a]/25',
    dot: 'bg-[#16a34a] dark:bg-[#4cc38a]',
    solid: 'bg-[#16a34a] text-white',
  },
  sky: {
    bg: 'bg-[#0284c7]/8 dark:bg-[#38bdf8]/12',
    text: 'text-[#0369a1] dark:text-[#7dd3fc]',
    border: 'border-[#0284c7]/20 dark:border-[#38bdf8]/25',
    dot: 'bg-[#0284c7] dark:bg-[#38bdf8]',
    solid: 'bg-[#0284c7] text-white',
  },
  violet: {
    bg: 'bg-[#525252]/8 dark:bg-[#a1a1a6]/12',
    text: 'text-[#404040] dark:text-[#d4d4d8]',
    border: 'border-[#525252]/20 dark:border-[#a1a1a6]/25',
    dot: 'bg-[#525252] dark:bg-[#a1a1a6]',
    solid: 'bg-[#525252] text-white',
  },
  amber: {
    bg: 'bg-[#d97706]/8 dark:bg-[#e5a93c]/12',
    text: 'text-[#b45309] dark:text-[#f0c060]',
    border: 'border-[#d97706]/20 dark:border-[#e5a93c]/25',
    dot: 'bg-[#d97706] dark:bg-[#e5a93c]',
    solid: 'bg-[#d97706] text-white',
  },
  rose: {
    bg: 'bg-[#dc2626]/8 dark:bg-[#e5484d]/12',
    text: 'text-[#b91c1c] dark:text-[#f87171]',
    border: 'border-[#dc2626]/20 dark:border-[#e5484d]/25',
    dot: 'bg-[#dc2626] dark:bg-[#e5484d]',
    solid: 'bg-[#dc2626] text-white',
  },
  teal: {
    bg: 'bg-[#0d9488]/8 dark:bg-[#2dd4bf]/12',
    text: 'text-[#0f766e] dark:text-[#5eead4]',
    border: 'border-[#0d9488]/20 dark:border-[#2dd4bf]/25',
    dot: 'bg-[#0d9488] dark:bg-[#2dd4bf]',
    solid: 'bg-[#0d9488] text-white',
  },
};

export const LESSON_TYPE_META = {
  lecture: {
    label: 'Лекция',
    short: 'Лек',
    className:
      'border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/10 dark:bg-[#232325] dark:text-[#a1a1a6]',
  },
  practice: {
    label: 'Практика',
    short: 'Пр',
    className:
      'border-[#16a34a]/22 bg-[#16a34a]/8 text-[#15803d] dark:border-[#4cc38a]/25 dark:bg-[#4cc38a]/12 dark:text-[#4cc38a]',
  },
  lab: {
    label: 'Лабораторная',
    short: 'Лаб',
    className:
      'border-[#2563eb]/22 bg-[#2563eb]/8 text-[#1d4ed8] dark:border-[#60a5fa]/25 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]',
  },
  exam: {
    label: 'Зачёт / Экз',
    short: 'Экз',
    className:
      'border-[#dc2626]/22 bg-[#dc2626]/8 text-[#b91c1c] dark:border-[#e5484d]/25 dark:bg-[#e5484d]/12 dark:text-[#f87171]',
  },
} as const;

export const ATTENDANCE_META = {
  P: {
    label: 'Был',
    short: '',
    category: 'present' as const,
    className:
      'border-transparent bg-transparent text-[#a1a1a6] hover:border-[#171717]/12 hover:bg-[#f4f4f5] dark:text-[#525252] dark:hover:border-[#ededed]/12 dark:hover:bg-[#232325]',
    hours: 0,
  },
  B: {
    label: 'Больничный / справка (уваж.)',
    short: 'Б',
    category: 'excused' as const,
    className:
      'border-[#2563eb]/25 bg-[#2563eb]/10 text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/15 dark:text-[#93c5fd]',
    hours: 2,
  },
  Z: {
    label: 'Заявление (уваж.)',
    short: 'З',
    category: 'excused' as const,
    className:
      'border-[#d97706]/25 bg-[#d97706]/10 text-[#b45309] dark:border-[#e5a93c]/30 dark:bg-[#e5a93c]/15 dark:text-[#f0c060]',
    hours: 2,
  },
  U: {
    label: 'Уважительная',
    short: 'У',
    category: 'excused' as const,
    className:
      'border-[#0d9488]/25 bg-[#0d9488]/10 text-[#0f766e] dark:border-[#2dd4bf]/30 dark:bg-[#2dd4bf]/15 dark:text-[#5eead4]',
    hours: 2,
  },
  N: {
    label: 'Без уваж. причины (неуваж.)',
    short: 'Н',
    category: 'unexcused' as const,
    className:
      'border-[#dc2626]/25 bg-[#dc2626]/10 text-[#b91c1c] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/15 dark:text-[#f87171]',
    hours: 2,
  },
  O: {
    label: 'Объяснительная (как неуваж.)',
    short: 'О',
    category: 'unexcused' as const,
    className:
      'border-[#c2410c]/25 bg-[#c2410c]/10 text-[#c2410c] dark:border-[#e8844c]/30 dark:bg-[#e8844c]/15 dark:text-[#f2a072]',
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
