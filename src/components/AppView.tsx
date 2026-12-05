import React, { useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Info,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  DeckData,
  NotificationTheme,
  ReminderSoundPreset,
  TaskItem,
  ThemeKey,
  UpdateInfo,
} from '../types';
import { THEMES, THEME_LIST } from '../themes';
import { DDeckLogo } from './common/DDeckLogo';
import { ThreeAmbientCanvas } from './ThreeAmbientCanvas';
import { PatchNoticeModal } from './common/PatchNoticeModal';
import { APP_VERSION, checkUpdates } from '../services/updater';
import { exportDataAsJSON } from '../services/storage';
import {
  isAndroidDevice,
  openExternalUrl,
  pickCustomSoundFile,
  pinAndroidWidgetToHome,
  requestAllReminderPermissions,
} from '../services/platform';
import { sfx } from '../services/audio';

interface AppViewProps {
  data: DeckData;
  onAddList: (name: string, icon: string) => string;
  onDeleteList: (listId: string) => void;
  onAddTask: (listId: string, title: string, dueDate?: string, dueTime?: string) => void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onSwitchToWidget: () => void;
  onMinimize: () => void;
  onCloseToTray: () => void;
  onTestReminder: () => void;
}

const LIST_ICONS = ['📋', '🎬', '📚', '🛒', '💼', '🎯', '🎵', '✈️', '🏠', '💡'];

export const AppView: React.FC<AppViewProps> = ({
  data,
  onAddList,
  onDeleteList,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onUpdateSettings,
  onSwitchToWidget,
  onMinimize,
  onCloseToTray,
  onTestReminder,
}) => {
  const [activeTab, setActiveTab] = useState<string>(data.lists[0]?.id || 'inbox');
  const [searchQuery, setSearchQuery] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showOptionalTime, setShowOptionalTime] = useState(false);
  const [optDate, setOptDate] = useState('');
  const [optTime, setOptTime] = useState('');

  // New List Creator
  const [isAddingList, setIsAddingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListIcon, setNewListIcon] = useState('🎬');

  // Inline Task Edit
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');

  // Updates
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest' | 'available'>('idle');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isPatchModalOpen, setIsPatchModalOpen] = useState(false);
  const [androidStatusMsg, setAndroidStatusMsg] = useState('');

  const theme = THEMES[data.settings.theme] || THEMES.obsidian;
  const isMobile = isAndroidDevice();

  const currentList = data.lists.find((l) => l.id === activeTab);
  const isRemindersView = activeTab === '__reminders';
  const isSettingsView = activeTab === '__settings';
  const isAboutView = activeTab === '__about';

  const visibleTasks = data.tasks.filter((t) => {
    if (isRemindersView) {
      if (!t.dueDate && !t.dueTime) return false;
    } else if (currentList) {
      if (t.listId !== currentList.id) return false;
    }

    if (searchQuery.trim()) {
      return t.title.toLowerCase().includes(searchQuery.trim().toLowerCase());
    }
    return true;
  });

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    sfx.playClick();
    const createdId = onAddList(newListName.trim(), newListIcon);
    setNewListName('');
    setIsAddingList(false);
    setActiveTab(createdId);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    sfx.playClick();
    const targetListId = currentList?.id || data.lists[0]?.id || 'inbox';
    const d = showOptionalTime && optDate ? optDate : isRemindersView ? new Date().toISOString().split('T')[0] : undefined;
    const tm = showOptionalTime && optTime ? optTime : undefined;
    onAddTask(targetListId, newTaskTitle.trim(), d, tm);
    setNewTaskTitle('');
    setOptDate('');
    setOptTime('');
    setShowOptionalTime(false);
  };

  const startEditTask = (task: TaskItem) => {
    sfx.playClick();
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDate(task.dueDate || '');
    setEditTime(task.dueTime || '');
  };

  const saveEditTask = (task: TaskItem) => {
    if (!editTitle.trim()) return;
    sfx.playClick();
    onUpdateTask({
      ...task,
      title: editTitle.trim(),
      dueDate: editDate || undefined,
      dueTime: editTime || undefined,
      reminderEnabled: Boolean(editDate || editTime),
      reminderStages: {},
    });
    setEditingTaskId(null);
  };

  const handleManualUpdateCheck = async () => {
    sfx.playClick();
    setUpdateStatus('checking');
    const info = await checkUpdates();
    setUpdateInfo(info);
    if (info.available) {
      setUpdateStatus('available');
      setIsPatchModalOpen(true);
    } else {
      setUpdateStatus('latest');
    }
  };

  const handlePickSound = async () => {
    const path = await pickCustomSoundFile();
    if (path) {
      onUpdateSettings({
        customSoundPath: path,
        notificationSound: 'custom',
      });
      sfx.playReminderChime(path, 'custom');
    }
  };

  const handlePinAndroidWidget = async () => {
    sfx.playClick();
    await requestAllReminderPermissions();
    const ok = await pinAndroidWidgetToHome();
    setAndroidStatusMsg(
      ok
        ? 'Widget pin prompt opened! Confirm on your home screen.'
        : 'Open your Home Screen → Long Press → Widgets → D-Deck to place on Home or Lock screen.'
    );
  };

  const handleGrantPermissions = async () => {
    sfx.playClick();
    const granted = await requestAllReminderPermissions();
    setAndroidStatusMsg(
      granted
        ? 'Notification & reminder permissions active!'
        : 'Please enable Notifications & Alarms in Android App Settings.'
    );
  };

  return (
    <div
      className="relative w-full h-full flex flex-col md:flex-row overflow-hidden transition-colors duration-200 md:rounded-2xl"
      style={{
        background: theme.surfaceBg,
        color: theme.text,
        border: isMobile ? 'none' : `1px solid ${theme.border}`,
        backdropFilter: `blur(${theme.blurPx}px) saturate(145%)`,
      }}
    >
      <ThreeAmbientCanvas
        colorA={theme.threeColorA}
        colorB={theme.threeColorB}
        opacity={theme.isLight ? 0.08 : 0.16}
      />

      {/* ========================================================= */}
      {/* DESKTOP WINDOWS SIDEBAR                                   */}
      {/* ========================================================= */}
      <aside
        className="hidden md:flex relative z-10 w-60 flex-col justify-between p-3.5 border-r shrink-0"
        style={{ background: theme.sidebarBg, borderColor: theme.border }}
      >
        <div className="space-y-4 overflow-y-auto pr-0.5">
          {/* App Brand */}
          <div data-tauri-drag-region className="flex items-center justify-between px-1.5 pt-1 cursor-move">
            <DDeckLogo size="md" showText textColor={theme.text} />
            <span
              className="text-[10px] px-1.5 py-0.5 rounded font-medium"
              style={{ background: theme.cardBg, border: `1px solid ${theme.border}`, color: theme.mutedText }}
            >
              v{APP_VERSION}
            </span>
          </div>

          {/* Search */}
          <div
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg"
            style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
          >
            <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lists..."
              className="w-full bg-transparent text-xs focus:outline-none"
              style={{ color: theme.text }}
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-xs opacity-60 hover:opacity-100">
                ×
              </button>
            )}
          </div>

          {/* Views */}
          <div className="space-y-1 text-xs">
            <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider opacity-50">
              Views
            </div>
            <button
              onClick={() => {
                sfx.playClick();
                setActiveTab('__reminders');
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-medium transition-all"
              style={{
                background: isRemindersView ? theme.cardHoverBg : 'transparent',
                border: isRemindersView ? `1px solid ${theme.border}` : '1px solid transparent',
              }}
            >
              <span className="flex items-center gap-2">
                <Bell className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                <span>Reminders</span>
              </span>
              <span className="text-[11px] opacity-60 tabular-nums">
                {data.tasks.filter((t) => t.dueDate || t.dueTime).length}
              </span>
            </button>
          </div>

          {/* Custom Lists */}
          <div className="space-y-1 text-xs">
            <div className="flex items-center justify-between px-2 pb-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider opacity-50">
                Lists
              </span>
              <button
                onClick={() => {
                  sfx.playClick();
                  setIsAddingList(!isAddingList);
                }}
                className="p-0.5 rounded opacity-70 hover:opacity-100"
                title="Create new list"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {isAddingList && (
              <form
                onSubmit={handleCreateList}
                className="p-2 rounded-lg space-y-2 mb-1.5"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <div className="flex flex-wrap gap-1">
                  {LIST_ICONS.map((ic) => (
                    <button
                      type="button"
                      key={ic}
                      onClick={() => setNewListIcon(ic)}
                      className="w-6 h-6 rounded flex items-center justify-center text-xs"
                      style={{
                        background: newListIcon === ic ? theme.accent : 'transparent',
                      }}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  autoFocus
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="List name (e.g. Movies)"
                  className="w-full px-2 py-1 rounded text-xs focus:outline-none"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                />
                <div className="flex gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setIsAddingList(false)}
                    className="flex-1 py-1 rounded opacity-70 hover:opacity-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-1 rounded font-semibold"
                    style={{ background: theme.accent, color: theme.accentText }}
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            {data.lists.map((list) => {
              const isSelected = activeTab === list.id;
              const count = data.tasks.filter((t) => t.listId === list.id).length;
              return (
                <div
                  key={list.id}
                  onClick={() => {
                    sfx.playClick();
                    setActiveTab(list.id);
                  }}
                  className="group w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-medium cursor-pointer transition-all"
                  style={{
                    background: isSelected ? theme.cardHoverBg : 'transparent',
                    border: isSelected ? `1px solid ${theme.border}` : '1px solid transparent',
                  }}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span>{list.icon}</span>
                    <span className="truncate">{list.name}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {list.id !== 'inbox' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.playClick();
                          onDeleteList(list.id);
                          if (activeTab === list.id) setActiveTab('inbox');
                        }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 text-rose-400"
                        title="Delete list"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                    <span className="text-[11px] opacity-60 tabular-nums">{count}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="pt-3 border-t space-y-1 text-xs" style={{ borderColor: theme.border }}>
          <button
            onClick={() => {
              sfx.playClick();
              setActiveTab('__settings');
            }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg font-medium transition-all"
            style={{
              background: isSettingsView ? theme.cardHoverBg : 'transparent',
              border: isSettingsView ? `1px solid ${theme.border}` : '1px solid transparent',
            }}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>App Settings</span>
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              setActiveTab('__about');
            }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg font-medium transition-all"
            style={{
              background: isAboutView ? theme.cardHoverBg : 'transparent',
              border: isAboutView ? `1px solid ${theme.border}` : '1px solid transparent',
            }}
          >
            <Info className="w-3.5 h-3.5" />
            <span>About D-Deck</span>
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              onSwitchToWidget();
            }}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg font-medium mt-1 transition-all"
            style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Desktop Widget</span>
          </button>
        </div>
      </aside>

      {/* ========================================================= */}
      {/* MAIN CONTENT AREA (WINDOWS DESKTOP & ANDROID MOBILE)      */}
      {/* ========================================================= */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Mobile Header (Android) */}
        <div
          className="flex md:hidden items-center justify-between px-4 pt-3 pb-2 border-b"
          style={{ borderColor: theme.border, background: theme.sidebarBg }}
        >
          <DDeckLogo size="sm" showText textColor={theme.text} />
          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePinAndroidWidget}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1"
              style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
            >
              <Smartphone className="w-3 h-3" style={{ color: theme.accent }} />
              <span>Widget</span>
            </button>
            <button
              onClick={() => {
                sfx.playClick();
                setActiveTab(isSettingsView ? data.lists[0]?.id || 'inbox' : '__settings');
              }}
              className="p-1.5 rounded-md"
              style={{ background: isSettingsView ? theme.accent : theme.cardBg, color: isSettingsView ? theme.accentText : theme.text }}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                sfx.playClick();
                setActiveTab(isAboutView ? data.lists[0]?.id || 'inbox' : '__about');
              }}
              className="p-1.5 rounded-md"
              style={{ background: isAboutView ? theme.accent : theme.cardBg, color: isAboutView ? theme.accentText : theme.text }}
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile List Chips */}
        <div
          className="flex md:hidden items-center gap-1.5 px-4 py-2 overflow-x-auto border-b text-xs"
          style={{ borderColor: theme.border }}
        >
          {data.lists.map((l) => (
            <button
              key={l.id}
              onClick={() => {
                sfx.playClick();
                setActiveTab(l.id);
              }}
              className="shrink-0 px-3 py-1 rounded-full font-medium"
              style={{
                background: activeTab === l.id ? theme.accent : theme.cardBg,
                color: activeTab === l.id ? theme.accentText : theme.text,
                border: `1px solid ${theme.border}`,
              }}
            >
              {l.icon} {l.name}
            </button>
          ))}
          <button
            onClick={() => {
              sfx.playClick();
              setActiveTab('__reminders');
            }}
            className="shrink-0 px-3 py-1 rounded-full font-medium"
            style={{
              background: isRemindersView ? theme.accent : theme.cardBg,
              color: isRemindersView ? theme.accentText : theme.text,
              border: `1px solid ${theme.border}`,
            }}
          >
            🔔 Reminders
          </button>
          <button
            onClick={() => {
              sfx.playClick();
              setIsAddingList(!isAddingList);
            }}
            className="shrink-0 px-2.5 py-1 rounded-full font-medium"
            style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
          >
            + List
          </button>
        </div>

        {/* Mobile Inline New List Form */}
        {isAddingList && (
          <form
            onSubmit={handleCreateList}
            className="flex md:hidden items-center gap-2 px-4 py-2 border-b"
            style={{ borderColor: theme.border, background: theme.cardBg }}
          >
            <select
              value={newListIcon}
              onChange={(e) => setNewListIcon(e.target.value)}
              className="bg-transparent text-sm"
            >
              {LIST_ICONS.map((ic) => (
                <option key={ic} value={ic}>{ic}</option>
              ))}
            </select>
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="New list name..."
              className="flex-1 px-2.5 py-1 rounded text-xs focus:outline-none"
              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
            />
            <button
              type="submit"
              className="px-3 py-1 rounded text-xs font-semibold"
              style={{ background: theme.accent, color: theme.accentText }}
            >
              Add
            </button>
          </form>
        )}

        {/* Desktop Titlebar */}
        <div
          data-tauri-drag-region
          className="hidden md:flex items-center justify-between px-6 py-3.5 border-b cursor-move"
          style={{ borderColor: theme.border }}
        >
          <div>
            <h1 className="text-base font-semibold tracking-tight">
              {isSettingsView
                ? '⚙ App Settings'
                : isAboutView
                ? 'About D-Deck'
                : isRemindersView
                ? '🔔 Scheduled Reminders'
                : `${currentList?.icon || '📋'} ${currentList?.name || 'Quick Tasks'}`}
            </h1>
            <p className="text-[11px]" style={{ color: theme.mutedText }}>
              {isSettingsView
                ? 'Themes, automatic reminders & notification banner appearance'
                : isAboutView
                ? 'Built by Code & Chaos — We Built Stuff'
                : isRemindersView
                ? 'Tasks with scheduled date or time reminders'
                : 'Simple list — type an item and click tick when done'}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onTestReminder}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 mr-2"
              style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              title="Test reminder notification"
            >
              <Bell className="w-3 h-3" style={{ color: theme.accent }} />
              <span>Test Reminder</span>
            </button>
            <button
              onClick={onMinimize}
              className="p-1.5 rounded-md opacity-70 hover:opacity-100"
              title="Minimize"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={onCloseToTray}
              className="p-1.5 rounded-md opacity-70 hover:opacity-100 hover:text-rose-400"
              title="Hide to tray"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* VIEW 1: APP SETTINGS                                      */}
        {/* ========================================================= */}
        {isSettingsView && (
          <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-5">
            <div className="max-w-2xl space-y-5">
              {/* 12 Themes Selector */}
              <section
                className="p-4 rounded-xl space-y-3"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <div>
                  <h3 className="text-sm font-semibold">App &amp; Widget Theme</h3>
                  <p className="text-xs" style={{ color: theme.mutedText }}>
                    Applies immediately across Windows App, Desktop Widget, and Android.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {THEME_LIST.map((t) => {
                    const active = data.settings.theme === t.key;
                    return (
                      <button
                        key={t.key}
                        onClick={() => {
                          sfx.playClick();
                          onUpdateSettings({ theme: t.key as ThemeKey });
                        }}
                        className="px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-all text-left"
                        style={{
                          background: active ? t.accent : theme.inputBg,
                          color: active ? t.accentText : theme.text,
                          border: `1px solid ${active ? t.accent : theme.border}`,
                        }}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                          style={{ background: t.surfaceBg }}
                        />
                        <span className="truncate">{t.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Notification & Reminder Settings */}
              <section
                className="p-4 rounded-xl space-y-3.5"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold">Reminders &amp; Notification Theme</h3>
                    <p className="text-xs" style={{ color: theme.mutedText }}>
                      Automatic alerts at -1m, exact scheduled time, and repeat snooze.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      sfx.playClick();
                      onUpdateSettings({ notificationsEnabled: !data.settings.notificationsEnabled });
                    }}
                    className="px-3 py-1 rounded-lg text-xs font-semibold"
                    style={{
                      background: data.settings.notificationsEnabled ? theme.accent : theme.inputBg,
                      color: data.settings.notificationsEnabled ? theme.accentText : theme.text,
                      border: `1px solid ${theme.border}`,
                    }}
                  >
                    {data.settings.notificationsEnabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                      Notification Banner Theme
                    </label>
                    <select
                      value={data.settings.notificationTheme}
                      onChange={(e) =>
                        onUpdateSettings({ notificationTheme: e.target.value as NotificationTheme })
                      }
                      className="w-full px-3 py-2 rounded-lg focus:outline-none"
                      style={{
                        background: theme.inputBg,
                        color: theme.text,
                        border: `1px solid ${theme.border}`,
                      }}
                    >
                      <option value="match" style={{ background: '#18181B', color: '#FAFAFA' }}>Match App Theme</option>
                      <option value="amber" style={{ background: '#18181B', color: '#FAFAFA' }}>Fluent Amber Alert</option>
                      <option value="clean" style={{ background: '#18181B', color: '#FAFAFA' }}>Minimal Clean White</option>
                      <option value="dark" style={{ background: '#18181B', color: '#FAFAFA' }}>High-Contrast Dark</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                      Reminder Chime Sound
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={data.settings.notificationSound}
                        onChange={(e) => {
                          const preset = e.target.value as ReminderSoundPreset;
                          onUpdateSettings({ notificationSound: preset });
                          sfx.playReminderChime(data.settings.customSoundPath, preset);
                        }}
                        className="flex-1 px-3 py-2 rounded-lg focus:outline-none"
                        style={{
                          background: theme.inputBg,
                          color: theme.text,
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        <option value="fluent" style={{ background: '#18181B', color: '#FAFAFA' }}>Soft Fluent Chime</option>
                        <option value="crystal" style={{ background: '#18181B', color: '#FAFAFA' }}>Crystal Bell</option>
                        <option value="pulse" style={{ background: '#18181B', color: '#FAFAFA' }}>Retro Pulse</option>
                        <option value="custom" style={{ background: '#18181B', color: '#FAFAFA' }}>Custom Audio File</option>
                      </select>
                      {!isMobile && (
                        <button
                          onClick={handlePickSound}
                          className="p-2 rounded-lg"
                          style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                          title="Choose custom audio file"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() =>
                      onUpdateSettings({ soundEnabled: !data.settings.soundEnabled })
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                  >
                    <Volume2 className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                    <span>Sound: {data.settings.soundEnabled ? 'ON' : 'Muted'}</span>
                  </button>

                  <button
                    onClick={onTestReminder}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                    style={{ background: theme.accent, color: theme.accentText }}
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Preview Notification</span>
                  </button>
                </div>
              </section>

              {/* Android Widget & Permissions */}
              <section
                className="p-4 rounded-xl space-y-3"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <div>
                  <h3 className="text-sm font-semibold">Android Home &amp; Lock Screen Widget</h3>
                  <p className="text-xs" style={{ color: theme.mutedText }}>
                    Add D-Deck to your Android wallpaper or widget tray and enable exact alarm alerts.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={handlePinAndroidWidget}
                    className="px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5"
                    style={{ background: theme.accent, color: theme.accentText }}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Add Widget to Home / Lock Screen</span>
                  </button>
                  <button
                    onClick={handleGrantPermissions}
                    className="px-3.5 py-2 rounded-lg font-medium border"
                    style={{ background: theme.inputBg, borderColor: theme.border }}
                  >
                    Grant Notification &amp; Alarm Permissions
                  </button>
                </div>
                {androidStatusMsg && (
                  <p className="text-xs font-medium" style={{ color: theme.accent }}>
                    {androidStatusMsg}
                  </p>
                )}
              </section>

              {/* Desktop & Data */}
              <section
                className="p-4 rounded-xl flex flex-wrap items-center justify-between gap-3"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <div className="text-xs">
                  <div className="font-semibold text-sm">Local Offline Backup</div>
                  <div style={{ color: theme.mutedText }}>
                    Export all lists, tasks, and preferences as JSON anytime.
                  </div>
                </div>
                <button
                  onClick={() => {
                    sfx.playClick();
                    exportDataAsJSON(data);
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
              </section>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* VIEW 2: ABOUT D-DECK (Preserving Exact Heritage & Data)   */}
        {/* ========================================================= */}
        {isAboutView && (
          <div className="flex-1 overflow-y-auto p-5 md:p-6">
            <div
              className="max-w-2xl p-6 rounded-2xl space-y-5"
              style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <DDeckLogo size="lg" variant="full" />
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-bold">D-Deck</h2>
                    <span
                      className="px-2.5 py-0.5 rounded-md text-[10px] font-semibold"
                      style={{ background: theme.accent, color: theme.accentText }}
                    >
                      v{APP_VERSION} Stable
                    </span>
                  </div>
                  <p className="text-xs mt-1" style={{ color: theme.mutedText }}>
                    Personal Command HUD &amp; Lightweight List App for Windows &amp; Android
                  </p>
                  <button
                    type="button"
                    onClick={() => openExternalUrl('https://codeandchaos.dpdns.org/')}
                    className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1 rounded-lg text-xs font-semibold transition-opacity hover:opacity-90"
                    style={{
                      background: theme.inputBg,
                      border: `1px solid ${theme.border}`,
                      color: theme.accent,
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Team Code &amp; Chaos • We Built Stuff</span>
                  </button>
                </div>
              </div>

              <p className="text-xs leading-relaxed pt-3 border-t" style={{ borderColor: theme.border }}>
                D-Deck is an uncompromising, distraction-free personal task &amp; list command center built specifically for developers, gamers, and focused professionals. Engineered without cloud dependencies, telemetries, or subscriptions, it gives you full ownership over your daily lists and automatic reminders with 100% offline local persistence.
              </p>

              {/* Release & Architecture Specs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div
                  className="p-3 rounded-xl flex flex-col justify-between"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <div>
                    <span className="text-[10px] uppercase tracking-wider" style={{ color: theme.mutedText }}>
                      Version History
                    </span>
                    <p className="mt-1 font-semibold">v{APP_VERSION} Stable</p>
                  </div>
                  <button
                    type="button"
                    disabled={updateStatus === 'checking'}
                    onClick={handleManualUpdateCheck}
                    className="mt-2 text-[11px] flex items-center gap-1 font-medium text-left"
                    style={{ color: theme.accent }}
                  >
                    <RotateCcw className={`w-3 h-3 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
                    <span>
                      {updateStatus === 'checking'
                        ? 'Checking GitHub...'
                        : updateStatus === 'available'
                        ? 'Update available!'
                        : updateStatus === 'latest'
                        ? 'Up to date'
                        : 'Check for updates'}
                    </span>
                  </button>
                </div>

                <div
                  className="p-3 rounded-xl"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: theme.mutedText }}>
                    Supported Platforms
                  </span>
                  <p className="mt-1 font-semibold">Windows &amp; Android Live • macOS, iPhone &amp; Linux Coming</p>
                </div>

                <div
                  className="p-3 rounded-xl"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: theme.mutedText }}>
                    Architecture
                  </span>
                  <p className="mt-1 font-semibold">Rust • Tauri v2 • React 19 • Three.js</p>
                </div>

                <div
                  className="p-3 rounded-xl"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <span className="text-[10px] uppercase tracking-wider" style={{ color: theme.mutedText }}>
                    License
                  </span>
                  <p className="mt-1 font-semibold">MIT License (Free Forever)</p>
                </div>
              </div>

              {/* Action Links */}
              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t text-xs" style={{ borderColor: theme.border }}>
                <button
                  onClick={() => openExternalUrl('https://github.com/codeandchaos-studio/D-Deck')}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg font-medium"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>GitHub Repository</span>
                </button>

                <button
                  onClick={() => openExternalUrl('https://codeandchaos.dpdns.org/')}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg font-medium"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Studio Website</span>
                </button>

                <button
                  onClick={() => openExternalUrl('https://github.com/codeandchaos-studio/D-Deck/releases')}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold"
                  style={{ background: theme.accent, color: theme.accentText }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Releases</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* VIEW 3: CLEAN LIST & TASKS WORKSPACE                      */}
        {/* ========================================================= */}
        {!isSettingsView && !isAboutView && (
          <>
            {/* Quick Add Bar */}
            <div className="px-4 md:px-6 pt-4 pb-2 space-y-2">
              <form onSubmit={handleAddItem} className="flex items-center gap-2">
                <div
                  className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <Plus className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder={`Add to ${currentList?.name || 'Quick Tasks'}, press Enter...`}
                    className="w-full bg-transparent text-xs md:text-sm focus:outline-none"
                    style={{ color: theme.text }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sfx.playClick();
                    setShowOptionalTime(!showOptionalTime);
                  }}
                  className="p-2.5 rounded-xl transition-all"
                  style={{
                    background: showOptionalTime ? theme.accent : theme.inputBg,
                    color: showOptionalTime ? theme.accentText : theme.text,
                    border: `1px solid ${theme.border}`,
                  }}
                  title="Optional: set reminder date & time"
                >
                  <Clock className="w-4 h-4" />
                </button>
              </form>

              {showOptionalTime && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="date"
                    value={optDate}
                    onChange={(e) => setOptDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg focus:outline-none"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                  />
                  <input
                    type="time"
                    value={optTime}
                    onChange={(e) => setOptTime(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg focus:outline-none"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                  />
                  <span className="text-[11px]" style={{ color: theme.mutedText }}>
                    Optional automatic reminder — leave blank for a plain list item.
                  </span>
                </div>
              )}
            </div>

            {/* Clean Task Rows */}
            <div className="flex-1 overflow-y-auto px-4 md:px-6 py-2 space-y-1.5">
              {visibleTasks.length === 0 ? (
                <div
                  className="py-12 px-4 rounded-xl text-center space-y-1.5"
                  style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                >
                  <div className="text-sm font-medium">Nothing here yet</div>
                  <p className="text-xs" style={{ color: theme.mutedText }}>
                    {isRemindersView
                      ? 'Add a task with a date or time using the clock button above.'
                      : 'Type an item above and press Enter. Click the checkbox anytime to tick it off.'}
                  </p>
                </div>
              ) : (
                visibleTasks.map((task) => {
                  const isEditing = editingTaskId === task.id;
                  if (isEditing) {
                    return (
                      <div
                        key={task.id}
                        className="p-3 rounded-xl space-y-2"
                        style={{ background: theme.cardHoverBg, border: `1px solid ${theme.accent}` }}
                      >
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEditTask(task);
                            if (e.key === 'Escape') setEditingTaskId(null);
                          }}
                          autoFocus
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs focus:outline-none"
                          style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="px-2 py-1 rounded text-[11px]"
                              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                            />
                            <input
                              type="time"
                              value={editTime}
                              onChange={(e) => setEditTime(e.target.value)}
                              className="px-2 py-1 rounded text-[11px]"
                              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setEditingTaskId(null)}
                              className="px-2.5 py-1 rounded opacity-70 hover:opacity-100"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => saveEditTask(task)}
                              className="px-3 py-1 rounded font-semibold"
                              style={{ background: theme.accent, color: theme.accentText }}
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={task.id}
                      onClick={() => {
                        if (!task.completed) sfx.playComplete();
                        else sfx.playClick();
                        onToggleTask(task.id);
                      }}
                      className="group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl cursor-pointer transition-all"
                      style={{
                        background: theme.cardBg,
                        border: `1px solid ${theme.border}`,
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-all"
                          style={{
                            borderColor: task.completed ? '#10B981' : theme.mutedText,
                            background: task.completed ? '#10B981' : 'transparent',
                            color: '#09090B',
                          }}
                        >
                          {task.completed && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <span
                          className={`text-xs md:text-[13px] truncate ${
                            task.completed ? 'line-through opacity-45' : ''
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {(task.dueDate || task.dueTime) && (
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-md flex items-center gap-1"
                            style={{
                              background: theme.inputBg,
                              border: `1px solid ${theme.border}`,
                              color: theme.accent,
                            }}
                          >
                            <Bell className="w-2.5 h-2.5" />
                            <span>{[task.dueDate, task.dueTime].filter(Boolean).join(' • ')}</span>
                          </span>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditTask(task);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded opacity-70 hover:opacity-100"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            sfx.playClick();
                            onDeleteTask(task.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 rounded text-rose-400"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>

      <PatchNoticeModal
        isOpen={isPatchModalOpen}
        updateInfo={updateInfo}
        theme={theme}
        onClose={() => setIsPatchModalOpen(false)}
      />
    </div>
  );
};
