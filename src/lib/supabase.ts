import { createClient } from '@supabase/supabase-js';

// Публичные клиентские параметры проекта Supabase (region: eu-central-1).
// Ключ publishable безопасен для браузера — доступ к данным защищён RLS-политиками Postgres.
// Никогда не размещайте здесь service_role / secret key!
const DEFAULT_SUPABASE_URL = 'https://ospxmvliufuxnjajjzwh.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_8TiSV2wb5i1p52KyUCOYcw_IkN4_gL4';

export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || DEFAULT_SUPABASE_URL;

export const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'Неверная почта или пароль.';
  }
  if (m.includes('email not confirmed')) {
    return 'Почта ещё не подтверждена. Проверьте входящие (и «Спам») или попросите администратора отключить подтверждение почты в Supabase.';
  }
  if (m.includes('user already registered') || m.includes('already exists')) {
    return 'Аккаунт с такой почтой уже зарегистрирован. Перейдите на вкладку «Вход».';
  }
  if (m.includes('password should be at least')) {
    return 'Пароль должен содержать минимум 6 символов.';
  }
  if (m.includes('invalid email') || m.includes('unable to validate email')) {
    return 'Укажите корректную электронную почту.';
  }
  if (m.includes('rate limit') || m.includes('too many requests')) {
    return 'Слишком много попыток. Подождите пару минут и попробуйте снова.';
  }
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed')) {
    return 'Не удалось связаться с сервером базы данных. Проверьте интернет-соединение.';
  }
  return message;
}
