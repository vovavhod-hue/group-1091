import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Plus,
  RefreshCw,
  RotateCcw,
  Table2,
  TrendingUp,
  User,
} from 'lucide-react';
import { CONTROL_TYPE_LABELS, SUBJECT_COLORS } from '../config/groups';
import { useApp } from '../context/AppContext';
import {
  avgTextClass,
  calcAverage,
  calcGradesNeededForTarget,
  formatDateShort,
  getScholarshipStatus,
  getTodayISO,
  gradeColorClass,
  pluralizeRu,
} from '../lib/utils';
import { GradeEntry } from '../types';
import {
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Card,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

function isFinalGrade(g: GradeEntry): boolean {
  const low = g.label.toLowerCase();
  return low.includes('итог') || low.includes('семестр') || low.includes('экзамен');
}

function shortColTag(label: string): string {
  const trimmed = label.trim();
  const low = trimmed.toLowerCase();
  if (low.includes('аттестац')) {
    const m = trimmed.match(/\(([^)]+)\)/);
    return m ? `Ат ${m[1]}` : 'Ат';
  }
  if (low.includes('часть')) return trimmed.replace(/часть\s*/i, 'Ч.');
  if (low.startsWith('лаб') && low.includes('ввод')) return 'ЛАБ';
  const lrMatch = low.match(/^(?:лр|лаб(?:ораторная)?)\s*№?\s*(\d+)/i);
  if (lrMatch) return `ЛР ${lrMatch[1]}`;
  if (low.includes('лаб')) return 'ЛАБ';
  if (low.startsWith('кр') || low.includes('контрольн')) return 'КР';
  if (low.includes('экзамен')) return 'Экз';
  if (low.includes('итог') || low.includes('семестр')) return 'Итог';
  return '';
}

const LABEL_PRESETS = ['Пара', 'Лаб', 'Контрольная', 'Аттестация', 'Экзамен', 'Итог'];

export function GradesPage() {
  const {
    data,
    currentUser,
    canManage,
    semesters,
    viewedSemesterId,
    setViewedSemesterId,
    syncGradesFromSheets,
    addGrade,
    updateGrade,
    deleteGrade,
  } = useApp();
  const [tab, setTab] = useState<'journal' | 'mine' | 'calculator'>('journal');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [syncingSheets, setSyncingSheets] = useState(false);

  const semesterGrades = useMemo(
    () => data.grades.filter((g) => (g.semesterId || '2026-fall') === viewedSemesterId),
    [data.grades, viewedSemesterId]
  );
  const viewedSemester = semesters.find((s) => s.id === viewedSemesterId);
  const archiveSemester = semesters.find((s) => s.id !== viewedSemesterId && data.grades.some((g) => (g.semesterId || '2026-fall') === s.id));

  // Add/Edit grade modal
  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [editingGrade, setEditingGrade] = useState<GradeEntry | null>(null);
  const [gradeStudentId, setGradeStudentId] = useState(data.students[0]?.id ?? '');
  const [gradeSubjectId, setGradeSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [gradeValue, setGradeValue] = useState<2 | 3 | 4 | 5>(5);
  const [gradeLabel, setGradeLabel] = useState('Пара');
  const [gradeDate, setGradeDate] = useState(getTodayISO());

  // Gradebook student selection (admins/managers can inspect any student)
  const myStudentId = currentUser?.id ?? data.students[0]?.id ?? '';
  const [viewedStudentId, setViewedStudentId] = useState(myStudentId);
  const activeGradebookStudentId = canManage ? viewedStudentId || myStudentId : myStudentId;
  // Calculator state
  const [calcStudentId, setCalcStudentId] = useState(myStudentId);
  const [calcSubjectId, setCalcSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [simulatedGrades, setSimulatedGrades] = useState<(2 | 3 | 4 | 5)[]>([]);

  const activeSubject = data.subjects.find((s) => s.id === selectedSubjectId);

  const openQuickAdd = (stuId: string, subId: string, date = getTodayISO(), label = 'Пара') => {
    setEditingGrade(null);
    setGradeStudentId(stuId);
    setGradeSubjectId(subId);
    setGradeDate(date);
    setGradeLabel(label);
    setGradeValue(5);
    setGradeModalOpen(true);
  };

  const openEditGrade = (g: GradeEntry) => {
    if (!canManage) return;
    setEditingGrade(g);
    setGradeStudentId(g.studentId);
    setGradeSubjectId(g.subjectId);
    setGradeValue(g.value);
    setGradeLabel(g.label);
    setGradeDate(g.date);
    setGradeModalOpen(true);
  };

  const handleSaveGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeStudentId || !gradeSubjectId) return;
    const cleanLabel = gradeLabel.trim() || 'Оценка';
    if (editingGrade) {
      void updateGrade({
        ...editingGrade,
        studentId: gradeStudentId,
        subjectId: gradeSubjectId,
        value: gradeValue,
        label: cleanLabel,
        date: gradeDate,
      });
    } else {
      void addGrade({
        studentId: gradeStudentId,
        subjectId: gradeSubjectId,
        value: gradeValue,
        label: cleanLabel,
        date: gradeDate,
      });
    }
    setGradeModalOpen(false);
    setEditingGrade(null);
  };

  // Columns for the single-subject paper-journal grid (regular grades grouped by date; final grade gets its own sticky column)
  const subjectJournal = useMemo(() => {
    if (selectedSubjectId === 'all') return null;
    const subGrades = semesterGrades.filter((g) => g.subjectId === selectedSubjectId);
    const regular = subGrades.filter((g) => !isFinalGrade(g));
    const finals = subGrades.filter((g) => isFinalGrade(g));

    const dateTagMap = new Map<string, string>();
    for (const g of regular) {
      const prev = dateTagMap.get(g.date);
      const tag = shortColTag(g.label);
      if (!prev && tag) dateTagMap.set(g.date, tag);
    }
    const dates = Array.from(new Set(regular.map((g) => g.date))).sort();

    const byStudent = new Map<
      string,
      {
        byDate: Map<string, GradeEntry[]>;
        finals: GradeEntry[];
        avg: number | null;
      }
    >();
    for (const stu of data.students) {
      const stuAll = subGrades.filter((g) => g.studentId === stu.id);
      const byDate = new Map<string, GradeEntry[]>();
      for (const g of regular.filter((x) => x.studentId === stu.id)) {
        const arr = byDate.get(g.date) ?? [];
        arr.push(g);
        byDate.set(g.date, arr);
      }
      const stuFinals = finals
        .filter((x) => x.studentId === stu.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      byStudent.set(stu.id, {
        byDate,
        finals: stuFinals,
        avg: calcAverage(stuAll),
      });
    }

    return { dates, dateTagMap, byStudent, hasFinals: finals.length > 0 };
  }, [semesterGrades, data.students, selectedSubjectId]);

  // Personal / selected student gradebook stats
  const myGradesData = useMemo(() => {
    const stuGrades = semesterGrades.filter((g) => g.studentId === activeGradebookStudentId);
    const overallAvg = calcAverage(stuGrades);
    const perSubject = data.subjects.map((sub) => {
      const list = stuGrades
        .filter((g) => g.subjectId === sub.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      const avg = calcAverage(list);
      const finals = list.filter(isFinalGrade);
      const latestFinal = finals[finals.length - 1] ?? null;
      return { sub, list, avg, latestFinal };
    });
    const scholarship = getScholarshipStatus(perSubject.map((x) => x.avg));
    return { totalCount: stuGrades.length, overallAvg, perSubject, scholarship };
  }, [semesterGrades, data.subjects, activeGradebookStudentId]);

  // Calculator computations
  const calcData = useMemo(() => {
    const existingGrades = semesterGrades
      .filter((g) => g.studentId === calcStudentId && g.subjectId === calcSubjectId)
      .map((g) => g.value);
    const combined = [...existingGrades, ...simulatedGrades];
    const currentAvg =
      existingGrades.length > 0
        ? existingGrades.reduce((a, b) => a + b, 0) / existingGrades.length
        : null;
    const simAvg =
      combined.length > 0 ? combined.reduce((a, b) => a + b, 0) / combined.length : null;

    const fivesFor5 = calcGradesNeededForTarget(combined, 4.5, 5);
    const foursFor4 = calcGradesNeededForTarget(combined, 3.5, 4);
    const fivesFor4 = calcGradesNeededForTarget(combined, 3.5, 5);

    const perSubjectAverages = data.subjects.map((sub) => {
      const vals = semesterGrades
        .filter((g) => g.studentId === calcStudentId && g.subjectId === sub.id)
        .map((g) => g.value);
      const list = sub.id === calcSubjectId ? [...vals, ...simulatedGrades] : vals;
      return list.length > 0 ? list.reduce((a, b) => a + b, 0) / list.length : null;
    });
    const scholarship = getScholarshipStatus(perSubjectAverages);

    return {
      existingGrades,
      combined,
      currentAvg,
      simAvg,
      fivesFor5,
      foursFor4,
      fivesFor4,
      scholarship,
    };
  }, [semesterGrades, data.subjects, calcStudentId, calcSubjectId, simulatedGrades]);

  const handleGradeDelete = (g: GradeEntry) => {
    if (!canManage) return;
    if (window.confirm(`Удалить оценку «${g.value}» (${g.label}, ${formatDateShort(g.date)})?`)) {
      void deleteGrade(g.id);
    }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Оценки"
        subtitle={`${viewedSemester?.label ?? data.semesterLabel} · журнал, зачётка и калькулятор стипендии`}
        actions={
          <>
            <select
              aria-label="Выбор семестра"
              value={viewedSemesterId}
              onChange={(e) => setViewedSemesterId(e.target.value)}
              className="h-9 rounded-lg border border-[#171717]/12 bg-white px-3 text-xs font-medium text-[#171717] outline-none focus:border-[#2563eb] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#ededed]"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}{s.archived ? ' (архив)' : ''}
                </option>
              ))}
            </select>
            {canManage && data.gradeSheetsConfigured && (
              <button
                type="button"
                disabled={syncingSheets}
                onClick={() => {
                  setSyncingSheets(true);
                  void syncGradesFromSheets().finally(() => setSyncingSheets(false));
                }}
                className={btnSecondary}
                title="Подтянуть свежие оценки из Google Таблиц"
              >
                <RefreshCw
                  className={`h-4 w-4 text-[#6b6b70] dark:text-[#85858b] ${
                    syncingSheets ? 'animate-spin' : ''
                  }`}
                  strokeWidth={1.5}
                />
                Синхронизировать
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() =>
                  openQuickAdd(
                    data.students[0]?.id ?? '',
                    selectedSubjectId !== 'all' ? selectedSubjectId : data.subjects[0]?.id ?? ''
                  )
                }
                className={btnPrimary}
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                Выставить оценку
              </button>
            )}
          </>
        }
      />

      {semesterGrades.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2563eb]/20 bg-[#2563eb]/6 px-4 py-3 text-xs text-[#1d4ed8] dark:border-[#60a5fa]/25 dark:bg-[#60a5fa]/10 dark:text-[#93c5fd]">
          <span>
            В семестре «{viewedSemester?.label ?? viewedSemesterId}» оценок пока нет — новый семестр начат с чистого листа.
          </span>
          {archiveSemester && (
            <button
              type="button"
              onClick={() => setViewedSemesterId(archiveSemester.id)}
              className="font-medium underline underline-offset-2 cursor-pointer"
            >
              Открыть архив: {archiveSemester.label}
            </button>
          )}
        </div>
      )}

      {/* Mode switcher */}
      <div className="no-scrollbar flex max-w-full overflow-x-auto rounded-lg border border-[#171717]/10 bg-white p-0.5 sm:inline-flex dark:border-[#ededed]/10 dark:bg-[#19191b]">
        {[
          { id: 'journal' as const, label: 'Журнал группы', icon: Table2 },
          { id: 'mine' as const, label: canManage ? 'Оценки студента' : 'Мои оценки', icon: User },
          { id: 'calculator' as const, label: 'Калькулятор', icon: Calculator },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:px-3.5 sm:text-sm ${
                active
                  ? 'bg-[#171717] text-white dark:bg-[#ededed] dark:text-[#141415]'
                  : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ===== TAB 1: GROUP JOURNAL ===== */}
      {tab === 'journal' && (
        <div className="space-y-4">
          {/* Single clean scrollable row of subjects */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedSubjectId('all')}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedSubjectId === 'all'
                  ? 'border-[#2563eb] bg-[#2563eb] text-white'
                  : 'border-[#171717]/10 bg-white text-[#525252] hover:border-[#171717]/25 dark:border-[#ededed]/10 dark:bg-[#19191b] dark:text-[#a1a1a6] dark:hover:border-[#ededed]/25'
              }`}
            >
              Сводка
            </button>
            {data.subjects.map((sub) => {
              const active = selectedSubjectId === sub.id;
              const pal = SUBJECT_COLORS[sub.color] ?? SUBJECT_COLORS.indigo;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-[#2563eb] bg-[#2563eb] text-white'
                      : 'border-[#171717]/10 bg-white text-[#525252] hover:border-[#171717]/25 dark:border-[#ededed]/10 dark:bg-[#19191b] dark:text-[#a1a1a6] dark:hover:border-[#ededed]/25'
                  }`}
                >
                  {!active && <span className={`h-1.5 w-1.5 rounded-full ${pal.dot}`} />}
                  {sub.shortName}
                </button>
              );
            })}
          </div>

          {selectedSubjectId === 'all' ? (
            /* ===== SUMMARY MATRIX (Students × Subjects) ===== */
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-0 text-left text-xs">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-30 w-[30px] min-w-[30px] max-w-[30px] border-r border-b-2 border-[#171717]/12 bg-[#f4f4f5] px-1 py-3 text-center font-medium text-[#6b6b70] sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] sm:px-2 dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#85858b]">
                        №
                      </th>
                      <th className="sticky left-[30px] z-30 w-[128px] min-w-[128px] max-w-[128px] border-r-2 border-b-2 border-[#171717]/12 bg-[#f4f4f5] px-2 py-3 font-medium text-[#171717] sm:left-[42px] sm:w-[200px] sm:min-w-[200px] sm:max-w-[200px] sm:px-3 md:w-[240px] md:min-w-[240px] md:max-w-[240px] dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#ededed]">
                        ФИО
                      </th>
                      {data.subjects.map((sub) => (
                        <th
                          key={sub.id}
                          onClick={() => setSelectedSubjectId(sub.id)}
                          title={`Открыть журнал: ${sub.name} (${sub.teacher})`}
                          className="min-w-[74px] cursor-pointer border-r border-b-2 border-r-[#171717]/8 border-b-[#171717]/12 bg-[#f4f4f5] px-2 py-2.5 text-center font-medium text-[#525252] transition-colors hover:text-[#2563eb] dark:border-r-[#ededed]/8 dark:border-b-[#ededed]/14 dark:bg-[#232325] dark:text-[#a1a1a6] dark:hover:text-[#60a5fa]"
                        >
                          <div className="whitespace-nowrap">{sub.shortName}</div>
                          <div className="mt-0.5 text-[10px] font-normal text-[#85858b]">
                            {sub.controlType === 'exam'
                              ? 'Экз'
                              : sub.controlType === 'diff_credit'
                                ? 'ДЗ'
                                : 'Зач'}
                          </div>
                        </th>
                      ))}
                      <th className="w-[72px] min-w-[72px] max-w-[72px] border-b-2 border-l-2 border-[#171717]/12 bg-[#e8f0fe] px-2 py-3 text-center font-medium text-[#1d4ed8] md:sticky md:right-0 md:z-30 md:w-[76px] md:min-w-[76px] md:max-w-[76px] dark:border-[#ededed]/14 dark:bg-[#17253d] dark:text-[#93c5fd]">
                        Ср. балл
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.map((stu, rowIdx) => {
                      const stuGrades = semesterGrades.filter((g) => g.studentId === stu.id);
                      const overallAvg = calcAverage(stuGrades);
                      const isMe = currentUser?.id === stu.id;
                      const cellBg = isMe
                        ? 'bg-[#eff6ff] dark:bg-[#1b2434]'
                        : rowIdx % 2 === 1
                          ? 'bg-[#fafafa] dark:bg-[#1d1d20]'
                          : 'bg-white dark:bg-[#19191b]';

                      return (
                        <tr key={stu.id}>
                          <td
                            className={`sticky left-0 z-20 w-[30px] min-w-[30px] max-w-[30px] border-r border-b border-[#171717]/10 px-1 py-2.5 text-center font-mono text-[11px] tabular-nums text-[#85858b] sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] sm:px-2 dark:border-[#ededed]/8 ${cellBg}`}
                          >
                            {rowIdx + 1}.
                          </td>
                          <td
                            title={stu.fullName}
                            className={`sticky left-[30px] z-20 w-[128px] min-w-[128px] max-w-[128px] border-r-2 border-b border-[#171717]/12 px-2 py-2.5 font-medium text-[#171717] sm:left-[42px] sm:w-[200px] sm:min-w-[200px] sm:max-w-[200px] sm:px-3 md:w-[240px] md:min-w-[240px] md:max-w-[240px] dark:border-[#ededed]/14 dark:text-[#ededed] ${cellBg}`}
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
                          {data.subjects.map((sub) => {
                            const list = stuGrades.filter((g) => g.subjectId === sub.id);
                            const avg = calcAverage(list);
                            const finals = list.filter(isFinalGrade);
                            const latestFinal = finals[finals.length - 1];
                            return (
                              <td
                                key={sub.id}
                                className={`border-r border-b border-r-[#171717]/8 border-b-[#171717]/8 px-2 py-2 text-center dark:border-r-[#ededed]/8 dark:border-b-[#ededed]/8 ${cellBg}`}
                              >
                                {list.length === 0 ? (
                                  <span className="text-[#c4c4c8] dark:text-[#3f3f46]">—</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedSubjectId(sub.id)}
                                    title={`Оценок: ${list.length}${
                                      latestFinal ? ` · Итог: ${latestFinal.value}` : ''
                                    }`}
                                    className="inline-flex flex-col items-center cursor-pointer hover:opacity-80"
                                  >
                                    {latestFinal ? (
                                      <>
                                        <span
                                          className={`inline-flex h-6 min-w-[26px] items-center justify-center rounded-md border px-1.5 font-mono text-xs font-medium ${gradeColorClass(
                                            latestFinal.value
                                          )}`}
                                        >
                                          {latestFinal.value}
                                        </span>
                                        <span className="mt-0.5 font-mono text-[9px] tabular-nums text-[#85858b]">
                                          {avg?.toFixed(2)}
                                        </span>
                                      </>
                                    ) : (
                                      <span
                                        className={`font-mono text-xs font-medium tabular-nums ${avgTextClass(
                                          avg
                                        )}`}
                                      >
                                        {avg?.toFixed(2)}
                                      </span>
                                    )}
                                  </button>
                                )}
                              </td>
                            );
                          })}
                          <td className="w-[72px] min-w-[72px] max-w-[72px] border-b border-l-2 border-[#171717]/12 bg-[#f0f5ff] px-2 py-2.5 text-center font-mono text-xs font-medium tabular-nums md:sticky md:right-0 md:z-20 md:w-[76px] md:min-w-[76px] md:max-w-[76px] dark:border-[#ededed]/14 dark:bg-[#192334]">
                            <span className={avgTextClass(overallAvg)}>
                              {overallAvg !== null ? overallAvg.toFixed(2) : '—'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-[#171717]/8 px-4 py-2.5 text-[11px] text-[#6b6b70] dark:border-[#ededed]/8 dark:text-[#85858b]">
                Клик по названию предмета или оценке открывает журнал по датам. Цветная цифра — выставленный итог / экзамен, мелкая строка под ней — средний балл.
              </div>
            </Card>
          ) : (
            /* ===== PAPER-JOURNAL GRID FOR ONE SUBJECT (Students × Dates) ===== */
            <Card className="overflow-hidden">
              {activeSubject && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#171717]/8 px-3.5 py-3.5 sm:px-5 dark:border-[#ededed]/8">
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        (SUBJECT_COLORS[activeSubject.color] ?? SUBJECT_COLORS.indigo).dot
                      }`}
                    />
                    <div>
                      <h3 className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                        {activeSubject.name}
                      </h3>
                      <p className="text-xs text-[#6b6b70] dark:text-[#85858b]">
                        {activeSubject.teacher} · {CONTROL_TYPE_LABELS[activeSubject.controlType]}
                        {activeSubject.hoursTotal > 0 ? ` · ${activeSubject.hoursTotal} ч.` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectId('all')}
                    className="text-xs font-medium text-[#6b6b70] hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
                  >
                    ← К сводке
                  </button>
                </div>
              )}

              {subjectJournal && subjectJournal.dates.length === 0 && !subjectJournal.hasFinals ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-[#525252] dark:text-[#ededed]">
                    По этому предмету оценок пока нет
                  </p>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openQuickAdd(data.students[0]?.id ?? '', selectedSubjectId)}
                      className={`${btnSecondary} mt-3`}
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.5} />
                      Поставить первую оценку
                    </button>
                  )}
                </div>
              ) : (
                subjectJournal && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-separate border-spacing-0 text-left text-xs">
                      <thead>
                        <tr>
                          <th className="sticky left-0 z-30 w-[30px] min-w-[30px] max-w-[30px] border-r border-b-2 border-[#171717]/12 bg-[#f4f4f5] px-1 py-2.5 text-center font-medium text-[#6b6b70] sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] sm:px-2 dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#85858b]">
                            №
                          </th>
                          <th className="sticky left-[30px] z-30 w-[128px] min-w-[128px] max-w-[128px] border-r-2 border-b-2 border-[#171717]/12 bg-[#f4f4f5] px-2 py-2.5 font-medium text-[#171717] sm:left-[42px] sm:w-[200px] sm:min-w-[200px] sm:max-w-[200px] sm:px-3 md:w-[240px] md:min-w-[240px] md:max-w-[240px] dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#ededed]">
                            ФИО
                          </th>
                          {subjectJournal.dates.map((dt) => {
                            const tag = subjectJournal.dateTagMap.get(dt);
                            return (
                              <th
                                key={dt}
                                className="min-w-[56px] border-r border-b-2 border-r-[#171717]/8 border-b-[#171717]/12 bg-[#f4f4f5] px-1.5 py-2 text-center font-mono text-[11px] font-medium tabular-nums text-[#525252] dark:border-r-[#ededed]/8 dark:border-b-[#ededed]/14 dark:bg-[#232325] dark:text-[#a1a1a6]"
                              >
                                <div>{formatDateShort(dt)}</div>
                                {tag && (
                                  <div className="mt-0.5 font-sans text-[9px] font-normal text-[#85858b]">
                                    {tag}
                                  </div>
                                )}
                              </th>
                            );
                          })}
                          <th className="w-[68px] min-w-[68px] max-w-[68px] border-r border-b-2 border-l-2 border-[#171717]/12 bg-[#f4f4f5] px-1.5 py-2.5 text-center font-medium text-[#525252] md:sticky md:right-[60px] md:z-30 dark:border-[#ededed]/14 dark:bg-[#232325] dark:text-[#a1a1a6]">
                            Ср. балл
                          </th>
                          <th className="w-[60px] min-w-[60px] max-w-[60px] border-b-2 border-[#171717]/12 bg-[#e8f0fe] px-1.5 py-2.5 text-center font-medium text-[#1d4ed8] md:sticky md:right-0 md:z-30 dark:border-[#ededed]/14 dark:bg-[#17253d] dark:text-[#93c5fd]">
                            Итог
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.students.map((stu, rowIdx) => {
                          const row = subjectJournal.byStudent.get(stu.id);
                          const isMe = currentUser?.id === stu.id;
                          const latestFinal = row?.finals[row.finals.length - 1];
                          const cellBg = isMe
                            ? 'bg-[#eff6ff] dark:bg-[#1b2434]'
                            : rowIdx % 2 === 1
                              ? 'bg-[#fafafa] dark:bg-[#1d1d20]'
                              : 'bg-white dark:bg-[#19191b]';

                          return (
                            <tr key={stu.id}>
                              <td
                                className={`sticky left-0 z-20 w-[30px] min-w-[30px] max-w-[30px] border-r border-b border-[#171717]/10 px-1 py-2 text-center font-mono text-[11px] tabular-nums text-[#85858b] sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] sm:px-2 dark:border-[#ededed]/8 ${cellBg}`}
                              >
                                {rowIdx + 1}.
                              </td>
                              <td
                                title={stu.fullName}
                                className={`sticky left-[30px] z-20 w-[128px] min-w-[128px] max-w-[128px] border-r-2 border-b border-[#171717]/12 px-2 py-2 font-medium text-[#171717] sm:left-[42px] sm:w-[200px] sm:min-w-[200px] sm:max-w-[200px] sm:px-3 md:w-[240px] md:min-w-[240px] md:max-w-[240px] dark:border-[#ededed]/14 dark:text-[#ededed] ${cellBg}`}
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

                              {subjectJournal.dates.map((dt) => {
                                const cellGrades = row?.byDate.get(dt) ?? [];
                                return (
                                  <td
                                    key={dt}
                                    className={`border-r border-b border-r-[#171717]/8 border-b-[#171717]/8 p-1 text-center dark:border-r-[#ededed]/8 dark:border-b-[#ededed]/8 ${cellBg}`}
                                  >
                                    {cellGrades.length > 0 ? (
                                      <div className="flex items-center justify-center gap-1">
                                        {cellGrades.map((g) => (
                                          <button
                                            key={g.id}
                                            type="button"
                                            disabled={!canManage}
                                            onClick={() => openEditGrade(g)}
                                            title={`${g.label} · ${formatDateShort(g.date)}${
                                              canManage ? ' (клик — изменить)' : ''
                                            }`}
                                            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border font-mono text-xs font-medium ${gradeColorClass(
                                              g.value
                                            )} ${
                                              canManage
                                                ? 'cursor-pointer hover:opacity-80'
                                                : 'cursor-default'
                                            }`}
                                          >
                                            {g.value}
                                          </button>
                                        ))}
                                      </div>
                                    ) : canManage ? (
                                      <button
                                        type="button"
                                        onClick={() => openQuickAdd(stu.id, selectedSubjectId, dt)}
                                        title={`Поставить оценку за ${formatDateShort(dt)}`}
                                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#c4c4c8] transition-colors hover:bg-[#f4f4f5] hover:text-[#2563eb] cursor-pointer dark:text-[#3f3f46] dark:hover:bg-[#232325] dark:hover:text-[#60a5fa]"
                                      >
                                        +
                                      </button>
                                    ) : null}
                                  </td>
                                );
                              })}

                              <td className="w-[68px] min-w-[68px] max-w-[68px] border-r border-b border-l-2 border-[#171717]/12 bg-[#f4f4f5] px-1.5 py-2 text-center font-mono text-xs font-medium tabular-nums md:sticky md:right-[60px] md:z-20 dark:border-[#ededed]/14 dark:bg-[#232325]">
                                <span className={avgTextClass(row?.avg ?? null)}>
                                  {row?.avg !== null && row?.avg !== undefined
                                    ? row.avg.toFixed(2)
                                    : '—'}
                                </span>
                              </td>
                              <td className="w-[60px] min-w-[60px] max-w-[60px] border-b border-[#171717]/12 bg-[#f0f5ff] p-1 text-center md:sticky md:right-0 md:z-20 dark:border-[#ededed]/14 dark:bg-[#192334]">
                                {latestFinal ? (
                                  <button
                                    type="button"
                                    disabled={!canManage}
                                    onClick={() => openEditGrade(latestFinal)}
                                    title={`${latestFinal.label} · ${formatDateShort(latestFinal.date)}${
                                      canManage ? ' (клик — изменить)' : ''
                                    }`}
                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-md border font-mono text-xs font-medium ${gradeColorClass(
                                      latestFinal.value
                                    )} ${canManage ? 'cursor-pointer' : 'cursor-default'}`}
                                  >
                                    {latestFinal.value}
                                  </button>
                                ) : canManage ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openQuickAdd(stu.id, selectedSubjectId, getTodayISO(), 'Итог')
                                    }
                                    title="Выставить итог"
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#85858b] hover:bg-white/60 hover:text-[#2563eb] cursor-pointer dark:hover:bg-[#232325]"
                                  >
                                    +
                                  </button>
                                ) : (
                                  <span className="text-[#85858b]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {canManage && (
                <div className="border-t border-[#171717]/8 px-4 py-2.5 text-[11px] text-[#6b6b70] dark:border-[#ededed]/8 dark:text-[#85858b]">
                  Клик по <span className="font-mono">+</span> в пустой клетке — поставить оценку; клик по оценке — изменить или удалить.
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* ===== TAB 2: MY GRADES / STUDENT GRADEBOOK (Admin can pick any student) ===== */}
      {tab === 'mine' && (
        <div className="space-y-4">
          {canManage && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-[#6b6b70] dark:text-[#85858b]">
                Студент:
              </label>
              <select
                value={activeGradebookStudentId}
                onChange={(e) => setViewedStudentId(e.target.value)}
                className={`${inputClass} w-full sm:max-w-xs`}
              >
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                    {s.id === currentUser?.id ? ' (Вы)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Общий средний балл</div>
              <div
                className={`mt-1 font-mono text-2xl font-medium tabular-nums ${avgTextClass(
                  myGradesData.overallAvg
                )}`}
              >
                {myGradesData.overallAvg !== null ? myGradesData.overallAvg.toFixed(2) : '—'}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Всего оценок</div>
              <div className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#171717] dark:text-[#ededed]">
                {myGradesData.totalCount}
              </div>
            </Card>
            <Card className="col-span-2 p-4 sm:col-span-1">
              <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Стипендия (прогноз)</div>
              <div className={`mt-1.5 text-sm font-medium ${myGradesData.scholarship.colorClass}`}>
                {myGradesData.scholarship.title}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="divide-y divide-[#171717]/8 dark:divide-[#ededed]/8">
              {myGradesData.perSubject.map(({ sub, list, avg, latestFinal }) => {
                const pal = SUBJECT_COLORS[sub.color] ?? SUBJECT_COLORS.indigo;
                return (
                  <div
                    key={sub.id}
                    className="flex flex-col gap-3 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0 sm:w-56 sm:shrink-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${pal.dot}`} />
                        <span className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                          {sub.name}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-4 text-xs text-[#6b6b70] dark:text-[#85858b]">
                        {sub.teacher} · {CONTROL_TYPE_LABELS[sub.controlType]}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-wrap items-center gap-1.5">
                      {list.length === 0 ? (
                        <span className="text-xs text-[#85858b]">Оценок пока нет</span>
                      ) : (
                        list.map((g) => (
                          <div
                            key={g.id}
                            title={`${g.label} · ${formatDateShort(g.date)}${
                              canManage ? ' (клик — изменить)' : ''
                            }`}
                            className="flex flex-col items-center"
                          >
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={() => openEditGrade(g)}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border font-mono text-xs font-medium ${gradeColorClass(
                                g.value
                              )} ${isFinalGrade(g) ? 'ring-1 ring-[#2563eb]/40' : ''} ${
                                canManage ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                              }`}
                            >
                              {g.value}
                            </button>
                            <span className="mt-0.5 font-mono text-[9px] tabular-nums text-[#85858b]">
                              {isFinalGrade(g) ? 'итог' : formatDateShort(g.date)}
                            </span>
                          </div>
                        ))
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => openQuickAdd(activeGradebookStudentId, sub.id)}
                          title={`Добавить оценку по предмету ${sub.shortName}`}
                          className="mb-3 inline-flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-[#171717]/15 text-xs text-[#85858b] transition-colors hover:border-[#2563eb] hover:text-[#2563eb] cursor-pointer dark:border-[#ededed]/15 dark:hover:border-[#60a5fa] dark:hover:text-[#60a5fa]"
                        >
                          +
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-3 self-end sm:self-center">
                      <div className="text-right">
                        <div className="text-[10px] text-[#85858b]">Ср.</div>
                        <div
                          className={`font-mono text-sm font-medium tabular-nums ${avgTextClass(avg)}`}
                        >
                          {avg !== null ? avg.toFixed(2) : '—'}
                        </div>
                      </div>
                      {latestFinal && (
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-sm font-medium ${gradeColorClass(
                            latestFinal.value
                          )}`}
                          title={latestFinal.label}
                        >
                          {latestFinal.value}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* ===== TAB 3: CALCULATOR ===== */}
      {tab === 'calculator' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="p-4 sm:p-5 lg:col-span-2">
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                  Студент
                </label>
                <select
                  value={calcStudentId}
                  onChange={(e) => {
                    setCalcStudentId(e.target.value);
                    setSimulatedGrades([]);
                  }}
                  className={inputClass}
                >
                  {data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                  Предмет для расчёта
                </label>
                <select
                  value={calcSubjectId}
                  onChange={(e) => {
                    setCalcSubjectId(e.target.value);
                    setSimulatedGrades([]);
                  }}
                  className={inputClass}
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mb-4 rounded-xl bg-[#f4f4f5] p-4 dark:bg-[#232325]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">
                    Текущие оценки ({calcData.existingGrades.length})
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {calcData.existingGrades.length === 0 ? (
                      <span className="text-xs text-[#85858b]">Пока пусто</span>
                    ) : (
                      calcData.existingGrades.map((v, i) => (
                        <Badge
                          key={i}
                          className={`${gradeColorClass(v)} font-mono text-sm font-medium`}
                        >
                          {v}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Сейчас</div>
                  <div
                    className={`font-mono text-2xl font-medium tabular-nums ${avgTextClass(
                      calcData.currentAvg
                    )}`}
                  >
                    {calcData.currentAvg !== null ? calcData.currentAvg.toFixed(2) : '—'}
                  </div>
                </div>
              </div>
            </div>

            <div className="mb-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                  Смоделировать будущие оценки (не сохраняется)
                </span>
                {simulatedGrades.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSimulatedGrades([])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#6b6b70] hover:text-[#2563eb] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Сбросить
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {([5, 4, 3, 2] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSimulatedGrades((prev) => [...prev, g])}
                    className={`rounded-lg border px-4 py-2 font-mono text-sm font-medium transition active:scale-95 cursor-pointer ${gradeColorClass(
                      g
                    )}`}
                  >
                    + {g}
                  </button>
                ))}
              </div>
              {simulatedGrades.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[#6b6b70] dark:text-[#85858b]">Добавлено:</span>
                  {simulatedGrades.map((v, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        setSimulatedGrades((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className={`rounded-md border px-2 py-0.5 font-mono text-xs font-medium cursor-pointer ${gradeColorClass(
                        v
                      )}`}
                    >
                      {v} ×
                    </button>
                  ))}
                  <span className="w-full font-mono text-sm font-medium sm:ml-auto sm:w-auto">
                    Новый балл:{' '}
                    <span className={avgTextClass(calcData.simAvg)}>
                      {calcData.simAvg !== null ? calcData.simAvg.toFixed(2) : '—'}
                    </span>
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#171717]/8 bg-[#f4f4f5]/70 p-4 dark:border-[#ededed]/8 dark:bg-[#141415]">
                <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">
                  Цель: итоговая «5» (≥ 4.50)
                </div>
                <div className="mt-1.5 font-mono text-lg font-medium tabular-nums text-[#16a34a] sm:text-xl dark:text-[#4cc38a]">
                  {calcData.fivesFor5 === 0
                    ? 'Уже достигнуто'
                    : typeof calcData.fivesFor5 === 'number'
                      ? `${calcData.fivesFor5} ${pluralizeRu(
                          calcData.fivesFor5,
                          'пятёрка',
                          'пятёрки',
                          'пятёрок'
                        )}`
                      : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#171717]/8 bg-[#f4f4f5]/70 p-4 dark:border-[#ededed]/8 dark:bg-[#141415]">
                <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">
                  Цель: итоговая «4» (≥ 3.50)
                </div>
                <div className="mt-1.5 font-mono text-lg font-medium tabular-nums text-[#2563eb] sm:text-xl dark:text-[#60a5fa]">
                  {calcData.foursFor4 === 0
                    ? 'Уже достигнуто'
                    : `${calcData.foursFor4} «4» или ${calcData.fivesFor4} «5»`}
                </div>
              </div>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-5">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563eb]/10 text-[#2563eb] dark:bg-[#60a5fa]/15 dark:text-[#60a5fa]">
                  <TrendingUp className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <h3 className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                  Прогноз стипендии
                </h3>
              </div>
              <div className={`text-base font-medium ${calcData.scholarship.colorClass}`}>
                {calcData.scholarship.title}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#525252] dark:text-[#85858b]">
                {calcData.scholarship.description}
              </p>
            </div>
            <div className="mt-5 rounded-xl bg-[#f4f4f5] p-3 text-[11px] leading-relaxed text-[#6b6b70] dark:bg-[#232325] dark:text-[#85858b]">
              От 4.50 по всем предметам — повышенная; от 3.50 без троек — обычная; ниже 3.50 хотя бы
              по одному — без академической.
            </div>
          </Card>
        </div>
      )}

      {/* Add / Edit grade modal */}
      <Modal
        open={gradeModalOpen}
        title={editingGrade ? 'Редактировать оценку' : 'Выставить оценку'}
        onClose={() => {
          setGradeModalOpen(false);
          setEditingGrade(null);
        }}
      >
        <form onSubmit={handleSaveGrade} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
              Студент
            </label>
            <select
              value={gradeStudentId}
              onChange={(e) => setGradeStudentId(e.target.value)}
              className={inputClass}
            >
              {data.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
              Предмет
            </label>
            <select
              value={gradeSubjectId}
              onChange={(e) => setGradeSubjectId(e.target.value)}
              className={inputClass}
            >
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
              Оценка
            </label>
            <div className="grid grid-cols-4 gap-2">
              {([5, 4, 3, 2] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setGradeValue(v)}
                  className={`rounded-lg border py-2.5 font-mono text-base font-medium transition cursor-pointer ${
                    gradeValue === v
                      ? 'ring-2 ring-[#2563eb] ' + gradeColorClass(v)
                      : 'border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                Тип / подпись
              </label>
              <input
                type="text"
                value={gradeLabel}
                onChange={(e) => setGradeLabel(e.target.value)}
                placeholder="Пара, ЛР, Итог..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                Дата
              </label>
              <input
                type="date"
                value={gradeDate}
                onChange={(e) => setGradeDate(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LABEL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setGradeLabel(preset)}
                className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                  gradeLabel === preset
                    ? 'border-[#2563eb] bg-[#2563eb]/10 text-[#1d4ed8] dark:text-[#93c5fd]'
                    : 'border-[#171717]/10 text-[#6b6b70] hover:border-[#171717]/25 dark:border-[#ededed]/10 dark:text-[#85858b]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {editingGrade ? (
              <button
                type="button"
                onClick={() => {
                  handleGradeDelete(editingGrade);
                  setGradeModalOpen(false);
                  setEditingGrade(null);
                }}
                className={btnDanger}
              >
                Удалить
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setGradeModalOpen(false);
                  setEditingGrade(null);
                }}
                className={btnSecondary}
              >
                Отмена
              </button>
              <button type="submit" className={btnPrimary}>
                Сохранить
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
