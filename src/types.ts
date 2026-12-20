export type ThemeKey =
  | 'spDark'
  | 'spLight'
  | 'darkBase'
  | 'glass'
  | 'velvet'
  | 'catppuccin'
  | 'dracula'
  | 'nord'
  | 'everforest'
  | 'plainspace'
  | 'zen'
  | 'transparent'
  | 'translucent'
  | 'obsidian'
  | 'taskeeLime'
  | 'graphite'
  | 'slate'
  | 'evergreen'
  | 'espresso'
  | 'cobaltIce'
  | 'proClean'
  | 'light';

export type NotificationTheme = 'match' | 'amber' | 'clean' | 'dark';

export type ReminderSoundPreset = 'fluent' | 'crystal' | 'pulse' | 'custom';

export type ViewMode = 'widget' | 'app';

export type LaunchMode = 'app' | 'install' | 'uninstall' | 'updated';

export type StartMode = 'widget' | 'app' | 'tray';
export type CloseBehavior = 'tray' | 'widget';
export type WidgetSnapCorner = 'top-right' | 'bottom-right' | 'top-left' | 'remember';
export type FocusModeType = 'pomodoro' | 'countdown' | 'flowtime';
export type BoardStatus = 'todo' | 'inProgress' | 'done';

export interface UpdateProgress {
  percent: number;
  downloadedMb: string;
  totalMb: string;
}

export interface SubTask {
  id: string;
  title: string;
  completed: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  tag: string;
  colorIndex: number;
  createdAt: string;
}

export interface TaskList {
  id: string;
  name: string;
  icon: string;
  color?: string;
  createdAt: string;
}

export interface ReminderStages {
  pre1?: boolean;
  exact?: boolean;
  lastMinuteNotified?: number;
}

export interface TaskItem {
  id: string;
  listId: string;
  title: string;
  notes?: string;
  completed: boolean;
  pinned?: boolean;
  order?: number;
  createdAt: string;
  completedAt?: string;
  dueDate?: string; // YYYY-MM-DD (strictly optional)
  dueTime?: string; // HH:mm (strictly optional)
  reminderEnabled?: boolean;
  reminderStages?: ReminderStages;
  subTasks?: SubTask[];
  timeEstimateMs?: number;
  timeSpentMs?: number;
  tagIds?: string[];
  boardStatus?: BoardStatus;
  inToday?: boolean;
}

export interface AppSettings {
  theme: ThemeKey;
  notificationTheme: NotificationTheme;
  notificationSound: ReminderSoundPreset;
  customSoundPath?: string;
  customSoundName?: string;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  snoozeMinutes: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  alwaysOnTop: boolean;
  startupOnBoot: boolean;
  widgetCollapsed: boolean;
  startMode: StartMode;
  closeBehavior: CloseBehavior;
  autoHideWidgetOverApps: boolean;
  widgetOpacity: number;
  widgetSnapCorner: WidgetSnapCorner;
  widgetX?: number;
  widgetY?: number;
  defaultStartupList: string;
  shortcutToggleWidget: string;
  shortcutSwitchMode: string;
  shortcutQuickCapture: string;
  autoBackupOnUpdate: boolean;
  syncFolderPath?: string;
  lowPowerMode?: boolean;
  pomodoroWorkMin?: number;
  pomodoroBreakMin?: number;
  focusModeDefault?: FocusModeType;
}

export interface DeckData {
  schemaVersion?: number;
  lists: TaskList[];
  tasks: TaskItem[];
  notes?: NoteItem[];
  settings: AppSettings;
}

export interface UpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
  downloadUrl: string;
  installerUrl?: string;
  portableUrl?: string;
  androidApkUrl?: string;
}

export interface ActiveToastReminder {
  id: string;
  taskId: string;
  title: string;
  subtitle: string;
  stage: 'pre1' | 'exact' | 'overdue' | 'test';
}
