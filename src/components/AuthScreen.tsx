import React, { useState } from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  ListOrdered,
  Loader2,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { DEFAULT_GROUP_ID } from '../config/groups';
import { useApp } from '../context/AppContext';
import { btnPrimary, inputClass } from './ui';

export function AuthScreen() {
  const { login, register, groups, theme, toggleTheme } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [groupId, setGroupId] = useState(groups[0]?.id ?? DEFAULT_GROUP_ID);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await register({ name, email, password, groupId });
        if (!res.ok) setError(res.error ?? 'Ошибка регистрации');
        else if (res.info) setInfo(res.info);
      } else {
        const res = await login(email, password);
        if (!res.ok) setError(res.error ?? 'Ошибка входа');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const highlights = [
    {
      icon: CalendarDays,
      title: 'Расписание и замены',
      desc: 'Числитель / знаменатель, звонки и текущая пара в реальном времени',
    },
    {
      icon: GraduationCap,
      title: 'Оценки и калькулятор стипендии',
      desc: 'Средний балл по предметам и прогноз, сколько «5» нужно до цели',
    },
    {
      icon: UserCheck,
      title: 'Журнал посещаемости',
      desc: 'Отметки П / Н / У / О, подсчёт часов и статистика по группе',
    },
    {
      icon: ListOrdered,
      title: 'Домашка, очередь на лабы и опросы',
      desc: 'Всё необходимое для учёбы в одном месте и прямо с телефона (PWA)',
    },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-indigo-500/12 blur-3xl dark:bg-indigo-500/20" />
      <div className="pointer-events-none absolute -right-28 bottom-0 h-96 w-96 rounded-full bg-violet-500/12 blur-3xl dark:bg-violet-500/20" />

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col lg:flex-row lg:items-center lg:gap-12 lg:px-8">
        {/* Top bar (mobile) */}
        <div className="flex items-center justify-between px-5 pt-5 lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">Учебный портал</div>
              <div className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                {DEFAULT_GROUP_ID}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Переключить тему"
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        {/* Left hero (desktop) */}
        <div className="hidden flex-1 flex-col justify-center py-12 lg:flex">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/25">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Портал группы
              </div>
              <div className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                {DEFAULT_GROUP_ID}
              </div>
            </div>
          </div>

          <h1 className="max-w-xl text-4xl font-extrabold tracking-tight text-slate-900 xl:text-5xl dark:text-white">
            Вся учёба группы в одном{' '}
            <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-400">
              удобном месте
            </span>
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 dark:text-slate-400">
            Расписание с чередованием недель, электронный журнал оценок и посещаемости,
            дедлайны, живая очередь на защиту лаб, база материалов и опросы — с единой облачной
            базой данных.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {highlights.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/70"
              >
                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                  <item.icon className="h-4 w-4" />
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {item.desc}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>
              После регистрации вы получаете роль «Студент». Роли старосты и зам. старосты выдаёт
              администратор.
            </span>
          </div>
        </div>

        {/* Right auth card */}
        <div className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-6 lg:max-w-md lg:flex-none lg:px-0">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-7 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {mode === 'register' ? 'Регистрация' : 'Вход в портал'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'register'
                    ? 'Создайте аккаунт и выберите свою группу'
                    : 'Войдите по почте и паролю'}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Переключить тему"
                className="hidden rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 transition hover:bg-slate-100 lg:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>

            {/* Mode tabs */}
            <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Вход
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Регистрация
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Имя и фамилия
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Например: Иван Петров"
                    className={inputClass}
                    autoComplete="name"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Электронная почта
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className={inputClass}
                  autoComplete="email"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Учебная группа
                  </label>
                  <div className="relative">
                    <Users className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-indigo-500" />
                    <select
                      required
                      value={groupId}
                      onChange={(e) => setGroupId(e.target.value)}
                      className={`${inputClass} pl-10 font-mono font-medium`}
                    >
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Пароль
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Минимум 6 символов' : 'Введите пароль'}
                    className={`${inputClass} pr-10`}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                  {error}
                </div>
              )}

              {info && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {info}
                </div>
              )}

              <button type="submit" disabled={submitting} className={`${btnPrimary} w-full`}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Подождите...
                  </>
                ) : mode === 'register' ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Создать аккаунт
                  </>
                ) : (
                  <>
                    <BookOpenCheck className="h-4 w-4" />
                    Войти
                  </>
                )}
              </button>
            </form>

            <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
              Роли «Староста» и «Зам. старосты» назначаются администратором группы после
              регистрации.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
