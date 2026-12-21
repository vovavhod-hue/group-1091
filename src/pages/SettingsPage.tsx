import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  GraduationCap,
  LogOut,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  Upload,
  Users,
} from 'lucide-react';
import { AVAILABLE_GROUPS } from '../config/groups';
import { useApp } from '../context/AppContext';
import { SUPABASE_CONFIG_STATUS } from '../lib/supabase';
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
    data,
    isStarosta,
    switchDemoRole,
    updateProfileName,
    updateSemesterLabel,
    setParityReferenceDate,
    updateTelegramConfig,
    exportData,
    importDataJson,
    resetDemo,
    logout,
    canInstallPwa,
    isPwaInstalled,
    promptInstallPwa,
    notify,
  } = useApp();

  const fileRef = useRef<HTMLInputElement>(null);
  const [nameInput, setNameInput] = useState(currentUser?.name ?? '');
  const [semesterInput, setSemesterInput] = useState(data.semesterLabel);
  const [parityDate, setParityDate] = useState(data.parityReferenceDate);
  const [tgBot, setTgBot] = useState(data.telegramConfig.botUsername);
  const [tgChat, setTgChat] = useState(data.telegramConfig.chatId);
  const [tgRep, setTgRep] = useState(data.telegramConfig.notifyReplacements);
  const [tgHw, setTgHw] = useState(data.telegramConfig.notifyHomework);
  const [tgPolls, setTgPolls] = useState(data.telegramConfig.notifyPolls);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importDataJson(text);
    if (!res.ok) notify(res.error ?? 'Ошибка импорта', 'error');
    e.target.value = '';
  };

  return (
    <div className="animate-fade-in space-y-5">
      <SectionHeader
        title="Настройки и интеграции"
        subtitle="Профиль, роли, резервные копии, PWA, подключение Supabase и Telegram-бота"
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Profile & Demo Role */}
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Профиль и роль
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Группа: <span className="font-mono font-semibold">{currentUser?.groupId}</span> ·{' '}
                {currentUser?.email}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className={inputClass}
              placeholder="Ваше имя"
            />
            <button
              type="button"
              onClick={() => updateProfileName(nameInput)}
              className={btnSecondary}
            >
              Сохранить
            </button>
          </div>

          {!SUPABASE_CONFIG_STATUS.configured && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Переключатель роли (только для локального демо-режима)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => switchDemoRole('starosta')}
                  className={isStarosta ? btnPrimary : btnSecondary}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Староста
                </button>
                <button
                  type="button"
                  onClick={() => switchDemoRole('student')}
                  className={!isStarosta ? btnPrimary : btnSecondary}
                >
                  <GraduationCap className="h-4 w-4" />
                  Студент
                </button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Староста может редактировать расписание, выставлять оценки, отмечать посещаемость,
                публиковать замены и управлять очередью на лабы.
              </p>
            </div>
          )}

          <button type="button" onClick={logout} className={`${btnDanger} w-full`}>
            <LogOut className="h-4 w-4" />
            Выйти из аккаунта
          </button>
        </Card>

        {/* Groups & Academic settings */}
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
                Регистрация сейчас открыта для {AVAILABLE_GROUPS.length} группы
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {AVAILABLE_GROUPS.map((g) => (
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
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Чтобы добавить другие группы в выпадающий список, отредактируйте{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono dark:bg-slate-800">
                src/config/groups.ts
              </code>{' '}
              или таблицу <code className="rounded bg-slate-100 px-1 py-0.5 font-mono dark:bg-slate-800">public.groups</code> в Supabase.
            </p>
          </div>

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
                  onClick={() => updateSemesterLabel(semesterInput)}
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
                  onClick={() => setParityReferenceDate(parityDate)}
                  className={btnSecondary}
                >
                  Ок
                </button>
              </div>
            </div>
          </div>
        </Card>

        {/* PWA & Backup */}
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Приложение (PWA) и данные
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Оффлайн-кеш расписания и экспорт JSON
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {isPwaInstalled
                ? 'Портал уже установлен как приложение'
                : canInstallPwa
                  ? 'Можно установить прямо сейчас'
                  : 'Откройте в Chrome/Safari для установки на экран Домой'}
            </span>
            {isPwaInstalled ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            ) : (
              <button type="button" onClick={promptInstallPwa} className={btnPrimary}>
                <Download className="h-4 w-4" />
                Установить
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportData} className={btnSecondary}>
              <Download className="h-4 w-4" />
              Экспорт JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={btnSecondary}
            >
              <Upload className="h-4 w-4" />
              Импорт JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button type="button" onClick={resetDemo} className={btnDanger}>
              <RotateCcw className="h-4 w-4" />
              Сбросить демо
            </button>
          </div>
        </Card>

        {/* Telegram Bot placeholder */}
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Telegram-бот (заготовка)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Сохраните параметры для будущего подключения уведомлений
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
            />
            <input
              type="text"
              value={tgChat}
              onChange={(e) => setTgChat(e.target.value)}
              placeholder="Chat ID (например -100...)"
              className={inputClass}
            />
          </div>

          <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgRep}
                onChange={(e) => setTgRep(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              Уведомлять о заменах расписания
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgHw}
                onChange={(e) => setTgHw(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              Напоминать о дедлайнах домашки
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgPolls}
                onChange={(e) => setTgPolls(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              Отправлять новые опросы группы
            </label>
          </div>

          <button
            type="button"
            onClick={() =>
              updateTelegramConfig({
                botUsername: tgBot.trim(),
                chatId: tgChat.trim(),
                notifyReplacements: tgRep,
                notifyHomework: tgHw,
                notifyPolls: tgPolls,
              })
            }
            className={btnSecondary}
          >
            Сохранить шаблон
          </button>
          <p className="text-[11px] text-slate-400">
            Токен бота нельзя хранить во фронтенде — для отправки сообщений позже добавьте
            Supabase Edge Function с секретом <code className="font-mono">TELEGRAM_BOT_TOKEN</code>.
          </p>
        </Card>
      </div>

      {/* Supabase connection guide */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Подключение общей БД (Supabase)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Готовая SQL-схема с политиками RLS уже лежит в{' '}
                <code className="font-mono">supabase/schema.sql</code>
              </p>
            </div>
          </div>
          <Badge
            className={
              SUPABASE_CONFIG_STATUS.configured
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }
          >
            {SUPABASE_CONFIG_STATUS.configured
              ? 'Ключи заданы'
              : 'Не подключено (локальный режим)'}
          </Badge>
        </div>

        <ol className="mt-4 list-inside list-decimal space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <li>Создайте бесплатный проект на supabase.com и откройте SQL Editor.</li>
          <li>
            Скопируйте и выполните файл <code className="font-mono">supabase/schema.sql</code> —
            он создаст все таблицы, группу <code className="font-mono">24290907/1091</code> и
            безопасные RLS-политики.
          </li>
          <li>
            В GitHub Repository → Settings → Secrets and variables → Actions → Variables добавьте{' '}
            <code className="font-mono">VITE_SUPABASE_URL</code> и{' '}
            <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> (публичный ключ,{' '}
            <strong>не</strong> service_role).
          </li>
          <li>
            После вашей регистрации назначьте себя старостой командой:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800">
              update public.profiles set role = &apos;starosta&apos; where email = &apos;...&apos;;
            </code>
          </li>
        </ol>
      </Card>
    </div>
  );
}
