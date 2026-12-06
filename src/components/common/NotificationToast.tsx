import React from 'react';
import { Bell, Check, Clock, X } from 'lucide-react';
import type { ActiveToastReminder, NotificationTheme } from '../../types';
import type { ThemeSpec } from '../../themes';

interface NotificationToastProps {
  toast: ActiveToastReminder | null;
  notificationTheme: NotificationTheme;
  activeTheme: ThemeSpec;
  snoozeMinutes?: number;
  onComplete: (taskId: string) => void;
  onSnooze: (taskId: string, minutes: number) => void;
  onDismiss: () => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  toast,
  notificationTheme,
  activeTheme,
  snoozeMinutes = 10,
  onComplete,
  onSnooze,
  onDismiss,
}) => {
  if (!toast) return null;

  const getStyle = () => {
    if (notificationTheme === 'amber') {
      return {
        bg: 'rgba(28, 22, 12, 0.96)',
        border: 'rgba(245, 158, 11, 0.55)',
        text: '#FEF3C7',
        accent: '#F59E0B',
        accentText: '#09090B',
      };
    }
    if (notificationTheme === 'clean') {
      return {
        bg: 'rgba(255, 255, 255, 0.98)',
        border: 'rgba(15, 23, 42, 0.14)',
        text: '#0F172A',
        accent: '#2563EB',
        accentText: '#FFFFFF',
      };
    }
    if (notificationTheme === 'dark') {
      return {
        bg: 'rgba(12, 13, 18, 0.98)',
        border: 'rgba(255, 255, 255, 0.16)',
        text: '#F8FAFC',
        accent: '#10B981',
        accentText: '#022C22',
      };
    }
    // 'match'
    return {
      bg: activeTheme.surfaceBg,
      border: activeTheme.accent,
      text: activeTheme.text,
      accent: activeTheme.accent,
      accentText: activeTheme.accentText,
    };
  };

  const st = getStyle();

  return (
    <div className="fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)]">
      <div
        className="rounded-xl p-3.5 shadow-2xl space-y-2.5 transition-all"
        style={{
          background: st.bg,
          border: `1px solid ${st.border}`,
          color: st.text,
          backdropFilter: 'blur(24px)',
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Bell className="w-3.5 h-3.5" style={{ color: st.accent }} />
            <span>D-Deck Reminder</span>
          </div>
          <button
            onClick={onDismiss}
            className="p-0.5 rounded opacity-60 hover:opacity-100"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div>
          <div className="text-xs font-semibold truncate">{toast.title}</div>
          <div className="text-[11px] opacity-75">{toast.subtitle}</div>
        </div>

        {toast.stage !== 'test' && (
          <div className="flex items-center gap-2 pt-0.5 text-[11px] font-semibold">
            <button
              onClick={() => onComplete(toast.taskId)}
              className="flex-1 py-1.5 px-2.5 rounded-lg flex items-center justify-center gap-1 transition-opacity hover:opacity-90"
              style={{ background: st.accent, color: st.accentText }}
            >
              <Check className="w-3 h-3" />
              <span>Done</span>
            </button>
            <button
              onClick={() => onSnooze(toast.taskId, snoozeMinutes)}
              className="py-1.5 px-2.5 rounded-lg flex items-center gap-1 border border-current/20 opacity-85 hover:opacity-100"
            >
              <Clock className="w-3 h-3" />
              <span>+{snoozeMinutes}m</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
