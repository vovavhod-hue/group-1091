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
    canManage,
    addLabTopic,
    deleteLabTopic,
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

  const myStudentId = currentUser?.id;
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
          canManage && (
            <button type="button" onClick={() => setTopicModalOpen(true)} className={btnPrimary}>
              <Plus className="h-4 w-4" />
              Новая очередь
            </button>
          )
        }
      />

      {/* Topic cards selector */}
      {data.labTopics.length === 0 ? (
        <EmptyState
          icon={<ListOrdered className="h-6 w-6" />}
          title="Очереди пока не созданы"
          description={
            canManage
              ? 'Нажмите «Новая очередь», чтобы открыть запись на сдачу лабораторной.'
              : 'Когда староста создаст очередь, здесь можно будет записаться.'
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
              className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                active
                  ? 'border-[#2563eb]/50 bg-[#2563eb]/6 ring-1 ring-[#2563eb]/20 dark:border-[#2563eb] dark:bg-[#60a5fa]/10'
                  : 'border-[#171717]/10 bg-white hover:border-[#2563eb]/35 dark:border-[#ededed]/8 dark:bg-[#19191b]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${colors.text}`}
                >
                  <span className={`h-2 w-2 rounded-full ${colors.dot}`} />
                  {sub?.shortName ?? 'Предмет'}
                </span>
                <Badge className="border-[#171717]/10 bg-white text-[#525252] tabular-nums dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#ededed]">
                  {queueCount} в очереди
                </Badge>
              </div>
              <div className="mt-2 text-sm font-medium text-[#171717] dark:text-[#ededed]">
                {topic.title}
              </div>
              {topic.dueNote && (
                <div className="mt-1 text-xs text-[#6b6b70] dark:text-[#737373]">
                  {topic.dueNote}
                </div>
              )}
            </button>
          );
        })}
        </div>
      )}

      {activeTopic && (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Active queue list */}
          <Card className="min-w-0 p-4 sm:p-5 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                  {activeTopic.title}
                </h2>
                <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
                  Сейчас защищается: {currentEntry ? currentEntry.studentName : 'никто'}
                </p>
              </div>
              {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                  {(currentEntry || waitingEntries.length > 0) && (
                    <button
                      type="button"
                      onClick={() => callNextInQueue(activeTopic.id)}
                      className={btnPrimary}
                    >
                      Вызвать следующего
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Удалить очередь «${activeTopic.title}» вместе со всеми записями?`
                        )
                      ) {
                        void deleteLabTopic(activeTopic.id);
                      }
                    }}
                    className={btnDanger}
                    title="Удалить эту очередь"
                    aria-label="Удалить очередь"
                  >
                    <Trash2 className="h-4 w-4" />
                    Удалить
                  </button>
                </div>
              )}
            </div>

            {currentEntry && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-800/80 dark:bg-emerald-950/35">
                <div>
                  <Badge className="border-emerald-300 bg-emerald-600 text-white">
                    Сейчас у преподавателя
                  </Badge>
                  <div className="mt-2 text-base font-medium text-emerald-950 dark:text-emerald-100">
                    {currentEntry.studentName}
                  </div>
                  {currentEntry.comment && (
                    <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-200/80">
                      {currentEntry.comment}
                    </p>
                  )}
                </div>
                {canManage && (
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
                description="Можно записаться первым"
              />
            ) : (
              <div className="space-y-2">
                {waitingEntries.map((entry, idx) => {
                  const isMine = entry.studentId === myStudentId;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-3 sm:gap-3 sm:px-4 ${
                        isMine
                          ? 'border-[#2563eb]/35 bg-[#2563eb]/6 dark:border-[#60a5fa]/35 dark:bg-[#60a5fa]/8'
                          : 'border-[#171717]/8 bg-[#fafafa] dark:border-[#ededed]/8 dark:bg-[#141415]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white font-mono text-sm font-medium text-[#2563eb] shadow-sm dark:bg-[#19191b] dark:text-[#60a5fa]">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="break-words text-sm font-semibold text-[#171717] dark:text-[#ededed]">
                            {entry.studentName}
                            {isMine && (
                              <span className="ml-2 text-xs font-medium text-[#2563eb] dark:text-[#60a5fa]">
                                (Вы)
                              </span>
                            )}
                          </div>
                          {entry.comment && (
                            <div className="break-words text-xs text-[#6b6b70] dark:text-[#737373]">
                              {entry.comment}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="hidden text-xs text-[#737373] sm:inline">
                          {new Date(entry.joinedAt).toLocaleTimeString('ru-RU', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {(isMine || canManage) && (
                          <button
                            type="button"
                            onClick={() => leaveLabQueue(entry.id)}
                            className="rounded-lg p-1.5 text-[#737373] transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/50"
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
              <div className="mt-5 border-t border-[#171717]/8 pt-4 dark:border-[#ededed]/8">
                <div className="mb-2 text-xs font-semibold text-[#737373]">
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
          <Card className="min-w-0 p-4 sm:p-5">
            <h3 className="text-base font-medium text-[#171717] dark:text-[#ededed]">Ваша запись</h3>
            {myActiveEntry ? (
              <div className="mt-3 space-y-3">
                <div className="rounded-xl border border-[#2563eb]/20 bg-[#2563eb]/6 p-4 dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/10">
                  <div className="text-xs font-medium text-[#2563eb] dark:text-[#60a5fa]">
                    Статус
                  </div>
                  <div className="mt-1 text-base font-medium text-[#171717] dark:text-white/85">
                    {myActiveEntry.status === 'current'
                      ? 'Ваша очередь'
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
                <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
                  Встаньте в конец очереди под именем{' '}
                  <strong className="text-[#525252] dark:text-[#ededed]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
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
