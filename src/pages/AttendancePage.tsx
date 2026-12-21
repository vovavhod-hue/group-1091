import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Download,
  Info,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { ATTENDANCE_META } from '../config/groups';
import { useApp } from '../context/AppContext';
import { formatDateShort, getTodayISO } from '../lib/utils';
import { AttendanceSession, AttendanceStatus } from '../types';
import {
  Badge,
  btnPrimary,
  btnSecondary,
  Card,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

function formatDayHeader(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return formatDateShort(isoDate);
  const wd = d.toLocaleDateString('ru-RU', { weekday: 'short' });
  return `${wd.charAt(0).toUpperCase() + wd.slice(1)} ${formatDateShort(isoDate)}`;
}

function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7); // YYYY-MM
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  const text = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function AttendancePage() {
  const {
    data,
    currentUser,
    canManage,
    addAttendanceSession,
    cycleAttendanceStatus,
    deleteAttendanceSession,
    notify,
  } = useApp();

  const [subjectFilter, setSubjectFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  // Add single or multiple lessons for a day
  const [newDate, setNewDate] = useState(getTodayISO());
  const [newPairs, setNewPairs] = useState<{ pairNumber: number; subjectId: string }[]>([
    { pairNumber: 1, subjectId: data.subjects[0]?.id ?? '' },
  ]);
  const [newTopic, setNewTopic] = useState('');

  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of data.attendanceSessions) set.add(getMonthKey(s.date));
    return Array.from(set).sort();
  }, [data.attendanceSessions]);

  const visibleSessions = useMemo(
    () =>
      data.attendanceSessions
        .filter((s) => {
          if (subjectFilter !== 'all' && s.subjectId !== subjectFilter) return false;
          if (monthFilter !== 'all' && getMonthKey(s.date) !== monthFilter) return false;
          return true;
        })
        .sort((a, b) => a.date.localeCompare(b.date) || a.pairNumber - b.pairNumber),
    [data.attendanceSessions, subjectFilter, monthFilter]
  );

  // Group columns by date just like the college spreadsheet (merged day header!)
  const groupedDays = useMemo(() => {
    const groups: { date: string; sessions: AttendanceSession[] }[] = [];
    for (const ses of visibleSessions) {
      const last = groups[groups.length - 1];
      if (last && last.date === ses.date) {
        last.sessions.push(ses);
      } else {
        groups.push({ date: ses.date, sessions: [ses] });
      }
    }
    return groups;
  }, [visibleSessions]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.students;
    return data.students.filter((s) => s.fullName.toLowerCase().includes(q));
  }, [data.students, searchQuery]);

  // Summary per student & totals row ("Пропущено всего:")
  const stats = useMemo(() => {
    const byStudent = new Map<
      string,
      { excusedHours: number; unexcusedHours: number; totalHours: number; pct: number }
    >();
    let totalExcused = 0;
    let totalUnexcused = 0;
    let totalMarks = 0;
    let presentMarks = 0;

    for (const stu of data.students) {
      let exc = 0;
      let unexc = 0;
      let pres = 0;
      for (const ses of visibleSessions) {
        const st: AttendanceStatus = data.attendanceRecords[`${ses.id}::${stu.id}`] ?? 'P';
        const meta = ATTENDANCE_META[st] ?? ATTENDANCE_META.P;
        totalMarks += 1;
        if (meta.category === 'present') {
          pres += 1;
          presentMarks += 1;
        } else if (meta.category === 'excused') {
          exc += meta.hours;
        } else {
          unexc += meta.hours;
        }
      }
      totalExcused += exc;
      totalUnexcused += unexc;
      byStudent.set(stu.id, {
        excusedHours: exc,
        unexcusedHours: unexc,
        totalHours: exc + unexc,
        pct: visibleSessions.length > 0 ? Math.round((pres / visibleSessions.length) * 100) : 100,
      });
    }

    return {
      byStudent,
      totalExcused,
      totalUnexcused,
      totalAll: totalExcused + totalUnexcused,
      avgPct: totalMarks > 0 ? Math.round((presentMarks / totalMarks) * 100) : 100,
    };
  }, [data.students, visibleSessions, data.attendanceRecords]);

  const handleAddSessions = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = newPairs.filter((p) => p.subjectId);
    if (valid.length === 0) return;
    for (const p of valid) {
      await addAttendanceSession(newDate, p.pairNumber, p.subjectId, newTopic.trim() || undefined);
    }
    setNewTopic('');
    setNewPairs([{ pairNumber: 1, subjectId: data.subjects[0]?.id ?? '' }]);
    setModalOpen(false);
  };

  // Export CSV (UTF-8 BOM so Excel / Google Sheets opens Cyrillic cleanly!)
  const handleExportCsv = () => {
    const row1 = ['', ''];
    const row2 = ['№', 'ФИО'];
    for (const g of groupedDays) {
      g.sessions.forEach((ses, idx) => {
        row1.push(idx === 0 ? formatDayHeader(g.date) : '');
        row2.push(subjectMap[ses.subjectId]?.shortName ?? 'Пара');
      });
    }
    row1.push('Итого', '', '');
    row2.push('Уваж (ч)', 'Неуваж (ч)', 'Всего (ч)');

    const lines = [row1, row2];
    filteredStudents.forEach((stu, idx) => {
      const s = stats.byStudent.get(stu.id);
      const r = [`${idx + 1}.`, stu.fullName];
      for (const ses of visibleSessions) {
        const st: AttendanceStatus = data.attendanceRecords[`${ses.id}::${stu.id}`] ?? 'P';
        r.push(ATTENDANCE_META[st]?.short ?? '');
      }
      r.push(
        String(s?.excusedHours ?? 0),
        String(s?.unexcusedHours ?? 0),
        String(s?.totalHours ?? 0)
      );
      lines.push(r);
    });
    const footer = new Array(2 + visibleSessions.length).fill('');
    footer[1] = 'Пропущено всего:';
    footer.push(String(stats.totalExcused), String(stats.totalUnexcused), String(stats.totalAll));
    lines.push(footer);

    const csv =
      '\uFEFF' +
      lines
        .map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')
        )
        .join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-${data.groupId.replace(/[^a-zA-Z0-9_-]/g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('Таблица выгружена в CSV (открывается в Excel / Google Таблицах)');
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Посещаемость"
        subtitle="Ведомость по дням и парам с подсчётом уважительных и неуважительных часов (1 пара = 2 ч.)"
        actions={
          <>
            <button type="button" onClick={handleExportCsv} className={btnSecondary}>
              <Download className="h-4 w-4" />
              Экспорт CSV
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setNewPairs([{ pairNumber: 1, subjectId: data.subjects[0]?.id ?? '' }]);
                  setModalOpen(true);
                }}
                className={btnPrimary}
              >
                <CalendarPlus className="h-4 w-4" />
                Добавить день / пару
              </button>
            )}
          </>
        }
      />

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Средняя явка</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {stats.avgPct}%
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Уважительные (Б, З)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-600 tabular-nums dark:text-sky-400">
            {stats.totalExcused} ч.
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Неуважительные (Н, О)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-600 tabular-nums dark:text-rose-400">
            {stats.totalUnexcused} ч.
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Всего пропущено</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {stats.totalAll} ч.
          </div>
        </Card>
      </div>

      {/* Filters toolbar */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск по ФИО..."
            className={`${inputClass} pl-10`}
          />
        </div>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className={inputClass}
        >
          <option value="all">Все месяцы ({visibleSessions.length} пар)</option>
          {availableMonths.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
        </select>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className={inputClass}
        >
          <option value="all">Все предметы</option>
          {data.subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.name}
            </option>
          ))}
        </select>
      </div>

      {canManage && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/35 dark:text-indigo-200">
          <Info className="h-4 w-4 shrink-0" />
          Пустая ячейка — студент был на паре. Клик переключает отметку по кругу:{' '}
          <strong className="font-mono">пусто → Н → Б → З → О → пусто</strong>.
        </div>
      )}

      {/* Spreadsheet-style grouped table */}
      <Card className="overflow-hidden">
        {visibleSessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <UserCheck className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Занятия ещё не добавлены
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Нажмите «Добавить день / пару», чтобы создать колонки расписания как в таблице.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                {/* Row 1: Grouped day headers */}
                <tr className="border-b border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-800/80">
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-20 w-10 border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  >
                    №
                  </th>
                  <th
                    rowSpan={2}
                    className="sticky left-10 z-20 min-w-[180px] border-r-2 border-slate-200 bg-slate-100 px-3 py-2.5 font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    ФИО
                  </th>
                  {groupedDays.map((day) => (
                    <th
                      key={day.date}
                      colSpan={day.sessions.length}
                      className="border-r-2 border-slate-200 px-2 py-2 text-center font-bold whitespace-nowrap text-slate-800 dark:border-slate-700 dark:text-slate-100"
                    >
                      {formatDayHeader(day.date)}
                    </th>
                  ))}
                  <th
                    colSpan={3}
                    className="sticky right-0 z-20 border-l-2 border-slate-200 bg-slate-100 px-2 py-2 text-center font-bold whitespace-nowrap text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300"
                  >
                    Пропущено (часы)
                  </th>
                </tr>

                {/* Row 2: Subject short names under each day + summary sub-headers */}
                <tr className="border-b-2 border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                  {groupedDays.map((day) =>
                    day.sessions.map((ses, idx) => {
                      const sub = subjectMap[ses.subjectId];
                      const isLastInDay = idx === day.sessions.length - 1;
                      return (
                        <th
                          key={ses.id}
                          title={`${sub?.name ?? 'Предмет'} · ${ses.pairNumber} пара${
                            ses.topic ? ` — ${ses.topic}` : ''
                          }`}
                          className={`min-w-[54px] max-w-[78px] px-1.5 py-2 text-center align-bottom font-medium text-slate-600 dark:text-slate-300 ${
                            isLastInDay
                              ? 'border-r-2 border-slate-200 dark:border-slate-700'
                              : 'border-r border-slate-100 dark:border-slate-800'
                          }`}
                        >
                          <div className="truncate text-[10px] font-semibold">
                            {sub?.shortName ?? 'Пара'}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-1 text-[9px] text-slate-400">
                            <span>{ses.pairNumber}п</span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => void deleteAttendanceSession(ses.id)}
                                className="rounded text-slate-300 transition hover:text-rose-500 cursor-pointer dark:text-slate-600"
                                title="Удалить пару"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </div>
                        </th>
                      );
                    })
                  )}
                  <th className="sticky right-[108px] z-20 w-[54px] border-l-2 border-r border-slate-200 bg-sky-50/90 px-1.5 py-2 text-center text-[10px] font-bold text-sky-700 dark:border-slate-700 dark:bg-sky-950/60 dark:text-sky-300">
                    Уваж
                  </th>
                  <th className="sticky right-[54px] z-20 w-[54px] border-r border-slate-200 bg-rose-50/90 px-1.5 py-2 text-center text-[10px] font-bold text-rose-700 dark:border-slate-700 dark:bg-rose-950/60 dark:text-rose-300">
                    Неув
                  </th>
                  <th className="sticky right-0 z-20 w-[54px] bg-slate-100 px-1.5 py-2 text-center text-[10px] font-bold text-slate-800 dark:bg-slate-800 dark:text-white">
                    Всего
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.map((stu, rowIdx) => {
                  const s = stats.byStudent.get(stu.id);
                  const isMe = currentUser?.id === stu.id;
                  const rowBg = isMe
                    ? 'bg-indigo-50/50 dark:bg-indigo-950/25'
                    : rowIdx % 2 === 1
                      ? 'bg-slate-50/40 dark:bg-slate-900/60'
                      : 'bg-white dark:bg-slate-900';

                  return (
                    <tr
                      key={stu.id}
                      className={`${rowBg} transition hover:bg-indigo-50/35 dark:hover:bg-slate-800/45`}
                    >
                      <td
                        className={`sticky left-0 z-10 border-r border-slate-200 px-2 py-2 text-center font-mono text-[11px] text-slate-400 tabular-nums dark:border-slate-800 ${
                          isMe ? 'bg-indigo-50 dark:bg-slate-900' : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        {rowIdx + 1}.
                      </td>
                      <td
                        className={`sticky left-10 z-10 whitespace-nowrap border-r-2 border-slate-200 px-3 py-2 font-semibold text-slate-900 dark:border-slate-700 dark:text-white ${
                          isMe ? 'bg-indigo-50 dark:bg-slate-900' : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        {stu.fullName}
                        {isMe && (
                          <span className="ml-1.5 rounded bg-indigo-100 px-1 py-0.5 text-[9px] font-bold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300">
                            Вы
                          </span>
                        )}
                      </td>

                      {groupedDays.map((day) =>
                        day.sessions.map((ses, idx) => {
                          const status: AttendanceStatus =
                            data.attendanceRecords[`${ses.id}::${stu.id}`] ?? 'P';
                          const meta = ATTENDANCE_META[status] ?? ATTENDANCE_META.P;
                          const isLastInDay = idx === day.sessions.length - 1;
                          return (
                            <td
                              key={ses.id}
                              className={`p-1 text-center ${
                                isLastInDay
                                  ? 'border-r-2 border-slate-200 dark:border-slate-700'
                                  : 'border-r border-slate-100 dark:border-slate-800'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() => void cycleAttendanceStatus(ses.id, stu.id)}
                                title={`${stu.fullName} · ${meta.label}${
                                  canManage ? ' (клик — сменить)' : ''
                                }`}
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border font-mono text-[11px] font-bold transition ${
                                  meta.className
                                } ${
                                  canManage
                                    ? 'cursor-pointer hover:scale-105 active:scale-95'
                                    : 'cursor-default'
                                }`}
                              >
                                {meta.short || (canManage ? '·' : '')}
                              </button>
                            </td>
                          );
                        })
                      )}

                      <td className="sticky right-[108px] z-10 border-l-2 border-r border-slate-200 bg-sky-50/50 px-1.5 py-2 text-center font-mono font-bold tabular-nums text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-400">
                        {s?.excusedHours ?? 0}
                      </td>
                      <td className="sticky right-[54px] z-10 border-r border-slate-200 bg-rose-50/50 px-1.5 py-2 text-center font-mono font-bold tabular-nums text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400">
                        {s?.unexcusedHours ?? 0}
                      </td>
                      <td className="sticky right-0 z-10 bg-slate-50 px-1.5 py-2 text-center font-mono font-extrabold tabular-nums text-slate-900 dark:bg-slate-800 dark:text-white">
                        {s?.totalHours ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* Footer total row matching Google Sheet ("Пропущено всего:") */}
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold dark:border-slate-700 dark:bg-slate-800/90">
                  <td
                    colSpan={2 + visibleSessions.length}
                    className="px-4 py-2.5 text-right text-xs text-slate-700 dark:text-slate-200"
                  >
                    Пропущено всего по группе (часы):
                  </td>
                  <td className="sticky right-[108px] z-10 border-l-2 border-r border-slate-200 bg-sky-100/90 px-1.5 py-2.5 text-center font-mono text-sky-800 tabular-nums dark:border-slate-700 dark:bg-sky-950 dark:text-sky-200">
                    {stats.totalExcused}
                  </td>
                  <td className="sticky right-[54px] z-10 border-r border-slate-200 bg-rose-100/90 px-1.5 py-2.5 text-center font-mono text-rose-800 tabular-nums dark:border-slate-700 dark:bg-rose-950 dark:text-rose-200">
                    {stats.totalUnexcused}
                  </td>
                  <td className="sticky right-0 z-10 bg-indigo-100 px-1.5 py-2.5 text-center font-mono text-indigo-900 tabular-nums dark:bg-indigo-950 dark:text-indigo-200">
                    {stats.totalAll}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {/* Legend & rules (clean modern version of the Google Sheet legend) */}
      <Card className="p-4">
        <div className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Условные обозначения
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
            <Badge className={ATTENDANCE_META.B.className}>
              <span className="font-mono font-bold">Б</span>
            </Badge>
            <span className="text-slate-600 dark:text-slate-300">
              Больничный / визит к врачу по справке (уважительная).
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
            <Badge className={ATTENDANCE_META.Z.className}>
              <span className="font-mono font-bold">З</span>
            </Badge>
            <span className="text-slate-600 dark:text-slate-300">
              Заявление (уважительная). Не более 1–3 дней в месяц.
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
            <Badge className={ATTENDANCE_META.N.className}>
              <span className="font-mono font-bold">Н</span>
            </Badge>
            <span className="text-slate-600 dark:text-slate-300">
              Пропуск без уважительной причины (неуважительная).
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
            <Badge className={ATTENDANCE_META.O.className}>
              <span className="font-mono font-bold">О</span>
            </Badge>
            <span className="text-slate-600 dark:text-slate-300">
              Объяснительная — учитывается как неуважительная (2 ч.).
            </span>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] text-slate-400 dark:text-slate-500">
          Опоздание более чем на 5 минут без предупреждения старосты переносится в журнал как{' '}
          <strong className="font-mono">Н</strong>. Пустая ячейка означает присутствие на паре.
        </p>
      </Card>

      {/* Add whole day or single lesson modal */}
      <Modal
        open={modalOpen}
        title="Добавить день / пары в посещаемость"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleAddSessions(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Дата
            </label>
            <input
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Пары в этот день
              </label>
              <button
                type="button"
                onClick={() =>
                  setNewPairs((prev) => [
                    ...prev,
                    {
                      pairNumber: Math.min(6, prev.length + 1),
                      subjectId: data.subjects[0]?.id ?? '',
                    },
                  ])
                }
                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer dark:text-indigo-400"
              >
                + Ещё пару
              </button>
            </div>
            {newPairs.map((pair, idx) => (
              <div key={idx} className="grid grid-cols-3 gap-2">
                <select
                  value={pair.pairNumber}
                  onChange={(e) =>
                    setNewPairs((prev) =>
                      prev.map((p, i) =>
                        i === idx ? { ...p, pairNumber: Number(e.target.value) } : p
                      )
                    )
                  }
                  className={inputClass}
                >
                  {data.bellSlots.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number} пара
                    </option>
                  ))}
                </select>
                <div className="col-span-2 flex gap-1.5">
                  <select
                    value={pair.subjectId}
                    onChange={(e) =>
                      setNewPairs((prev) =>
                        prev.map((p, i) =>
                          i === idx ? { ...p, subjectId: e.target.value } : p
                        )
                      )
                    }
                    className={inputClass}
                  >
                    {data.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                  {newPairs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setNewPairs((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-xl border border-slate-200 px-2.5 text-slate-400 hover:text-rose-500 cursor-pointer dark:border-slate-700"
                      aria-label="Убрать пару"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Общее примечание (необязательно)
            </label>
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Например: практика / контрольная"
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Добавить ({newPairs.length})
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
