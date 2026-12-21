import { getBellSlotsForDay } from '../config/groups';
import { BellSlot, GradeEntry, ScheduleEntry, WeekParity } from '../types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetDateISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 1 = Mon .. 6 = Sat (Sunday maps to 1 so student sees Monday schedule) */
export function getEffectiveDayOfWeek(date = new Date()): number {
  const jsDay = date.getDay(); // 0=Sun..6=Sat
  if (jsDay === 0) return 1;
  return jsDay;
}

export function getWeekParity(date: Date, referenceMondayISO: string): WeekParity {
  const ref = new Date(`${referenceMondayISO}T00:00:00`);
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // Normalize target to Monday of its week
  const jsDay = target.getDay();
  const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
  target.setDate(target.getDate() + diffToMon);

  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  const weeksDiff = Math.floor((target.getTime() - ref.getTime()) / msPerWeek);
  return Math.abs(weeksDiff) % 2 === 0 ? 'odd' : 'even';
}

export function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}`;
}

export function formatDateHuman(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
  });
}

export function getDaysUntil(isoDate: string): number {
  const today = new Date(`${getTodayISO()}T00:00:00`);
  const target = new Date(`${isoDate}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export function formatDueLabel(isoDate: string): { text: string; urgent: boolean; overdue: boolean } {
  const days = getDaysUntil(isoDate);
  if (days < 0) return { text: `Просрочено (${Math.abs(days)} дн.)`, urgent: true, overdue: true };
  if (days === 0) return { text: 'Сегодня', urgent: true, overdue: false };
  if (days === 1) return { text: 'Завтра', urgent: true, overdue: false };
  if (days <= 3) return { text: `Через ${days} дн.`, urgent: true, overdue: false };
  return { text: `До ${formatDateHuman(isoDate)}`, urgent: false, overdue: false };
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export interface LivePairStatus {
  state: 'in_progress' | 'break' | 'before' | 'after' | 'weekend';
  currentEntry?: ScheduleEntry;
  nextEntry?: ScheduleEntry;
  currentSlot?: BellSlot;
  nextSlot?: BellSlot;
  progressPct: number;
  minutesLeft: number;
}

export function getLivePairStatus(
  now: Date,
  schedule: ScheduleEntry[],
  bellSlots: BellSlot[],
  parity: WeekParity
): LivePairStatus {
  if (now.getDay() === 0) {
    return { state: 'weekend', progressPct: 0, minutesLeft: 0 };
  }

  const dayOfWeek = getEffectiveDayOfWeek(now);
  const daySlots = getBellSlotsForDay(dayOfWeek, bellSlots);
  const todaysEntries = schedule
    .filter((e) => e.dayOfWeek === dayOfWeek && (e.parity === 'both' || e.parity === parity))
    .sort((a, b) => a.pairNumber - b.pairNumber);

  if (todaysEntries.length === 0) {
    return { state: 'weekend', progressPct: 0, minutesLeft: 0 };
  }

  const nowMin = now.getHours() * 60 + now.getMinutes();

  for (let i = 0; i < todaysEntries.length; i++) {
    const entry = todaysEntries[i];
    const slot = daySlots.find((s) => s.number === entry.pairNumber);
    if (!slot) continue;
    const start = parseTimeToMinutes(slot.start);
    const end = parseTimeToMinutes(slot.end);

    if (nowMin >= start && nowMin < end) {
      const nextEntry = todaysEntries[i + 1];
      const nextSlot = nextEntry ? daySlots.find((s) => s.number === nextEntry.pairNumber) : undefined;
      return {
        state: 'in_progress',
        currentEntry: entry,
        currentSlot: slot,
        nextEntry,
        nextSlot,
        progressPct: Math.min(100, Math.max(0, Math.round(((nowMin - start) / (end - start)) * 100))),
        minutesLeft: end - nowMin,
      };
    }

    if (nowMin < start) {
      return {
        state: i === 0 ? 'before' : 'break',
        nextEntry: entry,
        nextSlot: slot,
        progressPct: 0,
        minutesLeft: start - nowMin,
      };
    }
  }

  return { state: 'after', progressPct: 100, minutesLeft: 0 };
}

export function calcAverage(grades: Pick<GradeEntry, 'value' | 'weight'>[]): number | null {
  if (grades.length === 0) return null;
  let sum = 0;
  let totalW = 0;
  for (const g of grades) {
    const w = g.weight && g.weight > 0 ? g.weight : 1;
    sum += g.value * w;
    totalW += w;
  }
  return totalW === 0 ? null : sum / totalW;
}

/**
 * Рассчитывает, сколько оценок `addedGrade` (например 5 или 4) нужно получить подряд,
 * чтобы поднять средний балл до порога `targetAvg` (например 4.50 для «5» или 3.50 для «4»).
 */
export function calcGradesNeededForTarget(
  currentGrades: number[],
  targetAvg: number,
  addedGrade: 4 | 5
): number | 'impossible' {
  const sum = currentGrades.reduce((a, b) => a + b, 0);
  const count = currentGrades.length;
  if (count > 0 && sum / count >= targetAvg) return 0;
  if (addedGrade <= targetAvg) return 'impossible';
  const raw = (targetAvg * count - sum) / (addedGrade - targetAvg);
  return Math.max(1, Math.ceil(raw - 1e-9));
}

export function getScholarshipStatus(subjectAverages: (number | null)[]): {
  tier: 'increased' | 'standard' | 'risk' | 'none' | 'unknown';
  title: string;
  description: string;
  colorClass: string;
} {
  const valid = subjectAverages.filter((v): v is number => v !== null);
  if (valid.length === 0) {
    return {
      tier: 'unknown',
      title: 'Недостаточно оценок',
      description: 'Добавьте оценки, чтобы рассчитать прогноз стипендии.',
      colorClass: 'text-[#525252] dark:text-[#a1a1a6]',
    };
  }
  const hasTwo = valid.some((v) => v < 2.5);
  const hasThree = valid.some((v) => v < 3.5);
  const allFive = valid.every((v) => v >= 4.5);
  const nearBorder = valid.some((v) => v >= 3.5 && v < 3.75);

  if (hasTwo) {
    return {
      tier: 'none',
      title: 'Риск задолженности',
      description: 'Есть предмет со средним ниже 2.5 — стипендия под угрозой.',
      colorClass: 'text-[#dc2626] dark:text-[#e5484d]',
    };
  }
  if (hasThree) {
    return {
      tier: 'none',
      title: 'Без академической стипендии',
      description: 'Есть прогнозируемая «3» (средний ниже 3.5). Подтяните слабые предметы.',
      colorClass: 'text-[#dc2626] dark:text-[#e5484d]',
    };
  }
  if (allFive) {
    return {
      tier: 'increased',
      title: 'Повышенная стипендия (прогноз)',
      description: 'Все предметы идут на «5» (средний от 4.5 и выше).',
      colorClass: 'text-[#16a34a] dark:text-[#4cc38a]',
    };
  }
  if (nearBorder) {
    return {
      tier: 'risk',
      title: 'Обычная стипендия (на грани)',
      description: 'Один из предметов близко к порогу 3.5 — желательно закрепиться парой четвёрок.',
      colorClass: 'text-[#d97706] dark:text-[#e5a93c]',
    };
  }
  return {
    tier: 'standard',
    title: 'Обычная стипендия (прогноз)',
    description: 'Все предметы идут на «4» и «5» (средний 3.5+).',
    colorClass: 'text-[#2563eb] dark:text-[#60a5fa]',
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'СТ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function pluralizeRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

export function simpleLocalHash(input: string): string {
  // ONLY for local offline demo UX — never used as real backend security.
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `demo_${(h >>> 0).toString(16)}`;
}

export function gradeColorClass(grade: number): string {
  if (grade === 5)
    return 'border-[#16a34a]/25 bg-[#16a34a]/10 text-[#15803d] dark:border-[#4cc38a]/30 dark:bg-[#4cc38a]/15 dark:text-[#4cc38a]';
  if (grade === 4)
    return 'border-[#2563eb]/25 bg-[#2563eb]/10 text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/15 dark:text-[#93c5fd]';
  if (grade === 3)
    return 'border-[#d97706]/25 bg-[#d97706]/10 text-[#b45309] dark:border-[#e5a93c]/30 dark:bg-[#e5a93c]/15 dark:text-[#f0c060]';
  return 'border-[#dc2626]/25 bg-[#dc2626]/10 text-[#b91c1c] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/15 dark:text-[#f87171]';
}

export function avgTextClass(avg: number | null): string {
  if (avg === null) return 'text-[#737373] dark:text-[#85858b]';
  if (avg >= 4.5) return 'text-[#16a34a] dark:text-[#4cc38a]';
  if (avg >= 3.5) return 'text-[#2563eb] dark:text-[#60a5fa]';
  if (avg >= 2.5) return 'text-[#d97706] dark:text-[#e5a93c]';
  return 'text-[#dc2626] dark:text-[#e5484d]';
}
