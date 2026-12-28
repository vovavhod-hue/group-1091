import { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { DAYS_OF_WEEK, getBellSlotsForDay, LESSON_TYPE_META } from '../config/groups';
import { useApp } from '../context/AppContext';
import {
  avgTextClass,
  calcAverage,
  formatDueLabel,
  getEffectiveDayOfWeek,
  getLivePairStatus,
  getScholarshipStatus,
} from '../lib/utils';
import { Badge, Card } from '../components/ui';

export function DashboardPage() {
  const { data, currentUser, currentParity, viewedSemesterId, navigate, toggleHomeworkDone, votePoll } = useApp();

  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const now = new Date();
  const todayDay = getEffectiveDayOfWeek(now);
  const todayInfo = DAYS_OF_WEEK.find((d) => d.id === todayDay);

  const todayLessons = useMemo(
    () =>
      data.schedule
        .filter(
          (e) =>
            e.dayOfWeek === todayDay &&
            (e.parity === 'both' || e.parity === currentParity) &&
            (!e.subgroup || !currentUser?.subgroup || e.subgroup === currentUser.subgroup)
        )
        .sort((a, b) => a.pairNumber - b.pairNumber),
    [data.schedule, todayDay, currentParity, currentUser?.subgroup]
  );

  const liveStatus = useMemo(
    () => getLivePairStatus(now, data.schedule, data.bellSlots, currentParity),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.schedule, data.bellSlots, currentParity]
  );

  const myStudentId = currentUser?.id ?? data.students[0]?.id;

  const gradeStats = useMemo(() => {
    const myGrades = data.grades.filter(
      (g) => g.studentId === myStudentId && (g.semesterId || '2026-fall') === viewedSemesterId
    );
    const overall = calcAverage(myGrades);
    const perSubject = data.subjects.map((sub) =>
      calcAverage(myGrades.filter((g) => g.subjectId === sub.id))
    );
    const scholarship = getScholarshipStatus(perSubject);
    return { overall, count: myGrades.length, scholarship };
  }, [data.grades, data.subjects, myStudentId, viewedSemesterId]);

  const attStats = useMemo(() => {
    const semSessions = data.attendanceSessions.filter(
      (s) => (s.semesterId || '2026-fall') === viewedSemesterId
    );
    const total = semSessions.length;
    if (total === 0) return { pct: 100, missedHours: 0, total };
    let attended = 0;
    let missedHours = 0;
    for (const s of semSessions) {
      const st = data.attendanceRecords[`${s.id}::${myStudentId}`] ?? 'P';
      if (st === 'P') attended += 1;
      else missedHours += 2;
    }
    return {
      pct: Math.round((attended / total) * 100),
      missedHours,
      total,
    };
  }, [data.attendanceSessions, data.attendanceRecords, myStudentId, viewedSemesterId]);

  const doneIds = data.homeworkDoneIds;
  const upcomingHomework = useMemo(
    () => [...data.homework].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4),
    [data.homework]
  );

  const pinnedAnnouncement = data.announcements.find((a) => a.pinned) ?? data.announcements[0];
  const activePoll = data.polls.find((p) => !p.closed);
  const totalWaitingInQueues = data.labQueue.filter((q) => q.status !== 'done').length;

  const dateTitle = now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const weekdayLabel = now.toLocaleDateString('ru-RU', { weekday: 'long' });

  return (
    <div className="animate-fade-in space-y-6">
      {/* Calm context header (no greeting exclamation) */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[24px] font-medium leading-tight tracking-[-0.02em] text-[#171717] sm:text-[28px] lg:text-[32px] dark:text-[#ededed]">
            {dateTitle}{' '}
            <span className="font-normal text-[#6b6b70] dark:text-[#85858b]">{now.getFullYear()}</span>
          </h1>
          <p className="mt-1 text-sm text-[#6b6b70] dark:text-[#85858b]">
            {weekdayLabel.charAt(0).toUpperCase() + weekdayLabel.slice(1)} ·{' '}
            {currentParity === 'odd' ? 'нечётная неделя (числитель)' : 'чётная неделя (знаменатель)'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6b6b70] dark:text-[#85858b]">
          <span className="font-mono tabular-nums">{data.groupId}</span>
          <span>·</span>
          <span>{data.semesterLabel}</span>
        </div>
      </div>

      {/* Quiet pinned announcement */}
      {pinnedAnnouncement && (
        <div className="surface-card flex flex-col gap-3 rounded-xl px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span
              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                pinnedAnnouncement.kind === 'replacement'
                  ? 'bg-[#d97706] dark:bg-[#e5a93c]'
                  : pinnedAnnouncement.kind === 'urgent'
                    ? 'bg-[#dc2626] dark:bg-[#e5484d]'
                    : 'bg-[#2563eb] dark:bg-[#60a5fa]'
              }`}
            />
            <div>
              <div className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                {pinnedAnnouncement.title}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525252] dark:text-[#a1a1a6]">
                {pinnedAnnouncement.body}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('useful')}
            className="inline-flex shrink-0 items-center gap-1 self-start text-xs font-medium text-[#525252] transition-colors hover:text-[#171717] cursor-pointer sm:self-center dark:text-[#a1a1a6] dark:hover:text-[#ededed]"
          >
            Все новости
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Stat cards: pure numbers, label, comparison/context — no decorative icons */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
        <button
          type="button"
          onClick={() => navigate('grades')}
          className="min-w-0 text-left cursor-pointer"
        >
          <Card className="h-full p-3.5 transition-colors hover:border-[#171717]/18 sm:p-5 dark:hover:border-[#ededed]/18">
            <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Средний балл</div>
            <div
              className={`mt-2.5 font-mono text-[22px] font-medium leading-none tabular-nums sm:mt-3 sm:text-[28px] ${avgTextClass(
                gradeStats.overall
              )}`}
            >
              {gradeStats.overall !== null ? gradeStats.overall.toFixed(2) : '—'}
            </div>
            <div className="mt-2 text-[11px] text-[#6b6b70] sm:text-xs dark:text-[#85858b]">
              {gradeStats.count} оценок в журнале
            </div>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => navigate('attendance')}
          className="min-w-0 text-left cursor-pointer"
        >
          <Card className="h-full p-3.5 transition-colors hover:border-[#171717]/18 sm:p-5 dark:hover:border-[#ededed]/18">
            <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Посещаемость</div>
            <div className="mt-2.5 font-mono text-[22px] font-medium leading-none text-[#171717] tabular-nums sm:mt-3 sm:text-[28px] dark:text-[#ededed]">
              {attStats.pct}%
            </div>
            <div className="mt-2 text-[11px] text-[#6b6b70] tabular-nums sm:text-xs dark:text-[#85858b]">
              Пропущено {attStats.missedHours} ч. из {attStats.total * 2}
            </div>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => navigate('grades')}
          className="min-w-0 text-left cursor-pointer"
        >
          <Card className="h-full p-3.5 transition-colors hover:border-[#171717]/18 sm:p-5 dark:hover:border-[#ededed]/18">
            <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Стипендия</div>
            <div className={`mt-2.5 text-base font-medium leading-snug sm:mt-3 sm:text-lg ${gradeStats.scholarship.colorClass}`}>
              {gradeStats.scholarship.tier === 'increased'
                ? 'Повышенная'
                : gradeStats.scholarship.tier === 'standard'
                  ? 'Обычная'
                  : gradeStats.scholarship.tier === 'risk'
                    ? 'На грани'
                    : gradeStats.scholarship.tier === 'unknown'
                      ? 'Нет данных'
                      : 'Под угрозой'}
            </div>
            <div className="mt-2 text-[11px] text-[#6b6b70] sm:text-xs dark:text-[#85858b]">
              Открыть калькулятор
            </div>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => navigate('queue')}
          className="min-w-0 text-left cursor-pointer"
        >
          <Card className="h-full p-3.5 transition-colors hover:border-[#171717]/18 sm:p-5 dark:hover:border-[#ededed]/18">
            <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">Очередь на лабы</div>
            <div className="mt-2.5 font-mono text-[22px] font-medium leading-none text-[#171717] tabular-nums sm:mt-3 sm:text-[28px] dark:text-[#ededed]">
              {totalWaitingInQueues}
            </div>
            <div className="mt-2 text-[11px] text-[#6b6b70] tabular-nums sm:text-xs dark:text-[#85858b]">
              {data.labTopics.length} активных защит
            </div>
          </Card>
        </button>
      </div>

      {/* Main asymmetric layout: Schedule timeline (2/3) + Homework & Poll list (1/3) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-2 lg:p-6">
          <div className="mb-5 flex items-baseline justify-between gap-3">
            <div>
              <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                {todayInfo?.full ?? 'Понедельник'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6b6b70] dark:text-[#85858b]">
                {liveStatus.state === 'in_progress'
                  ? `Идёт пара · осталось ${liveStatus.minutesLeft} мин`
                  : liveStatus.state === 'break'
                    ? `Перемена · следующая через ${liveStatus.minutesLeft} мин`
                    : liveStatus.state === 'before'
                      ? `До первой пары ${liveStatus.minutesLeft} мин`
                      : liveStatus.state === 'after'
                        ? 'На сегодня пары закончились'
                        : 'Показан ближайший учебный день'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('schedule')}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#525252] transition-colors hover:text-[#171717] cursor-pointer dark:text-[#a1a1a6] dark:hover:text-[#ededed]"
            >
              Расписание
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>

          {liveStatus.state === 'in_progress' && (
            <div className="mb-5 h-1 overflow-hidden rounded-full bg-[#171717]/8 dark:bg-[#ededed]/8">
              <div
                className="h-full rounded-full bg-[#2563eb] dark:bg-[#60a5fa]"
                style={{ width: `${liveStatus.progressPct}%` }}
              />
            </div>
          )}

          {todayLessons.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#6b6b70] dark:text-[#85858b]">
              На этот день пар нет
            </p>
          ) : (
            <div className="divide-y divide-[#171717]/8 dark:divide-[#ededed]/8">
              {todayLessons.map((lesson) => {
                const sub = subjectMap[lesson.subjectId];
                const slot = getBellSlotsForDay(lesson.dayOfWeek, data.bellSlots).find(
                  (b) => b.number === lesson.pairNumber
                );
                const typeMeta = LESSON_TYPE_META[lesson.type];
                const isCurrent = liveStatus.currentEntry?.id === lesson.id;

                return (
                  <div
                    key={lesson.id}
                    className={`flex items-start gap-3 py-3.5 transition-colors first:pt-0 last:pb-0 sm:items-center sm:gap-4 ${
                      isCurrent ? 'rounded-lg bg-[#2563eb]/[0.05] px-2.5 -mx-2.5 sm:px-3 sm:-mx-3 dark:bg-[#60a5fa]/[0.08]' : ''
                    }`}
                  >
                    <div className="w-[52px] shrink-0 font-mono tabular-nums sm:w-16">
                      <div className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                        {slot?.start ?? '—'}
                      </div>
                      <div className="text-xs text-[#6b6b70] dark:text-[#85858b]">
                        {slot?.end ?? '—'}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        {isCurrent && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563eb] dark:bg-[#60a5fa]" />
                        )}
                        <span className="break-words text-sm font-medium text-[#171717] sm:truncate dark:text-[#ededed]">
                          {sub?.name ?? 'Предмет'}
                        </span>
                        <Badge className={typeMeta.className}>{typeMeta.short}</Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#6b6b70] dark:text-[#85858b]">
                        <span>
                          {lesson.building}, ауд. {lesson.room}
                        </span>
                        <span>·</span>
                        <span>{lesson.teacher}</span>
                      </div>
                    </div>

                    {isCurrent && (
                      <span className="hidden shrink-0 font-mono text-xs font-medium text-[#2563eb] sm:inline dark:text-[#60a5fa]">
                        Идёт
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <div className="min-w-0 space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                Ближайшее ДЗ
              </h2>
              <button
                type="button"
                onClick={() => navigate('homework')}
                className="text-xs text-[#6b6b70] transition-colors hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
              >
                Все
              </button>
            </div>

            {upcomingHomework.length === 0 ? (
              <p className="py-4 text-xs text-[#6b6b70] dark:text-[#85858b]">
                Заданий пока нет
              </p>
            ) : (
              <div className="divide-y divide-[#171717]/8 dark:divide-[#ededed]/8">
                {upcomingHomework.map((hw) => {
                  const done = doneIds.includes(hw.id);
                  const sub = subjectMap[hw.subjectId];
                  const due = formatDueLabel(hw.dueDate);
                  return (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => void toggleHomeworkDone(hw.id)}
                      className="flex w-full items-start gap-2.5 py-2.5 text-left transition-colors first:pt-0 last:pb-0 cursor-pointer"
                    >
                      {done ? (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#16a34a] dark:text-[#4cc38a]"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <Circle
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#a1a1a6] dark:text-[#525252]"
                          strokeWidth={1.5}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div
                          className={`truncate text-sm ${
                            done
                              ? 'text-[#6b6b70] line-through dark:text-[#85858b]'
                              : 'text-[#171717] dark:text-[#ededed]'
                          }`}
                        >
                          {hw.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-[#6b6b70] dark:text-[#85858b]">
                          <span>{sub?.shortName ?? 'Предмет'}</span>
                          <span>·</span>
                          <span
                            className={
                              due.overdue
                                ? 'text-[#dc2626] dark:text-[#e5484d]'
                                : due.urgent
                                  ? 'text-[#d97706] dark:text-[#e5a93c]'
                                  : ''
                            }
                          >
                            {due.text}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {activePoll && (
            <Card className="p-4 sm:p-5">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                  Активный опрос
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('useful')}
                  className="text-xs text-[#6b6b70] transition-colors hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
                >
                  Все
                </button>
              </div>
              <p className="mb-3 text-sm text-[#171717] dark:text-[#ededed]">
                {activePoll.question}
              </p>
              <div className="space-y-2">
                {(() => {
                  const totalVotes = activePoll.options.reduce(
                    (sum, o) => sum + (activePoll.anonymous ? o.voteCount ?? 0 : o.voterIds.length),
                    0
                  );
                  return activePoll.options.map((opt) => {
                    const count = activePoll.anonymous ? opt.voteCount ?? 0 : opt.voterIds.length;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const voted = activePoll.anonymous
                      ? Boolean(activePoll.myOptionIds?.includes(opt.id))
                      : currentUser
                        ? opt.voterIds.includes(currentUser.id)
                        : false;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void votePoll(activePoll.id, opt.id)}
                        className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          voted
                            ? 'border-[#2563eb]/40 bg-[#2563eb]/6 font-medium text-[#171717] dark:border-[#60a5fa]/40 dark:bg-[#60a5fa]/10 dark:text-[#ededed]'
                            : 'border-[#171717]/10 bg-[#fafafa] text-[#525252] hover:border-[#171717]/20 dark:border-[#ededed]/10 dark:bg-[#141415] dark:text-[#a1a1a6] dark:hover:border-[#ededed]/20'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-[#2563eb]/10 dark:bg-[#60a5fa]/15"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2">
                          <span className="min-w-0 break-words">{opt.text}</span>
                          <span className="shrink-0 font-mono tabular-nums text-[#6b6b70] dark:text-[#85858b]">
                            {pct}%
                          </span>
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
