import React, { useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Folder,
  Hash,
  Plus,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { BoardStatus, SubTask, TaskItem, TaskList } from '../types';
import type { ThemeSpec } from '../themes';
import { formatDurationShort } from '../services/storage';
import { sfx } from '../services/audio';

interface TaskDetailPanelProps {
  task: TaskItem | null;
  lists: TaskList[];
  theme: ThemeSpec;
  onClose: () => void;
  onUpdateTask: (updated: TaskItem) => void;
  onDeleteTask: (taskId: string) => void;
}

export const TaskDetailPanel: React.FC<TaskDetailPanelProps> = ({
  task,
  lists,
  theme,
  onClose,
  onUpdateTask,
  onDeleteTask,
}) => {
  const [subTitle, setSubTitle] = useState('');
  const [tagInput, setTagInput] = useState('');

  if (!task) return null;

  const subTasks = task.subTasks || [];
  const tags = task.tagIds || [];

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = subTitle.trim();
    if (!clean) return;
    sfx.playClick();
    const nextSub: SubTask = {
      id: 'sub-' + Date.now(),
      title: clean,
      completed: false,
    };
    onUpdateTask({ ...task, subTasks: [...subTasks, nextSub] });
    setSubTitle('');
  };

  const handleToggleSub = (subId: string) => {
    sfx.playClick();
    onUpdateTask({
      ...task,
      subTasks: subTasks.map((s) =>
        s.id === subId ? { ...s, completed: !s.completed } : s
      ),
    });
  };

  const handleDeleteSub = (subId: string) => {
    sfx.playClick();
    onUpdateTask({
      ...task,
      subTasks: subTasks.filter((s) => s.id !== subId),
    });
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tagInput.trim().replace(/^#/, '');
    if (!clean || tags.includes(clean)) {
      setTagInput('');
      return;
    }
    sfx.playClick();
    onUpdateTask({ ...task, tagIds: [...tags, clean] });
    setTagInput('');
  };

  return (
    <aside
      className="w-80 lg:w-96 shrink-0 border-l flex flex-col h-full overflow-y-auto z-20"
      style={{
        background: theme.sidebarBg,
        borderColor: theme.divider,
        color: theme.text,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: theme.divider }}
      >
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: theme.mutedText }}>
          Task Details
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onUpdateTask({ ...task, inToday: !task.inToday });
            }}
            className="px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1"
            style={{
              background: task.inToday ? `${theme.todayColor}22` : theme.inputBg,
              color: task.inToday ? theme.todayColor : theme.mutedText,
            }}
            title="Show in Today"
          >
            <Sun className="w-3 h-3" />
            <span>Today</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onUpdateTask({ ...task, pinned: !task.pinned });
            }}
            className="p-1.5 rounded-md"
            style={{ color: task.pinned ? theme.accent : theme.mutedText }}
            title="Pin to top"
          >
            <Star className={`w-3.5 h-3.5 ${task.pinned ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onDeleteTask(task.id);
              onClose();
            }}
            className="p-1.5 rounded-md text-rose-400 hover:opacity-80"
            title="Delete task"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md opacity-70 hover:opacity-100"
            title="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-5 text-xs">
        {/* Editable Title */}
        <div>
          <label className="block text-[10px] uppercase tracking-wider mb-1" style={{ color: theme.mutedText }}>
            Title
          </label>
          <input
            type="text"
            value={task.title}
            onChange={(e) => onUpdateTask({ ...task, title: e.target.value })}
            className="w-full px-3 py-2 rounded-lg text-sm font-medium focus:outline-none"
            style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
          />
        </div>

        {/* Project & Board Status */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="flex items-center gap-1 text-[10px] uppercase tracking-wider mb-1" style={{ color: theme.mutedText }}>
              <Folder className="w-3 h-3" /> Project
            </label>
            <select
              value={task.listId}
              onChange={(e) => onUpdateTask({ ...task, listId: e.target.value })}
              className="w-full px-2.5 py-2 rounded-lg focus:outline-none"
              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id} style={{ background: '#18181B', color: '#FAFAFA' }}>
                  {l.icon} {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider mb-1" style={{ color: theme.mutedText }}>
              Board Stage
            </label>
            <select
              value={task.completed ? 'done' : task.boardStatus || 'todo'}
              onChange={(e) => {
                const st = e.target.value as BoardStatus;
                onUpdateTask({
                  ...task,
                  boardStatus: st,
                  completed: st === 'done',
                  completedAt: st === 'done' ? new Date().toISOString() : undefined,
                });
              }}
              className="w-full px-2.5 py-2 rounded-lg focus:outline-none"
              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
            >
              <option value="todo" style={{ background: '#18181B', color: '#FAFAFA' }}>To Do</option>
              <option value="inProgress" style={{ background: '#18181B', color: '#FAFAFA' }}>In Progress</option>
              <option value="done" style={{ background: '#18181B', color: '#FAFAFA' }}>Done</option>
            </select>
          </div>
        </div>

        {/* Time Tracking & Estimate */}
        <div
          className="p-3 rounded-xl space-y-2.5"
          style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold">
              <Clock className="w-3.5 h-3.5" style={{ color: theme.accent }} />
              Time Spent / Estimate
            </span>
            <span className="font-mono text-[11px]" style={{ color: theme.accent }}>
              {formatDurationShort(task.timeSpentMs)} / {formatDurationShort(task.timeEstimateMs)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[15, 30, 60, 120].map((min) => {
              const ms = min * 60000;
              const active = task.timeEstimateMs === ms;
              return (
                <button
                  key={min}
                  type="button"
                  onClick={() => {
                    sfx.playClick();
                    onUpdateTask({ ...task, timeEstimateMs: active ? undefined : ms });
                  }}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium"
                  style={{
                    background: active ? theme.accent : theme.inputBg,
                    color: active ? theme.accentText : theme.text,
                    border: `1px solid ${theme.border}`,
                  }}
                >
                  {min >= 60 ? `${min / 60}h` : `${min}m`}
                </button>
              );
            })}
            {Boolean(task.timeSpentMs) && (
              <button
                type="button"
                onClick={() => onUpdateTask({ ...task, timeSpentMs: 0 })}
                className="ml-auto px-2 py-1 rounded-md text-[11px] opacity-70 hover:opacity-100"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Schedule & Persistent Reminder */}
        <div
          className="p-3 rounded-xl space-y-2.5"
          style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold">
              <Bell className="w-3.5 h-3.5" style={{ color: theme.accent }} />
              Schedule &amp; Alert
            </span>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(task.reminderEnabled)}
                onChange={(e) =>
                  onUpdateTask({
                    ...task,
                    reminderEnabled: e.target.checked,
                    reminderStages: {},
                  })
                }
                className="accent-current"
                style={{ color: theme.accent }}
              />
              <span className="text-[11px]">3-Stage Alert</span>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={task.dueDate || ''}
              onChange={(e) =>
                onUpdateTask({
                  ...task,
                  dueDate: e.target.value || undefined,
                  reminderEnabled: Boolean(e.target.value || task.dueTime),
                  reminderStages: {},
                })
              }
              className="px-2 py-1.5 rounded-lg text-[11px]"
              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
            />
            <input
              type="time"
              value={task.dueTime || ''}
              onChange={(e) =>
                onUpdateTask({
                  ...task,
                  dueTime: e.target.value || undefined,
                  reminderEnabled: Boolean(e.target.value || task.dueDate),
                  reminderStages: {},
                })
              }
              className="px-2 py-1.5 rounded-lg text-[11px]"
              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
            />
          </div>
        </div>

        {/* Subtasks */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: theme.mutedText }}>
            Subtasks ({subTasks.filter((s) => s.completed).length}/{subTasks.length})
          </div>
          <form onSubmit={handleAddSubtask} className="flex gap-1.5">
            <input
              type="text"
              value={subTitle}
              onChange={(e) => setSubTitle(e.target.value)}
              placeholder="Add subtask..."
              className="flex-1 px-2.5 py-1.5 rounded-lg text-xs focus:outline-none"
              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg font-semibold"
              style={{ background: theme.accent, color: theme.accentText }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
          <div className="space-y-1">
            {subTasks.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg"
                style={{ background: theme.inputBg }}
              >
                <button
                  type="button"
                  onClick={() => handleToggleSub(sub.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                >
                  <span
                    className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                    style={{
                      borderColor: sub.completed ? '#4CAF50' : theme.mutedText,
                      background: sub.completed ? '#4CAF50' : 'transparent',
                    }}
                  >
                    {sub.completed && <Check className="w-2.5 h-2.5 text-white" />}
                  </span>
                  <span className={`truncate ${sub.completed ? 'line-through opacity-55' : ''}`}>
                    {sub.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSub(sub.id)}
                  className="text-rose-400 opacity-70 hover:opacity-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-semibold" style={{ color: theme.mutedText }}>
            <Hash className="w-3 h-3" /> Tags
          </div>
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="Add tag (e.g. coding)..."
              className="flex-1 px-2.5 py-1.5 rounded-lg text-xs focus:outline-none"
              style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold"
              style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
            >
              Add
            </button>
          </form>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tg) => (
                <span
                  key={tg}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium"
                  style={{ background: 'rgba(160, 93, 177, 0.22)', color: theme.text }}
                >
                  #{tg}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTask({ ...task, tagIds: tags.filter((x) => x !== tg) })
                    }
                    className="opacity-70 hover:opacity-100"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <label className="block text-[10px] uppercase tracking-wider mb-1 font-semibold" style={{ color: theme.mutedText }}>
            Task Notes
          </label>
          <textarea
            rows={4}
            value={task.notes || ''}
            onChange={(e) => onUpdateTask({ ...task, notes: e.target.value })}
            placeholder="Write links, checklist steps, or thoughts..."
            className="w-full px-3 py-2 rounded-lg text-xs focus:outline-none resize-y"
            style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
          />
        </div>
      </div>
    </aside>
  );
};
