/**
 * Memory Match — Knowzup Mini-Game
 * Card matching with 3 difficulty levels, move counter, timer, and score tracking.
 */

const SYMBOLS = [
  { icon: '★', name: 'Star' },
  { icon: '◆', name: 'Diamond' },
  { icon: '▲', name: 'Triangle' },
  { icon: '●', name: 'Circle' },
  { icon: '☀', name: 'Sun' },
  { icon: '☾', name: 'Moon' },
  { icon: '⚡', name: 'Bolt' },
  { icon: '❄', name: 'Snow' },
  { icon: '♫', name: 'Music' },
  { icon: '♣', name: 'Club' }
];

const DIFFICULTIES = {
  easy: { label: '4×3', pairs: 6 },
  medium: { label: '4×4', pairs: 8 },
  hard: { label: '4×5', pairs: 10 }
};

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

class MemoryMatchGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.difficulty = DIFFICULTIES[saved.difficulty] ? saved.difficulty : 'medium';
    this.bestScore = context.storage.getBestScore();
    this.cards = [];
    this.flippedIndices = [];
    this.matchedCount = 0;
    this.moves = 0;
    this.elapsedSec = 0;
    this.score = 0;
    this.isLocked = false;
    this.isPaused = false;
    this.isWon = false;
    this.timerInterval = null;
    this.flipBackTimer = null;

    this._buildUI();
    this._startNewGame();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'mm-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.movesStat = this._createStat('Moves', '0');
    this.timeStat = this._createStat('Time', '00:00');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.movesStat.wrap, this.timeStat.wrap, this.bestStat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'mm-toolbar';
    this.diffButtons = {};

    Object.entries(DIFFICULTIES).forEach(([key, cfg]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mm-diff-btn';
      btn.textContent = `${key[0].toUpperCase() + key.slice(1)} (${cfg.label})`;
      btn.addEventListener('click', () => {
        this.ctx.audio.play('click');
        this.difficulty = key;
        this.ctx.saveSettings({ difficulty: key });
        this._startNewGame();
      });
      toolbar.appendChild(btn);
      this.diffButtons[key] = btn;
    });

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'mm-grid';
    this.gridEl.setAttribute('aria-label', 'Memory match card grid');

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

  _startNewGame() {
    this._clearTimers();
    const { pairs } = DIFFICULTIES[this.difficulty];
    const chosen = SYMBOLS.slice(0, pairs);
    const deck = shuffle([...chosen, ...chosen]).map((sym, idx) => ({
      id: idx,
      symbol: sym.icon,
      name: sym.name,
      flipped: false,
      matched: false
    }));

    this.cards = deck;
    this.flippedIndices = [];
    this.matchedCount = 0;
    this.moves = 0;
    this.elapsedSec = 0;
    this.score = 0;
    this.isLocked = false;
    this.isPaused = false;
    this.isWon = false;
    this.overlay.hidden = true;

    Object.entries(this.diffButtons).forEach(([key, btn]) => {
      btn.classList.toggle('is-active', key === this.difficulty);
    });

    this._renderGrid();
    this._updateHud();

    this.timerInterval = this.ctx.timers.setInterval(() => {
      if (!this.isPaused && !this.isWon) {
        this.elapsedSec += 1;
        this.timeStat.val.textContent = formatTime(this.elapsedSec);
      }
    }, 1000);
  }

  _clearTimers() {
    if (this.timerInterval) {
      this.ctx.timers.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.flipBackTimer) {
      this.ctx.timers.clearTimeout(this.flipBackTimer);
      this.flipBackTimer = null;
    }
  }

  _renderGrid() {
    const frag = document.createDocumentFragment();
    this.cardEls = [];

    this.cards.forEach((card, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mm-card';
      btn.setAttribute('aria-label', `Card ${idx + 1}, face down`);

      const inner = document.createElement('div');
      inner.className = 'mm-card-inner';

      const back = document.createElement('div');
      back.className = 'mm-face mm-face-back';
      back.textContent = '?';

      const front = document.createElement('div');
      front.className = 'mm-face mm-face-front';
      front.textContent = card.symbol;

      inner.append(back, front);
      btn.appendChild(inner);
      btn.addEventListener('click', () => this._handleCardClick(idx));

      frag.appendChild(btn);
      this.cardEls.push(btn);
    });

    this.gridEl.replaceChildren(frag);
  }

  _handleCardClick(idx) {
    if (this.isPaused || this.isLocked || this.isWon) return;
    const card = this.cards[idx];
    if (!card || card.flipped || card.matched) return;

    card.flipped = true;
    const el = this.cardEls[idx];
    el.classList.add('is-flipped');
    el.setAttribute('aria-label', `${card.name} card`);
    this.ctx.audio.play('move');

    this.flippedIndices.push(idx);
    if (this.flippedIndices.length < 2) return;

    this.moves += 1;
    this._updateHud();

    const [firstIdx, secondIdx] = this.flippedIndices;
    const first = this.cards[firstIdx];
    const second = this.cards[secondIdx];

    if (first.symbol === second.symbol) {
      first.matched = true;
      second.matched = true;
      this.cardEls[firstIdx].classList.add('is-matched');
      this.cardEls[secondIdx].classList.add('is-matched');
      this.flippedIndices = [];
      this.matchedCount += 1;
      this.ctx.audio.play('match');

      if (this.matchedCount === DIFFICULTIES[this.difficulty].pairs) {
        this._handleWin();
      }
    } else {
      this.isLocked = true;
      this.flipBackTimer = this.ctx.timers.setTimeout(() => {
        first.flipped = false;
        second.flipped = false;
        this.cardEls[firstIdx].classList.remove('is-flipped');
        this.cardEls[secondIdx].classList.remove('is-flipped');
        this.cardEls[firstIdx].setAttribute('aria-label', `Card ${firstIdx + 1}, face down`);
        this.cardEls[secondIdx].setAttribute('aria-label', `Card ${secondIdx + 1}, face down`);
        this.flippedIndices = [];
        this.isLocked = false;
        this.flipBackTimer = null;
      }, 650);
    }
  }

  _handleWin() {
    this.isWon = true;
    this._clearTimers();
    const pairs = DIFFICULTIES[this.difficulty].pairs;
    const base = pairs * 120;
    const penalty = this.moves * 10 + this.elapsedSec * 2;
    this.score = Math.max(100, base - penalty);
    this.bestScore = this.ctx.storage.setBestScore(this.score);
    this._updateHud();
    this.ctx.audio.play('win');
    this.ctx.bridge.reportGameOver(this.score, {
      moves: this.moves,
      elapsedSec: this.elapsedSec,
      difficulty: this.difficulty
    });

    this._showOverlay({
      title: 'All Pairs Matched!',
      subtitle: `Score: ${this.score}  •  Moves: ${this.moves}  •  Time: ${formatTime(this.elapsedSec)}`,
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
    this._startNewGame();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    this._clearTimers();
  }
}

export default new MemoryMatchGame();
