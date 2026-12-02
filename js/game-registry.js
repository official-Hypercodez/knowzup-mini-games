/**
 * Game Registry
 * Fetches, validates, and queries data/games.json.
 * Never hardcodes game lists in JavaScript.
 */

const CATALOG_URL = 'data/games.json';

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function validateGameEntry(raw, seenIds) {
  if (!raw || typeof raw !== 'object') return null;

  const id = isNonEmptyString(raw.id) ? raw.id.trim() : null;
  const name = isNonEmptyString(raw.name) ? raw.name.trim() : null;
  const description = isNonEmptyString(raw.description) ? raw.description.trim() : 'No description available.';
  const category = isNonEmptyString(raw.category) ? raw.category.trim() : 'Casual';
  const icon = isNonEmptyString(raw.icon) ? raw.icon.trim() : 'assets/icons/logo.svg';
  const route = isNonEmptyString(raw.route) ? raw.route.trim() : null;
  const version = typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : 1;

  if (!id || !name || !route || seenIds.has(id)) {
    return null;
  }
  seenIds.add(id);

  const enabled = raw.enabled !== false;
  if (!enabled) return null;

  return {
    id,
    name,
    description,
    category,
    tags: Array.isArray(raw.tags) ? raw.tags.filter(isNonEmptyString).map((t) => t.trim()) : [],
    difficulty: isNonEmptyString(raw.difficulty) ? raw.difficulty.trim() : null,
    icon,
    cover: isNonEmptyString(raw.cover) ? raw.cover.trim() : null,
    route: route.endsWith('/') ? route : `${route}/`,
    featured: Boolean(raw.featured),
    enabled: true,
    orientation: isNonEmptyString(raw.orientation) ? raw.orientation.trim() : 'any',
    supportsRewards: Boolean(raw.supportsRewards),
    rewardActions: Array.isArray(raw.rewardActions) ? raw.rewardActions.filter(isNonEmptyString) : [],
    audio: raw.audio && typeof raw.audio === 'object' ? raw.audio : null,
    is3D: Boolean(raw.is3D),
    estimatedPlaytime: isNonEmptyString(raw.estimatedPlaytime) ? raw.estimatedPlaytime.trim() : null,
    players: isNonEmptyString(raw.players) ? raw.players.trim() : null,
    mode: isNonEmptyString(raw.mode) ? raw.mode.trim() : null,
    version
  };
}

class GameRegistry {
  constructor() {
    this._games = [];
    this._categories = [];
    this._featuredGameId = null;
    this._loaded = false;
  }

  async load() {
    const response = await fetch(CATALOG_URL, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`Failed to load game catalog (${response.status})`);
    }
    const rawCatalog = await response.json();
    if (!rawCatalog || typeof rawCatalog !== 'object' || !Array.isArray(rawCatalog.games)) {
      throw new Error('Invalid game catalog schema.');
    }

    const seenIds = new Set();
    this._games = rawCatalog.games
      .map((entry) => validateGameEntry(entry, seenIds))
      .filter(Boolean);

    // Derive categories from catalog + declared categories
    const categorySet = new Set();
    if (Array.isArray(rawCatalog.categories)) {
      rawCatalog.categories.filter(isNonEmptyString).forEach((cat) => categorySet.add(cat.trim()));
    }
    this._games.forEach((g) => categorySet.add(g.category));
    this._categories = ['All Games', ...Array.from(categorySet)];

    this._featuredGameId = isNonEmptyString(rawCatalog.featuredGameId)
      ? rawCatalog.featuredGameId.trim()
      : null;

    this._loaded = true;
    return this.getAllGames();
  }

  isLoaded() {
    return this._loaded;
  }

  getAllGames() {
    return [...this._games];
  }

  getCategories() {
    return [...this._categories];
  }

  getGameById(id) {
    if (!id) return null;
    return this._games.find((g) => g.id === id) || null;
  }

  getFeaturedGame() {
    if (this._games.length === 0) return null;
    if (this._featuredGameId) {
      const explicit = this.getGameById(this._featuredGameId);
      if (explicit) return explicit;
    }
    return this._games.find((g) => g.featured) || this._games[0];
  }

  filterGames({ category = 'All Games', query = '' } = {}) {
    const normalizedQuery = query.trim().toLowerCase();
    return this._games.filter((game) => {
      if (category && category !== 'All Games' && game.category !== category) {
        return false;
      }
      if (!normalizedQuery) return true;

      const haystack = [
        game.name,
        game.description,
        game.category,
        ...game.tags
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }
}

export const gameRegistry = new GameRegistry();
