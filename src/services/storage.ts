import { GroupDataStore } from '../types';

const CACHE_KEY_PREFIX = 'grouphub_cache_v2_';
const THEME_KEY = 'grouphub_theme';

export function saveOfflineSnapshot(data: GroupDataStore): void {
  try {
    localStorage.setItem(`${CACHE_KEY_PREFIX}${data.groupId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineSnapshot(groupId: string): GroupDataStore | null {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${groupId}`);
    if (!raw) return null;
    return JSON.parse(raw) as GroupDataStore;
  } catch {
    return null;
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
