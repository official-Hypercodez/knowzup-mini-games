/**
 * Checkers — Knowzup Mini-Game
 * 8x8 Checkers with mandatory captures, multi-jumps, king promotion,
 * PvP & PvAI (Minimax with alpha-beta pruning).
 */

const SIZE = 8;
// Piece values: 'r'/'R' = Red (Player 1, moves up), 'b'/'B' = Blue (Player 2 / AI, moves down)
function ownerOf(p) {
  if (!p) return null;
  return p.toLowerCase() === 'r' ? 'r' : 'b';
}
function isKing(p) {
  return p === 'R' || p === 'B';
}

function getMoveDirs(piece) {
  if (isKing(piece)) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  return ownerOf(piece) === 'r' ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
}

function cloneBoard(b) {
  return b.map((row) => [...row]);
}

function getPieceCaptures(board, r, c, piece) {
  const me = ownerOf(piece);
  const dirs = getMoveDirs(piece);
  const results = [];

  for (const [dr, dc] of dirs) {
    const mr = r + dr;
    const mc = c + dc;
    const lr = r + dr * 2;
    const lc = c + dc * 2;
    if (lr < 0 || lr >= SIZE || lc < 0 || lc >= SIZE) continue;
    const mid = board[mr][mc];
    if (mid && ownerOf(mid) !== me && !board[lr][lc]) {
      const nextB = cloneBoard(board);
      nextB[r][c] = null;
      nextB[mr][mc] = null;
      let promoted = piece;
      if (me === 'r' && lr === 0) promoted = 'R';
      if (me === 'b' && lr === SIZE - 1) promoted = 'B';
      nextB[lr][lc] = promoted;

      // Multi-jump check (stop chain if just promoted, or continue if already king/same)
      const subJumps = promoted === piece ? getPieceCaptures(nextB, lr, lc, promoted) : [];
      if (subJumps.length > 0) {
        for (const sub of subJumps) {
          results.push({
            from: [r, c],
            to: sub.to,
            steps: [[lr, lc], ...sub.steps],
            captured: [[mr, mc], ...sub.captured],
            boardAfter: sub.boardAfter
          });
        }
      } else {
        results.push({
          from: [r, c],
          to: [lr, lc],
          steps: [[lr, lc]],
          captured: [[mr, mc]],
          boardAfter: nextB
        });
      }
    }
  }
  return results;
}

function getLegalMoves(board, player) {
  const captures = [];
  const simples = [];

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const p = board[r][c];
      if (!p || ownerOf(p) !== player) continue;

      const pieceCaps = getPieceCaptures(board, r, c, p);
      if (pieceCaps.length > 0) {
        captures.push(...pieceCaps);
        continue;
      }

      if (captures.length === 0) {
        for (const [dr, dc] of getMoveDirs(p)) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && !board[nr][nc]) {
            const nextB = cloneBoard(board);
            nextB[r][c] = null;
            let promoted = p;
            if (player === 'r' && nr === 0) promoted = 'R';
            if (player === 'b' && nr === SIZE - 1) promoted = 'B';
            nextB[nr][nc] = promoted;
            simples.push({
              from: [r, c],
              to: [nr, nc],
              steps: [[nr, nc]],
              captured: [],
              boardAfter: nextB
            });
          }
        }
      }
    }
  }

  return captures.length > 0 ? captures : simples;
}

function evaluateBoard(board) {
  let score = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = isKing(p) ? 18 : 10;
      score += ownerOf(p) === 'b' ? val : -val;
    }
  }
  return score;
}

function minimax(board, depth, alpha, beta, maximizing) {
  const player = maximizing ? 'b' : 'r';
  const moves = getLegalMoves(board, player);
  if (depth === 0 || moves.length === 0) {
    if (moves.length === 0) {
      return maximizing ? -1000 : 1000;
    }
    return evaluateBoard(board);
  }

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const val = minimax(m.boardAfter, depth - 1, alpha, beta, false);
      best = Math.max(best, val);
      alpha = Math.max(alpha, val);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const val = minimax(m.boardAfter, depth - 1, alpha, beta, true);
      best = Math.min(best, val);
      beta = Math.min(beta, val);
      if (beta <= alpha) break;
    }
    return best;
  }
}

class CheckersGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.mode = saved.mode || 'ai';
    this.difficulty = saved.difficulty || 'medium';
    this.scores = { r: 0, b: 0 };
    this.isPaused = false;
    this.isFinished = false;
    this.aiTimer = null;

    this._buildUI();
    this._resetGame();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'ck-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.redStat = this._createStat('Red (You)', '0');
    this.blueStat = this._createStat('Blue (AI)', '0');
    hud.append(this.redStat.wrap, this.blueStat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'ck-toolbar';

    this.modeSelect = document.createElement('select');
    this.modeSelect.className = 'ck-select';
    this.modeSelect.setAttribute('aria-label', 'Checkers mode');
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
    this.diffSelect.className = 'ck-select';
    this.diffSelect.setAttribute('aria-label', 'AI difficulty');
    [
      { value: 'easy', label: 'Easy AI' },
      { value: 'medium', label: 'Medium AI' },
      { value: 'hard', label: 'Hard AI' }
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
      this._resetGame();
    });

    this.diffSelect.addEventListener('change', () => {
      this.difficulty = this.diffSelect.value;
      this.ctx.saveSettings({ mode: this.mode, difficulty: this.difficulty });
      this._resetGame();
    });

    toolbar.append(this.modeSelect, this.diffSelect);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'ck-status';

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'ck-board';
    this.boardEl.setAttribute('role', 'grid');
    this.boardEl.setAttribute('aria-label', 'Checkers board');

    this.sqEls = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ck-sq ${(r + c) % 2 === 1 ? 'is-dark' : 'is-light'}`;
        btn.setAttribute('aria-label', `Square ${r + 1},${c + 1}`);
        btn.addEventListener('click', () => this._handleSquareTap(r, c));
        this.boardEl.appendChild(btn);
        this.sqEls.push(btn);
      }
    }

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, toolbar, this.statusEl, this.boardEl, this.overlay);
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

  _resetGame() {
    if (this.aiTimer) {
      this.ctx.timers.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }

    this.board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if ((r + c) % 2 === 1) {
          if (r < 3) this.board[r][c] = 'b';
          else if (r > 4) this.board[r][c] = 'r';
        }
      }
    }

    this.turn = 'r';
    this.selected = null;
    this.isFinished = false;
    this.isPaused = false;
    this.overlay.hidden = true;
    this.diffSelect.hidden = this.mode !== 'ai';
    this.redStat.lbl.textContent = this.mode === 'ai' ? 'Red (You)' : 'Red';
    this.blueStat.lbl.textContent = this.mode === 'ai' ? 'Blue (AI)' : 'Blue';
    this.legalMoves = getLegalMoves(this.board, this.turn);
    this._render();
  }

  _handleSquareTap(r, c) {
    if (this.isPaused || this.isFinished) return;
    if (this.mode === 'ai' && this.turn === 'b') return;

    const piece = this.board[r][c];
    if (this.selected) {
      const matchingMove = this.legalMoves.find(
        (m) =>
          m.from[0] === this.selected[0] &&
          m.from[1] === this.selected[1] &&
          m.to[0] === r &&
          m.to[1] === c
      );
      if (matchingMove) {
        this._executeMove(matchingMove);
        return;
      }
    }

    if (piece && ownerOf(piece) === this.turn) {
      const hasMoves = this.legalMoves.some((m) => m.from[0] === r && m.from[1] === c);
      if (hasMoves) {
        this.selected = [r, c];
        this.ctx.audio.play('click');
        this._render();
      }
    } else {
      this.selected = null;
      this._render();
    }
  }

  _executeMove(move) {
    this.board = move.boardAfter;
    this.selected = null;
    this.ctx.audio.play(move.captured.length > 0 ? 'score' : 'move');

    this.turn = this.turn === 'r' ? 'b' : 'r';
    this.legalMoves = getLegalMoves(this.board, this.turn);

    if (this.legalMoves.length === 0) {
      const winner = this.turn === 'r' ? 'b' : 'r';
      this.isFinished = true;
      this.scores[winner] += 1;
      if (winner === 'r') this.ctx.storage.setBestScore(this.scores.r);
      this.ctx.audio.play(winner === 'r' ? 'victory' : 'gameOver');
      this.ctx.bridge.reportGameOver(this.scores.r, { winner });
      this._render();
      this._showOverlay({
        title: winner === 'r' ? 'Red Wins!' : 'Blue Wins!',
        subtitle: `Score — Red: ${this.scores.r}  •  Blue: ${this.scores.b}`,
        actions: [
          { label: 'Play Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() },
          { label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() }
        ]
      });
      return;
    }

    this._render();

    if (this.mode === 'ai' && this.turn === 'b') {
      this.aiTimer = this.ctx.timers.setTimeout(() => {
        this.aiTimer = null;
        if (this.isPaused || this.isFinished) return;
        const aiMove = this._pickAiMove();
        if (aiMove) this._executeMove(aiMove);
      }, 280);
    }
  }

  _pickAiMove() {
    const moves = this.legalMoves;
    if (moves.length === 0) return null;
    if (this.difficulty === 'easy') {
      return moves[Math.floor(Math.random() * moves.length)];
    }
    const depth = this.difficulty === 'hard' ? 4 : 2;
    let bestScore = -Infinity;
    let bestMove = moves[0];
    for (const m of moves) {
      const val = minimax(m.boardAfter, depth - 1, -Infinity, Infinity, false);
      if (val > bestScore) {
        bestScore = val;
        bestMove = m;
      }
    }
    return bestMove;
  }

  _render() {
    this.redStat.val.textContent = String(this.scores.r);
    this.blueStat.val.textContent = String(this.scores.b);

    if (!this.isFinished) {
      const mustCapture = this.legalMoves.some((m) => m.captured.length > 0);
      const turnText = this.mode === 'ai'
        ? (this.turn === 'r' ? 'Your Turn (Red)' : 'Computer Thinking...')
        : (this.turn === 'r' ? "Red's Turn" : "Blue's Turn");
      this.statusEl.textContent = mustCapture ? `${turnText} — Capture Required!` : turnText;
    }

    const targets = new Set();
    if (this.selected) {
      this.legalMoves
        .filter((m) => m.from[0] === this.selected[0] && m.from[1] === this.selected[1])
        .forEach((m) => targets.add(`${m.to[0]},${m.to[1]}`));
    }

    let idx = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const el = this.sqEls[idx++];
        el.classList.toggle('is-selected', Boolean(this.selected && this.selected[0] === r && this.selected[1] === c));
        el.classList.toggle('is-target', targets.has(`${r},${c}`));
        el.replaceChildren();

        const p = this.board[r][c];
        if (p) {
          const pieceEl = document.createElement('div');
          pieceEl.className = `ck-piece ${ownerOf(p) === 'r' ? 'is-red' : 'is-blue'}`;
          pieceEl.textContent = isKing(p) ? '♛' : '';
          el.appendChild(pieceEl);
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
      subtitle: 'Match paused.',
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
    if (this.aiTimer) {
      this.ctx.timers.clearTimeout(this.aiTimer);
    }
  }
}

export default new CheckersGame();
