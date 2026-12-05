import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import { listen } from '@tauri-apps/api/event';
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { open as openShell } from '@tauri-apps/plugin-shell';
import type { DeckData, LaunchMode, UpdateProgress, ViewMode } from '../types';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

export async function getLaunchMode(): Promise<LaunchMode> {
  if (!isTauriRuntime() || isAndroidDevice()) return 'app';
  try {
    return await invoke<LaunchMode>('get_launch_mode');
  } catch {
    return 'app';
  }
}

export async function runCustomInstall(
  createDesktopShortcut: boolean,
  startupOnBoot: boolean
): Promise<string> {
  return await invoke<string>('run_custom_install', {
    createDesktopShortcut,
    startupOnBoot,
  });
}

export async function launchInstalledApp(): Promise<void> {
  await invoke('launch_installed_app');
}

export async function runCustomUninstall(deleteUserData: boolean): Promise<void> {
  await invoke('run_custom_uninstall', { deleteUserData });
}

export async function closeInstallerWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await getCurrentWindow().close();
  } catch {}
}

export async function startInAppUpdate(
  windowsUrl: string,
  androidUrl?: string
): Promise<boolean> {
  if (isAndroidDevice()) {
    const bridge = (window as unknown as {
      DDeckAndroid?: { downloadAndInstallApk?: (u: string) => void };
    }).DDeckAndroid;
    if (bridge?.downloadAndInstallApk && androidUrl) {
      bridge.downloadAndInstallApk(androidUrl);
      return true;
    }
    if (androidUrl) {
      await openExternalUrl(androidUrl);
      return true;
    }
    return false;
  }

  if (!isTauriRuntime()) return false;
  return await invoke<boolean>('start_in_app_update', { url: windowsUrl });
}

export async function applyUpdateAndRestart(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('apply_update_and_restart');
}

export async function listenUpdateProgress(
  cb: (p: UpdateProgress) => void
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  return await listen<UpdateProgress>('deck:update-progress', (e) => cb(e.payload));
}

export async function listenUpdateComplete(cb: () => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  return await listen('deck:update-complete', () => cb());
}

export async function listenUpdateError(cb: (msg: string) => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  return await listen<string>('deck:update-error', (e) => cb(e.payload));
}

export async function loadDeckFromNative(): Promise<DeckData | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<DeckData>('get_deck_data');
  } catch {
    return null;
  }
}

export async function saveDeckToNative(data: DeckData): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    await invoke('save_deck_data', { data });
    return true;
  } catch {
    return false;
  }
}

export async function setNativeWindowMode(mode: ViewMode): Promise<void> {
  if (!isTauriRuntime() || isAndroidDevice()) return;
  try {
    await invoke('set_window_mode', { mode });
  } catch {}
}

export async function setWidgetCompactHeight(height: number): Promise<void> {
  if (!isTauriRuntime() || isAndroidDevice()) return;
  try {
    const win = getCurrentWindow();
    const clamped = Math.max(44, Math.min(245, Math.ceil(height)));
    await win.setSize(new LogicalSize(296, clamped));
  } catch {}
}

export async function setNativeAlwaysOnTop(flag: boolean): Promise<void> {
  if (!isTauriRuntime() || isAndroidDevice()) return;
  try {
    await getCurrentWindow().setAlwaysOnTop(flag);
  } catch {}
}

export async function minimizeNativeWindow(): Promise<void> {
  if (!isTauriRuntime() || isAndroidDevice()) return;
  try {
    await getCurrentWindow().minimize();
  } catch {}
}

export async function closeOrHideNativeWindow(): Promise<void> {
  if (!isTauriRuntime() || isAndroidDevice()) return;
  try {
    await invoke('hide_to_tray');
  } catch {
    try {
      await getCurrentWindow().hide();
    } catch {}
  }
}

export async function setStartupOnBoot(enabled: boolean): Promise<boolean> {
  if (!isTauriRuntime() || isAndroidDevice()) return false;
  try {
    return await invoke<boolean>('set_startup_on_boot', { enabled });
  } catch {
    return false;
  }
}

export async function sendNativeNotification(title: string, body: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const perm = await requestPermission();
      granted = perm === 'granted';
    }
    if (granted) {
      sendNotification({ title, body });
    }
  } catch {}
}

export async function requestAllReminderPermissions(): Promise<boolean> {
  if (!isTauriRuntime()) return true;
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const perm = await requestPermission();
      granted = perm === 'granted';
    }
    if (isAndroidDevice()) {
      try {
        await invoke('request_android_alarm_permission');
      } catch {}
    }
    return granted;
  } catch {
    return false;
  }
}

export async function pinAndroidWidgetToHome(): Promise<boolean> {
  if (!isAndroidDevice()) return false;
  try {
    const bridge = (window as unknown as {
      DDeckAndroid?: { pinWidget?: () => boolean };
    }).DDeckAndroid;
    if (bridge?.pinWidget) {
      return bridge.pinWidget();
    }
    if (isTauriRuntime()) {
      return await invoke<boolean>('pin_android_widget');
    }
    return false;
  } catch {
    return false;
  }
}

export async function pickCustomSoundFile(): Promise<string | null> {
  if (!isTauriRuntime() || isAndroidDevice()) return null;
  try {
    const selected = await openDialog({
      multiple: false,
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'ogg', 'm4a'] }],
    });
    return typeof selected === 'string' ? selected : null;
  } catch {
    return null;
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await openShell(url);
      return;
    } catch {}
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function listenNativeModeSwitch(cb: (mode: ViewMode) => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  try {
    return await listen<ViewMode>('deck:mode-changed', (ev) => {
      if (ev.payload) cb(ev.payload);
    });
  } catch {
    return () => {};
  }
}
