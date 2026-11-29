import type { AssetResolver } from '../assets/asset-resolver';

export type UiSfxKind = 'click' | 'open' | 'back' | 'choice' | 'notify' | 'chapter';

/**
 * Dual-mode Galgame audio engine:
 * - Plays real BGM (.mp3/.ogg) & SFX (.wav/.mp3/.ogg) from the IndexedDB asset pack when present.
 * - Provides subtle, airy Web Audio UI chimes when custom SFX files are omitted.
 */
class AudioManager {
  private bgmAudio: HTMLAudioElement | null = null;
  private currentBgmId: string | null = null;
  private bgmVolume = 0.45;
  private sfxVolume = 0.55;
  private muted = false;
  private ctx: AudioContext | null = null;

  setVolumes(bgm: number, sfx: number, muted: boolean) {
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.muted = muted;
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.muted ? 0 : this.bgmVolume;
    }
  }

  playBgm(bgmId: string | null, resolver: AssetResolver) {
    if (!bgmId || bgmId === 'stop' || bgmId === 'none') {
      this.stopBgm();
      return;
    }
    if (this.currentBgmId === bgmId && this.bgmAudio && !this.bgmAudio.paused) return;
    const url = resolver.getBgm(bgmId);
    if (!url) return;

    this.stopBgm();
    const audio = new Audio(url);
    audio.loop = true;
    audio.volume = this.muted ? 0 : this.bgmVolume;
    audio.play().catch(() => {
      // Browser autoplay policy until first user gesture
    });
    this.bgmAudio = audio;
    this.currentBgmId = bgmId;
  }

  stopBgm() {
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.currentTime = 0;
      this.bgmAudio = null;
    }
    this.currentBgmId = null;
  }

  playSfx(sfxId: string, resolver: AssetResolver) {
    if (this.muted || this.sfxVolume <= 0) return;
    const url = resolver.getSfx(sfxId);
    if (url) {
      const a = new Audio(url);
      a.volume = this.sfxVolume;
      a.play().catch(() => {});
      return;
    }
    // Gentle built-in pastel chime fallback for standard UI feedback
    this.playSynthUiTone(sfxId as UiSfxKind);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playSynthUiTone(kind: UiSfxKind) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    const osc = ctx.createOscillator();
    osc.type = 'sine';

    const baseGain = 0.045 * this.sfxVolume;
    if (kind === 'click') {
      osc.frequency.setValueAtTime(780, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
      gain.gain.setValueAtTime(baseGain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (kind === 'open' || kind === 'choice') {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(baseGain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'back') {
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.07);
      gain.gain.setValueAtTime(baseGain * 0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (kind === 'notify' || kind === 'chapter') {
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(baseGain * 1.1, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }
}

export const audioManager = new AudioManager();
