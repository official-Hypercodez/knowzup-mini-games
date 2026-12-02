/**
 * Audio Manager
 * Supports per-game audio configuration (external URLs + Web Audio API synthesis fallback),
 * cooldown throttling to prevent overlapping distortion, volume/mute, and lifecycle cleanup.
 */
import { storage } from './storage.js';

const DEFAULT_SOUNDS = {
  click: { freq: 520, duration: 0.045, type: 'sine', gain: 0.14 },
  start: { freq: 440, duration: 0.14, type: 'triangle', gain: 0.18, slideTo: 660 },
  jump: { freq: 340, duration: 0.11, type: 'sine', gain: 0.16, slideTo: 620 },
  collision: { freq: 180, duration: 0.14, type: 'sawtooth', gain: 0.16, slideTo: 80 },
  score: { freq: 680, duration: 0.09, type: 'triangle', gain: 0.18, slideTo: 880 },
  collectible: { freq: 740, duration: 0.12, type: 'sine', gain: 0.18, slideTo: 1120 },
  move: { freq: 320, duration: 0.04, type: 'sine', gain: 0.1 },
  match: { freq: 587, duration: 0.12, type: 'triangle', gain: 0.18, slideTo: 880 },
  reward: { freq: 523, duration: 0.2, type: 'triangle', gain: 0.2, slideTo: 987 },
  victory: { freq: 523, duration: 0.24, type: 'triangle', gain: 0.2, slideTo: 1046 },
  win: { freq: 523, duration: 0.22, type: 'triangle', gain: 0.2, slideTo: 1046 },
  gameOver: { freq: 260, duration: 0.28, type: 'sawtooth', gain: 0.15, slideTo: 130 },
  gameover: { freq: 260, duration: 0.28, type: 'sawtooth', gain: 0.15, slideTo: 130 }
};

const EFFECT_COOLDOWN_MS = 45;

class AudioManager {
  constructor() {
    const settings = storage.getSettings();
    this._muted = !settings.soundEnabled;
    this._musicEnabled = settings.musicEnabled;
    this._volume = settings.volume;
    this._ctx = null;
    this._unlocked = false;
    this._audioCache = new Map();
    this._bgm = null;
    this._gameConfig = null;
    this._lastPlayedAt = new Map();
  }

  _ensureContext() {
    if (this._ctx) return this._ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    this._ctx = new AudioCtx();
    return this._ctx;
  }

  unlock() {
    this._unlocked = true;
    const ctx = this._ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  setGameConfig(config) {
    this._gameConfig = config && typeof config === 'object' ? config : null;
    this._lastPlayedAt.clear();
  }

  clearGameConfig() {
    this._gameConfig = null;
    this._lastPlayedAt.clear();
  }

  setMute(muted) {
    this._muted = Boolean(muted);
    if (this._bgm) {
      this._bgm.muted = this._muted;
      if (this._muted) this._bgm.pause();
    }
  }

  isMuted() {
    return this._muted;
  }

  setVolume(volume) {
    this._volume = Math.min(1, Math.max(0, Number(volume) || 0));
    if (this._bgm) {
      this._bgm.volume = this._volume * 0.35;
    }
  }

  getVolume() {
    return this._volume;
  }

  setMusicEnabled(enabled) {
    this._musicEnabled = Boolean(enabled);
    if (!this._musicEnabled) {
      this.stopMusic();
    } else if (this._gameConfig?.music) {
      this.playMusic(this._gameConfig.music);
    }
  }

  /**
   * Play a sound effect by key or external URL.
   * Respects per-game audio.effects mapping and prevents overlapping distortion.
   */
  play(keyOrUrl) {
    if (this._muted || this._volume <= 0) return;
    if (this._gameConfig && this._gameConfig.enabled === false) return;

    this.unlock();

    const now = performance.now();
    const last = this._lastPlayedAt.get(keyOrUrl) || 0;
    if (now - last < EFFECT_COOLDOWN_MS) return;
    this._lastPlayedAt.set(keyOrUrl, now);

    const mappedUrl = this._gameConfig?.effects?.[keyOrUrl];
    const target = mappedUrl || keyOrUrl;

    if (
      typeof target === 'string' &&
      (target.startsWith('http') || target.endsWith('.mp3') || target.endsWith('.ogg') || target.endsWith('.wav'))
    ) {
      this._playExternal(target, keyOrUrl);
      return;
    }

    const preset = DEFAULT_SOUNDS[keyOrUrl] || DEFAULT_SOUNDS.click;
    this._playTone(preset);
  }

  _playExternal(url, fallbackKey) {
    try {
      let base = this._audioCache.get(url);
      if (!base) {
        base = new Audio(url);
        base.preload = 'auto';
        this._audioCache.set(url, base);
      }
      const instance = base.cloneNode(true);
      instance.volume = this._volume;
      instance.play().catch(() => {
        const preset = DEFAULT_SOUNDS[fallbackKey] || DEFAULT_SOUNDS.click;
        this._playTone(preset);
      });
    } catch {
      const preset = DEFAULT_SOUNDS[fallbackKey] || DEFAULT_SOUNDS.click;
      this._playTone(preset);
    }
  }

  _playTone({ freq, duration, type, gain, slideTo }) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();

      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }

      const peak = Math.max(0.001, (gain || 0.15) * this._volume);
      amp.gain.setValueAtTime(peak, now);
      amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  playMusic(url) {
    const targetUrl = url || this._gameConfig?.music;
    if (!targetUrl || this._muted || !this._musicEnabled || !this._unlocked) return;
    if (this._gameConfig && this._gameConfig.enabled === false) return;
    try {
      if (this._bgm && this._bgm.src === targetUrl) {
        this._bgm.play().catch(() => {});
        return;
      }
      this.stopMusic();
      const audio = new Audio(targetUrl);
      audio.loop = true;
      audio.volume = this._volume * 0.35;
      audio.muted = this._muted;
      this._bgm = audio;
      audio.play().catch(() => {});
    } catch {
      // Ignore failed BGM playback
    }
  }

  pauseMusic() {
    if (this._bgm && !this._bgm.paused) {
      this._bgm.pause();
    }
  }

  resumeMusic() {
    if (this._bgm && !this._muted && this._musicEnabled && this._unlocked) {
      this._bgm.play().catch(() => {});
    }
  }

  stopMusic() {
    if (this._bgm) {
      this._bgm.pause();
      this._bgm.currentTime = 0;
      this._bgm = null;
    }
  }

  cleanup() {
    this.stopMusic();
    this.clearGameConfig();
  }
}

export const audioManager = new AudioManager();
