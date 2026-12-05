import React from 'react';
import { Download, ExternalLink, Sparkles, X } from 'lucide-react';
import type { UpdateInfo } from '../../types';
import type { ThemeSpec } from '../../themes';
import { openExternalUrl } from '../../services/platform';
import { sfx } from '../../services/audio';

interface PatchNoticeModalProps {
  isOpen: boolean;
  updateInfo: UpdateInfo | null;
  theme: ThemeSpec;
  onClose: () => void;
}

export const PatchNoticeModal: React.FC<PatchNoticeModalProps> = ({
  isOpen,
  updateInfo,
  theme,
  onClose,
}) => {
  if (!isOpen || !updateInfo) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4"
        style={{
          background: theme.surfaceBg,
          color: theme.text,
          border: `1px solid ${theme.border}`,
          backdropFilter: `blur(${theme.blurPx}px)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b" style={{ borderColor: theme.border }}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg" style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}>
              <Sparkles className="w-4 h-4" style={{ color: theme.accent }} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">D-Deck v{updateInfo.latestVersion}</h3>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                  style={{ background: theme.accent, color: theme.accentText }}
                >
                  New Release
                </span>
              </div>
              <p className="text-[11px]" style={{ color: theme.mutedText }}>
                Current: v{updateInfo.currentVersion}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg opacity-65 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="p-3 rounded-xl text-xs whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed"
          style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
        >
          {updateInfo.releaseNotes || 'Improvements and new features ready for download.'}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            onClick={() => {
              sfx.playClick();
              onClose();
            }}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border"
            style={{ borderColor: theme.border, color: theme.mutedText }}
          >
            Later
          </button>

          {updateInfo.androidApkUrl && (
            <button
              onClick={() => {
                sfx.playClick();
                openExternalUrl(updateInfo.androidApkUrl!);
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border flex items-center gap-1.5"
              style={{ borderColor: theme.border, background: theme.cardBg }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Android APK</span>
            </button>
          )}

          <button
            onClick={() => {
              sfx.playClick();
              openExternalUrl(updateInfo.installerUrl || updateInfo.downloadUrl);
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5"
            style={{ background: theme.accent, color: theme.accentText }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Update</span>
          </button>
        </div>
      </div>
    </div>
  );
};
