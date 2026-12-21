import { GroupDataStore, GroupOption, UserProfile } from '../types';

export const YANDEX_API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';
export const IS_YANDEX_BACKEND = Boolean(YANDEX_API_URL);

const YC_TOKEN_KEY = 'grouphub_yc_token_v1';

export function getYcToken(): string | null {
  try {
    return localStorage.getItem(YC_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setYcToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(YC_TOKEN_KEY, token);
    else localStorage.removeItem(YC_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export async function ycGet<T>(action: string, useAuth = false): Promise<ApiResponse<T>> {
  const sep = YANDEX_API_URL.includes('?') ? '&' : '?';
  const url = `${YANDEX_API_URL}${sep}action=${encodeURIComponent(action)}`;
  const headers: Record<string, string> = {};
  if (useAuth) {
    const token = getYcToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  try {
    const res = await fetch(url, { method: 'GET', headers });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      return { ok: false, status: res.status, error: json.error || `Ошибка HTTP ${res.status}` };
    }
    return { ok: true, status: res.status, data: json };
  } catch {
    return { ok: false, status: 0, error: 'Не удалось связаться с сервером Yandex Cloud.' };
  }
}

export async function ycPost<T>(
  action: string,
  payload: Record<string, unknown> = {},
  useAuth = true
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (useAuth) {
    const token = getYcToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  try {
    const res = await fetch(YANDEX_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...payload }),
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      return { ok: false, status: res.status, error: json.error || `Ошибка HTTP ${res.status}` };
    }
    return { ok: true, status: res.status, data: json };
  } catch {
    return { ok: false, status: 0, error: 'Не удалось связаться с сервером Yandex Cloud.' };
  }
}

export interface YcStatePayload {
  token?: string;
  user: UserProfile;
  data: GroupDataStore;
}

export interface YcGroupsPayload {
  groups: GroupOption[];
}
