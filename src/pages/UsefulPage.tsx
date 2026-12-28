import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Clock,
  Lock,
  Mail,
  Megaphone,
  MessageCircle,
  Plus,
  Trash2,
  Unlock,
  Users,
  Vote,
} from 'lucide-react';
import { SATURDAY_BELL_SLOTS } from '../config/groups';
import { useApp } from '../context/AppContext';
import {
  Badge,
  btnPrimary,
  btnSecondary,
  Card,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

type UsefulTab = 'polls' | 'announcements' | 'teachers' | 'bells' | 'buildings';

export function UsefulPage() {
  const {
    data,
    currentUser,
    canManage,
    createPoll,
    votePoll,
    togglePollClosed,
    deletePoll,
    addAnnouncement,
    deleteAnnouncement,
  } = useApp();

  const [tab, setTab] = useState<UsefulTab>('polls');

  // Create poll modal
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollDesc, setPollDesc] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [pollAnonymous, setPollAnonymous] = useState(false);

  // Announcement modal
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annKind, setAnnKind] = useState<'info' | 'replacement' | 'urgent'>('info');

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (clean.length < 2) return;
    createPoll(pollQuestion, clean, pollDesc, {
      allowMultiple: pollAllowMultiple,
      anonymous: pollAnonymous,
    });
    setPollQuestion('');
    setPollDesc('');
    setPollOptions(['', '', '']);
    setPollAllowMultiple(false);
    setPollAnonymous(false);
    setPollModalOpen(false);
  };

  const handleCreateAnn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    addAnnouncement({
      title: annTitle.trim(),
      body: annBody.trim(),
      kind: annKind,
      pinned: annKind === 'replacement',
    });
    setAnnTitle('');
    setAnnBody('');
    setAnnModalOpen(false);
  };

  const tabs: { id: UsefulTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'polls', label: 'Опросы', icon: Vote },
    { id: 'announcements', label: 'Новости и замены', icon: Megaphone },
    { id: 'teachers', label: 'Преподаватели', icon: Users },
    { id: 'bells', label: 'Звонки', icon: Bell },
    { id: 'buildings', label: 'Корпуса', icon: Building2 },
  ];

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Полезное и опросы"
        subtitle="Голосования группы, новости, контакты преподавателей, звонки и корпуса"
        actions={
          <>
            {tab === 'polls' && (
              <button type="button" onClick={() => setPollModalOpen(true)} className={btnPrimary}>
                <Plus className="h-4 w-4" />
                Создать опрос
              </button>
            )}
            {tab === 'announcements' && canManage && (
              <button type="button" onClick={() => setAnnModalOpen(true)} className={btnPrimary}>
                <Plus className="h-4 w-4" />
                Объявление
              </button>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 sm:gap-2">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer sm:gap-2 sm:px-3.5 ${
                active
                  ? 'border-[#2563eb] bg-[#2563eb] text-white shadow-sm'
                  : 'border-[#171717]/10 bg-white text-[#525252] hover:border-[#2563eb]/35 dark:border-[#ededed]/8 dark:bg-[#19191b] dark:text-[#a1a1a6]'
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* POLLS */}
      {tab === 'polls' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.polls.map((poll) => {
            const totalVotes = poll.options.reduce(
              (s, o) => s + (poll.anonymous ? o.voteCount ?? 0 : o.voterIds.length),
              0
            );
            return (
              <Card key={poll.id} className="min-w-0 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words text-base font-medium text-[#171717] dark:text-[#ededed]">
                        {poll.question}
                      </h3>
                      {poll.allowMultiple && (
                        <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                          Несколько
                        </Badge>
                      )}
                      {poll.anonymous && (
                        <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                          Анонимно
                        </Badge>
                      )}
                      {poll.closed && (
                        <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#a1a1a6]">
                          Завершён
                        </Badge>
                      )}
                    </div>
                    {poll.description && (
                      <p className="mt-1 break-words text-xs text-[#6b6b70] dark:text-[#737373]">
                        {poll.description}
                      </p>
                    )}
                  </div>
                  {(canManage ||
                    poll.createdById === currentUser?.id ||
                    poll.createdBy === currentUser?.name) && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => togglePollClosed(poll.id)}
                        title={poll.closed ? 'Открыть опрос' : 'Закрыть опрос'}
                        className="rounded-lg p-1.5 text-[#737373] hover:bg-[#f4f4f5] hover:text-[#2563eb] cursor-pointer dark:hover:bg-[#232325]"
                      >
                        {poll.closed ? (
                          <Unlock className="h-4 w-4" />
                        ) : (
                          <Lock className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePoll(poll.id)}
                        title="Удалить опрос"
                        className="rounded-lg p-1.5 text-[#737373] hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2">
                  {poll.options.map((opt) => {
                    const count = poll.anonymous ? opt.voteCount ?? 0 : opt.voterIds.length;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const voted = poll.anonymous
                      ? Boolean(poll.myOptionIds?.includes(opt.id))
                      : currentUser
                        ? opt.voterIds.includes(currentUser.id)
                        : false;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={poll.closed}
                        onClick={() => votePoll(poll.id, opt.id)}
                        className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                          voted
                            ? 'border-[#2563eb]/50 bg-[#2563eb]/6 font-semibold text-[#171717] dark:border-[#2563eb]/50 dark:bg-[#60a5fa]/10 dark:text-white/85'
                            : 'border-[#171717]/10 bg-[#f4f4f5]/60 text-[#525252] hover:border-[#2563eb]/35 dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#ededed]'
                        } ${poll.closed ? 'cursor-default opacity-85' : 'cursor-pointer'}`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-[#2563eb]/10 transition-colors dark:bg-[#60a5fa]/15"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2">
                          <span className="min-w-0 break-words">{opt.text}</span>
                          <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-[#525252] dark:text-[#a1a1a6]">
                            {count} ({pct}%)
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-[#737373]">
                  <span>Автор: {poll.createdBy}</span>
                  <span>Всего голосов: {totalVotes}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <div className="space-y-3">
          {data.announcements.map((ann) => (
            <Card key={ann.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      ann.kind === 'replacement'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300'
                        : ann.kind === 'urgent'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300'
                          : 'bg-[#2563eb]/10 text-[#1d4ed8] dark:bg-indigo-900/60 dark:text-[#93c5fd]'
                    }`}
                  >
                    {ann.kind === 'replacement' ? (
                      <AlertTriangle className="h-4 w-4" />
                    ) : (
                      <Megaphone className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words text-sm font-medium text-[#171717] dark:text-[#ededed]">
                        {ann.title}
                      </h3>
                      <Badge
                        className={
                          ann.kind === 'replacement'
                            ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : ann.kind === 'urgent'
                              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'border-[#2563eb]/20 bg-[#2563eb]/8 text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]'
                        }
                      >
                        {ann.kind === 'replacement'
                          ? 'Замена'
                          : ann.kind === 'urgent'
                            ? 'Срочно'
                            : 'Объявление'}
                      </Badge>
                    </div>
                    <p className="mt-1 break-words text-sm leading-relaxed text-[#525252] dark:text-[#a1a1a6]">
                      {ann.body}
                    </p>
                    <p className="mt-2 text-[11px] text-[#737373]">
                      {ann.authorName} ·{' '}
                      {new Date(ann.createdAt).toLocaleDateString('ru-RU', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => deleteAnnouncement(ann.id)}
                    className="rounded-lg p-1.5 text-[#737373] transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* TEACHERS */}
      {tab === 'teachers' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.teachers.map((t) => (
            <Card key={t.id} className="p-5">
              <h3 className="text-base font-medium text-[#171717] dark:text-[#ededed]">{t.name}</h3>
              <p className="text-xs text-[#6b6b70] dark:text-[#737373]">{t.role}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {t.subjects.map((sub) => (
                  <Badge
                    key={sub}
                    className="border-[#2563eb]/20 bg-[#2563eb]/8 text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]"
                  >
                    {sub}
                  </Badge>
                ))}
              </div>
              <div className="mt-4 space-y-1.5 border-t border-[#171717]/8 pt-3 text-xs text-[#525252] dark:border-[#ededed]/8 dark:text-[#a1a1a6]">
                <div className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-[#737373]" />
                  {t.office}
                </div>
                {t.consultation && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-[#737373]" />
                    Консультации: {t.consultation}
                  </div>
                )}
                {t.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-[#737373]" />
                    <span className="truncate font-mono">{t.email}</span>
                  </div>
                )}
                {t.telegram && (
                  <div className="flex items-center gap-2">
                    <MessageCircle className="h-3.5 w-3.5 text-sky-500" />
                    <span className="font-mono text-sky-600 dark:text-sky-400">{t.telegram}</span>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* BELLS */}
      {tab === 'bells' && (
        <div className="grid max-w-5xl gap-5 lg:grid-cols-2">
          <Card className="p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-medium text-[#171717] dark:text-[#ededed]">
              Понедельник – Пятница (3 курс, на базе 9 кл.)
            </h3>
            <div className="space-y-2.5">
              {data.bellSlots.map((slot) => (
                <div
                  key={`wd-${slot.number}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/8 bg-[#f4f4f5]/60 px-3 py-3 sm:px-4 dark:border-[#ededed]/8 dark:bg-[#232325]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563eb] font-mono text-sm font-medium text-white">
                      {slot.number}
                    </span>
                    <div>
                      <div className="font-mono text-sm font-medium tabular-nums text-[#171717] dark:text-[#ededed]">
                        {slot.start} — {slot.end}
                      </div>
                      <div className="text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                        90 минут (2 урока)
                      </div>
                    </div>
                  </div>
                  <Badge className="border-[#171717]/10 bg-white text-[#525252] dark:border-[#ededed]/12 dark:bg-[#19191b] dark:text-[#a1a1a6]">
                    {slot.number === 2 && slot.breakAfterMin >= 30
                      ? `Обед ${slot.breakAfterMin} мин.`
                      : slot.breakAfterMin > 0
                        ? `Перемена ${slot.breakAfterMin} мин.`
                        : 'Конец дня'}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-medium text-[#171717] dark:text-[#ededed]">
              Суббота
            </h3>
            <div className="space-y-2.5">
              {SATURDAY_BELL_SLOTS.map((slot) => (
                <div
                  key={`sat-${slot.number}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/8 bg-[#f4f4f5]/60 px-3 py-3 sm:px-4 dark:border-[#ededed]/8 dark:bg-[#232325]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#171717] font-mono text-sm font-medium text-white dark:bg-[#ededed] dark:text-[#141415]">
                      {slot.number}
                    </span>
                    <div>
                      <div className="font-mono text-sm font-medium tabular-nums text-[#171717] dark:text-[#ededed]">
                        {slot.start} — {slot.end}
                      </div>
                      <div className="text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                        90 минут (2 урока)
                      </div>
                    </div>
                  </div>
                  <Badge className="border-[#171717]/10 bg-white text-[#525252] dark:border-[#ededed]/12 dark:bg-[#19191b] dark:text-[#a1a1a6]">
                    {slot.breakAfterMin > 0 ? `Перемена ${slot.breakAfterMin} мин.` : 'Конец дня'}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* BUILDINGS */}
      {tab === 'buildings' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.buildings.map((b) => (
            <Card key={b.id} className="p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563eb]/8 text-[#2563eb] dark:bg-[#60a5fa]/12 dark:text-[#60a5fa]">
                <Building2 className="h-5 w-5" />
              </div>
              <h3 className="text-base font-medium text-[#171717] dark:text-[#ededed]">{b.building}</h3>
              <p className="mt-1 text-xs text-[#6b6b70] dark:text-[#737373]">{b.address}</p>
              <div className="mt-3 rounded-xl bg-[#f4f4f5] p-3 text-xs text-[#525252] dark:bg-[#232325] dark:text-[#ededed]">
                <strong className="block text-[11px] text-[#737373]">Основные аудитории</strong>
                <span className="mt-0.5 block">{b.rooms}</span>
              </div>
              <p className="mt-2.5 text-xs text-[#6b6b70] dark:text-[#737373]">{b.note}</p>
            </Card>
          ))}
        </div>
      )}

      {/* Create poll modal */}
      <Modal
        open={pollModalOpen}
        title="Создать опрос группы"
        onClose={() => setPollModalOpen(false)}
      >
        <form onSubmit={handleCreatePoll} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Вопрос
            </label>
            <input
              type="text"
              required
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Во сколько перенесём пару?"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Пояснение (необязательно)
            </label>
            <input
              type="text"
              value={pollDesc}
              onChange={(e) => setPollDesc(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Варианты ответа (минимум 2)
            </label>
            {pollOptions.map((opt, idx) => (
              <input
                key={idx}
                type="text"
                value={opt}
                onChange={(e) =>
                  setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                }
                placeholder={`Вариант ${idx + 1}`}
                className={inputClass}
              />
            ))}
            <button
              type="button"
              onClick={() => setPollOptions((prev) => [...prev, ''])}
              className="text-xs font-semibold text-[#2563eb] hover:underline cursor-pointer dark:text-[#60a5fa]"
            >
              + Добавить вариант
            </button>
          </div>
          <div className="space-y-2 border-t border-[#171717]/8 pt-3 text-xs text-[#525252] dark:border-[#ededed]/8 dark:text-[#a1a1a6]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pollAllowMultiple}
                onChange={(e) => setPollAllowMultiple(e.target.checked)}
                className="h-4 w-4 accent-[#2563eb]"
              />
              Разрешить выбор нескольких вариантов
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pollAnonymous}
                onChange={(e) => setPollAnonymous(e.target.checked)}
                className="h-4 w-4 accent-[#2563eb]"
              />
              Анонимное голосование (список голосов скрыт)
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPollModalOpen(false)}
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

      {/* Create announcement modal */}
      <Modal
        open={annModalOpen}
        title="Новое объявление"
        onClose={() => setAnnModalOpen(false)}
      >
        <form onSubmit={handleCreateAnn} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Тип
            </label>
            <select
              value={annKind}
              onChange={(e) => setAnnKind(e.target.value as 'info' | 'replacement' | 'urgent')}
              className={inputClass}
            >
              <option value="info">Обычное объявление</option>
              <option value="replacement">Замена / перенос пары</option>
              <option value="urgent">Срочное</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Заголовок
            </label>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
              Текст
            </label>
            <textarea
              required
              rows={3}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAnnModalOpen(false)} className={btnSecondary}>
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
