import type { DeckData, AppSettings, TaskList, TaskItem, NoteItem } from '../types';
import { isAndroidDevice, loadDeckFromNative, saveDeckToNative } from './platform';

const STORAGE_KEY = 'd_deck_data';
const LEGACY_STORAGE_KEYS = ['d_deck_v3_data'];
export const CURRENT_SCHEMA_VERSION = 3;

export function formatLocalDate(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function detectOptionalTime(text: string): string | null {
  const colonMatch = text.match(/\b(\d{1,2}):([0-5]\d)\s*(am|pm)?\b/i);
  if (colonMatch) {
    let hh = parseInt(colonMatch[1], 10);
    const mm = parseInt(colonMatch[2], 10);
    const meridiem = (colonMatch[3] || '').toLowerCase();
    if (meridiem === 'pm' && hh < 12) hh += 12;
    if (meridiem === 'am' && hh === 12) hh = 0;
    if (hh >= 0 && hh <= 23) {
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
  }
  const amPmMatch = text.match(/\b(1[0-2]|[1-9])\s*(am|pm)\b/i);
  if (amPmMatch) {
    let hh = parseInt(amPmMatch[1], 10);
    const meridiem = amPmMatch[2].toLowerCase();
    if (meridiem === 'pm' && hh < 12) hh += 12;
    if (meridiem === 'am' && hh === 12) hh = 0;
    return `${String(hh).padStart(2, '0')}:00`;
  }
  return null;
}

function syncAndroidWidgetBridge(data: DeckData): void {
  if (!isAndroidDevice()) return;
  try {
    const bridge = (window as unknown as {
      DDeckAndroid?: { syncWidgetAndAlarms?: (json: string) => void };
    }).DDeckAndroid;
    if (bridge?.syncWidgetAndAlarms) {
      const payload = {
        theme: data.settings.theme,
        snoozeMinutes: data.settings.snoozeMinutes ?? 10,
        lists: data.lists,
        tasks: data.tasks,
      };
      bridge.syncWidgetAndAlarms(JSON.stringify(payload));
    }
  } catch {}
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'obsidian',
  notificationTheme: 'match',
  notificationSound: 'fluent',
  notificationsEnabled: true,
  soundEnabled: true,
  soundVolume: 90,
  snoozeMinutes: 10,
  quietHoursEnabled: false,
  quietHoursStart: '22:30',
  quietHoursEnd: '07:30',
  alwaysOnTop: true,
  startupOnBoot: false,
  widgetCollapsed: false,
  startMode: 'widget',
  closeBehavior: 'tray',
  autoHideWidgetOverApps: true,
  widgetOpacity: 100,
  widgetSnapCorner: 'top-right',
  defaultStartupList: 'inbox',
  shortcutToggleWidget: 'CommandOrControl+Shift+D',
  shortcutSwitchMode: 'CommandOrControl+Shift+E',
  shortcutQuickCapture: 'CommandOrControl+Shift+N',
  autoBackupOnUpdate: true,
  lowPowerMode: false,
};

// Strictly zero dummy or generic sample tasks — starts clean with Quick Tasks list ready
export const DEFAULT_DATA: DeckData = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  lists: [
    {
      id: 'inbox',
      name: 'Quick Tasks',
      icon: '⚡',
      createdAt: new Date().toISOString(),
    },
  ],
  tasks: [],
  notes: [],
  settings: DEFAULT_SETTINGS,
};

interface LegacyV2Task {
  id?: string;
  title?: string;
  description?: string;
  category?: string;
  completed?: boolean;
  createdAt?: string;
  completedAt?: string;
  dueDate?: string;
  dueTime?: string;
  reminderEnabled?: boolean;
  reminderStages?: TaskItem['reminderStages'];
}

export function sanitizeData(raw: Partial<DeckData> | Record<string, unknown> | null): DeckData {
  if (!raw || typeof raw !== 'object') return DEFAULT_DATA;
  const obj = raw as Record<string, unknown>;

  // Handle legacy v2.x JSON structure (had `tasks` + `category`, without `lists`)
  let lists: TaskList[] = Array.isArray(obj.lists) && obj.lists.length > 0
    ? (obj.lists as TaskList[])
    : [...DEFAULT_DATA.lists];
  let tasks: TaskItem[] = [];

  if (Array.isArray(obj.tasks)) {
    const listMap = new Map<string, TaskList>(lists.map((l) => [l.id, l]));
    tasks = (obj.tasks as Array<TaskItem & LegacyV2Task>).map((t, idx) => {
      let listId = t.listId;
      if (!listId) {
        const cat = (t.category || '').trim();
        if (cat && cat.toLowerCase() !== 'general' && cat.toLowerCase() !== 'quick tasks') {
          const slug = 'list-' + cat.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          if (!listMap.has(slug)) {
            listMap.set(slug, {
              id: slug,
              name: cat.charAt(0).toUpperCase() + cat.slice(1),
              icon: '📋',
              createdAt: t.createdAt || new Date().toISOString(),
            });
          }
          listId = slug;
        } else {
          listId = lists[0]?.id || 'inbox';
        }
      }
      return {
        id: t.id || `task-migrated-${Date.now()}-${idx}`,
        listId,
        title: t.title || 'Untitled item',
        notes: t.notes ?? t.description,
        completed: Boolean(t.completed),
        createdAt: t.createdAt || new Date().toISOString(),
        completedAt: t.completedAt,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        reminderEnabled: t.reminderEnabled,
        reminderStages: t.reminderStages,
      };
    });
    lists = Array.from(listMap.values());
  }

  const notes: NoteItem[] = Array.isArray(obj.notes)
    ? (obj.notes as NoteItem[]).map((n, idx) => ({
        id: n.id || `note-${Date.now()}-${idx}`,
        title: n.title || 'Untitled Note',
        body: n.body || '',
        tag: n.tag || '#general',
        colorIndex: typeof n.colorIndex === 'number' ? n.colorIndex : idx % 3,
        createdAt: n.createdAt || new Date().toISOString(),
      }))
    : [];

  const rawSettings = (obj.settings || {}) as Partial<AppSettings>;
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
  };
  return { schemaVersion: CURRENT_SCHEMA_VERSION, lists, tasks, notes, settings };
}

export function mergeDeckData(base: DeckData, incoming: DeckData): DeckData {
  const listIds = new Set(base.lists.map((l) => l.id));
  const mergedLists = [...base.lists];
  for (const l of incoming.lists) {
    if (!listIds.has(l.id)) {
      listIds.add(l.id);
      mergedLists.push(l);
    }
  }
  const taskIds = new Set(base.tasks.map((t) => t.id));
  const mergedTasks = [...base.tasks];
  for (const t of incoming.tasks) {
    if (!taskIds.has(t.id)) {
      taskIds.add(t.id);
      mergedTasks.push(t);
    }
  }
  const noteIds = new Set((base.notes || []).map((n) => n.id));
  const mergedNotes = [...(base.notes || [])];
  for (const n of incoming.notes || []) {
    if (!noteIds.has(n.id)) {
      noteIds.add(n.id);
      mergedNotes.push(n);
    }
  }
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    lists: mergedLists,
    tasks: mergedTasks,
    notes: mergedNotes,
    settings: base.settings,
  };
}

export async function loadDeckData(): Promise<DeckData> {
  const native = await loadDeckFromNative();
  if (native) {
    const clean = sanitizeData(native);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {}
    syncAndroidWidgetBridge(clean);
    return clean;
  }

  for (const key of [STORAGE_KEY, ...LEGACY_STORAGE_KEYS]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const clean = sanitizeData(JSON.parse(raw));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        syncAndroidWidgetBridge(clean);
        return clean;
      }
    } catch {}
  }

  syncAndroidWidgetBridge(DEFAULT_DATA);
  return DEFAULT_DATA;
}

export async function saveDeckData(data: DeckData): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
  syncAndroidWidgetBridge(data);
  await saveDeckToNative(data);
  syncAndroidWidgetBridge(data);
}

export function exportDataAsJSON(data: DeckData): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `d-deck-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
