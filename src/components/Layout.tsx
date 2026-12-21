import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  Download,
  FolderOpen,
  GraduationCap,
  Home,
  Info,
  ListOrdered,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { ROLE_META } from '../config/groups';
import { useApp } from '../context/AppContext';
import { getInitials } from '../lib/utils';
import { RouteId } from '../types';

interface NavItem {
  id: RouteId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    theme,
    toggleTheme,
    currentUser,
    logout,
    data,
    dataLoading,
    isOfflineFallback,
    currentParity,
    isAdmin,
    canManage,
    refreshData,
    toasts,
    dismissToast,
    canInstallPwa,
    isPwaInstalled,
    promptInstallPwa,
  } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);

  const pendingHomeworkCount = data.homework.filter(
    (hw) => !data.homeworkDoneIds.includes(hw.id)
  ).length;
  const roleMeta = currentUser ? ROLE_META[currentUser.role] : ROLE_META.student;

  const activePollsCount = data.polls.filter((p) => !p.closed).length;

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Главная', shortLabel: 'Главная', icon: Home },
    { id: 'schedule', label: 'Расписание', shortLabel: 'Пары', icon: CalendarDays },
    { id: 'grades', label: 'Оценки и балл', shortLabel: 'Оценки', icon: GraduationCap },
    { id: 'attendance', label: 'Посещаемость', shortLabel: 'Явка', icon: UserCheck },
    {
      id: 'homework',
      label: 'Домашка',
      shortLabel: 'ДЗ',
      icon: ClipboardCheck,
      badge: pendingHomeworkCount || undefined,
    },
    { id: 'queue', label: 'Очередь на лабы', shortLabel: 'Очередь', icon: ListOrdered },
    { id: 'materials', label: 'Материалы', shortLabel: 'Файлы', icon: FolderOpen },
    {
      id: 'useful',
      label: 'Полезное и опросы',
      shortLabel: 'Опросы',
      icon: BookOpen,
      badge: activePollsCount || undefined,
    },
    { id: 'settings', label: 'Настройки', shortLabel: 'Ещё', icon: Settings },
  ];

  const mobilePrimary: NavItem[] = [
    navItems[1], // schedule
    navItems[2], // grades
    navItems[3], // attendance
    navItems[4], // homework
  ];

  const mobileExtra = [navItems[0], navItems[5], navItems[6], navItems[7], navItems[8]];

  const parityLabel = currentParity === 'odd' ? 'Нечётная (числитель)' : 'Чётная (знаменатель)';
  const parityShort = currentParity === 'odd' ? 'Нечёт.' : 'Чёт.';

  const handleNav = (id: RouteId) => {
    navigate(id);
    setMoreOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/85 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
        {/* Brand */}
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
              Портал группы
            </div>
            <div className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {data.groupId}
            </div>
          </div>
        </div>

        {/* Week parity pill */}
        <div className="px-4 pt-4">
          <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/40">
            <span className="font-medium text-indigo-700 dark:text-indigo-300">Неделя сейчас</span>
            <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-indigo-700 shadow-sm dark:bg-indigo-900/80 dark:text-indigo-200">
              {parityShort}
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/65 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <item.icon
                    className={`h-[18px] w-[18px] ${
                      active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                    }`}
                  />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom PWA & user profile */}
        <div className="space-y-3 border-t border-slate-100 p-3 dark:border-slate-800">
          {!isPwaInstalled && canInstallPwa && (
            <button
              type="button"
              onClick={promptInstallPwa}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 cursor-pointer dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              <Download className="h-3.5 w-3.5" />
              Установить на устройство
            </button>
          )}

          {currentUser && (
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/70">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white ${currentUser.avatarColor}`}
              >
                {getInitials(currentUser.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {currentUser.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {isAdmin ? (
                    <Crown className="h-3 w-3 text-amber-500" />
                  ) : canManage ? (
                    <ShieldCheck className="h-3 w-3 text-indigo-500" />
                  ) : null}
                  <span
                    className={
                      isAdmin
                        ? 'font-medium text-amber-600 dark:text-amber-400'
                        : canManage
                          ? 'font-medium text-indigo-600 dark:text-indigo-400'
                          : ''
                    }
                  >
                    {roleMeta.label}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Сменить тему"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-slate-700 cursor-pointer dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={logout}
                aria-label="Выйти"
                title="Выйти"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Mobile top header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div>
              <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                {data.groupId}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{parityLabel}</div>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            {(isAdmin || canManage) && (
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
              >
                {roleMeta.label}
              </span>
            )}
            <button
              type="button"
              onClick={() => void refreshData()}
              aria-label="Обновить данные"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin text-indigo-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Переключить тему"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Offline cache fallback notice */}
        {isOfflineFallback && (
          <div className="border-b border-amber-200/70 bg-amber-50/80 px-4 py-2 text-xs text-amber-900 sm:px-6 lg:px-8 dark:border-amber-900/50 dark:bg-amber-950/35 dark:text-amber-200">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <WifiOff className="h-3.5 w-3.5" />
                Оффлайн-режим: показана последняя сохранённая копия данных.
              </span>
              <button
                type="button"
                onClick={() => void refreshData()}
                className="font-semibold underline underline-offset-2 cursor-pointer"
              >
                Повторить →
              </button>
            </div>
          </div>
        )}

        {/* Page content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="grid grid-cols-5 px-1 pt-1.5">
          {mobilePrimary.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-medium transition ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <div className="relative">
                  <item.icon className="h-5 w-5" />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-medium transition ${
              mobileExtra.some((e) => e.id === route)
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="h-5 w-5" />
            <span>Ещё</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="pb-safe animate-fade-in w-full rounded-t-3xl border-t border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="font-semibold text-slate-900 dark:text-white">Все разделы</div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {mobileExtra.map((item) => {
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left text-sm font-medium transition ${
                      active
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200'
                    }`}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            {currentUser && (
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-slate-100 p-3 dark:bg-slate-800">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold text-white ${currentUser.avatarColor}`}
                  >
                    {getInitials(currentUser.name)}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {currentUser.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentUser.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    logout();
                  }}
                  className="rounded-xl p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  aria-label="Выйти"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toast stack */}
      <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex flex-col gap-2 sm:right-6 lg:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-fade-in pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {t.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
            {t.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />}
            {t.type === 'info' && <Info className="h-4 w-4 shrink-0 text-indigo-500" />}
            <span className="flex-1">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
