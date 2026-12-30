import React, { useEffect, useState } from 'react';
import type {
  ActiveToastReminder,
  AppSettings,
  DeckData,
  LaunchMode,
  NoteItem,
  TaskItem,
  ThemeKey,
  UpdateInfo,
  ViewMode,
} from './types';
import { THEMES } from './themes';
import { formatLocalDate, loadDeckData, saveDeckData } from './services/storage';
import {
  applyWindowBehaviorSettings,
  claimAutoUpdateCheck,
  closeOrHideNativeWindow,
  consumePendingQuickCapture,
  getInitialViewMode,
  getLaunchMode,
  isAndroidDevice,
  isMsixPackaged,
  listenDataReloaded,
  listenNativeModeSwitch,
  listenQuickCapture,
  minimizeNativeWindow,
  sendNativeNotification,
  setNativeAlwaysOnTop,
  setNativeWindowMode,
  setStartupOnBoot,
  updateGlobalShortcuts,
} from './services/platform';
import { APP_VERSION, checkUpdates } from './services/updater';
import { sfx } from './services/audio';
import { WidgetView } from './components/WidgetView';
import { AppView } from './components/AppView';
import { InstallerView } from './components/InstallerView';
import { NotificationToast } from './components/common/NotificationToast';
import { PatchNoticeModal } from './components/common/PatchNoticeModal';
import { CheckCircle2, RotateCcw, X } from 'lucide-react';

interface UndoState {
  label: string;
  seconds: number;
  prevData: DeckData;
}

export const App: React.FC = () => {
  const [launchMode, setLaunchMode] = useState<LaunchMode>('app');
  const [launchChecked, setLaunchChecked] = useState(false);
  const [data, setData] = useState<DeckData | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('app');
  const [activeToast, setActiveToast] = useState<ActiveToastReminder | null>(null);
  const [autoUpdateInfo, setAutoUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isAutoUpdateOpen, setIsAutoUpdateOpen] = useState(false);
  const [showThankYouBanner, setShowThankYouBanner] = useState(false);
  const [quickCaptureTrigger, setQuickCaptureTrigger] = useState(0);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [isTracking, setIsTracking] = useState<boolean>(false);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let unsubCapture: (() => void) | undefined;
    let unsubReload: (() => void) | undefined;
    let updateTimer: ReturnType<typeof setTimeout> | undefined;

    async function init() {
      const mode = await getLaunchMode();
      setLaunchMode(mode);
      setLaunchChecked(true);

      if (mode === 'install' || mode === 'uninstall') {
        return;
      }

      if (mode === 'updated') {
        setShowThankYouBanner(true);
      }

      const loaded = await loadDeckData();
      setData(loaded);
      sfx.setEnabled(loaded.settings.soundEnabled);
      sfx.setVolume(loaded.settings.soundVolume ?? 90);
      sfx.setPreset(loaded.settings.notificationSound);
      sfx.setCustomSoundPath(loaded.settings.customSoundPath);

      if (!isAndroidDevice()) {
        const fallbackMode: ViewMode =
          mode === 'updated' || loaded.settings.startMode === 'app' ? 'app' : 'widget';
        const resolvedMode = await getInitialViewMode(fallbackMode);
        setViewMode(resolvedMode);
        if (await consumePendingQuickCapture()) {
          setQuickCaptureTrigger((n) => n + 1);
        }
      }

      unsub = await listenNativeModeSwitch((m) => {
        setViewMode(m);
      });
      unsubCapture = await listenQuickCapture(() => {
        setQuickCaptureTrigger((n) => n + 1);
      });
      unsubReload = await listenDataReloaded(async () => {
        const refreshed = await loadDeckData();
        setData(refreshed);
      });

      // Automatic background update check once per session 7 seconds after startup (yields when packaged via Microsoft Store)
      if (mode !== 'updated' && !(await isMsixPackaged()) && (await claimAutoUpdateCheck())) {
        updateTimer = setTimeout(async () => {
          try {
            const info = await checkUpdates();
            if (info && info.available) {
              setAutoUpdateInfo(info);
              if (!isAndroidDevice()) {
                setViewMode('app');
                await setNativeWindowMode('app');
              }
              setIsAutoUpdateOpen(true);
            }
          } catch {}
        }, 7000);
      }
    }
    init();

    return () => {
      if (unsub) unsub();
      if (unsubCapture) unsubCapture();
      if (unsubReload) unsubReload();
      if (updateTimer) clearTimeout(updateTimer);
    };
  }, []);

  useEffect(() => {
    if (!undoState) return;
    const t = setInterval(() => {
      setUndoState((prev) => {
        if (!prev) return null;
        if (prev.seconds <= 1) return null;
        return { ...prev, seconds: prev.seconds - 1 };
      });
    }, 1000);
    return () => clearInterval(t);
  }, [Boolean(undoState)]);

  useEffect(() => {
    if (!data) return;
    sfx.setEnabled(data.settings.soundEnabled);
    sfx.setVolume(data.settings.soundVolume ?? 90);
    sfx.setPreset(data.settings.notificationSound);
    sfx.setCustomSoundPath(data.settings.customSoundPath);
  }, [data?.settings]);

  // Automatic 3-Stage Reminder Engine (-1m, exact time, repeat every minute until done or snoozed)
  useEffect(() => {
    if (!data || !data.settings.notificationsEnabled) return;

    const isQuietNow = (): boolean => {
      if (!data.settings.quietHoursEnabled) return false;
      const [sh, sm] = (data.settings.quietHoursStart || '22:30').split(':').map(Number);
      const [eh, em] = (data.settings.quietHoursEnd || '07:30').split(':').map(Number);
      if ([sh, sm, eh, em].some((n) => isNaN(n))) return false;
      const now = new Date();
      const curMin = now.getHours() * 60 + now.getMinutes();
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      if (startMin <= endMin) {
        return curMin >= startMin && curMin < endMin;
      }
      return curMin >= startMin || curMin < endMin;
    };

    const timer = setInterval(() => {
      if (isQuietNow()) return;
      const now = new Date();
      const snoozeMin = data.settings.snoozeMinutes || 10;
      let mutated = false;

      const updatedTasks = data.tasks.map((task) => {
        if (task.completed || !task.reminderEnabled || !task.dueDate || !task.dueTime) {
          return task;
        }

        const [y, m, d] = task.dueDate.split('-').map(Number);
        const [hh, mm] = task.dueTime.split(':').map(Number);
        if (isNaN(y) || isNaN(m) || isNaN(d) || isNaN(hh) || isNaN(mm)) {
          return task;
        }

        const target = new Date(y, m - 1, d, hh, mm, 0);
        const diffSec = Math.round((target.getTime() - now.getTime()) / 1000);
        const stages = { ...(task.reminderStages || {}) };

        if (diffSec <= 70 && diffSec >= 20 && !stages.pre1) {
          stages.pre1 = true;
          mutated = true;
          sendNativeNotification('D-Deck (Upcoming in 1m)', task.title, {
            taskId: task.id,
            snoozeMinutes: snoozeMin,
          });
          sfx.playReminderChime();
          setActiveToast({
            id: `${task.id}-pre1`,
            taskId: task.id,
            title: task.title,
            subtitle: `Upcoming at ${task.dueTime}`,
            stage: 'pre1',
          });
          return { ...task, reminderStages: stages };
        }

        if (diffSec <= 15 && diffSec >= -35 && !stages.exact) {
          stages.exact = true;
          mutated = true;
          sendNativeNotification('D-Deck Reminder', `${task.title} (${task.dueTime})`, {
            taskId: task.id,
            snoozeMinutes: snoozeMin,
          });
          sfx.playReminderChime();
          setActiveToast({
            id: `${task.id}-exact`,
            taskId: task.id,
            title: task.title,
            subtitle: `Scheduled now (${task.dueTime})`,
            stage: 'exact',
          });
          return { ...task, reminderStages: stages };
        }

        if (diffSec <= -45) {
          const overdueMin = Math.floor(Math.abs(diffSec) / 60);
          if (overdueMin >= 1 && stages.lastMinuteNotified !== overdueMin) {
            stages.lastMinuteNotified = overdueMin;
            mutated = true;
            sendNativeNotification(`D-Deck Reminder (+${overdueMin}m)`, task.title, {
              taskId: task.id,
              snoozeMinutes: snoozeMin,
            });
            sfx.playReminderChime();
            setActiveToast({
              id: `${task.id}-od-${overdueMin}`,
              taskId: task.id,
              title: task.title,
              subtitle: `${overdueMin}m overdue — tap Done or +${snoozeMin}m Snooze`,
              stage: 'overdue',
            });
            return { ...task, reminderStages: stages };
          }
        }

        return task;
      });

      if (mutated) {
        const next = { ...data, tasks: updatedTasks };
        setData(next);
        saveDeckData(next);
      }
    }, 5000);

    return () => clearInterval(timer);
  }, [data]);

  // Live Active Task Time Tracker (ticks +1s into timeSpentMs while playing; persists every 10s)
  const dataRef = React.useRef<DeckData | null>(data);
  dataRef.current = data;
  useEffect(() => {
    if (!isTracking || !activeTaskId) return;
    let ticks = 0;
    const t = setInterval(() => {
      const cur = dataRef.current;
      if (!cur) return;
      ticks += 1;
      const nextTasks = cur.tasks.map((task) =>
        task.id === activeTaskId
          ? { ...task, timeSpentMs: (task.timeSpentMs || 0) + 1000 }
          : task
      );
      const updated = { ...cur, tasks: nextTasks };
      setData(updated);
      if (ticks % 10 === 0) {
        saveDeckData(updated);
      }
    }, 1000);
    return () => {
      clearInterval(t);
      if (dataRef.current) saveDeckData(dataRef.current);
    };
  }, [isTracking, activeTaskId]);

  if (!launchChecked) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0C0D11] text-white text-xs">
        Loading D-Deck...
      </div>
    );
  }

  // Dedicated Translucent Custom Installer & Uninstaller Screen
  if (launchMode === 'install' || launchMode === 'uninstall') {
    return <InstallerView mode={launchMode} />;
  }

  const commitData = (next: DeckData) => {
    setData(next);
    saveDeckData(next);
  };

  if (!data) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0C0D11] text-white text-xs">
        Loading D-Deck...
      </div>
    );
  }

  const activeTheme = THEMES[data.settings.theme] || THEMES.spDark;

  const handleAddList = (name: string, icon: string): string => {
    const id = 'list-' + Date.now();
    const next: DeckData = {
      ...data,
      lists: [...data.lists, { id, name, icon, createdAt: new Date().toISOString() }],
    };
    commitData(next);
    return id;
  };

  const handleDeleteList = (listId: string) => {
    const removed = data.lists.find((l) => l.id === listId);
    setUndoState({
      label: `Deleted list "${removed?.name || 'List'}"`,
      seconds: 5,
      prevData: data,
    });
    const next: DeckData = {
      ...data,
      lists: data.lists.filter((l) => l.id !== listId),
      tasks: data.tasks.filter((t) => t.listId !== listId),
    };
    commitData(next);
  };

  const handleAddTask = (
    listId: string,
    title: string,
    dueDate?: string,
    dueTime?: string,
    extra?: Partial<TaskItem>
  ) => {
    const hasSchedule = Boolean(dueDate || dueTime);
    const resolvedDate = dueDate || (dueTime ? formatLocalDate(new Date()) : undefined);
    const newItem: TaskItem = {
      id: 'task-' + Date.now(),
      listId,
      title,
      completed: false,
      pinned: false,
      createdAt: new Date().toISOString(),
      dueDate: resolvedDate,
      dueTime,
      reminderEnabled: hasSchedule,
      reminderStages: {},
      ...extra,
    };
    commitData({ ...data, tasks: [newItem, ...data.tasks] });
  };

  const handleTogglePlayTask = (taskId: string) => {
    if (activeTaskId === taskId) {
      setIsTracking((prev) => !prev);
    } else {
      setActiveTaskId(taskId);
      setIsTracking(true);
    }
  };

  const handleAddTrackedTime = (taskId: string, deltaMs: number) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, timeSpentMs: (t.timeSpentMs || 0) + deltaMs } : t
        ),
      };
    });
  };

  const handleUpdateTask = (updated: TaskItem) => {
    commitData({
      ...data,
      tasks: data.tasks.map((t) => (t.id === updated.id ? updated : t)),
    });
  };

  const handleAddNote = (title: string, body: string, tag: string, colorIndex: number) => {
    const newNote: NoteItem = {
      id: 'note-' + Date.now(),
      title: title.trim() || 'Untitled Note',
      body: body.trim(),
      tag: tag.trim() || '#general',
      colorIndex,
      createdAt: new Date().toISOString(),
    };
    commitData({ ...data, notes: [newNote, ...(data.notes || [])] });
  };

  const handleUpdateNote = (updated: NoteItem) => {
    commitData({
      ...data,
      notes: (data.notes || []).map((n) => (n.id === updated.id ? updated : n)),
    });
  };

  const handleDeleteNote = (noteId: string) => {
    commitData({
      ...data,
      notes: (data.notes || []).filter((n) => n.id !== noteId),
    });
  };

  const handleToggleTask = (taskId: string) => {
    const nextTasks = data.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            completed: !t.completed,
            completedAt: !t.completed ? new Date().toISOString() : undefined,
          }
        : t
    );
    commitData({ ...data, tasks: nextTasks });
    if (activeToast?.taskId === taskId) {
      setActiveToast(null);
    }
  };

  const handleTogglePin = (taskId: string) => {
    const nextTasks = data.tasks.map((t) =>
      t.id === taskId ? { ...t, pinned: !t.pinned } : t
    );
    commitData({ ...data, tasks: nextTasks });
  };

  const handleReorderTasks = (draggedId: string, targetId: string) => {
    if (draggedId === targetId) return;
    const nextTasks = [...data.tasks];
    const fromIdx = nextTasks.findIndex((t) => t.id === draggedId);
    const toIdx = nextTasks.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = nextTasks.splice(fromIdx, 1);
    nextTasks.splice(toIdx, 0, moved);
    commitData({ ...data, tasks: nextTasks });
  };

  const handleDeleteTask = (taskId: string) => {
    const removed = data.tasks.find((t) => t.id === taskId);
    if (removed) {
      setUndoState({
        label: `Deleted "${removed.title}"`,
        seconds: 5,
        prevData: data,
      });
    }
    commitData({
      ...data,
      tasks: data.tasks.filter((t) => t.id !== taskId),
    });
  };

  const handleClearCompleted = (listId?: string) => {
    const targetCompleted = data.tasks.filter((t) =>
      t.completed && (!listId || listId === '__reminders' ? Boolean(t.dueDate || t.dueTime) : t.listId === listId)
    );
    if (targetCompleted.length === 0) return;
    const removeIds = new Set(targetCompleted.map((t) => t.id));
    setUndoState({
      label: `Cleared ${targetCompleted.length} completed item${targetCompleted.length > 1 ? 's' : ''}`,
      seconds: 5,
      prevData: data,
    });
    commitData({
      ...data,
      tasks: data.tasks.filter((t) => !removeIds.has(t.id)),
    });
  };

  const handleSnoozeTask = (taskId: string, minutes: number) => {
    const target = new Date(Date.now() + minutes * 60 * 1000);
    const dueDate = formatLocalDate(target);
    const hh = String(target.getHours()).padStart(2, '0');
    const mm = String(target.getMinutes()).padStart(2, '0');
    const nextTasks = data.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            dueDate,
            dueTime: `${hh}:${mm}`,
            reminderEnabled: true,
            reminderStages: {},
          }
        : t
    );
    commitData({ ...data, tasks: nextTasks });
    setActiveToast(null);
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    if (partial.alwaysOnTop !== undefined) {
      setNativeAlwaysOnTop(partial.alwaysOnTop);
    }
    if (partial.startupOnBoot !== undefined) {
      setStartupOnBoot(partial.startupOnBoot);
    }
    const mergedSettings = { ...data.settings, ...partial };
    commitData({
      ...data,
      settings: mergedSettings,
    });
    if (
      partial.shortcutToggleWidget !== undefined ||
      partial.shortcutSwitchMode !== undefined ||
      partial.shortcutQuickCapture !== undefined
    ) {
      updateGlobalShortcuts(
        mergedSettings.shortcutToggleWidget,
        mergedSettings.shortcutSwitchMode,
        mergedSettings.shortcutQuickCapture
      );
    }
    if (
      partial.autoHideWidgetOverApps !== undefined ||
      partial.closeBehavior !== undefined ||
      partial.widgetSnapCorner !== undefined ||
      partial.alwaysOnTop !== undefined
    ) {
      setTimeout(() => applyWindowBehaviorSettings(), 50);
    }
  };

  const handleSwitchMode = (mode: ViewMode) => {
    setViewMode(mode);
    setNativeWindowMode(mode);
  };

  const handleTestReminder = () => {
    sfx.playReminderChime();
    sendNativeNotification('D-Deck Test Reminder', 'Automatic reminders & notification sound are working.');
    setActiveToast({
      id: 'test-' + Date.now(),
      taskId: 'test',
      title: 'D-Deck Automatic Reminder',
      subtitle: `Notification theme active (${data.settings.notificationTheme})`,
      stage: 'test',
    });
  };

  return (
    <div className="w-full h-full bg-transparent">
      {viewMode === 'widget' && !isAndroidDevice() ? (
        <WidgetView
          data={data}
          quickCaptureTrigger={quickCaptureTrigger}
          activeTaskId={activeTaskId}
          isTracking={isTracking}
          onTogglePlayTask={handleTogglePlayTask}
          onAddTask={(listId, title, dueDate, dueTime, extra) =>
            handleAddTask(listId, title, dueDate, dueTime, extra)
          }
          onUpdateTask={handleUpdateTask}
          onToggleTask={handleToggleTask}
          onDeleteTask={handleDeleteTask}
          onExpandToApp={() => handleSwitchMode('app')}
          onToggleAlwaysOnTop={() =>
            handleUpdateSettings({ alwaysOnTop: !data.settings.alwaysOnTop })
          }
          onToggleCollapsed={() =>
            handleUpdateSettings({ widgetCollapsed: !data.settings.widgetCollapsed })
          }
          onChangeTheme={(t: ThemeKey) => handleUpdateSettings({ theme: t })}
          onCloseToTray={closeOrHideNativeWindow}
        />
      ) : (
        <AppView
          data={data}
          quickCaptureTrigger={quickCaptureTrigger}
          activeTaskId={activeTaskId}
          isTracking={isTracking}
          onSelectActiveTask={setActiveTaskId}
          onToggleTracking={() => {
            if (activeTaskId) {
              setIsTracking((v) => !v);
            } else {
              const firstPending = data.tasks.find((t) => !t.completed);
              if (firstPending) {
                setActiveTaskId(firstPending.id);
                setIsTracking(true);
              }
            }
          }}
          onTogglePlayTask={handleTogglePlayTask}
          onAddTrackedTime={handleAddTrackedTime}
          onAddList={handleAddList}
          onDeleteList={handleDeleteList}
          onAddTask={handleAddTask}
          onUpdateTask={handleUpdateTask}
          onToggleTask={handleToggleTask}
          onTogglePin={handleTogglePin}
          onReorderTasks={handleReorderTasks}
          onClearCompleted={handleClearCompleted}
          onDeleteTask={handleDeleteTask}
          onAddNote={handleAddNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          onUpdateSettings={handleUpdateSettings}
          onReplaceData={(nextData) => commitData(nextData)}
          onSwitchToWidget={() => handleSwitchMode('widget')}
          onMinimize={minimizeNativeWindow}
          onCloseToTray={closeOrHideNativeWindow}
          onTestReminder={handleTestReminder}
        />
      )}

      {/* 5-Second Undo Snackbar */}
      {undoState && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl shadow-2xl flex items-center gap-3 text-xs"
             style={{
               background: activeTheme.surfaceBg,
               color: activeTheme.text,
               border: `1px solid ${activeTheme.accent}`,
               backdropFilter: `blur(${activeTheme.blurPx}px)`,
             }}>
          <span className="truncate max-w-[200px]">{undoState.label}</span>
          <button
            onClick={() => {
              sfx.playClick();
              commitData(undoState.prevData);
              setUndoState(null);
            }}
            className="px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 shrink-0"
            style={{ background: activeTheme.accent, color: activeTheme.accentText }}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Undo ({undoState.seconds}s)</span>
          </button>
          <button
            onClick={() => setUndoState(null)}
            className="opacity-65 hover:opacity-100 p-0.5"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <NotificationToast
        toast={activeToast}
        notificationTheme={data.settings.notificationTheme}
        activeTheme={activeTheme}
        snoozeMinutes={data.settings.snoozeMinutes || 10}
        onComplete={handleToggleTask}
        onSnooze={handleSnoozeTask}
        onDismiss={() => setActiveToast(null)}
      />

      {/* Automatic Update Popup (Appears 7s after startup on new release) */}
      <PatchNoticeModal
        isOpen={isAutoUpdateOpen}
        updateInfo={autoUpdateInfo}
        theme={activeTheme}
        onClose={() => setIsAutoUpdateOpen(false)}
      />

      {/* Post-Update Celebration Card */}
      {showThankYouBanner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setShowThankYouBanner(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl p-6 text-center space-y-3 shadow-2xl"
            style={{
              background: activeTheme.surfaceBg,
              color: activeTheme.text,
              border: `1px solid ${activeTheme.border}`,
              backdropFilter: `blur(${activeTheme.blurPx}px)`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 mx-auto rounded-xl bg-emerald-400/20 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <h3 className="text-base font-semibold">
              Thank you for installing D-Deck v{APP_VERSION}!
            </h3>
            <p className="text-xs opacity-75">
              Your app has been updated seamlessly with zero data loss. Crafted by Code &amp; Chaos.
            </p>
            <button
              onClick={() => setShowThankYouBanner(false)}
              className="px-5 py-2 rounded-lg text-xs font-semibold"
              style={{ background: activeTheme.accent, color: activeTheme.accentText }}
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
