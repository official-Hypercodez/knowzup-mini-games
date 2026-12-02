/**
 * Tic-Tac-Toe — Knowzup Mini-Game
 * Supports Human vs Human and Human vs AI (Easy, Medium, Hard Minimax).
 */

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function checkWinner(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: [] };
  }
  return null;
}

function minimax(board, depth, isMaximizing) {
  const result = checkWinner(board);
  if (result) {
    if (result.winner === 'O') return 10 - depth;
    if (result.winner === 'X') return depth - 10;
    return 0;
  }

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = 'O';
        best = Math.max(best, minimax(board, depth + 1, false));
        board[i] = null;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = 'X';
        best = Math.min(best, minimax(board, depth + 1, true));
        board[i] = null;
      }
    }
    return best;
  }
}

class TicTacToeGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.mode = saved.mode || 'ai'; // 'ai' | 'pvp'
    this.difficulty = saved.difficulty || 'medium'; // 'easy' | 'medium' | 'hard'
    this.scores = { X: 0, Draw: 0, O: 0 };
    this.board = Array(9).fill(null);
    this.turn = 'X';
    this.isFinished = false;
    this.winLine = [];
    this.isPaused = false;
    this.aiTimer = null;

    this._buildUI();
    this._resetRound();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'ttt-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.xStat = this._createStat('Player X', '0');
    this.dStat = this._createStat('Draws', '0');
    this.oStat = this._createStat('AI (O)', '0');
    hud.append(this.xStat.wrap, this.dStat.wrap, this.oStat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'ttt-toolbar';

    this.modeSelect = document.createElement('select');
    this.modeSelect.className = 'ttt-select';
    this.modeSelect.setAttribute('aria-label', 'Game mode');
    [
      { value: 'ai', label: 'Vs Computer' },
      { value: 'pvp', label: '2 Players' }
    ].forEach((opt) => {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      if (opt.value === this.mode) el.selected = true;
      this.modeSelect.appendChild(el);
    });

    this.diffSelect = document.createElement('select');
    this.diffSelect.className = 'ttt-select';
    this.diffSelect.setAttribute('aria-label', 'AI difficulty');
    [
      { value: 'easy', label: 'Easy AI' },
      { value: 'medium', label: 'Medium AI' },
      { value: 'hard', label: 'Hard AI (Minimax)' }
    ].forEach((opt) => {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      if (opt.value === this.difficulty) el.selected = true;
      this.diffSelect.appendChild(el);
    });

    this.modeSelect.addEventListener('change', () => {
      this.mode = this.modeSelect.value;
      this.ctx.saveSettings({ mode: this.mode, difficulty: this.difficulty });
      this.scores = { X: 0, Draw: 0, O: 0 };
      this._resetRound();
    });

    this.diffSelect.addEventListener('change', () => {
      this.difficulty = this.diffSelect.value;
      this.ctx.saveSettings({ mode: this.mode, difficulty: this.difficulty });
      this._resetRound();
    });

    toolbar.append(this.modeSelect, this.diffSelect);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'ttt-status';
    this.statusEl.setAttribute('aria-live', 'polite');

    const boardEl = document.createElement('div');
    boardEl.className = 'ttt-board';
    boardEl.setAttribute('role', 'grid');
    boardEl.setAttribute('aria-label', 'Tic Tac Toe board');

    this.cellEls = [];
    for (let i = 0; i < 9; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ttt-cell';
      btn.setAttribute('aria-label', `Cell ${i + 1}`);
      btn.addEventListener('click', () => this._handleCellClick(i));
      boardEl.appendChild(btn);
      this.cellEls.push(btn);
    }

    const actions = document.createElement('div');
    actions.className = 'ttt-actions';

    const newRoundBtn = document.createElement('button');
    newRoundBtn.type = 'button';
    newRoundBtn.className = 'btn btn-primary btn-block';
    newRoundBtn.textContent = 'New Round';
    newRoundBtn.addEventListener('click', () => {
      this.ctx.audio.play('click');
      this._resetRound();
    });

    actions.appendChild(newRoundBtn);

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, toolbar, this.statusEl, boardEl, actions, this.overlay);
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
    return { wrap, lbl, val };
  }

  _resetRound() {
    if (this.aiTimer) {
      this.ctx.timers.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    this.board = Array(9).fill(null);
    this.turn = 'X';
    this.isFinished = false;
    this.winLine = [];
    this.diffSelect.hidden = this.mode !== 'ai';
    this.oStat.lbl.textContent = this.mode === 'ai' ? 'AI (O)' : 'Player O';
    this._render();
  }

  _handleCellClick(index) {
    if (this.isPaused || this.isFinished || this.board[index] !== null) return;
    if (this.mode === 'ai' && this.turn === 'O') return;

    this._placeMark(index, this.turn);

    if (!this.isFinished && this.mode === 'ai' && this.turn === 'O') {
      this.aiTimer = this.ctx.timers.setTimeout(() => {
        this.aiTimer = null;
        if (this.isPaused || this.isFinished) return;
        const move = this._chooseAiMove();
        if (move !== -1) {
          this._placeMark(move, 'O');
        }
      }, 260);
    }
  }

  _placeMark(index, player) {
    this.board[index] = player;
    this.ctx.audio.play('move');

    const result = checkWinner(this.board);
    if (result) {
      this.isFinished = true;
      this.winLine = result.line;
      if (result.winner === 'draw') {
        this.scores.Draw += 1;
        this.ctx.audio.play('click');
      } else {
        this.scores[result.winner] += 1;
        this.ctx.audio.play(result.winner === 'X' ? 'win' : 'gameover');
        if (result.winner === 'X') {
          this.ctx.storage.setBestScore(this.scores.X);
        }
      }
      this.ctx.bridge.reportGameOver(this.scores.X, { winner: result.winner });
    } else {
      this.turn = player === 'X' ? 'O' : 'X';
    }

    this._render(result);
  }

  _chooseAiMove() {
    const empty = [];
    for (let i = 0; i < 9; i++) {
      if (this.board[i] === null) empty.push(i);
    }
    if (empty.length === 0) return -1;

    if (this.difficulty === 'easy') {
      return empty[Math.floor(Math.random() * empty.length)];
    }

    if (this.difficulty === 'medium') {
      // Win if possible, block X if needed, otherwise random
      for (const player of ['O', 'X']) {
        for (const i of empty) {
          this.board[i] = player;
          const res = checkWinner(this.board);
          this.board[i] = null;
          if (res && res.winner === player) return i;
        }
      }
      return empty[Math.floor(Math.random() * empty.length)];
    }

    // Hard: Minimax
    let bestScore = -Infinity;
    let bestMove = empty[0];
    for (const i of empty) {
      this.board[i] = 'O';
      const score = minimax(this.board, 0, false);
      this.board[i] = null;
      if (score > bestScore) {
        bestScore = score;
        bestMove = i;
      }
    }
    return bestMove;
  }

  _render(result = null) {
    this.xStat.val.textContent = String(this.scores.X);
    this.dStat.val.textContent = String(this.scores.Draw);
    this.oStat.val.textContent = String(this.scores.O);

    if (result) {
      if (result.winner === 'draw') {
        this.statusEl.textContent = "It's a Draw!";
      } else if (this.mode === 'ai') {
        this.statusEl.textContent = result.winner === 'X' ? 'You Win!' : 'Computer Wins!';
      } else {
        this.statusEl.textContent = `Player ${result.winner} Wins!`;
      }
    } else {
      if (this.mode === 'ai') {
        this.statusEl.textContent = this.turn === 'X' ? 'Your Turn (X)' : 'Computer Thinking...';
      } else {
        this.statusEl.textContent = `Player ${this.turn}'s Turn`;
      }
    }

    for (let i = 0; i < 9; i++) {
      const btn = this.cellEls[i];
      const val = this.board[i];
      btn.className = 'ttt-cell';
      btn.textContent = val || '';
      btn.disabled = this.isFinished || val !== null;
      if (val === 'X') btn.classList.add('is-x');
      if (val === 'O') btn.classList.add('is-o');
      if (this.winLine.includes(i)) btn.classList.add('is-win');
    }
  }

  start() {}

  pause() {
    if (this.isPaused) return;
    this.isPaused = true;
    const card = document.createElement('div');
    card.className = 'game-overlay-card';
    const h = document.createElement('h2');
    h.className = 'game-overlay-title';
    h.textContent = 'Paused';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-block';
    btn.textContent = 'Resume';
    btn.addEventListener('click', () => this.resume());
    card.append(h, btn);
    this.overlay.replaceChildren(card);
    this.overlay.hidden = false;
  }

  resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.overlay.hidden = true;
    this.ctx.lifecycle.notifyResumed();
  }

  restart() {
    this.isPaused = false;
    this.overlay.hidden = true;
    this._resetRound();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    if (this.aiTimer) {
      this.ctx.timers.clearTimeout(this.aiTimer);
    }
  }
}

export default new TicTacToeGame();
