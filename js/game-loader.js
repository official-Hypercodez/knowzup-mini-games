/**
 * Game Loader
 * Lazily loads a game's CSS stylesheet and ES module only when opened.
 * Prevents loading all games upfront and isolates CSS per active game.
 */

class GameLoader {
  constructor() {
    this._moduleCache = new Map();
    this._activeStyleLink = null;
  }

  async loadGame(gameMeta) {
    if (!gameMeta || !gameMeta.route) {
      throw new Error('Invalid game metadata.');
    }

    const cssHref = `${gameMeta.route}game.css`;
    const jsPath = `../${gameMeta.route}game.js`;

    const stylePromise = this._swapGameStylesheet(cssHref);
    const modulePromise = this._moduleCache.has(gameMeta.id)
      ? Promise.resolve(this._moduleCache.get(gameMeta.id))
      : import(jsPath).then((mod) => {
          const gameInstance = mod.default || mod.game;
          if (!gameInstance || typeof gameInstance.init !== 'function') {
            throw new Error(`Game module "${gameMeta.id}" does not export a valid game lifecycle object.`);
          }
          this._moduleCache.set(gameMeta.id, gameInstance);
          return gameInstance;
        });

    const [, gameInstance] = await Promise.all([stylePromise, modulePromise]);
    return gameInstance;
  }

  _swapGameStylesheet(href) {
    if (this._activeStyleLink && this._activeStyleLink.getAttribute('href') === href) {
      return Promise.resolve();
    }
    this.unloadStylesheet();

    return new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.dataset.gameStylesheet = 'true';

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      link.addEventListener('load', done, { once: true });
      link.addEventListener('error', done, { once: true });
      window.setTimeout(done, 2000);

      document.head.appendChild(link);
      this._activeStyleLink = link;
    });
  }

  unloadStylesheet() {
    if (this._activeStyleLink) {
      this._activeStyleLink.remove();
      this._activeStyleLink = null;
    }
  }
}

export const gameLoader = new GameLoader();
