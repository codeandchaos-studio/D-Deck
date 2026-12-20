import React from 'react';
import { ArrowRight, CheckCircle2, Clock, Sparkles, Sun, X } from 'lucide-react';
import type { TaskItem, TaskList } from '../types';
import type { ThemeSpec } from '../themes';
import { formatDurationShort, formatLocalDate } from '../services/storage';
import { sfx } from '../services/audio';

interface DailySummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeSpec;
  tasks: TaskItem[];
  lists: TaskList[];
  onMoveRemainingToTomorrow: () => void;
  onClearDoneToday: () => void;
}

export const DailySummaryModal: React.FC<DailySummaryModalProps> = ({
  isOpen,
  onClose,
  theme,
  tasks,
  lists,
  onMoveRemainingToTomorrow,
  onClearDoneToday,
}) => {
  if (!isOpen) return null;

  const todayStr = formatLocalDate(new Date());
  const doneToday = tasks.filter(
    (t) =>
      t.completed &&
      (t.completedAt?.startsWith(todayStr) || t.inToday || t.dueDate === todayStr)
  );
  const remainingToday = tasks.filter(
    (t) => !t.completed && (t.inToday || t.dueDate === todayStr)
  );
  const totalTimeMs = tasks.reduce((acc, t) => acc + (t.timeSpentMs || 0), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl p-6 space-y-5 shadow-2xl"
        style={{
          background: theme.surfaceBg,
          color: theme.text,
          border: `1px solid ${theme.border}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: `${theme.todayColor}22`, color: theme.todayColor }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Daily Summary &amp; Finish Day</h2>
              <p className="text-xs" style={{ color: theme.mutedText }}>
                Review completed work and wrap up today cleanly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div
            className="p-3 rounded-xl"
            style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
          >
            <div className="text-xl font-bold text-emerald-400">{doneToday.length}</div>
            <div className="text-[11px]" style={{ color: theme.mutedText }}>
              Completed
            </div>
          </div>
          <div
            className="p-3 rounded-xl"
            style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
          >
            <div className="text-xl font-bold" style={{ color: theme.accent }}>
              {formatDurationShort(totalTimeMs)}
            </div>
            <div className="text-[11px]" style={{ color: theme.mutedText }}>
              Tracked Time
            </div>
          </div>
          <div
            className="p-3 rounded-xl"
            style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
          >
            <div className="text-xl font-bold" style={{ color: theme.todayColor }}>
              {remainingToday.length}
            </div>
            <div className="text-[11px]" style={{ color: theme.mutedText }}>
              Left in Today
            </div>
          </div>
        </div>

        {/* Completed Preview */}
        <div
          className="max-h-44 overflow-y-auto rounded-xl p-3 space-y-1.5 text-xs"
          style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
        >
          {doneToday.length === 0 ? (
            <div className="py-4 text-center" style={{ color: theme.mutedText }}>
              No completed tasks logged yet today.
            </div>
          ) : (
            doneToday.map((t) => {
              const proj = lists.find((l) => l.id === t.listId);
              return (
                <div key={t.id} className="flex items-center justify-between gap-2 py-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{t.title}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[10px]" style={{ color: theme.mutedText }}>
                    {proj && <span>{proj.name}</span>}
                    {Boolean(t.timeSpentMs) && (
                      <span className="inline-flex items-center gap-0.5 font-mono">
                        <Clock className="w-2.5 h-2.5" />
                        {formatDurationShort(t.timeSpentMs)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: theme.divider }}>
          <div className="flex items-center gap-2">
            {remainingToday.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  sfx.playClick();
                  onMoveRemainingToTomorrow();
                }}
                className="px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                <ArrowRight className="w-3.5 h-3.5" style={{ color: theme.todayColor }} />
                <span>Move {remainingToday.length} to Tomorrow</span>
              </button>
            )}
            {doneToday.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  sfx.playClick();
                  onClearDoneToday();
                }}
                className="px-3 py-2 rounded-xl text-xs font-medium text-rose-400"
                style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              >
                Clear Completed
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.playComplete();
              onClose();
            }}
            className="px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ml-auto"
            style={{ background: theme.accent, color: theme.accentText }}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Done for Today</span>
          </button>
        </div>
      </div>
    </div>
  );
};
