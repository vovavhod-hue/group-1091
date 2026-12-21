import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ListOrdered,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { SUBJECT_COLORS } from '../config/groups';
import { useApp } from '../context/AppContext';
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

export function QueuePage() {
  const {
    data,
    currentUser,
    isStarosta,
    addLabTopic,
    joinLabQueue,
    leaveLabQueue,
    callNextInQueue,
    markQueueEntryDone,
  } = useApp();

  const [selectedTopicId, setSelectedTopicId] = useState(data.labTopics[0]?.id ?? '');
  const [comment, setComment] = useState('');

  // Create topic modal
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [newSubId, setNewSubId] = useState(data.subjects[0]?.id ?? '');
  const [newTitle, setNewTitle] = useState('');
  const [newDueNote, setNewDueNote] = useState('');

  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const activeTopic = data.labTopics.find((t) => t.id === selectedTopicId) ?? data.labTopics[0];
  const entries = useMemo(() => {
    if (!activeTopic) return [];
    return data.labQueue.filter((e) => e.topicId === activeTopic.id);
  }, [data.labQueue, activeTopic]);

  const currentEntry = entries.find((e) => e.status === 'current');
  const waitingEntries = entries.filter((e) => e.status === 'waiting');
  const doneEntries = entries.filter((e) => e.status === 'done');

  const myStudentId = currentUser?.studentId ?? currentUser?.id;
  const myActiveEntry = entries.find(
    (e) => e.studentId === myStudentId && e.status !== 'done'
  );

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic) return;
    joinLabQueue(activeTopic.id, comment);
    setComment('');
  };

  const handleCreateTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSubId) return;
    addLabTopic(newSubId, newTitle, newDueNote.trim() || undefined);
    setNewTitle('');
    setNewDueNote('');
    setTopicModalOpen(false);
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Живая очередь на сдачу лаб"
        subtitle="Записывайтесь заранее, чтобы не спорить в чате, кто за кем защищается"
        actions={
          isStarosta && (
            <button type="button" onClick={() => setTopicModalOpen(true)} className={btnPrimary}>
              <Plus className="h-4 w-4" />
              Новая очередь
            </button>
          )
        }
      />

      {/* Topic cards selector */}
      <div className="grid gap-3 md:grid-cols-3">
        {data.labTopics.map((topic) => {
          const sub = subjectMap[topic.subjectId];
          const colors = SUBJECT_COLORS[sub?.color ?? 'indigo'] ?? SUBJECT_COLORS.indigo;
          const active = activeTopic?.id === topic.id;
          const queueCount = data.labQueue.filter(
            (e) => e.topicId === topic.id && e.status !== 'done'
          ).length;

          return (
            <button
              key={topic.id}
              type="button"
              onClick={() => setSelectedTopicId(topic.id)}
              className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                active
                  ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30 dark:border-indigo-600 dark:bg-indigo-950/40'
                  : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${colors.text}`}
                >
                  <span className={`h-2 w-2 rounded-full ${colors.dot}`} />
                  {sub?.shortName ?? 'Предмет'}
                </span>
                <Badge className="border-slate-200 bg-white text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {queueCount} в очереди
                </Badge>
              </div>
              <div className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                {topic.title}
              </div>
              {topic.dueNote && (
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {topic.dueNote}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {activeTopic && (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Active queue list */}
          <Card className="p-5 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {activeTopic.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Сейчас защищается: {currentEntry ? currentEntry.studentName : 'никто'}
                </p>
              </div>
              {isStarosta && (currentEntry || waitingEntries.length > 0) && (
                <button
                  type="button"
                  onClick={() => callNextInQueue(activeTopic.id)}
                  className={btnPrimary}
                >
                  Вызвать следующего
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {currentEntry && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-800/80 dark:bg-emerald-950/35">
                <div>
                  <Badge className="border-emerald-300 bg-emerald-600 text-white">
                    Сейчас у преподавателя
                  </Badge>
                  <div className="mt-2 text-base font-bold text-emerald-950 dark:text-emerald-100">
                    {currentEntry.studentName}
                  </div>
                  {currentEntry.comment && (
                    <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-200/80">
                      {currentEntry.comment}
                    </p>
                  )}
                </div>
                {isStarosta && (
                  <button
                    type="button"
                    onClick={() => markQueueEntryDone(currentEntry.id)}
                    className={btnSecondary}
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Сдано
                  </button>
                )}
              </div>
            )}

            {waitingEntries.length === 0 && !currentEntry ? (
              <EmptyState
                icon={<ListOrdered className="h-6 w-6" />}
                title="Очередь пока пуста"
                description="Будьте первым, кто запишется на защиту этой работы!"
              />
            ) : (
              <div className="space-y-2">
                {waitingEntries.map((entry, idx) => {
                  const isMine = entry.studentId === myStudentId;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                        isMine
                          ? 'border-indigo-300 bg-indigo-50/60 dark:border-indigo-700 dark:bg-indigo-950/35'
                          : 'border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white font-mono text-sm font-bold text-indigo-600 shadow-sm dark:bg-slate-900 dark:text-indigo-400">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {entry.studentName}
                            {isMine && (
                              <span className="ml-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                                (Вы)
                              </span>
                            )}
                          </div>
                          {entry.comment && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {entry.comment}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="hidden text-xs text-slate-400 sm:inline">
                          {new Date(entry.joinedAt).toLocaleTimeString('ru-RU', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {(isMine || isStarosta) && (
                          <button
                            type="button"
                            onClick={() => leaveLabQueue(entry.id)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/50"
                            aria-label="Удалить из очереди"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {doneEntries.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="mb-2 text-xs font-semibold text-slate-400">
                  Уже защитили ({doneEntries.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {doneEntries.map((d) => (
                    <Badge
                      key={d.id}
                      className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {d.studentName}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Join queue card */}
          <Card className="p-5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Ваша запись</h3>
            {myActiveEntry ? (
              <div className="mt-3 space-y-3">
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-800 dark:bg-indigo-950/40">
                  <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    Статус
                  </div>
                  <div className="mt-1 text-base font-bold text-indigo-950 dark:text-indigo-100">
                    {myActiveEntry.status === 'current'
                      ? 'Ваша очередь сейчас!'
                      : `Позиция №${
                          waitingEntries.findIndex((w) => w.id === myActiveEntry.id) + 1
                        } в ожидании`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => leaveLabQueue(myActiveEntry.id)}
                  className={`${btnDanger} w-full`}
                >
                  Выйти из очереди
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoin} className="mt-3 space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Встаньте в конец очереди под именем{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {currentUser?.name}
                  </strong>
                  .
                </p>
                <input
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Комментарий (например: готов показать)"
                  className={inputClass}
                />
                <button type="submit" className={`${btnPrimary} w-full`}>
                  <UserPlus className="h-4 w-4" />
                  Встать в очередь
                </button>
              </form>
            )}
          </Card>
        </div>
      )}

      {/* New topic modal */}
      <Modal
        open={topicModalOpen}
        title="Создать очередь на сдачу работы"
        onClose={() => setTopicModalOpen(false)}
      >
        <form onSubmit={handleCreateTopic} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Предмет
            </label>
            <select
              value={newSubId}
              onChange={(e) => setNewSubId(e.target.value)}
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
              Название работы
            </label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="ЛР №4 — Работа с API"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Когда защита (необязательно)
            </label>
            <input
              type="text"
              value={newDueNote}
              onChange={(e) => setNewDueNote(e.target.value)}
              placeholder="Пятница, 2-я пара, ауд. 312"
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTopicModalOpen(false)}
              className={btnSecondary}
            >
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
