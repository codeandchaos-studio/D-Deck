import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  GripVertical,
  History,
  Info,
  Keyboard,
  Minimize2,
  Minus,
  Monitor,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CloseBehavior,
  DeckData,
  NoteItem,
  NotificationTheme,
  ReminderSoundPreset,
  StartMode,
  TaskItem,
  ThemeKey,
  UpdateInfo,
  WidgetSnapCorner,
} from '../types';
import { THEMES, THEME_LIST } from '../themes';
import { DDeckLogo } from './common/DDeckLogo';
import { ThreeAmbientCanvas } from './ThreeAmbientCanvas';
import { PatchNoticeModal } from './common/PatchNoticeModal';
import { APP_VERSION, checkUpdates } from '../services/updater';
import {
  detectOptionalTime,
  exportDataAsJSON,
  formatLocalDate,
  mergeDeckData,
  sanitizeData,
} from '../services/storage';
import {
  getDataStorageInfo,
  importLegacyV2Data,
  isAndroidDevice,
  openExternalUrl,
  pickCustomSoundFile,
  pickSyncFolder,
  pinAndroidWidgetToHome,
  requestAllReminderPermissions,
  type DataStorageInfo,
} from '../services/platform';
import { sfx } from '../services/audio';

interface AppViewProps {
  data: DeckData;
  quickCaptureTrigger?: number;
  onAddList: (name: string, icon: string) => string;
  onDeleteList: (listId: string) => void;
  onAddTask: (listId: string, title: string, dueDate?: string, dueTime?: string) => void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onTogglePin: (taskId: string) => void;
  onReorderTasks: (draggedId: string, targetId: string) => void;
  onClearCompleted: (listId?: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddNote: (title: string, body: string, tag: string, colorIndex: number) => void;
  onUpdateNote: (note: NoteItem) => void;
  onDeleteNote: (noteId: string) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onReplaceData: (nextData: DeckData) => void;
  onSwitchToWidget: () => void;
  onMinimize: () => void;
  onCloseToTray: () => void;
  onTestReminder: () => void;
}

const LIST_ICONS = ['📋', '🎬', '📚', '🛒', '💼', '🎯', '🎵', '✈️', '🏠', '💡'];
const NOTE_DECK_PALETTE = [
  { bg: '#2C2C24', border: '#D4E157', accent: '#D4E157' },
  { bg: '#222831', border: '#74C0FC', accent: '#74C0FC' },
  { bg: '#2C232A', border: '#E8A598', accent: '#E8A598' },
];

function formatShortcutLabel(accelerator: string): string {
  return accelerator
    .replace('CommandOrControl', 'Ctrl')
    .replace(/\+/g, ' + ');
}

function captureKeyEventToAccelerator(e: React.KeyboardEvent): string | null {
  const ignored = ['Control', 'Shift', 'Alt', 'Meta', 'OS', 'CapsLock', 'Tab'];
  if (ignored.includes(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (parts.length === 0) return null;

  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();
  else if (key.startsWith('Arrow')) key = key.replace('Arrow', '');
  parts.push(key);
  return parts.join('+');
}

export const AppView: React.FC<AppViewProps> = ({
  data,
  quickCaptureTrigger = 0,
  onAddList,
  onDeleteList,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onTogglePin,
  onReorderTasks,
  onClearCompleted,
  onDeleteTask,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onUpdateSettings,
  onReplaceData,
  onSwitchToWidget,
  onMinimize,
  onCloseToTray,
  onTestReminder,
}) => {
  const initialTab =
    data.lists.some((l) => l.id === data.settings.defaultStartupList)
      ? data.settings.defaultStartupList
      : data.lists[0]?.id || 'inbox';
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showOptionalTime, setShowOptionalTime] = useState(false);
  const [optDate, setOptDate] = useState('');
  const [optTime, setOptTime] = useState('');
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // New List Creator
  const [isAddingList, setIsAddingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListIcon, setNewListIcon] = useState('🎬');

  // Inline Task Edit
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');

  // Notes Deck State
  const [showNoteComposer, setShowNoteComposer] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [newNoteTag, setNewNoteTag] = useState('#general');
  const [newNoteColor, setNewNoteColor] = useState(0);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Updates & Settings Status
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest' | 'available'>('idle');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isPatchModalOpen, setIsPatchModalOpen] = useState(false);
  const [androidStatusMsg, setAndroidStatusMsg] = useState('');
  const [capturingShortcut, setCapturingShortcut] = useState<'toggle' | 'switch' | 'capture' | null>(null);
  const [shortcutMsg, setShortcutMsg] = useState('');
  const [dataStatusMsg, setDataStatusMsg] = useState('');
  const [storageInfo, setStorageInfo] = useState<DataStorageInfo | null>(null);

  const taskInputRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const mobileAudioInputRef = useRef<HTMLInputElement>(null);

  const theme = THEMES[data.settings.theme] || THEMES.obsidian;
  const isMobile = isAndroidDevice();

  useEffect(() => {
    if (!isMobile) {
      getDataStorageInfo().then((info) => {
        if (info) setStorageInfo(info);
      });
    }
  }, [data.tasks.length, data.lists.length]);

  useEffect(() => {
    if (quickCaptureTrigger > 0) {
      if (activeTab === '__settings' || activeTab === '__about') {
        setActiveTab(data.lists[0]?.id || 'inbox');
      }
      setTimeout(() => {
        taskInputRef.current?.focus();
      }, 60);
    }
  }, [quickCaptureTrigger]);

  const currentList = data.lists.find((l) => l.id === activeTab);
  const isRemindersView = activeTab === '__reminders';
  const isNotesView = activeTab === '__notes';
  const isSettingsView = activeTab === '__settings';
  const isAboutView = activeTab === '__about';
  const notesList = data.notes || [];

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

  const pendingTasks = visibleTasks
    .filter((t) => !t.completed)
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  const completedTasks = visibleTasks.filter((t) => t.completed);
  const detectedSmartTime = detectOptionalTime(newTaskTitle);

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    sfx.playClick();
    const createdId = onAddList(newListName.trim(), newListIcon);
    setNewListName('');
    setIsAddingList(false);
    setActiveTab(createdId);
  };

  const handleAddItem = (e: React.FormEvent, attachSmartTime?: string) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    sfx.playClick();
    const targetListId = currentList?.id || data.lists[0]?.id || 'inbox';
    const d =
      showOptionalTime && optDate
        ? optDate
        : attachSmartTime || isRemindersView
        ? formatLocalDate(new Date())
        : undefined;
    const tm = attachSmartTime || (showOptionalTime && optTime ? optTime : undefined);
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
    if (isMobile) {
      mobileAudioInputRef.current?.click();
      return;
    }
    const chosen = await pickCustomSoundFile();
    if (chosen) {
      onUpdateSettings({
        customSoundPath: chosen.path,
        customSoundName: chosen.name,
        notificationSound: 'custom',
      });
      sfx.playReminderChime(chosen.path, 'custom');
    }
  };

  const handleMobileAudioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateSettings({
          customSoundPath: reader.result,
          customSoundName: file.name,
          notificationSound: 'custom',
        });
        sfx.playReminderChime(reader.result, 'custom');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleShortcutKeyDown = (
    target: 'toggle' | 'switch' | 'capture',
    e: React.KeyboardEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      setCapturingShortcut(null);
      return;
    }
    const acc = captureKeyEventToAccelerator(e);
    if (!acc) return;

    const existing = [
      target !== 'toggle' ? data.settings.shortcutToggleWidget : null,
      target !== 'switch' ? data.settings.shortcutSwitchMode : null,
      target !== 'capture' ? data.settings.shortcutQuickCapture : null,
    ];
    if (existing.includes(acc)) {
      setShortcutMsg('That shortcut is already assigned to another action.');
      return;
    }

    setShortcutMsg(`Updated shortcut to ${formatShortcutLabel(acc)}`);
    setCapturingShortcut(null);
    if (target === 'toggle') onUpdateSettings({ shortcutToggleWidget: acc });
    if (target === 'switch') onUpdateSettings({ shortcutSwitchMode: acc });
    if (target === 'capture') onUpdateSettings({ shortcutQuickCapture: acc });
  };

  const handleResetShortcuts = () => {
    sfx.playClick();
    setCapturingShortcut(null);
    setShortcutMsg('Shortcuts restored to defaults.');
    onUpdateSettings({
      shortcutToggleWidget: 'CommandOrControl+Shift+D',
      shortcutSwitchMode: 'CommandOrControl+Shift+E',
      shortcutQuickCapture: 'CommandOrControl+Shift+N',
    });
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const cleanIncoming = sanitizeData(parsed);
        const merged = mergeDeckData(data, cleanIncoming);
        onReplaceData(merged);
        setDataStatusMsg(
          `Restored & merged ${cleanIncoming.tasks.length} items from ${file.name}.`
        );
      } catch {
        setDataStatusMsg('Invalid JSON backup file. No changes were made.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRestoreLegacyV2 = async () => {
    sfx.playClick();
    const migrated = await importLegacyV2Data();
    if (migrated) {
      onReplaceData(migrated);
      setDataStatusMsg(`Imported D-Deck v2 data (${migrated.tasks.length} total tasks).`);
    } else {
      setDataStatusMsg('No earlier D-Deck v2 data file found to import.');
    }
  };

  const handleChooseSyncFolder = async () => {
    sfx.playClick();
    const dir = await pickSyncFolder();
    if (dir) {
      onUpdateSettings({ syncFolderPath: dir });
      setDataStatusMsg(`Backup mirror active: ${dir}`);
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
        backdropFilter: data.settings.lowPowerMode ? 'none' : `blur(${theme.blurPx}px) saturate(145%)`,
      }}
    >
      <ThreeAmbientCanvas
        colorA={theme.threeColorA}
        colorB={theme.threeColorB}
        opacity={theme.isLight ? 0.08 : 0.16}
        lowPowerMode={Boolean(data.settings.lowPowerMode)}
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
            <button
              onClick={() => {
                sfx.playClick();
                setActiveTab('__notes');
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-medium transition-all"
              style={{
                background: isNotesView ? theme.cardHoverBg : 'transparent',
                border: isNotesView ? `1px solid ${theme.border}` : '1px solid transparent',
              }}
            >
              <span className="flex items-center gap-2">
                <StickyNote className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                <span>Notes Deck</span>
              </span>
              <span className="text-[11px] opacity-60 tabular-nums">
                {notesList.length}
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
              onClick={() => {
                sfx.playClick();
                setShowMobileSearch(!showMobileSearch);
              }}
              className="p-1.5 rounded-md"
              style={{
                background: showMobileSearch || searchQuery ? theme.accent : theme.cardBg,
                color: showMobileSearch || searchQuery ? theme.accentText : theme.text,
                border: `1px solid ${theme.border}`,
              }}
              title="Search tasks"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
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

        {/* Mobile Search Bar */}
        {showMobileSearch && !isSettingsView && !isAboutView && (
          <div
            className="flex md:hidden items-center gap-2 px-4 py-2 border-b"
            style={{ borderColor: theme.border, background: theme.sidebarBg }}
          >
            <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items in this list..."
              className="w-full bg-transparent text-xs focus:outline-none"
              style={{ color: theme.text }}
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-xs opacity-70 px-1">
                ×
              </button>
            )}
          </div>
        )}

        {/* Mobile List Chips */}
        <div
          className="flex md:hidden items-center gap-1.5 px-4 py-2 overflow-x-auto border-b text-xs"
          style={{ borderColor: theme.border }}
        >
          {data.lists.map((l) => (
            <div
              key={l.id}
              onClick={() => {
                sfx.playClick();
                setActiveTab(l.id);
              }}
              className="shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full font-medium cursor-pointer"
              style={{
                background: activeTab === l.id ? theme.accent : theme.cardBg,
                color: activeTab === l.id ? theme.accentText : theme.text,
                border: `1px solid ${theme.border}`,
              }}
            >
              <span>{l.icon} {l.name}</span>
              {l.id !== 'inbox' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    sfx.playClick();
                    onDeleteList(l.id);
                    if (activeTab === l.id) setActiveTab('inbox');
                  }}
                  className="opacity-75 hover:opacity-100 text-[11px] leading-none"
                  title="Delete list"
                >
                  ×
                </button>
              )}
            </div>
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
              setActiveTab('__notes');
            }}
            className="shrink-0 px-3 py-1 rounded-full font-medium"
            style={{
              background: isNotesView ? theme.accent : theme.cardBg,
              color: isNotesView ? theme.accentText : theme.text,
              border: `1px solid ${theme.border}`,
            }}
          >
            📝 Notes ({notesList.length})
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
                : isNotesView
                ? '📝 Notes Deck'
                : isRemindersView
                ? '🔔 Scheduled Reminders'
                : `${currentList?.icon || '📋'} ${currentList?.name || 'Quick Tasks'}`}
            </h1>
            <p className="text-[11px]" style={{ color: theme.mutedText }}>
              {isSettingsView
                ? 'Themes, automatic reminders & notification banner appearance'
                : isAboutView
                ? 'Built by Code & Chaos — We Built Stuff'
                : isNotesView
                ? 'Capture quick thoughts & tagged card notes offline'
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
            <input
              ref={importFileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportJsonFile}
            />
            <input
              ref={mobileAudioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={handleMobileAudioChange}
            />
            <div className="max-w-2xl space-y-5">
              {/* 12 Themes & Glass Opacity */}
              <section
                className="p-4 rounded-xl space-y-3.5"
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

                {!isMobile && (
                  <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-3 text-xs" style={{ borderColor: theme.border }}>
                    <div>
                      <div className="font-medium">Desktop Widget Glass Opacity</div>
                      <div className="text-[11px]" style={{ color: theme.mutedText }}>
                        Fine-tune translucency over your desktop wallpaper ({data.settings.widgetOpacity ?? 100}%).
                      </div>
                    </div>
                    <input
                      type="range"
                      min={65}
                      max={100}
                      value={data.settings.widgetOpacity ?? 100}
                      onChange={(e) =>
                        onUpdateSettings({ widgetOpacity: Number(e.target.value) })
                      }
                      className="w-36 accent-current cursor-pointer"
                      style={{ color: theme.accent }}
                    />
                  </div>
                )}
              </section>

              {/* Desktop Window, Auto-Hide & Widget Placement */}
              {!isMobile && (
                <section
                  className="p-4 rounded-xl space-y-3.5"
                  style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                >
                  <div className="flex items-center gap-2">
                    <Monitor className="w-4 h-4" style={{ color: theme.accent }} />
                    <div>
                      <h3 className="text-sm font-semibold">Window, Tray &amp; Widget Ergonomics</h3>
                      <p className="text-xs" style={{ color: theme.mutedText }}>
                        Control startup mode, active-app auto-hide, corner snap, and single-instance behavior.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer"
                      style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                    >
                      <div>
                        <div className="font-medium">Auto-Hide Over Other Apps</div>
                        <div className="text-[10px]" style={{ color: theme.mutedText }}>
                          Hides when Chrome, VS Code or other apps open; returns on Desktop or via shortcut
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={data.settings.autoHideWidgetOverApps ?? true}
                        onChange={(e) =>
                          onUpdateSettings({ autoHideWidgetOverApps: e.target.checked })
                        }
                        className="w-4 h-4 accent-current shrink-0"
                        style={{ color: theme.accent }}
                      />
                    </label>

                    <label
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer"
                      style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                    >
                      <div>
                        <div className="font-medium">Launch with Windows</div>
                        <div className="text-[10px]" style={{ color: theme.mutedText }}>
                          Start single D-Deck background process automatically on sign-in
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={data.settings.startupOnBoot}
                        onChange={(e) =>
                          onUpdateSettings({ startupOnBoot: e.target.checked })
                        }
                        className="w-4 h-4 accent-current shrink-0"
                        style={{ color: theme.accent }}
                      />
                    </label>

                    <label
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer"
                      style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                    >
                      <div>
                        <div className="font-medium">Pin Widget Always on Top</div>
                        <div className="text-[10px]" style={{ color: theme.mutedText }}>
                          Keep compact widget above desktop items when visible
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={data.settings.alwaysOnTop}
                        onChange={(e) =>
                          onUpdateSettings({ alwaysOnTop: e.target.checked })
                        }
                        className="w-4 h-4 accent-current shrink-0"
                        style={{ color: theme.accent }}
                      />
                    </label>

                    <label
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer"
                      style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                    >
                      <div>
                        <div className="font-medium">Low-Power Static Glass</div>
                        <div className="text-[10px]" style={{ color: theme.mutedText }}>
                          Disable ambient WebGL &amp; heavy blur for minimal GPU &amp; battery use
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(data.settings.lowPowerMode)}
                        onChange={(e) =>
                          onUpdateSettings({ lowPowerMode: e.target.checked })
                        }
                        className="w-4 h-4 accent-current shrink-0"
                        style={{ color: theme.accent }}
                      />
                    </label>

                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                        Close Button Action
                      </label>
                      <select
                        value={data.settings.closeBehavior || 'tray'}
                        onChange={(e) =>
                          onUpdateSettings({ closeBehavior: e.target.value as CloseBehavior })
                        }
                        className="w-full px-3 py-2 rounded-lg focus:outline-none"
                        style={{
                          background: theme.inputBg,
                          color: theme.text,
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        <option value="tray" style={{ background: '#18181B', color: '#FAFAFA' }}>Hide to System Tray</option>
                        <option value="widget" style={{ background: '#18181B', color: '#FAFAFA' }}>Minimize to Desktop Widget</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                        Start Mode on Launch
                      </label>
                      <select
                        value={data.settings.startMode || 'widget'}
                        onChange={(e) =>
                          onUpdateSettings({ startMode: e.target.value as StartMode })
                        }
                        className="w-full px-3 py-2 rounded-lg focus:outline-none"
                        style={{
                          background: theme.inputBg,
                          color: theme.text,
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        <option value="widget" style={{ background: '#18181B', color: '#FAFAFA' }}>Compact Desktop Widget</option>
                        <option value="app" style={{ background: '#18181B', color: '#FAFAFA' }}>Expanded Windows App</option>
                        <option value="tray" style={{ background: '#18181B', color: '#FAFAFA' }}>Silent in System Tray</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                        Widget Screen Snap Position
                      </label>
                      <select
                        value={data.settings.widgetSnapCorner || 'top-right'}
                        onChange={(e) =>
                          onUpdateSettings({ widgetSnapCorner: e.target.value as WidgetSnapCorner })
                        }
                        className="w-full px-3 py-2 rounded-lg focus:outline-none"
                        style={{
                          background: theme.inputBg,
                          color: theme.text,
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        <option value="top-right" style={{ background: '#18181B', color: '#FAFAFA' }}>Top-Right Corner</option>
                        <option value="bottom-right" style={{ background: '#18181B', color: '#FAFAFA' }}>Bottom-Right Corner</option>
                        <option value="top-left" style={{ background: '#18181B', color: '#FAFAFA' }}>Top-Left Corner</option>
                        <option value="remember" style={{ background: '#18181B', color: '#FAFAFA' }}>Remember Dragged Position</option>
                      </select>
                    </div>
                  </div>

                  <div className="text-xs">
                    <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                      Default Startup List
                    </label>
                    <select
                      value={data.settings.defaultStartupList || 'inbox'}
                      onChange={(e) =>
                        onUpdateSettings({ defaultStartupList: e.target.value })
                      }
                      className="w-full sm:w-64 px-3 py-2 rounded-lg focus:outline-none"
                      style={{
                        background: theme.inputBg,
                        color: theme.text,
                        border: `1px solid ${theme.border}`,
                      }}
                    >
                      {data.lists.map((l) => (
                        <option key={l.id} value={l.id} style={{ background: '#18181B', color: '#FAFAFA' }}>
                          {l.icon} {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </section>
              )}

              {/* Global Keyboard Shortcuts */}
              {!isMobile && (
                <section
                  className="p-4 rounded-xl space-y-3"
                  style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Keyboard className="w-4 h-4" style={{ color: theme.accent }} />
                      <div>
                        <h3 className="text-sm font-semibold">Global Keyboard Shortcuts</h3>
                        <p className="text-xs" style={{ color: theme.mutedText }}>
                          Click any shortcut button, then press your new key combination (e.g. Ctrl+Shift+D).
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleResetShortcuts}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1"
                      style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    {[
                      {
                        key: 'toggle' as const,
                        label: 'Show / Hide Compact Widget (Peeks over active apps)',
                        val: data.settings.shortcutToggleWidget || 'CommandOrControl+Shift+D',
                      },
                      {
                        key: 'switch' as const,
                        label: 'Switch Between Compact Widget & Windows App',
                        val: data.settings.shortcutSwitchMode || 'CommandOrControl+Shift+E',
                      },
                      {
                        key: 'capture' as const,
                        label: 'Quick Capture Task Anywhere',
                        val: data.settings.shortcutQuickCapture || 'CommandOrControl+Shift+N',
                      },
                    ].map((row) => {
                      const listening = capturingShortcut === row.key;
                      return (
                        <div
                          key={row.key}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg"
                          style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                        >
                          <span className="font-medium">{row.label}</span>
                          <button
                            onClick={() => {
                              setShortcutMsg('');
                              setCapturingShortcut(listening ? null : row.key);
                            }}
                            onKeyDown={(e) => listening && handleShortcutKeyDown(row.key, e)}
                            onBlur={() => listening && setCapturingShortcut(null)}
                            className="px-3 py-1 rounded-md font-mono text-[11px] font-semibold transition-all"
                            style={{
                              background: listening ? theme.accent : theme.cardBg,
                              color: listening ? theme.accentText : theme.text,
                              border: `1px solid ${listening ? theme.accent : theme.border}`,
                            }}
                          >
                            {listening ? 'Press keys now...' : formatShortcutLabel(row.val)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {shortcutMsg && (
                    <p className="text-[11px] font-medium" style={{ color: theme.accent }}>
                      {shortcutMsg}
                    </p>
                  )}
                </section>
              )}

              {/* Notification & Smart Reminder Controls */}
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
                          if (preset === 'custom' && !data.settings.customSoundPath) {
                            handlePickSound();
                            return;
                          }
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
                      <button
                        onClick={handlePickSound}
                        className="p-2 rounded-lg"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                        title="Choose custom audio file"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Custom Sound Saved File Pill */}
                {(data.settings.customSoundPath || data.settings.notificationSound === 'custom') && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accent }} />
                      <span className="truncate font-medium">
                        {data.settings.customSoundName ||
                          data.settings.customSoundPath?.split(/[\\/]/).pop() ||
                          'No custom audio selected'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          if (data.settings.customSoundPath) {
                            sfx.playReminderChime(data.settings.customSoundPath, 'custom');
                          } else {
                            handlePickSound();
                          }
                        }}
                        className="px-2 py-1 rounded text-[11px] font-medium"
                        style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                      >
                        {data.settings.customSoundPath ? 'Play' : 'Choose'}
                      </button>
                      <button
                        onClick={handlePickSound}
                        className="px-2 py-1 rounded text-[11px] font-medium"
                        style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                      >
                        Change
                      </button>
                    </div>
                  </div>
                )}

                {/* Volume Slider, Snooze Interval & Quiet Hours */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                  <div
                    className="p-2.5 rounded-lg flex items-center justify-between gap-2"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                  >
                    <span>Master Volume ({data.settings.soundVolume ?? 90}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={data.settings.soundVolume ?? 90}
                      onChange={(e) => {
                        const vol = Number(e.target.value);
                        sfx.setVolume(vol);
                        onUpdateSettings({ soundVolume: vol });
                      }}
                      className="w-24 accent-current cursor-pointer"
                      style={{ color: theme.accent }}
                    />
                  </div>

                  <div>
                    <select
                      value={data.settings.snoozeMinutes ?? 10}
                      onChange={(e) =>
                        onUpdateSettings({ snoozeMinutes: Number(e.target.value) })
                      }
                      className="w-full h-full px-3 py-2 rounded-lg focus:outline-none"
                      style={{
                        background: theme.inputBg,
                        color: theme.text,
                        border: `1px solid ${theme.border}`,
                      }}
                    >
                      <option value={5} style={{ background: '#18181B', color: '#FAFAFA' }}>Default Snooze: 5 minutes</option>
                      <option value={10} style={{ background: '#18181B', color: '#FAFAFA' }}>Default Snooze: 10 minutes</option>
                      <option value={15} style={{ background: '#18181B', color: '#FAFAFA' }}>Default Snooze: 15 minutes</option>
                      <option value={30} style={{ background: '#18181B', color: '#FAFAFA' }}>Default Snooze: 30 minutes</option>
                    </select>
                  </div>
                </div>

                {/* Quiet Hours (Do Not Disturb) */}
                <div
                  className="p-3 rounded-lg space-y-2 text-xs"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sliders className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                      <span className="font-medium">Quiet Hours (Mute Popups &amp; Chimes)</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(data.settings.quietHoursEnabled)}
                      onChange={(e) =>
                        onUpdateSettings({ quietHoursEnabled: e.target.checked })
                      }
                      className="w-4 h-4 accent-current"
                      style={{ color: theme.accent }}
                    />
                  </div>
                  {data.settings.quietHoursEnabled && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span style={{ color: theme.mutedText }}>From</span>
                      <input
                        type="time"
                        value={data.settings.quietHoursStart || '22:30'}
                        onChange={(e) =>
                          onUpdateSettings({ quietHoursStart: e.target.value })
                        }
                        className="px-2 py-1 rounded text-xs"
                        style={{ background: theme.cardBg, border: `1px solid ${theme.border}`, color: theme.text }}
                      />
                      <span style={{ color: theme.mutedText }}>to</span>
                      <input
                        type="time"
                        value={data.settings.quietHoursEnd || '07:30'}
                        onChange={(e) =>
                          onUpdateSettings({ quietHoursEnd: e.target.value })
                        }
                        className="px-2 py-1 rounded text-xs"
                        style={{ background: theme.cardBg, border: `1px solid ${theme.border}`, color: theme.text }}
                      />
                    </div>
                  )}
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

              {/* JSON Data Persistence, Sync & Recovery */}
              <section
                className="p-4 rounded-xl space-y-3"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs space-y-0.5">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4" style={{ color: theme.accent }} />
                      <span className="font-semibold text-sm">JSON Data Protection, Backup &amp; Sync</span>
                    </div>
                    <p style={{ color: theme.mutedText }}>
                      All lists, tasks, and custom settings stay stored safely in JSON across every app update.
                    </p>
                    {storageInfo && (
                      <p className="text-[11px] font-mono opacity-75 break-all pt-1">
                        File: {storageInfo.dataFilePath} ({storageInfo.backupCount} auto-snapshots)
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    onClick={() => {
                      sfx.playClick();
                      exportDataAsJSON(data);
                    }}
                    className="px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5"
                    style={{ background: theme.accent, color: theme.accentText }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>

                  <button
                    onClick={() => {
                      sfx.playClick();
                      importFileRef.current?.click();
                    }}
                    className="px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import / Restore JSON</span>
                  </button>

                  {!isMobile && (
                    <>
                      <button
                        onClick={handleRestoreLegacyV2}
                        className="px-3.5 py-2 rounded-lg font-medium flex items-center gap-1.5"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                      >
                        <History className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                        <span>Import D-Deck v2.x Data</span>
                      </button>

                      <button
                        onClick={handleChooseSyncFolder}
                        className="px-3.5 py-2 rounded-lg font-medium flex items-center gap-1.5"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>{data.settings.syncFolderPath ? 'Change Sync Folder' : 'Mirror Sync Folder'}</span>
                      </button>
                    </>
                  )}
                </div>

                {!isMobile && data.settings.syncFolderPath && (
                  <div className="flex items-center justify-between text-[11px] px-3 py-1.5 rounded-lg" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                    <span className="truncate">Mirroring JSON to: {data.settings.syncFolderPath}</span>
                    <button
                      onClick={() => onUpdateSettings({ syncFolderPath: undefined })}
                      className="text-rose-400 hover:underline shrink-0 ml-2"
                    >
                      Disconnect
                    </button>
                  </div>
                )}

                {dataStatusMsg && (
                  <p className="text-xs font-medium" style={{ color: theme.accent }}>
                    {dataStatusMsg}
                  </p>
                )}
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
        {/* VIEW 3: NOTES DECK                                        */}
        {/* ========================================================= */}
        {isNotesView && (
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider opacity-70">
                  Card Notes ({notesList.length})
                </div>
                <div className="text-[11px]" style={{ color: theme.mutedText }}>
                  Synced automatically inside your local D-Deck JSON file.
                </div>
              </div>
              <button
                onClick={() => {
                  sfx.playClick();
                  setEditingNoteId(null);
                  setNewNoteTitle('');
                  setNewNoteBody('');
                  setNewNoteTag('#general');
                  setShowNoteComposer((v) => !v);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                style={{ background: theme.accent, color: theme.accentText }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showNoteComposer ? 'Close Composer' : 'New Note Card'}</span>
              </button>
            </div>

            {showNoteComposer && (
              <div
                className="p-4 rounded-2xl space-y-3"
                style={{ background: theme.cardBg, border: `1px solid ${theme.accent}` }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={newNoteTitle}
                    onChange={(e) => setNewNoteTitle(e.target.value)}
                    placeholder="Note title..."
                    className="sm:col-span-2 px-3 py-2 rounded-xl text-xs focus:outline-none"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                  />
                  <input
                    type="text"
                    value={newNoteTag}
                    onChange={(e) => setNewNoteTag(e.target.value)}
                    placeholder="#tag"
                    className="px-3 py-2 rounded-xl text-xs focus:outline-none"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                  />
                </div>
                <textarea
                  rows={3}
                  value={newNoteBody}
                  onChange={(e) => setNewNoteBody(e.target.value)}
                  placeholder="Write quick ideas, checklists, or snippets..."
                  className="w-full px-3 py-2 rounded-xl text-xs focus:outline-none resize-none"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {NOTE_DECK_PALETTE.map((swatch, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setNewNoteColor(idx)}
                        className="w-5 h-5 rounded-full border-2 transition-transform"
                        style={{
                          background: swatch.bg,
                          borderColor: newNoteColor === idx ? swatch.accent : 'rgba(255,255,255,0.2)',
                          transform: newNoteColor === idx ? 'scale(1.15)' : 'scale(1)',
                        }}
                        title={`Card style ${idx + 1}`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newNoteTitle.trim() && !newNoteBody.trim()) return;
                      sfx.playClick();
                      if (editingNoteId) {
                        const existing = notesList.find((n) => n.id === editingNoteId);
                        if (existing) {
                          onUpdateNote({
                            ...existing,
                            title: newNoteTitle.trim() || 'Untitled Note',
                            body: newNoteBody.trim(),
                            tag: newNoteTag.trim() || '#general',
                            colorIndex: newNoteColor,
                          });
                        }
                      } else {
                        onAddNote(newNoteTitle, newNoteBody, newNoteTag, newNoteColor);
                      }
                      setShowNoteComposer(false);
                      setEditingNoteId(null);
                      setNewNoteTitle('');
                      setNewNoteBody('');
                    }}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold"
                    style={{ background: theme.accent, color: theme.accentText }}
                  >
                    {editingNoteId ? 'Save Changes' : 'Save Note'}
                  </button>
                </div>
              </div>
            )}

            {notesList.length === 0 ? (
              <div
                className="py-14 px-4 rounded-2xl text-center space-y-2"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <StickyNote className="w-7 h-7 mx-auto opacity-60" style={{ color: theme.accent }} />
                <div className="text-sm font-medium">No notes in your deck yet</div>
                <p className="text-xs" style={{ color: theme.mutedText }}>
                  Click New Note Card above to jot down fast thoughts alongside your lists.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {notesList
                  .filter((n) => {
                    if (!searchQuery.trim()) return true;
                    const q = searchQuery.trim().toLowerCase();
                    return (
                      n.title.toLowerCase().includes(q) ||
                      n.body.toLowerCase().includes(q) ||
                      n.tag.toLowerCase().includes(q)
                    );
                  })
                  .map((note) => {
                    const palette = NOTE_DECK_PALETTE[note.colorIndex % NOTE_DECK_PALETTE.length];
                    return (
                      <div
                        key={note.id}
                        className="group relative p-4 rounded-2xl flex flex-col justify-between gap-3 transition-transform hover:-translate-y-0.5 overflow-hidden"
                        style={{
                          background: theme.isLight ? theme.cardBg : palette.bg,
                          border: `1px solid ${theme.isLight ? theme.border : `${palette.border}44`}`,
                        }}
                      >
                        <div
                          className="absolute top-3 right-0 w-1 h-10 rounded-l-full"
                          style={{ background: palette.accent }}
                        />
                        <div className="space-y-1.5 pr-2">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                              style={{ background: `${palette.accent}22`, color: palette.accent }}
                            >
                              {note.tag || '#general'}
                            </span>
                            <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100">
                              <button
                                onClick={() => {
                                  sfx.playClick();
                                  setEditingNoteId(note.id);
                                  setNewNoteTitle(note.title);
                                  setNewNoteBody(note.body);
                                  setNewNoteTag(note.tag);
                                  setNewNoteColor(note.colorIndex || 0);
                                  setShowNoteComposer(true);
                                }}
                                className="p-1 rounded hover:opacity-80"
                                title="Edit note"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => {
                                  sfx.playClick();
                                  onDeleteNote(note.id);
                                }}
                                className="p-1 rounded text-rose-400 hover:opacity-80"
                                title="Delete note"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <h3 className="text-sm font-semibold leading-snug">{note.title}</h3>
                          {note.body && (
                            <p
                              className="text-xs leading-relaxed whitespace-pre-wrap line-clamp-5"
                              style={{ color: theme.mutedText }}
                            >
                              {note.body}
                            </p>
                          )}
                        </div>
                        <div className="text-[10px] opacity-55">
                          {new Date(note.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* VIEW 4: CLEAN LIST & TASKS WORKSPACE                      */}
        {/* ========================================================= */}
        {!isSettingsView && !isAboutView && !isNotesView && (
          <>
            {/* Quick Add Bar */}
            <div className="px-4 md:px-6 pt-4 pb-2 space-y-2">
              <form onSubmit={(e) => handleAddItem(e)} className="flex items-center gap-2">
                <div
                  className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all"
                  style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                >
                  <Plus className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
                  <input
                    ref={taskInputRef}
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

              {detectedSmartTime && !showOptionalTime && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={(e) => handleAddItem(e, detectedSmartTime)}
                    className="px-2.5 py-1 rounded-lg font-medium flex items-center gap-1.5 border transition-all"
                    style={{
                      background: theme.cardBg,
                      borderColor: theme.accent,
                      color: theme.accent,
                    }}
                  >
                    <Clock className="w-3 h-3" />
                    <span>Attach reminder at {detectedSmartTime}</span>
                  </button>
                  <span className="text-[11px]" style={{ color: theme.mutedText }}>
                    Optional — press Enter normally for a plain item
                  </span>
                </div>
              )}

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

            {/* Clean Task Rows (Pending + Drag Reorder + Pin + Collapsible Completed Drawer) */}
            <div className="flex-1 overflow-y-auto px-4 md:px-6 py-2 space-y-2">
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
                <>
                  <div className="space-y-1.5">
                    {pendingTasks.length === 0 && completedTasks.length > 0 && (
                      <div
                        className="py-6 px-4 rounded-xl text-center text-xs"
                        style={{ background: theme.cardBg, border: `1px solid ${theme.border}`, color: theme.mutedText }}
                      >
                        All items checked off! Expand Completed below to review or clear.
                      </div>
                    )}

                    {pendingTasks.map((task) => {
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
                          draggable={!isMobile}
                          onDragStart={() => setDragTaskId(task.id)}
                          onDragOver={(e) => {
                            if (!isMobile) {
                              e.preventDefault();
                              setDragOverId(task.id);
                            }
                          }}
                          onDragLeave={() => setDragOverId(null)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverId(null);
                            if (dragTaskId && dragTaskId !== task.id) {
                              onReorderTasks(dragTaskId, task.id);
                            }
                            setDragTaskId(null);
                          }}
                          onDragEnd={() => {
                            setDragTaskId(null);
                            setDragOverId(null);
                          }}
                          onClick={() => {
                            sfx.playComplete();
                            onToggleTask(task.id);
                          }}
                          className="group relative overflow-hidden flex items-center justify-between gap-2.5 px-3 py-2.5 pr-4 rounded-xl cursor-pointer transition-all"
                          style={{
                            background: theme.cardBg,
                            border: `1px solid ${
                              dragOverId === task.id
                                ? theme.accent
                                : task.pinned
                                ? theme.accent
                                : theme.border
                            }`,
                            opacity: dragTaskId === task.id ? 0.5 : 1,
                          }}
                        >
                          <div
                            className="absolute right-0 top-2 bottom-2 w-[3px] rounded-l-full"
                            style={{
                              background: task.pinned || task.dueTime || task.dueDate
                                ? theme.accent
                                : `${theme.accent}55`,
                            }}
                          />
                          <div className="flex items-center gap-2.5 min-w-0">
                            {!isMobile && (
                              <GripVertical className="w-3.5 h-3.5 opacity-30 group-hover:opacity-75 cursor-grab shrink-0" />
                            )}
                            <div
                              className="w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-all"
                              style={{
                                borderColor: theme.mutedText,
                                background: 'transparent',
                              }}
                            />
                            <span className="text-xs md:text-[13px] truncate">{task.title}</span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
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
                                sfx.playClick();
                                onTogglePin(task.id);
                              }}
                              className={`p-1 rounded transition-opacity ${
                                task.pinned
                                  ? 'opacity-100'
                                  : 'opacity-70 md:opacity-0 md:group-hover:opacity-80 hover:opacity-100'
                              }`}
                              style={{ color: task.pinned ? theme.accent : theme.mutedText }}
                              title={task.pinned ? 'Unpin from top' : 'Pin to top'}
                            >
                              <Star className={`w-3.5 h-3.5 ${task.pinned ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditTask(task);
                              }}
                              className="p-1 rounded opacity-80 md:opacity-0 md:group-hover:opacity-80 hover:opacity-100"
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
                              className="p-1 rounded text-rose-400 opacity-80 md:opacity-0 md:group-hover:opacity-90 hover:opacity-100"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Collapsible Completed Section */}
                  {completedTasks.length > 0 && (
                    <div className="pt-3 border-t space-y-1.5" style={{ borderColor: theme.border }}>
                      <div className="flex items-center justify-between text-xs px-1">
                        <button
                          onClick={() => {
                            sfx.playClick();
                            setCompletedExpanded(!completedExpanded);
                          }}
                          className="flex items-center gap-1.5 font-semibold opacity-80 hover:opacity-100"
                        >
                          {completedExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>Completed ({completedTasks.length})</span>
                        </button>
                        <button
                          onClick={() => {
                            sfx.playClick();
                            onClearCompleted(activeTab);
                          }}
                          className="text-[11px] font-medium text-rose-400 hover:underline"
                        >
                          Clear Completed
                        </button>
                      </div>

                      {completedExpanded && (
                        <div className="space-y-1">
                          {completedTasks.map((task) => (
                            <div
                              key={task.id}
                              onClick={() => {
                                sfx.playClick();
                                onToggleTask(task.id);
                              }}
                              className="group flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl cursor-pointer opacity-70 hover:opacity-90 transition-all"
                              style={{
                                background: theme.cardBg,
                                border: `1px solid ${theme.border}`,
                              }}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0"
                                  style={{
                                    borderColor: '#10B981',
                                    background: '#10B981',
                                    color: '#09090B',
                                  }}
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </div>
                                <span className="text-xs truncate line-through">{task.title}</span>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playClick();
                                  onDeleteTask(task.id);
                                }}
                                className="p-1 rounded text-rose-400 opacity-80 md:opacity-0 md:group-hover:opacity-100"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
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
