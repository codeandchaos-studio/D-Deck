import React, { useEffect, useState } from 'react';
import type { ActiveToastReminder, AppSettings, DeckData, TaskItem, ThemeKey, ViewMode } from './types';
import { THEMES } from './themes';
import { loadDeckData, saveDeckData } from './services/storage';
import {
  closeOrHideNativeWindow,
  isAndroidDevice,
  listenNativeModeSwitch,
  minimizeNativeWindow,
  sendNativeNotification,
  setNativeAlwaysOnTop,
  setNativeWindowMode,
  setStartupOnBoot,
} from './services/platform';
import { sfx } from './services/audio';
import { WidgetView } from './components/WidgetView';
import { AppView } from './components/AppView';
import { NotificationToast } from './components/common/NotificationToast';

export const App: React.FC = () => {
  const [data, setData] = useState<DeckData | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(isAndroidDevice() ? 'app' : 'app');
  const [activeToast, setActiveToast] = useState<ActiveToastReminder | null>(null);

  useEffect(() => {
    let unsub: (() => void) | undefined;

    async function init() {
      const loaded = await loadDeckData();
      setData(loaded);
      sfx.setEnabled(loaded.settings.soundEnabled);
      sfx.setPreset(loaded.settings.notificationSound);
      sfx.setCustomSoundPath(loaded.settings.customSoundPath);

      unsub = await listenNativeModeSwitch((mode) => {
        setViewMode(mode);
      });
    }
    init();

    return () => {
      if (unsub) unsub();
    };
  }, []);

  // Sync audio service whenever settings change
  useEffect(() => {
    if (!data) return;
    sfx.setEnabled(data.settings.soundEnabled);
    sfx.setPreset(data.settings.notificationSound);
    sfx.setCustomSoundPath(data.settings.customSoundPath);
  }, [data?.settings]);

  // Automatic 3-Stage Reminder Engine (-1m, exact time, repeat every minute until done or snoozed)
  useEffect(() => {
    if (!data || !data.settings.notificationsEnabled) return;

    const timer = setInterval(() => {
      const now = new Date();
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

        // Stage 1: 1 minute before
        if (diffSec <= 70 && diffSec >= 20 && !stages.pre1) {
          stages.pre1 = true;
          mutated = true;
          const subtitle = `Upcoming at ${task.dueTime}`;
          sendNativeNotification('D-Deck (Upcoming in 1m)', task.title);
          sfx.playReminderChime();
          setActiveToast({
            id: `${task.id}-pre1`,
            taskId: task.id,
            title: task.title,
            subtitle,
            stage: 'pre1',
          });
          return { ...task, reminderStages: stages };
        }

        // Stage 2: Exact time
        if (diffSec <= 15 && diffSec >= -35 && !stages.exact) {
          stages.exact = true;
          mutated = true;
          const subtitle = `Scheduled now (${task.dueTime})`;
          sendNativeNotification('D-Deck Reminder', `${task.title} (${task.dueTime})`);
          sfx.playReminderChime();
          setActiveToast({
            id: `${task.id}-exact`,
            taskId: task.id,
            title: task.title,
            subtitle,
            stage: 'exact',
          });
          return { ...task, reminderStages: stages };
        }

        // Stage 3: Repeat every minute while pending
        if (diffSec <= -45) {
          const overdueMin = Math.floor(Math.abs(diffSec) / 60);
          if (overdueMin >= 1 && stages.lastMinuteNotified !== overdueMin) {
            stages.lastMinuteNotified = overdueMin;
            mutated = true;
            const subtitle = `${overdueMin}m overdue — tap Done or +10m Snooze`;
            sendNativeNotification(`D-Deck Reminder (+${overdueMin}m)`, task.title);
            sfx.playReminderChime();
            setActiveToast({
              id: `${task.id}-od-${overdueMin}`,
              taskId: task.id,
              title: task.title,
              subtitle,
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

  const activeTheme = THEMES[data.settings.theme] || THEMES.obsidian;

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
    const next: DeckData = {
      ...data,
      lists: data.lists.filter((l) => l.id !== listId),
      tasks: data.tasks.filter((t) => t.listId !== listId),
    };
    commitData(next);
  };

  const handleAddTask = (listId: string, title: string, dueDate?: string, dueTime?: string) => {
    const hasSchedule = Boolean(dueDate || dueTime);
    const resolvedDate = dueDate || (dueTime ? new Date().toISOString().split('T')[0] : undefined);
    const newItem: TaskItem = {
      id: 'task-' + Date.now(),
      listId,
      title,
      completed: false,
      createdAt: new Date().toISOString(),
      dueDate: resolvedDate,
      dueTime,
      reminderEnabled: hasSchedule,
      reminderStages: {},
    };
    commitData({ ...data, tasks: [newItem, ...data.tasks] });
  };

  const handleUpdateTask = (updated: TaskItem) => {
    commitData({
      ...data,
      tasks: data.tasks.map((t) => (t.id === updated.id ? updated : t)),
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

  const handleDeleteTask = (taskId: string) => {
    commitData({
      ...data,
      tasks: data.tasks.filter((t) => t.id !== taskId),
    });
  };

  const handleSnoozeTask = (taskId: string, minutes: number) => {
    const target = new Date(Date.now() + minutes * 60 * 1000);
    const dueDate = target.toISOString().split('T')[0];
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
    commitData({
      ...data,
      settings: { ...data.settings, ...partial },
    });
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
          onAddTask={(listId, title) => handleAddTask(listId, title)}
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
          onAddList={handleAddList}
          onDeleteList={handleDeleteList}
          onAddTask={handleAddTask}
          onUpdateTask={handleUpdateTask}
          onToggleTask={handleToggleTask}
          onDeleteTask={handleDeleteTask}
          onUpdateSettings={handleUpdateSettings}
          onSwitchToWidget={() => handleSwitchMode('widget')}
          onMinimize={minimizeNativeWindow}
          onCloseToTray={closeOrHideNativeWindow}
          onTestReminder={handleTestReminder}
        />
      )}

      <NotificationToast
        toast={activeToast}
        notificationTheme={data.settings.notificationTheme}
        activeTheme={activeTheme}
        onComplete={handleToggleTask}
        onSnooze={handleSnoozeTask}
        onDismiss={() => setActiveToast(null)}
      />
    </div>
  );
};
