/**
 * Lights Out — Knowzup Mini-Game
 * Multiple board sizes (3x3, 5x5, 7x7), guaranteed solvable puzzles,
 * exact Hint tracking, move counter, timer, and win state.
 */

const SIZES = {
  easy: { label: '3×3 (Easy)', size: 3, scrambles: 5 },
  medium: { label: '5×5 (Medium)', size: 5, scrambles: 10 },
  hard: { label: '7×7 (Hard)', size: 7, scrambles: 16 }
};

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

class LightsOutGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.difficulty = SIZES[saved.difficulty] ? saved.difficulty : 'medium';
    this.bestScore = context.storage.getBestScore();
    this.moves = 0;
    this.elapsedSec = 0;
    this.isPaused = false;
    this.isWon = false;
    this.timerId = null;
    this.grid = [];
    this.solutionParity = new Set(); // Tracks exact toggles needed to solve!
    this.hintIdx = null;

    this._buildUI();
    this._resetGame();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'lo-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.movesStat = this._createStat('Moves', '0');
    this.timeStat = this._createStat('Time', '00:00');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.movesStat.wrap, this.timeStat.wrap, this.bestStat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'lo-toolbar';

    this.diffSelect = document.createElement('select');
    this.diffSelect.className = 'lo-select';
    this.diffSelect.setAttribute('aria-label', 'Grid size');
    Object.entries(SIZES).forEach(([k, cfg]) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = cfg.label;
      if (k === this.difficulty) opt.selected = true;
      this.diffSelect.appendChild(opt);
    });
    this.diffSelect.addEventListener('change', () => {
      this.difficulty = this.diffSelect.value;
      this.ctx.saveSettings({ difficulty: this.difficulty });
      this._resetGame();
    });

    const hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.className = 'btn btn-secondary btn-sm';
    hintBtn.textContent = '💡 Hint';
    hintBtn.addEventListener('click', () => this._showHint());

    toolbar.append(this.diffSelect, hintBtn);

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'lo-grid';
    this.gridEl.setAttribute('role', 'grid');
    this.gridEl.setAttribute('aria-label', 'Lights Out puzzle grid');

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, toolbar, this.gridEl, this.overlay);
    this.ctx.root.replaceChildren(root);
  }

  _createStat(label, value) {
    const wrap = document.createElement('div');
    wrap.className = 'hud-stat';
    const lbl = document.createElement('span');
    lbl.className = 'hud-stat-label';
    lbl.textContent = label;
    const val = document.createElement('span');
    val.className = 'hud-stat-value';
    val.textContent = value;
    wrap.append(lbl, val);
    return { wrap, val };
  }

  _resetGame() {
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
      this.timerId = null;
    }

    const cfg = SIZES[this.difficulty];
    this.size = cfg.size;
    this.moves = 0;
    this.elapsedSec = 0;
    this.isPaused = false;
    this.isWon = false;
    this.hintIdx = null;
    this.overlay.hidden = true;

    this.grid = Array(this.size * this.size).fill(false);
    this.solutionParity.clear();

    // Generate guaranteed solvable board by applying random toggles from solved state
    const indices = Array.from({ length: this.size * this.size }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const chosen = indices.slice(0, cfg.scrambles);
    chosen.forEach((idx) => this._applyToggle(idx, true));

    // Ensure at least one light is on
    if (this.grid.every((v) => !v)) {
      this._applyToggle(0, true);
    }

    this.gridEl.style.gridTemplateColumns = `repeat(${this.size}, minmax(0, 1fr))`;
    const frag = document.createDocumentFragment();
    this.tileEls = [];
    for (let i = 0; i < this.grid.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lo-tile';
      btn.setAttribute('aria-label', `Tile ${i + 1}`);
      btn.addEventListener('click', () => this._handleTileClick(i));
      frag.appendChild(btn);
      this.tileEls.push(btn);
    }
    this.gridEl.replaceChildren(frag);

    this.timerId = this.ctx.timers.setInterval(() => {
      if (!this.isPaused && !this.isWon) {
        this.elapsedSec += 1;
        this.timeStat.val.textContent = formatTime(this.elapsedSec);
      }
    }, 1000);

    this._updateHud();
    this._render();
  }

  _applyToggle(idx, recordParity = true) {
    const r = Math.floor(idx / this.size);
    const c = idx % this.size;
    const coords = [
      [r, c],
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1]
    ];
    for (const [nr, nc] of coords) {
      if (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size) {
        const nIdx = nr * this.size + nc;
        this.grid[nIdx] = !this.grid[nIdx];
      }
    }
    if (recordParity) {
      if (this.solutionParity.has(idx)) {
        this.solutionParity.delete(idx);
      } else {
        this.solutionParity.add(idx);
      }
    }
  }

  _handleTileClick(idx) {
    if (this.isPaused || this.isWon) return;
    this.hintIdx = null;
    this._applyToggle(idx, true);
    this.moves += 1;
    this.ctx.audio.play('move');
    this._updateHud();
    this._render();

    if (this.grid.every((v) => !v)) {
      this._handleWin();
    }
  }

  _showHint() {
    if (this.isPaused || this.isWon || this.solutionParity.size === 0) return;
    this.ctx.audio.play('click');
    const [first] = this.solutionParity;
    this.hintIdx = first;
    this._render();
  }

  _handleWin() {
    this.isWon = true;
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
      this.timerId = null;
    }
    const score = Math.max(100, this.size * 120 - this.moves * 8 - this.elapsedSec * 2);
    this.bestScore = this.ctx.storage.setBestScore(score);
    this._updateHud();
    this.ctx.audio.play('victory');
    this.ctx.bridge.reportGameOver(score, { moves: this.moves, timeSec: this.elapsedSec });

    this._showOverlay({
      title: 'All Lights Out!',
      subtitle: `Score: ${score}  •  Moves: ${this.moves}  •  Time: ${formatTime(this.elapsedSec)}`,
      actions: [
        { label: 'Play Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() },
        { label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() }
      ]
    });
  }

  _updateHud() {
    this.movesStat.val.textContent = String(this.moves);
    this.timeStat.val.textContent = formatTime(this.elapsedSec);
    this.bestStat.val.textContent = String(this.bestScore);
  }

  _render() {
    for (let i = 0; i < this.grid.length; i++) {
      const el = this.tileEls[i];
      el.classList.toggle('is-on', this.grid[i]);
      el.classList.toggle('is-hint', i === this.hintIdx);
    }
  }

  _showOverlay({ title, subtitle, actions }) {
    const card = document.createElement('div');
    card.className = 'game-overlay-card';
    const h = document.createElement('h2');
    h.className = 'game-overlay-title';
    h.textContent = title;
    const p = document.createElement('p');
    p.className = 'game-overlay-subtitle';
    p.textContent = subtitle;
    const list = document.createElement('div');
    list.className = 'game-overlay-actions';
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = a.className;
      b.textContent = a.label;
      b.addEventListener('click', () => {
        this.ctx.audio.play('click');
        a.onClick();
      });
      list.appendChild(b);
    });
    card.append(h, p, list);
    this.overlay.replaceChildren(card);
    this.overlay.hidden = false;
  }

  start() {}

  pause() {
    if (this.isPaused || this.isWon) return;
    this.isPaused = true;
    this._showOverlay({
      title: 'Paused',
      subtitle: 'Timer paused.',
      actions: [
        { label: 'Resume', className: 'btn btn-primary btn-block', onClick: () => this.resume() },
        { label: 'Restart', className: 'btn btn-secondary btn-block', onClick: () => this.restart() }
      ]
    });
  }

  resume() {
    if (!this.isPaused || this.isWon) return;
    this.isPaused = false;
    this.overlay.hidden = true;
    this.ctx.lifecycle.notifyResumed();
  }

  restart() {
    this._resetGame();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
    }
  }
}

export default new LightsOutGame();
