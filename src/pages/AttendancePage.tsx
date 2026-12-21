import React, { useMemo, useState } from 'react';
import { CalendarPlus, Info, Trash2, UserCheck } from 'lucide-react';
import { ATTENDANCE_META } from '../config/groups';
import { useApp } from '../context/AppContext';
import { formatDateShort, getTodayISO } from '../lib/utils';
import { AttendanceStatus } from '../types';
import {
  Badge,
  btnPrimary,
  btnSecondary,
  Card,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

export function AttendancePage() {
  const {
    data,
    currentUser,
    isStarosta,
    addAttendanceSession,
    cycleAttendanceStatus,
    deleteAttendanceSession,
  } = useApp();

  const [subjectFilter, setSubjectFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [newDate, setNewDate] = useState(getTodayISO());
  const [newPair, setNewPair] = useState(1);
  const [newSubjectId, setNewSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [newTopic, setNewTopic] = useState('');

  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const visibleSessions = useMemo(
    () =>
      data.attendanceSessions
        .filter((s) => subjectFilter === 'all' || s.subjectId === subjectFilter)
        .sort((a, b) => a.date.localeCompare(b.date) || a.pairNumber - b.pairNumber),
    [data.attendanceSessions, subjectFilter]
  );

  const groupStats = useMemo(() => {
    let totalMarks = 0;
    let presentMarks = 0;
    let missedUnexcusedHours = 0;
    let missedExcusedHours = 0;

    for (const session of visibleSessions) {
      for (const stu of data.students) {
        const st: AttendanceStatus = data.attendanceRecords[`${session.id}::${stu.id}`] ?? 'P';
        totalMarks += 1;
        if (st === 'P' || st === 'O') presentMarks += 1;
        if (st === 'N') missedUnexcusedHours += 2;
        if (st === 'U') missedExcusedHours += 2;
      }
    }

    return {
      pct: totalMarks > 0 ? Math.round((presentMarks / totalMarks) * 100) : 100,
      missedUnexcusedHours,
      missedExcusedHours,
      sessionsCount: visibleSessions.length,
    };
  }, [visibleSessions, data.students, data.attendanceRecords]);

  const handleAddSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectId) return;
    addAttendanceSession(newDate, newPair, newSubjectId, newTopic.trim() || undefined);
    setNewTopic('');
    setModalOpen(false);
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Посещаемость"
        subtitle="Учёт присутствия и пропусков (1 пара = 2 академических часа)"
        actions={
          isStarosta && (
            <button type="button" onClick={() => setModalOpen(true)} className={btnPrimary}>
              <CalendarPlus className="h-4 w-4" />
              Добавить пару
            </button>
          )
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Средняя явка</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {groupStats.pct}%
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Проведено пар</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {groupStats.sessionsCount}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Неуваж. пропуски</div>
          <div className="mt-1 font-mono text-2xl font-bold text-rose-600 tabular-nums dark:text-rose-400">
            {groupStats.missedUnexcusedHours} ч.
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Уважит. пропуски</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
            {groupStats.missedExcusedHours} ч.
          </div>
        </Card>
      </div>

      {/* Filter + legend */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className={`${inputClass} sm:max-w-xs`}
        >
          <option value="all">Все предметы</option>
          {data.subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.name}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-2">
          {(['P', 'O', 'U', 'N'] as const).map((code) => (
            <Badge key={code} className={ATTENDANCE_META[code].className}>
              <span className="font-mono font-bold">{ATTENDANCE_META[code].short}</span>
              {ATTENDANCE_META[code].label}
            </Badge>
          ))}
        </div>
      </div>

      {isStarosta && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/35 dark:text-indigo-200">
          <Info className="h-4 w-4 shrink-0" />
          Нажмите на любую ячейку в таблице, чтобы переключить статус по кругу: П → Н → У → О.
        </div>
      )}

      {/* Attendance matrix */}
      <Card className="overflow-hidden">
        {visibleSessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <UserCheck className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Нет отмеченных занятий по выбранному фильтру
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50">
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Студент
                  </th>
                  {visibleSessions.map((ses) => {
                    const sub = subjectMap[ses.subjectId];
                    return (
                      <th
                        key={ses.id}
                        className="min-w-[84px] px-2 py-2.5 text-center align-top"
                        title={ses.topic ? `${sub?.name}: ${ses.topic}` : sub?.name}
                      >
                        <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {formatDateShort(ses.date)}
                        </div>
                        <div className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {sub?.shortName ?? '—'} · {ses.pairNumber}п
                        </div>
                        {isStarosta && (
                          <button
                            type="button"
                            onClick={() => deleteAttendanceSession(ses.id)}
                            className="mt-1 rounded p-0.5 text-slate-300 transition hover:text-rose-500 cursor-pointer dark:text-slate-600"
                            title="Удалить занятие"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </th>
                    );
                  })}
                  <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Явка
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Пропуски
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.students.map((stu) => {
                  const isMe = currentUser?.studentId === stu.id;
                  let present = 0;
                  let missedHours = 0;
                  for (const ses of visibleSessions) {
                    const st = data.attendanceRecords[`${ses.id}::${stu.id}`] ?? 'P';
                    if (st === 'P' || st === 'O') present += 1;
                    else missedHours += 2;
                  }
                  const pct =
                    visibleSessions.length > 0
                      ? Math.round((present / visibleSessions.length) * 100)
                      : 100;

                  return (
                    <tr
                      key={stu.id}
                      className={
                        isMe
                          ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td
                        className={`sticky left-0 z-10 whitespace-nowrap px-4 py-3 text-xs font-semibold text-slate-900 dark:text-white ${
                          isMe ? 'bg-indigo-50/90 dark:bg-slate-900' : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        {stu.fullName}
                      </td>
                      {visibleSessions.map((ses) => {
                        const status = data.attendanceRecords[`${ses.id}::${stu.id}`] ?? 'P';
                        const meta = ATTENDANCE_META[status];
                        return (
                          <td key={ses.id} className="px-2 py-2.5 text-center">
                            <button
                              type="button"
                              disabled={!isStarosta}
                              onClick={() => cycleAttendanceStatus(ses.id, stu.id)}
                              title={`${meta.label}${isStarosta ? ' — нажмите для смены' : ''}`}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-xs font-bold transition ${
                                meta.className
                              } ${isStarosta ? 'cursor-pointer hover:scale-105 active:scale-95' : 'cursor-default'}`}
                            >
                              {meta.short}
                            </button>
                          </td>
                        );
                      })}
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ${
                            pct >= 85
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : pct >= 70
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {pct}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        {missedHours} ч.
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add session modal */}
      <Modal
        open={modalOpen}
        title="Добавить занятие для отметки"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleAddSession} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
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
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Номер пары
              </label>
              <select
                value={newPair}
                onChange={(e) => setNewPair(Number(e.target.value))}
                className={inputClass}
              >
                {data.bellSlots.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number} пара
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Предмет
            </label>
            <select
              value={newSubjectId}
              onChange={(e) => setNewSubjectId(e.target.value)}
              className={inputClass}
            >
              {data.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Тема пары (необязательно)
            </label>
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Например: Лабораторная работа №3"
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Создать
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
