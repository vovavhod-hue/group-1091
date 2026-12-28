import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  Circle,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { CONTROL_TYPE_LABELS, SUBJECT_COLORS } from '../config/groups';
import { useApp } from '../context/AppContext';
import { formatDateShort, safeExternalUrl } from '../lib/utils';
import { ExamStatus, SessionExam } from '../types';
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

const EXAM_STATUS_META: Record<ExamStatus, { label: string; className: string }> = {
  pending: {
    label: 'Ожидается',
    className:
      'border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]',
  },
  admitted: {
    label: 'Допущен',
    className:
      'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  },
  passed: {
    label: 'Сдано',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  retake: {
    label: 'Пересдача',
    className:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
  },
};

function getCountdownLabel(dateISO: string): string {
  if (!dateISO) return 'Дата уточняется';
  const target = new Date(`${dateISO}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / (24 * 3600 * 1000));
  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Завтра';
  if (diffDays > 1) return `Через ${diffDays} дн.`;
  return 'Завершён';
}

export function SessionPage() {
  const {
    data,
    currentUser,
    canManage,
    addExam,
    updateExam,
    deleteExam,
    setExamStatus,
    addDebt,
    toggleDebtDone,
    deleteDebt,
    addCourseTopic,
    claimCourseTopic,
    releaseCourseTopic,
    deleteCourseTopic,
  } = useApp();

  const [tab, setTab] = useState<'exams' | 'debts' | 'topics'>('exams');
  const [showAllDebts, setShowAllDebts] = useState(false);

  // Exam modal
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<SessionExam | null>(null);
  const [exSubId, setExSubId] = useState(data.subjects[0]?.id ?? '');
  const [exType, setExType] = useState<SessionExam['type']>('exam');
  const [exDate, setExDate] = useState('');
  const [exTime, setExTime] = useState('09:00');
  const [exRoom, setExRoom] = useState('');
  const [exTeacher, setExTeacher] = useState('');
  const [exCons, setExCons] = useState('');
  const [exTickets, setExTickets] = useState('');
  const [exNote, setExNote] = useState('');

  // Debt modal
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [debtStudentId, setDebtStudentId] = useState(data.students[0]?.id ?? '');
  const [debtSubjectId, setDebtSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [debtLabel, setDebtLabel] = useState('');
  const [debtNote, setDebtNote] = useState('');

  // Topic modal
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [topSubId, setTopSubId] = useState(data.subjects[0]?.id ?? '');
  const [topCategory, setTopCategory] = useState('Курсовая работа');
  const [topTitle, setTopTitle] = useState('');
  const [topDesc, setTopDesc] = useState('');

  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );
  const studentMap = useMemo(
    () => Object.fromEntries(data.students.map((s) => [s.id, s])),
    [data.students]
  );

  const exams = data.sessionExams ?? [];
  const examStatuses = data.examStatuses ?? {};
  const allDebts = data.debts ?? [];
  const visibleDebts = useMemo(() => {
    const base = canManage && showAllDebts ? allDebts : allDebts.filter((d) => d.studentId === currentUser?.id);
    return base;
  }, [allDebts, canManage, showAllDebts, currentUser?.id]);
  const myOpenDebts = allDebts.filter((d) => d.studentId === currentUser?.id && !d.resolved).length;
  const topics = data.courseTopics ?? [];

  const openAddExam = () => {
    const first = data.subjects[0];
    setEditingExam(null);
    setExSubId(first?.id ?? '');
    setExType(first?.controlType ?? 'exam');
    setExDate('');
    setExTime('09:00');
    setExRoom('');
    setExTeacher(first?.teacher ?? '');
    setExCons('');
    setExTickets('');
    setExNote('');
    setExamModalOpen(true);
  };

  const openEditExam = (ex: SessionExam) => {
    setEditingExam(ex);
    setExSubId(ex.subjectId);
    setExType(ex.type);
    setExDate(ex.date);
    setExTime(ex.time);
    setExRoom(ex.room);
    setExTeacher(ex.teacher);
    setExCons(ex.consultation ?? '');
    setExTickets(ex.ticketsUrl ?? '');
    setExNote(ex.note ?? '');
    setExamModalOpen(true);
  };

  const handleSaveExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exSubId) return;
    const payload = {
      subjectId: exSubId,
      type: exType,
      date: exDate,
      time: exTime.trim() || '09:00',
      room: exRoom.trim(),
      teacher: exTeacher.trim() || subjectMap[exSubId]?.teacher || 'Преподаватель',
      consultation: exCons.trim() || undefined,
      ticketsUrl: exTickets.trim() || undefined,
      note: exNote.trim() || undefined,
    };
    if (editingExam) void updateExam({ ...payload, id: editingExam.id });
    else void addExam(payload);
    setExamModalOpen(false);
  };

  const handleSaveDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtStudentId || !debtSubjectId || !debtLabel.trim()) return;
    void addDebt({
      studentId: debtStudentId,
      subjectId: debtSubjectId,
      label: debtLabel.trim(),
      note: debtNote.trim() || undefined,
    });
    setDebtLabel('');
    setDebtNote('');
    setDebtModalOpen(false);
  };

  const handleSaveTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topSubId || topTitle.trim().length < 3) return;
    void addCourseTopic({
      subjectId: topSubId,
      category: topCategory.trim() || 'Курсовая работа',
      title: topTitle.trim(),
      description: topDesc.trim() || undefined,
    });
    setTopTitle('');
    setTopDesc('');
    setTopicModalOpen(false);
  };

  const nextExam = exams.find((ex) => {
    if (!ex.date) return false;
    const target = new Date(`${ex.date}T00:00:00`);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return target >= today;
  });

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Сессия и долги"
        subtitle="Экзамены, зачёты, хвосты по лабораторным и распределение тем курсовых"
        actions={
          canManage && (
            <>
              {tab === 'exams' && (
                <button type="button" onClick={openAddExam} className={btnPrimary}>
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                  Добавить экзамен
                </button>
              )}
              {tab === 'debts' && (
                <button type="button" onClick={() => setDebtModalOpen(true)} className={btnPrimary}>
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                  Добавить долг
                </button>
              )}
              {tab === 'topics' && (
                <button type="button" onClick={() => setTopicModalOpen(true)} className={btnPrimary}>
                  <Plus className="h-4 w-4" strokeWidth={1.5} />
                  Добавить тему
                </button>
              )}
            </>
          )
        }
      />

      {/* Tabs */}
      <div className="no-scrollbar flex max-w-full overflow-x-auto rounded-lg border border-[#171717]/10 bg-white p-0.5 sm:inline-flex dark:border-[#ededed]/10 dark:bg-[#19191b]">
        {[
          { id: 'exams' as const, label: 'Экзамены', icon: CalendarClock, count: exams.length },
          { id: 'debts' as const, label: 'Долги', icon: AlertCircle, count: myOpenDebts },
          { id: 'topics' as const, label: 'Темы курсовых', icon: BookmarkCheck, count: topics.length },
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
              {item.count > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-white/75 dark:text-[#141415]/70' : 'text-[#85858b]'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* === TAB 1: EXAMS === */}
      {tab === 'exams' && (
        <div className="space-y-4">
          {nextExam && (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Ближайшая сдача</div>
                <div className="mt-1 text-sm font-medium text-[#171717] dark:text-[#ededed]">
                  {subjectMap[nextExam.subjectId]?.name ?? 'Предмет'} · {CONTROL_TYPE_LABELS[nextExam.type]}
                </div>
              </div>
              <Badge className="border-[#2563eb]/25 bg-[#2563eb]/8 font-mono text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]">
                {formatDateShort(nextExam.date)} · {getCountdownLabel(nextExam.date)}
              </Badge>
            </Card>
          )}

          {exams.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-5 w-5" strokeWidth={1.5} />}
              title="Экзамены пока не добавлены"
              description={
                canManage
                  ? 'Нажмите «Добавить экзамен», чтобы заполнить даты, кабинеты и ссылки на билеты.'
                  : 'Когда староста заполнит расписание сессии, оно появится здесь.'
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {exams.map((ex) => {
                const sub = subjectMap[ex.subjectId];
                const pal = SUBJECT_COLORS[sub?.color ?? 'indigo'] ?? SUBJECT_COLORS.indigo;
                const status: ExamStatus = examStatuses[ex.id] ?? 'pending';
                const statusMeta = EXAM_STATUS_META[status];
                const ticketsHref = safeExternalUrl(ex.ticketsUrl);

                return (
                  <Card key={ex.id} className="flex flex-col justify-between gap-4 p-4 sm:p-5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${pal.dot}`} />
                          <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                            {CONTROL_TYPE_LABELS[ex.type]}
                          </Badge>
                        </div>
                        <span className="font-mono text-xs font-medium text-[#2563eb] dark:text-[#60a5fa]">
                          {getCountdownLabel(ex.date)}
                        </span>
                      </div>

                      <h3 className="mt-2.5 break-words text-base font-medium text-[#171717] dark:text-[#ededed]">
                        {sub?.name ?? 'Предмет'}
                      </h3>

                      <div className="mt-2 space-y-1 text-xs text-[#525252] dark:text-[#a1a1a6]">
                        <div>
                          Дата: <span className="font-mono font-medium">{ex.date ? formatDateShort(ex.date) : '—'}</span> · {ex.time}
                          {ex.room ? ` · ауд. ${ex.room}` : ''}
                        </div>
                        <div>Преподаватель: {ex.teacher || sub?.teacher || '—'}</div>
                        {ex.consultation && <div>Консультация: {ex.consultation}</div>}
                        {ex.note && <div className="text-[#6b6b70] dark:text-[#85858b]">{ex.note}</div>}
                      </div>

                      {ticketsHref && (
                        <a
                          href={ticketsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#2563eb] hover:underline dark:text-[#60a5fa]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Билеты и вопросы
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#171717]/8 pt-3 dark:border-[#ededed]/8">
                      <select
                        aria-label="Личный статус сдачи"
                        value={status}
                        onChange={(e) => void setExamStatus(ex.id, e.target.value as ExamStatus)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none cursor-pointer ${statusMeta.className}`}
                      >
                        <option value="pending">Ожидается</option>
                        <option value="admitted">Допущен</option>
                        <option value="passed">Сдано</option>
                        <option value="retake">Пересдача</option>
                      </select>

                      {canManage && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditExam(ex)}
                            className="rounded-lg p-1.5 text-[#737373] hover:bg-[#f4f4f5] hover:text-[#171717] cursor-pointer dark:hover:bg-[#232325] dark:hover:text-[#ededed]"
                            aria-label="Редактировать"
                          >
                            <Pencil className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteExam(ex.id)}
                            className="rounded-lg p-1.5 text-[#737373] hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/40"
                            aria-label="Удалить"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* === TAB 2: DEBTS === */}
      {tab === 'debts' && (
        <div className="space-y-4">
          {canManage && (
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-[#171717]/10 bg-white p-0.5 dark:border-[#ededed]/10 dark:bg-[#19191b]">
                <button
                  type="button"
                  onClick={() => setShowAllDebts(false)}
                  className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                    !showAllDebts
                      ? 'bg-[#2563eb] text-white'
                      : 'text-[#6b6b70] dark:text-[#85858b]'
                  }`}
                >
                  Мои долги
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllDebts(true)}
                  className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                    showAllDebts
                      ? 'bg-[#2563eb] text-white'
                      : 'text-[#6b6b70] dark:text-[#85858b]'
                  }`}
                >
                  Вся группа ({allDebts.filter((d) => !d.resolved).length})
                </button>
              </div>
              <span className="hidden text-xs text-[#6b6b70] sm:inline dark:text-[#85858b]">
                «-» из 1С и «-2» из ТРиЗБД подтягиваются автоматически
              </span>
            </div>
          )}

          {visibleDebts.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" strokeWidth={1.5} />}
              title="Долгов нет"
              description="Все отмеченные работы сданы или синхронизируйте таблицы в разделе «Оценки»."
            />
          ) : (
            <Card className="divide-y divide-[#171717]/8 overflow-hidden dark:divide-[#ededed]/8">
              {visibleDebts.map((debt) => {
                const sub = subjectMap[debt.subjectId];
                const stu = studentMap[debt.studentId];
                return (
                  <div
                    key={debt.id}
                    className={`flex items-start justify-between gap-3 px-4 py-3.5 ${
                      debt.resolved ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <button
                        type="button"
                        onClick={() => void toggleDebtDone(debt.id)}
                        className="mt-0.5 shrink-0 cursor-pointer"
                        aria-label={debt.resolved ? 'Вернуть в долги' : 'Отметить сдано'}
                      >
                        {debt.resolved ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" strokeWidth={1.5} />
                        ) : (
                          <Circle className="h-5 w-5 text-[#a1a1a6] hover:text-[#2563eb] dark:text-[#525252]" strokeWidth={1.5} />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-medium ${
                              debt.resolved
                                ? 'line-through text-[#6b6b70] dark:text-[#85858b]'
                                : 'text-[#171717] dark:text-[#ededed]'
                            }`}
                          >
                            {sub?.shortName ?? 'Предмет'} · {debt.label}
                          </span>
                          {showAllDebts && stu && (
                            <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                              {stu.shortName}
                            </Badge>
                          )}
                          {debt.source === 'sheet' && (
                            <Badge className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                              Из таблицы
                            </Badge>
                          )}
                        </div>
                        {debt.note && (
                          <p className="mt-0.5 text-xs text-[#6b6b70] dark:text-[#85858b]">{debt.note}</p>
                        )}
                      </div>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => void deleteDebt(debt.id)}
                        className="shrink-0 rounded-lg p-1.5 text-[#737373] hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/40"
                        aria-label="Удалить долг"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* === TAB 3: COURSEWORK TOPICS === */}
      {tab === 'topics' && (
        <div className="space-y-4">
          {topics.length === 0 ? (
            <EmptyState
              icon={<BookmarkCheck className="h-5 w-5" strokeWidth={1.5} />}
              title="Темы пока не добавлены"
              description={
                canManage
                  ? 'Добавьте список тем для курсовых по МДК.01.01 или МДК.11.01 — студенты смогут бронировать их без повторов.'
                  : 'Когда староста опубликует список тем, здесь можно будет занять свою.'
              }
            />
          ) : (
            <Card className="divide-y divide-[#171717]/8 overflow-hidden dark:divide-[#ededed]/8">
              {topics.map((t) => {
                const sub = subjectMap[t.subjectId];
                const isMine = t.claimedById === currentUser?.id;
                const takenByOther = Boolean(t.claimedById && !isMine);
                return (
                  <div
                    key={t.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                          {sub?.shortName ?? 'Предмет'} · {t.category}
                        </Badge>
                        {t.claimedByName && (
                          <Badge
                            className={
                              isMine
                                ? 'border-[#2563eb]/25 bg-[#2563eb]/10 text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/15 dark:text-[#93c5fd]'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                            }
                          >
                            {isMine ? 'Ваша тема' : `Занял(а): ${t.claimedByName}`}
                          </Badge>
                        )}
                      </div>
                      <h3 className="mt-1.5 break-words text-sm font-medium text-[#171717] dark:text-[#ededed]">
                        {t.title}
                      </h3>
                      {t.description && (
                        <p className="mt-0.5 text-xs text-[#6b6b70] dark:text-[#85858b]">{t.description}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                      {!t.claimedById ? (
                        <button
                          type="button"
                          onClick={() => void claimCourseTopic(t.id)}
                          className={btnPrimary}
                        >
                          Занять
                        </button>
                      ) : isMine || canManage ? (
                        <button
                          type="button"
                          onClick={() => void releaseCourseTopic(t.id)}
                          className={btnSecondary}
                        >
                          Освободить
                        </button>
                      ) : (
                        <span className="text-xs text-[#85858b]">{takenByOther ? 'Занята' : ''}</span>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => void deleteCourseTopic(t.id)}
                          className="rounded-lg p-1.5 text-[#737373] hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/40"
                          aria-label="Удалить тему"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* Exam modal */}
      <Modal
        open={examModalOpen}
        title={editingExam ? 'Редактировать экзамен / зачёт' : 'Добавить экзамен / зачёт'}
        onClose={() => setExamModalOpen(false)}
      >
        <form onSubmit={handleSaveExam} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Предмет</label>
              <select
                value={exSubId}
                onChange={(e) => {
                  setExSubId(e.target.value);
                  const s = subjectMap[e.target.value];
                  if (s) {
                    setExTeacher(s.teacher);
                    setExType(s.controlType);
                  }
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
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Тип контроля</label>
              <select
                value={exType}
                onChange={(e) => setExType(e.target.value as SessionExam['type'])}
                className={inputClass}
              >
                <option value="exam">Экзамен</option>
                <option value="diff_credit">Диф. зачёт</option>
                <option value="credit">Зачёт</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Дата</label>
              <input type="date" value={exDate} onChange={(e) => setExDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Время</label>
              <input type="text" value={exTime} onChange={(e) => setExTime(e.target.value)} placeholder="09:00" className={inputClass} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Аудитория</label>
              <input type="text" value={exRoom} onChange={(e) => setExRoom(e.target.value)} placeholder="325" className={inputClass} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Преподаватель</label>
            <input type="text" value={exTeacher} onChange={(e) => setExTeacher(e.target.value)} className={inputClass} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Консультация</label>
              <input type="text" value={exCons} onChange={(e) => setExCons(e.target.value)} placeholder="За 1 день в 11:00" className={inputClass} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Ссылка на билеты</label>
              <input type="text" value={exTickets} onChange={(e) => setExTickets(e.target.value)} placeholder="https://..." className={inputClass} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Примечание</label>
            <input type="text" value={exNote} onChange={(e) => setExNote(e.target.value)} className={inputClass} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {editingExam ? (
              <button
                type="button"
                onClick={() => {
                  void deleteExam(editingExam.id);
                  setExamModalOpen(false);
                }}
                className={btnDanger}
              >
                Удалить
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setExamModalOpen(false)} className={btnSecondary}>
                Отмена
              </button>
              <button type="submit" className={btnPrimary}>
                Сохранить
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Debt modal */}
      <Modal open={debtModalOpen} title="Добавить долг по предмету" onClose={() => setDebtModalOpen(false)}>
        <form onSubmit={handleSaveDebt} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Студент</label>
            <select value={debtStudentId} onChange={(e) => setDebtStudentId(e.target.value)} className={inputClass}>
              {data.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Предмет</label>
            <select value={debtSubjectId} onChange={(e) => setDebtSubjectId(e.target.value)} className={inputClass}>
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Работа / долг</label>
            <input
              type="text"
              required
              value={debtLabel}
              onChange={(e) => setDebtLabel(e.target.value)}
              placeholder="Например: ЛР 4 или Контрольная"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Комментарий</label>
            <input type="text" value={debtNote} onChange={(e) => setDebtNote(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDebtModalOpen(false)} className={btnSecondary}>
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Добавить
            </button>
          </div>
        </form>
      </Modal>

      {/* Topic modal */}
      <Modal open={topicModalOpen} title="Добавить тему курсовой / проекта" onClose={() => setTopicModalOpen(false)}>
        <form onSubmit={handleSaveTopic} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Предмет</label>
              <select value={topSubId} onChange={(e) => setTopSubId(e.target.value)} className={inputClass}>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Тип работы</label>
              <input
                type="text"
                value={topCategory}
                onChange={(e) => setTopCategory(e.target.value)}
                placeholder="Курсовая работа"
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Название темы</label>
            <input
              type="text"
              required
              value={topTitle}
              onChange={(e) => setTopTitle(e.target.value)}
              placeholder="Разработка базы данных учёта..."
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">Описание (необязательно)</label>
            <textarea rows={2} value={topDesc} onChange={(e) => setTopDesc(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTopicModalOpen(false)} className={btnSecondary}>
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
