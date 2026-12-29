import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#141415' : '#fafafa' });
  } catch {
    // Ignore on unsupported platforms
  }
}

export function attachNativeBackButton(
  isAtRoot: () => boolean,
  goHome: () => void
): () => void {
  if (!isNativeApp()) return () => {};
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void CapApp.addListener('backButton', () => {
    if (!isAtRoot()) {
      goHome();
    } else {
      void CapApp.exitApp();
    }
  }).then((listener) => {
    if (removed) void listener.remove();
    else handle = listener;
  });
  return () => {
    removed = true;
    if (handle) void handle.remove();
  };
}
