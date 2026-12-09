import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

/**
 * Syncs the native Android status bar background and icon contrast with the app theme.
 */
export async function syncAndroidStatusBar(theme: 'dark' | 'light'): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({
      color: theme === 'dark' ? '#070B18' : '#F8FAFC',
    });
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
  } catch {
    // Ignore status bar plugin errors on unsupported WebViews
  }
}

/**
 * Registers the Android hardware Back button handler.
 * Returns a cleanup callback to detach the listener on unmount.
 */
export function registerAndroidBackHandler(
  onBack: () => boolean
): () => void {
  if (!isNativeAndroid()) {
    return () => {};
  }

  let handle: { remove: () => Promise<void> } | null = null;
  void CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBack();
    if (handled) return;
    if (canGoBack) {
      window.history.back();
    } else {
      void CapApp.minimizeApp();
    }
  }).then((listener) => {
    handle = listener;
  });

  return () => {
    if (handle) {
      void handle.remove();
    }
  };
}
