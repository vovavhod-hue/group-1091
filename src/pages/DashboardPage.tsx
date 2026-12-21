import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  GraduationCap,
  ListOrdered,
  Megaphone,
  TrendingUp,
  UserCheck,
  Vote,
} from 'lucide-react';
import { DAYS_OF_WEEK, LESSON_TYPE_META, SUBJECT_COLORS } from '../config/groups';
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
  const { data, currentUser, currentParity, navigate, toggleHomeworkDone, votePoll } = useApp();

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
        .filter((e) => e.dayOfWeek === todayDay && (e.parity === 'both' || e.parity === currentParity))
        .sort((a, b) => a.pairNumber - b.pairNumber),
    [data.schedule, todayDay, currentParity]
  );

  const liveStatus = useMemo(
    () => getLivePairStatus(now, data.schedule, data.bellSlots, currentParity),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.schedule, data.bellSlots, currentParity]
  );

  // My student stats (or first student fallback)
  const myStudentId = currentUser?.studentId ?? data.students[0]?.id;

  const gradeStats = useMemo(() => {
    const myGrades = data.grades.filter((g) => g.studentId === myStudentId);
    const overall = calcAverage(myGrades);
    const perSubject = data.subjects.map((sub) =>
      calcAverage(myGrades.filter((g) => g.subjectId === sub.id))
    );
    const scholarship = getScholarshipStatus(perSubject);
    return { overall, count: myGrades.length, scholarship };
  }, [data.grades, data.subjects, myStudentId]);

  const attStats = useMemo(() => {
    const total = data.attendanceSessions.length;
    if (total === 0) return { pct: 100, missedHours: 0, total };
    let attended = 0;
    let missedHours = 0;
    for (const s of data.attendanceSessions) {
      const st = data.attendanceRecords[`${s.id}::${myStudentId}`] ?? 'P';
      if (st === 'P' || st === 'O') attended += 1;
      else missedHours += 2;
    }
    return {
      pct: Math.round((attended / total) * 100),
      missedHours,
      total,
    };
  }, [data.attendanceSessions, data.attendanceRecords, myStudentId]);

  const doneIds = currentUser ? data.homeworkDoneByUser[currentUser.id] ?? [] : [];
  const upcomingHomework = useMemo(
    () =>
      [...data.homework]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 4),
    [data.homework]
  );

  const pinnedAnnouncement = data.announcements.find((a) => a.pinned) ?? data.announcements[0];
  const activePoll = data.polls.find((p) => !p.closed);
  const totalWaitingInQueues = data.labQueue.filter((q) => q.status !== 'done').length;

  return (
    <div className="animate-fade-in space-y-6">
      {/* Greeting header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
            {new Date().toLocaleDateString('ru-RU', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}{' '}
            · {currentParity === 'odd' ? 'Нечётная (числитель)' : 'Чётная (знаменатель)'}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Привет, {currentUser?.name.split(' ')[0] ?? 'студент'}!
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="border-slate-200 bg-white font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            {data.groupId}
          </Badge>
          <Badge className="border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
            {data.semesterLabel}
          </Badge>
        </div>
      </div>

      {/* Replacement / pinned alert */}
      {pinnedAnnouncement && (
        <div
          className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            pinnedAnnouncement.kind === 'replacement'
              ? 'border-amber-200 bg-amber-50/90 dark:border-amber-900/60 dark:bg-amber-950/35'
              : pinnedAnnouncement.kind === 'urgent'
                ? 'border-rose-200 bg-rose-50/90 dark:border-rose-900/60 dark:bg-rose-950/35'
                : 'border-indigo-200 bg-indigo-50/80 dark:border-indigo-900/60 dark:bg-indigo-950/35'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                pinnedAnnouncement.kind === 'replacement'
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300'
                  : pinnedAnnouncement.kind === 'urgent'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300'
                    : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300'
              }`}
            >
              {pinnedAnnouncement.kind === 'replacement' ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <Megaphone className="h-4 w-4" />
              )}
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {pinnedAnnouncement.title}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {pinnedAnnouncement.body}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('useful')}
            className="inline-flex shrink-0 items-center gap-1 self-start rounded-xl bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-white cursor-pointer sm:self-center dark:bg-slate-900/70 dark:text-slate-100 dark:hover:bg-slate-900"
          >
            Все новости
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI snapshot grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <button
          type="button"
          onClick={() => navigate('grades')}
          className="group text-left cursor-pointer"
        >
          <Card className="h-full p-4 transition group-hover:border-indigo-300 dark:group-hover:border-indigo-700">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Средний балл
              </span>
              <GraduationCap className="h-4 w-4 text-indigo-500" />
            </div>
            <div
              className={`mt-2 font-mono text-2xl font-bold tabular-nums ${avgTextClass(
                gradeStats.overall
              )}`}
            >
              {gradeStats.overall !== null ? gradeStats.overall.toFixed(2) : '—'}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {gradeStats.count} оценок в журнале
            </div>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => navigate('attendance')}
          className="group text-left cursor-pointer"
        >
          <Card className="h-full p-4 transition group-hover:border-indigo-300 dark:group-hover:border-indigo-700">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Посещаемость
              </span>
              <UserCheck className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {attStats.pct}%
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Пропущено: {attStats.missedHours} ч.
            </div>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => navigate('grades')}
          className="group text-left cursor-pointer"
        >
          <Card className="h-full p-4 transition group-hover:border-indigo-300 dark:group-hover:border-indigo-700">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Стипендия
              </span>
              <TrendingUp className="h-4 w-4 text-sky-500" />
            </div>
            <div className={`mt-2 text-sm font-bold leading-snug ${gradeStats.scholarship.colorClass}`}>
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
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Открыть калькулятор →
            </div>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => navigate('queue')}
          className="group text-left cursor-pointer"
        >
          <Card className="h-full p-4 transition group-hover:border-indigo-300 dark:group-hover:border-indigo-700">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Очередь на лабы
              </span>
              <ListOrdered className="h-4 w-4 text-violet-500" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {totalWaitingInQueues}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {data.labTopics.length} активных защит
            </div>
          </Card>
        </button>
      </div>

      {/* Main 2-column content */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Today's schedule (spans 2 cols) */}
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <CalendarDays className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Пары: {todayInfo?.full ?? 'Понедельник'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {liveStatus.state === 'in_progress'
                    ? `Сейчас идёт пара · осталось ${liveStatus.minutesLeft} мин.`
                    : liveStatus.state === 'break'
                      ? `Перемена · следующая через ${liveStatus.minutesLeft} мин.`
                      : liveStatus.state === 'before'
                        ? `До первой пары ${liveStatus.minutesLeft} мин.`
                        : liveStatus.state === 'after'
                          ? 'На сегодня пары закончились'
                          : 'Выходной — показан ближайший учебный день'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('schedule')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer dark:text-indigo-400"
            >
              Всё расписание
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {liveStatus.state === 'in_progress' && (
            <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                style={{ width: `${liveStatus.progressPct}%` }}
              />
            </div>
          )}

          {todayLessons.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Сегодня пар нет — можно спокойно отдохнуть или закрыть домашку.
            </p>
          ) : (
            <div className="space-y-2.5">
              {todayLessons.map((lesson) => {
                const sub = subjectMap[lesson.subjectId];
                const slot = data.bellSlots.find((b) => b.number === lesson.pairNumber);
                const colors = SUBJECT_COLORS[sub?.color ?? 'indigo'] ?? SUBJECT_COLORS.indigo;
                const typeMeta = LESSON_TYPE_META[lesson.type];
                const isCurrent = liveStatus.currentEntry?.id === lesson.id;

                return (
                  <div
                    key={lesson.id}
                    className={`flex items-center gap-3.5 rounded-2xl border p-3.5 transition ${
                      isCurrent
                        ? 'border-indigo-300 bg-indigo-50/60 dark:border-indigo-700 dark:bg-indigo-950/35'
                        : 'border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="w-16 shrink-0 text-center">
                      <div className="font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-white">
                        {slot?.start ?? '—'}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {slot?.end ?? '—'}
                      </div>
                    </div>

                    <div className={`h-10 w-1 shrink-0 rounded-full ${colors.dot}`} />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {sub?.name ?? 'Предмет'}
                        </span>
                        <Badge className={typeMeta.className}>{typeMeta.short}</Badge>
                        {isCurrent && (
                          <Badge className="border-indigo-300 bg-indigo-600 text-white">
                            <Clock className="h-3 w-3" /> Сейчас
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          {lesson.building}, ауд. {lesson.room}
                        </span>
                        <span>{lesson.teacher}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Right column: Homework + Quick Poll */}
        <div className="space-y-5">
          <Card className="p-5">
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Ближайшее ДЗ
              </h2>
              <button
                type="button"
                onClick={() => navigate('homework')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer dark:text-indigo-400"
              >
                Все →
              </button>
            </div>
            <div className="space-y-2.5">
              {upcomingHomework.map((hw) => {
                const done = doneIds.includes(hw.id);
                const sub = subjectMap[hw.subjectId];
                const due = formatDueLabel(hw.dueDate);
                return (
                  <button
                    key={hw.id}
                    type="button"
                    onClick={() => toggleHomeworkDone(hw.id)}
                    className="flex w-full items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-left transition hover:border-indigo-200 cursor-pointer dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-800"
                  >
                    {done ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`truncate text-xs font-semibold ${
                          done
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {hw.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">
                          {sub?.shortName ?? 'Предмет'}
                        </span>
                        <span
                          className={
                            due.overdue
                              ? 'font-medium text-rose-600 dark:text-rose-400'
                              : due.urgent
                                ? 'font-medium text-amber-600 dark:text-amber-400'
                                : 'text-slate-400'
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
          </Card>

          {activePoll && (
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Vote className="h-4 w-4 text-indigo-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Опрос группы</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('useful')}
                  className="text-xs font-semibold text-indigo-600 cursor-pointer dark:text-indigo-400"
                >
                  Все →
                </button>
              </div>
              <p className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                {activePoll.question}
              </p>
              <div className="space-y-2">
                {(() => {
                  const totalVotes = activePoll.options.reduce(
                    (sum, o) => sum + o.voterIds.length,
                    0
                  );
                  return activePoll.options.map((opt) => {
                    const pct = totalVotes > 0 ? Math.round((opt.voterIds.length / totalVotes) * 100) : 0;
                    const voted = currentUser ? opt.voterIds.includes(currentUser.id) : false;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => votePoll(activePoll.id, opt.id)}
                        className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                          voted
                            ? 'border-indigo-400 bg-indigo-50/70 font-semibold text-indigo-900 dark:border-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-100'
                            : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-indigo-500/12 transition-all dark:bg-indigo-400/20"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2">
                          <span className="truncate">{opt.text}</span>
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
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
