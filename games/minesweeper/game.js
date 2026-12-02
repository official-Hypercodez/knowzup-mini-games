/**
 * Minesweeper — Knowzup Mini-Game
 * Multiple board sizes/difficulties, mobile Flag Mode toggle,
 * first-tap safety, flood-fill reveal, timer, and best completion time.
 */

const CONFIGS = {
  easy: { label: 'Easy (7×7)', rows: 7, cols: 7, mines: 7 },
  medium: { label: 'Medium (9×9)', rows: 9, cols: 9, mines: 12 },
  hard: { label: 'Hard (10×10)', rows: 10, cols: 10, mines: 18 }
};

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

class MinesweeperGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.difficulty = CONFIGS[saved.difficulty] ? saved.difficulty : 'easy';
    this.flagMode = false;
    this.isPaused = false;
    this.isFinished = false;
    this.firstMoveDone = false;
    this.elapsedSec = 0;
    this.timerId = null;
    this.board = [];
    this.cellEls = [];

    this._buildUI();
    this._resetGame();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'ms-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.minesStat = this._createStat('Mines', '0');
    this.timeStat = this._createStat('Time', '00:00');
    this.bestStat = this._createStat('Best', '--');
    hud.append(this.minesStat.wrap, this.timeStat.wrap, this.bestStat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'ms-toolbar';

    this.diffSelect = document.createElement('select');
    this.diffSelect.className = 'ms-select';
    this.diffSelect.setAttribute('aria-label', 'Board size and difficulty');
    Object.entries(CONFIGS).forEach(([k, cfg]) => {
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

    this.flagBtn = document.createElement('button');
    this.flagBtn.type = 'button';
    this.flagBtn.className = 'btn btn-secondary btn-sm ms-flag-toggle';
    this.flagBtn.textContent = '🚩 Flag: OFF';
    this.flagBtn.addEventListener('click', () => {
      this.ctx.audio.play('click');
      this.flagMode = !this.flagMode;
      this.flagBtn.classList.toggle('is-active', this.flagMode);
      this.flagBtn.textContent = this.flagMode ? '🚩 Flag: ON' : '🚩 Flag: OFF';
    });

    toolbar.append(this.diffSelect, this.flagBtn);

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'ms-grid';
    this.gridEl.setAttribute('role', 'grid');
    this.gridEl.setAttribute('aria-label', 'Minesweeper board');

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

    const cfg = CONFIGS[this.difficulty];
    this.rows = cfg.rows;
    this.cols = cfg.cols;
    this.mineCount = cfg.mines;
    this.firstMoveDone = false;
    this.isFinished = false;
    this.isPaused = false;
    this.elapsedSec = 0;
    this.overlay.hidden = true;

    this.board = Array.from({ length: this.rows * this.cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adj: 0
    }));

    this.gridEl.style.gridTemplateColumns = `repeat(${this.cols}, minmax(0, 1fr))`;
    const frag = document.createDocumentFragment();
    this.cellEls = [];

    for (let i = 0; i < this.board.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ms-cell';
      btn.setAttribute('aria-label', `Cell ${i + 1}`);
      btn.addEventListener('click', () => this._handleCellTap(i));
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this._toggleFlag(i);
      });
      frag.appendChild(btn);
      this.cellEls.push(btn);
    }

    this.gridEl.replaceChildren(frag);
    this._updateHud();
    this._renderBoard();
  }

  _placeMines(safeIdx) {
    const candidates = [];
    for (let i = 0; i < this.board.length; i++) {
      if (i !== safeIdx) candidates.push(i);
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (let m = 0; m < this.mineCount; m++) {
      this.board[candidates[m]].mine = true;
    }

    for (let idx = 0; idx < this.board.length; idx++) {
      if (this.board[idx].mine) continue;
      let count = 0;
      for (const n of this._neighbors(idx)) {
        if (this.board[n].mine) count++;
      }
      this.board[idx].adj = count;
    }
  }

  _neighbors(idx) {
    const r = Math.floor(idx / this.cols);
    const c = idx % this.cols;
    const res = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols) {
          res.push(nr * this.cols + nc);
        }
      }
    }
    return res;
  }

  _startTimer() {
    if (this.timerId) return;
    this.timerId = this.ctx.timers.setInterval(() => {
      if (!this.isPaused && !this.isFinished) {
        this.elapsedSec += 1;
        this.timeStat.val.textContent = formatTime(this.elapsedSec);
      }
    }, 1000);
  }

  _handleCellTap(idx) {
    if (this.isPaused || this.isFinished) return;
    if (this.flagMode) {
      this._toggleFlag(idx);
      return;
    }

    const cell = this.board[idx];
    if (cell.flagged || cell.revealed) return;

    if (!this.firstMoveDone) {
      this.firstMoveDone = true;
      this._placeMines(idx);
      this._startTimer();
    }

    if (cell.mine) {
      cell.revealed = true;
      this._finishGame(false);
      return;
    }

    this._floodReveal(idx);
    this.ctx.audio.play('move');
    this._renderBoard();

    if (this._checkWin()) {
      this._finishGame(true);
    }
  }

  _toggleFlag(idx) {
    if (this.isPaused || this.isFinished) return;
    const cell = this.board[idx];
    if (cell.revealed) return;
    cell.flagged = !cell.flagged;
    this.ctx.audio.play('click');
    this._updateHud();
    this._renderBoard();
  }

  _floodReveal(startIdx) {
    const queue = [startIdx];
    while (queue.length > 0) {
      const idx = queue.shift();
      const cell = this.board[idx];
      if (cell.revealed || cell.flagged) continue;
      cell.revealed = true;
      if (cell.adj === 0) {
        for (const n of this._neighbors(idx)) {
          if (!this.board[n].revealed && !this.board[n].mine) {
            queue.push(n);
          }
        }
      }
    }
  }

  _checkWin() {
    return this.board.every((c) => c.mine || c.revealed);
  }

  _finishGame(won) {
    this.isFinished = true;
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
      this.timerId = null;
    }

    if (!won) {
      this.board.forEach((c) => {
        if (c.mine) c.revealed = true;
      });
    }
    this._renderBoard();

    const score = won ? Math.max(100, 1000 - this.elapsedSec * 5) : 0;
    if (won) {
      const progress = this.ctx.storage.getProgress() || {};
      const key = `bestTime_${this.difficulty}`;
      const prevBest = progress[key];
      if (!prevBest || this.elapsedSec < prevBest) {
        progress[key] = this.elapsedSec;
        this.ctx.storage.setProgress(progress);
      }
      this.ctx.storage.setBestScore(score);
      this.ctx.audio.play('victory');
    } else {
      this.ctx.audio.play('gameOver');
    }

    this._updateHud();
    this.ctx.bridge.reportGameOver(score, { won, timeSec: this.elapsedSec });

    this._showOverlay({
      title: won ? 'Field Cleared!' : 'Mine Triggered!',
      subtitle: won ? `Cleared in ${formatTime(this.elapsedSec)}` : 'Better luck next sweep.',
      actions: [
        { label: 'Play Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() },
        { label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() }
      ]
    });
  }

  _updateHud() {
    const flaggedCount = this.board.filter((c) => c.flagged).length;
    this.minesStat.val.textContent = String(Math.max(0, this.mineCount - flaggedCount));
    this.timeStat.val.textContent = formatTime(this.elapsedSec);
    const progress = this.ctx.storage.getProgress() || {};
    const bestTime = progress[`bestTime_${this.difficulty}`];
    this.bestStat.val.textContent = bestTime ? formatTime(bestTime) : '--';
  }

  _renderBoard() {
    for (let i = 0; i < this.board.length; i++) {
      const cell = this.board[i];
      const el = this.cellEls[i];
      el.className = 'ms-cell';
      el.textContent = '';

      if (cell.revealed) {
        el.classList.add('is-revealed');
        if (cell.mine) {
          el.classList.add('is-mine');
          el.textContent = '✸';
        } else if (cell.adj > 0) {
          el.classList.add(`ms-n-${cell.adj}`);
          el.textContent = String(cell.adj);
        }
      } else if (cell.flagged) {
        el.classList.add('is-flagged');
        el.textContent = '🚩';
      }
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
    if (this.isPaused || this.isFinished) return;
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
    if (!this.isPaused || this.isFinished) return;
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

export default new MinesweeperGame();
