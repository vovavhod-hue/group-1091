import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Plus,
  RotateCcw,
  Table2,
  Trash2,
  TrendingUp,
  UserPlus,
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
import {
  Badge,
  btnPrimary,
  btnSecondary,
  Card,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

export function GradesPage() {
  const { data, currentUser, isStarosta, addGrade, deleteGrade, addStudent } = useApp();
  const [tab, setTab] = useState<'journal' | 'calculator'>('journal');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');

  // Add grade modal
  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [gradeStudentId, setGradeStudentId] = useState(data.students[0]?.id ?? '');
  const [gradeSubjectId, setGradeSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [gradeValue, setGradeValue] = useState<2 | 3 | 4 | 5>(5);
  const [gradeLabel, setGradeLabel] = useState('Практика');
  const [gradeDate, setGradeDate] = useState(getTodayISO());

  // Add student modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentSubgroup, setNewStudentSubgroup] = useState<1 | 2>(1);

  // Calculator state
  const myStudentId = currentUser?.studentId ?? data.students[0]?.id ?? '';
  const [calcStudentId, setCalcStudentId] = useState(myStudentId);
  const [calcSubjectId, setCalcSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [simulatedGrades, setSimulatedGrades] = useState<(2 | 3 | 4 | 5)[]>([]);

  const handleAddGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeStudentId || !gradeSubjectId) return;
    addGrade({
      studentId: gradeStudentId,
      subjectId: gradeSubjectId,
      value: gradeValue,
      label: gradeLabel.trim() || 'Оценка',
      date: gradeDate,
    });
    setGradeModalOpen(false);
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (newStudentName.trim().length < 2) return;
    addStudent(newStudentName, newStudentSubgroup);
    setNewStudentName('');
    setStudentModalOpen(false);
  };

  // Calculator computations
  const calcData = useMemo(() => {
    const existingGrades = data.grades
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
      const vals = data.grades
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
  }, [data.grades, data.subjects, calcStudentId, calcSubjectId, simulatedGrades]);

  const activeSubject = data.subjects.find((s) => s.id === selectedSubjectId);

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Оценки и средний балл"
        subtitle="Общий журнал группы и калькулятор прогноза стипендии"
        actions={
          isStarosta && (
            <>
              <button
                type="button"
                onClick={() => setStudentModalOpen(true)}
                className={btnSecondary}
              >
                <UserPlus className="h-4 w-4" />
                Студент
              </button>
              <button
                type="button"
                onClick={() => {
                  setGradeSubjectId(
                    selectedSubjectId !== 'all' ? selectedSubjectId : data.subjects[0]?.id ?? ''
                  );
                  setGradeStudentId(data.students[0]?.id ?? '');
                  setGradeModalOpen(true);
                }}
                className={btnPrimary}
              >
                <Plus className="h-4 w-4" />
                Выставить оценку
              </button>
            </>
          )
        }
      />

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('journal')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            tab === 'journal'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Table2 className="h-4 w-4" />
          Журнал оценок
        </button>
        <button
          type="button"
          onClick={() => setTab('calculator')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            tab === 'calculator'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <Calculator className="h-4 w-4" />
          Калькулятор и стипендия
        </button>
      </div>

      {tab === 'journal' ? (
        <div className="space-y-4">
          {/* Subject filter pills */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedSubjectId('all')}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                selectedSubjectId === 'all'
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Сводка по всем предметам
            </button>
            {data.subjects.map((sub) => {
              const active = selectedSubjectId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {sub.shortName}
                </button>
              );
            })}
          </div>

          {selectedSubjectId === 'all' ? (
            /* Full matrix: students x subjects (average) */
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50">
                      <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        Студент
                      </th>
                      {data.subjects.map((sub) => (
                        <th
                          key={sub.id}
                          className="cursor-pointer px-3 py-3 text-center text-xs font-semibold text-slate-600 transition hover:text-indigo-600 dark:text-slate-300"
                          onClick={() => setSelectedSubjectId(sub.id)}
                          title={`Открыть журнал: ${sub.name}`}
                        >
                          <div>{sub.shortName}</div>
                          <div className="mt-0.5 text-[10px] font-normal text-slate-400">
                            {CONTROL_TYPE_LABELS[sub.controlType]}
                          </div>
                        </th>
                      ))}
                      <th className="px-4 py-3 text-center text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        Средний
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.students.map((stu) => {
                      const stuGrades = data.grades.filter((g) => g.studentId === stu.id);
                      const overallAvg = calcAverage(stuGrades);
                      const isMe = currentUser?.studentId === stu.id;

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
                              isMe
                                ? 'bg-indigo-50/90 dark:bg-slate-900'
                                : 'bg-white dark:bg-slate-900'
                            }`}
                          >
                            {stu.fullName}
                            {isMe && (
                              <span className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300">
                                Вы
                              </span>
                            )}
                          </td>
                          {data.subjects.map((sub) => {
                            const subGrades = stuGrades.filter((g) => g.subjectId === sub.id);
                            const avg = calcAverage(subGrades);
                            return (
                              <td key={sub.id} className="px-3 py-3 text-center">
                                {avg !== null ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedSubjectId(sub.id)}
                                    className={`font-mono text-sm font-bold tabular-nums cursor-pointer hover:underline ${avgTextClass(
                                      avg
                                    )}`}
                                    title={`Оценок: ${subGrades.length}`}
                                  >
                                    {avg.toFixed(2)}
                                  </button>
                                ) : (
                                  <span className="text-slate-300 dark:text-slate-600">—</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold tabular-nums dark:bg-slate-800 ${avgTextClass(
                                overallAvg
                              )}`}
                            >
                              {overallAvg !== null ? overallAvg.toFixed(2) : '—'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            /* Single subject detailed grades */
            <Card className="overflow-hidden">
              {activeSubject && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-3 w-3 rounded-full ${
                        (SUBJECT_COLORS[activeSubject.color] ?? SUBJECT_COLORS.indigo).dot
                      }`}
                    />
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {activeSubject.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {activeSubject.teacher} · {CONTROL_TYPE_LABELS[activeSubject.controlType]} ·{' '}
                        {activeSubject.hoursTotal} ч.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.students.map((stu) => {
                  const list = data.grades.filter(
                    (g) => g.studentId === stu.id && g.subjectId === selectedSubjectId
                  );
                  const avg = calcAverage(list);
                  return (
                    <div
                      key={stu.id}
                      className="flex flex-col gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-44 text-sm font-semibold text-slate-900 dark:text-white">
                        {stu.fullName}
                      </div>
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        {list.length === 0 ? (
                          <span className="text-xs text-slate-400">Оценок пока нет</span>
                        ) : (
                          list.map((g) => (
                            <div
                              key={g.id}
                              className={`group inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold ${gradeColorClass(
                                g.value
                              )}`}
                              title={`${g.label} · ${formatDateShort(g.date)}`}
                            >
                              <span className="font-mono text-sm font-bold">{g.value}</span>
                              <span className="text-[10px] opacity-80">{g.label}</span>
                              {isStarosta && (
                                <button
                                  type="button"
                                  onClick={() => deleteGrade(g.id)}
                                  className="ml-0.5 rounded opacity-60 transition hover:opacity-100 cursor-pointer"
                                  aria-label="Удалить оценку"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                      <div className="flex items-center gap-3 self-end sm:self-center">
                        <span
                          className={`font-mono text-sm font-bold tabular-nums ${avgTextClass(avg)}`}
                        >
                          {avg !== null ? avg.toFixed(2) : '—'}
                        </span>
                        {isStarosta && (
                          <button
                            type="button"
                            onClick={() => {
                              setGradeStudentId(stu.id);
                              setGradeSubjectId(selectedSubjectId);
                              setGradeModalOpen(true);
                            }}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 cursor-pointer dark:border-slate-700 dark:text-slate-300"
                          >
                            +
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      ) : (
        /* GPA & Scholarship Calculator */
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Предмет для симуляции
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

            <div className="mb-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Текущие оценки ({calcData.existingGrades.length})
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {calcData.existingGrades.length === 0 ? (
                      <span className="text-xs text-slate-400">Пока пусто</span>
                    ) : (
                      calcData.existingGrades.map((v, i) => (
                        <Badge key={i} className={`${gradeColorClass(v)} font-mono text-sm font-bold`}>
                          {v}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Сейчас</div>
                  <div
                    className={`font-mono text-2xl font-bold tabular-nums ${avgTextClass(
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
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Смоделировать будущие оценки (не сохраняется в журнал)
                </span>
                {simulatedGrades.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSimulatedGrades([])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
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
                    className={`rounded-xl border px-4 py-2 font-mono text-sm font-bold transition active:scale-95 cursor-pointer ${gradeColorClass(
                      g
                    )}`}
                  >
                    + {g}
                  </button>
                ))}
              </div>
              {simulatedGrades.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Добавлено:</span>
                  {simulatedGrades.map((v, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        setSimulatedGrades((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      title="Нажмите, чтобы убрать"
                      className={`rounded-lg border px-2 py-0.5 font-mono text-xs font-bold cursor-pointer ${gradeColorClass(
                        v
                      )}`}
                    >
                      {v} ×
                    </button>
                  ))}
                  <span className="ml-auto font-mono text-sm font-bold">
                    Новый балл:{' '}
                    <span className={avgTextClass(calcData.simAvg)}>
                      {calcData.simAvg !== null ? calcData.simAvg.toFixed(2) : '—'}
                    </span>
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Цель: итоговая «5» (≥ 4.50)
                </div>
                <div className="mt-1.5 text-2xl font-extrabold text-emerald-800 tabular-nums dark:text-emerald-200">
                  {calcData.fivesFor5 === 0
                    ? 'Уже достигнуто!'
                    : typeof calcData.fivesFor5 === 'number'
                      ? `${calcData.fivesFor5} ${pluralizeRu(calcData.fivesFor5, 'пятёрка', 'пятёрки', 'пятёрок')}`
                      : '—'}
                </div>
                <p className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                  подряд без других оценок
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 p-4 dark:border-sky-900/60 dark:bg-sky-950/30">
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                  Цель: итоговая «4» (≥ 3.50)
                </div>
                <div className="mt-1.5 text-2xl font-extrabold text-sky-800 tabular-nums dark:text-sky-200">
                  {calcData.foursFor4 === 0
                    ? 'Уже достигнуто!'
                    : `Нужно: ${calcData.foursFor4} «4» или ${calcData.fivesFor4} «5»`}
                </div>
                <p className="mt-1 text-[11px] text-sky-700/80 dark:text-sky-300/80">
                  для прохода на обычную стипендию
                </p>
              </div>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-5">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Прогноз стипендии
                </h3>
              </div>
              <div className={`text-lg font-extrabold ${calcData.scholarship.colorClass}`}>
                {calcData.scholarship.title}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {calcData.scholarship.description}
              </p>
            </div>

            <div className="mt-5 rounded-xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <strong className="text-slate-700 dark:text-slate-200">Как считается:</strong>{' '}
              средний от 4.50 по всем предметам → повышенная; от 3.50 без троек → обычная; ниже
              3.50 хотя бы по одному предмету → риск потери академической стипендии.
            </div>
          </Card>
        </div>
      )}

      {/* Add grade modal */}
      <Modal
        open={gradeModalOpen}
        title="Выставить оценку"
        onClose={() => setGradeModalOpen(false)}
      >
        <form onSubmit={handleAddGrade} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Оценка
            </label>
            <div className="grid grid-cols-4 gap-2">
              {([5, 4, 3, 2] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setGradeValue(v)}
                  className={`rounded-xl border py-2.5 font-mono text-base font-bold transition cursor-pointer ${
                    gradeValue === v
                      ? 'ring-2 ring-indigo-500 ' + gradeColorClass(v)
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                За что оценка
              </label>
              <input
                type="text"
                value={gradeLabel}
                onChange={(e) => setGradeLabel(e.target.value)}
                placeholder="ЛР №2, тест..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGradeModalOpen(false)}
              className={btnSecondary}
            >
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Сохранить
            </button>
          </div>
        </form>
      </Modal>

      {/* Add student modal */}
      <Modal
        open={studentModalOpen}
        title="Добавить студента в журнал"
        onClose={() => setStudentModalOpen(false)}
      >
        <form onSubmit={handleAddStudent} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Фамилия и имя
            </label>
            <input
              type="text"
              required
              value={newStudentName}
              onChange={(e) => setNewStudentName(e.target.value)}
              placeholder="Сидоров Максим"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Подгруппа
            </label>
            <select
              value={newStudentSubgroup}
              onChange={(e) => setNewStudentSubgroup(Number(e.target.value) as 1 | 2)}
              className={inputClass}
            >
              <option value={1}>1-я подгруппа</option>
              <option value={2}>2-я подгруппа</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStudentModalOpen(false)}
              className={btnSecondary}
            >
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Добавить
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
