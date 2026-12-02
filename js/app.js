/**
 * Knowzup Games - Main Application Entry
 * Coordinates the Game Store, Router, Game Loader, Game Engine, and WebView Bridge.
 */
import { gameRegistry } from './game-registry.js';
import { gameLoader } from './game-loader.js';
import { gameEngine } from './game-engine.js';
import { router } from './router.js';
import { storage } from './storage.js';
import { audioManager } from './audio-manager.js';
import { webviewBridge } from './webview-bridge.js';
import { createFeaturedCard, createGameCard, createEmptyState, createImageWithFallback } from './ui/game-card.js';
import { openSettingsModal, closeModal } from './ui/modal.js';
import { showToast } from './ui/toast.js';
import {
  showStoreView,
  showGameView,
  updatePauseButtonIcon,
  bindNavigationControls
} from './ui/navigation.js';

const state = {
  selectedCategory: 'All Games',
  searchQuery: '',
  isSearchOpen: false,
  activeGameId: null
};

const els = {
  featuredSection: document.getElementById('featured-section'),
  recentContent: document.getElementById('recent-content'),
  categoryTabs: document.getElementById('category-tabs'),
  gamesGrid: document.getElementById('games-grid'),
  catalogCount: document.getElementById('catalog-count'),
  toggleSearchBtn: document.getElementById('toggle-search-btn'),
  searchBarWrap: document.getElementById('search-bar-wrap'),
  searchInput: document.getElementById('search-input'),
  searchClearBtn: document.getElementById('search-clear-btn'),
  openSettingsBtn: document.getElementById('open-settings-btn'),
  gameMount: document.getElementById('game-mount')
};

function renderFeatured() {
  if (!els.featuredSection) return;
  const featured = gameRegistry.getFeaturedGame();
  if (!featured || state.searchQuery.trim() !== '') {
    els.featuredSection.hidden = true;
    els.featuredSection.replaceChildren();
    return;
  }

  els.featuredSection.hidden = false;
  els.featuredSection.replaceChildren(
    createFeaturedCard(featured, (gameId) => launchGame(gameId))
  );
}

function renderRecentlyPlayed() {
  if (!els.recentContent) return;
  const recentRecords = storage.getRecentlyPlayed();
  const validRecent = recentRecords
    .map((rec) => {
      const meta = gameRegistry.getGameById(rec.id);
      return meta ? { meta, rec } : null;
    })
    .filter(Boolean);

  if (validRecent.length === 0) {
    els.recentContent.replaceChildren(
      createEmptyState({
        title: 'No recently played games',
        description: 'Tap Play on any game below to start your arcade session.'
      })
    );
    return;
  }

  const strip = document.createElement('div');
  strip.className = 'recent-strip';

  validRecent.forEach(({ meta }) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'recent-chip';
    chip.addEventListener('click', () => launchGame(meta.id));

    const icon = createImageWithFallback({
      src: meta.icon,
      fallbackIcon: 'assets/icons/logo.svg',
      alt: '',
      className: 'recent-chip-icon',
      lazy: true
    });

    const metaWrap = document.createElement('div');
    metaWrap.className = 'recent-chip-meta';

    const title = document.createElement('span');
    title.className = 'recent-chip-title';
    title.textContent = meta.name;

    const best = storage.getBestScore(meta.id);
    const sub = document.createElement('span');
    sub.className = 'recent-chip-sub';
    sub.textContent = best > 0 ? `Best: ${best}` : meta.category;

    metaWrap.append(title, sub);
    chip.append(icon, metaWrap);
    strip.appendChild(chip);
  });

  els.recentContent.replaceChildren(strip);
}

function renderCategoryTabs() {
  if (!els.categoryTabs) return;
  const categories = gameRegistry.getCategories();
  const fragment = document.createDocumentFragment();

  categories.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'category-pill';
    if (cat === state.selectedCategory) {
      btn.classList.add('is-active');
      btn.setAttribute('aria-selected', 'true');
    } else {
      btn.setAttribute('aria-selected', 'false');
    }
    btn.textContent = cat;
    btn.addEventListener('click', () => {
      audioManager.play('click');
      state.selectedCategory = cat;
      renderCategoryTabs();
      renderGamesGrid();
    });
    fragment.appendChild(btn);
  });

  els.categoryTabs.replaceChildren(fragment);
}

function renderGamesGrid() {
  if (!els.gamesGrid) return;
  const games = gameRegistry.filterGames({
    category: state.selectedCategory,
    query: state.searchQuery
  });

  if (els.catalogCount) {
    els.catalogCount.textContent = `${games.length} ${games.length === 1 ? 'game' : 'games'}`;
  }

  if (games.length === 0) {
    els.gamesGrid.replaceChildren(
      createEmptyState({
        title: 'No matching games',
        description: state.searchQuery
          ? `No games matched "${state.searchQuery}". Try another keyword.`
          : 'No games available in this category yet.',
        actionLabel: 'Reset Filters',
        onAction: () => {
          state.selectedCategory = 'All Games';
          state.searchQuery = '';
          if (els.searchInput) els.searchInput.value = '';
          if (els.searchClearBtn) els.searchClearBtn.hidden = true;
          renderStore();
        }
      })
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  games.forEach((game) => {
    fragment.appendChild(createGameCard(game, (gameId) => launchGame(gameId)));
  });
  els.gamesGrid.replaceChildren(fragment);
}

function renderStore() {
  renderFeatured();
  renderRecentlyPlayed();
  renderCategoryTabs();
  renderGamesGrid();
}

function launchGame(gameId) {
  audioManager.unlock();
  audioManager.play('click');
  router.navigateToGame(gameId);
}

async function openGameRoute(gameId) {
  const gameMeta = gameRegistry.getGameById(gameId);
  if (!gameMeta) {
    gameEngine.unmount();
    gameLoader.unloadStylesheet();
    showGameView('Game Not Found');
    els.gameMount.replaceChildren(
      createEmptyState({
        title: 'Game not found',
        description: 'This game is missing or currently disabled in the catalog.',
        actionLabel: 'Back to Store',
        onAction: () => router.navigateHome()
      })
    );
    return;
  }

  state.activeGameId = gameId;
  showGameView(gameMeta.name);

  const loadingBox = document.createElement('div');
  loadingBox.className = 'game-loading-state';
  loadingBox.appendChild(
    createEmptyState({
      title: `Loading ${gameMeta.name}...`,
      description: 'Preparing game engine and assets.'
    })
  );
  els.gameMount.replaceChildren(loadingBox);

  try {
    const gameModule = await gameLoader.loadGame(gameMeta);
    // Ensure user didn't navigate away while loading
    if (router.getCurrentRoute().gameId !== gameId) return;

    els.gameMount.replaceChildren();
    gameEngine.mount(gameModule, gameMeta, els.gameMount, {
      onPauseStateChange: (paused) => updatePauseButtonIcon(paused),
      showToast: (msg, variant) => showToast(msg, variant),
      onExit: () => router.navigateHome()
    });
  } catch (err) {
    console.error('[App] Failed to load game:', err);
    if (router.getCurrentRoute().gameId !== gameId) return;
    els.gameMount.replaceChildren(
      createEmptyState({
        title: 'Failed to load game',
        description: 'Please check your connection and try again.',
        actionLabel: 'Back to Store',
        onAction: () => router.navigateHome()
      })
    );
  }
}

function openHomeRoute() {
  state.activeGameId = null;
  gameEngine.unmount();
  gameLoader.unloadStylesheet();
  showStoreView();
  if (gameRegistry.isLoaded()) {
    renderStore();
  }
}

function bindHeaderEvents() {
  if (els.toggleSearchBtn && els.searchBarWrap && els.searchInput) {
    els.toggleSearchBtn.addEventListener('click', () => {
      audioManager.play('click');
      state.isSearchOpen = !state.isSearchOpen;
      els.searchBarWrap.hidden = !state.isSearchOpen;
      els.toggleSearchBtn.setAttribute('aria-expanded', String(state.isSearchOpen));
      if (state.isSearchOpen) {
        els.searchInput.focus();
      } else {
        state.searchQuery = '';
        els.searchInput.value = '';
        if (els.searchClearBtn) els.searchClearBtn.hidden = true;
        renderStore();
      }
    });

    els.searchInput.addEventListener('input', () => {
      state.searchQuery = els.searchInput.value;
      if (els.searchClearBtn) {
        els.searchClearBtn.hidden = state.searchQuery.length === 0;
      }
      renderFeatured();
      renderGamesGrid();
    });
  }

  if (els.searchClearBtn && els.searchInput) {
    els.searchClearBtn.addEventListener('click', () => {
      state.searchQuery = '';
      els.searchInput.value = '';
      els.searchClearBtn.hidden = true;
      els.searchInput.focus();
      renderFeatured();
      renderGamesGrid();
    });
  }

  if (els.openSettingsBtn) {
    els.openSettingsBtn.addEventListener('click', () => {
      audioManager.play('click');
      openSettingsModal({
        onResetData: () => renderStore()
      });
    });
  }
}

async function bootstrap() {
  webviewBridge.init();
  bindHeaderEvents();
  bindNavigationControls({
    onOpenSettings: (opts) => openSettingsModal({ ...opts, onResetData: () => renderStore() })
  });

  // Handle Android hardware/gesture back button forwarded by React Native WebView
  webviewBridge.on('BACK_PRESSED', () => {
    closeModal();
    const route = router.getCurrentRoute();
    if (route.name === 'game') {
      router.navigateHome();
    } else {
      webviewBridge.sendEvent('REQUEST_BACK', { atRoot: true });
    }
  });

  try {
    await gameRegistry.load();
  } catch (err) {
    console.error('[App] Failed to load catalog:', err);
    if (els.gamesGrid) {
      els.gamesGrid.replaceChildren(
        createEmptyState({
          title: 'Catalog unavailable',
          description: 'Could not load data/games.json. Please reload the page.',
          actionLabel: 'Retry',
          onAction: () => window.location.reload()
        })
      );
    }
    return;
  }

  router.onChange((route) => {
    closeModal();
    if (route.name === 'game' && route.gameId) {
      openGameRoute(route.gameId);
    } else {
      openHomeRoute();
    }
  });

  router.init();
}

bootstrap();
