import type { DeckData, AppSettings } from '../types';
import { loadDeckFromNative, saveDeckToNative } from './platform';

const STORAGE_KEY = 'd_deck_v3_data';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'obsidian',
  notificationTheme: 'match',
  notificationSound: 'fluent',
  notificationsEnabled: true,
  soundEnabled: true,
  alwaysOnTop: true,
  startupOnBoot: false,
  widgetCollapsed: false,
};

// Strictly zero dummy or generic sample tasks — starts clean with Quick Tasks list ready
export const DEFAULT_DATA: DeckData = {
  lists: [
    {
      id: 'inbox',
      name: 'Quick Tasks',
      icon: '⚡',
      createdAt: new Date().toISOString(),
    },
  ],
  tasks: [],
  settings: DEFAULT_SETTINGS,
};

function sanitizeData(raw: Partial<DeckData> | null): DeckData {
  if (!raw) return DEFAULT_DATA;
  const lists = Array.isArray(raw.lists) && raw.lists.length > 0
    ? raw.lists
    : DEFAULT_DATA.lists;
  const tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(raw.settings || {}),
  };
  return { lists, tasks, settings };
}

export async function loadDeckData(): Promise<DeckData> {
  const native = await loadDeckFromNative();
  if (native) {
    const clean = sanitizeData(native);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {}
    return clean;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return sanitizeData(JSON.parse(raw));
    }
  } catch {}

  return DEFAULT_DATA;
}

export async function saveDeckData(data: DeckData): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
  await saveDeckToNative(data);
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
