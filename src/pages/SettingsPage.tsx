import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Crown,
  Database,
  Download,
  ExternalLink,
  LogOut,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ATTENDANCE_META, CONTROL_TYPE_LABELS, ROLE_META, SUBJECT_COLORS } from '../config/groups';
import { useApp } from '../context/AppContext';
import { getExistingPushSubscription, isPushSupported } from '../lib/push';
import { SUPABASE_URL } from '../lib/supabase';
import { isInsideTelegram } from '../lib/telegram';
import { IS_YANDEX_BACKEND, YANDEX_API_URL, ycGet } from '../lib/ycApi';
import { calcAverage, getInitials } from '../lib/utils';
import { AttendanceStatus, Subject, UserRole } from '../types';
import {
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Card,
  inputClass,
  Modal,
  SectionHeader,
} from '../components/ui';

export function SettingsPage() {
  const {
    currentUser,
    groups,
    data,
    dataLoading,
    isAdmin,
    canManage,
    updateProfileName,
    updateProfileSubgroup,
    linkTelegram,
    unlinkTelegram,
    semesters,
    activeSemesterId,
    viewedSemesterId,
    createSemester,
    setActiveSemester,
    updateMemberRole,
    updateMemberName,
    deleteMember,
    addGroup,
    addSubject,
    updateSubject,
    deleteSubject,
    updateSemesterLabel,
    setParityReferenceDate,
    updateTelegramConfig,
    sendTelegramTest,
    sendTelegramDigest,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPush,
    exportData,
    notify,
    refreshData,
    logout,
    canInstallPwa,
    isPwaInstalled,
    promptInstallPwa,
  } = useApp();

  const [nameInput, setNameInput] = useState(currentUser?.name ?? '');
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingMemberName, setEditingMemberName] = useState('');
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [tgConfigured, setTgConfigured] = useState<boolean | null>(
    data.telegramConfigured ?? null
  );
  const [tgTesting, setTgTesting] = useState(false);
  const [tgDigestSending, setTgDigestSending] = useState(false);
  const [newSemLabel, setNewSemLabel] = useState('');
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const inTelegram = isInsideTelegram();
  const pushSupported = isPushSupported();

  useEffect(() => {
    void getExistingPushSubscription().then((sub) => setPushSubscribed(Boolean(sub)));
  }, []);

  const handleExportCuratorReport = () => {
    const semGrades = data.grades.filter((g) => (g.semesterId || '2026-fall') === viewedSemesterId);
    const semSessions = data.attendanceSessions.filter(
      (s) => (s.semesterId || '2026-fall') === viewedSemesterId
    );
    const header = [
      '№',
      'ФИО',
      'Подгруппа',
      'Ср. балл',
      'Оценок',
      ...data.subjects.map((s) => `${s.shortName} (ср.)`),
      'Уваж (ч)',
      'Неув (ч)',
      'Всего пропущено (ч)',
      'Явка (%)',
    ];
    const lines = [header];
    data.students.forEach((stu, idx) => {
      const stuGrades = semGrades.filter((g) => g.studentId === stu.id);
      const overall = calcAverage(stuGrades);
      let exc = 0;
      let unexc = 0;
      let present = 0;
      for (const ses of semSessions) {
        const st: AttendanceStatus = data.attendanceRecords[`${ses.id}::${stu.id}`] ?? 'P';
        const meta = ATTENDANCE_META[st] ?? ATTENDANCE_META.P;
        if (meta.category === 'present') present += 1;
        else if (meta.category === 'excused') exc += meta.hours;
        else unexc += meta.hours;
      }
      const pct = semSessions.length > 0 ? Math.round((present / semSessions.length) * 100) : 100;
      lines.push([
        `${idx + 1}.`,
        stu.fullName,
        String(stu.subgroup),
        overall !== null ? overall.toFixed(2).replace('.', ',') : '',
        String(stuGrades.length),
        ...data.subjects.map((sub) => {
          const avg = calcAverage(stuGrades.filter((g) => g.subjectId === sub.id));
          return avg !== null ? avg.toFixed(2).replace('.', ',') : '';
        }),
        String(exc),
        String(unexc),
        String(exc + unexc),
        `${pct}%`,
      ]);
    });
    const csv =
      '\uFEFF' +
      lines.map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `curator-report-${data.groupId.replace(/[^a-zA-Z0-9_-]/g, '-')}-${viewedSemesterId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('Сводный отчёт для куратора (CSV) скачан');
  };

  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [editSubShort, setEditSubShort] = useState('');
  const [editSubTeacher, setEditSubTeacher] = useState('');
  const [editSubControl, setEditSubControl] = useState<Subject['controlType']>('diff_credit');
  const [newSubName, setNewSubName] = useState('');
  const [newSubShort, setNewSubShort] = useState('');
  const [newSubTeacher, setNewSubTeacher] = useState('');
  const [newSubControl, setNewSubControl] = useState<Subject['controlType']>('diff_credit');

  const startEditSubject = (sub: Subject) => {
    setEditingSubId(sub.id);
    setEditSubName(sub.name);
    setEditSubShort(sub.shortName);
    setEditSubTeacher(sub.teacher);
    setEditSubControl(sub.controlType);
  };

  const saveEditSubject = async (sub: Subject) => {
    const cleanName = editSubName.trim();
    if (cleanName.length < 2) return;
    await updateSubject({
      ...sub,
      name: cleanName,
      shortName: editSubShort.trim() || cleanName.slice(0, 12),
      teacher: editSubTeacher.trim() || 'Преподаватель',
      controlType: editSubControl,
    });
    setEditingSubId(null);
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSubName.trim();
    if (cleanName.length < 2) return;
    await addSubject({
      name: cleanName,
      shortName: newSubShort.trim() || cleanName.slice(0, 12),
      teacher: newSubTeacher.trim() || 'Преподаватель',
      color: 'indigo',
      controlType: newSubControl,
      hoursTotal: 72,
    });
    setNewSubName('');
    setNewSubShort('');
    setNewSubTeacher('');
    setNewSubControl('diff_credit');
  };

  useEffect(() => {
    if (!IS_YANDEX_BACKEND) return;
    void ycGet<{ smtpConfigured: boolean; telegramConfigured?: boolean }>('health', false).then(
      (res) => {
        if (res.ok && res.data) {
          setSmtpConfigured(Boolean(res.data.smtpConfigured));
          if (res.data.telegramConfigured !== undefined) {
            setTgConfigured(Boolean(res.data.telegramConfigured));
          }
        }
      }
    );
  }, []);

  const startEditName = (id: string, currentName: string) => {
    setEditingMemberId(id);
    setEditingMemberName(currentName);
  };

  const saveEditName = async (id: string) => {
    const trimmed = editingMemberName.trim();
    if (trimmed.length < 2) return;
    await updateMemberName(id, trimmed);
    setEditingMemberId(null);
    setEditingMemberName('');
  };
  const [semesterInput, setSemesterInput] = useState(data.semesterLabel);
  const [parityDate, setParityDate] = useState(data.parityReferenceDate);
  const [newGroupId, setNewGroupId] = useState('');
  const [newGroupSub, setNewGroupSub] = useState('');
  const [groupErr, setGroupErr] = useState<string | null>(null);

  const [tgBot, setTgBot] = useState(data.telegramConfig.botUsername);
  const [tgChat, setTgChat] = useState(data.telegramConfig.chatId);
  const [tgRep, setTgRep] = useState(data.telegramConfig.notifyReplacements);
  const [tgHw, setTgHw] = useState(data.telegramConfig.notifyHomework);
  const [tgPolls, setTgPolls] = useState(data.telegramConfig.notifyPolls);
  const [tgDigest, setTgDigest] = useState(Boolean(data.telegramConfig.notifyMorningDigest));

  const roleMeta = currentUser ? ROLE_META[currentUser.role] : ROLE_META.student;

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupErr(null);
    const res = await addGroup(newGroupId, newGroupSub);
    if (!res.ok) setGroupErr(res.error ?? 'Ошибка');
    else {
      setNewGroupId('');
      setNewGroupSub('');
    }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Настройки и управление"
        subtitle="Профиль, выдача ролей, учебные группы, резервные копии и статус базы данных"
        actions={
          <button
            type="button"
            onClick={() => void refreshData()}
            className={btnSecondary}
          >
            <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin' : ''}`} />
            Обновить из БД
          </button>
        }
      />

      {/* ADMIN ONLY: ROLE MANAGEMENT */}
      {isAdmin && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#171717]/8 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#a1a1a6]">
                <Crown className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                  Управление ролями группы {data.groupId}
                </h2>
                <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
                  Выдавайте роли «Староста» и «Зам. старосты» зарегистрированным участникам
                </p>
              </div>
            </div>
            <Badge className={ROLE_META.admin.badgeClass}>
              Участников: {data.students.length}
            </Badge>
          </div>

          <div className="divide-y divide-[#171717]/8 dark:divide-[#ededed]/8">
            {data.students.map((member) => {
              const meta = ROLE_META[member.role];
              const isSelf = member.id === currentUser?.id;
              return (
                <div
                  key={member.id}
                  className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#171717]/10 bg-[#f4f4f5] font-mono text-xs font-medium text-[#171717] dark:border-[#ededed]/10 dark:bg-[#232325] dark:text-[#ededed]"
                    >
                      {getInitials(member.fullName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        {editingMemberId === member.id ? (
                          <div className="flex w-full items-center gap-1.5 sm:w-auto">
                            <input
                              type="text"
                              value={editingMemberName}
                              onChange={(e) => setEditingMemberName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void saveEditName(member.id);
                                if (e.key === 'Escape') setEditingMemberId(null);
                              }}
                              autoFocus
                              className="h-8 min-w-0 flex-1 rounded-md border border-[#2563eb]/50 bg-white px-2 text-xs text-[#171717] outline-none sm:h-7 sm:w-48 sm:flex-none dark:bg-[#141415] dark:text-[#ededed]"
                            />
                            <button
                              type="button"
                              onClick={() => void saveEditName(member.id)}
                              aria-label="Сохранить имя"
                              className="flex h-7 w-7 items-center justify-center rounded-md bg-[#2563eb] text-white transition-colors hover:bg-[#1d4ed8] cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMemberId(null)}
                              aria-label="Отмена"
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-[#171717]/12 text-[#6b6b70] transition-colors hover:bg-[#f4f4f5] cursor-pointer dark:border-[#ededed]/12 dark:hover:bg-[#232325]"
                            >
                              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="truncate text-sm font-medium text-[#171717] dark:text-[#ededed]">
                              {member.fullName}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditName(member.id, member.fullName)}
                              aria-label={`Изменить имя для ${member.fullName}`}
                              title="Изменить имя"
                              className="rounded p-1 text-[#737373] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717] cursor-pointer dark:hover:bg-[#232325] dark:hover:text-[#ededed]"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                            </button>
                            {isSelf && (
                              <span className="rounded bg-[#2563eb]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#1d4ed8] dark:bg-[#60a5fa]/15 dark:text-[#93c5fd]">
                                Вы
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <div className="truncate font-mono text-[11px] text-[#6b6b70] dark:text-[#737373]">
                        {member.email ? member.email : 'Из списка группы (не зарегистрирован)'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:self-center">
                    <Badge className={meta.badgeClass}>{meta.label}</Badge>
                    <select
                      aria-label={`Роль для ${member.fullName}`}
                      value={member.role}
                      onChange={(e) => void updateMemberRole(member.id, e.target.value as UserRole)}
                      className="min-w-[136px] flex-1 rounded-xl border border-[#171717]/10 bg-white px-3 py-1.5 text-xs font-semibold text-[#525252] outline-none focus:border-[#2563eb]/50 focus:ring-2 focus:ring-[#2563eb]/20 sm:w-36 sm:flex-none dark:border-[#ededed]/12 dark:bg-[#141415] dark:text-[#ededed]"
                    >
                      <option value="student">Студент</option>
                      <option value="deputy">Зам. старосты</option>
                      <option value="starosta">Староста</option>
                      <option value="admin">Администратор</option>
                    </select>
                    {IS_YANDEX_BACKEND &&
                      (!isSelf ? (
                        <button
                          type="button"
                          onClick={() => {
                            const label = member.email
                              ? `${member.fullName} (${member.email})`
                              : member.fullName;
                            if (window.confirm(`Удалить «${label}» из группы?`)) {
                              void deleteMember(member.id);
                            }
                          }}
                          title="Удалить из группы"
                          aria-label={`Удалить ${member.fullName}`}
                          className="rounded-lg p-1.5 text-[#737373] transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      ) : (
                        <span className="h-7 w-7 shrink-0" aria-hidden="true" />
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Profile */}
        <Card className="min-w-0 space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563eb]/8 text-[#2563eb] dark:bg-[#60a5fa]/12 dark:text-[#60a5fa]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">Мой профиль</h2>
                <p className="break-all text-xs text-[#6b6b70] dark:text-[#737373]">
                  Группа: <span className="font-mono font-semibold">{currentUser?.groupId}</span> ·{' '}
                  {currentUser?.email}
                </p>
              </div>
            </div>
            <Badge className={roleMeta.badgeClass}>{roleMeta.label}</Badge>
          </div>

          <p className="rounded-xl bg-[#f4f4f5] px-3.5 py-2.5 text-xs text-[#525252] dark:bg-[#232325] dark:text-[#a1a1a6]">
            {roleMeta.description}
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className={inputClass}
              placeholder="Имя и фамилия"
            />
            <button
              type="button"
              onClick={() => void updateProfileName(nameInput)}
              className={btnSecondary}
            >
              Сохранить
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/8 bg-[#fafafa] px-3.5 py-2.5 dark:border-[#ededed]/8 dark:bg-[#141415]">
            <span className="text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
              Моя подгруппа (по умолчанию в расписании)
            </span>
            <div className="inline-flex rounded-lg border border-[#171717]/10 bg-white p-0.5 dark:border-[#ededed]/10 dark:bg-[#19191b]">
              {([1, 2] as const).map((sg) => (
                <button
                  key={sg}
                  type="button"
                  onClick={() => void updateProfileSubgroup(sg)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    currentUser?.subgroup === sg
                      ? 'bg-[#2563eb] text-white'
                      : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
                  }`}
                >
                  {sg} п/г
                </button>
              ))}
            </div>
          </div>

          {IS_YANDEX_BACKEND && (inTelegram || currentUser?.telegramLinked) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/8 bg-[#fafafa] px-3.5 py-2.5 dark:border-[#ededed]/8 dark:bg-[#141415]">
              <span className="text-xs text-[#525252] dark:text-[#a1a1a6]">
                {currentUser?.telegramLinked
                  ? `Telegram привязан${currentUser.telegramUsername ? ` (@${currentUser.telegramUsername})` : ''}`
                  : 'Вход без пароля через Telegram'}
              </span>
              {currentUser?.telegramLinked ? (
                <button type="button" onClick={() => void unlinkTelegram()} className={btnSecondary}>
                  Отвязать
                </button>
              ) : (
                <button type="button" onClick={() => void linkTelegram()} className={btnPrimary}>
                  Привязать Telegram
                </button>
              )}
            </div>
          )}

          <button type="button" onClick={() => void logout()} className={`${btnDanger} w-full`}>
            <LogOut className="h-4 w-4" />
            Выйти из аккаунта
          </button>
        </Card>

        {/* Groups & Semester */}
        <Card className="min-w-0 space-y-4 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#171717]/8 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#a1a1a6]">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                Группы и семестр
              </h2>
              <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
                Доступно групп для регистрации: {groups.length}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {groups.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between rounded-xl border border-[#2563eb]/20 bg-[#2563eb]/6 px-3.5 py-2.5 dark:border-[#60a5fa]/25 dark:bg-[#60a5fa]/8"
              >
                <div>
                  <div className="font-mono text-sm font-medium text-[#1d4ed8] dark:text-[#93c5fd]">
                    {g.name}
                  </div>
                  {g.subtitle && (
                    <div className="text-[11px] text-[#2563eb]/80 dark:text-[#a1a1a6]">
                      {g.subtitle}
                    </div>
                  )}
                </div>
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Активна
                </Badge>
              </div>
            ))}
          </div>

          {isAdmin && (
            <form
              onSubmit={(e) => void handleAddGroup(e)}
              className="space-y-2 border-t border-[#171717]/8 pt-3 dark:border-[#ededed]/8"
            >
              <label className="block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                Добавить новую группу
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={newGroupId}
                  onChange={(e) => setNewGroupId(e.target.value)}
                  placeholder="Номер (напр. 24290907/1092)"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={newGroupSub}
                  onChange={(e) => setNewGroupSub(e.target.value)}
                  placeholder="Описание (необязательно)"
                  className={inputClass}
                />
              </div>
              {groupErr && <p className="text-xs text-rose-600 dark:text-rose-400">{groupErr}</p>}
              <button type="submit" className={btnSecondary}>
                <Plus className="h-4 w-4" />
                Добавить группу
              </button>
            </form>
          )}

          {canManage && (
            <div className="space-y-3 border-t border-[#171717]/8 pt-3 dark:border-[#ededed]/8">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                  Семестры и архив (переключение не удаляет оценки)
                </label>
                <div className="space-y-1.5">
                  {semesters.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#171717]/8 bg-[#fafafa] px-3 py-2 text-xs dark:border-[#ededed]/8 dark:bg-[#141415]"
                    >
                      <span className="font-medium text-[#171717] dark:text-[#ededed]">
                        {s.label}
                      </span>
                      {s.id === activeSemesterId ? (
                        <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                          Текущий
                        </Badge>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void setActiveSemester(s.id)}
                          className="font-medium text-[#2563eb] hover:underline cursor-pointer dark:text-[#60a5fa]"
                        >
                          Сделать текущим
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newSemLabel}
                    onChange={(e) => setNewSemLabel(e.target.value)}
                    placeholder="Новый семестр (напр. VII семестр · Осень 2027)"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newSemLabel.trim().length < 2) return;
                      void createSemester(newSemLabel.trim(), true).then(() => setNewSemLabel(''));
                    }}
                    className={btnSecondary}
                  >
                    <Plus className="h-4 w-4" />
                    Создать
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                  Название семестра
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={semesterInput}
                    onChange={(e) => setSemesterInput(e.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => void updateSemesterLabel(semesterInput)}
                    className={btnSecondary}
                  >
                    Ок
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                  Понедельник первой (нечётной) недели
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="date"
                    value={parityDate}
                    onChange={(e) => setParityDate(e.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => void setParityReferenceDate(parityDate)}
                    className={btnSecondary}
                  >
                    Ок
                  </button>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* PWA & Backup */}
        <Card className="min-w-0 space-y-4 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#171717]/8 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#a1a1a6]">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                Приложение (PWA) и копия данных
              </h2>
              <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
                Работает в Яндекс Браузере и на телефоне без внешних шрифтов
              </p>
            </div>
          </div>

          <div className="flex flex-col items-stretch gap-3 rounded-xl bg-[#f4f4f5] px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:bg-[#232325]">
            <span className="text-xs font-medium text-[#525252] dark:text-[#ededed]">
              {isPwaInstalled
                ? 'Портал уже установлен как приложение'
                : canInstallPwa
                  ? 'Можно установить прямо сейчас'
                  : 'Бесплатно на iPhone (PWA) и Android (PWA или APK)'}
            </span>
            <div className="flex flex-wrap gap-2">
              {isPwaInstalled ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
              ) : canInstallPwa ? (
                <button type="button" onClick={() => void promptInstallPwa()} className={btnPrimary}>
                  <Download className="h-4 w-4" />
                  Установить
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setInstallModalOpen(true)}
                className={btnSecondary}
              >
                <Smartphone className="h-4 w-4" />
                iPhone / Android
              </button>
            </div>
          </div>

          {IS_YANDEX_BACKEND && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-[#171717]/8 bg-[#fafafa] px-4 py-3 dark:border-[#ededed]/8 dark:bg-[#141415]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#171717] dark:text-[#ededed]">
                  <Bell className="h-4 w-4 text-[#2563eb] dark:text-[#60a5fa]" strokeWidth={1.5} />
                  Push-уведомления (оценки, пропуски, замены, ДЗ)
                </div>
                <Badge
                  className={
                    pushSubscribed
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-[#171717]/10 bg-white text-[#6b6b70] dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#85858b]'
                  }
                >
                  {pushSubscribed ? 'Включены' : 'Выключены'}
                </Badge>
              </div>
              {!pushSupported ? (
                <p className="text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                  На iPhone сначала добавьте портал на экран «Домой» через Safari (iOS 16.4+), затем включите уведомления здесь.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {pushSubscribed ? (
                    <>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => {
                          setPushBusy(true);
                          void sendTestPush().finally(() => setPushBusy(false));
                        }}
                        className={btnSecondary}
                      >
                        Тест уведомления
                      </button>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => {
                          setPushBusy(true);
                          void disablePushNotifications()
                            .then(() => setPushSubscribed(false))
                            .finally(() => setPushBusy(false));
                        }}
                        className={btnDanger}
                      >
                        Отключить
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={pushBusy || !data.pushConfigured}
                      onClick={() => {
                        setPushBusy(true);
                        void enablePushNotifications()
                          .then((res) => {
                            if (res.ok) setPushSubscribed(true);
                          })
                          .finally(() => setPushBusy(false));
                      }}
                      className={btnPrimary}
                    >
                      <Bell className="h-4 w-4" strokeWidth={1.5} />
                      {data.pushConfigured ? 'Включить уведомления' : 'Не настроено на сервере'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportData} className={btnSecondary}>
              <Download className="h-4 w-4" />
              Скачать резервную копию (JSON)
            </button>
            {canManage && (
              <button type="button" onClick={handleExportCuratorReport} className={btnSecondary}>
                <Download className="h-4 w-4" />
                Отчёт для куратора (CSV)
              </button>
            )}
          </div>
        </Card>

        {/* Telegram Bot template */}
        <Card className="min-w-0 space-y-4 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#171717]/8 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#a1a1a6]">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                Telegram-бот
              </h2>
              <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
                {tgConfigured === true
                  ? 'Токен бота подключён — уведомления отправляются автоматически'
                  : 'Укажите Chat ID и подключите токен скриптом yandex-cloud\\configure-telegram.ps1'}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={tgBot}
              onChange={(e) => setTgBot(e.target.value)}
              placeholder="@group1091_bot"
              className={inputClass}
              disabled={!canManage}
            />
            <input
              type="text"
              value={tgChat}
              onChange={(e) => setTgChat(e.target.value)}
              placeholder="Chat ID (например -100...)"
              className={inputClass}
              disabled={!canManage}
            />
          </div>

          <div className="space-y-2 text-xs text-[#525252] dark:text-[#a1a1a6]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgRep}
                onChange={(e) => setTgRep(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 accent-[#2563eb]"
              />
              Уведомлять о заменах расписания
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgHw}
                onChange={(e) => setTgHw(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 accent-[#2563eb]"
              />
              Напоминать о дедлайнах домашки
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgPolls}
                onChange={(e) => setTgPolls(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 accent-[#2563eb]"
              />
              Отправлять новые опросы группы
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgDigest}
                onChange={(e) => setTgDigest(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 accent-[#2563eb]"
              />
              Утренняя сводка в 08:00 МСК (при настроенном YC-триггере)
            </label>
          </div>

          {canManage && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void updateTelegramConfig({
                    botUsername: tgBot.trim(),
                    chatId: tgChat.trim(),
                    notifyReplacements: tgRep,
                    notifyHomework: tgHw,
                    notifyPolls: tgPolls,
                    notifyMorningDigest: tgDigest,
                  })
                }
                className={btnSecondary}
              >
                Сохранить настройки
              </button>
              {IS_YANDEX_BACKEND && (
                <>
                  <button
                    type="button"
                    disabled={tgTesting || !tgChat.trim()}
                    onClick={() => {
                      setTgTesting(true);
                      void sendTelegramTest(tgChat.trim()).finally(() => setTgTesting(false));
                    }}
                    className={btnSecondary}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {tgTesting ? 'Отправка...' : 'Отправить тест'}
                  </button>
                  <button
                    type="button"
                    disabled={tgDigestSending || !tgChat.trim()}
                    onClick={() => {
                      setTgDigestSending(true);
                      void sendTelegramDigest(tgChat.trim()).finally(() => setTgDigestSending(false));
                    }}
                    className={btnSecondary}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {tgDigestSending ? 'Отправка...' : 'Сводка сейчас'}
                  </button>
                </>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* MANAGER/ADMIN: SUBJECTS MANAGEMENT */}
      {canManage && IS_YANDEX_BACKEND && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#171717]/8 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#a1a1a6]">
                <BookOpen className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <div>
                <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                  Предметы группы
                </h2>
                <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
                  Полное и краткое название (краткое отображается в шапке таблицы посещаемости)
                </p>
              </div>
            </div>
            <Badge className="border-[#171717]/10 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/10 dark:bg-[#232325] dark:text-[#a1a1a6]">
              Всего: {data.subjects.length}
            </Badge>
          </div>

          <div className="divide-y divide-[#171717]/8 dark:divide-[#ededed]/8">
            {data.subjects.map((sub) => {
              const pal = SUBJECT_COLORS[sub.color] ?? SUBJECT_COLORS.indigo;
              const isEditing = editingSubId === sub.id;
              return (
                <div
                  key={sub.id}
                  className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  {isEditing ? (
                    <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
                      <input
                        type="text"
                        value={editSubName}
                        onChange={(e) => setEditSubName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void saveEditSubject(sub);
                          if (e.key === 'Escape') setEditingSubId(null);
                        }}
                        placeholder="Полное название"
                        autoFocus
                        className={`${inputClass} sm:col-span-2 lg:col-span-5`}
                      />
                      <input
                        type="text"
                        value={editSubShort}
                        onChange={(e) => setEditSubShort(e.target.value)}
                        placeholder="Кратко (напр. РПМ)"
                        className={`${inputClass} font-mono lg:col-span-2`}
                      />
                      <input
                        type="text"
                        value={editSubTeacher}
                        onChange={(e) => setEditSubTeacher(e.target.value)}
                        placeholder="Преподаватель"
                        className={`${inputClass} lg:col-span-2`}
                      />
                      <select
                        value={editSubControl}
                        onChange={(e) => setEditSubControl(e.target.value as Subject['controlType'])}
                        className={`${inputClass} lg:col-span-2`}
                      >
                        <option value="exam">Экзамен</option>
                        <option value="diff_credit">Диф. зачёт</option>
                        <option value="credit">Зачёт</option>
                      </select>
                      <div className="flex items-center justify-end gap-1 lg:col-span-1">
                        <button
                          type="button"
                          onClick={() => void saveEditSubject(sub)}
                          aria-label="Сохранить предмет"
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563eb] text-white hover:bg-[#1d4ed8] cursor-pointer"
                        >
                          <Check className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSubId(null)}
                          aria-label="Отмена"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#171717]/12 text-[#6b6b70] hover:bg-[#f4f4f5] cursor-pointer dark:border-[#ededed]/12 dark:hover:bg-[#232325]"
                        >
                          <X className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${pal.dot}`} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium text-[#171717] dark:text-[#ededed]">
                              {sub.name}
                            </span>
                            <span className="rounded bg-[#f4f4f5] px-1.5 py-0.5 font-mono text-[11px] text-[#525252] dark:bg-[#232325] dark:text-[#a1a1a6]">
                              {sub.shortName}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                            {sub.teacher} · {CONTROL_TYPE_LABELS[sub.controlType]}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => startEditSubject(sub)}
                          aria-label={`Изменить ${sub.name}`}
                          title="Изменить предмет"
                          className="rounded-lg p-1.5 text-[#737373] transition-colors hover:bg-[#f4f4f5] hover:text-[#171717] cursor-pointer dark:hover:bg-[#232325] dark:hover:text-[#ededed]"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Удалить предмет «${sub.name}»?`)) {
                              void deleteSubject(sub.id);
                            }
                          }}
                          aria-label={`Удалить ${sub.name}`}
                          title="Удалить предмет"
                          className="rounded-lg p-1.5 text-[#737373] transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => void handleAddSubject(e)}
            className="mt-4 grid grid-cols-1 gap-2 border-t border-[#171717]/8 pt-4 sm:grid-cols-2 lg:grid-cols-12 dark:border-[#ededed]/8"
          >
            <input
              type="text"
              required
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Новый предмет (полное название)"
              className={`${inputClass} sm:col-span-2 lg:col-span-4`}
            />
            <input
              type="text"
              value={newSubShort}
              onChange={(e) => setNewSubShort(e.target.value)}
              placeholder="Кратко (напр. ОАиП)"
              className={`${inputClass} font-mono lg:col-span-2`}
            />
            <input
              type="text"
              value={newSubTeacher}
              onChange={(e) => setNewSubTeacher(e.target.value)}
              placeholder="Преподаватель"
              className={`${inputClass} lg:col-span-2`}
            />
            <select
              value={newSubControl}
              onChange={(e) => setNewSubControl(e.target.value as Subject['controlType'])}
              className={`${inputClass} lg:col-span-2`}
            >
              <option value="exam">Экзамен</option>
              <option value="diff_credit">Диф. зачёт</option>
              <option value="credit">Зачёт</option>
            </select>
            <button type="submit" className={`${btnSecondary} lg:col-span-2`}>
              <Plus className="h-4 w-4" />
              Добавить
            </button>
          </form>
        </Card>
      )}

      {/* Backend Live Status */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#171717]/8 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#a1a1a6]">
              <Database className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                {IS_YANDEX_BACKEND
                  ? 'База данных Yandex Cloud (YDB Serverless)'
                  : 'Облачная база данных Supabase'}
              </h2>
              <p className="break-all font-mono text-[11px] text-[#6b6b70] dark:text-[#737373]">
                {IS_YANDEX_BACKEND
                  ? `${YANDEX_API_URL} · ru-central1`
                  : `${SUPABASE_URL} · eu-central-1`}
              </p>
            </div>
          </div>
          <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Подключено
          </Badge>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#525252] dark:text-[#a1a1a6]">
          {IS_YANDEX_BACKEND
            ? 'Портал полностью работает на серверах Yandex Cloud в РФ (Cloud Functions + YDB Serverless + Object Storage) — 100% доступно в Яндекс Браузере без VPN и укладывается в бесплатный Free Tier.'
            : 'Все шрифты (Inter, JetBrains Mono) встроены прямо в сборку без Google Fonts. Для полного переезда на российские серверы Yandex Cloud без VPN запустите скрипт yandex-cloud/deploy.ps1 (инструкция в yandex-cloud/DEPLOY.md).'}
        </p>
        {IS_YANDEX_BACKEND && isAdmin && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#171717]/8 bg-[#f4f4f5]/70 px-3.5 py-2.5 text-xs dark:border-[#ededed]/8 dark:bg-[#141415]">
            <div className="flex items-center gap-2 text-[#525252] dark:text-[#a1a1a6]">
              <Mail className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>
                Подтверждение почты при регистрации (SMTP):{' '}
                {smtpConfigured === true ? (
                  <strong className="font-medium text-[#16a34a] dark:text-[#4cc38a]">
                    активно
                  </strong>
                ) : smtpConfigured === false ? (
                  <strong className="font-medium text-[#d97706] dark:text-[#e5a93c]">
                    не настроено — запустите yandex-cloud\configure-smtp.ps1
                  </strong>
                ) : (
                  <span>проверяется...</span>
                )}
              </span>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={installModalOpen}
        title="Установка на iPhone и Android"
        onClose={() => setInstallModalOpen(false)}
      >
        <div className="space-y-4 text-xs leading-relaxed text-[#525252] dark:text-[#a1a1a6]">
          <div className="rounded-xl border border-[#171717]/8 bg-[#fafafa] p-3.5 dark:border-[#ededed]/8 dark:bg-[#141415]">
            <div className="mb-1.5 text-sm font-medium text-[#171717] dark:text-[#ededed]">
              iPhone (iOS) — бесплатно, без App Store
            </div>
            <ol className="list-decimal space-y-1 pl-4">
              <li>Откройте портал в браузере <strong>Safari</strong>.</li>
              <li>Нажмите кнопку <strong>«Поделиться»</strong> (квадрат со стрелкой вверх).</li>
              <li>Выберите <strong>«На экран «Домой»»</strong> → <strong>«Добавить»</strong>.</li>
              <li>Откройте иконку с рабочего стола — на iOS 16.4+ сразу заработают и Push-уведомления.</li>
            </ol>
          </div>

          <div className="rounded-xl border border-[#171717]/8 bg-[#fafafa] p-3.5 dark:border-[#ededed]/8 dark:bg-[#141415]">
            <div className="mb-1.5 text-sm font-medium text-[#171717] dark:text-[#ededed]">
              Android — файл APK или быстрая установка PWA
            </div>
            <p className="mb-2.5">
              Можно поставить прямо из браузера (меню → «Установить приложение») либо скачать готовый файл <code>group-1091.apk</code> с GitHub Releases:
            </p>
            <a
              href="https://github.com/vovavhod-hue/group-1091/releases/latest/download/group-1091.apk"
              target="_blank"
              rel="noopener noreferrer"
              className={`${btnPrimary} w-full`}
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.5} />
              Скачать Android APK (group-1091.apk)
            </a>
          </div>
        </div>
      </Modal>
    </div>
  );
}
