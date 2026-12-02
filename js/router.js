/**
 * Hash-based SPA Router
 * Supports:
 * - #/ (or empty hash) -> Home Store
 * - #/game/<id> -> Full-screen Game View
 * - Browser history & Android WebView back button
 */

class Router {
  constructor() {
    this._listeners = new Set();
    this._onHashChange = this._notify.bind(this);
  }

  init() {
    window.addEventListener('hashchange', this._onHashChange);
    this._notify();
  }

  destroy() {
    window.removeEventListener('hashchange', this._onHashChange);
    this._listeners.clear();
  }

  onChange(handler) {
    if (typeof handler !== 'function') return () => {};
    this._listeners.add(handler);
    return () => this._listeners.delete(handler);
  }

  getCurrentRoute() {
    const hash = window.location.hash || '#/';
    const match = hash.match(/^#\/game\/([a-zA-Z0-9_-]+)\/?$/);
    if (match) {
      return { name: 'game', gameId: match[1] };
    }
    return { name: 'home', gameId: null };
  }

  navigateHome() {
    if (this.getCurrentRoute().name === 'home') return;
    window.location.hash = '#/';
  }

  navigateToGame(gameId) {
    if (!gameId) return;
    const targetHash = `#/game/${encodeURIComponent(gameId)}`;
    if (window.location.hash === targetHash) {
      this._notify();
      return;
    }
    window.location.hash = targetHash;
  }

  _notify() {
    const route = this.getCurrentRoute();
    this._listeners.forEach((fn) => {
      try {
        fn(route);
      } catch (err) {
        console.error('[Router] Route handler error:', err);
      }
    });
  }
}

export const router = new Router();
