import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  MapPin,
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
import { exportScheduleToIcs } from '../lib/ics';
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
    currentUser,
    currentParity,
    canManage,
    syncPolytechSchedule,
    addScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    addAnnouncement,
    notify,
  } = useApp();

  const [parityFilter, setParityFilter] = useState<'auto' | 'odd' | 'even'>('auto');
  const [subgroupFilter, setSubgroupFilter] = useState<'all' | '1' | '2'>(() =>
    currentUser?.subgroup === 2 ? '2' : currentUser?.subgroup === 1 ? '1' : 'all'
  );
  const [selectedDay, setSelectedDay] = useState<number>(() => getEffectiveDayOfWeek());
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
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
  const [formBuilding, setFormBuilding] = useState('Энгельса');
  const [formTeacher, setFormTeacher] = useState('');
  const [formParity, setFormParity] = useState<LessonParity>('both');
  const [formSubgroup, setFormSubgroup] = useState<'' | '1' | '2'>('');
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
        .filter((e) => {
          if (e.parity !== 'both' && e.parity !== effectiveParity) return false;
          if (subgroupFilter !== 'all' && e.subgroup && String(e.subgroup) !== subgroupFilter) {
            return false;
          }
          return true;
        })
        .sort(
          (a, b) =>
            a.dayOfWeek - b.dayOfWeek ||
            a.pairNumber - b.pairNumber ||
            (a.subgroup ?? 0) - (b.subgroup ?? 0)
        ),
    [data.schedule, effectiveParity, subgroupFilter]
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
    setFormBuilding('Энгельса');
    setFormTeacher(firstSub?.teacher ?? '');
    setFormParity('both');
    setFormSubgroup('');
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
    setFormSubgroup(entry.subgroup ? String(entry.subgroup) as '1' | '2' : '');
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
      building: formBuilding.trim() || 'Энгельса',
      teacher: formTeacher.trim() || subjectMap[formSubjectId]?.teacher || 'Преподаватель',
      parity: formParity,
      subgroup: formSubgroup === '1' ? 1 as const : formSubgroup === '2' ? 2 as const : null,
      note: formNote.trim() || undefined,
    };
    if (editingEntry) {
      void updateScheduleEntry({ ...payload, id: editingEntry.id });
    } else {
      void addScheduleEntry(payload);
    }
    setLessonModalOpen(false);
  };

  const handleSaveReplacement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTitle.trim() || !replaceBody.trim()) return;
    void addAnnouncement({
      title: replaceTitle.trim(),
      body: replaceBody.trim(),
      kind: 'replacement',
      pinned: true,
    });
    setReplaceTitle('');
    setReplaceBody('');
    setReplaceModalOpen(false);
  };

  const formatRoomText = (room: string, building: string) => {
    if (building === 'Дистант' || room === 'Онлайн') return 'Дистант';
    if (!room || room === 'Уточняется' || room === '—') return `${building} · ауд. уточняется`;
    return `${building}, каб. ${room}`;
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Расписание"
        subtitle={`Группа ${data.groupId} · ${
          effectiveParity === 'odd' ? 'числитель (нечётная неделя)' : 'знаменатель (чётная неделя)'
        }`}
        actions={
          <>
            <button type="button" onClick={() => setShowBells(true)} className={btnSecondary}>
              <Bell className="h-4 w-4 text-[#6b6b70] dark:text-[#85858b]" strokeWidth={1.5} />
              Звонки
            </button>
            <button
              type="button"
              onClick={() => {
                exportScheduleToIcs({
                  groupId: data.groupId,
                  schedule: data.schedule,
                  subjects: data.subjects,
                  bellSlots: data.bellSlots,
                  parityReferenceDate: data.parityReferenceDate,
                  subgroupFilter,
                });
                notify('Файл календаря (.ics) скачан');
              }}
              className={btnSecondary}
              title="Экспортировать расписание в календарь телефона"
            >
              <Download className="h-4 w-4 text-[#6b6b70] dark:text-[#85858b]" strokeWidth={1.5} />
              В календарь
            </button>
            <a
              href="https://polytech-schedule.ru/"
              target="_blank"
              rel="noopener noreferrer"
              className={btnSecondary}
              title="Открыть источник polytech-schedule.ru"
            >
              <ExternalLink className="h-4 w-4 text-[#6b6b70] dark:text-[#85858b]" strokeWidth={1.5} />
              ИСПО
            </a>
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
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                Синхронизировать
              </button>
            )}
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setReplaceModalOpen(true)}
                  className={btnSecondary}
                >
                  <AlertTriangle className="h-4 w-4 text-[#6b6b70] dark:text-[#85858b]" strokeWidth={1.5} />
                  Замена
                </button>
                <button type="button" onClick={() => openAddModal()} className={btnPrimary}>
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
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
          className="flex items-start gap-3 rounded-xl border border-[#d97706]/25 bg-[#d97706]/8 px-4 py-3 text-sm dark:border-[#e5a93c]/25 dark:bg-[#e5a93c]/10"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309] dark:text-[#f0c060]"
            strokeWidth={1.5}
          />
          <div>
            <span className="font-medium text-[#171717] dark:text-[#ededed]">{rep.title}: </span>
            <span className="text-[#525252] dark:text-[#a1a1a6]">{rep.body}</span>
          </div>
        </div>
      ))}

      {/* Unified toolbar: parity · subgroup · view */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <div className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-lg border border-[#171717]/10 bg-white p-0.5 dark:border-[#ededed]/10 dark:bg-[#19191b]">
            {[
              { id: 'auto' as const, label: `Авто (${currentParity === 'odd' ? 'Числ.' : 'Знам.'})` },
              { id: 'odd' as const, label: 'Числитель' },
              { id: 'even' as const, label: 'Знаменатель' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setParityFilter(tab.id)}
                className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:px-3 ${
                  parityFilter === tab.id
                    ? 'bg-[#2563eb] text-white'
                    : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex shrink-0 rounded-lg border border-[#171717]/10 bg-white p-0.5 dark:border-[#ededed]/10 dark:bg-[#19191b]">
            {[
              { id: 'all' as const, label: 'Все' },
              { id: '1' as const, label: '1 п/г' },
              { id: '2' as const, label: '2 п/г' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSubgroupFilter(opt.id)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  subgroupFilter === opt.id
                    ? 'bg-[#f4f4f5] text-[#171717] dark:bg-[#232325] dark:text-[#ededed]'
                    : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="inline-flex shrink-0 rounded-lg border border-[#171717]/10 bg-white p-0.5 dark:border-[#ededed]/10 dark:bg-[#19191b]">
          <button
            type="button"
            onClick={() => setViewMode('day')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:px-3 ${
              viewMode === 'day'
                ? 'bg-[#f4f4f5] text-[#171717] dark:bg-[#232325] dark:text-[#ededed]'
                : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
            }`}
          >
            <List className="h-3.5 w-3.5" strokeWidth={1.5} />
            По дням
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:px-3 ${
              viewMode === 'week'
                ? 'bg-[#f4f4f5] text-[#171717] dark:bg-[#232325] dark:text-[#ededed]'
                : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.5} />
            Вся неделя
          </button>
        </div>
      </div>

      {/* Main view */}
      {viewMode === 'day' ? (
        <>
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
            {DAYS_OF_WEEK.map((d) => {
              const active = selectedDay === d.id;
              const isToday = getEffectiveDayOfWeek() === d.id;
              const count = visibleLessons.filter((l) => l.dayOfWeek === d.id).length;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDay(d.id)}
                  className={`flex flex-col items-center rounded-xl border px-0.5 py-2 text-center transition-colors cursor-pointer sm:px-1 sm:py-2.5 ${
                    active
                      ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-[#141415]'
                      : 'border-[#171717]/10 bg-white text-[#525252] hover:border-[#171717]/25 dark:border-[#ededed]/10 dark:bg-[#19191b] dark:text-[#ededed] dark:hover:border-[#ededed]/25'
                  }`}
                >
                  <span className="text-xs font-medium sm:text-sm">{d.short}</span>
                  <span
                    className={`mt-0.5 whitespace-nowrap text-[10px] tabular-nums ${
                      active
                        ? 'text-white/75 dark:text-[#141415]/70'
                        : isToday
                          ? 'font-medium text-[#2563eb] dark:text-[#60a5fa]'
                          : 'text-[#85858b]'
                    }`}
                  >
                    <span className="sm:hidden">{count} п.</span>
                    <span className="hidden sm:inline">
                      {count} {pluralizeRu(count, 'пара', 'пары', 'пар')}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {dayLessons.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" strokeWidth={1.5} />}
              title="На этот день пар нет"
              description="Свободный день — на выбранную неделю занятия не стоят"
              action={
                canManage ? (
                  <button
                    type="button"
                    onClick={() => openAddModal(selectedDay)}
                    className={btnPrimary}
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.5} />
                    Добавить пару
                  </button>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="divide-y divide-[#171717]/8 dark:divide-[#ededed]/8">
                {dayLessons.map((lesson) => {
                  const sub = subjectMap[lesson.subjectId];
                  const slot = getBellSlotsForDay(lesson.dayOfWeek, data.bellSlots).find(
                    (b) => b.number === lesson.pairNumber
                  );
                  const colors = SUBJECT_COLORS[sub?.color ?? 'indigo'] ?? SUBJECT_COLORS.indigo;
                  const typeMeta = LESSON_TYPE_META[lesson.type];
                  const isReplacement = Boolean(
                    lesson.note && lesson.note.toLowerCase().includes('замена')
                  );

                  return (
                    <div
                      key={lesson.id}
                      className="flex flex-col gap-3 px-3.5 py-3.5 transition-colors hover:bg-[#fafafa] sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4 dark:hover:bg-[#1f1f22]"
                    >
                      <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
                        {/* Time rail */}
                        <div className="w-[58px] shrink-0 font-mono tabular-nums sm:w-[74px]">
                          <div className="text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                            {lesson.pairNumber} пара
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-[#171717] dark:text-[#ededed]">
                            {slot?.start ?? '—'}
                          </div>
                          <div className="text-xs text-[#85858b]">{slot?.end ?? '—'}</div>
                        </div>

                        {/* Divider */}
                        <div className="hidden h-10 w-px bg-[#171717]/10 sm:block dark:bg-[#ededed]/10" />

                        {/* Lesson details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${colors.dot}`} />
                            <h3 className="break-words text-[15px] font-medium text-[#171717] dark:text-[#ededed]">
                              {sub?.name ?? 'Предмет'}
                            </h3>
                            <Badge className={typeMeta.className}>{typeMeta.label}</Badge>
                            {lesson.subgroup && (
                              <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                                п/г {lesson.subgroup}
                              </Badge>
                            )}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525252] dark:text-[#a1a1a6]">
                            <span className="inline-flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-[#85858b]" strokeWidth={1.5} />
                              {lesson.teacher}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-[#85858b]" strokeWidth={1.5} />
                              <span
                                className={
                                  lesson.building === 'Дистант'
                                    ? 'text-[#2563eb] dark:text-[#60a5fa]'
                                    : ''
                                }
                              >
                                {formatRoomText(lesson.room, lesson.building)}
                              </span>
                            </span>
                          </div>

                          {lesson.note && (
                            <p
                              className={`mt-1.5 text-xs ${
                                isReplacement
                                  ? 'text-[#b45309] dark:text-[#e5a93c]'
                                  : 'text-[#6b6b70] dark:text-[#85858b]'
                              }`}
                            >
                              {lesson.note}
                            </p>
                          )}
                        </div>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => openEditModal(lesson)}
                            className="rounded-lg p-1.5 text-[#737373] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717] cursor-pointer dark:hover:bg-[#232325] dark:hover:text-[#ededed]"
                            aria-label="Редактировать"
                          >
                            <Pencil className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteScheduleEntry(lesson.id)}
                            className="rounded-lg p-1.5 text-[#737373] transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            aria-label="Удалить"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      ) : (
        /* Clean week grid */
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {DAYS_OF_WEEK.map((d) => {
            const lessons = visibleLessons.filter((l) => l.dayOfWeek === d.id);
            const isToday = getEffectiveDayOfWeek() === d.id;
            return (
              <Card key={d.id} className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#171717]/8 px-4 py-3 dark:border-[#ededed]/8">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                      {d.full}
                    </h3>
                    {isToday && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2563eb] dark:bg-[#60a5fa]" />
                    )}
                  </div>
                  <span className="text-xs text-[#85858b] tabular-nums">
                    {lessons.length} {pluralizeRu(lessons.length, 'пара', 'пары', 'пар')}
                  </span>
                </div>
                {lessons.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-[#85858b]">Пар нет</p>
                ) : (
                  <div className="divide-y divide-[#171717]/6 dark:divide-[#ededed]/6">
                    {lessons.map((l) => {
                      const sub = subjectMap[l.subjectId];
                      const slot = getBellSlotsForDay(l.dayOfWeek, data.bellSlots).find(
                        (b) => b.number === l.pairNumber
                      );
                      const typeMeta = LESSON_TYPE_META[l.type];
                      return (
                        <div
                          key={l.id}
                          onClick={() => canManage && openEditModal(l)}
                          className={`px-4 py-3 transition-colors ${
                            canManage ? 'cursor-pointer hover:bg-[#fafafa] dark:hover:bg-[#1f1f22]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-medium tabular-nums text-[#6b6b70] dark:text-[#85858b]">
                              {l.pairNumber} п · {slot?.start}–{slot?.end}
                            </span>
                            <div className="flex items-center gap-1">
                              {l.subgroup && (
                                <span className="rounded bg-[#f4f4f5] px-1.5 py-0.5 text-[10px] font-medium text-[#525252] dark:bg-[#232325] dark:text-[#a1a1a6]">
                                  п/г {l.subgroup}
                                </span>
                              )}
                              <Badge className={`${typeMeta.className} px-1.5 py-0 text-[10px]`}>
                                {typeMeta.short}
                              </Badge>
                            </div>
                          </div>
                          <div className="mt-1 text-sm font-medium text-[#171717] dark:text-[#ededed]">
                            {sub?.name ?? 'Предмет'}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                            <span>{l.teacher}</span>
                            <span>·</span>
                            <span>{formatRoomText(l.room, l.building)}</span>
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
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/8 bg-[#f4f4f5] px-3 py-2.5 sm:px-4 dark:border-[#ededed]/8 dark:bg-[#232325]"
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
                    <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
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
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/8 bg-[#f4f4f5] px-3 py-2.5 sm:px-4 dark:border-[#ededed]/8 dark:bg-[#232325]"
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
                    <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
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
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                Тип
              </label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as LessonType)}
                className={inputClass}
              >
                <option value="lecture">Лекция</option>
                <option value="practice">Практика</option>
                <option value="lab">Лабораторная</option>
                <option value="exam">Экзамен</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                Неделя
              </label>
              <select
                value={formParity}
                onChange={(e) => setFormParity(e.target.value as LessonParity)}
                className={inputClass}
              >
                <option value="both">Каждую</option>
                <option value="odd">Числитель</option>
                <option value="even">Знаменатель</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                Подгруппа
              </label>
              <select
                value={formSubgroup}
                onChange={(e) => setFormSubgroup(e.target.value as '' | '1' | '2')}
                className={inputClass}
              >
                <option value="">Вся группа</option>
                <option value="1">1 п/г</option>
                <option value="2">2 п/г</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                Корпус
              </label>
              <input
                type="text"
                value={formBuilding}
                onChange={(e) => setFormBuilding(e.target.value)}
                placeholder="Энгельса / Приморский / Дистант"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                Кабинет
              </label>
              <input
                type="text"
                required
                value={formRoom}
                onChange={(e) => setFormRoom(e.target.value)}
                placeholder="325 (ПК)"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
              Примечание (необязательно)
            </label>
            <input
              type="text"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="Например: замена / консультация / экзамен"
              className={inputClass}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {editingEntry ? (
              <button
                type="button"
                onClick={() => {
                  void deleteScheduleEntry(editingEntry.id);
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
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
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
