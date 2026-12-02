/**
 * 2048 — Knowzup Mini-Game
 * 4x4 grid, swipe + keyboard controls, undo, score & best score, win/game-over states.
 */

const SIZE = 4;

class Game2048 {
  init(context) {
    this.ctx = context;
    this.grid = [];
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.prevState = null;
    this.hasWon = false;
    this.keepPlaying = false;
    this.isGameOver = false;
    this.isPaused = false;
    this.lastSpawnedKey = null;

    this._buildUI();
    this._bindInput();
    this._resetGame();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'g2048-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';

    this.scoreEl = this._createStat('Score', '0');
    this.bestEl = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreEl.wrap, this.bestEl.wrap);

    const controls = document.createElement('div');
    controls.className = 'g2048-controls';

    const hint = document.createElement('span');
    hint.className = 'g2048-hint';
    hint.textContent = 'Swipe anywhere on the board';

    this.undoBtn = document.createElement('button');
    this.undoBtn.type = 'button';
    this.undoBtn.className = 'btn btn-secondary btn-sm';
    this.undoBtn.textContent = 'Undo';
    this.undoBtn.disabled = true;
    this.undoBtn.addEventListener('click', () => this._undo());

    controls.append(hint, this.undoBtn);

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'g2048-board';
    this.boardEl.setAttribute('role', 'grid');
    this.boardEl.setAttribute('aria-label', '2048 game board');

    this.cells = [];
    for (let i = 0; i < SIZE * SIZE; i++) {
      const cell = document.createElement('div');
      cell.className = 'g2048-cell';
      cell.setAttribute('role', 'gridcell');
      this.boardEl.appendChild(cell);
      this.cells.push(cell);
    }

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, controls, this.boardEl, this.overlay);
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

  _bindInput() {
    this.ctx.input.onSwipe(this.boardEl, (dir) => {
      this._move(dir);
    }, 22);

    this.ctx.input.on(window, 'keydown', (e) => {
      const map = {
        ArrowUp: 'up',
        KeyW: 'up',
        ArrowDown: 'down',
        KeyS: 'down',
        ArrowLeft: 'left',
        KeyA: 'left',
        ArrowRight: 'right',
        KeyD: 'right'
      };
      if (map[e.code]) {
        e.preventDefault();
        this._move(map[e.code]);
      }
    });
  }

  _resetGame() {
    this.grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
    this.score = 0;
    this.prevState = null;
    this.hasWon = false;
    this.keepPlaying = false;
    this.isGameOver = false;
    this.isPaused = false;
    this.lastSpawnedKey = null;
    this.overlay.hidden = true;

    this._spawnTile();
    this._spawnTile();
    this._render();
  }

  _spawnTile() {
    const empty = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (this.grid[r][c] === 0) empty.push([r, c]);
      }
    }
    if (empty.length === 0) return false;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    this.grid[r][c] = Math.random() < 0.9 ? 2 : 4;
    this.lastSpawnedKey = `${r},${c}`;
    return true;
  }

  _slideLine(line) {
    const nonZero = line.filter((v) => v !== 0);
    const merged = [];
    let gained = 0;

    for (let i = 0; i < nonZero.length; i++) {
      if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
        const val = nonZero[i] * 2;
        merged.push(val);
        gained += val;
        i++;
      } else {
        merged.push(nonZero[i]);
      }
    }

    while (merged.length < SIZE) {
      merged.push(0);
    }
    return { line: merged, gained };
  }

  _move(direction) {
    if (this.isPaused || this.isGameOver) return;
    if (this.hasWon && !this.keepPlaying) return;

    const snapshotGrid = this.grid.map((row) => [...row]);
    const snapshotScore = this.score;
    let moved = false;
    let totalGained = 0;

    const nextGrid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

    for (let i = 0; i < SIZE; i++) {
      let line = [];
      for (let j = 0; j < SIZE; j++) {
        if (direction === 'left') line.push(this.grid[i][j]);
        else if (direction === 'right') line.push(this.grid[i][SIZE - 1 - j]);
        else if (direction === 'up') line.push(this.grid[j][i]);
        else if (direction === 'down') line.push(this.grid[SIZE - 1 - j][i]);
      }

      const { line: slid, gained } = this._slideLine(line);
      totalGained += gained;

      for (let j = 0; j < SIZE; j++) {
        const val = slid[j];
        let r = i;
        let c = j;
        if (direction === 'right') c = SIZE - 1 - j;
        else if (direction === 'up') { r = j; c = i; }
        else if (direction === 'down') { r = SIZE - 1 - j; c = i; }

        nextGrid[r][c] = val;
        if (nextGrid[r][c] !== this.grid[r][c]) {
          moved = true;
        }
      }
    }

    if (!moved) return;

    this.prevState = {
      grid: snapshotGrid,
      score: snapshotScore
    };

    this.grid = nextGrid;
    this.score += totalGained;
    this.bestScore = this.ctx.storage.setBestScore(this.score);

    this.ctx.audio.play(totalGained > 0 ? 'score' : 'move');
    this._spawnTile();
    this._render();

    if (!this.hasWon && this._has2048Tile()) {
      this.hasWon = true;
      this.ctx.audio.play('win');
      this._showOverlay({
        title: 'You Reached 2048!',
        subtitle: `Score: ${this.score}`,
        actions: [
          {
            label: 'Keep Playing',
            className: 'btn btn-primary btn-block',
            onClick: () => {
              this.keepPlaying = true;
              this.overlay.hidden = true;
            }
          },
          {
            label: 'New Game',
            className: 'btn btn-secondary btn-block',
            onClick: () => this.restart()
          }
        ]
      });
      return;
    }

    if (!this._canMove()) {
      this.isGameOver = true;
      this.ctx.audio.play('gameover');
      this.ctx.bridge.reportGameOver(this.score);
      this._showOverlay({
        title: 'No Moves Left',
        subtitle: `Final Score: ${this.score}  •  Best: ${this.bestScore}`,
        actions: [
          {
            label: 'Try Again',
            className: 'btn btn-primary btn-block',
            onClick: () => this.restart()
          },
          {
            label: 'Exit to Store',
            className: 'btn btn-secondary btn-block',
            onClick: () => this.ctx.lifecycle.exitGame()
          }
        ]
      });
    }
  }

  _undo() {
    if (!this.prevState || this.isPaused) return;
    this.ctx.audio.play('click');
    this.grid = this.prevState.grid.map((row) => [...row]);
    this.score = this.prevState.score;
    this.prevState = null;
    this.isGameOver = false;
    this.lastSpawnedKey = null;
    this.overlay.hidden = true;
    this._render();
  }

  _has2048Tile() {
    return this.grid.some((row) => row.some((v) => v >= 2048));
  }

  _canMove() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const val = this.grid[r][c];
        if (val === 0) return true;
        if (r + 1 < SIZE && this.grid[r + 1][c] === val) return true;
        if (c + 1 < SIZE && this.grid[r][c + 1] === val) return true;
      }
    }
    return false;
  }

  _render() {
    this.scoreEl.val.textContent = String(this.score);
    this.bestEl.val.textContent = String(this.bestScore);
    this.undoBtn.disabled = !this.prevState;

    let idx = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const val = this.grid[r][c];
        const cell = this.cells[idx++];
        cell.className = 'g2048-cell';
        if (val > 0) {
          cell.textContent = String(val);
          cell.classList.add(val <= 2048 ? `g2048-v-${val}` : 'g2048-v-high');
          if (`${r},${c}` === this.lastSpawnedKey) {
            cell.classList.add('is-new');
          }
        } else {
          cell.textContent = '';
        }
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

    const btnList = document.createElement('div');
    btnList.className = 'game-overlay-actions';

    actions.forEach((act) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = act.className;
      btn.textContent = act.label;
      btn.addEventListener('click', () => {
        this.ctx.audio.play('click');
        act.onClick();
      });
      btnList.appendChild(btn);
    });

    card.append(h, p, btnList);
    this.overlay.replaceChildren(card);
    this.overlay.hidden = false;
  }

  start() {}

  pause() {
    if (this.isGameOver || this.isPaused) return;
    this.isPaused = true;
    this._showOverlay({
      title: 'Paused',
      subtitle: 'Game paused.',
      actions: [
        { label: 'Resume', className: 'btn btn-primary btn-block', onClick: () => this.resume() },
        { label: 'Restart', className: 'btn btn-secondary btn-block', onClick: () => this.restart() }
      ]
    });
  }

  resume() {
    if (!this.isPaused || this.isGameOver) return;
    this.isPaused = false;
    this.overlay.hidden = true;
    this.ctx.lifecycle.notifyResumed();
  }

  restart() {
    this._resetGame();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {}
}

export default new Game2048();
