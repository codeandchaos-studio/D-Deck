import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  GripVertical,
  Hash,
  History,
  Inbox,
  Info,
  Kanban,
  Keyboard,
  ListChecks,
  Minimize2,
  Minus,
  Monitor,
  Pause,
  Pencil,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  StickyNote,
  Sun,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CloseBehavior,
  DeckData,
  FocusModeType,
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
import { FocusOverlay } from './FocusOverlay';
import { TaskDetailPanel } from './TaskDetailPanel';
import { DailySummaryModal } from './DailySummaryModal';
import {
  KanbanBoardsView,
  PlannerView,
  ScheduleTimelineView,
} from './PlannerAndScheduleViews';
import { APP_VERSION, checkUpdates } from '../services/updater';
import {
  exportDataAsJSON,
  formatDurationShort,
  formatLocalDate,
  mergeDeckData,
  parseQuickTaskSyntax,
  sanitizeData,
} from '../services/storage';
import {
  getDataStorageInfo,
  importLegacyV2Data,
  isAndroidDevice,
  isMsixPackaged,
  openExternalUrl,
  openMicrosoftStorePage,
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
  activeTaskId: string | null;
  isTracking: boolean;
  onSelectActiveTask: (taskId: string | null) => void;
  onToggleTracking: () => void;
  onTogglePlayTask: (taskId: string) => void;
  onAddTrackedTime: (taskId: string, deltaMs: number) => void;
  onAddList: (name: string, icon: string) => string;
  onDeleteList: (listId: string) => void;
  onAddTask: (
    listId: string,
    title: string,
    dueDate?: string,
    dueTime?: string,
    extra?: Partial<TaskItem>
  ) => void;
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

const LIST_ICONS = ['📁', '🎬', '📚', '🛒', '💼', '🎯', '🎵', '✈️', '🏠', '💡'];
const NOTE_DECK_PALETTE = [
  { bg: '#202229', border: '#6495ED', accent: '#6495ED' },
  { bg: '#1F2426', border: '#29A1AA', accent: '#29A1AA' },
  { bg: '#282029', border: '#FF4081', accent: '#FF4081' },
];

function formatShortcutLabel(accelerator: string): string {
  return accelerator.replace('CommandOrControl', 'Ctrl').replace(/\+/g, ' + ');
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
  activeTaskId,
  isTracking,
  onSelectActiveTask,
  onToggleTracking,
  onTogglePlayTask,
  onAddTrackedTime,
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
  const defaultStartup = data.settings.defaultStartupList || '__today';
  const [activeTab, setActiveTab] = useState<string>(defaultStartup);
  const [searchQuery, setSearchQuery] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showOptionalTime, setShowOptionalTime] = useState(false);
  const [optDate, setOptDate] = useState('');
  const [optTime, setOptTime] = useState('');
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isFocusOpen, setIsFocusOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [tagsExpanded, setTagsExpanded] = useState(true);

  // New List Creator
  const [isAddingList, setIsAddingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListIcon, setNewListIcon] = useState('📁');

  // Notes State
  const [showNoteComposer, setShowNoteComposer] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [newNoteTag, setNewNoteTag] = useState('#general');
  const [newNoteColor, setNewNoteColor] = useState(0);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Settings / Update / Data Status
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest' | 'available'>('idle');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isPatchModalOpen, setIsPatchModalOpen] = useState(false);
  const [isStorePackaged, setIsStorePackaged] = useState(false);

  useEffect(() => {
    isMsixPackaged().then(setIsStorePackaged).catch(() => {});
  }, []);
  const [androidStatusMsg, setAndroidStatusMsg] = useState('');
  const [capturingShortcut, setCapturingShortcut] = useState<'toggle' | 'switch' | 'capture' | null>(null);
  const [shortcutMsg, setShortcutMsg] = useState('');
  const [dataStatusMsg, setDataStatusMsg] = useState('');
  const [storageInfo, setStorageInfo] = useState<DataStorageInfo | null>(null);

  const taskInputRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const mobileAudioInputRef = useRef<HTMLInputElement>(null);

  const theme = THEMES[data.settings.theme] || THEMES.spDark;
  const isMobile = isAndroidDevice();
  const todayStr = formatLocalDate(new Date());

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
        setActiveTab('__today');
      }
      setTimeout(() => taskInputRef.current?.focus(), 60);
    }
  }, [quickCaptureTrigger]);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of data.tasks) {
      for (const tg of t.tagIds || []) {
        map.set(tg, (map.get(tg) || 0) + (t.completed ? 0 : 1));
      }
    }
    return Array.from(map.entries()).map(([tag, openCount]) => ({ tag, openCount }));
  }, [data.tasks]);

  const currentList = data.lists.find((l) => l.id === activeTab);
  const activeTagFilter = activeTab.startsWith('__tag:') ? activeTab.slice(6) : null;
  const isTodayView = activeTab === '__today';
  const isPlannerView = activeTab === '__planner';
  const isScheduleView = activeTab === '__schedule';
  const isBoardsView = activeTab === '__boards';
  const isRemindersView = activeTab === '__reminders';
  const isNotesView = activeTab === '__notes';
  const isSettingsView = activeTab === '__settings';
  const isAboutView = activeTab === '__about';
  const notesList = data.notes || [];

  const activeTask = data.tasks.find((t) => t.id === activeTaskId) || null;
  const selectedTask = data.tasks.find((t) => t.id === selectedTaskId) || null;

  const visibleTasks = data.tasks.filter((t) => {
    if (isTodayView) {
      if (!t.inToday && t.dueDate !== todayStr) return false;
    } else if (isRemindersView) {
      if (!t.dueDate && !t.dueTime) return false;
    } else if (activeTagFilter) {
      if (!(t.tagIds || []).includes(activeTagFilter)) return false;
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

  const previewParsed = newTaskTitle.trim() ? parseQuickTaskSyntax(newTaskTitle) : null;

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
    const parsed = parseQuickTaskSyntax(newTaskTitle);
    const resolvedDate =
      showOptionalTime && optDate
        ? optDate
        : parsed.dueDate || (isTodayView || isRemindersView || optTime || parsed.dueTime ? todayStr : undefined);
    const resolvedTime = showOptionalTime && optTime ? optTime : parsed.dueTime;

    const tags = [...parsed.tagIds];
    if (activeTagFilter && !tags.includes(activeTagFilter)) {
      tags.push(activeTagFilter);
    }

    onAddTask(targetListId, parsed.title, resolvedDate, resolvedTime, {
      timeEstimateMs: parsed.timeEstimateMs,
      tagIds: tags.length > 0 ? tags : undefined,
      inToday: isTodayView || parsed.dueDate === todayStr,
    });

    setNewTaskTitle('');
    setOptDate('');
    setOptTime('');
    setShowOptionalTime(false);
  };

  const handleManualUpdateCheck = async () => {
    sfx.playClick();
    if (isStorePackaged || (await isMsixPackaged())) {
      await openMicrosoftStorePage();
      return;
    }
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
        setDataStatusMsg(`Restored & merged ${cleanIncoming.tasks.length} items from ${file.name}.`);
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
      setDataStatusMsg(`Imported legacy D-Deck v2 data (${migrated.tasks.length} tasks).`);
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
    const ok = await pinAndroidWidgetToHome();
    setAndroidStatusMsg(
      ok
        ? 'Widget prompt opened. Add D-Deck to your Home or Lock screen.'
        : 'Long-press your Home Screen, choose Widgets, and select D-Deck.'
    );
  };

  const handleGrantPermissions = async () => {
    sfx.playClick();
    await requestAllReminderPermissions();
    setAndroidStatusMsg('Notification & background alarm permissions checked.');
  };

  const headerTitle = isTodayView
    ? 'Today'
    : isPlannerView
    ? 'Planner'
    : isScheduleView
    ? 'Schedule Timeline'
    : isBoardsView
    ? 'Kanban Boards'
    : isRemindersView
    ? 'Scheduled Alerts'
    : isNotesView
    ? 'Notes Deck'
    : isSettingsView
    ? 'Settings'
    : isAboutView
    ? 'About D-Deck'
    : activeTagFilter
    ? `#${activeTagFilter}`
    : currentList?.name || 'Inbox';

  const todayCount = data.tasks.filter((t) => !t.completed && (t.inToday || t.dueDate === todayStr)).length;
  const inboxList = data.lists[0];
  const projectLists = data.lists.slice(1);

  return (
    <div
      className="relative w-full h-full flex overflow-hidden select-none"
      style={{
        background: theme.surfaceBg,
        color: theme.text,
        border: isMobile ? 'none' : `1px solid ${theme.border}`,
        backdropFilter: data.settings.lowPowerMode ? 'none' : `blur(${theme.blurPx}px) saturate(140%)`,
      }}
    >
      <ThreeAmbientCanvas
        colorA={theme.threeColorA}
        colorB={theme.threeColorB}
        opacity={theme.isLight ? 0.05 : 0.12}
        lowPowerMode={Boolean(data.settings.lowPowerMode)}
      />

      {/* ========================================================= */}
      {/* LEFT NAVIGATION RAIL (Super Productivity Layout)          */}
      {/* ========================================================= */}
      <aside
        className="hidden md:flex relative z-10 w-56 flex-col justify-between p-2.5 border-r shrink-0"
        style={{ background: theme.sidebarBg, borderColor: theme.divider }}
      >
        <div className="space-y-3 overflow-y-auto pr-0.5">
          {/* Brand Row */}
          <div data-tauri-drag-region className="flex items-center justify-between px-2 pt-1 cursor-move">
            <DDeckLogo size="sm" showText textColor={theme.text} />
            <span
              className="text-[10px] px-1.5 py-0.5 rounded font-mono"
              style={{ background: theme.inputBg, color: theme.mutedText }}
            >
              v{APP_VERSION}
            </span>
          </div>

          {/* Search Bar */}
          <div
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg"
            style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
          >
            <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              className="w-full bg-transparent text-xs focus:outline-none"
              style={{ color: theme.text }}
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-xs opacity-60 hover:opacity-100">
                ×
              </button>
            )}
          </div>

          {/* Primary Contexts: Today & Inbox */}
          <div className="space-y-0.5 text-xs">
            <button
              onClick={() => {
                sfx.playClick();
                setActiveTab('__today');
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-medium transition-colors"
              style={{
                background: isTodayView ? `${theme.todayColor}24` : 'transparent',
                color: isTodayView ? theme.text : theme.mutedText,
              }}
            >
              <span className="flex items-center gap-2.5">
                <Sun className="w-4 h-4" style={{ color: theme.todayColor }} />
                <span className={isTodayView ? 'font-semibold' : ''}>Today</span>
              </span>
              <span className="text-[11px] tabular-nums opacity-75">{todayCount}</span>
            </button>

            {inboxList && (
              <button
                onClick={() => {
                  sfx.playClick();
                  setActiveTab(inboxList.id);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-medium transition-colors"
                style={{
                  background: activeTab === inboxList.id ? theme.cardHoverBg : 'transparent',
                  color: activeTab === inboxList.id ? theme.text : theme.mutedText,
                }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Inbox className="w-4 h-4 shrink-0" style={{ color: '#29A1AA' }} />
                  <span className="truncate">{inboxList.name}</span>
                </span>
                <span className="text-[11px] tabular-nums opacity-75">
                  {data.tasks.filter((t) => t.listId === inboxList.id && !t.completed).length}
                </span>
              </button>
            )}
          </div>

          <div className="border-t" style={{ borderColor: theme.divider }} />

          {/* Main Productivity Views */}
          <div className="space-y-0.5 text-xs">
            {[
              { id: '__planner', label: 'Planner', icon: CalendarDays, color: theme.todayColor },
              { id: '__schedule', label: 'Schedule', icon: Calendar, color: '#29A1AA' },
              { id: '__boards', label: 'Boards', icon: Kanban, color: theme.trackAccent },
              { id: '__reminders', label: 'Reminders', icon: Bell, color: theme.accent },
              { id: '__notes', label: 'Notes', icon: StickyNote, color: '#A05DB1' },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    sfx.playClick();
                    setActiveTab(item.id);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg font-medium transition-colors"
                  style={{
                    background: active ? theme.cardHoverBg : 'transparent',
                    color: active ? theme.text : theme.mutedText,
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-3.5 h-3.5" style={{ color: item.color }} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === '__notes' && notesList.length > 0 && (
                    <span className="text-[10px] opacity-65">{notesList.length}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t" style={{ borderColor: theme.divider }} />

          {/* Projects Section */}
          <div className="space-y-1 text-xs">
            <div className="flex items-center justify-between px-2 py-0.5">
              <button
                onClick={() => setProjectsExpanded(!projectsExpanded)}
                className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider opacity-65 hover:opacity-100"
              >
                {projectsExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span>Projects</span>
              </button>
              <button
                onClick={() => {
                  sfx.playClick();
                  setIsAddingList(!isAddingList);
                }}
                className="p-0.5 rounded opacity-70 hover:opacity-100"
                title="Create Project"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {isAddingList && (
              <form onSubmit={handleCreateList} className="p-2 rounded-lg space-y-1.5" style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}>
                <div className="flex items-center gap-1.5">
                  <select
                    value={newListIcon}
                    onChange={(e) => setNewListIcon(e.target.value)}
                    className="bg-transparent text-xs focus:outline-none"
                  >
                    {LIST_ICONS.map((ic) => (
                      <option key={ic} value={ic} style={{ background: '#18181B', color: '#FAFAFA' }}>{ic}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="Project name..."
                    autoFocus
                    className="w-full bg-transparent text-xs focus:outline-none"
                    style={{ color: theme.text }}
                  />
                </div>
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => setIsAddingList(false)} className="px-2 py-0.5 text-[10px] opacity-70">Cancel</button>
                  <button type="submit" className="px-2.5 py-0.5 rounded text-[10px] font-semibold" style={{ background: theme.accent, color: theme.accentText }}>Add</button>
                </div>
              </form>
            )}

            {projectsExpanded &&
              projectLists.map((list) => {
                const count = data.tasks.filter((t) => t.listId === list.id && !t.completed).length;
                const active = activeTab === list.id;
                return (
                  <div
                    key={list.id}
                    onClick={() => {
                      sfx.playClick();
                      setActiveTab(list.id);
                    }}
                    className="group flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors"
                    style={{
                      background: active ? theme.cardHoverBg : 'transparent',
                      color: active ? theme.text : theme.mutedText,
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: list.color || '#29A1AA' }} />
                      <span className="truncate">{list.icon} {list.name}</span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] tabular-nums opacity-65">{count}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.playClick();
                          if (activeTab === list.id) setActiveTab('__today');
                          onDeleteList(list.id);
                        }}
                        className="opacity-0 group-hover:opacity-75 hover:opacity-100 text-rose-400"
                        title="Delete project"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Tags Section */}
          {allTags.length > 0 && (
            <div className="space-y-1 text-xs">
              <button
                onClick={() => setTagsExpanded(!tagsExpanded)}
                className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider opacity-65 hover:opacity-100"
              >
                {tagsExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                <span>Tags</span>
              </button>
              {tagsExpanded &&
                allTags.map((tg) => {
                  const tabId = `__tag:${tg.tag}`;
                  const active = activeTab === tabId;
                  return (
                    <button
                      key={tg.tag}
                      onClick={() => {
                        sfx.playClick();
                        setActiveTab(tabId);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors"
                      style={{
                        background: active ? theme.cardHoverBg : 'transparent',
                        color: active ? theme.text : theme.mutedText,
                      }}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Hash className="w-3 h-3" style={{ color: '#A05DB1' }} />
                        <span className="truncate">{tg.tag}</span>
                      </span>
                      <span className="text-[11px] tabular-nums opacity-65">{tg.openCount}</span>
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        {/* Bottom Utility Links */}
        <div className="space-y-1 pt-2 border-t text-xs" style={{ borderColor: theme.divider }}>
          <button
            onClick={() => {
              sfx.playClick();
              setActiveTab('__settings');
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors"
            style={{
              background: isSettingsView ? theme.cardHoverBg : 'transparent',
              color: isSettingsView ? theme.text : theme.mutedText,
            }}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
          <button
            onClick={() => {
              sfx.playClick();
              setActiveTab('__about');
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors"
            style={{
              background: isAboutView ? theme.cardHoverBg : 'transparent',
              color: isAboutView ? theme.text : theme.mutedText,
            }}
          >
            <Info className="w-3.5 h-3.5" />
            <span>About D-Deck</span>
          </button>
          {!isMobile && (
            <button
              onClick={() => {
                sfx.playClick();
                onSwitchToWidget();
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-semibold mt-1"
              style={{ background: theme.accent, color: theme.accentText }}
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Desktop Widget</span>
            </button>
          )}
        </div>
      </aside>

      {/* ========================================================= */}
      {/* CENTER WORKSPACE COLUMN (Header Playbar + Active View)    */}
      {/* ========================================================= */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {/* TOP HEADER PLAYBAR (Super Productivity Style) */}
        <header
          data-tauri-drag-region
          className="flex items-center justify-between gap-3 px-4 md:px-5 h-12 border-b shrink-0 cursor-move"
          style={{ borderColor: theme.divider, background: theme.sidebarBg }}
        >
          {/* Left Page Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-sm md:text-base font-bold truncate tracking-tight">
              {headerTitle}
            </h1>
          </div>

          {/* Center Active Tracked Task Pill */}
          <div className="hidden sm:flex flex-1 justify-center min-w-0 px-2">
            {activeTask && (
              <button
                type="button"
                onClick={() => setSelectedTaskId(activeTask.id)}
                className="flex items-center gap-2 px-3 py-1 rounded-full text-xs max-w-xs truncate transition-colors"
                style={{
                  background: isTracking ? `${theme.trackAccent}22` : theme.cardBg,
                  border: `1px solid ${isTracking ? theme.trackAccent : theme.border}`,
                }}
                title="Open active task details"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${isTracking ? 'animate-pulse' : ''}`}
                  style={{ background: isTracking ? theme.trackAccent : theme.mutedText }}
                />
                <span className="truncate font-medium">{activeTask.title}</span>
                <span className="font-mono text-[11px] shrink-0" style={{ color: isTracking ? theme.trackAccent : theme.mutedText }}>
                  {formatDurationShort(activeTask.timeSpentMs)}
                </span>
              </button>
            )}
          </div>

          {/* Right Header Action Bar */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.playClick();
                onToggleTracking();
              }}
              className="p-1.5 rounded-lg transition-colors"
              style={{
                background: isTracking ? `${theme.trackAccent}25` : 'transparent',
                color: isTracking ? theme.trackAccent : theme.text,
              }}
              title={isTracking ? 'Pause task timer' : 'Start tracking timer'}
            >
              {isTracking ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playClick();
                if (isSettingsView || isAboutView) setActiveTab('__today');
                setTimeout(() => taskInputRef.current?.focus(), 40);
              }}
              className="p-1.5 rounded-lg opacity-85 hover:opacity-100"
              style={{ color: theme.accent }}
              title="Quick Add Task (Ctrl+Shift+N)"
            >
              <Plus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playClick();
                setIsFocusOpen(true);
              }}
              className="p-1.5 rounded-lg opacity-85 hover:opacity-100 flex items-center gap-1 text-xs"
              style={{ color: theme.todayColor }}
              title="Focus Mode (Pomodoro / Countdown / Flowtime)"
            >
              <Rocket className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playClick();
                setActiveTab(isNotesView ? '__today' : '__notes');
              }}
              className="p-1.5 rounded-lg opacity-80 hover:opacity-100"
              style={{ color: isNotesView ? theme.accent : theme.mutedText }}
              title="Notes Deck"
            >
              <StickyNote className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playClick();
                setIsSummaryOpen(true);
              }}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ml-1"
              style={{ background: `${theme.todayColor}22`, color: theme.todayColor }}
              title="Finish Day / Daily Summary"
            >
              <Sparkles className="w-3 h-3" />
              <span>Finish Day</span>
            </button>

            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={onMinimize}
                  className="p-1.5 rounded-md opacity-65 hover:opacity-100 ml-1"
                  title="Minimize"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCloseToTray}
                  className="p-1.5 rounded-md opacity-65 hover:opacity-100 hover:text-rose-400"
                  title="Hide to system tray (Pure Rust Background Mode)"
                >
                  <X className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Mobile Quick View Pill Strip */}
        <div
          className="flex md:hidden items-center gap-1.5 px-3 py-2 overflow-x-auto border-b text-xs shrink-0"
          style={{ borderColor: theme.divider, background: theme.sidebarBg }}
        >
          {[
            { id: '__today', label: `☀️ Today (${todayCount})` },
            ...(inboxList ? [{ id: inboxList.id, label: `📥 ${inboxList.name}` }] : []),
            { id: '__planner', label: '📋 Planner' },
            { id: '__schedule', label: '📅 Schedule' },
            { id: '__boards', label: '🗂️ Boards' },
            { id: '__notes', label: `📝 Notes` },
            ...projectLists.map((l) => ({ id: l.id, label: `${l.icon} ${l.name}` })),
            { id: '__settings', label: '⚙ Settings' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => {
                sfx.playClick();
                setActiveTab(p.id);
              }}
              className="shrink-0 px-2.5 py-1 rounded-full font-medium"
              style={{
                background: activeTab === p.id ? theme.accent : theme.cardBg,
                color: activeTab === p.id ? theme.accentText : theme.text,
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* ========================================================= */}
        {/* MAIN BODY AREA (Split with optional Right Detail Panel)   */}
        {/* ========================================================= */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {isSettingsView ? (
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
                {/* Themes */}
                <section
                  className="p-4 rounded-xl space-y-3.5"
                  style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                >
                  <div>
                    <h3 className="text-sm font-semibold">App &amp; Widget Theme</h3>
                    <p className="text-xs" style={{ color: theme.mutedText }}>
                      Replicated Super Productivity dark, light, glass, and palette themes.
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
                    <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-3 text-xs" style={{ borderColor: theme.divider }}>
                      <div>
                        <div className="font-medium">Desktop Widget Glass Opacity</div>
                        <div className="text-[11px]" style={{ color: theme.mutedText }}>
                          Fine-tune translucency over your desktop ({data.settings.widgetOpacity ?? 100}%).
                        </div>
                      </div>
                      <input
                        type="range"
                        min={65}
                        max={100}
                        value={data.settings.widgetOpacity ?? 100}
                        onChange={(e) => onUpdateSettings({ widgetOpacity: Number(e.target.value) })}
                        className="w-36 accent-current cursor-pointer"
                        style={{ color: theme.accent }}
                      />
                    </div>
                  )}
                </section>

                {/* Focus Mode Configuration */}
                <section
                  className="p-4 rounded-xl space-y-3"
                  style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                >
                  <div className="flex items-center gap-2">
                    <Rocket className="w-4 h-4" style={{ color: theme.todayColor }} />
                    <div>
                      <h3 className="text-sm font-semibold">Focus Mode &amp; Pomodoro Timers</h3>
                      <p className="text-xs" style={{ color: theme.mutedText }}>
                        Session lengths for Pomodoro, Countdown, and Flowtime overlays.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                        Pomodoro Work (min)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={data.settings.pomodoroWorkMin ?? 25}
                        onChange={(e) =>
                          onUpdateSettings({ pomodoroWorkMin: Math.max(5, Number(e.target.value) || 25) })
                        }
                        className="w-full px-3 py-2 rounded-lg"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                        Break Length (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={data.settings.pomodoroBreakMin ?? 5}
                        onChange={(e) =>
                          onUpdateSettings({ pomodoroBreakMin: Math.max(1, Number(e.target.value) || 5) })
                        }
                        className="w-full px-3 py-2 rounded-lg"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>
                        Default Timer Mode
                      </label>
                      <select
                        value={data.settings.focusModeDefault || 'pomodoro'}
                        onChange={(e) =>
                          onUpdateSettings({ focusModeDefault: e.target.value as FocusModeType })
                        }
                        className="w-full px-3 py-2 rounded-lg"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
                      >
                        <option value="pomodoro" style={{ background: '#18181B', color: '#FAFAFA' }}>Pomodoro</option>
                        <option value="countdown" style={{ background: '#18181B', color: '#FAFAFA' }}>Countdown</option>
                        <option value="flowtime" style={{ background: '#18181B', color: '#FAFAFA' }}>Flowtime</option>
                      </select>
                    </div>
                  </div>
                </section>

                {/* Desktop Ergonomics & Pure Rust Low-RAM Controls */}
                {!isMobile && (
                  <section
                    className="p-4 rounded-xl space-y-3.5"
                    style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                  >
                    <div className="flex items-center gap-2">
                      <Monitor className="w-4 h-4" style={{ color: theme.accent }} />
                      <div>
                        <h3 className="text-sm font-semibold">Window, Tray &amp; Low-RAM Ergonomics</h3>
                        <p className="text-xs" style={{ color: theme.mutedText }}>
                          Closes WebView2 automatically when tucked in tray so idle usage stays near 5-8 MB.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                        <div>
                          <div className="font-medium">Auto-Hide Over Other Apps</div>
                          <div className="text-[10px]" style={{ color: theme.mutedText }}>Hides when Chrome or VS Code opens; returns on desktop</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={data.settings.autoHideWidgetOverApps ?? true}
                          onChange={(e) => onUpdateSettings({ autoHideWidgetOverApps: e.target.checked })}
                          className="w-4 h-4 accent-current shrink-0"
                          style={{ color: theme.accent }}
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                        <div>
                          <div className="font-medium">Launch with Windows</div>
                          <div className="text-[10px]" style={{ color: theme.mutedText }}>Start single D-Deck process automatically on boot</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={data.settings.startupOnBoot}
                          onChange={(e) => onUpdateSettings({ startupOnBoot: e.target.checked })}
                          className="w-4 h-4 accent-current shrink-0"
                          style={{ color: theme.accent }}
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                        <div>
                          <div className="font-medium">Pin Widget Always on Top</div>
                          <div className="text-[10px]" style={{ color: theme.mutedText }}>Keep compact widget above desktop windows</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={data.settings.alwaysOnTop}
                          onChange={(e) => onUpdateSettings({ alwaysOnTop: e.target.checked })}
                          className="w-4 h-4 accent-current shrink-0"
                          style={{ color: theme.accent }}
                        />
                      </label>

                      <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                        <div>
                          <div className="font-medium">Low-Power Static Glass</div>
                          <div className="text-[10px]" style={{ color: theme.mutedText }}>Disable WebGL shader &amp; heavy blur for minimal GPU use</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(data.settings.lowPowerMode)}
                          onChange={(e) => onUpdateSettings({ lowPowerMode: e.target.checked })}
                          className="w-4 h-4 accent-current shrink-0"
                          style={{ color: theme.accent }}
                        />
                      </label>

                      <div>
                        <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>Close Button Action</label>
                        <select
                          value={data.settings.closeBehavior || 'tray'}
                          onChange={(e) => onUpdateSettings({ closeBehavior: e.target.value as CloseBehavior })}
                          className="w-full px-3 py-2 rounded-lg"
                          style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                        >
                          <option value="tray" style={{ background: '#18181B', color: '#FAFAFA' }}>Hide to System Tray</option>
                          <option value="widget" style={{ background: '#18181B', color: '#FAFAFA' }}>Minimize to Desktop Widget</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>Start Mode on Launch</label>
                        <select
                          value={data.settings.startMode || 'widget'}
                          onChange={(e) => onUpdateSettings({ startMode: e.target.value as StartMode })}
                          className="w-full px-3 py-2 rounded-lg"
                          style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                        >
                          <option value="widget" style={{ background: '#18181B', color: '#FAFAFA' }}>Compact Desktop Widget</option>
                          <option value="app" style={{ background: '#18181B', color: '#FAFAFA' }}>Expanded Windows App</option>
                          <option value="tray" style={{ background: '#18181B', color: '#FAFAFA' }}>Silent in System Tray</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>Widget Screen Snap Position</label>
                        <select
                          value={data.settings.widgetSnapCorner || 'top-right'}
                          onChange={(e) => onUpdateSettings({ widgetSnapCorner: e.target.value as WidgetSnapCorner })}
                          className="w-full px-3 py-2 rounded-lg"
                          style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                        >
                          <option value="top-right" style={{ background: '#18181B', color: '#FAFAFA' }}>Top-Right Corner</option>
                          <option value="bottom-right" style={{ background: '#18181B', color: '#FAFAFA' }}>Bottom-Right Corner</option>
                          <option value="top-left" style={{ background: '#18181B', color: '#FAFAFA' }}>Top-Left Corner</option>
                          <option value="remember" style={{ background: '#18181B', color: '#FAFAFA' }}>Remember Dragged Position</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>Default Startup View</label>
                        <select
                          value={data.settings.defaultStartupList || '__today'}
                          onChange={(e) => onUpdateSettings({ defaultStartupList: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg"
                          style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                        >
                          <option value="__today" style={{ background: '#18181B', color: '#FAFAFA' }}>☀️ Today</option>
                          {data.lists.map((l) => (
                            <option key={l.id} value={l.id} style={{ background: '#18181B', color: '#FAFAFA' }}>
                              {l.icon} {l.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </section>
                )}

                {/* Global Shortcuts */}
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
                          <p className="text-xs" style={{ color: theme.mutedText }}>Rebind global Windows hotkeys.</p>
                        </div>
                      </div>
                      <button
                        onClick={handleResetShortcuts}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                      >
                        <RotateCcw className="w-3 h-3" /> Reset
                      </button>
                    </div>
                    <div className="space-y-2 text-xs">
                      {[
                        { key: 'toggle' as const, label: 'Show / Hide Compact Widget', val: data.settings.shortcutToggleWidget || 'CommandOrControl+Shift+D' },
                        { key: 'switch' as const, label: 'Switch Compact Widget / Windows App', val: data.settings.shortcutSwitchMode || 'CommandOrControl+Shift+E' },
                        { key: 'capture' as const, label: 'Quick Capture Task Anywhere', val: data.settings.shortcutQuickCapture || 'CommandOrControl+Shift+N' },
                      ].map((row) => {
                        const listening = capturingShortcut === row.key;
                        return (
                          <div key={row.key} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                            <span className="font-medium">{row.label}</span>
                            <button
                              onClick={() => {
                                setShortcutMsg('');
                                setCapturingShortcut(listening ? null : row.key);
                              }}
                              onKeyDown={(e) => listening && handleShortcutKeyDown(row.key, e)}
                              onBlur={() => listening && setCapturingShortcut(null)}
                              className="px-3 py-1 rounded-md font-mono text-[11px] font-semibold"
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
                    {shortcutMsg && <p className="text-[11px] font-medium" style={{ color: theme.accent }}>{shortcutMsg}</p>}
                  </section>
                )}

                {/* D-Deck 3-Stage Notifications & Custom Audio Picker */}
                <section
                  className="p-4 rounded-xl space-y-3.5"
                  style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold">D-Deck Notifications &amp; Custom Audio</h3>
                      <p className="text-xs" style={{ color: theme.mutedText }}>
                        3-stage persistent alerts (-1m, exact time, repeat snooze) with your chosen audio anytime.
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
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>Notification Banner Theme</label>
                      <select
                        value={data.settings.notificationTheme}
                        onChange={(e) => onUpdateSettings({ notificationTheme: e.target.value as NotificationTheme })}
                        className="w-full px-3 py-2 rounded-lg"
                        style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                      >
                        <option value="match" style={{ background: '#18181B', color: '#FAFAFA' }}>Match App Theme</option>
                        <option value="amber" style={{ background: '#18181B', color: '#FAFAFA' }}>Fluent Amber Alert</option>
                        <option value="clean" style={{ background: '#18181B', color: '#FAFAFA' }}>Minimal Clean White</option>
                        <option value="dark" style={{ background: '#18181B', color: '#FAFAFA' }}>High-Contrast Dark</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: theme.mutedText }}>Reminder Chime Audio</label>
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
                          className="flex-1 px-3 py-2 rounded-lg"
                          style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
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
                          title="Choose any MP3, WAV, or OGG file"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {(data.settings.customSoundPath || data.settings.notificationSound === 'custom') && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                      <div className="flex items-center gap-2 min-w-0">
                        <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accent }} />
                        <span className="truncate font-medium">
                          {data.settings.customSoundName || data.settings.customSoundPath?.split(/[\\/]/).pop() || 'No custom audio selected'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => data.settings.customSoundPath ? sfx.playReminderChime(data.settings.customSoundPath, 'custom') : handlePickSound()}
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg flex items-center justify-between gap-2" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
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
                    <select
                      value={data.settings.snoozeMinutes ?? 10}
                      onChange={(e) => onUpdateSettings({ snoozeMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg"
                      style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                    >
                      <option value={5} style={{ background: '#18181B', color: '#FAFAFA' }}>Snooze: 5 minutes</option>
                      <option value={10} style={{ background: '#18181B', color: '#FAFAFA' }}>Snooze: 10 minutes</option>
                      <option value={15} style={{ background: '#18181B', color: '#FAFAFA' }}>Snooze: 15 minutes</option>
                      <option value={30} style={{ background: '#18181B', color: '#FAFAFA' }}>Snooze: 30 minutes</option>
                    </select>
                  </div>

                  <div className="p-3 rounded-lg space-y-2 text-xs" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-medium"><Sliders className="w-3.5 h-3.5" style={{ color: theme.accent }} /> Quiet Hours (Mute Alerts)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(data.settings.quietHoursEnabled)}
                        onChange={(e) => onUpdateSettings({ quietHoursEnabled: e.target.checked })}
                        className="w-4 h-4 accent-current"
                        style={{ color: theme.accent }}
                      />
                    </div>
                    {data.settings.quietHoursEnabled && (
                      <div className="flex items-center gap-2 pt-1">
                        <input type="time" value={data.settings.quietHoursStart || '22:30'} onChange={(e) => onUpdateSettings({ quietHoursStart: e.target.value })} className="px-2 py-1 rounded text-xs" style={{ background: theme.cardBg, border: `1px solid ${theme.border}`, color: theme.text }} />
                        <span style={{ color: theme.mutedText }}>to</span>
                        <input type="time" value={data.settings.quietHoursEnd || '07:30'} onChange={(e) => onUpdateSettings({ quietHoursEnd: e.target.value })} className="px-2 py-1 rounded text-xs" style={{ background: theme.cardBg, border: `1px solid ${theme.border}`, color: theme.text }} />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => onUpdateSettings({ soundEnabled: !data.settings.soundEnabled })} className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                      <Volume2 className="w-3.5 h-3.5" style={{ color: theme.accent }} /> Sound: {data.settings.soundEnabled ? 'ON' : 'Muted'}
                    </button>
                    <button onClick={onTestReminder} className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5" style={{ background: theme.accent, color: theme.accentText }}>
                      <Bell className="w-3.5 h-3.5" /> Preview Notification &amp; Audio
                    </button>
                  </div>
                </section>

                {/* Android Widget */}
                <section className="p-4 rounded-xl space-y-3" style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}>
                  <div>
                    <h3 className="text-sm font-semibold">Android Home &amp; Lock Screen Widget</h3>
                    <p className="text-xs" style={{ color: theme.mutedText }}>Pin D-Deck widget and grant exact alarm access.</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button onClick={handlePinAndroidWidget} className="px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5" style={{ background: theme.accent, color: theme.accentText }}>
                      <Smartphone className="w-3.5 h-3.5" /> Add Widget
                    </button>
                    <button onClick={handleGrantPermissions} className="px-3.5 py-2 rounded-lg font-medium border" style={{ background: theme.inputBg, borderColor: theme.border }}>
                      Grant Alarm Permissions
                    </button>
                  </div>
                  {androidStatusMsg && <p className="text-xs font-medium" style={{ color: theme.accent }}>{androidStatusMsg}</p>}
                </section>

                {/* Offline JSON Backup */}
                <section className="p-4 rounded-xl space-y-3" style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}>
                  <div className="text-xs space-y-0.5">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4" style={{ color: theme.accent }} />
                      <span className="font-semibold text-sm">Offline JSON Storage &amp; Backups</span>
                    </div>
                    <p style={{ color: theme.mutedText }}>100% local data in JSON across updates with zero cloud accounts.</p>
                    {storageInfo && (
                      <p className="text-[11px] font-mono opacity-75 break-all pt-1">
                        {storageInfo.dataFilePath} ({storageInfo.backupCount} auto-snapshots)
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button onClick={() => exportDataAsJSON(data)} className="px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5" style={{ background: theme.accent, color: theme.accentText }}>
                      <Download className="w-3.5 h-3.5" /> Export JSON
                    </button>
                    <button onClick={() => importFileRef.current?.click()} className="px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                      <Upload className="w-3.5 h-3.5" /> Import JSON
                    </button>
                    {!isMobile && (
                      <>
                        <button onClick={handleRestoreLegacyV2} className="px-3.5 py-2 rounded-lg font-medium flex items-center gap-1.5" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                          <History className="w-3.5 h-3.5" style={{ color: theme.accent }} /> Import v2 Data
                        </button>
                        <button onClick={handleChooseSyncFolder} className="px-3.5 py-2 rounded-lg font-medium flex items-center gap-1.5" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                          <FolderOpen className="w-3.5 h-3.5" /> {data.settings.syncFolderPath ? 'Change Mirror Folder' : 'Mirror Folder'}
                        </button>
                      </>
                    )}
                  </div>
                  {dataStatusMsg && <p className="text-xs font-medium" style={{ color: theme.accent }}>{dataStatusMsg}</p>}
                </section>
              </div>
            </div>
          ) : isAboutView ? (
            <div className="flex-1 overflow-y-auto p-5 md:p-6">
              <div className="max-w-2xl p-6 rounded-2xl space-y-5" style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}>
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <DDeckLogo size="lg" variant="full" />
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold">D-Deck</h2>
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: theme.accent, color: theme.accentText }}>
                        v{APP_VERSION} Stable
                      </span>
                    </div>
                    <p className="text-xs mt-1" style={{ color: theme.mutedText }}>
                      Offline Task Manager, Time Tracker, Planner &amp; Focus HUD by Code &amp; Chaos
                    </p>
                    <button
                      type="button"
                      onClick={() => openExternalUrl('https://codeandchaos.dpdns.org/')}
                      className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1 rounded-lg text-xs font-semibold"
                      style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.accent }}
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Team Code &amp; Chaos • We Built Stuff
                    </button>
                  </div>
                </div>
                <p className="text-xs leading-relaxed pt-3 border-t" style={{ borderColor: theme.divider }}>
                  D-Deck brings focused daily planning, subtask tracking, Focus Mode timers, Kanban boards, and 3-stage custom-audio notifications to Windows and Android with 100% offline JSON persistence and zero external APIs or accounts.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl flex flex-col justify-between" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider" style={{ color: theme.mutedText }}>Version</span>
                      <p className="mt-1 font-semibold">v{APP_VERSION} Stable</p>
                    </div>
                    <button type="button" disabled={updateStatus === 'checking'} onClick={handleManualUpdateCheck} className="mt-2 text-[11px] flex items-center gap-1 font-medium text-left" style={{ color: theme.accent }}>
                      <RotateCcw className={`w-3 h-3 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
                      <span>
                        {isStorePackaged
                          ? 'Managed by Microsoft Store'
                          : updateStatus === 'checking'
                          ? 'Checking GitHub...'
                          : updateStatus === 'available'
                          ? 'Update available!'
                          : updateStatus === 'latest'
                          ? 'Up to date'
                          : 'Check for updates'}
                      </span>
                    </button>
                  </div>
                  <div className="p-3 rounded-xl" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                    <span className="text-[10px] uppercase tracking-wider" style={{ color: theme.mutedText }}>Architecture</span>
                    <p className="mt-1 font-semibold">Rust • Tauri v2 • React 19 • Flutter</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5 pt-3 border-t text-xs" style={{ borderColor: theme.divider }}>
                  <button onClick={() => openExternalUrl('https://github.com/codeandchaos-studio/D-Deck')} className="flex items-center gap-2 px-3.5 py-2 rounded-lg font-medium" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                    <ExternalLink className="w-3.5 h-3.5" /> GitHub
                  </button>
                  <button onClick={() => openExternalUrl('https://codeandchaos.dpdns.org/')} className="flex items-center gap-2 px-3.5 py-2 rounded-lg font-medium" style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}>
                    <Globe className="w-3.5 h-3.5" /> Studio Website
                  </button>
                  <button onClick={() => openExternalUrl('https://github.com/codeandchaos-studio/D-Deck/releases')} className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold" style={{ background: theme.accent, color: theme.accentText }}>
                    <Download className="w-3.5 h-3.5" /> Releases
                  </button>
                </div>
              </div>
            </div>
          ) : isPlannerView ? (
            <PlannerView
              tasks={data.tasks}
              lists={data.lists}
              theme={theme}
              activeTaskId={activeTaskId}
              isTracking={isTracking}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onToggleTask={onToggleTask}
              onUpdateTask={onUpdateTask}
              onPlayTask={onTogglePlayTask}
              onQuickAddScheduled={(title) => onAddTask(data.lists[0]?.id || 'inbox', title, todayStr, undefined, { inToday: true })}
            />
          ) : isScheduleView ? (
            <ScheduleTimelineView
              tasks={data.tasks}
              lists={data.lists}
              theme={theme}
              activeTaskId={activeTaskId}
              isTracking={isTracking}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onToggleTask={onToggleTask}
              onUpdateTask={onUpdateTask}
              onPlayTask={onTogglePlayTask}
              onQuickAddScheduled={(title, dd, dt) => onAddTask(data.lists[0]?.id || 'inbox', title, dd, dt, { inToday: true })}
            />
          ) : isBoardsView ? (
            <KanbanBoardsView
              tasks={data.tasks}
              lists={data.lists}
              theme={theme}
              activeTaskId={activeTaskId}
              isTracking={isTracking}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onToggleTask={onToggleTask}
              onUpdateTask={onUpdateTask}
              onPlayTask={onTogglePlayTask}
              onQuickAddScheduled={(title) => onAddTask(data.lists[0]?.id || 'inbox', title)}
            />
          ) : isNotesView ? (
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider opacity-70">Notes Deck ({notesList.length})</div>
                  <div className="text-[11px]" style={{ color: theme.mutedText }}>Synced locally inside D-Deck JSON.</div>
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
                  <span>{showNoteComposer ? 'Close' : 'New Note'}</span>
                </button>
              </div>
              {showNoteComposer && (
                <div className="p-4 rounded-xl space-y-3" style={{ background: theme.cardBg, border: `1px solid ${theme.accent}` }}>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input type="text" value={newNoteTitle} onChange={(e) => setNewNoteTitle(e.target.value)} placeholder="Note title..." className="sm:col-span-2 px-3 py-2 rounded-lg text-xs focus:outline-none" style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }} />
                    <input type="text" value={newNoteTag} onChange={(e) => setNewNoteTag(e.target.value)} placeholder="#tag" className="px-3 py-2 rounded-lg text-xs focus:outline-none" style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }} />
                  </div>
                  <textarea rows={3} value={newNoteBody} onChange={(e) => setNewNoteBody(e.target.value)} placeholder="Write quick notes..." className="w-full px-3 py-2 rounded-lg text-xs focus:outline-none resize-none" style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }} />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {NOTE_DECK_PALETTE.map((sw, idx) => (
                        <button key={idx} type="button" onClick={() => setNewNoteColor(idx)} className="w-5 h-5 rounded-full border-2" style={{ background: sw.bg, borderColor: newNoteColor === idx ? sw.accent : 'rgba(255,255,255,0.2)' }} />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newNoteTitle.trim() && !newNoteBody.trim()) return;
                        sfx.playClick();
                        if (editingNoteId) {
                          const existing = notesList.find((n) => n.id === editingNoteId);
                          if (existing) onUpdateNote({ ...existing, title: newNoteTitle.trim() || 'Untitled Note', body: newNoteBody.trim(), tag: newNoteTag.trim() || '#general', colorIndex: newNoteColor });
                        } else {
                          onAddNote(newNoteTitle, newNoteBody, newNoteTag, newNoteColor);
                        }
                        setShowNoteComposer(false);
                        setEditingNoteId(null);
                      }}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold"
                      style={{ background: theme.accent, color: theme.accentText }}
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              )}
              {notesList.length === 0 ? (
                <div className="py-14 rounded-xl text-center space-y-2" style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}>
                  <StickyNote className="w-7 h-7 mx-auto opacity-60" style={{ color: theme.accent }} />
                  <div className="text-sm font-medium">No notes yet</div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {notesList.map((note) => {
                    const pal = NOTE_DECK_PALETTE[note.colorIndex % NOTE_DECK_PALETTE.length];
                    return (
                      <div key={note.id} className="p-4 rounded-xl space-y-2 border-l-4" style={{ background: theme.isLight ? theme.cardBg : pal.bg, borderColor: theme.border, borderLeftColor: pal.accent }}>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="px-2 py-0.5 rounded-full font-semibold" style={{ background: `${pal.accent}22`, color: pal.accent }}>{note.tag}</span>
                          <div className="flex gap-1">
                            <button onClick={() => { setEditingNoteId(note.id); setNewNoteTitle(note.title); setNewNoteBody(note.body); setNewNoteTag(note.tag); setNewNoteColor(note.colorIndex || 0); setShowNoteComposer(true); }}><Pencil className="w-3 h-3" /></button>
                            <button onClick={() => onDeleteNote(note.id)} className="text-rose-400"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        </div>
                        <div className="text-sm font-semibold">{note.title}</div>
                        {note.body && <p className="text-xs whitespace-pre-wrap" style={{ color: theme.mutedText }}>{note.body}</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ========================================================= */
            /* MAIN WORK VIEW (Today / Inbox / Project / Tag / Alerts)   */
            /* ========================================================= */
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
              {/* Inline Quick Add Bar (Super Productivity Syntax Support) */}
              <div className="px-4 md:px-6 pt-4 pb-2 space-y-2">
                <form onSubmit={handleAddItem} className="flex items-center gap-2">
                  <div
                    className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl"
                    style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                  >
                    <Plus className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
                    <input
                      ref={taskInputRef}
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder={`Add to ${headerTitle}... (optional: @tomorrow 3pm ~30m #tag)`}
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
                    className="p-2.5 rounded-xl"
                    style={{
                      background: showOptionalTime ? theme.accent : theme.inputBg,
                      color: showOptionalTime ? theme.accentText : theme.text,
                      border: `1px solid ${theme.border}`,
                    }}
                    title="Optional: set date & reminder time"
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                </form>

                {previewParsed && (previewParsed.dueTime || previewParsed.dueDate || previewParsed.timeEstimateMs || previewParsed.tagIds.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] px-1">
                    {previewParsed.dueDate && <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">{previewParsed.dueDate}</span>}
                    {previewParsed.dueTime && <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">{previewParsed.dueTime}</span>}
                    {previewParsed.timeEstimateMs && <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">~{formatDurationShort(previewParsed.timeEstimateMs)}</span>}
                    {previewParsed.tagIds.map((tg) => <span key={tg} className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300">#{tg}</span>)}
                  </div>
                )}

                {showOptionalTime && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <input type="date" value={optDate} onChange={(e) => setOptDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg" style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }} />
                    <input type="time" value={optTime} onChange={(e) => setOptTime(e.target.value)} className="px-2.5 py-1.5 rounded-lg" style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }} />
                  </div>
                )}
              </div>

              {/* Flat Hairline Task Rows (Super Productivity Style) */}
              <div className="flex-1 overflow-y-auto px-4 md:px-6 py-2">
                {visibleTasks.length === 0 ? (
                  <div className="py-12 px-4 rounded-xl text-center space-y-1.5" style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}>
                    <ListChecks className="w-7 h-7 mx-auto opacity-55" style={{ color: theme.todayColor }} />
                    <div className="text-sm font-medium">No tasks in {headerTitle}</div>
                    <p className="text-xs" style={{ color: theme.mutedText }}>Type above and press Enter, or switch to Planner / Notes.</p>
                  </div>
                ) : (
                  <div className="max-w-4xl mx-auto">
                    <div>
                      {pendingTasks.map((task) => {
                        const isCurrentTrack = activeTaskId === task.id && isTracking;
                        const isSelected = selectedTaskId === task.id;
                        const subCount = (task.subTasks || []).length;
                        const subDone = (task.subTasks || []).filter((s) => s.completed).length;
                        const taskListObj = data.lists.find((l) => l.id === task.listId);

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
                              if (dragTaskId && dragTaskId !== task.id) onReorderTasks(dragTaskId, task.id);
                              setDragTaskId(null);
                            }}
                            onClick={() => setSelectedTaskId(isSelected ? null : task.id)}
                            className="group relative flex items-center justify-between gap-2.5 px-3 py-2.5 cursor-pointer transition-colors"
                            style={{
                              background: isCurrentTrack
                                ? `${theme.trackAccent}18`
                                : isSelected
                                ? theme.cardHoverBg
                                : theme.borderless
                                ? 'transparent'
                                : theme.cardBg,
                              borderBottom: theme.borderless ? 'none' : `1px solid ${dragOverId === task.id ? theme.accent : theme.divider}`,
                              borderLeft: isSelected || isCurrentTrack ? `3px solid ${isCurrentTrack ? theme.trackAccent : theme.accent}` : '3px solid transparent',
                            }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              {!isMobile && (
                                <GripVertical className="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 cursor-grab shrink-0" />
                              )}
                              {/* 22px Circle Toggle */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playComplete();
                                  if (activeTaskId === task.id && isTracking) onToggleTracking();
                                  onToggleTask(task.id);
                                }}
                                className="w-[20px] h-[20px] rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-colors hover:border-emerald-400"
                                style={{ borderColor: theme.mutedText }}
                                title="Mark complete"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs md:text-[13.5px] font-medium truncate">{task.title}</span>
                                  {task.pinned && <Star className="w-3 h-3 fill-current shrink-0" style={{ color: theme.accent }} />}
                                </div>
                                {(subCount > 0 || (task.tagIds || []).length > 0 || (isTodayView && taskListObj)) && (
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]" style={{ color: theme.mutedText }}>
                                    {isTodayView && taskListObj && (
                                      <span className="inline-flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: taskListObj.color || '#29A1AA' }} />
                                        {taskListObj.name}
                                      </span>
                                    )}
                                    {subCount > 0 && <span>☑ {subDone}/{subCount}</span>}
                                    {(task.tagIds || []).map((tg) => (
                                      <span key={tg} style={{ color: '#A05DB1' }}>#{tg}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Right Metadata + Play Tracking Controls */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {(task.timeSpentMs || task.timeEstimateMs) && (
                                <span
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                                  style={{
                                    background: isCurrentTrack ? `${theme.trackAccent}28` : theme.inputBg,
                                    color: isCurrentTrack ? theme.trackAccent : theme.mutedText,
                                  }}
                                >
                                  {formatDurationShort(task.timeSpentMs)}
                                  {task.timeEstimateMs ? ` / ${formatDurationShort(task.timeEstimateMs)}` : ''}
                                </span>
                              )}

                              {(task.dueDate || task.dueTime) && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1" style={{ background: theme.inputBg, color: theme.accent }}>
                                  <Bell className="w-2.5 h-2.5" />
                                  <span>{[task.dueDate === todayStr ? 'Today' : task.dueDate, task.dueTime].filter(Boolean).join(' ')}</span>
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playClick();
                                  onTogglePlayTask(task.id);
                                }}
                                className={`p-1.5 rounded-full transition-opacity ${
                                  isCurrentTrack ? 'opacity-100' : 'opacity-65 md:opacity-0 md:group-hover:opacity-100'
                                }`}
                                style={{
                                  background: isCurrentTrack ? theme.trackAccent : theme.inputBg,
                                  color: isCurrentTrack ? '#FFFFFF' : theme.text,
                                }}
                                title={isCurrentTrack ? 'Pause timer' : 'Track time'}
                              >
                                {isCurrentTrack ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playClick();
                                  onTogglePin(task.id);
                                }}
                                className={`p-1 rounded ${task.pinned ? 'opacity-100' : 'opacity-0 md:group-hover:opacity-80'}`}
                                style={{ color: task.pinned ? theme.accent : theme.mutedText }}
                                title="Pin"
                              >
                                <Star className={`w-3.5 h-3.5 ${task.pinned ? 'fill-current' : ''}`} />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playClick();
                                  onDeleteTask(task.id);
                                }}
                                className="p-1 rounded text-rose-400 opacity-0 md:group-hover:opacity-90"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Completed Drawer */}
                    {completedTasks.length > 0 && (
                      <div className="pt-4 mt-3 border-t space-y-1.5" style={{ borderColor: theme.divider }}>
                        <div className="flex items-center justify-between text-xs px-1">
                          <button
                            onClick={() => setCompletedExpanded(!completedExpanded)}
                            className="flex items-center gap-1.5 font-semibold opacity-75 hover:opacity-100"
                          >
                            {completedExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                            <span>Done ({completedTasks.length})</span>
                          </button>
                          <button
                            onClick={() => onClearCompleted(currentList?.id)}
                            className="text-[11px] font-medium text-rose-400 hover:underline"
                          >
                            Clear Done
                          </button>
                        </div>

                        {completedExpanded && (
                          <div className="space-y-1">
                            {completedTasks.map((task) => (
                              <div
                                key={task.id}
                                onClick={() => onToggleTask(task.id)}
                                className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer opacity-55 hover:opacity-85"
                                style={{ borderBottom: theme.borderless ? 'none' : `1px solid ${theme.divider}` }}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-[18px] h-[18px] rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                                    <Check className="w-3 h-3" />
                                  </span>
                                  <span className="text-xs line-through truncate">{task.title}</span>
                                </div>
                                {Boolean(task.timeSpentMs) && (
                                  <span className="text-[10px] font-mono">{formatDurationShort(task.timeSpentMs)}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Right Slide-Over Task Detail Panel */}
          {selectedTask && !isSettingsView && !isAboutView && (
            <TaskDetailPanel
              task={selectedTask}
              lists={data.lists}
              theme={theme}
              onClose={() => setSelectedTaskId(null)}
              onUpdateTask={onUpdateTask}
              onDeleteTask={onDeleteTask}
            />
          )}
        </div>
      </div>

      {/* Focus Mode Overlay */}
      <FocusOverlay
        isOpen={isFocusOpen}
        onClose={() => setIsFocusOpen(false)}
        theme={theme}
        tasks={data.tasks}
        activeTaskId={activeTaskId}
        onSelectTask={onSelectActiveTask}
        isTracking={isTracking}
        onToggleTracking={onToggleTracking}
        onAddTrackedTime={onAddTrackedTime}
        workMinutes={data.settings.pomodoroWorkMin ?? 25}
        breakMinutes={data.settings.pomodoroBreakMin ?? 5}
        defaultMode={data.settings.focusModeDefault || 'pomodoro'}
      />

      {/* Finish Day / Daily Summary Modal */}
      <DailySummaryModal
        isOpen={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        theme={theme}
        tasks={data.tasks}
        lists={data.lists}
        onMoveRemainingToTomorrow={() => {
          const tmr = new Date();
          tmr.setDate(tmr.getDate() + 1);
          const tomorrowStr = formatLocalDate(tmr);
          onReplaceData({
            ...data,
            tasks: data.tasks.map((t) =>
              !t.completed && (t.inToday || t.dueDate === todayStr)
                ? { ...t, inToday: false, dueDate: tomorrowStr }
                : t
            ),
          });
          setIsSummaryOpen(false);
        }}
        onClearDoneToday={() => onClearCompleted()}
      />

      <PatchNoticeModal
        isOpen={isPatchModalOpen}
        updateInfo={updateInfo}
        theme={activePatchTheme(theme)}
        onClose={() => setIsPatchModalOpen(false)}
      />
    </div>
  );
};

function activePatchTheme(t: typeof THEMES.spDark) {
  return t;
}
