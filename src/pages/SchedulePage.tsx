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
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  getBellSlotsForDay,
  LESSON_TYPE_META,
  SATURDAY_BELL_SLOTS,
  SUBJECT_COLORS,
} from '../config/groups';
import { useApp } from '../context/AppContext';
import { getEffectiveDayOfWeek, pluralizeRu } from '../lib/utils';
import { LessonParity, LessonType, ScheduleEntry } from '../types';
import { PolytechWidget } from '../components/PolytechWidget';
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
    canManage,
    syncPolytechSchedule,
    addScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    addAnnouncement,
  } = useApp();

  const [parityFilter, setParityFilter] = useState<'auto' | 'odd' | 'even'>('auto');
  const [selectedDay, setSelectedDay] = useState<number>(() => getEffectiveDayOfWeek());
  const [viewMode, setViewMode] = useState<'online' | 'day' | 'week'>('online');
  const [syncing, setSyncing] = useState(false);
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
        subtitle={
          viewMode === 'online'
            ? `Группа ${data.groupId} · живые данные с polytech-schedule.ru (преподаватели, кабинеты, замены)`
            : `Группа ${data.groupId} · сейчас ${
                effectiveParity === 'odd'
                  ? 'нечётная неделя (числитель)'
                  : 'чётная неделя (знаменатель)'
              }`
        }
        actions={
          <>
            <button type="button" onClick={() => setShowBells(true)} className={btnSecondary}>
              <Bell className="h-4 w-4 text-[#6b6b70] dark:text-[#85858b]" />
              Звонки
            </button>
            {canManage && data.polytechConfigured && (
              <button
                type="button"
                disabled={syncing}
                onClick={() => {
                  setSyncing(true);
                  void syncPolytechSchedule().finally(() => setSyncing(false));
                }}
                className={btnSecondary}
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                Синхронизировать с ИСПО
              </button>
            )}
            {canManage && viewMode !== 'online' && (
              <>
                <button
                  type="button"
                  onClick={() => setReplaceModalOpen(true)}
                  className={btnSecondary}
                >
                  <AlertTriangle className="h-4 w-4 text-[#6b6b70] dark:text-[#85858b]" />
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
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-sm dark:border-amber-900/60 dark:bg-amber-950/35"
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
        {viewMode !== 'online' ? (
          <div className="inline-flex rounded-xl border border-[#171717]/10 bg-white p-1 dark:border-[#ededed]/8 dark:bg-[#19191b]">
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
                    ? 'bg-[#2563eb] text-white shadow-sm'
                    : 'text-[#525252] hover:text-[#171717] dark:text-[#737373] dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        <div className="inline-flex self-start rounded-xl border border-[#171717]/10 bg-white p-1 dark:border-[#ededed]/8 dark:bg-[#19191b]">
          <button
            type="button"
            onClick={() => setViewMode('online')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              viewMode === 'online'
                ? 'bg-[#f4f4f5] text-[#171717] dark:bg-[#232325] dark:text-[#ededed]'
                : 'text-[#6b6b70] dark:text-[#737373]'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Онлайн (ИСПО)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('day')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              viewMode === 'day'
                ? 'bg-[#f4f4f5] text-[#171717] dark:bg-[#232325] dark:text-[#ededed]'
                : 'text-[#6b6b70] dark:text-[#737373]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Своё · дни
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              viewMode === 'week'
                ? 'bg-[#f4f4f5] text-[#171717] dark:bg-[#232325] dark:text-[#ededed]'
                : 'text-[#6b6b70] dark:text-[#737373]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Неделя
          </button>
        </div>
      </div>

      {/* Main view */}
      {viewMode === 'online' ? (
        <PolytechWidget groupId={data.groupId} />
      ) : viewMode === 'day' ? (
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
                  className={`flex flex-col items-center rounded-xl border py-2.5 text-center transition cursor-pointer ${
                    active
                      ? 'border-[#2563eb] bg-[#2563eb] text-white '
                      : 'border-[#171717]/10 bg-white text-[#525252] hover:border-[#2563eb]/35 dark:border-[#ededed]/8 dark:bg-[#19191b] dark:text-[#ededed]'
                  }`}
                >
                  <span className="text-xs font-medium sm:text-sm">{d.short}</span>
                  <span
                    className={`mt-0.5 text-[10px] ${
                      active
                        ? 'text-white/85'
                        : isToday
                          ? 'font-semibold text-[#2563eb] dark:text-[#60a5fa]'
                          : 'text-[#737373]'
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
              description="На выбранный день занятия не назначены"
              action={
                canManage ? (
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
                const slot = getBellSlotsForDay(lesson.dayOfWeek, data.bellSlots).find(
                  (b) => b.number === lesson.pairNumber
                );
                const colors = SUBJECT_COLORS[sub?.color ?? 'indigo'] ?? SUBJECT_COLORS.indigo;
                const typeMeta = LESSON_TYPE_META[lesson.type];

                return (
                  <Card key={lesson.id} className="overflow-hidden">
                    <div className="flex items-stretch">
                      <div className={`w-1.5 shrink-0 ${colors.dot}`} />
                      <div className="flex flex-1 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-4">
                          <div className="flex w-20 shrink-0 flex-col rounded-xl bg-[#f4f4f5] px-2.5 py-2 text-center dark:bg-[#232325]">
                            <span className="text-[10px] font-semibold  text-[#737373]">
                              {lesson.pairNumber} пара
                            </span>
                            <span className="mt-0.5 font-mono text-sm font-medium text-[#171717] tabular-nums dark:text-[#ededed]">
                              {slot?.start ?? '—'}
                            </span>
                            <span className="font-mono text-[11px] text-[#6b6b70] tabular-nums dark:text-[#737373]">
                              {slot?.end ?? '—'}
                            </span>
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                                {sub?.name ?? 'Предмет'}
                              </h3>
                              <Badge className={typeMeta.className}>{typeMeta.label}</Badge>
                              {lesson.parity !== 'both' && (
                                <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                                  {lesson.parity === 'odd' ? 'Числитель' : 'Знаменатель'}
                                </Badge>
                              )}
                              {lesson.subgroup && (
                                <Badge className="border-[#2563eb]/20 bg-[#2563eb]/8 text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]">
                                  Подгруппа {lesson.subgroup}
                                </Badge>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252] dark:text-[#737373]">
                              <span className="inline-flex items-center gap-1.5">
                                <Building2 className="h-3.5 w-3.5 text-[#737373]" />
                                {lesson.building}, ауд.{' '}
                                <strong className="font-mono text-[#171717] dark:text-[#ededed]">
                                  {lesson.room}
                                </strong>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 text-[#737373]" />
                                {lesson.teacher}
                              </span>
                            </div>

                            {lesson.note && (
                              <p className="mt-2 rounded-lg bg-[#f4f4f5] px-2.5 py-1.5 text-xs text-[#525252] dark:bg-[#232325] dark:text-[#a1a1a6]">
                                {lesson.note}
                              </p>
                            )}
                          </div>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1.5 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => openEditModal(lesson)}
                              className="rounded-xl border border-[#171717]/10 p-2 text-[#6b6b70] transition hover:bg-[#f4f4f5] hover:text-[#2563eb] cursor-pointer dark:border-[#ededed]/12 dark:hover:bg-[#232325]"
                              aria-label="Редактировать"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteScheduleEntry(lesson.id)}
                              className="rounded-xl border border-[#171717]/10 p-2 text-[#6b6b70] transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:border-[#ededed]/12 dark:hover:bg-rose-950/60"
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
                <div className="mb-3 flex items-center justify-between border-b border-[#171717]/8 pb-2.5 dark:border-[#ededed]/8">
                  <h3 className="text-sm font-medium text-[#171717] dark:text-[#ededed]">{d.full}</h3>
                  <span className="text-xs text-[#737373]">
                    {lessons.length} {pluralizeRu(lessons.length, 'пара', 'пары', 'пар')}
                  </span>
                </div>
                {lessons.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#737373]">Выходной</p>
                ) : (
                  <div className="space-y-2">
                    {lessons.map((l) => {
                      const sub = subjectMap[l.subjectId];
                      const slot = getBellSlotsForDay(l.dayOfWeek, data.bellSlots).find(
                        (b) => b.number === l.pairNumber
                      );
                      const typeMeta = LESSON_TYPE_META[l.type];
                      return (
                        <div
                          key={l.id}
                          className="rounded-xl border border-[#171717]/8 bg-[#f4f4f5]/60 p-2.5 dark:border-[#ededed]/8 dark:bg-[#141415]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-[#2563eb] tabular-nums dark:text-[#60a5fa]">
                              {l.pairNumber} · {slot?.start}–{slot?.end}
                            </span>
                            <Badge className={`${typeMeta.className} px-1.5 py-0 text-[10px]`}>
                              {typeMeta.short}
                            </Badge>
                          </div>
                          <div className="mt-1 text-xs font-medium text-[#171717] dark:text-[#ededed]">
                            {sub?.name ?? 'Предмет'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#6b6b70] dark:text-[#737373]">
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
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-xs font-medium text-[#6b6b70] dark:text-[#85858b]">
              Понедельник – Пятница (3 курс, на базе 9 кл.)
            </div>
            <div className="space-y-2">
              {data.bellSlots.map((slot) => (
                <div
                  key={`wd-${slot.number}`}
                  className="flex items-center justify-between rounded-xl border border-[#171717]/8 bg-[#f4f4f5] px-4 py-2.5 dark:border-[#ededed]/8 dark:bg-[#232325]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563eb]/10 font-mono text-xs font-medium text-[#1d4ed8] dark:bg-[#60a5fa]/15 dark:text-[#93c5fd]">
                      {slot.number}
                    </span>
                    <span className="font-mono text-sm font-medium tabular-nums text-[#171717] dark:text-[#ededed]">
                      {slot.start} — {slot.end}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-[#6b6b70] dark:text-[#85858b]">
                    <Clock className="h-3.5 w-3.5" />
                    {slot.number === 2 && slot.breakAfterMin >= 30
                      ? `обед ${slot.breakAfterMin} мин.`
                      : slot.breakAfterMin > 0
                        ? `перемена ${slot.breakAfterMin} мин.`
                        : 'конец дня'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-[#6b6b70] dark:text-[#85858b]">
              Суббота
            </div>
            <div className="space-y-2">
              {SATURDAY_BELL_SLOTS.map((slot) => (
                <div
                  key={`sat-${slot.number}`}
                  className="flex items-center justify-between rounded-xl border border-[#171717]/8 bg-[#f4f4f5] px-4 py-2.5 dark:border-[#ededed]/8 dark:bg-[#232325]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#171717]/8 font-mono text-xs font-medium text-[#525252] dark:bg-[#ededed]/10 dark:text-[#a1a1a6]">
                      {slot.number}
                    </span>
                    <span className="font-mono text-sm font-medium tabular-nums text-[#171717] dark:text-[#ededed]">
                      {slot.start} — {slot.end}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-[#6b6b70] dark:text-[#85858b]">
                    <Clock className="h-3.5 w-3.5" />
                    {slot.breakAfterMin > 0 ? `перемена ${slot.breakAfterMin} мин.` : 'конец дня'}
                  </span>
                </div>
              ))}
            </div>
          </div>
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
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Номер пары
              </label>
              <select
                value={formPair}
                onChange={(e) => setFormPair(Number(e.target.value))}
                className={inputClass}
              >
                {getBellSlotsForDay(formDay, data.bellSlots).map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number} пара ({s.start}–{s.end})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
