import React, { useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Database,
  Download,
  LogOut,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { ROLE_META } from '../config/groups';
import { useApp } from '../context/AppContext';
import { SUPABASE_URL } from '../lib/supabase';
import { IS_YANDEX_BACKEND, YANDEX_API_URL } from '../lib/ycApi';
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
    addGroup,
    updateSemesterLabel,
    setParityReferenceDate,
    updateTelegramConfig,
    exportData,
    refreshData,
    logout,
    canInstallPwa,
    isPwaInstalled,
    promptInstallPwa,
  } = useApp();

  const [nameInput, setNameInput] = useState(currentUser?.name ?? '');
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
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                <Crown className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Управление ролями группы {data.groupId}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Выдавайте роли «Староста» и «Зам. старосты» зарегистрированным участникам
                </p>
              </div>
            </div>
            <Badge className={ROLE_META.admin.badgeClass}>
              Участников: {data.students.length}
            </Badge>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white ${
                        member.avatarColor || 'bg-indigo-600'
                      }`}
                    >
                      {getInitials(member.fullName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {member.fullName}
                        </span>
                        {isSelf && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300">
                            Вы
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {member.email || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <Badge className={meta.badgeClass}>{meta.label}</Badge>
                    <select
                      aria-label={`Роль для ${member.fullName}`}
                      value={member.role}
                      onChange={(e) => void updateMemberRole(member.id, e.target.value as UserRole)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value="student">Студент</option>
                      <option value="deputy">Зам. старосты</option>
                      <option value="starosta">Староста</option>
                      <option value="admin">Администратор</option>
                    </select>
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
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Мой профиль</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Группа: <span className="font-mono font-semibold">{currentUser?.groupId}</span> ·{' '}
                  {currentUser?.email}
                </p>
              </div>
            </div>
            <Badge className={roleMeta.badgeClass}>{roleMeta.label}</Badge>
          </div>

          <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Группы и семестр
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Доступно групп для регистрации: {groups.length}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {groups.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 dark:border-indigo-900/60 dark:bg-indigo-950/35"
              >
                <div>
                  <div className="font-mono text-sm font-bold text-indigo-800 dark:text-indigo-200">
                    {g.name}
                  </div>
                  {g.subtitle && (
                    <div className="text-[11px] text-indigo-600/80 dark:text-indigo-300/80">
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
              className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800"
            >
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
            <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Приложение (PWA) и копия данных
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Работает в Яндекс Браузере и на телефоне без внешних шрифтов
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Telegram-бот (настройки)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Сохраняется в базе данных группы для будущего подключения уведомлений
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

          <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgRep}
                onChange={(e) => setTgRep(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 accent-indigo-600"
              />
              Уведомлять о заменах расписания
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgHw}
                onChange={(e) => setTgHw(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 accent-indigo-600"
              />
              Напоминать о дедлайнах домашки
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgPolls}
                onChange={(e) => setTgPolls(e.target.checked)}
                disabled={!canManage}
                className="h-4 w-4 accent-indigo-600"
              />
              Отправлять новые опросы группы
            </label>
          </div>

          {canManage && (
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
          )}
        </Card>
      </div>

      {/* Backend Live Status */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {IS_YANDEX_BACKEND
                  ? 'База данных Yandex Cloud (YDB Serverless)'
                  : 'Облачная база данных Supabase'}
              </h2>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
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

        <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {IS_YANDEX_BACKEND
            ? 'Портал полностью работает на серверах Yandex Cloud в РФ (Cloud Functions + YDB Serverless + Object Storage) — 100% доступно в Яндекс Браузере без VPN и укладывается в бесплатный Free Tier.'
            : 'Все шрифты (Inter, JetBrains Mono) встроены прямо в сборку без Google Fonts. Для полного переезда на российские серверы Yandex Cloud без VPN запустите скрипт yandex-cloud/deploy.ps1 (инструкция в yandex-cloud/DEPLOY.md).'}
        </p>
      </Card>
    </div>
  );
}
