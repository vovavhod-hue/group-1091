interface TelegramWebApp {
  initData: string;
  colorScheme?: 'light' | 'dark';
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (eventType: string, cb: () => void) => void;
  offEvent?: (eventType: string, cb: () => void) => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  const wa = window.Telegram?.WebApp;
  return wa && typeof wa.ready === 'function' ? wa : null;
}

export function getTelegramInitData(): string {
  const wa = getTelegramWebApp();
  return wa && typeof wa.initData === 'string' ? wa.initData.trim() : '';
}

export function isInsideTelegram(): boolean {
  return getTelegramInitData().length > 0;
}

export function initTelegramWebApp(onThemeChange?: (scheme: 'light' | 'dark') => void): void {
  const wa = getTelegramWebApp();
  if (!wa || !wa.initData) return;
  try {
    wa.ready();
    wa.expand();
    const applyColors = (scheme?: 'light' | 'dark') => {
      const dark = scheme === 'dark';
      wa.setHeaderColor?.(dark ? '#141415' : '#fafafa');
      wa.setBackgroundColor?.(dark ? '#141415' : '#fafafa');
    };
    applyColors(wa.colorScheme);
    if (wa.colorScheme === 'dark' || wa.colorScheme === 'light') {
      onThemeChange?.(wa.colorScheme);
    }
    wa.onEvent?.('themeChanged', () => {
      const scheme = wa.colorScheme === 'dark' ? 'dark' : 'light';
      applyColors(scheme);
      onThemeChange?.(scheme);
    });
  } catch {
    // Ignore SDK errors inside unsupported webviews
  }
}

export function syncTelegramColors(theme: 'light' | 'dark'): void {
  const wa = getTelegramWebApp();
  if (!wa || !wa.initData) return;
  try {
    wa.setHeaderColor?.(theme === 'dark' ? '#141415' : '#fafafa');
    wa.setBackgroundColor?.(theme === 'dark' ? '#141415' : '#fafafa');
  } catch {
    // noop
  }
}

export function tgHaptic(kind: 'light' | 'medium' | 'success' | 'warning' | 'error' = 'light'): void {
  const wa = getTelegramWebApp();
  if (!wa || !wa.initData || !wa.HapticFeedback) return;
  try {
    if (kind === 'light' || kind === 'medium') {
      wa.HapticFeedback.impactOccurred(kind);
    } else {
      wa.HapticFeedback.notificationOccurred(kind);
    }
  } catch {
    // noop
  }
}
