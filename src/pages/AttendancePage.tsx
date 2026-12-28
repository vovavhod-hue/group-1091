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
    semesters,
    viewedSemesterId,
    setViewedSemesterId,
    addAttendanceSession,
    cycleAttendanceStatus,
    deleteAttendanceSession,
    notify,
  } = useApp();

  const semesterSessions = useMemo(
    () => data.attendanceSessions.filter((s) => (s.semesterId || '2026-fall') === viewedSemesterId),
    [data.attendanceSessions, viewedSemesterId]
  );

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
    for (const s of semesterSessions) set.add(getMonthKey(s.date));
    return Array.from(set).sort();
  }, [semesterSessions]);

  const visibleSessions = useMemo(
    () =>
      semesterSessions
        .filter((s) => {
          if (subjectFilter !== 'all' && s.subjectId !== subjectFilter) return false;
          if (monthFilter !== 'all' && getMonthKey(s.date) !== monthFilter) return false;
          return true;
        })
        .sort((a, b) => a.date.localeCompare(b.date) || a.pairNumber - b.pairNumber),
    [semesterSessions, subjectFilter, monthFilter]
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
            <select
              aria-label="Выбор семестра"
              value={viewedSemesterId}
              onChange={(e) => {
                setViewedSemesterId(e.target.value);
                setMonthFilter('all');
              }}
              className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-xs font-medium text-[#171717] outline-none focus:border-[#2563eb] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#ededed]"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}{s.archived ? ' (архив)' : ''}
                </option>
              ))}
            </select>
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
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <Card className="p-3.5 sm:p-4">
          <div className="text-xs text-[#6b6b70] dark:text-[#737373]">Средняя явка</div>
          <div className="mt-1 font-mono text-xl font-medium text-emerald-600 tabular-nums sm:text-2xl dark:text-emerald-400">
            {stats.avgPct}%
          </div>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <div className="text-xs text-[#6b6b70] dark:text-[#737373]">Уважительные (Б, З)</div>
          <div className="mt-1 font-mono text-xl font-medium text-sky-600 tabular-nums sm:text-2xl dark:text-sky-400">
            {stats.totalExcused} ч.
          </div>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <div className="text-xs text-[#6b6b70] dark:text-[#737373]">Неуважительные (Н, О)</div>
          <div className="mt-1 font-mono text-xl font-medium text-rose-600 tabular-nums sm:text-2xl dark:text-rose-400">
            {stats.totalUnexcused} ч.
          </div>
        </Card>
        <Card className="p-3.5 sm:p-4">
          <div className="text-xs text-[#6b6b70] dark:text-[#737373]">Всего пропущено</div>
          <div className="mt-1 font-mono text-xl font-medium text-[#171717] tabular-nums sm:text-2xl dark:text-[#ededed]">
            {stats.totalAll} ч.
          </div>
        </Card>
      </div>

      {/* Filters toolbar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#737373]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск по ФИО"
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
        <div className="flex items-start gap-2 rounded-xl border border-[#2563eb]/15 bg-[#2563eb]/6 px-3.5 py-2.5 text-xs text-[#1d4ed8] sm:items-center dark:border-[#60a5fa]/20 dark:bg-[#60a5fa]/8 dark:text-[#93c5fd]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" />
          <span>
            Пустая ячейка — студент был на паре. Клик переключает отметку по кругу:{' '}
            <strong className="font-mono">пусто → Н → Б → З → О → пусто</strong>.
          </span>
        </div>
      )}

      {/* Spreadsheet-style grouped table */}
      <Card className="overflow-hidden">
        {visibleSessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <UserCheck className="mb-2 h-8 w-8 text-[#a1a1a6] dark:text-[#525252]" />
            <p className="text-sm font-medium text-[#525252] dark:text-[#ededed]">
              Занятия ещё не добавлены
            </p>
            <p className="mt-1 text-xs text-[#6b6b70] dark:text-[#737373]">
              Нажмите «Добавить день / пару», чтобы создать колонки расписания как в таблице.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-left text-xs">
              <thead>
                {/* Row 1: Grouped day headers */}
                <tr className="bg-[#f4f4f5] dark:bg-[#232325]">
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-30 w-[30px] min-w-[30px] max-w-[30px] border-r border-b-2 border-[#171717]/10 bg-[#f4f4f5] px-1 py-2.5 text-center font-semibold text-[#6b6b70] sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] sm:px-2 dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#85858b]"
                  >
                    №
                  </th>
                  <th
                    rowSpan={2}
                    className="sticky left-[30px] z-30 w-[128px] min-w-[128px] max-w-[128px] border-r-2 border-b-2 border-[#171717]/12 bg-[#f4f4f5] px-2 py-2.5 font-semibold text-[#525252] sm:left-[42px] sm:w-[200px] sm:min-w-[200px] sm:max-w-[200px] sm:px-3 md:w-[240px] md:min-w-[240px] md:max-w-[240px] dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#ededed]"
                  >
                    ФИО
                  </th>
                  {groupedDays.map((day) => (
                    <th
                      key={day.date}
                      colSpan={day.sessions.length}
                      className="border-r-2 border-b border-[#171717]/10 bg-[#f4f4f5] px-2 py-2 text-center font-medium whitespace-nowrap text-[#171717] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#ededed]"
                    >
                      {formatDayHeader(day.date)}
                    </th>
                  ))}
                  <th
                    colSpan={3}
                    className="w-[174px] min-w-[174px] max-w-[174px] border-b border-l-2 border-[#171717]/12 bg-[#f4f4f5] px-2 py-2 text-center font-medium whitespace-nowrap text-[#1d4ed8] md:sticky md:right-0 md:z-30 dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#93c5fd]"
                  >
                    Пропущено (часы)
                  </th>
                </tr>

                {/* Row 2: Subject short names under each day + summary sub-headers */}
                <tr className="bg-[#f4f4f5] dark:bg-[#19191b]">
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
                          className={`w-[64px] min-w-[64px] max-w-[82px] border-b-2 border-b-[#171717]/12 bg-[#f4f4f5] px-1.5 py-2 text-center align-bottom font-medium text-[#525252] dark:border-b-[#ededed]/14 dark:bg-[#19191b] dark:text-[#a1a1a6] ${
                            isLastInDay
                              ? 'border-r-2 border-r-[#171717]/12 dark:border-r-[#ededed]/14'
                              : 'border-r border-r-[#171717]/8 dark:border-r-[#ededed]/8'
                          }`}
                        >
                          <div className="truncate text-[10px] font-semibold">
                            {sub?.shortName ?? 'Пара'}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-1 text-[9px] text-[#737373]">
                            <span>{ses.pairNumber}п</span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => void deleteAttendanceSession(ses.id)}
                                className="rounded text-[#a1a1a6] transition hover:text-rose-500 cursor-pointer dark:text-[#525252]"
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
                  <th className="w-[58px] min-w-[58px] max-w-[58px] border-r border-b-2 border-l-2 border-[#171717]/12 bg-[#e0f2fe] px-1.5 py-2 text-center text-[10px] font-medium text-[#0369a1] md:sticky md:right-[116px] md:z-30 dark:border-[#ededed]/14 dark:bg-[#0c2638] dark:text-[#7dd3fc]">
                    Уваж
                  </th>
                  <th className="w-[58px] min-w-[58px] max-w-[58px] border-r border-b-2 border-[#171717]/12 bg-[#ffe4e6] px-1.5 py-2 text-center text-[10px] font-medium text-[#be123c] md:sticky md:right-[58px] md:z-30 dark:border-[#ededed]/14 dark:bg-[#35151b] dark:text-[#fda4af]">
                    Неув
                  </th>
                  <th className="w-[58px] min-w-[58px] max-w-[58px] border-b-2 border-[#171717]/12 bg-[#f4f4f5] px-1.5 py-2 text-center text-[10px] font-medium text-[#171717] md:sticky md:right-0 md:z-30 dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#ededed]">
                    Всего
                  </th>
                </tr>
              </thead>

              <tbody>
                {filteredStudents.map((stu, rowIdx) => {
                  const s = stats.byStudent.get(stu.id);
                  const isMe = currentUser?.id === stu.id;
                  const cellBg = isMe
                    ? 'bg-[#eff6ff] dark:bg-[#1b2434]'
                    : rowIdx % 2 === 1
                      ? 'bg-[#fafafa] dark:bg-[#1d1d20]'
                      : 'bg-white dark:bg-[#19191b]';

                  return (
                    <tr key={stu.id}>
                      <td
                        className={`sticky left-0 z-20 w-[30px] min-w-[30px] max-w-[30px] border-r border-b border-[#171717]/10 px-1 py-2 text-center font-mono text-[11px] text-[#737373] tabular-nums sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] sm:px-2 dark:border-[#ededed]/8 ${cellBg}`}
                      >
                        {rowIdx + 1}.
                      </td>
                      <td
                        title={stu.fullName}
                        className={`sticky left-[30px] z-20 w-[128px] min-w-[128px] max-w-[128px] border-r-2 border-b border-[#171717]/12 px-2 py-2 font-semibold text-[#171717] sm:left-[42px] sm:w-[200px] sm:min-w-[200px] sm:max-w-[200px] sm:px-3 md:w-[240px] md:min-w-[240px] md:max-w-[240px] dark:border-[#ededed]/14 dark:text-[#ededed] ${cellBg}`}
                      >
                        <div className="flex items-center gap-1.5 overflow-hidden">
                          <span className="truncate">{stu.fullName}</span>
                          {isMe && (
                            <span className="shrink-0 rounded bg-[#2563eb]/12 px-1 py-0.5 text-[9px] font-medium text-[#1d4ed8] dark:bg-[#60a5fa]/18 dark:text-[#93c5fd]">
                              Вы
                            </span>
                          )}
                        </div>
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
                              className={`border-b border-b-[#171717]/8 p-1 text-center dark:border-b-[#ededed]/8 ${cellBg} ${
                                isLastInDay
                                  ? 'border-r-2 border-r-[#171717]/12 dark:border-r-[#ededed]/14'
                                  : 'border-r border-r-[#171717]/8 dark:border-r-[#ededed]/8'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() => void cycleAttendanceStatus(ses.id, stu.id)}
                                title={`${stu.fullName} · ${meta.label}${
                                  canManage ? ' (клик — сменить)' : ''
                                }`}
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border font-mono text-[11px] font-medium transition ${
                                  meta.className
                                } ${
                                  canManage
                                    ? 'cursor-pointer active:scale-95'
                                    : 'cursor-default'
                                }`}
                              >
                                {meta.short || (canManage ? '·' : '')}
                              </button>
                            </td>
                          );
                        })
                      )}

                      <td className="w-[58px] min-w-[58px] max-w-[58px] border-r border-b border-l-2 border-[#171717]/12 bg-[#f0f9ff] px-1.5 py-2 text-center font-mono font-medium tabular-nums text-[#0369a1] md:sticky md:right-[116px] md:z-20 dark:border-[#ededed]/14 dark:bg-[#142230] dark:text-[#38bdf8]">
                        {s?.excusedHours ?? 0}
                      </td>
                      <td className="w-[58px] min-w-[58px] max-w-[58px] border-r border-b border-[#171717]/12 bg-[#fff1f2] px-1.5 py-2 text-center font-mono font-medium tabular-nums text-[#be123c] md:sticky md:right-[58px] md:z-20 dark:border-[#ededed]/14 dark:bg-[#27181d] dark:text-[#fb7185]">
                        {s?.unexcusedHours ?? 0}
                      </td>
                      <td className="w-[58px] min-w-[58px] max-w-[58px] border-b border-[#171717]/12 bg-[#f4f4f5] px-1.5 py-2 text-center font-mono font-medium tabular-nums text-[#171717] md:sticky md:right-0 md:z-20 dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#ededed]">
                        {s?.totalHours ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* Footer total row matching Google Sheet ("Пропущено всего:") */}
              <tfoot>
                <tr className="font-medium">
                  <td
                    colSpan={2 + visibleSessions.length}
                    className="border-t-2 border-[#171717]/14 bg-[#f4f4f5] px-3 py-2.5 text-left text-xs text-[#525252] sm:px-4 sm:text-right dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#ededed]"
                  >
                    Пропущено всего по группе (часы):
                  </td>
                  <td className="w-[58px] min-w-[58px] max-w-[58px] border-t-2 border-r border-l-2 border-[#171717]/14 bg-[#e0f2fe] px-1.5 py-2.5 text-center font-mono text-[#075985] tabular-nums md:sticky md:right-[116px] md:z-20 dark:border-[#ededed]/14 dark:bg-[#0c2638] dark:text-[#7dd3fc]">
                    {stats.totalExcused}
                  </td>
                  <td className="w-[58px] min-w-[58px] max-w-[58px] border-t-2 border-r border-[#171717]/14 bg-[#ffe4e6] px-1.5 py-2.5 text-center font-mono text-[#9f1239] tabular-nums md:sticky md:right-[58px] md:z-20 dark:border-[#ededed]/14 dark:bg-[#35151b] dark:text-[#fda4af]">
                    {stats.totalUnexcused}
                  </td>
                  <td className="w-[58px] min-w-[58px] max-w-[58px] border-t-2 border-[#171717]/14 bg-[#dbeafe] px-1.5 py-2.5 text-center font-mono text-[#171717] tabular-nums md:sticky md:right-0 md:z-20 dark:border-[#ededed]/14 dark:bg-[#182940] dark:text-[#93c5fd]">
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
        <div className="mb-2.5 text-xs font-medium  text-[#6b6b70] dark:text-[#737373]">
          Условные обозначения
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-2 rounded-xl bg-[#f4f4f5] p-2.5 text-xs dark:bg-[#232325]">
            <Badge className={ATTENDANCE_META.B.className}>
              <span className="font-mono font-medium">Б</span>
            </Badge>
            <span className="text-[#525252] dark:text-[#a1a1a6]">
              Больничный / визит к врачу по справке (уважительная).
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-[#f4f4f5] p-2.5 text-xs dark:bg-[#232325]">
            <Badge className={ATTENDANCE_META.Z.className}>
              <span className="font-mono font-medium">З</span>
            </Badge>
            <span className="text-[#525252] dark:text-[#a1a1a6]">
              Заявление (уважительная). Не более 1–3 дней в месяц.
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-[#f4f4f5] p-2.5 text-xs dark:bg-[#232325]">
            <Badge className={ATTENDANCE_META.N.className}>
              <span className="font-mono font-medium">Н</span>
            </Badge>
            <span className="text-[#525252] dark:text-[#a1a1a6]">
              Пропуск без уважительной причины (неуважительная).
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-[#f4f4f5] p-2.5 text-xs dark:bg-[#232325]">
            <Badge className={ATTENDANCE_META.O.className}>
              <span className="font-mono font-medium">О</span>
            </Badge>
            <span className="text-[#525252] dark:text-[#a1a1a6]">
              Объяснительная — учитывается как неуважительная (2 ч.).
            </span>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] text-[#737373] dark:text-[#6b6b70]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
              <label className="text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
                className="text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer dark:text-[#60a5fa]"
              >
                + Ещё пару
              </button>
            </div>
            {newPairs.map((pair, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                <div className="flex gap-1.5 sm:col-span-2">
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
                      className="rounded-xl border border-[#171717]/10 px-2.5 text-[#737373] hover:text-rose-500 cursor-pointer dark:border-[#ededed]/12"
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
