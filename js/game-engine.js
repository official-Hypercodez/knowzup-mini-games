/**
 * Knowzup Lightweight Game Engine
 * Provides lifecycle management, rAF delta-time loop, input helpers,
 * responsive canvas DPR scaling, resource cleanup, and WebView bridge integration.
 * Contains zero game-specific rules.
 */
import { storage } from './storage.js';
import { audioManager } from './audio-manager.js';
import { webviewBridge } from './webview-bridge.js';
import { VFXManager } from './vfx-manager.js';

export class GameEngine {
  constructor() {
    this._activeGame = null;
    this._activeMeta = null;
    this._activeContext = null;
    this._vfx = new VFXManager();
    this._rafId = null;
    this._lastFrameTime = 0;
    this._loopCallback = null;
    this._isPaused = false;
    this._isDestroyed = false;
    this._pausedByVisibility = false;

    this._cleanups = [];
    this._timers = new Set();
    this._intervals = new Set();

    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  /**
   * Mount and initialize a game module with an isolated context.
   */
  mount(gameModule, meta, mountEl, uiCallbacks = {}) {
    this.unmount();

    if (!gameModule || typeof gameModule.init !== 'function') {
      throw new Error('Invalid game module: missing init(context).');
    }

    this._isDestroyed = false;
    this._isPaused = false;
    this._pausedByVisibility = false;
    this._activeMeta = meta;
    this._activeGame = gameModule;

    this._vfx.reset();
    audioManager.setGameConfig(meta.audio);
    storage.recordPlay(meta.id);

    const context = this._createContext(meta, mountEl, uiCallbacks);
    this._activeContext = context;

    gameModule.init(context);
    webviewBridge.sendEvent('GAME_READY', { gameId: meta.id });

    if (typeof gameModule.start === 'function') {
      gameModule.start();
      webviewBridge.sendEvent('GAME_STARTED', { gameId: meta.id });
    }
  }

  _createContext(meta, mountEl, uiCallbacks) {
    const engine = this;
    const gameId = meta.id;

    return {
      gameId,
      meta,
      root: mountEl,
      settings: storage.getGameSettings(gameId, {}),
      saveSettings(nextSettings) {
        storage.setGameSettings(gameId, nextSettings);
      },

      storage: {
        getBestScore: () => storage.getBestScore(gameId),
        setBestScore: (score) => storage.setBestScore(gameId, score),
        getProgress: () => storage.getProgress(gameId),
        setProgress: (data) => storage.setProgress(gameId, data)
      },

      audio: {
        play: (sound) => audioManager.play(sound),
        playMusic: (url) => audioManager.playMusic(url),
        pauseMusic: () => audioManager.pauseMusic(),
        resumeMusic: () => audioManager.resumeMusic(),
        stopMusic: () => audioManager.stopMusic(),
        isMuted: () => audioManager.isMuted()
      },

      vfx: this._vfx,

      bridge: {
        isNativeAvailable: () => webviewBridge.isNativeAvailable(),
        requestRewardedAd: (action, payload = {}) =>
          webviewBridge.requestRewardedAd({ gameId, action, payload }),
        hasPendingRewardRequest: () => webviewBridge.hasPendingRewardRequest(gameId),
        reportProgress: (progressPayload = {}) =>
          webviewBridge.sendEvent('GAME_PROGRESS', { gameId, ...progressPayload }),
        reportGameOver: (score, extra = {}) =>
          webviewBridge.sendEvent('GAME_OVER', { gameId, score, ...extra })
      },

      loop: {
        start: (updateFn) => engine._startLoop(updateFn),
        stop: () => engine._stopLoop()
      },

      input: {
        on: (target, event, handler, options) => {
          if (!target) return () => {};
          target.addEventListener(event, handler, options);
          const off = () => target.removeEventListener(event, handler, options);
          engine._cleanups.push(off);
          return off;
        },
        onSwipe: (target, callback, threshold = 24) =>
          engine._attachSwipe(target, callback, threshold),
        onResize: (callback) => {
          const handler = () => callback();
          window.addEventListener('resize', handler);
          let observer = null;
          if (typeof ResizeObserver !== 'undefined' && mountEl) {
            observer = new ResizeObserver(handler);
            observer.observe(mountEl);
          }
          const off = () => {
            window.removeEventListener('resize', handler);
            if (observer) observer.disconnect();
          };
          engine._cleanups.push(off);
          return off;
        }
      },

      timers: {
        setTimeout: (fn, ms) => {
          const id = window.setTimeout(() => {
            engine._timers.delete(id);
            if (!engine._isDestroyed) fn();
          }, ms);
          engine._timers.add(id);
          return id;
        },
        clearTimeout: (id) => {
          window.clearTimeout(id);
          engine._timers.delete(id);
        },
        setInterval: (fn, ms) => {
          const id = window.setInterval(() => {
            if (!engine._isDestroyed && !engine._isPaused) fn();
          }, ms);
          engine._intervals.add(id);
          return id;
        },
        clearInterval: (id) => {
          window.clearInterval(id);
          engine._intervals.delete(id);
        }
      },

      canvas: {
        fitSquare: (canvas, containerEl, padding = 16, maxCssSize = 460) =>
          engine._fitSquareCanvas(canvas, containerEl, padding, maxCssSize)
      },

      lifecycle: {
        notifyPaused: () => {
          engine._isPaused = true;
          audioManager.pauseMusic();
          webviewBridge.sendEvent('GAME_PAUSED', { gameId });
          if (typeof uiCallbacks.onPauseStateChange === 'function') {
            uiCallbacks.onPauseStateChange(true);
          }
        },
        notifyResumed: () => {
          engine._isPaused = false;
          audioManager.resumeMusic();
          webviewBridge.sendEvent('GAME_RESUMED', { gameId });
          if (typeof uiCallbacks.onPauseStateChange === 'function') {
            uiCallbacks.onPauseStateChange(false);
          }
        },
        showToast: (msg, variant) => {
          if (typeof uiCallbacks.showToast === 'function') {
            uiCallbacks.showToast(msg, variant);
          }
        },
        exitGame: () => {
          if (typeof uiCallbacks.onExit === 'function') {
            uiCallbacks.onExit();
          }
        }
      }
    };
  }

  _startLoop(updateFn) {
    this._stopLoop();
    if (typeof updateFn !== 'function' || this._isDestroyed) return;
    this._loopCallback = updateFn;
    this._lastFrameTime = performance.now();

    const tick = (now) => {
      if (this._isDestroyed || this._loopCallback !== updateFn) return;
      const rawDt = (now - this._lastFrameTime) / 1000;
      this._lastFrameTime = now;
      // Clamp dt to 100ms to prevent physics/step spikes after stalls
      const dt = Math.min(0.1, Math.max(0, rawDt));

      if (!this._isPaused) {
        updateFn(dt, now);
      }

      this._rafId = window.requestAnimationFrame(tick);
    };

    this._rafId = window.requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._loopCallback = null;
  }

  _attachSwipe(target, callback, threshold = 24) {
    if (!target || typeof callback !== 'function') return () => {};
    let startX = 0;
    let startY = 0;
    let pointerId = null;

    const onPointerDown = (e) => {
      if (pointerId !== null) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
    };

    const onPointerUp = (e) => {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        callback(dx > 0 ? 'right' : 'left');
      } else {
        callback(dy > 0 ? 'down' : 'up');
      }
    };

    const onPointerCancel = (e) => {
      if (e.pointerId === pointerId) pointerId = null;
    };

    target.addEventListener('pointerdown', onPointerDown, { passive: true });
    target.addEventListener('pointerup', onPointerUp, { passive: true });
    target.addEventListener('pointercancel', onPointerCancel, { passive: true });

    const off = () => {
      target.removeEventListener('pointerdown', onPointerDown);
      target.removeEventListener('pointerup', onPointerUp);
      target.removeEventListener('pointercancel', onPointerCancel);
    };
    this._cleanups.push(off);
    return off;
  }

  _fitSquareCanvas(canvas, containerEl, padding = 16, maxCssSize = 460) {
    if (!canvas || !containerEl) return 0;
    const rect = containerEl.getBoundingClientRect();
    const availableW = Math.max(160, rect.width - padding * 2);
    const availableH = Math.max(160, rect.height - padding * 2);
    const cssSize = Math.floor(Math.min(availableW, availableH, maxCssSize));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    canvas.style.width = `${cssSize}px`;
    canvas.style.height = `${cssSize}px`;
    const targetPx = Math.floor(cssSize * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }
    return cssSize;
  }

  pause() {
    if (!this._activeGame || this._isPaused) return;
    this._isPaused = true;
    if (typeof this._activeGame.pause === 'function') {
      this._activeGame.pause();
    }
    audioManager.pauseMusic();
    if (this._activeMeta) {
      webviewBridge.sendEvent('GAME_PAUSED', { gameId: this._activeMeta.id });
    }
  }

  resume() {
    if (!this._activeGame || !this._isPaused) return;
    this._isPaused = false;
    this._lastFrameTime = performance.now();
    if (typeof this._activeGame.resume === 'function') {
      this._activeGame.resume();
    }
    audioManager.resumeMusic();
    if (this._activeMeta) {
      webviewBridge.sendEvent('GAME_RESUMED', { gameId: this._activeMeta.id });
    }
  }

  togglePause() {
    if (this._isPaused) {
      this.resume();
    } else {
      this.pause();
    }
    return this._isPaused;
  }

  restart() {
    if (!this._activeGame) return;
    this._isPaused = false;
    this._vfx.reset();
    this._lastFrameTime = performance.now();
    if (typeof this._activeGame.restart === 'function') {
      this._activeGame.restart();
    }
    if (this._activeMeta) {
      webviewBridge.sendEvent('GAME_STARTED', { gameId: this._activeMeta.id, restarted: true });
    }
  }

  isPaused() {
    return this._isPaused;
  }

  unmount() {
    if (!this._activeGame && this._cleanups.length === 0) return;

    this._isDestroyed = true;
    this._stopLoop();

    if (this._activeGame && typeof this._activeGame.destroy === 'function') {
      try {
        this._activeGame.destroy();
      } catch (err) {
        console.error('[GameEngine] Error during game.destroy():', err);
      }
    }

    if (this._activeMeta) {
      webviewBridge.sendEvent('GAME_EXIT', { gameId: this._activeMeta.id });
    }

    this._vfx.reset();
    audioManager.cleanup();

    this._timers.forEach((id) => window.clearTimeout(id));
    this._timers.clear();

    this._intervals.forEach((id) => window.clearInterval(id));
    this._intervals.clear();

    while (this._cleanups.length > 0) {
      const off = this._cleanups.pop();
      try {
        off();
      } catch {
        // Ignore cleanup errors
      }
    }

    if (this._activeContext?.root) {
      this._activeContext.root.replaceChildren();
    }

    this._activeGame = null;
    this._activeMeta = null;
    this._activeContext = null;
    this._isPaused = false;
    this._pausedByVisibility = false;
  }

  _handleVisibilityChange() {
    if (!this._activeGame) return;
    if (document.hidden) {
      if (!this._isPaused) {
        this._pausedByVisibility = true;
        this.pause();
      }
    } else if (this._pausedByVisibility) {
      this._pausedByVisibility = false;
      this.resume();
    }
  }
}

export const gameEngine = new GameEngine();
