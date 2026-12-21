import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  Database,
  Download,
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
import { ROLE_META } from '../config/groups';
import { useApp } from '../context/AppContext';
import { SUPABASE_URL } from '../lib/supabase';
import { IS_YANDEX_BACKEND, YANDEX_API_URL, ycGet } from '../lib/ycApi';
import { getInitials } from '../lib/utils';
import { UserRole } from '../types';
import {
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Card,
  inputClass,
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
    updateMemberRole,
    updateMemberName,
    deleteMember,
    addGroup,
    updateSemesterLabel,
    setParityReferenceDate,
    updateTelegramConfig,
    sendTelegramTest,
    exportData,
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
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#171717]/10 bg-[#f4f4f5] font-mono text-xs font-medium text-[#171717] dark:border-[#ededed]/10 dark:bg-[#232325] dark:text-[#ededed]"
                    >
                      {getInitials(member.fullName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {editingMemberId === member.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingMemberName}
                              onChange={(e) => setEditingMemberName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void saveEditName(member.id);
                                if (e.key === 'Escape') setEditingMemberId(null);
                              }}
                              autoFocus
                              className="h-7 w-48 rounded-md border border-[#2563eb]/50 bg-white px-2 text-xs text-[#171717] outline-none dark:bg-[#141415] dark:text-[#ededed]"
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

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <Badge className={meta.badgeClass}>{meta.label}</Badge>
                    <select
                      aria-label={`Роль для ${member.fullName}`}
                      value={member.role}
                      onChange={(e) => void updateMemberRole(member.id, e.target.value as UserRole)}
                      className="w-36 rounded-xl border border-[#171717]/10 bg-white px-3 py-1.5 text-xs font-semibold text-[#525252] outline-none focus:border-[#2563eb]/50 focus:ring-2 focus:ring-[#2563eb]/20 dark:border-[#ededed]/12 dark:bg-[#141415] dark:text-[#ededed]"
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
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563eb]/8 text-[#2563eb] dark:bg-[#60a5fa]/12 dark:text-[#60a5fa]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">Мой профиль</h2>
                <p className="text-xs text-[#6b6b70] dark:text-[#737373]">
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

          <div className="flex gap-2">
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

          <button type="button" onClick={() => void logout()} className={`${btnDanger} w-full`}>
            <LogOut className="h-4 w-4" />
            Выйти из аккаунта
          </button>
        </Card>

        {/* Groups & Semester */}
        <Card className="space-y-4 p-5">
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
                <label className="mb-1 block text-xs font-semibold text-[#525252] dark:text-[#a1a1a6]">
                  Название семестра
                </label>
                <div className="flex gap-2">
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
                <div className="flex gap-2">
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
        <Card className="space-y-4 p-5">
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

          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f4f4f5] px-4 py-3 dark:bg-[#232325]">
            <span className="text-xs font-medium text-[#525252] dark:text-[#ededed]">
              {isPwaInstalled
                ? 'Портал уже установлен как приложение'
                : canInstallPwa
                  ? 'Можно установить прямо сейчас'
                  : 'В меню Яндекс / Chrome / Safari нажмите «На экран Домой» или «Установить»'}
            </span>
            {isPwaInstalled ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
            ) : (
              <button type="button" onClick={() => void promptInstallPwa()} className={btnPrimary}>
                <Download className="h-4 w-4" />
                Установить
              </button>
            )}
          </div>

          <button type="button" onClick={exportData} className={btnSecondary}>
            <Download className="h-4 w-4" />
            Скачать резервную копию (JSON)
          </button>
        </Card>

        {/* Telegram Bot template */}
        <Card className="space-y-4 p-5">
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
                  })
                }
                className={btnSecondary}
              >
                Сохранить настройки
              </button>
              {IS_YANDEX_BACKEND && (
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
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Backend Live Status */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#171717]/8 bg-[#f4f4f5] text-[#525252] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#a1a1a6]">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                {IS_YANDEX_BACKEND
                  ? 'База данных Yandex Cloud (YDB Serverless)'
                  : 'Облачная база данных Supabase'}
              </h2>
              <p className="font-mono text-[11px] text-[#6b6b70] dark:text-[#737373]">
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
    </div>
  );
}
