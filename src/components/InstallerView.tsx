import React, { useState } from 'react';
import { CheckCircle2, Download, FolderCheck, Play, Trash2, X } from 'lucide-react';
import { DDeckLogo } from './common/DDeckLogo';
import { ThreeAmbientCanvas } from './ThreeAmbientCanvas';
import {
  closeInstallerWindow,
  launchInstalledApp,
  runCustomInstall,
  runCustomUninstall,
} from '../services/platform';
import { APP_VERSION } from '../services/updater';
import { sfx } from '../services/audio';

interface InstallerViewProps {
  mode: 'install' | 'uninstall';
}

export const InstallerView: React.FC<InstallerViewProps> = ({ mode }) => {
  const [step, setStep] = useState<'ready' | 'working' | 'done' | 'error'>('ready');
  const [progress, setProgress] = useState(0);
  const [createDesktopShortcut, setCreateDesktopShortcut] = useState(true);
  const [startupOnBoot, setStartupOnBoot] = useState(true);
  const [deleteUserData, setDeleteUserData] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleInstall = async () => {
    sfx.playClick();
    setStep('working');
    setProgress(18);
    setStatusMessage('Preparing Code & Chaos D-Deck installation...');

    try {
      setTimeout(() => {
        setProgress(52);
        setStatusMessage('Deploying application files & system tray integration...');
      }, 250);

      setTimeout(() => {
        setProgress(84);
        setStatusMessage('Creating Windows shortcuts & registry entries...');
      }, 550);

      await runCustomInstall(createDesktopShortcut, startupOnBoot);

      setTimeout(() => {
        setProgress(100);
        sfx.playComplete();
        setStep('done');
      }, 850);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStep('error');
    }
  };

  const handleUninstall = async () => {
    sfx.playClick();
    setStep('working');
    setProgress(35);
    setStatusMessage('Removing shortcuts, startup entries, and D-Deck files...');

    try {
      await runCustomUninstall(deleteUserData);
      setProgress(100);
      sfx.playComplete();
      setStep('done');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStep('error');
    }
  };

  return (
    <div
      className="relative w-full h-full rounded-2xl overflow-hidden flex flex-col justify-between p-6 text-white select-none"
      style={{
        background: 'rgba(13, 14, 20, 0.84)',
        border: '1px solid rgba(255, 255, 255, 0.16)',
        backdropFilter: 'blur(30px) saturate(150%)',
        boxShadow: '0 28px 72px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
      }}
    >
      <ThreeAmbientCanvas colorA="#F59E0B" colorB="#10B981" opacity={0.22} />

      {/* Top Draggable Company Header */}
      <div data-tauri-drag-region className="relative z-10 flex items-center justify-between cursor-move">
        <div className="flex items-center gap-3">
          <DDeckLogo size="md" showText={false} />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight">D-Deck</span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-400 text-zinc-950">
                v{APP_VERSION}
              </span>
            </div>
            <div className="text-[11px] text-white/60">
              Code &amp; Chaos • We Built Stuff
            </div>
          </div>
        </div>

        <button
          onClick={closeInstallerWindow}
          className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 flex flex-col justify-center py-4 space-y-4">
        {mode === 'install' ? (
          <>
            {step === 'ready' && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight">
                    Install D-Deck for Windows
                  </h1>
                  <p className="text-xs text-white/65 mt-1 leading-relaxed">
                    Lightweight desktop HUD widget &amp; clean task command center. 100% offline with zero telemetry.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white/[0.05] border border-white/10 flex items-center gap-2.5 text-xs text-white/80">
                  <FolderCheck className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">Destination: %LOCALAPPDATA%\D-Deck\D-Deck.exe</span>
                </div>

                <div className="space-y-2 text-xs">
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer hover:bg-white/[0.07]">
                    <span>Create Desktop Shortcut</span>
                    <input
                      type="checkbox"
                      checked={createDesktopShortcut}
                      onChange={(e) => setCreateDesktopShortcut(e.target.checked)}
                      className="accent-amber-400 w-3.5 h-3.5"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer hover:bg-white/[0.07]">
                    <span>Launch automatically when Windows starts</span>
                    <input
                      type="checkbox"
                      checked={startupOnBoot}
                      onChange={(e) => setStartupOnBoot(e.target.checked)}
                      className="accent-amber-400 w-3.5 h-3.5"
                    />
                  </label>
                </div>
              </div>
            )}

            {step === 'working' && (
              <div className="space-y-3 py-4">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{statusMessage}</span>
                  <span className="text-amber-300 font-semibold">{progress}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="text-[11px] text-white/55">
                  Setting up Code &amp; Chaos runtime and desktop integration...
                </p>
              </div>
            )}

            {step === 'done' && (
              <div className="p-4 rounded-2xl bg-emerald-400/10 border border-emerald-400/30 space-y-2 text-center">
                <div className="w-10 h-10 mx-auto rounded-xl bg-emerald-400/20 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  Thank you for installing D-Deck v{APP_VERSION}!
                </h2>
                <p className="text-xs text-white/70">
                  D-Deck by Code &amp; Chaos is ready on your desktop. Press Ctrl+Shift+D anytime to summon your widget.
                </p>
              </div>
            )}

            {step === 'error' && (
              <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 space-y-1">
                <div className="font-semibold">Installation Error</div>
                <div>{errorMessage || 'Unable to complete installation.'}</div>
              </div>
            )}
          </>
        ) : (
          <>
            {step === 'ready' && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight">
                    Uninstall D-Deck
                  </h1>
                  <p className="text-xs text-white/65 mt-1 leading-relaxed">
                    Remove D-Deck application binaries, Start Menu &amp; Desktop shortcuts from this computer.
                  </p>
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs cursor-pointer">
                  <span>Also delete my saved lists, tasks &amp; settings</span>
                  <input
                    type="checkbox"
                    checked={deleteUserData}
                    onChange={(e) => setDeleteUserData(e.target.checked)}
                    className="accent-rose-400 w-3.5 h-3.5"
                  />
                </label>
              </div>
            )}

            {step === 'working' && (
              <div className="space-y-3 py-4">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{statusMessage}</span>
                  <span className="text-rose-300 font-semibold">{progress}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-rose-400 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {step === 'done' && (
              <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/15 space-y-2 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
                <h2 className="text-base font-semibold">D-Deck Uninstalled</h2>
                <p className="text-xs text-white/70">
                  Thank you for using Code &amp; Chaos software. You can reinstall anytime from codeandchaos.dpdns.org.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="relative z-10 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
        <span className="text-[11px] text-white/45">codeandchaos.dpdns.org</span>

        <div className="flex items-center gap-2">
          {step === 'ready' && mode === 'install' && (
            <>
              <button
                onClick={closeInstallerWindow}
                className="px-4 py-2 rounded-lg border border-white/15 text-white/75 hover:text-white hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                onClick={handleInstall}
                className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold flex items-center gap-1.5 shadow-lg shadow-amber-400/20"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install D-Deck</span>
              </button>
            </>
          )}

          {step === 'ready' && mode === 'uninstall' && (
            <>
              <button
                onClick={closeInstallerWindow}
                className="px-4 py-2 rounded-lg border border-white/15 text-white/75 hover:text-white hover:bg-white/10"
              >
                Keep App
              </button>
              <button
                onClick={handleUninstall}
                className="px-5 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Uninstall Now</span>
              </button>
            </>
          )}

          {step === 'done' && mode === 'install' && (
            <button
              onClick={launchInstalledApp}
              className="px-5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-semibold flex items-center gap-1.5 shadow-lg shadow-emerald-400/20"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Launch D-Deck</span>
            </button>
          )}

          {((step === 'done' && mode === 'uninstall') || step === 'error') && (
            <button
              onClick={closeInstallerWindow}
              className="px-5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
