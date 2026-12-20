import React from 'react';
import {
  Calendar,
  Check,
  Clock,
  Kanban,
  Play,
  Plus,
  Sun,
} from 'lucide-react';
import type { BoardStatus, TaskItem, TaskList } from '../types';
import type { ThemeSpec } from '../themes';
import { formatDurationShort, formatLocalDate } from '../services/storage';
import { sfx } from '../services/audio';

interface SharedViewProps {
  tasks: TaskItem[];
  lists: TaskList[];
  theme: ThemeSpec;
  activeTaskId: string | null;
  isTracking: boolean;
  onSelectTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (updated: TaskItem) => void;
  onPlayTask: (taskId: string) => void;
  onQuickAddScheduled: (title: string, dueDate?: string, dueTime?: string, inToday?: boolean) => void;
}

export const PlannerView: React.FC<SharedViewProps> = ({
  tasks,
  lists,
  theme,
  onSelectTask,
  onToggleTask,
  onUpdateTask,
  onPlayTask,
}) => {
  const today = new Date();
  const todayStr = formatLocalDate(today);
  const tmrw = new Date(today);
  tmrw.setDate(tmrw.getDate() + 1);
  const tomorrowStr = formatLocalDate(tmrw);

  const pending = tasks.filter((t) => !t.completed);
  const todayTasks = pending.filter((t) => t.inToday || t.dueDate === todayStr);
  const tomorrowTasks = pending.filter((t) => t.dueDate === tomorrowStr && !t.inToday);
  const upcomingTasks = pending.filter(
    (t) => t.dueDate && t.dueDate > tomorrowStr && !t.inToday
  );
  const backlogTasks = pending.filter((t) => !t.dueDate && !t.inToday);

  const buckets = [
    {
      key: 'today',
      title: 'Today',
      subtitle: todayStr,
      color: theme.todayColor,
      items: todayTasks,
      actionLabel: null as string | null,
    },
    {
      key: 'tomorrow',
      title: 'Tomorrow',
      subtitle: tomorrowStr,
      color: theme.accent,
      items: tomorrowTasks,
      actionLabel: '+ Today',
    },
    {
      key: 'upcoming',
      title: 'Upcoming',
      subtitle: 'Later dates',
      color: '#29A1AA',
      items: upcomingTasks,
      actionLabel: '+ Today',
    },
    {
      key: 'backlog',
      title: 'Backlog / Unscheduled',
      subtitle: 'No date set',
      color: theme.mutedText,
      items: backlogTasks,
      actionLabel: '+ Today',
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {buckets.map((b) => (
          <div
            key={b.key}
            className="rounded-xl p-3.5 space-y-2.5"
            style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
          >
            <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: theme.divider }}>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: b.color }} />
                <div>
                  <div className="text-xs font-bold">{b.title}</div>
                  <div className="text-[10px]" style={{ color: theme.mutedText }}>{b.subtitle}</div>
                </div>
              </div>
              <span className="text-xs font-semibold opacity-65 tabular-nums">{b.items.length}</span>
            </div>

            {b.items.length === 0 ? (
              <div className="py-6 text-center text-[11px]" style={{ color: theme.mutedText }}>
                Nothing planned
              </div>
            ) : (
              <div className="space-y-1.5">
                {b.items.map((task) => {
                  const list = lists.find((l) => l.id === task.listId);
                  return (
                    <div
                      key={task.id}
                      onClick={() => onSelectTask(task)}
                      className="p-2.5 rounded-lg cursor-pointer transition-colors space-y-1.5"
                      style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            sfx.playComplete();
                            onToggleTask(task.id);
                          }}
                          className="w-4 h-4 mt-0.5 rounded-full border shrink-0 hover:border-emerald-400"
                          style={{ borderColor: theme.mutedText }}
                        />
                        <span className="text-xs font-medium leading-snug flex-1">{task.title}</span>
                      </div>

                      <div className="flex items-center justify-between text-[10px] pl-6" style={{ color: theme.mutedText }}>
                        <span className="truncate">{list ? `${list.icon} ${list.name}` : 'Inbox'}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {task.dueTime && <span style={{ color: theme.accent }}>{task.dueTime}</span>}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              sfx.playClick();
                              onPlayTask(task.id);
                            }}
                            className="p-1 rounded hover:opacity-100"
                            title="Start timer"
                          >
                            <Play className="w-2.5 h-2.5" />
                          </button>
                          {b.actionLabel && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                sfx.playClick();
                                onUpdateTask({ ...task, inToday: true, dueDate: todayStr });
                              }}
                              className="px-1.5 py-0.5 rounded font-semibold"
                              style={{ background: `${theme.todayColor}25`, color: theme.todayColor }}
                            >
                              + Today
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const ScheduleTimelineView: React.FC<SharedViewProps> = ({
  tasks,
  theme,
  onSelectTask,
  onUpdateTask,
  onToggleTask,
}) => {
  const todayStr = formatLocalDate(new Date());
  const pending = tasks.filter((t) => !t.completed);
  const scheduledToday = pending
    .filter((t) => t.dueTime && (!t.dueDate || t.dueDate === todayStr))
    .sort((a, b) => (a.dueTime || '').localeCompare(b.dueTime || ''));
  const unscheduledToday = pending.filter((t) => !t.dueTime && (t.inToday || t.dueDate === todayStr));

  const hours = Array.from({ length: 15 }, (_, i) => i + 8); // 08:00 - 22:00

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col lg:flex-row gap-4">
      {/* Timeline Grid */}
      <div
        className="flex-1 rounded-xl p-4 space-y-1"
        style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
      >
        <div className="flex items-center justify-between pb-2 mb-2 border-b" style={{ borderColor: theme.divider }}>
          <div className="flex items-center gap-2 text-xs font-bold">
            <Calendar className="w-4 h-4" style={{ color: theme.todayColor }} />
            <span>Today Schedule ({todayStr})</span>
          </div>
          <span className="text-[11px]" style={{ color: theme.mutedText }}>
            {scheduledToday.length} scheduled
          </span>
        </div>

        <div className="space-y-1">
          {hours.map((hr) => {
            const prefix = `${String(hr).padStart(2, '0')}:`;
            const slotTasks = scheduledToday.filter((t) => t.dueTime?.startsWith(prefix));
            return (
              <div
                key={hr}
                className="flex items-stretch gap-3 min-h-[38px] py-1 border-b"
                style={{ borderColor: theme.divider }}
              >
                <div className="w-14 shrink-0 text-[11px] font-mono pt-1" style={{ color: theme.mutedText }}>
                  {prefix}00
                </div>
                <div className="flex-1 flex flex-wrap gap-2 items-center">
                  {slotTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => onSelectTask(t)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs cursor-pointer border-l-4"
                      style={{
                        background: `${theme.todayColor}22`,
                        borderLeftColor: theme.todayColor,
                        borderTop: `1px solid ${theme.border}`,
                        borderRight: `1px solid ${theme.border}`,
                        borderBottom: `1px solid ${theme.border}`,
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.playComplete();
                          onToggleTask(t.id);
                        }}
                        className="w-3.5 h-3.5 rounded-full border shrink-0"
                        style={{ borderColor: theme.todayColor }}
                      />
                      <span className="font-mono text-[10px]" style={{ color: theme.todayColor }}>
                        {t.dueTime}
                      </span>
                      <span className="font-medium">{t.title}</span>
                      {Boolean(t.timeEstimateMs) && (
                        <span className="text-[10px] opacity-70">({formatDurationShort(t.timeEstimateMs)})</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sidebar: Unscheduled Today tasks to slot quickly */}
      <div
        className="w-full lg:w-72 shrink-0 rounded-xl p-4 space-y-2.5 h-fit"
        style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
      >
        <div className="flex items-center gap-2 text-xs font-bold pb-2 border-b" style={{ borderColor: theme.divider }}>
          <Sun className="w-4 h-4" style={{ color: theme.accent }} />
          <span>Unscheduled Today ({unscheduledToday.length})</span>
        </div>
        {unscheduledToday.length === 0 ? (
          <p className="text-[11px] py-3" style={{ color: theme.mutedText }}>
            Add tasks with a clock time or tag them to Today to slot them here.
          </p>
        ) : (
          <div className="space-y-1.5">
            {unscheduledToday.map((t) => (
              <div
                key={t.id}
                className="p-2.5 rounded-lg text-xs space-y-1.5"
                style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
              >
                <div className="font-medium truncate">{t.title}</div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3 h-3" style={{ color: theme.accent }} />
                  <input
                    type="time"
                    value={t.dueTime || ''}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      onUpdateTask({
                        ...t,
                        dueDate: todayStr,
                        dueTime: e.target.value,
                        reminderEnabled: true,
                        reminderStages: {},
                      });
                    }}
                    className="px-2 py-0.5 rounded text-[11px] focus:outline-none"
                    style={{ background: theme.cardBg, border: `1px solid ${theme.border}`, color: theme.text }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const KanbanBoardsView: React.FC<SharedViewProps> = ({
  tasks,
  lists,
  theme,
  onSelectTask,
  onUpdateTask,
  onQuickAddScheduled,
}) => {
  const [quickBoardText, setQuickBoardText] = React.useState('');
  const columns: { key: BoardStatus; title: string; color: string }[] = [
    { key: 'todo', title: 'To Do', color: theme.todayColor },
    { key: 'inProgress', title: 'In Progress', color: theme.trackAccent },
    { key: 'done', title: 'Done', color: '#4CAF50' },
  ];

  const getStatus = (t: TaskItem): BoardStatus =>
    t.completed ? 'done' : t.boardStatus === 'inProgress' ? 'inProgress' : 'todo';

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const clean = quickBoardText.trim();
          if (!clean) return;
          sfx.playClick();
          onQuickAddScheduled(clean);
          setQuickBoardText('');
        }}
        className="flex items-center gap-2 max-w-md"
      >
        <input
          type="text"
          value={quickBoardText}
          onChange={(e) => setQuickBoardText(e.target.value)}
          placeholder="Add card to board..."
          className="flex-1 px-3 py-2 rounded-lg text-xs focus:outline-none"
          style={{ background: theme.inputBg, border: `1px solid ${theme.border}`, color: theme.text }}
        />
        <button
          type="submit"
          className="px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1"
          style={{ background: theme.accent, color: theme.accentText }}
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
        {columns.map((col) => {
          const items = tasks.filter((t) => getStatus(t) === col.key);
          return (
            <div
              key={col.key}
              className="rounded-xl p-3.5 space-y-2.5"
              style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
            >
              <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: theme.divider }}>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Kanban className="w-3.5 h-3.5" style={{ color: col.color }} />
                  <span>{col.title}</span>
                </div>
                <span className="text-xs opacity-65 tabular-nums">{items.length}</span>
              </div>

              {items.length === 0 ? (
                <div className="py-8 text-center text-[11px]" style={{ color: theme.mutedText }}>
                  Empty column
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((t) => {
                    const list = lists.find((l) => l.id === t.listId);
                    return (
                      <div
                        key={t.id}
                        onClick={() => onSelectTask(t)}
                        className="p-3 rounded-lg cursor-pointer space-y-2"
                        style={{ background: theme.inputBg, border: `1px solid ${theme.border}` }}
                      >
                        <div className={`text-xs font-medium ${t.completed ? 'line-through opacity-55' : ''}`}>
                          {t.title}
                        </div>
                        <div className="flex items-center justify-between text-[10px]" style={{ color: theme.mutedText }}>
                          <span>{list ? `${list.icon} ${list.name}` : 'Inbox'}</span>
                          <div className="flex items-center gap-1">
                            {col.key !== 'todo' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playClick();
                                  onUpdateTask({ ...t, boardStatus: 'todo', completed: false, completedAt: undefined });
                                }}
                                className="px-1.5 py-0.5 rounded"
                                style={{ background: theme.cardBg }}
                              >
                                To Do
                              </button>
                            )}
                            {col.key !== 'inProgress' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playClick();
                                  onUpdateTask({ ...t, boardStatus: 'inProgress', completed: false, completedAt: undefined });
                                }}
                                className="px-1.5 py-0.5 rounded"
                                style={{ background: `${theme.trackAccent}22`, color: theme.trackAccent }}
                              >
                                Doing
                              </button>
                            )}
                            {col.key !== 'done' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sfx.playComplete();
                                  onUpdateTask({
                                    ...t,
                                    boardStatus: 'done',
                                    completed: true,
                                    completedAt: new Date().toISOString(),
                                  });
                                }}
                                className="px-1.5 py-0.5 rounded flex items-center gap-0.5 bg-emerald-500/20 text-emerald-400"
                              >
                                <Check className="w-2.5 h-2.5" /> Done
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
