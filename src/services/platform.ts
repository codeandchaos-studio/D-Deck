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

export const STORE_PRODUCT_ID = '9P1PFNB1KKRX';
export const STORE_PDP_URI = 'ms-windows-store://pdp/?productid=9P1PFNB1KKRX';
export const STORE_WEB_URL = 'https://apps.microsoft.com/detail/9P1PFNB1KKRX';

let cachedMsixPackaged: boolean | null = null;

export async function isMsixPackaged(): Promise<boolean> {
  if (!isTauriRuntime() || isAndroidDevice()) return false;
  if (cachedMsixPackaged !== null) return cachedMsixPackaged;
  try {
    cachedMsixPackaged = await invoke<boolean>('is_msix_packaged');
    return cachedMsixPackaged;
  } catch {
    cachedMsixPackaged = false;
    return false;
  }
}

export async function openMicrosoftStorePage(): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await openShell(STORE_PDP_URI);
      return;
    } catch {}
  }
  await openExternalUrl(STORE_WEB_URL);
}

export async function getLaunchMode(): Promise<LaunchMode> {
  if (!isTauriRuntime() || isAndroidDevice()) return 'app';
  try {
    return await invoke<LaunchMode>('get_launch_mode');
  } catch {
    return 'app';
  }
}

export async function getInitialViewMode(fallback: ViewMode): Promise<ViewMode> {
  if (!isTauriRuntime() || isAndroidDevice()) return 'app';
  try {
    const mode = await invoke<string>('get_initial_view_mode');
    return mode === 'widget' ? 'widget' : 'app';
  } catch {
    return fallback;
  }
}

export async function claimAutoUpdateCheck(): Promise<boolean> {
  if (!isTauriRuntime() || isAndroidDevice()) return true;
  try {
    return await invoke<boolean>('claim_auto_update_check');
  } catch {
    return true;
  }
}

export async function consumePendingQuickCapture(): Promise<boolean> {
  if (!isTauriRuntime() || isAndroidDevice()) return false;
  try {
    return await invoke<boolean>('consume_pending_quick_capture');
  } catch {
    return false;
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
  if (await isMsixPackaged()) {
    await openMicrosoftStorePage();
    return true;
  }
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

export function installDownloadedAndroidApk(): boolean {
  if (!isAndroidDevice()) return false;
  try {
    const bridge = (window as unknown as {
      DDeckAndroid?: { installDownloadedApk?: () => boolean };
    }).DDeckAndroid;
    return bridge?.installDownloadedApk ? bridge.installDownloadedApk() : false;
  } catch {
    return false;
  }
}

export async function sendNativeNotification(
  title: string,
  body: string,
  opts?: { taskId?: string; snoozeMinutes?: number }
): Promise<void> {
  if (!isTauriRuntime()) return;
  if (!isAndroidDevice() && opts?.taskId) {
    try {
      const ok = await invoke<boolean>('send_windows_action_notification', {
        title,
        body,
        taskId: opts.taskId,
        snoozeMinutes: opts.snoozeMinutes ?? 10,
      });
      if (ok) return;
    } catch {}
  }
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
      const bridge = (window as unknown as {
        DDeckAndroid?: { requestExactAlarmAndInstallPermissions?: () => boolean };
      }).DDeckAndroid;
      if (bridge?.requestExactAlarmAndInstallPermissions) {
        const exactOk = bridge.requestExactAlarmAndInstallPermissions();
        return granted && exactOk;
      }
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

export interface CustomSoundChoice {
  path: string;
  name: string;
}

export interface DataStorageInfo {
  dataFilePath: string;
  legacyFound: boolean;
  backupCount: number;
}

export async function pickCustomSoundFile(): Promise<CustomSoundChoice | null> {
  if (!isTauriRuntime() || isAndroidDevice()) return null;
  try {
    const selected = await openDialog({
      multiple: false,
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'] }],
    });
    if (typeof selected !== 'string' || !selected) return null;
    try {
      const saved = await invoke<CustomSoundChoice>('save_custom_sound', { sourcePath: selected });
      return saved;
    } catch {
      const name = selected.split(/[\\/]/).pop() || 'Custom Audio';
      return { path: selected, name };
    }
  } catch {
    return null;
  }
}

export async function readCustomSoundData(path: string): Promise<string | null> {
  if (!isTauriRuntime() || isAndroidDevice() || !path) return null;
  try {
    return await invoke<string>('read_custom_sound_data', { path });
  } catch {
    return null;
  }
}

export async function pickSyncFolder(): Promise<string | null> {
  if (!isTauriRuntime() || isAndroidDevice()) return null;
  try {
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: 'Choose D-Deck Backup / Sync Folder',
    });
    return typeof selected === 'string' && selected ? selected : null;
  } catch {
    return null;
  }
}

export async function importLegacyV2Data(): Promise<DeckData | null> {
  if (!isTauriRuntime() || isAndroidDevice()) return null;
  try {
    return await invoke<DeckData | null>('import_legacy_v2_data');
  } catch {
    return null;
  }
}

export async function getDataStorageInfo(): Promise<DataStorageInfo | null> {
  if (!isTauriRuntime() || isAndroidDevice()) return null;
  try {
    return await invoke<DataStorageInfo>('get_data_storage_info');
  } catch {
    return null;
  }
}

export async function updateGlobalShortcuts(
  toggleWidget: string,
  switchMode: string,
  quickCapture: string
): Promise<boolean> {
  if (!isTauriRuntime() || isAndroidDevice()) return false;
  try {
    return await invoke<boolean>('update_global_shortcuts', {
      toggleWidget,
      switchMode,
      quickCapture,
    });
  } catch {
    return false;
  }
}

export async function applyWindowBehaviorSettings(): Promise<void> {
  if (!isTauriRuntime() || isAndroidDevice()) return;
  try {
    await invoke('sync_runtime_settings');
  } catch {}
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

export async function listenQuickCapture(cb: () => void): Promise<() => void> {
  const domHandler = () => cb();
  if (typeof window !== 'undefined') {
    window.addEventListener('ddeck:quick-capture', domHandler);
  }
  let tauriUnlisten = () => {};
  if (isTauriRuntime()) {
    try {
      tauriUnlisten = await listen('deck:quick-capture', () => cb());
    } catch {}
  }
  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('ddeck:quick-capture', domHandler);
    }
    tauriUnlisten();
  };
}

export async function listenDataReloaded(cb: () => void): Promise<() => void> {
  const domHandler = () => cb();
  if (typeof window !== 'undefined') {
    window.addEventListener('ddeck:android-data-updated', domHandler);
  }
  let tauriUnlisten = () => {};
  if (isTauriRuntime()) {
    try {
      tauriUnlisten = await listen('deck:data-reloaded', () => cb());
    } catch {}
  }
  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('ddeck:android-data-updated', domHandler);
    }
    tauriUnlisten();
  };
}
