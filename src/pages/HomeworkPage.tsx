import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import { SUBJECT_COLORS } from '../config/groups';
import { useApp } from '../context/AppContext';
import { formatDueLabel, offsetDateISO, safeExternalUrl } from '../lib/utils';
import {
  Badge,
  btnPrimary,
  btnSecondary,
  Card,
  EmptyState,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

export function HomeworkPage() {
  const { data, canManage, addHomework, deleteHomework, toggleHomeworkDone } =
    useApp();

  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [dueDate, setDueDate] = useState(offsetDateISO(3));
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [link, setLink] = useState('');
  const [linkLabel, setLinkLabel] = useState('');

  const subjectMap = useMemo(
    () => Object.fromEntries(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const doneIds = data.homeworkDoneIds;

  const filtered = useMemo(
    () =>
      data.homework
        .filter((hw) => {
          if (subjectFilter !== 'all' && hw.subjectId !== subjectFilter) return false;
          const isDone = doneIds.includes(hw.id);
          if (statusFilter === 'pending' && isDone) return false;
          if (statusFilter === 'done' && !isDone) return false;
          return true;
        })
        .sort((a, b) => {
          const aDone = doneIds.includes(a.id) ? 1 : 0;
          const bDone = doneIds.includes(b.id) ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          return a.dueDate.localeCompare(b.dueDate);
        }),
    [data.homework, subjectFilter, statusFilter, doneIds]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subjectId) return;
    addHomework({
      subjectId,
      title: title.trim(),
      description: description.trim(),
      dueDate,
      priority,
      link: link.trim() || undefined,
      linkLabel: linkLabel.trim() || undefined,
    });
    setTitle('');
    setDescription('');
    setLink('');
    setLinkLabel('');
    setModalOpen(false);
  };

  const priorityMeta = {
    high: {
      label: 'Важно',
      className:
        'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
    },
    medium: {
      label: 'Обычно',
      className:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    },
    low: {
      label: 'Не срочно',
      className:
        'border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]',
    },
  };

  const completedCount = data.homework.filter((h) => doneIds.includes(h.id)).length;
  const pct = data.homework.length > 0 ? Math.round((completedCount / data.homework.length) * 100) : 0;

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Домашка и дедлайны"
        subtitle={`Выполнено вами: ${completedCount} из ${data.homework.length} (${pct}%)`}
        actions={
          canManage && (
            <button type="button" onClick={() => setModalOpen(true)} className={btnPrimary}>
              <Plus className="h-4 w-4" />
              Добавить ДЗ
            </button>
          )
        }
      />

      {/* Progress bar */}
      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
          <span>Личный прогресс по текущим заданиям</span>
          <span className="font-mono font-medium tabular-nums text-[#2563eb] dark:text-[#60a5fa]">
            {pct}%
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[#f4f4f5] dark:bg-[#232325]">
          <div
            className="h-full rounded-full bg-[#2563eb] dark:bg-[#60a5fa] transition-colors"
            style={{ width: `${pct}%` }}
          />
        </div>
      </Card>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar inline-flex max-w-full self-start overflow-x-auto rounded-xl border border-[#171717]/10 bg-white p-1 dark:border-[#ededed]/8 dark:bg-[#19191b]">
          {[
            { id: 'all' as const, label: 'Все' },
            { id: 'pending' as const, label: 'Осталось' },
            { id: 'done' as const, label: 'Сделано' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                statusFilter === t.id
                  ? 'bg-[#2563eb] text-white'
                  : 'text-[#525252] dark:text-[#737373]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className={`${inputClass} sm:max-w-xs`}
        >
          <option value="all">Все предметы</option>
          {data.subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.name}
            </option>
          ))}
        </select>
      </div>

      {/* Homework list */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="Заданий не найдено"
          description="По выбранному фильтру заданий нет"
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((hw) => {
            const done = doneIds.includes(hw.id);
            const sub = subjectMap[hw.subjectId];
            const colors = SUBJECT_COLORS[sub?.color ?? 'indigo'] ?? SUBJECT_COLORS.indigo;
            const due = formatDueLabel(hw.dueDate);
            const safeUrl = safeExternalUrl(hw.link);

            return (
              <Card
                key={hw.id}
                className={`p-3.5 transition sm:p-4 ${done ? 'opacity-75' : ''}`}
              >
                <div className="flex items-start gap-3 sm:gap-3.5">
                  <button
                    type="button"
                    onClick={() => toggleHomeworkDone(hw.id)}
                    aria-label={done ? 'Отметить как невыполненное' : 'Отметить как выполненное'}
                    className="mt-0.5 shrink-0 cursor-pointer"
                  >
                    {done ? (
                      <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                    ) : (
                      <Circle className="h-6 w-6 text-[#a1a1a6] transition hover:text-[#2563eb] dark:text-[#525252]" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${colors.bg} ${colors.text} ${colors.border}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${colors.dot}`} />
                        {sub?.shortName ?? 'Предмет'}
                      </span>
                      <Badge className={priorityMeta[hw.priority].className}>
                        {priorityMeta[hw.priority].label}
                      </Badge>
                      <span
                        className={`text-xs font-semibold ${
                          done
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : due.overdue
                              ? 'text-rose-600 dark:text-rose-400'
                              : due.urgent
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-[#6b6b70] dark:text-[#737373]'
                        }`}
                      >
                        {done ? 'Выполнено' : due.text}
                      </span>
                    </div>

                    <h3
                      className={`mt-2 break-words text-base font-medium ${
                        done
                          ? 'text-[#737373] line-through dark:text-[#6b6b70]'
                          : 'text-[#171717] dark:text-[#ededed]'
                      }`}
                    >
                      {hw.title}
                    </h3>
                    {hw.description && (
                      <p className="mt-1 break-words text-sm leading-relaxed text-[#525252] dark:text-[#737373]">
                        {hw.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#737373]">
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#2563eb] hover:underline dark:text-[#60a5fa]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            {hw.linkLabel || 'Открыть ссылку'}
                          </a>
                        )}
                        <span>Добавил: {hw.createdBy}</span>
                      </div>

                      {canManage && (
                        <button
                          type="button"
                          onClick={() => deleteHomework(hw.id)}
                          className="rounded-lg p-1.5 text-[#737373] transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/50"
                          aria-label="Удалить задание"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add homework modal */}
      <Modal
        open={modalOpen}
        title="Добавить домашнее задание"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Предмет
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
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
              Что задали
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Сделать отчёт по ЛР №3"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Подробности
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Требования преподавателя, номера задач..."
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Срок сдачи
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Приоритет
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className={inputClass}
              >
                <option value="high">Важно</option>
                <option value="medium">Обычно</option>
                <option value="low">Не срочно</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Ссылка (необязательно)
              </label>
              <input
                type="text"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Подпись ссылки
              </label>
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Методичка"
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Отмена
            </button>
            <button type="submit" className={btnPrimary}>
              Сохранить
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
