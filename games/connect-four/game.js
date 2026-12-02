/**
 * Connect Four — Knowzup Mini-Game
 * 7x6 grid, PvP & PvAI (Minimax with alpha-beta pruning),
 * disc-drop animation, win/draw detection, and score tracking.
 */

const ROWS = 6;
const COLS = 7;

function checkWin(board, player) {
  // Horizontal
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      if (board[r][c] === player && board[r][c + 1] === player && board[r][c + 2] === player && board[r][c + 3] === player) {
        return [[r, c], [r, c + 1], [r, c + 2], [r, c + 3]];
      }
    }
  }
  // Vertical
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c] === player && board[r + 1][c] === player && board[r + 2][c] === player && board[r + 3][c] === player) {
        return [[r, c], [r + 1, c], [r + 2, c], [r + 3, c]];
      }
    }
  }
  // Diagonal down-right
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      if (board[r][c] === player && board[r + 1][c + 1] === player && board[r + 2][c + 2] === player && board[r + 3][c + 3] === player) {
        return [[r, c], [r + 1, c + 1], [r + 2, c + 2], [r + 3, c + 3]];
      }
    }
  }
  // Diagonal up-right
  for (let r = 3; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      if (board[r][c] === player && board[r - 1][c + 1] === player && board[r - 2][c + 2] === player && board[r - 3][c + 3] === player) {
        return [[r, c], [r - 1, c + 1], [r - 2, c + 2], [r - 3, c + 3]];
      }
    }
  }
  return null;
}

function getDropRow(board, col) {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

function getValidCols(board) {
  const order = [3, 2, 4, 1, 5, 0, 6];
  return order.filter((c) => board[0][c] === 0);
}

function scoreWindow(win, aiPlayer) {
  const human = aiPlayer === 2 ? 1 : 2;
  let aiCount = 0;
  let huCount = 0;
  let empty = 0;
  for (const cell of win) {
    if (cell === aiPlayer) aiCount++;
    else if (cell === human) huCount++;
    else empty++;
  }
  if (aiCount === 4) return 1000;
  if (huCount === 4) return -1000;
  if (aiCount === 3 && empty === 1) return 12;
  if (aiCount === 2 && empty === 2) return 3;
  if (huCount === 3 && empty === 1) return -14;
  return 0;
}

function evaluatePosition(board, aiPlayer) {
  let score = 0;
  const centerCol = Math.floor(COLS / 2);
  for (let r = 0; r < ROWS; r++) {
    if (board[r][centerCol] === aiPlayer) score += 4;
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], aiPlayer);
    }
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c < COLS; c++) {
      score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], aiPlayer);
    }
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]], aiPlayer);
    }
  }
  for (let r = 3; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]], aiPlayer);
    }
  }
  return score;
}

function minimax(board, depth, alpha, beta, maximizing) {
  const valid = getValidCols(board);
  if (checkWin(board, 2)) return { col: -1, score: 10000 + depth };
  if (checkWin(board, 1)) return { col: -1, score: -10000 - depth };
  if (valid.length === 0) return { col: -1, score: 0 };
  if (depth === 0) return { col: -1, score: evaluatePosition(board, 2) };

  let bestCol = valid[0];
  if (maximizing) {
    let bestScore = -Infinity;
    for (const c of valid) {
      const r = getDropRow(board, c);
      board[r][c] = 2;
      const val = minimax(board, depth - 1, alpha, beta, false).score;
      board[r][c] = 0;
      if (val > bestScore) {
        bestScore = val;
        bestCol = c;
      }
      alpha = Math.max(alpha, val);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  } else {
    let bestScore = Infinity;
    for (const c of valid) {
      const r = getDropRow(board, c);
      board[r][c] = 1;
      const val = minimax(board, depth - 1, alpha, beta, true).score;
      board[r][c] = 0;
      if (val < bestScore) {
        bestScore = val;
        bestCol = c;
      }
      beta = Math.min(beta, val);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  }
}

class ConnectFourGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.mode = saved.mode || 'ai';
    this.difficulty = saved.difficulty || 'medium';
    this.scores = { 1: 0, 2: 0, draw: 0 };
    this.isPaused = false;
    this.isFinished = false;
    this.aiTimer = null;

    this._buildUI();
    this._resetRound();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'c4-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.p1Stat = this._createStat('Red (You)', '0');
    this.dStat = this._createStat('Draws', '0');
    this.p2Stat = this._createStat('Gold (AI)', '0');
    hud.append(this.p1Stat.wrap, this.dStat.wrap, this.p2Stat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'c4-toolbar';

    this.modeSelect = document.createElement('select');
    this.modeSelect.className = 'c4-select';
    this.modeSelect.setAttribute('aria-label', 'Connect Four mode');
    [
      { value: 'ai', label: 'Vs Computer' },
      { value: 'pvp', label: '2 Players' }
    ].forEach((o) => {
      const el = document.createElement('option');
      el.value = o.value;
      el.textContent = o.label;
      if (o.value === this.mode) el.selected = true;
      this.modeSelect.appendChild(el);
    });

    this.diffSelect = document.createElement('select');
    this.diffSelect.className = 'c4-select';
    this.diffSelect.setAttribute('aria-label', 'AI difficulty');
    [
      { value: 'easy', label: 'Easy AI' },
      { value: 'medium', label: 'Medium AI' },
      { value: 'hard', label: 'Hard AI (Alpha-Beta)' }
    ].forEach((o) => {
      const el = document.createElement('option');
      el.value = o.value;
      el.textContent = o.label;
      if (o.value === this.difficulty) el.selected = true;
      this.diffSelect.appendChild(el);
    });

    this.modeSelect.addEventListener('change', () => {
      this.mode = this.modeSelect.value;
      this.ctx.saveSettings({ mode: this.mode, difficulty: this.difficulty });
      this._resetRound();
    });

    this.diffSelect.addEventListener('change', () => {
      this.difficulty = this.diffSelect.value;
      this.ctx.saveSettings({ mode: this.mode, difficulty: this.difficulty });
      this._resetRound();
    });

    toolbar.append(this.modeSelect, this.diffSelect);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'c4-status';

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'c4-board';
    this.boardEl.setAttribute('role', 'grid');
    this.boardEl.setAttribute('aria-label', 'Connect Four board');

    this.cellEls = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'c4-cell';
        btn.setAttribute('aria-label', `Column ${c + 1}`);
        btn.addEventListener('click', () => this._handleColumnTap(c));
        this.boardEl.appendChild(btn);
        this.cellEls.push(btn);
      }
    }

    const newRoundBtn = document.createElement('button');
    newRoundBtn.type = 'button';
    newRoundBtn.className = 'btn btn-primary';
    newRoundBtn.textContent = 'New Round';
    newRoundBtn.addEventListener('click', () => {
      this.ctx.audio.play('click');
      this._resetRound();
    });

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, toolbar, this.statusEl, this.boardEl, newRoundBtn, this.overlay);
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
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    this.turn = 1;
    this.isFinished = false;
    this.isPaused = false;
    this.winCoords = [];
    this.overlay.hidden = true;
    this.diffSelect.hidden = this.mode !== 'ai';
    this.p1Stat.lbl.textContent = this.mode === 'ai' ? 'Red (You)' : 'Red (P1)';
    this.p2Stat.lbl.textContent = this.mode === 'ai' ? 'Gold (AI)' : 'Gold (P2)';
    this._render();
  }

  _handleColumnTap(col) {
    if (this.isPaused || this.isFinished) return;
    if (this.mode === 'ai' && this.turn === 2) return;
    this._dropInColumn(col);
  }

  _dropInColumn(col) {
    const row = getDropRow(this.board, col);
    if (row === -1) return;

    this.board[row][col] = this.turn;
    this.ctx.audio.play('move');

    const win = checkWin(this.board, this.turn);
    if (win) {
      this.isFinished = true;
      this.winCoords = win;
      this.scores[this.turn] += 1;
      if (this.turn === 1) this.ctx.storage.setBestScore(this.scores[1]);
      this.ctx.audio.play(this.turn === 1 ? 'victory' : 'gameOver');
      this.ctx.bridge.reportGameOver(this.scores[1], { winner: this.turn });
      this._render();
      return;
    }

    if (getValidCols(this.board).length === 0) {
      this.isFinished = true;
      this.scores.draw += 1;
      this.ctx.audio.play('click');
      this.ctx.bridge.reportGameOver(this.scores[1], { winner: 'draw' });
      this._render();
      return;
    }

    this.turn = this.turn === 1 ? 2 : 1;
    this._render();

    if (this.mode === 'ai' && this.turn === 2) {
      this.aiTimer = this.ctx.timers.setTimeout(() => {
        this.aiTimer = null;
        if (this.isPaused || this.isFinished) return;
        const aiCol = this._chooseAiColumn();
        if (aiCol !== -1) this._dropInColumn(aiCol);
      }, 260);
    }
  }

  _chooseAiColumn() {
    const valid = getValidCols(this.board);
    if (valid.length === 0) return -1;
    if (this.difficulty === 'easy') {
      return valid[Math.floor(Math.random() * valid.length)];
    }
    const depth = this.difficulty === 'hard' ? 5 : 2;
    return minimax(this.board, depth, -Infinity, Infinity, true).col;
  }

  _render() {
    this.p1Stat.val.textContent = String(this.scores[1]);
    this.dStat.val.textContent = String(this.scores.draw);
    this.p2Stat.val.textContent = String(this.scores[2]);

    if (this.isFinished) {
      if (this.winCoords.length > 0) {
        const winner = this.board[this.winCoords[0][0]][this.winCoords[0][1]];
        this.statusEl.textContent = this.mode === 'ai'
          ? (winner === 1 ? 'You Win!' : 'Computer Wins!')
          : (winner === 1 ? 'Red Wins!' : 'Gold Wins!');
      } else {
        this.statusEl.textContent = "It's a Draw!";
      }
    } else {
      this.statusEl.textContent = this.mode === 'ai'
        ? (this.turn === 1 ? 'Your Turn (Red)' : 'Computer Thinking...')
        : (this.turn === 1 ? "Red's Turn" : "Gold's Turn");
    }

    const winSet = new Set(this.winCoords.map(([r, c]) => `${r},${c}`));
    let idx = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const el = this.cellEls[idx++];
        const v = this.board[r][c];
        el.className = 'c4-cell';
        if (v === 1) el.classList.add('is-p1');
        if (v === 2) el.classList.add('is-p2');
        if (winSet.has(`${r},${c}`)) el.classList.add('is-win');
      }
    }
  }

  start() {}

  pause() {
    if (this.isPaused || this.isFinished) return;
    this.isPaused = true;
    const card = document.createElement('div');
    card.className = 'game-overlay-card';
    const h = document.createElement('h2');
    h.className = 'game-overlay-title';
    h.textContent = 'Paused';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-primary btn-block';
    b.textContent = 'Resume';
    b.addEventListener('click', () => this.resume());
    card.append(h, b);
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
    this._resetRound();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    if (this.aiTimer) {
      this.ctx.timers.clearTimeout(this.aiTimer);
    }
  }
}

export default new ConnectFourGame();
