/**
 * Versioned localStorage manager with safe in-memory fallback.
 * Stores only game IDs, scores, settings, and progress metadata.
 */
const STORAGE_KEY = 'knowzup_games_state';
const SCHEMA_VERSION = 1;
const MAX_RECENT = 8;

const memoryFallback = new Map();

function createDefaultState() {
  return {
    version: SCHEMA_VERSION,
    settings: {
      soundEnabled: true,
      musicEnabled: false,
      volume: 0.8,
      vibrationEnabled: true
    },
    recentlyPlayed: [], // Array of { id, lastPlayedAt, plays }
    bestScores: {},     // { [gameId]: number }
    progress: {},       // { [gameId]: object }
    gameSettings: {}    // { [gameId]: object }
  };
}

function isStorageAvailable() {
  try {
    const testKey = '__kz_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

const hasLocalStorage = isStorageAvailable();

function readRaw() {
  try {
    if (hasLocalStorage) {
      return window.localStorage.getItem(STORAGE_KEY);
    }
    return memoryFallback.get(STORAGE_KEY) ?? null;
  } catch {
    return memoryFallback.get(STORAGE_KEY) ?? null;
  }
}

function writeRaw(serialized) {
  try {
    if (hasLocalStorage) {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } else {
      memoryFallback.set(STORAGE_KEY, serialized);
    }
  } catch {
    memoryFallback.set(STORAGE_KEY, serialized);
  }
}

function sanitizeState(parsed) {
  const defaults = createDefaultState();
  if (!parsed || typeof parsed !== 'object' || parsed.version !== SCHEMA_VERSION) {
    return defaults;
  }

  const settings = parsed.settings && typeof parsed.settings === 'object'
    ? {
        soundEnabled: typeof parsed.settings.soundEnabled === 'boolean' ? parsed.settings.soundEnabled : defaults.settings.soundEnabled,
        musicEnabled: typeof parsed.settings.musicEnabled === 'boolean' ? parsed.settings.musicEnabled : defaults.settings.musicEnabled,
        volume: typeof parsed.settings.volume === 'number' && Number.isFinite(parsed.settings.volume)
          ? Math.min(1, Math.max(0, parsed.settings.volume))
          : defaults.settings.volume,
        vibrationEnabled: typeof parsed.settings.vibrationEnabled === 'boolean' ? parsed.settings.vibrationEnabled : defaults.settings.vibrationEnabled
      }
    : defaults.settings;

  const recentlyPlayed = Array.isArray(parsed.recentlyPlayed)
    ? parsed.recentlyPlayed
        .filter((item) => item && typeof item.id === 'string' && item.id.trim() !== '')
        .slice(0, MAX_RECENT)
        .map((item) => ({
          id: item.id,
          lastPlayedAt: typeof item.lastPlayedAt === 'number' ? item.lastPlayedAt : Date.now(),
          plays: typeof item.plays === 'number' && item.plays > 0 ? item.plays : 1
        }))
    : [];

  const bestScores = parsed.bestScores && typeof parsed.bestScores === 'object' ? { ...parsed.bestScores } : {};
  const progress = parsed.progress && typeof parsed.progress === 'object' ? { ...parsed.progress } : {};
  const gameSettings = parsed.gameSettings && typeof parsed.gameSettings === 'object' ? { ...parsed.gameSettings } : {};

  return {
    version: SCHEMA_VERSION,
    settings,
    recentlyPlayed,
    bestScores,
    progress,
    gameSettings
  };
}

class StorageManager {
  constructor() {
    this._state = this._load();
  }

  _load() {
    const raw = readRaw();
    if (!raw) return createDefaultState();
    try {
      return sanitizeState(JSON.parse(raw));
    } catch {
      return createDefaultState();
    }
  }

  _save() {
    try {
      writeRaw(JSON.stringify(this._state));
    } catch {
      // Ignore serialization/quota errors gracefully
    }
  }

  getSettings() {
    return { ...this._state.settings };
  }

  updateSettings(partial) {
    this._state.settings = sanitizeState({
      version: SCHEMA_VERSION,
      settings: { ...this._state.settings, ...partial }
    }).settings;
    this._save();
    return this.getSettings();
  }

  getRecentlyPlayed() {
    return this._state.recentlyPlayed.map((item) => ({ ...item }));
  }

  recordPlay(gameId) {
    if (typeof gameId !== 'string' || !gameId) return;
    const existing = this._state.recentlyPlayed.find((item) => item.id === gameId);
    const plays = existing ? existing.plays + 1 : 1;
    const filtered = this._state.recentlyPlayed.filter((item) => item.id !== gameId);
    filtered.unshift({ id: gameId, lastPlayedAt: Date.now(), plays });
    this._state.recentlyPlayed = filtered.slice(0, MAX_RECENT);
    this._save();
  }

  getBestScore(gameId) {
    const val = this._state.bestScores[gameId];
    return typeof val === 'number' && Number.isFinite(val) ? val : 0;
  }

  setBestScore(gameId, score) {
    if (typeof gameId !== 'string' || typeof score !== 'number' || !Number.isFinite(score)) {
      return this.getBestScore(gameId);
    }
    const current = this.getBestScore(gameId);
    if (score > current) {
      this._state.bestScores[gameId] = score;
      this._save();
      return score;
    }
    return current;
  }

  getProgress(gameId) {
    const data = this._state.progress[gameId];
    return data && typeof data === 'object' ? { ...data } : null;
  }

  setProgress(gameId, progressObj) {
    if (typeof gameId !== 'string' || !progressObj || typeof progressObj !== 'object') return;
    this._state.progress[gameId] = { ...progressObj, updatedAt: Date.now() };
    this._save();
  }

  getGameSettings(gameId, defaults = {}) {
    const saved = this._state.gameSettings[gameId];
    return saved && typeof saved === 'object' ? { ...defaults, ...saved } : { ...defaults };
  }

  setGameSettings(gameId, settingsObj) {
    if (typeof gameId !== 'string' || !settingsObj || typeof settingsObj !== 'object') return;
    this._state.gameSettings[gameId] = { ...settingsObj };
    this._save();
  }

  clearAll() {
    this._state = createDefaultState();
    this._save();
  }
}

export const storage = new StorageManager();
