import { DEFAULT_GROUP_ID } from '../config/groups';
import { createSeedData, DEMO_USERS } from '../data/seed';
import { GroupDataStore, UserProfile } from '../types';

const STORE_KEY_PREFIX = 'grouphub_data_v1_';
const USERS_KEY = 'grouphub_users_v1';
const SESSION_KEY = 'grouphub_session_v1';
const THEME_KEY = 'grouphub_theme';

export function loadGroupData(groupId = DEFAULT_GROUP_ID): GroupDataStore {
  try {
    const raw = localStorage.getItem(`${STORE_KEY_PREFIX}${groupId}`);
    if (!raw) {
      const seed = createSeedData(groupId);
      saveGroupData(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as GroupDataStore;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.subjects)) {
      throw new Error('Invalid store format');
    }
    return parsed;
  } catch {
    const seed = createSeedData(groupId);
    saveGroupData(seed);
    return seed;
  }
}

export function saveGroupData(data: GroupDataStore): void {
  try {
    localStorage.setItem(`${STORE_KEY_PREFIX}${data.groupId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetGroupData(groupId = DEFAULT_GROUP_ID): GroupDataStore {
  const seed = createSeedData(groupId);
  saveGroupData(seed);
  return seed;
}

export function loadUsers(): UserProfile[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) {
      saveUsers(DEMO_USERS);
      return DEMO_USERS;
    }
    const parsed = JSON.parse(raw) as UserProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      saveUsers(DEMO_USERS);
      return DEMO_USERS;
    }
    return parsed;
  } catch {
    saveUsers(DEMO_USERS);
    return DEMO_USERS;
  }
}

export function saveUsers(users: UserProfile[]): void {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignore quota errors
  }
}

export function loadSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(SESSION_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore
  }
  return 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function exportStoreAsJson(data: GroupDataStore): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `group-${data.groupId.replace(/[^a-zA-Z0-9_-]/g, '-')}-backup.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
