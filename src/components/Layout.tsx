import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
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
  Sun,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { ROLE_META } from '../config/groups';
import { useApp } from '../context/AppContext';
import { isNativeApp } from '../lib/native';
import { getTelegramWebApp, isInsideTelegram } from '../lib/telegram';
import { getInitials } from '../lib/utils';
import { RouteId } from '../types';
import { BrandMark } from './ui';

interface NavItem {
  id: RouteId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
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
    refreshData,
    toasts,
    dismissToast,
    canInstallPwa,
    isPwaInstalled,
    promptInstallPwa,
  } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(() => {
    try {
      return localStorage.getItem('grouphub_install_banner_off') === '1';
    } catch {
      return false;
    }
  });
  const showInstallBanner =
    !isPwaInstalled &&
    !isNativeApp() &&
    !isInsideTelegram() &&
    !installBannerDismissed;

  const pendingHomeworkCount = data.homework.filter(
    (hw) => !data.homeworkDoneIds.includes(hw.id)
  ).length;
  const activePollsCount = data.polls.filter((p) => !p.closed).length;
  const myDebtsCount = (data.debts ?? []).filter(
    (d) => d.studentId === currentUser?.id && !d.resolved
  ).length;
  const roleMeta = currentUser ? ROLE_META[currentUser.role] : ROLE_META.student;

  useEffect(() => {
    const wa = getTelegramWebApp();
    if (!wa?.BackButton || !wa.initData) return;
    const onBack = () => navigate('dashboard');
    if (route !== 'dashboard') {
      wa.BackButton.show();
      wa.BackButton.onClick(onBack);
    } else {
      wa.BackButton.hide();
    }
    return () => {
      wa.BackButton?.offClick(onBack);
    };
  }, [route, navigate]);

  const studyItems: NavItem[] = [
    { id: 'dashboard', label: 'Обзор', shortLabel: 'Обзор', icon: Home },
    { id: 'schedule', label: 'Расписание', shortLabel: 'Пары', icon: CalendarDays },
    { id: 'grades', label: 'Оценки', shortLabel: 'Оценки', icon: GraduationCap },
    { id: 'attendance', label: 'Посещаемость', shortLabel: 'Явка', icon: UserCheck },
    {
      id: 'homework',
      label: 'Домашка',
      shortLabel: 'ДЗ',
      icon: ClipboardCheck,
      badge: pendingHomeworkCount || undefined,
    },
    {
      id: 'session',
      label: 'Сессия и долги',
      shortLabel: 'Сессия',
      icon: CalendarClock,
      badge: myDebtsCount || undefined,
    },
  ];

  const groupItems: NavItem[] = [
    { id: 'queue', label: 'Очередь на лабы', shortLabel: 'Очередь', icon: ListOrdered },
    { id: 'materials', label: 'Материалы', shortLabel: 'Файлы', icon: FolderOpen },
    {
      id: 'useful',
      label: 'Опросы и полезное',
      shortLabel: 'Опросы',
      icon: BookOpen,
      badge: activePollsCount || undefined,
    },
    { id: 'settings', label: 'Настройки', shortLabel: 'Ещё', icon: Settings },
  ];

  const mobilePrimary: NavItem[] = [studyItems[1], studyItems[2], studyItems[3], studyItems[4]];
  const mobileExtra: NavItem[] = [studyItems[0], studyItems[5], ...groupItems];

  const parityShort = currentParity === 'odd' ? 'Нечётная' : 'Чётная';

  const handleNav = (id: RouteId) => {
    navigate(id);
    setMoreOpen(false);
  };

  const renderNavLink = (item: NavItem) => {
    const active = route === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNav(item.id)}
        className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-sm transition-colors cursor-pointer ${
          active
            ? 'nav-active font-medium text-[#171717] dark:text-[#ededed]'
            : 'border border-transparent text-[#525252] hover:bg-[#171717]/[0.04] hover:text-[#171717] dark:text-[#a1a1a6] dark:hover:bg-[#ededed]/[0.05] dark:hover:text-[#ededed]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <item.icon
            className={`h-4 w-4 shrink-0 ${
              active
                ? 'text-[#2563eb] dark:text-[#60a5fa]'
                : 'text-[#6b6b70] dark:text-[#85858b]'
            }`}
            strokeWidth={1.5}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {item.badge !== undefined && (
          <span className="font-mono text-xs text-[#6b6b70] tabular-nums dark:text-[#85858b]">
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#171717] dark:bg-[#141415] dark:text-[#ededed]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-[#171717]/8 bg-[#f4f4f5]/70 lg:flex xl:w-60 dark:border-[#ededed]/8 dark:bg-[#0f0f10]">
        {/* Brand */}
        <div className="flex items-center justify-between px-4 py-4">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <BrandMark className="h-7 w-7" />
            <div className="min-w-0">
              <div className="text-sm font-medium leading-none text-[#171717] dark:text-[#ededed]">
                Журнал
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#6b6b70] tabular-nums dark:text-[#85858b]">
                {data.groupId}
              </div>
            </div>
          </button>
        </div>

        {/* Week parity meta row */}
        <div className="px-4 pb-4">
          <div className="flex items-center justify-between rounded-lg border border-[#171717]/8 bg-white px-2.5 py-2 text-xs dark:border-[#ededed]/8 dark:bg-[#19191b]">
            <span className="text-[#6b6b70] dark:text-[#85858b]">Неделя</span>
            <span className="flex items-center gap-1.5 font-medium text-[#171717] dark:text-[#ededed]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2563eb] dark:bg-[#60a5fa]" />
              {parityShort}
            </span>
          </div>
        </div>

        {/* Nav groups */}
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          <div className="px-2.5 pb-2 text-xs text-[#6b6b70] dark:text-[#85858b]">Учёба</div>
          <div className="space-y-0.5">{studyItems.map(renderNavLink)}</div>

          <div className="mt-6 px-2.5 pb-2 text-xs text-[#6b6b70] dark:text-[#85858b]">Группа</div>
          <div className="space-y-0.5">{groupItems.map(renderNavLink)}</div>
        </nav>

        {/* Bottom PWA & Profile */}
        <div className="space-y-2 border-t border-[#171717]/8 p-3 dark:border-[#ededed]/8">
          {!isPwaInstalled && canInstallPwa && (
            <button
              type="button"
              onClick={() => void promptInstallPwa()}
              className="flex h-8 w-full items-center justify-center gap-2 rounded-lg border border-[#171717]/10 bg-white text-xs font-medium text-[#171717] transition-colors hover:bg-[#ededf0] cursor-pointer dark:border-[#ededed]/10 dark:bg-[#19191b] dark:text-[#ededed] dark:hover:bg-[#232325]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
              Установить приложение
            </button>
          )}

          {currentUser && (
            <div className="flex items-center gap-2 rounded-lg px-1 py-1">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#171717]/10 bg-white font-mono text-[11px] font-medium text-[#171717] dark:border-[#ededed]/10 dark:bg-[#19191b] dark:text-[#ededed]">
                {getInitials(currentUser.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-[#171717] dark:text-[#ededed]">
                  {currentUser.name}
                </div>
                <div className="truncate text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                  {roleMeta.label}
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Сменить тему"
                className="rounded-md p-1.5 text-[#6b6b70] transition-colors hover:bg-[#171717]/[0.05] hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:bg-[#ededed]/[0.06] dark:hover:text-[#ededed]"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Moon className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Выйти"
                title="Выйти"
                className="rounded-md p-1.5 text-[#6b6b70] transition-colors hover:bg-[#dc2626]/10 hover:text-[#dc2626] cursor-pointer dark:text-[#85858b] dark:hover:bg-[#e5484d]/15 dark:hover:text-[#f87171]"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-56 xl:pl-60">
        {/* Mobile header */}
        <header className="pt-safe sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-[#171717]/8 bg-[#fafafa]/95 px-3.5 backdrop-blur-sm sm:px-6 lg:hidden dark:border-[#ededed]/8 dark:bg-[#141415]/95">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <BrandMark className="h-7 w-7" />
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium leading-none text-[#171717] tabular-nums dark:text-[#ededed]">
                {data.groupId}
              </div>
              <div className="mt-1 truncate text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                {parityShort} неделя
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void refreshData()}
              aria-label="Обновить данные"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6b6b70] transition-colors hover:bg-[#f4f4f5] dark:text-[#85858b] dark:hover:bg-[#232325]"
            >
              <RefreshCw
                className={`h-4 w-4 ${dataLoading ? 'animate-spin text-[#2563eb] dark:text-[#60a5fa]' : ''}`}
                strokeWidth={1.5}
              />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Переключить тему"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6b6b70] transition-colors hover:bg-[#f4f4f5] dark:text-[#85858b] dark:hover:bg-[#232325]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </header>

        {/* Offline cache fallback notice */}
        {isOfflineFallback && (
          <div className="border-b border-[#d97706]/25 bg-[#d97706]/8 px-4 py-2 text-xs text-[#b45309] sm:px-6 lg:px-8 dark:border-[#e5a93c]/25 dark:bg-[#e5a93c]/10 dark:text-[#f0c060]">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <WifiOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                Оффлайн-режим: показана сохранённая копия
              </span>
              <button
                type="button"
                onClick={() => void refreshData()}
                className="font-medium underline underline-offset-2 cursor-pointer"
              >
                Повторить
              </button>
            </div>
          </div>
        )}

        {/* Mobile install prompt banner (iPhone + Android) */}
        {showInstallBanner && (
          <div className="border-b border-[#171717]/8 bg-white px-3.5 py-2 text-xs lg:hidden dark:border-[#ededed]/8 dark:bg-[#19191b]">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="flex min-w-0 items-center gap-2 text-left text-[#171717] cursor-pointer dark:text-[#ededed]"
              >
                <Download className="h-3.5 w-3.5 shrink-0 text-[#2563eb] dark:text-[#60a5fa]" strokeWidth={1.5} />
                <span className="truncate font-medium">
                  Установить на телефон (iPhone / Android APK)
                </span>
              </button>
              <button
                type="button"
                aria-label="Скрыть подсказку"
                onClick={() => {
                  setInstallBannerDismissed(true);
                  try {
                    localStorage.setItem('grouphub_install_banner_off', '1');
                  } catch {
                    // noop
                  }
                }}
                className="shrink-0 rounded p-1 text-[#6b6b70] hover:bg-[#f4f4f5] dark:text-[#85858b] dark:hover:bg-[#232325]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Page content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-3.5 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[#171717]/8 bg-white/95 backdrop-blur-sm lg:hidden dark:border-[#ededed]/8 dark:bg-[#0f0f10]/95">
        <div className="grid grid-cols-5 px-2 pt-1.5">
          {mobilePrimary.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] transition-colors ${
                  active
                    ? 'font-medium text-[#2563eb] dark:text-[#60a5fa]'
                    : 'text-[#6b6b70] dark:text-[#85858b]'
                }`}
              >
                <div className="relative">
                  <item.icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#2563eb] px-1 font-mono text-[10px] font-medium text-white">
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
            className={`flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] transition-colors ${
              mobileExtra.some((e) => e.id === route)
                ? 'font-medium text-[#2563eb] dark:text-[#60a5fa]'
                : 'text-[#6b6b70] dark:text-[#85858b]'
            }`}
          >
            <Menu className="h-[18px] w-[18px]" strokeWidth={1.5} />
            <span>Ещё</span>
          </button>
        </div>
      </nav>

      {/* Mobile drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="pb-safe animate-fade-in max-h-[85dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[#171717]/10 bg-white p-4 sm:p-5 dark:border-[#ededed]/10 dark:bg-[#19191b]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="text-sm font-medium text-[#171717] dark:text-[#ededed]">Разделы</div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Закрыть меню"
                className="rounded-lg p-1.5 text-[#6b6b70] hover:bg-[#f4f4f5] dark:text-[#85858b] dark:hover:bg-[#232325]"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
              {mobileExtra.map((item) => {
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-sm transition-colors ${
                      active
                        ? 'border-[#2563eb]/25 bg-[#2563eb]/8 font-medium text-[#1d4ed8] dark:border-[#60a5fa]/30 dark:bg-[#60a5fa]/12 dark:text-[#93c5fd]'
                        : 'border-[#171717]/8 bg-[#fafafa] text-[#171717] dark:border-[#ededed]/8 dark:bg-[#232325] dark:text-[#ededed]'
                    }`}
                  >
                    <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            {currentUser && (
              <div className="mt-4 flex items-center justify-between rounded-lg border border-[#171717]/8 bg-[#fafafa] p-3 dark:border-[#ededed]/8 dark:bg-[#141415]">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[#171717] dark:text-[#ededed]">
                    {currentUser.name}
                  </div>
                  <div className="truncate text-[11px] text-[#6b6b70] dark:text-[#85858b]">
                    {roleMeta.label} · {currentUser.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    void logout();
                  }}
                  className="shrink-0 rounded-lg p-2 text-[#dc2626] hover:bg-[#dc2626]/10 dark:text-[#f87171]"
                  aria-label="Выйти"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="pointer-events-none fixed right-3.5 left-3.5 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex flex-col gap-2 sm:right-6 sm:left-auto lg:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-fade-in pointer-events-auto flex w-full max-w-sm items-center gap-2.5 self-end rounded-lg border border-[#171717]/12 bg-white px-3.5 py-2.5 text-sm text-[#171717] shadow-lg sm:w-auto dark:border-[#ededed]/12 dark:bg-[#232325] dark:text-[#ededed] dark:shadow-none"
          >
            {t.type === 'success' && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16a34a] dark:text-[#4cc38a]" strokeWidth={1.5} />
            )}
            {t.type === 'error' && (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#dc2626] dark:text-[#e5484d]" strokeWidth={1.5} />
            )}
            {t.type === 'info' && (
              <Info className="h-4 w-4 shrink-0 text-[#2563eb] dark:text-[#60a5fa]" strokeWidth={1.5} />
            )}
            <span className="min-w-0 flex-1 break-words">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-[#6b6b70] hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
