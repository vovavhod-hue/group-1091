import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  Clock,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { DAYS_OF_WEEK, LESSON_TYPE_META, SUBJECT_COLORS } from '../config/groups';
import { useApp } from '../context/AppContext';
import { getEffectiveDayOfWeek, pluralizeRu } from '../lib/utils';
import { LessonParity, LessonType, ScheduleEntry } from '../types';
import {
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

export function SchedulePage() {
  const {
    data,
    currentParity,
    isStarosta,
    addScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    addAnnouncement,
  } = useApp();

  const [parityFilter, setParityFilter] = useState<'auto' | 'odd' | 'even'>('auto');
  const [selectedDay, setSelectedDay] = useState<number>(() => getEffectiveDayOfWeek());
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [showBells, setShowBells] = useState(false);

  // Add/Edit lesson modal
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ScheduleEntry | null>(null);
  const [formDay, setFormDay] = useState(selectedDay);
  const [formPair, setFormPair] = useState(1);
  const [formSubjectId, setFormSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [formType, setFormType] = useState<LessonType>('lecture');
  const [formRoom, setFormRoom] = useState('');
  const [formBuilding, setFormBuilding] = useState('Главный');
  const [formTeacher, setFormTeacher] = useState('');
  const [formParity, setFormParity] = useState<LessonParity>('both');
  const [formNote, setFormNote] = useState('');

  // Quick replacement announcement modal
  const [replaceModalOpen, setReplaceModalOpen] = useState(false);
  const [replaceTitle, setReplaceTitle] = useState('');
  const [replaceBody, setReplaceBody] = useState('');

  const effectiveParity = parityFilter === 'auto' ? currentParity : parityFilter;
  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const visibleLessons = useMemo(
    () =>
      data.schedule
        .filter((e) => e.parity === 'both' || e.parity === effectiveParity)
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.pairNumber - b.pairNumber),
    [data.schedule, effectiveParity]
  );

  const dayLessons = useMemo(
    () => visibleLessons.filter((e) => e.dayOfWeek === selectedDay),
    [visibleLessons, selectedDay]
  );

  const replacements = useMemo(
    () => data.announcements.filter((a) => a.kind === 'replacement').slice(0, 2),
    [data.announcements]
  );

  const openAddModal = (day = selectedDay) => {
    const firstSub = data.subjects[0];
    setEditingEntry(null);
    setFormDay(day);
    setFormPair(1);
    setFormSubjectId(firstSub?.id ?? '');
    setFormType('lecture');
    setFormRoom('');
    setFormBuilding('ИТ-корпус');
    setFormTeacher(firstSub?.teacher ?? '');
    setFormParity('both');
    setFormNote('');
    setLessonModalOpen(true);
  };

  const openEditModal = (entry: ScheduleEntry) => {
    setEditingEntry(entry);
    setFormDay(entry.dayOfWeek);
    setFormPair(entry.pairNumber);
    setFormSubjectId(entry.subjectId);
    setFormType(entry.type);
    setFormRoom(entry.room);
    setFormBuilding(entry.building);
    setFormTeacher(entry.teacher);
    setFormParity(entry.parity);
    setFormNote(entry.note ?? '');
    setLessonModalOpen(true);
  };

  const handleSaveLesson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubjectId || !formRoom.trim()) return;
    const payload = {
      dayOfWeek: formDay,
      pairNumber: formPair,
      subjectId: formSubjectId,
      type: formType,
      room: formRoom.trim(),
      building: formBuilding.trim() || 'Главный',
      teacher: formTeacher.trim() || subjectMap[formSubjectId]?.teacher || 'Преподаватель',
      parity: formParity,
      note: formNote.trim() || undefined,
    };
    if (editingEntry) {
      updateScheduleEntry({ ...payload, id: editingEntry.id });
    } else {
      addScheduleEntry(payload);
    }
    setLessonModalOpen(false);
  };

  const handleSaveReplacement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTitle.trim() || !replaceBody.trim()) return;
    addAnnouncement({
      title: replaceTitle.trim(),
      body: replaceBody.trim(),
      kind: 'replacement',
      pinned: true,
    });
    setReplaceTitle('');
    setReplaceBody('');
    setReplaceModalOpen(false);
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Расписание"
        subtitle={`Группа ${data.groupId} · сейчас ${
          effectiveParity === 'odd' ? 'нечётная неделя (числитель)' : 'чётная неделя (знаменатель)'
        }`}
        actions={
          <>
            <button type="button" onClick={() => setShowBells(true)} className={btnSecondary}>
              <Bell className="h-4 w-4 text-amber-500" />
              Звонки
            </button>
            {isStarosta && (
              <>
                <button
                  type="button"
                  onClick={() => setReplaceModalOpen(true)}
                  className={btnSecondary}
                >
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Замена
                </button>
                <button type="button" onClick={() => openAddModal()} className={btnPrimary}>
                  <Plus className="h-4 w-4" />
                  Добавить пару
                </button>
              </>
            )}
          </>
        }
      />

      {/* Active replacement banners */}
      {replacements.map((rep) => (
        <div
          key={rep.id}
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-sm dark:border-amber-900/60 dark:bg-amber-950/35"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <span className="font-semibold text-amber-950 dark:text-amber-100">{rep.title}: </span>
            <span className="text-amber-900/90 dark:text-amber-200/90">{rep.body}</span>
          </div>
        </div>
      ))}

      {/* Controls: Parity + View mode */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {[
            { id: 'auto' as const, label: `Авто (${currentParity === 'odd' ? 'Неч.' : 'Чёт.'})` },
            { id: 'odd' as const, label: 'Числитель' },
            { id: 'even' as const, label: 'Знаменатель' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setParityFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                parityFilter === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="inline-flex self-start rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setViewMode('day')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              viewMode === 'day'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            По дням
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              viewMode === 'week'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Вся неделя
          </button>
        </div>
      </div>

      {/* Day selector view */}
      {viewMode === 'day' ? (
        <>
          <div className="grid grid-cols-6 gap-2">
            {DAYS_OF_WEEK.map((d) => {
              const active = selectedDay === d.id;
              const isToday = getEffectiveDayOfWeek() === d.id;
              const count = visibleLessons.filter((l) => l.dayOfWeek === d.id).length;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDay(d.id)}
                  className={`flex flex-col items-center rounded-2xl border py-2.5 text-center transition cursor-pointer ${
                    active
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span className="text-xs font-bold sm:text-sm">{d.short}</span>
                  <span
                    className={`mt-0.5 text-[10px] ${
                      active
                        ? 'text-indigo-100'
                        : isToday
                          ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {count} {pluralizeRu(count, 'пара', 'пары', 'пар')}
                  </span>
                </button>
              );
            })}
          </div>

          {dayLessons.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-6 w-6" />}
              title="На этот день пар нет"
              description="Отличная возможность подтянуть лабораторные или передохнуть."
              action={
                isStarosta ? (
                  <button
                    type="button"
                    onClick={() => openAddModal(selectedDay)}
                    className={btnPrimary}
                  >
                    <Plus className="h-4 w-4" /> Добавить пару
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {dayLessons.map((lesson) => {
                const sub = subjectMap[lesson.subjectId];
                const slot = data.bellSlots.find((b) => b.number === lesson.pairNumber);
                const colors = SUBJECT_COLORS[sub?.color ?? 'indigo'] ?? SUBJECT_COLORS.indigo;
                const typeMeta = LESSON_TYPE_META[lesson.type];

                return (
                  <Card key={lesson.id} className="overflow-hidden">
                    <div className="flex items-stretch">
                      <div className={`w-1.5 shrink-0 ${colors.dot}`} />
                      <div className="flex flex-1 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-4">
                          <div className="flex w-20 shrink-0 flex-col rounded-xl bg-slate-50 px-2.5 py-2 text-center dark:bg-slate-800/70">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              {lesson.pairNumber} пара
                            </span>
                            <span className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                              {slot?.start ?? '—'}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                              {slot?.end ?? '—'}
                            </span>
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {sub?.name ?? 'Предмет'}
                              </h3>
                              <Badge className={typeMeta.className}>{typeMeta.label}</Badge>
                              {lesson.parity !== 'both' && (
                                <Badge className="border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {lesson.parity === 'odd' ? 'Числитель' : 'Знаменатель'}
                                </Badge>
                              )}
                              {lesson.subgroup && (
                                <Badge className="border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  Подгруппа {lesson.subgroup}
                                </Badge>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1.5">
                                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                                {lesson.building}, ауд.{' '}
                                <strong className="font-mono text-slate-800 dark:text-slate-200">
                                  {lesson.room}
                                </strong>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 text-slate-400" />
                                {lesson.teacher}
                              </span>
                            </div>

                            {lesson.note && (
                              <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                                {lesson.note}
                              </p>
                            )}
                          </div>
                        </div>

                        {isStarosta && (
                          <div className="flex items-center gap-1.5 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => openEditModal(lesson)}
                              className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 cursor-pointer dark:border-slate-700 dark:hover:bg-slate-800"
                              aria-label="Редактировать"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteScheduleEntry(lesson.id)}
                              className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:border-slate-700 dark:hover:bg-rose-950/60"
                              aria-label="Удалить"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Full week grid */
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DAYS_OF_WEEK.map((d) => {
            const lessons = visibleLessons.filter((l) => l.dayOfWeek === d.id);
            return (
              <Card key={d.id} className="p-4">
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{d.full}</h3>
                  <span className="text-xs text-slate-400">
                    {lessons.length} {pluralizeRu(lessons.length, 'пара', 'пары', 'пар')}
                  </span>
                </div>
                {lessons.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">Выходной</p>
                ) : (
                  <div className="space-y-2">
                    {lessons.map((l) => {
                      const sub = subjectMap[l.subjectId];
                      const slot = data.bellSlots.find((b) => b.number === l.pairNumber);
                      const typeMeta = LESSON_TYPE_META[l.type];
                      return (
                        <div
                          key={l.id}
                          className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/45"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-indigo-600 tabular-nums dark:text-indigo-400">
                              {l.pairNumber} · {slot?.start}–{slot?.end}
                            </span>
                            <Badge className={`${typeMeta.className} px-1.5 py-0 text-[10px]`}>
                              {typeMeta.short}
                            </Badge>
                          </div>
                          <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                            {sub?.name ?? 'Предмет'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {l.building}, ауд. {l.room} · {l.teacher}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Bells modal */}
      <Modal open={showBells} title="Расписание звонков" onClose={() => setShowBells(false)}>
        <div className="space-y-2">
          {data.bellSlots.map((slot) => (
            <div
              key={slot.number}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 font-mono text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {slot.number}
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {slot.start} — {slot.end}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5" />
                {slot.breakAfterMin > 0 ? `перемена ${slot.breakAfterMin} мин.` : 'конец дня'}
              </span>
            </div>
          ))}
        </div>
      </Modal>

      {/* Add/Edit lesson modal */}
      <Modal
        open={lessonModalOpen}
        title={editingEntry ? 'Редактировать пару' : 'Добавить пару в расписание'}
        onClose={() => setLessonModalOpen(false)}
      >
        <form onSubmit={handleSaveLesson} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                День недели
              </label>
              <select
                value={formDay}
                onChange={(e) => setFormDay(Number(e.target.value))}
                className={inputClass}
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Номер пары
              </label>
              <select
                value={formPair}
                onChange={(e) => setFormPair(Number(e.target.value))}
                className={inputClass}
              >
                {data.bellSlots.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number} пара ({s.start}–{s.end})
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
              value={formSubjectId}
              onChange={(e) => {
                setFormSubjectId(e.target.value);
                const sub = subjectMap[e.target.value];
                if (sub) setFormTeacher(sub.teacher);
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Тип занятия
              </label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as LessonType)}
                className={inputClass}
              >
                <option value="lecture">Лекция</option>
                <option value="practice">Практика</option>
                <option value="lab">Лабораторная</option>
                <option value="exam">Зачёт / Экзамен</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Неделя
              </label>
              <select
                value={formParity}
                onChange={(e) => setFormParity(e.target.value as LessonParity)}
                className={inputClass}
              >
                <option value="both">Каждую неделю</option>
                <option value="odd">Только числитель</option>
                <option value="even">Только знаменатель</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Корпус
              </label>
              <input
                type="text"
                value={formBuilding}
                onChange={(e) => setFormBuilding(e.target.value)}
                placeholder="ИТ-корпус"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Кабинет
              </label>
              <input
                type="text"
                required
                value={formRoom}
                onChange={(e) => setFormRoom(e.target.value)}
                placeholder="312"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Преподаватель
            </label>
            <input
              type="text"
              value={formTeacher}
              onChange={(e) => setFormTeacher(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Примечание (необязательно)
            </label>
            <input
              type="text"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="Например: принести отчёт по ЛР №2"
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {editingEntry ? (
              <button
                type="button"
                onClick={() => {
                  deleteScheduleEntry(editingEntry.id);
                  setLessonModalOpen(false);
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
                onClick={() => setLessonModalOpen(false)}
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

      {/* Quick replacement modal */}
      <Modal
        open={replaceModalOpen}
        title="Опубликовать замену / изменение"
        onClose={() => setReplaceModalOpen(false)}
      >
        <form onSubmit={handleSaveReplacement} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Заголовок
            </label>
            <input
              type="text"
              required
              value={replaceTitle}
              onChange={(e) => setReplaceTitle(e.target.value)}
              placeholder="Например: Перенос 2-й пары во вторник"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Подробности
            </label>
            <textarea
              required
              rows={3}
              value={replaceBody}
              onChange={(e) => setReplaceBody(e.target.value)}
              placeholder="Новый кабинет, время или причина замены..."
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReplaceModalOpen(false)}
              className={btnSecondary}
            >
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Опубликовать
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
