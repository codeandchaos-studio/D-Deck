import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Maximize2,
  Pencil,
  Pin,
  PinOff,
  Play,
  Pause,
  Star,
  X,
} from 'lucide-react';
import type { DeckData, TaskItem, ThemeKey } from '../types';
import { THEMES } from '../themes';
import { DDeckLogo } from './common/DDeckLogo';
import { ThreeAmbientCanvas } from './ThreeAmbientCanvas';
import { setWidgetCompactHeight } from '../services/platform';
import { detectOptionalTime, formatLocalDate, parseQuickTaskSyntax } from '../services/storage';
import { sfx } from '../services/audio';

interface WidgetViewProps {
  data: DeckData;
  quickCaptureTrigger?: number;
  activeTaskId?: string | null;
  isTracking?: boolean;
  onTogglePlayTask?: (taskId: string) => void;
  onAddTask: (
    listId: string,
    title: string,
    dueDate?: string,
    dueTime?: string,
    extra?: Partial<TaskItem>
  ) => void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onExpandToApp: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleCollapsed: () => void;
  onChangeTheme: (theme: ThemeKey) => void;
  onCloseToTray: () => void;
}

const ITEMS_PER_PAGE = 3;

export const WidgetView: React.FC<WidgetViewProps> = ({
  data,
  quickCaptureTrigger = 0,
  activeTaskId,
  isTracking,
  onTogglePlayTask,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onExpandToApp,
  onToggleAlwaysOnTop,
  onToggleCollapsed,
  onCloseToTray,
}) => {
  const initialList =
    data.settings.defaultStartupList === '__today'
      ? '__today'
      : data.lists.some((l) => l.id === data.settings.defaultStartupList)
      ? data.settings.defaultStartupList
      : '__today';
  const [selectedListId, setSelectedListId] = useState<string>(initialList);
  const [quickInput, setQuickInput] = useState('');
  const [page, setPage] = useState(0);
  const [pendingOnly, setPendingOnly] = useState(true);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const lastHeightRef = useRef<number>(0);

  const theme = THEMES[data.settings.theme] || THEMES.spDark;
  const todayStr = formatLocalDate(new Date());
  const collapsed = data.settings.widgetCollapsed;
  const widgetOpacity = Math.max(65, Math.min(100, data.settings.widgetOpacity ?? 100)) / 100;

  useEffect(() => {
    if (quickCaptureTrigger > 0) {
      if (collapsed) {
        onToggleCollapsed();
      }
      setTimeout(() => {
        quickInputRef.current?.focus();
      }, 60);
    }
  }, [quickCaptureTrigger]);

  const detectedSmartTime = detectOptionalTime(quickInput);

  // Resolve current slice — pinned first, optional Pending-Only filter, strict max 3 visible items
  const listTasks: TaskItem[] = (
    selectedListId === '__today'
      ? data.tasks.filter((t) => t.inToday || t.dueDate === todayStr)
      : selectedListId === '__reminders'
      ? data.tasks.filter((t) => t.dueTime || t.dueDate)
      : data.tasks.filter((t) => t.listId === selectedListId)
  ).sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  const pendingCount = listTasks.filter((t) => !t.completed).length;
  const filteredTasks = pendingOnly ? listTasks.filter((t) => !t.completed) : listTasks;

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleSlice = filteredTasks.slice(
    safePage * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE + ITEMS_PER_PAGE
  );

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const sync = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0 && Math.abs(h - lastHeightRef.current) >= 2) {
        lastHeightRef.current = h;
        setWidgetCompactHeight(h);
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [collapsed, visibleSlice.length, selectedListId, editingTaskId, pendingOnly, Boolean(detectedSmartTime)]);

  const handleQuickSubmit = (e: React.FormEvent, attachTime?: string) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const isSpecial = selectedListId === '__reminders' || selectedListId === '__today';
    const targetList = isSpecial ? data.lists[0]?.id || 'inbox' : selectedListId;
    const parsed = parseQuickTaskSyntax(quickInput);
    sfx.playClick();
    onAddTask(
      targetList,
      parsed.title,
      parsed.dueDate || (attachTime ? todayStr : undefined),
      attachTime || parsed.dueTime,
      {
        timeEstimateMs: parsed.timeEstimateMs,
        tagIds: parsed.tagIds.length > 0 ? parsed.tagIds : undefined,
        inToday: selectedListId === '__today' || parsed.dueDate === todayStr,
      }
    );
    setQuickInput('');
    setPage(0);
  };

  const startInlineEdit = (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    sfx.playClick();
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditTime(task.dueTime || '');
  };

  const saveInlineEdit = (task: TaskItem) => {
    if (!editTitle.trim()) {
      setEditingTaskId(null);
      return;
    }
    sfx.playClick();
    const hasTime = Boolean(editTime);
    onUpdateTask({
      ...task,
      title: editTitle.trim(),
      dueDate: task.dueDate || (hasTime ? formatLocalDate(new Date()) : undefined),
      dueTime: editTime || undefined,
      reminderEnabled: Boolean(task.dueDate || hasTime),
      reminderStages: {},
    });
    setEditingTaskId(null);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full rounded-xl overflow-hidden flex flex-col transition-colors duration-200"
      style={{
        background: theme.surfaceBg,
        color: theme.text,
        border: `1px solid ${theme.border}`,
        backdropFilter: data.settings.lowPowerMode ? 'none' : `blur(${theme.blurPx}px) saturate(140%)`,
        boxShadow: '0 18px 42px rgba(0,0,0,0.45)',
        opacity: widgetOpacity,
      }}
    >
      <ThreeAmbientCanvas
        colorA={theme.threeColorA}
        colorB={theme.threeColorB}
        opacity={theme.isLight ? 0.08 : 0.18}
        lowPowerMode={Boolean(data.settings.lowPowerMode)}
      />

      {/* Compact Drag Header */}
      <div
        data-tauri-drag-region
        className="relative z-10 flex items-center justify-between px-2.5 py-2 border-b cursor-move"
        style={{ borderColor: theme.border, background: theme.sidebarBg }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <DDeckLogo size="sm" showText={false} />
          <select
            value={selectedListId}
            onChange={(e) => {
              sfx.playClick();
              setSelectedListId(e.target.value);
              setPage(0);
            }}
            className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer truncate max-w-[130px]"
            style={{ color: theme.text }}
          >
            <option value="__today" style={{ background: '#18181B', color: '#FAFAFA' }}>
              ☀️ Today ({data.tasks.filter((t) => !t.completed && (t.inToday || t.dueDate === todayStr)).length})
            </option>
            {data.lists.map((l) => (
              <option key={l.id} value={l.id} style={{ background: '#18181B', color: '#FAFAFA' }}>
                {l.icon} {l.name} ({data.tasks.filter((t) => t.listId === l.id).length})
              </option>
            ))}
            <option value="__reminders" style={{ background: '#18181B', color: '#FAFAFA' }}>
              🔔 Reminders ({data.tasks.filter((t) => t.dueTime || t.dueDate).length})
            </option>
          </select>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => {
              sfx.playClick();
              setPendingOnly(!pendingOnly);
              setPage(0);
            }}
            className="px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors mr-0.5"
            style={{
              background: pendingOnly ? theme.accent : 'transparent',
              color: pendingOnly ? theme.accentText : theme.mutedText,
              borderColor: theme.border,
            }}
            title={pendingOnly ? 'Showing pending only (click for All)' : 'Showing all items'}
          >
            {pendingOnly ? `${pendingCount}` : 'All'}
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              onToggleAlwaysOnTop();
            }}
            className="p-1 rounded-md transition-opacity opacity-75 hover:opacity-100"
            title={data.settings.alwaysOnTop ? 'Pinned on top' : 'Unpinned'}
          >
            {data.settings.alwaysOnTop ? (
              <Pin className="w-3 h-3" style={{ color: theme.accent }} />
            ) : (
              <PinOff className="w-3 h-3" />
            )}
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              onToggleCollapsed();
            }}
            className="p-1 rounded-md opacity-75 hover:opacity-100"
            title={collapsed ? 'Show items' : 'Collapse to compact bar'}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              onExpandToApp();
            }}
            className="p-1 rounded-md opacity-75 hover:opacity-100"
            title="Open Windows App"
          >
            <Maximize2 className="w-3 h-3" />
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              onCloseToTray();
            }}
            className="p-1 rounded-md opacity-65 hover:opacity-100 hover:text-rose-400"
            title="Hide to tray"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Ultra-Compact Body (Hidden when collapsed into 38px bar) */}
      {!collapsed && (
        <div className="relative z-10 p-2.5 space-y-2">
          {/* 1-Line Quick Add + Optional Smart Time Chip */}
          <form onSubmit={(e) => handleQuickSubmit(e)} className="space-y-1">
            <input
              ref={quickInputRef}
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="+ Add item, press Enter..."
              className="w-full px-2.5 py-1.5 rounded-lg text-xs focus:outline-none transition-colors"
              style={{
                background: theme.inputBg,
                color: theme.text,
                border: `1px solid ${theme.border}`,
              }}
            />
            {detectedSmartTime && (
              <button
                type="button"
                onClick={(e) => handleQuickSubmit(e, detectedSmartTime)}
                className="w-full px-2 py-1 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 border"
                style={{
                  background: theme.cardBg,
                  borderColor: theme.accent,
                  color: theme.accent,
                }}
              >
                <Clock className="w-2.5 h-2.5" />
                <span>Add with {detectedSmartTime} reminder</span>
              </button>
            )}
          </form>

          {/* Max 3-Item Slice */}
          {visibleSlice.length === 0 ? (
            <div className="py-2 text-center text-[11px]" style={{ color: theme.mutedText }}>
              {pendingOnly && listTasks.length > 0
                ? 'All done — switch filter to see completed'
                : 'Empty list — type above to add'}
            </div>
          ) : (
            <div className="space-y-1">
              {visibleSlice.map((task) => {
                if (editingTaskId === task.id) {
                  return (
                    <div
                      key={task.id}
                      onClick={(e) => e.stopPropagation()}
                      className="p-2 rounded-lg space-y-1.5"
                      style={{ background: theme.cardBg, border: `1px solid ${theme.accent}` }}
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveInlineEdit(task);
                          if (e.key === 'Escape') setEditingTaskId(null);
                        }}
                        autoFocus
                        className="w-full px-2 py-1 rounded text-[11px] focus:outline-none"
                        style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          className="px-1.5 py-0.5 rounded text-[10px]"
                          style={{ background: theme.inputBg, color: theme.text, border: `1px solid ${theme.border}` }}
                        />
                        <button
                          type="button"
                          onClick={() => setEditingTaskId(null)}
                          className="ml-auto px-1.5 py-0.5 text-[10px] opacity-70"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveInlineEdit(task)}
                          className="px-2 py-0.5 rounded text-[10px] font-semibold"
                          style={{ background: theme.accent, color: theme.accentText }}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={task.id}
                    onDoubleClick={(e) => startInlineEdit(task, e)}
                    onClick={() => {
                      if (!task.completed) sfx.playComplete();
                      else sfx.playClick();
                      onToggleTask(task.id);
                    }}
                    className="group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-all"
                    style={{
                      background: theme.cardBg,
                      border: `1px solid ${task.pinned ? theme.accent : theme.border}`,
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-all"
                        style={{
                          borderColor: task.completed ? '#4CAF50' : theme.mutedText,
                          background: task.completed ? '#4CAF50' : 'transparent',
                          color: '#FFFFFF',
                        }}
                      >
                        {task.completed && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                      {task.pinned && <Star className="w-2.5 h-2.5 shrink-0 fill-current" style={{ color: theme.accent }} />}
                      <span
                        className={`text-xs truncate ${
                          task.completed ? 'line-through opacity-45' : ''
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onTogglePlayTask && !task.completed && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            sfx.playClick();
                            onTogglePlayTask(task.id);
                          }}
                          className={`p-0.5 rounded transition-opacity ${
                            activeTaskId === task.id && isTracking
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100'
                          }`}
                          style={{
                            color:
                              activeTaskId === task.id && isTracking
                                ? theme.trackAccent
                                : theme.mutedText,
                          }}
                          title={activeTaskId === task.id && isTracking ? 'Pause timer' : 'Track time'}
                        >
                          {activeTaskId === task.id && isTracking ? (
                            <Pause className="w-2.5 h-2.5" />
                          ) : (
                            <Play className="w-2.5 h-2.5" />
                          )}
                        </button>
                      )}
                      {(task.dueTime || task.dueDate) && (
                        <Bell className="w-2.5 h-2.5" style={{ color: theme.accent }} />
                      )}
                      <button
                        onClick={(e) => startInlineEdit(task, e)}
                        className="opacity-0 group-hover:opacity-100 p-0.5 opacity-70 hover:opacity-100"
                        title="Quick edit"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.playClick();
                          onDeleteTask(task.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 text-rose-400"
                        title="Delete"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact Paging Footer */}
          <div
            className="pt-1.5 border-t flex items-center justify-between text-[10px]"
            style={{ borderColor: theme.border, color: theme.mutedText }}
          >
            <span>
              {filteredTasks.length === 0
                ? '0 items'
                : `${safePage * ITEMS_PER_PAGE + 1}–${Math.min(
                    (safePage + 1) * ITEMS_PER_PAGE,
                    filteredTasks.length
                  )} of ${filteredTasks.length}`}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    sfx.playClick();
                    setPage((p) => Math.max(0, p - 1));
                  }}
                  disabled={safePage === 0}
                  className="p-0.5 rounded disabled:opacity-30 hover:opacity-100"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    sfx.playClick();
                    setPage((p) => Math.min(totalPages - 1, p + 1));
                  }}
                  disabled={safePage >= totalPages - 1}
                  className="p-0.5 rounded disabled:opacity-30 hover:opacity-100"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
