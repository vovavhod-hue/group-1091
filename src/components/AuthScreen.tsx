import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  Moon,
  Sun,
} from 'lucide-react';
import { DEFAULT_GROUP_ID } from '../config/groups';
import { useApp } from '../context/AppContext';
import { isInsideTelegram } from '../lib/telegram';
import { BrandMark, btnAccent, btnSecondary, inputClass } from './ui';

export function AuthScreen() {
  const {
    login,
    loginWithTelegram,
    register,
    verifyEmail,
    resendVerificationCode,
    requestPasswordReset,
    confirmPasswordReset,
    groups,
    theme,
    toggleTheme,
  } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [resetStep, setResetStep] = useState<'email' | 'code'>('email');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const inTelegram = isInsideTelegram();
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [groupId, setGroupId] = useState(groups[0]?.id ?? DEFAULT_GROUP_ID);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      if (pendingEmail) {
        const res = await verifyEmail(pendingEmail, code);
        if (!res.ok) setError(res.error ?? 'Неверный код');
        return;
      }

      if (mode === 'reset') {
        if (resetStep === 'email') {
          const res = await requestPasswordReset(email);
          if (!res.ok) {
            setError(res.error ?? 'Не удалось отправить код');
          } else {
            setResetStep('code');
            setCooldown(res.cooldownSeconds ?? 60);
            setInfo('Если аккаунт найден, мы отправили 6-значный код на почту');
          }
        } else {
          const res = await confirmPasswordReset(email, resetCode, resetNewPass);
          if (!res.ok) {
            setError(res.error ?? 'Не удалось обновить пароль');
          } else {
            setMode('login');
            setResetStep('email');
            setResetCode('');
            setResetNewPass('');
            setInfo('Пароль изменён — войдите с новым паролем');
          }
        }
        return;
      }

      if (mode === 'register') {
        const res = await register({ name, email, password, groupId });
        if (!res.ok) {
          setError(res.error ?? 'Ошибка регистрации');
        } else if (res.pendingVerification) {
          setPendingEmail(res.email || email.trim().toLowerCase());
          setCode('');
          setCooldown(res.cooldownSeconds ?? 60);
          setInfo('Мы отправили 6-значный код подтверждения на вашу почту');
        } else if (res.info) {
          setInfo(res.info);
        }
      } else {
        const res = await login(email, password);
        if (!res.ok) setError(res.error ?? 'Ошибка входа');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail || cooldown > 0 || submitting) return;
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await resendVerificationCode(pendingEmail);
      if (!res.ok) setError(res.error ?? 'Не удалось отправить код');
      else {
        setCooldown(res.cooldownSeconds ?? 60);
        setInfo('Новый код отправлен. Проверьте «Входящие» и «Спам»');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const modules = [
    { label: 'Расписание', meta: 'Числитель и знаменатель, звонки, замены' },
    { label: 'Оценки', meta: 'Средний балл и расчёт стипендии' },
    { label: 'Посещаемость', meta: 'Ведомость по дням: Б, З, Н и О' },
    { label: 'Рабочий процесс', meta: 'ДЗ, очередь на лабы, материалы и опросы' },
  ];

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#171717] dark:bg-[#141415] dark:text-[#ededed]">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:gap-12 lg:px-8 xl:gap-16">
        {/* Mobile header */}
        <div className="mx-auto mb-8 flex w-full max-w-[420px] items-center justify-between lg:hidden">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <div>
              <div className="text-sm font-medium leading-none">Учебный портал</div>
              <div className="mt-1 font-mono text-xs text-[#6b6b70] tabular-nums dark:text-[#85858b]">
                {DEFAULT_GROUP_ID}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Переключить тему"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#171717]/10 bg-white text-[#525252] transition-colors hover:bg-[#f4f4f5] cursor-pointer dark:border-[#ededed]/10 dark:bg-[#19191b] dark:text-[#a1a1a6] dark:hover:bg-[#232325]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {/* Left column (desktop) */}
        <div className="hidden flex-1 flex-col lg:flex">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" />
            <div className="flex items-baseline gap-2.5">
              <span className="text-base font-medium">Учебный портал</span>
              <span className="font-mono text-xs text-[#6b6b70] tabular-nums dark:text-[#85858b]">
                {DEFAULT_GROUP_ID}
              </span>
            </div>
          </div>

          <h1 className="mt-10 max-w-md text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-[#171717] xl:text-[36px] dark:text-[#ededed]">
            Журнал, расписание и материалы группы
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#525252] dark:text-[#a1a1a6]">
            Единый рабочий кабинет для студентов и старост. Данные хранятся в YDB Serverless в РФ и
            доступны с любого устройства без VPN.
          </p>

          <div className="mt-10 divide-y divide-[#171717]/8 border-t border-b border-[#171717]/8 dark:divide-[#ededed]/8 dark:border-[#ededed]/8">
            {modules.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-6 py-3">
                <span className="text-sm font-medium text-[#171717] dark:text-[#ededed]">
                  {item.label}
                </span>
                <span className="text-xs text-[#6b6b70] dark:text-[#85858b]">{item.meta}</span>
              </div>
            ))}
          </div>

          <p className="mt-6 text-xs text-[#6b6b70] dark:text-[#85858b]">
            Новые пользователи подтверждают почту 6-значным кодом и получают роль «Студент».
          </p>
        </div>

        {/* Right column: auth card */}
        <div className="mx-auto w-full max-w-[420px] lg:mx-0 lg:w-[392px] lg:max-w-none lg:shrink-0">
          <div className="surface-card rounded-2xl p-4 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-base font-medium text-[#171717] dark:text-[#ededed]">
                  {pendingEmail
                    ? 'Подтверждение почты'
                    : mode === 'reset'
                      ? 'Сброс пароля'
                      : mode === 'register'
                        ? 'Регистрация'
                        : 'Вход'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6b6b70] dark:text-[#85858b]">
                  {pendingEmail
                    ? pendingEmail
                    : mode === 'reset'
                      ? resetStep === 'email'
                        ? 'Отправим 6-значный код на почту'
                        : 'Введите код из письма и новый пароль'
                      : mode === 'register'
                        ? 'Создайте профиль — отправим 6-значный код на почту'
                        : 'Почта и пароль от портала'}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Переключить тему"
                className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[#171717]/10 bg-transparent text-[#525252] transition-colors hover:bg-[#f4f4f5] cursor-pointer lg:flex dark:border-[#ededed]/10 dark:text-[#a1a1a6] dark:hover:bg-[#232325]"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Moon className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            </div>

            {!pendingEmail && mode !== 'reset' && (
              <div className="mb-5 grid grid-cols-2 rounded-lg bg-[#f4f4f5] p-1 dark:bg-[#141415]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setInfo(null);
                  }}
                  className={`h-8 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-[#171717] shadow-xs dark:bg-[#232325] dark:text-[#ededed]'
                      : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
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
                  className={`h-8 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-[#171717] shadow-xs dark:bg-[#232325] dark:text-[#ededed]'
                      : 'text-[#6b6b70] hover:text-[#171717] dark:text-[#85858b] dark:hover:text-[#ededed]'
                  }`}
                >
                  Регистрация
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {pendingEmail ? (
                <>
                  <div className="flex items-start gap-2.5 rounded-lg border border-[#171717]/8 bg-[#f4f4f5] p-3 text-xs text-[#525252] dark:border-[#ededed]/8 dark:bg-[#141415] dark:text-[#a1a1a6]">
                    <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563eb] dark:text-[#60a5fa]" strokeWidth={1.5} />
                    <span>
                      Введите 6-значный код из письма. Код действует 10 минут, проверьте папку
                      «Спам», если письма нет.
                    </span>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                      Код подтверждения
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className={`${inputClass} py-3 text-center font-mono text-xl font-medium tracking-[0.35em] tabular-nums`}
                    />
                  </div>
                </>
              ) : mode === 'reset' ? (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                      Электронная почта
                    </label>
                    <input
                      type="email"
                      required
                      disabled={resetStep === 'code'}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@example.com"
                      className={inputClass}
                      autoComplete="email"
                    />
                  </div>
                  {resetStep === 'code' && (
                    <>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                          6-значный код
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          maxLength={6}
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className={`${inputClass} py-2.5 text-center font-mono text-lg tracking-[0.3em] tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                          Новый пароль
                        </label>
                        <input
                          type="password"
                          required
                          value={resetNewPass}
                          onChange={(e) => setResetNewPass(e.target.value)}
                          placeholder="От 6 символов"
                          className={inputClass}
                          autoComplete="new-password"
                        />
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  {mode === 'register' && (
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                        Имя и фамилия
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Иван Петров"
                        className={inputClass}
                        autoComplete="name"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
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
                      <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                        Группа
                      </label>
                      <select
                        required
                        value={groupId}
                        onChange={(e) => setGroupId(e.target.value)}
                        className={`${inputClass} font-mono`}
                      >
                        {groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#525252] dark:text-[#a1a1a6]">
                      Пароль
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'register' ? 'От 6 символов' : 'Пароль'}
                        className={`${inputClass} pr-10`}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                        className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[#6b6b70] transition-colors hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                        ) : (
                          <Eye className="h-4 w-4" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {error && (
                <div className="rounded-lg border border-[#dc2626]/25 bg-[#dc2626]/8 px-3 py-2 text-xs text-[#b91c1c] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/12 dark:text-[#f87171]">
                  {error}
                </div>
              )}

              {info && (
                <div className="rounded-lg border border-[#16a34a]/25 bg-[#16a34a]/8 px-3 py-2 text-xs text-[#15803d] dark:border-[#4cc38a]/30 dark:bg-[#4cc38a]/12 dark:text-[#4cc38a]">
                  {info}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || (pendingEmail !== null && code.length !== 6)}
                className={`${btnAccent} h-10 w-full`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                    Выполняем...
                  </>
                ) : pendingEmail ? (
                  'Подтвердить и создать аккаунт'
                ) : mode === 'reset' ? (
                  resetStep === 'email' ? 'Отправить код для сброса' : 'Сохранить новый пароль'
                ) : mode === 'register' ? (
                  'Отправить код на почту'
                ) : (
                  'Войти'
                )}
              </button>

              {!pendingEmail && mode === 'login' && (
                <div className="flex flex-col gap-2">
                  {inTelegram && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setError(null);
                        setSubmitting(true);
                        void loginWithTelegram()
                          .then((res) => {
                            if (!res.ok) setError(res.error ?? 'Не удалось войти через Telegram');
                          })
                          .finally(() => setSubmitting(false));
                      }}
                      className={`${btnSecondary} h-9 w-full`}
                    >
                      Войти через Telegram
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setResetStep('email');
                      setError(null);
                      setInfo(null);
                    }}
                    className="self-center text-xs text-[#6b6b70] transition-colors hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
                  >
                    Забыли пароль?
                  </button>
                </div>
              )}

              {!pendingEmail && mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setResetStep('email');
                    setError(null);
                    setInfo(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-[#6b6b70] hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Назад ко входу
                </button>
              )}

              {pendingEmail && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingEmail(null);
                      setCode('');
                      setError(null);
                      setInfo(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#6b6b70] transition-colors hover:text-[#171717] cursor-pointer dark:text-[#85858b] dark:hover:text-[#ededed]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Изменить почту
                  </button>

                  <button
                    type="button"
                    disabled={cooldown > 0 || submitting}
                    onClick={() => void handleResend()}
                    className={`${btnSecondary} h-8 px-3 text-xs`}
                  >
                    {cooldown > 0 ? `Повторить через ${cooldown} с` : 'Отправить снова'}
                  </button>
                </div>
              )}
            </form>

            {!pendingEmail && mode !== 'reset' && (
              <p className="mt-5 text-center text-xs text-[#6b6b70] dark:text-[#85858b]">
                Роли старосты и зам. старосты выдаёт администратор
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
