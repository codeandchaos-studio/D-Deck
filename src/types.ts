export type ThemeKey =
  | 'obsidian'
  | 'graphite'
  | 'slate'
  | 'nord'
  | 'evergreen'
  | 'espresso'
  | 'cobaltIce'
  | 'proClean'
  | 'light'
  | 'glass'
  | 'transparent'
  | 'translucent';

export type NotificationTheme = 'match' | 'amber' | 'clean' | 'dark';

export type ReminderSoundPreset = 'fluent' | 'crystal' | 'pulse' | 'custom';

export type ViewMode = 'widget' | 'app';

export type LaunchMode = 'app' | 'install' | 'uninstall' | 'updated';

export interface UpdateProgress {
  percent: number;
  downloadedMb: string;
  totalMb: string;
}

export interface TaskList {
  id: string;
  name: string;
  icon: string;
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
  createdAt: string;
  completedAt?: string;
  dueDate?: string; // YYYY-MM-DD (strictly optional)
  dueTime?: string; // HH:mm (strictly optional)
  reminderEnabled?: boolean;
  reminderStages?: ReminderStages;
}

export interface AppSettings {
  theme: ThemeKey;
  notificationTheme: NotificationTheme;
  notificationSound: ReminderSoundPreset;
  customSoundPath?: string;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  alwaysOnTop: boolean;
  startupOnBoot: boolean;
  widgetCollapsed: boolean;
}

export interface DeckData {
  lists: TaskList[];
  tasks: TaskItem[];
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
