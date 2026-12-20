import React, { useEffect, useState } from 'react';
import {
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Rocket,
  SkipForward,
  X,
} from 'lucide-react';
import type { FocusModeType, TaskItem } from '../types';
import type { ThemeSpec } from '../themes';
import { sfx } from '../services/audio';
import { sendNativeNotification } from '../services/platform';
import { formatDurationShort } from '../services/storage';

interface FocusOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeSpec;
  tasks: TaskItem[];
  activeTaskId: string | null;
  onSelectTask: (taskId: string | null) => void;
  isTracking: boolean;
  onToggleTracking: () => void;
  onAddTrackedTime: (taskId: string, deltaMs: number) => void;
  workMinutes: number;
  breakMinutes: number;
  defaultMode: FocusModeType;
}

export const FocusOverlay: React.FC<FocusOverlayProps> = ({
  isOpen,
  onClose,
  theme,
  tasks,
  activeTaskId,
  onSelectTask,
  isTracking,
  onToggleTracking,
  onAddTrackedTime,
  workMinutes,
  breakMinutes,
  defaultMode,
}) => {
  const [mode, setMode] = useState<FocusModeType>(defaultMode || 'pomodoro');
  const [phase, setPhase] = useState<'work' | 'break'>('work');
  const [countdownCustomMin, setCountdownCustomMin] = useState<number>(25);
  const [remainingSec, setRemainingSec] = useState<number>((workMinutes || 25) * 60);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [running, setRunning] = useState<boolean>(false);

  const pendingTasks = tasks.filter((t) => !t.completed);
  const activeTask = tasks.find((t) => t.id === activeTaskId) || null;

  useEffect(() => {
    if (!isOpen) return;
    if (!running) {
      if (mode === 'pomodoro') {
        setRemainingSec((phase === 'work' ? workMinutes || 25 : breakMinutes || 5) * 60);
      } else if (mode === 'countdown') {
        setRemainingSec(countdownCustomMin * 60);
      }
    }
  }, [workMinutes, breakMinutes, mode, phase, countdownCustomMin, isOpen]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      if (mode === 'flowtime') {
        setElapsedSec((prev) => prev + 1);
        if (activeTaskId) {
          onAddTrackedTime(activeTaskId, 1000);
        }
        return;
      }

      if (phase === 'work' && activeTaskId) {
        onAddTrackedTime(activeTaskId, 1000);
      }

      setRemainingSec((prev) => {
        if (prev <= 1) {
          sfx.playReminderChime();
          if (mode === 'pomodoro') {
            if (phase === 'work') {
              sendNativeNotification(
                'D-Deck Focus Complete',
                `Pomodoro complete${activeTask ? ` on "${activeTask.title}"` : ''}. Time for a ${breakMinutes}m break.`
              );
              setPhase('break');
              return (breakMinutes || 5) * 60;
            } else {
              sendNativeNotification('D-Deck Break Complete', 'Ready for your next focus session.');
              setPhase('work');
              setRunning(false);
              return (workMinutes || 25) * 60;
            }
          } else {
            sendNativeNotification(
              'D-Deck Timer Finished',
              activeTask ? `Finished session on "${activeTask.title}"` : 'Focus countdown finished.'
            );
            setRunning(false);
            return countdownCustomMin * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, mode, phase, activeTaskId, workMinutes, breakMinutes, countdownCustomMin]);

  if (!isOpen) return null;

  const totalTargetSec =
    mode === 'pomodoro'
      ? (phase === 'work' ? workMinutes || 25 : breakMinutes || 5) * 60
      : mode === 'countdown'
      ? countdownCustomMin * 60
      : 3600;

  const displaySec = mode === 'flowtime' ? elapsedSec : remainingSec;
  const mins = Math.floor(displaySec / 60);
  const secs = displaySec % 60;
  const timeText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const progress =
    mode === 'flowtime'
      ? (elapsedSec % 3600) / 3600
      : Math.max(0, Math.min(1, 1 - remainingSec / Math.max(1, totalTargetSec)));

  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const ringColor = phase === 'break' ? '#4CAF50' : theme.accent;

  const switchMode = (nextMode: FocusModeType) => {
    sfx.playClick();
    setRunning(false);
    setMode(nextMode);
    setPhase('work');
    setElapsedSec(0);
    if (nextMode === 'pomodoro') {
      setRemainingSec((workMinutes || 25) * 60);
    } else if (nextMode === 'countdown') {
      setRemainingSec(countdownCustomMin * 60);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between p-6 select-none"
      style={{
        background: theme.surfaceBg,
        color: theme.text,
        backdropFilter: 'blur(26px)',
      }}
    >
      {/* Top Bar */}
      <div className="w-full max-w-2xl flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Rocket className="w-4 h-4" style={{ color: theme.accent }} />
          <span>Focus Mode</span>
          {phase === 'break' && mode === 'pomodoro' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-400">
              <Coffee className="w-3 h-3" /> Break
            </span>
          )}
        </div>

        {/* Mode Switcher */}
        <div
          className="flex items-center gap-1 p-1 rounded-xl text-xs"
          style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
        >
          {(['pomodoro', 'countdown', 'flowtime'] as FocusModeType[]).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className="px-3 py-1 rounded-lg font-medium capitalize transition-colors"
                style={{
                  background: active ? theme.accent : 'transparent',
                  color: active ? theme.accentText : theme.mutedText,
                }}
              >
                {m}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            sfx.playClick();
            onClose();
          }}
          className="p-2 rounded-lg opacity-75 hover:opacity-100"
          style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
          title="Close Focus Mode"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Center Circular Clock Face */}
      <div className="flex flex-col items-center gap-6 my-auto">
        <div className="relative w-60 h-60 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={theme.border}
              strokeWidth="8"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <div className="text-5xl font-bold tracking-tight tabular-nums">{timeText}</div>
            <div className="text-xs mt-1.5" style={{ color: theme.mutedText }}>
              {mode === 'flowtime'
                ? 'Flowtime elapsed'
                : phase === 'break'
                ? `Break (${breakMinutes}m)`
                : `Session (${mode === 'pomodoro' ? workMinutes : countdownCustomMin}m)`}
            </div>
          </div>
        </div>

        {/* Countdown Presets */}
        {mode === 'countdown' && !running && (
          <div className="flex items-center gap-2 text-xs">
            {[15, 25, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  sfx.playClick();
                  setCountdownCustomMin(m);
                  setRemainingSec(m * 60);
                }}
                className="px-3 py-1 rounded-full border font-medium"
                style={{
                  background: countdownCustomMin === m ? theme.accent : theme.cardBg,
                  color: countdownCustomMin === m ? theme.accentText : theme.text,
                  borderColor: countdownCustomMin === m ? theme.accent : theme.border,
                }}
              >
                {m}m
              </button>
            ))}
          </div>
        )}

        {/* Active Task Selector */}
        <div className="w-full max-w-sm">
          <select
            value={activeTaskId || ''}
            onChange={(e) => onSelectTask(e.target.value || null)}
            className="w-full px-3.5 py-2.5 rounded-xl text-xs font-medium focus:outline-none text-center"
            style={{
              background: theme.cardBg,
              color: theme.text,
              border: `1px solid ${theme.border}`,
            }}
          >
            <option value="" style={{ background: '#18181B', color: '#FAFAFA' }}>
              Free focus session (no task linked)
            </option>
            {pendingTasks.map((t) => (
              <option key={t.id} value={t.id} style={{ background: '#18181B', color: '#FAFAFA' }}>
                {t.title} {t.timeSpentMs ? `(${formatDurationShort(t.timeSpentMs)})` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              setRunning(false);
              setElapsedSec(0);
              setRemainingSec(
                mode === 'pomodoro'
                  ? (phase === 'work' ? workMinutes || 25 : breakMinutes || 5) * 60
                  : countdownCustomMin * 60
              );
            }}
            className="p-3 rounded-full"
            style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
            title="Reset Timer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              const nextRun = !running;
              setRunning(nextRun);
              if (activeTaskId && nextRun !== isTracking) {
                onToggleTracking();
              }
            }}
            className="px-7 py-3.5 rounded-full font-semibold text-sm flex items-center gap-2 shadow-lg transition-transform active:scale-95"
            style={{ background: ringColor, color: phase === 'break' ? '#FFFFFF' : theme.accentText }}
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{running ? 'Pause' : 'Start Focus'}</span>
          </button>

          {mode === 'pomodoro' && (
            <button
              type="button"
              onClick={() => {
                sfx.playClick();
                const nextPhase = phase === 'work' ? 'break' : 'work';
                setPhase(nextPhase);
                setRunning(false);
                setRemainingSec(
                  (nextPhase === 'work' ? workMinutes || 25 : breakMinutes || 5) * 60
                );
              }}
              className="p-3 rounded-full"
              style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
              title={phase === 'work' ? 'Skip to Break' : 'Skip Break'}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Footer Hint */}
      <div className="text-[11px]" style={{ color: theme.mutedText }}>
        Focus minutes log automatically onto the linked task, offline in JSON.
      </div>
    </div>
  );
};
