import { getBellSlotsForDay, LESSON_TYPE_META } from '../config/groups';
import { BellSlot, ScheduleEntry, Subject } from '../types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function escapeIcs(text: string): string {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsLocal(d: Date, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(h || 9)}${pad2(m || 0)}00`;
}

function getMondayOfWeekUTC(base: Date): Date {
  const d = new Date(Date.UTC(base.getFullYear(), base.getMonth(), base.getDate()));
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

function parityOfMonday(monday: Date, refISO: string): 'odd' | 'even' {
  const parts = refISO.split('-').map(Number);
  const ref = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 9) - 1, parts[2] || 1));
  const diffDays = Math.floor((monday.getTime() - ref.getTime()) / (24 * 3600 * 1000));
  const weekIdx = Math.floor(diffDays / 7);
  return Math.abs(weekIdx) % 2 === 0 ? 'odd' : 'even';
}

export function exportScheduleToIcs(params: {
  groupId: string;
  schedule: ScheduleEntry[];
  subjects: Subject[];
  bellSlots: BellSlot[];
  parityReferenceDate: string;
  subgroupFilter: 'all' | '1' | '2';
}): void {
  const { groupId, schedule, subjects, bellSlots, parityReferenceDate, subgroupFilter } = params;
  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const thisMonday = getMondayOfWeekUTC(new Date());
  const nextMonday = new Date(thisMonday.getTime() + 7 * 24 * 3600 * 1000);
  const thisParity = parityOfMonday(thisMonday, parityReferenceDate);
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GroupHub 1091//Schedule//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(`Расписание ${groupId}`)}`,
    'X-WR-TIMEZONE:Europe/Moscow',
  ];

  const filtered = schedule.filter(
    (e) => subgroupFilter === 'all' || !e.subgroup || String(e.subgroup) === subgroupFilter
  );

  for (const lesson of filtered) {
    const startMonday =
      lesson.parity === 'both' || lesson.parity === thisParity ? thisMonday : nextMonday;
    const lessonDate = new Date(startMonday.getTime());
    lessonDate.setUTCDate(startMonday.getUTCDate() + (lesson.dayOfWeek - 1));

    const slot = getBellSlotsForDay(lesson.dayOfWeek, bellSlots).find(
      (b) => b.number === lesson.pairNumber
    );
    const startStr = slot?.start ?? '09:00';
    const endStr = slot?.end ?? '10:30';
    const sub = subMap.get(lesson.subjectId);
    const typeLabel = LESSON_TYPE_META[lesson.type]?.label ?? '';
    const sg = lesson.subgroup ? ` (п/г ${lesson.subgroup})` : '';
    const summary = `${sub?.name ?? 'Предмет'}${sg}`;
    const location =
      lesson.building === 'Дистант' || lesson.room === 'Онлайн'
        ? 'Дистант (онлайн)'
        : `${lesson.building}, каб. ${lesson.room}`;
    const desc = [typeLabel, lesson.teacher, lesson.note].filter(Boolean).join(' · ');
    const interval = lesson.parity === 'both' ? 1 : 2;
    const count = lesson.parity === 'both' ? 16 : 8;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${lesson.id}@group1091`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Europe/Moscow:${formatIcsLocal(lessonDate, startStr)}`,
      `DTEND;TZID=Europe/Moscow:${formatIcsLocal(lessonDate, endStr)}`,
      `RRULE:FREQ=WEEKLY;INTERVAL=${interval};COUNT=${count}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `LOCATION:${escapeIcs(location)}`,
      `DESCRIPTION:${escapeIcs(desc)}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `schedule-${groupId.replace(/[^a-zA-Z0-9_-]/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
