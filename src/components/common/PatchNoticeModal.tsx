import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';
import type { UpdateInfo, UpdateProgress } from '../../types';
import type { ThemeSpec } from '../../themes';
import {
  applyUpdateAndRestart,
  installDownloadedAndroidApk,
  isAndroidDevice,
  isMsixPackaged,
  listenUpdateComplete,
  listenUpdateError,
  listenUpdateProgress,
  openMicrosoftStorePage,
  startInAppUpdate,
} from '../../services/platform';
import { ThreeAmbientCanvas } from '../ThreeAmbientCanvas';
import { DDeckLogo } from './DDeckLogo';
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
  const [stage, setStage] = useState<'prompt' | 'downloading' | 'ready' | 'permission' | 'error'>('prompt');
  const [progress, setProgress] = useState<UpdateProgress>({
    percent: 0,
    downloadedMb: '0.0',
    totalMb: '6.0',
  });
  const [errMsg, setErrMsg] = useState('');
  const [isStorePackaged, setIsStorePackaged] = useState(false);

  useEffect(() => {
    isMsixPackaged().then(setIsStorePackaged).catch(() => {});
  }, []);

  useEffect(() => {
    if (isOpen) {
      setStage('prompt');
      setErrMsg('');
      setProgress({ percent: 0, downloadedMb: '0.0', totalMb: isAndroidDevice() ? '9.0' : '6.5' });
    }
  }, [isOpen, updateInfo?.latestVersion]);

  useEffect(() => {
    let unsubP: (() => void) | undefined;
    let unsubC: (() => void) | undefined;
    let unsubE: (() => void) | undefined;

    listenUpdateProgress((p) => {
      setStage('downloading');
      setProgress(p);
    }).then((fn) => {
      unsubP = fn;
    });

    listenUpdateComplete(() => {
      setStage('ready');
      sfx.playComplete();
    }).then((fn) => {
      unsubC = fn;
    });

    listenUpdateError((msg) => {
      setStage('error');
      setErrMsg(msg || 'Download failed');
    }).then((fn) => {
      unsubE = fn;
    });

    const onAndroidUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        stage?: string;
        percent?: number;
        downloadedMb?: string;
        totalMb?: string;
        message?: string;
      }>).detail;
      if (!detail) return;
      if (detail.stage === 'downloading') {
        setStage('downloading');
        setProgress({
          percent: detail.percent ?? 0,
          downloadedMb: detail.downloadedMb ?? '0.0',
          totalMb: detail.totalMb ?? '9.0',
        });
      } else if (detail.stage === 'ready') {
        setStage('ready');
        setProgress({
          percent: 100,
          downloadedMb: detail.downloadedMb ?? '9.0',
          totalMb: detail.totalMb ?? '9.0',
        });
        sfx.playComplete();
      } else if (detail.stage === 'permission') {
        setStage('permission');
        setErrMsg(detail.message || "Allow 'Install unknown apps' for D-Deck, then tap Install Now.");
      } else if (detail.stage === 'error') {
        setStage('error');
        setErrMsg(detail.message || 'Unable to download APK update.');
      }
    };

    window.addEventListener('ddeck:android-update', onAndroidUpdate);

    return () => {
      if (unsubP) unsubP();
      if (unsubC) unsubC();
      if (unsubE) unsubE();
      window.removeEventListener('ddeck:android-update', onAndroidUpdate);
    };
  }, []);

  if (!isOpen || !updateInfo) return null;

  const isMobile = isAndroidDevice();

  const handleDownloadAndInstall = async () => {
    sfx.playClick();
    if (isStorePackaged || (await isMsixPackaged())) {
      await openMicrosoftStorePage();
      onClose();
      return;
    }
    setStage('downloading');
    setErrMsg('');
    const winUrl = updateInfo.portableUrl || updateInfo.installerUrl || updateInfo.downloadUrl;
    const andUrl = updateInfo.androidApkUrl || updateInfo.downloadUrl;
    const started = await startInAppUpdate(winUrl, andUrl);
    if (!started) {
      setStage('error');
      setErrMsg('Unable to start update download.');
    }
  };

  const handleAndroidInstallNow = () => {
    sfx.playClick();
    installDownloadedAndroidApk();
  };

  const handleRestartApply = async () => {
    sfx.playClick();
    await applyUpdateAndRestart();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
      onClick={stage !== 'downloading' ? onClose : undefined}
    >
      <div
        className="relative w-full max-w-md rounded-2xl overflow-hidden p-5 shadow-2xl space-y-4"
        style={{
          background: theme.surfaceBg,
          color: theme.text,
          border: `1px solid ${theme.border}`,
          backdropFilter: `blur(${theme.blurPx}px) saturate(150%)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <ThreeAmbientCanvas
          colorA={theme.threeColorA}
          colorB={theme.threeColorB}
          opacity={0.18}
        />

        {/* Header matching Company Translucent Installer Design */}
        <div
          className="relative z-10 flex items-start justify-between gap-3 pb-3 border-b"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-3">
            <DDeckLogo size="md" showText={false} />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">
                  D-Deck Update v{updateInfo.latestVersion}
                </h3>
                <span
                  className="px-2 py-0.5 rounded-md text-[10px] font-semibold"
                  style={{ background: theme.accent, color: theme.accentText }}
                >
                  Available
                </span>
              </div>
              <p className="text-[11px]" style={{ color: theme.mutedText }}>
                Code &amp; Chaos • Current: v{updateInfo.currentVersion}
              </p>
            </div>
          </div>
          {stage !== 'downloading' && (
            <button onClick={onClose} className="p-1 rounded-lg opacity-65 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Release Notes */}
        <div
          className="relative z-10 p-3 rounded-xl text-xs whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed"
          style={{ background: theme.cardBg, border: `1px solid ${theme.border}` }}
        >
          {updateInfo.releaseNotes || 'New features, performance improvements, and fixes.'}
        </div>

        {/* Live In-App Download Progress */}
        {stage === 'downloading' && (
          <div
            className="relative z-10 p-3 rounded-xl space-y-2"
            style={{ background: theme.cardBg, border: `1px solid ${theme.accent}` }}
          >
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{ color: theme.accent }} />
                <span>Installing inside D-Deck...</span>
              </span>
              <span className="font-semibold tabular-nums" style={{ color: theme.accent }}>
                {progress.percent}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-black/30 overflow-hidden">
              <div
                className="h-full transition-all duration-200 rounded-full"
                style={{ width: `${progress.percent}%`, background: theme.accent }}
              />
            </div>
            <div className="flex justify-between text-[10px]" style={{ color: theme.mutedText }}>
              <span>{progress.downloadedMb} MB / {progress.totalMb} MB</span>
              <span>No external popup</span>
            </div>
          </div>
        )}

        {/* Ready / Permission State */}
        {(stage === 'ready' || stage === 'permission') && (
          <div
            className="relative z-10 p-3.5 rounded-xl space-y-1"
            style={{
              background: stage === 'permission' ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.14)',
              border: stage === 'permission' ? '1px solid rgba(251, 191, 36, 0.5)' : '1px solid rgba(52, 211, 153, 0.45)',
            }}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>
                {stage === 'permission'
                  ? 'One-time Android permission needed'
                  : isMobile
                  ? `D-Deck v${updateInfo.latestVersion} APK downloaded & ready!`
                  : `D-Deck v${updateInfo.latestVersion} downloaded & ready!`}
              </span>
            </div>
            <p className="text-[11px] opacity-85 pl-6">
              {stage === 'permission'
                ? errMsg || "Turn on 'Allow from this source' in Android Settings, then tap Install Now."
                : isMobile
                ? 'Tap Install Now below to update cleanly without losing any data.'
                : 'Click below to apply the update silently and launch the new version.'}
            </p>
          </div>
        )}

        {stage === 'error' && (
          <div className="relative z-10 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {errMsg || 'Unable to download update. Please check your connection and try again.'}
          </div>
        )}

        {/* Action Buttons */}
        <div
          className="relative z-10 pt-3 border-t flex items-center justify-end gap-2"
          style={{ borderColor: theme.border }}
        >
          {stage !== 'downloading' && (
            <button
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border"
              style={{ borderColor: theme.border, color: theme.mutedText }}
            >
              Later
            </button>
          )}

          {(stage === 'ready' || stage === 'permission') && isMobile ? (
            <button
              onClick={handleAndroidInstallNow}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-400 hover:bg-emerald-300 text-zinc-950 flex items-center gap-1.5 shadow-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install Now</span>
            </button>
          ) : stage === 'ready' && !isMobile ? (
            <button
              onClick={handleRestartApply}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-400 hover:bg-emerald-300 text-zinc-950 flex items-center gap-1.5 shadow-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Finish Update &amp; Relaunch</span>
            </button>
          ) : stage === 'downloading' ? (
            <button
              disabled
              className="px-4 py-2 rounded-lg text-xs font-semibold opacity-75 cursor-not-allowed flex items-center gap-1.5"
              style={{ background: theme.accent, color: theme.accentText }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Downloading ({progress.percent}%)</span>
            </button>
          ) : (
            <button
              onClick={handleDownloadAndInstall}
              className="px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-md"
              style={{ background: theme.accent, color: theme.accentText }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isStorePackaged ? 'Update via Microsoft Store' : 'Download Now'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
