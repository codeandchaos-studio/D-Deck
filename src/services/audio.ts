import type { ReminderSoundPreset } from '../types';
import { readCustomSoundData } from './platform';

class SoundEffects {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;
  private volume: number = 0.9;
  private customSoundPath: string | null = null;
  private preset: ReminderSoundPreset = 'fluent';
  private cachedSoundPath: string | null = null;
  private cachedSoundDataUrl: string | null = null;

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setEnabled(flag: boolean) {
    this.enabled = flag;
  }

  public setVolume(volPercent: number) {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(volPercent) ? volPercent : 90));
    this.volume = clamped / 100;
  }

  public setPreset(preset: ReminderSoundPreset) {
    this.preset = preset;
  }

  public setCustomSoundPath(path?: string | null) {
    const next = path || null;
    if (next !== this.customSoundPath) {
      this.cachedSoundPath = null;
      this.cachedSoundDataUrl = null;
    }
    this.customSoundPath = next;
  }

  public playClick() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(380, now + 0.035);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    } catch {}
  }

  public playComplete() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const freqs = [523.25, 659.25, 783.99];
      freqs.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.045);
        gain.gain.setValueAtTime(0.09, now + idx * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.18);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.045);
        osc.stop(now + idx * 0.045 + 0.18);
      });
    } catch {}
  }

  public playPresetChime(presetOverride?: ReminderSoundPreset) {
    const active = presetOverride || this.preset;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const profiles: Record<string, Array<{ freq: number; start: number; dur: number; gain: number; type: OscillatorType }>> = {
        fluent: [
          { freq: 587.33, start: 0, dur: 0.25, gain: 0.14, type: 'sine' },
          { freq: 880.0, start: 0.11, dur: 0.45, gain: 0.16, type: 'sine' },
        ],
        crystal: [
          { freq: 1046.5, start: 0, dur: 0.3, gain: 0.12, type: 'triangle' },
          { freq: 1318.51, start: 0.1, dur: 0.4, gain: 0.14, type: 'sine' },
          { freq: 1567.98, start: 0.2, dur: 0.5, gain: 0.10, type: 'sine' },
        ],
        pulse: [
          { freq: 660, start: 0, dur: 0.14, gain: 0.15, type: 'triangle' },
          { freq: 660, start: 0.18, dur: 0.14, gain: 0.15, type: 'triangle' },
          { freq: 880, start: 0.36, dur: 0.35, gain: 0.16, type: 'sine' },
        ],
      };

      const tones = profiles[active] || profiles.fluent;
      tones.forEach((t) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = t.type;
        osc.frequency.setValueAtTime(t.freq, now + t.start);
        gain.gain.setValueAtTime(Math.max(0.005, t.gain * this.volume), now + t.start);
        gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + t.start);
        osc.stop(now + t.start + t.dur);
      });
    } catch {}
  }

  public async playReminderChime(overridePath?: string, presetOverride?: ReminderSoundPreset) {
    if (!this.enabled) return;
    const activePreset = presetOverride || this.preset;
    const soundFile = overridePath || this.customSoundPath;

    if (activePreset === 'custom' && soundFile) {
      try {
        let playUrl: string | null = null;
        if (
          soundFile.startsWith('http') ||
          soundFile.startsWith('data:') ||
          soundFile.startsWith('blob:')
        ) {
          playUrl = soundFile;
        } else if (this.cachedSoundPath === soundFile && this.cachedSoundDataUrl) {
          playUrl = this.cachedSoundDataUrl;
        } else {
          const dataUrl = await readCustomSoundData(soundFile);
          if (dataUrl) {
            this.cachedSoundPath = soundFile;
            this.cachedSoundDataUrl = dataUrl;
            playUrl = dataUrl;
          }
        }

        if (playUrl) {
          const audio = new Audio(playUrl);
          audio.volume = this.volume;
          await audio.play();
          return;
        }
      } catch {
        this.playPresetChime('fluent');
        return;
      }
    }

    this.playPresetChime(activePreset);
  }
}

export const sfx = new SoundEffects();
