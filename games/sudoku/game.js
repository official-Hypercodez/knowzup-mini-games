/**
 * Sudoku — Knowzup Mini-Game
 * Unique-solution 9x9 generator & solver, 3 difficulty levels,
 * Notes mode, Undo/Redo, mistake tracking, timer, and Hint (+ rewarded hint).
 */

const DIFFICULTIES = {
  easy: { label: 'Easy', clues: 42 },
  medium: { label: 'Medium', clues: 34 },
  hard: { label: 'Hard', clues: 27 }
};

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function isValidPlacement(board, row, col, num) {
  for (let i = 0; i < 9; i++) {
    if (board[row * 9 + i] === num || board[i * 9 + col] === num) return false;
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (board[(br + r) * 9 + (bc + c)] === num) return false;
    }
  }
  return true;
}

function solveRandom(board) {
  const idx = board.indexOf(0);
  if (idx === -1) return true;
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = nums.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  for (const n of nums) {
    if (isValidPlacement(board, r, c, n)) {
      board[idx] = n;
      if (solveRandom(board)) return true;
      board[idx] = 0;
    }
  }
  return false;
}

function countSolutions(board, limit = 2) {
  const idx = board.indexOf(0);
  if (idx === -1) return 1;
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  let count = 0;
  for (let n = 1; n <= 9; n++) {
    if (isValidPlacement(board, r, c, n)) {
      board[idx] = n;
      count += countSolutions(board, limit - count);
      board[idx] = 0;
      if (count >= limit) break;
    }
  }
  return count;
}

function generatePuzzle(cluesTarget) {
  const solution = Array(81).fill(0);
  solveRandom(solution);
  const puzzle = [...solution];

  const positions = Array.from({ length: 81 }, (_, i) => i);
  for (let i = positions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [positions[i], positions[j]] = [positions[j], positions[i]];
  }

  let currentClues = 81;
  for (const pos of positions) {
    if (currentClues <= cluesTarget) break;
    const backup = puzzle[pos];
    puzzle[pos] = 0;
    if (countSolutions([...puzzle], 2) !== 1) {
      puzzle[pos] = backup;
    } else {
      currentClues--;
    }
  }

  return { puzzle, solution };
}

class SudokuGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.difficulty = DIFFICULTIES[saved.difficulty] ? saved.difficulty : 'easy';
    this.notesMode = false;
    this.selectedIdx = null;
    this.mistakes = 0;
    this.maxMistakes = 3;
    this.hintsLeft = 1;
    this.elapsedSec = 0;
    this.isPaused = false;
    this.isFinished = false;
    this.isWaitingAd = false;
    this.timerId = null;

    this.undoStack = [];
    this.redoStack = [];

    this._buildUI();
    this._bindKeyboard();
    this._resetGame();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'sd-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.mistakeStat = this._createStat('Mistakes', '0/3');
    this.timeStat = this._createStat('Time', '00:00');
    this.hintStat = this._createStat('Hints', '1');
    hud.append(this.mistakeStat.wrap, this.timeStat.wrap, this.hintStat.wrap);

    const topCtrl = document.createElement('div');
    topCtrl.className = 'sd-top-controls';
    this.diffSelect = document.createElement('select');
    this.diffSelect.className = 'sd-select';
    this.diffSelect.setAttribute('aria-label', 'Sudoku difficulty');
    Object.entries(DIFFICULTIES).forEach(([k, cfg]) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = `${cfg.label} (${cfg.clues} clues)`;
      if (k === this.difficulty) opt.selected = true;
      this.diffSelect.appendChild(opt);
    });
    this.diffSelect.addEventListener('change', () => {
      this.difficulty = this.diffSelect.value;
      this.ctx.saveSettings({ difficulty: this.difficulty });
      this._resetGame();
    });
    topCtrl.appendChild(this.diffSelect);

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'sd-board';
    this.boardEl.setAttribute('role', 'grid');
    this.boardEl.setAttribute('aria-label', 'Sudoku 9 by 9 board');

    this.cellEls = [];
    for (let i = 0; i < 81; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sd-cell';
      const r = Math.floor(i / 9);
      const c = i % 9;
      if (c === 2 || c === 5) btn.classList.add('box-right');
      if (r === 2 || r === 5) btn.classList.add('box-bottom');
      btn.setAttribute('aria-label', `Row ${r + 1} Column ${c + 1}`);
      btn.addEventListener('click', () => {
        if (this.isPaused || this.isFinished) return;
        this.selectedIdx = i;
        this.ctx.audio.play('click');
        this._renderBoard();
      });
      this.boardEl.appendChild(btn);
      this.cellEls.push(btn);
    }

    const tools = document.createElement('div');
    tools.className = 'sd-tools';

    this.undoBtn = this._makeToolBtn('Undo', () => this._undo());
    this.redoBtn = this._makeToolBtn('Redo', () => this._redo());
    this.notesBtn = this._makeToolBtn('Notes', () => {
      this.notesMode = !this.notesMode;
      this.notesBtn.classList.toggle('is-active', this.notesMode);
      this.ctx.audio.play('click');
    });
    this.clearBtn = this._makeToolBtn('Erase', () => this._inputNumber(0));
    this.hintBtn = this._makeToolBtn('Hint', () => this._useHint());

    tools.append(this.undoBtn, this.redoBtn, this.notesBtn, this.clearBtn, this.hintBtn);

    const numpad = document.createElement('div');
    numpad.className = 'sd-numpad';
    for (let n = 1; n <= 9; n++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sd-num-btn';
      b.textContent = String(n);
      b.addEventListener('click', () => this._inputNumber(n));
      numpad.appendChild(b);
    }

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, topCtrl, this.boardEl, tools, numpad, this.overlay);
    this.ctx.root.replaceChildren(root);
  }

  _makeToolBtn(label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sd-tool-btn';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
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

  _bindKeyboard() {
    this.ctx.input.on(window, 'keydown', (e) => {
      if (this.isPaused || this.isFinished) return;
      if (e.key >= '1' && e.key <= '9') {
        this._inputNumber(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        this._inputNumber(0);
      }
    });
  }

  _resetGame() {
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
      this.timerId = null;
    }

    const cfg = DIFFICULTIES[this.difficulty];
    const { puzzle, solution } = generatePuzzle(cfg.clues);
    this.solution = solution;
    this.given = puzzle.map((v) => v !== 0);
    this.values = [...puzzle];
    this.notes = Array.from({ length: 81 }, () => new Set());
    this.errors = Array(81).fill(false);

    this.selectedIdx = null;
    this.mistakes = 0;
    this.hintsLeft = 1;
    this.elapsedSec = 0;
    this.isPaused = false;
    this.isFinished = false;
    this.isWaitingAd = false;
    this.undoStack = [];
    this.redoStack = [];
    this.overlay.hidden = true;

    this.timerId = this.ctx.timers.setInterval(() => {
      if (!this.isPaused && !this.isFinished) {
        this.elapsedSec += 1;
        this.timeStat.val.textContent = formatTime(this.elapsedSec);
      }
    }, 1000);

    this._updateHud();
    this._renderBoard();
  }

  _pushSnapshot() {
    this.undoStack.push({
      values: [...this.values],
      notes: this.notes.map((s) => new Set(s)),
      errors: [...this.errors]
    });
    this.redoStack = [];
  }

  _undo() {
    if (this.undoStack.length === 0 || this.isPaused || this.isFinished) return;
    this.redoStack.push({
      values: [...this.values],
      notes: this.notes.map((s) => new Set(s)),
      errors: [...this.errors]
    });
    const prev = this.undoStack.pop();
    this.values = prev.values;
    this.notes = prev.notes;
    this.errors = prev.errors;
    this.ctx.audio.play('click');
    this._updateHud();
    this._renderBoard();
  }

  _redo() {
    if (this.redoStack.length === 0 || this.isPaused || this.isFinished) return;
    this.undoStack.push({
      values: [...this.values],
      notes: this.notes.map((s) => new Set(s)),
      errors: [...this.errors]
    });
    const next = this.redoStack.pop();
    this.values = next.values;
    this.notes = next.notes;
    this.errors = next.errors;
    this.ctx.audio.play('click');
    this._updateHud();
    this._renderBoard();
  }

  _inputNumber(num) {
    if (this.isPaused || this.isFinished || this.selectedIdx === null) return;
    const idx = this.selectedIdx;
    if (this.given[idx]) return;

    this._pushSnapshot();

    if (num === 0) {
      this.values[idx] = 0;
      this.notes[idx].clear();
      this.errors[idx] = false;
      this.ctx.audio.play('click');
      this._updateHud();
      this._renderBoard();
      return;
    }

    if (this.notesMode) {
      if (this.notes[idx].has(num)) {
        this.notes[idx].delete(num);
      } else {
        this.notes[idx].add(num);
      }
      this.values[idx] = 0;
      this.errors[idx] = false;
      this.ctx.audio.play('click');
      this._updateHud();
      this._renderBoard();
      return;
    }

    this.values[idx] = num;
    this.notes[idx].clear();

    if (num !== this.solution[idx]) {
      this.errors[idx] = true;
      this.mistakes += 1;
      this.ctx.audio.play('collision');
      this._updateHud();
      this._renderBoard();

      if (this.mistakes >= this.maxMistakes) {
        this._finishGame(false);
      }
    } else {
      this.errors[idx] = false;
      this.ctx.audio.play('move');
      this._updateHud();
      this._renderBoard();

      if (this.values.every((v, i) => v === this.solution[i])) {
        this._finishGame(true);
      }
    }
  }

  async _useHint() {
    if (this.isPaused || this.isFinished || this.isWaitingAd) return;

    if (this.hintsLeft <= 0) {
      if (this.ctx.meta.supportsRewards && !this.ctx.bridge.hasPendingRewardRequest()) {
        this.isWaitingAd = true;
        this.ctx.lifecycle.notifyPaused();
        const res = await this.ctx.bridge.requestRewardedAd('extra-hint', { reason: 'out-of-hints' });
        this.isWaitingAd = false;
        this.ctx.lifecycle.notifyResumed();
        if (res.status === 'rewarded') {
          this.hintsLeft += 1;
          this.ctx.audio.play('reward');
          this._updateHud();
        } else {
          this.ctx.lifecycle.showToast(
            res.status === 'not-rewarded' ? 'Ad closed early.' : 'Rewarded hints unavailable in browser.',
            'warning'
          );
          return;
        }
      } else {
        this.ctx.lifecycle.showToast('No hints remaining.', 'warning');
        return;
      }
    }

    let targetIdx = this.selectedIdx;
    if (targetIdx === null || this.values[targetIdx] === this.solution[targetIdx]) {
      targetIdx = this.values.findIndex((v, i) => v !== this.solution[i]);
    }
    if (targetIdx === -1) return;

    this._pushSnapshot();
    this.hintsLeft -= 1;
    this.values[targetIdx] = this.solution[targetIdx];
    this.errors[targetIdx] = false;
    this.notes[targetIdx].clear();
    this.selectedIdx = targetIdx;
    this.ctx.audio.play('score');
    this._updateHud();
    this._renderBoard();

    if (this.values.every((v, i) => v === this.solution[i])) {
      this._finishGame(true);
    }
  }

  _finishGame(won) {
    this.isFinished = true;
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
      this.timerId = null;
    }

    const score = won ? Math.max(200, 1500 - this.elapsedSec * 2 - this.mistakes * 100) : 0;
    if (won) {
      this.ctx.storage.setBestScore(score);
      this.ctx.audio.play('victory');
    } else {
      this.ctx.audio.play('gameOver');
    }
    this.ctx.bridge.reportGameOver(score, { won, timeSec: this.elapsedSec });

    this._showOverlay({
      title: won ? 'Sudoku Solved!' : 'Too Many Mistakes',
      subtitle: won ? `Score: ${score}  •  Time: ${formatTime(this.elapsedSec)}` : 'You reached 3 mistakes.',
      actions: [
        { label: 'New Puzzle', className: 'btn btn-primary btn-block', onClick: () => this.restart() },
        { label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() }
      ]
    });
  }

  _updateHud() {
    this.mistakeStat.val.textContent = `${this.mistakes}/${this.maxMistakes}`;
    this.timeStat.val.textContent = formatTime(this.elapsedSec);
    this.hintStat.val.textContent = String(this.hintsLeft);
    this.undoBtn.disabled = this.undoStack.length === 0;
    this.redoBtn.disabled = this.redoStack.length === 0;
  }

  _renderBoard() {
    const selRow = this.selectedIdx !== null ? Math.floor(this.selectedIdx / 9) : -1;
    const selCol = this.selectedIdx !== null ? this.selectedIdx % 9 : -1;

    for (let i = 0; i < 81; i++) {
      const el = this.cellEls[i];
      const r = Math.floor(i / 9);
      const c = i % 9;

      el.classList.toggle('is-given', this.given[i]);
      el.classList.toggle('is-selected', i === this.selectedIdx);
      el.classList.toggle('is-peer', i !== this.selectedIdx && (r === selRow || c === selCol));
      el.classList.toggle('is-error', this.errors[i]);

      if (this.values[i] !== 0) {
        el.textContent = String(this.values[i]);
      } else if (this.notes[i].size > 0) {
        const notesGrid = document.createElement('div');
        notesGrid.className = 'sd-notes';
        for (let n = 1; n <= 9; n++) {
          const sp = document.createElement('span');
          sp.textContent = this.notes[i].has(n) ? String(n) : '';
          notesGrid.appendChild(sp);
        }
        el.replaceChildren(notesGrid);
      } else {
        el.textContent = '';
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
    if (!this.isPaused || this.isFinished || this.isWaitingAd) return;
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

export default new SudokuGame();
