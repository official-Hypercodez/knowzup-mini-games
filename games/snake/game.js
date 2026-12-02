/**
 * Snake — Knowzup Mini-Game
 * Responsive Canvas rendering, swipe + D-pad + keyboard controls,
 * increasing speed, and rewarded extra-life via React Native WebView bridge.
 */

const GRID_SIZE = 18;
const BASE_STEP_MS = 165;
const MIN_STEP_MS = 72;

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

function isOpposite(a, b) {
  return a.x + b.x === 0 && a.y + b.y === 0;
}

class SnakeGame {
  init(context) {
    this.ctx = context;
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.extraLifeUsed = false;
    this.isGameOver = false;
    this.isPaused = false;
    this.isWaitingAd = false;

    this.stepAccumulator = 0;
    this.stepIntervalMs = BASE_STEP_MS;
    this.snake = [];
    this.dir = DIRS.right;
    this.nextDirQueue = [];
    this.food = { x: 12, y: 9 };
    this.cssSize = 300;

    this._buildUI();
    this._bindInput();
    this._resetState();
    this._resizeCanvas();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'snake-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';

    this.scoreEl = this._createStat('Score', '0');
    this.speedEl = this._createStat('Speed', '1x');
    this.bestEl = this._createStat('Best', String(this.bestScore));

    hud.append(this.scoreEl.wrap, this.speedEl.wrap, this.bestEl.wrap);

    const boardWrap = document.createElement('div');
    boardWrap.className = 'snake-board-wrap';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'snake-canvas';
    this.canvas.setAttribute('aria-label', 'Snake game board');
    this.drawCtx = this.canvas.getContext('2d');
    boardWrap.appendChild(this.canvas);

    // Ergonomic touch D-pad
    const dpad = document.createElement('div');
    dpad.className = 'snake-dpad';
    dpad.setAttribute('aria-label', 'Directional controls');

    const padButtons = [
      { dir: 'up', label: '▲', cls: 'snake-pad-up', aria: 'Move Up' },
      { dir: 'left', label: '◀', cls: 'snake-pad-left', aria: 'Move Left' },
      { dir: 'down', label: '▼', cls: 'snake-pad-down', aria: 'Move Down' },
      { dir: 'right', label: '▶', cls: 'snake-pad-right', aria: 'Move Right' }
    ];

    padButtons.forEach((btnInfo) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `snake-pad-btn ${btnInfo.cls}`;
      btn.textContent = btnInfo.label;
      btn.setAttribute('aria-label', btnInfo.aria);
      this.ctx.input.on(btn, 'pointerdown', (e) => {
        e.preventDefault();
        this._queueDirection(btnInfo.dir);
      });
      dpad.appendChild(btn);
    });

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, boardWrap, dpad, this.overlay);
    this.ctx.root.replaceChildren(root);
    this.boardWrap = boardWrap;
  }

  _createStat(label, initialValue) {
    const wrap = document.createElement('div');
    wrap.className = 'hud-stat';
    const lbl = document.createElement('span');
    lbl.className = 'hud-stat-label';
    lbl.textContent = label;
    const val = document.createElement('span');
    val.className = 'hud-stat-value';
    val.textContent = initialValue;
    wrap.append(lbl, val);
    return { wrap, val };
  }

  _bindInput() {
    this.ctx.input.onSwipe(this.canvas, (dirName) => {
      this._queueDirection(dirName);
    }, 20);

    this.ctx.input.on(window, 'keydown', (e) => {
      const keyMap = {
        ArrowUp: 'up',
        KeyW: 'up',
        ArrowDown: 'down',
        KeyS: 'down',
        ArrowLeft: 'left',
        KeyA: 'left',
        ArrowRight: 'right',
        KeyD: 'right'
      };
      if (keyMap[e.code]) {
        e.preventDefault();
        this._queueDirection(keyMap[e.code]);
      }
    });

    this.ctx.input.onResize(() => {
      this._resizeCanvas();
      this._render();
    });
  }

  _resizeCanvas() {
    this.cssSize = this.ctx.canvas.fitSquare(this.canvas, this.boardWrap, 6, 420);
  }

  _resetState() {
    const mid = Math.floor(GRID_SIZE / 2);
    this.snake = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid }
    ];
    this.dir = DIRS.right;
    this.nextDirQueue = [];
    this.score = 0;
    this.extraLifeUsed = false;
    this.isGameOver = false;
    this.isPaused = false;
    this.isWaitingAd = false;
    this.stepAccumulator = 0;
    this.stepIntervalMs = BASE_STEP_MS;
    this._spawnFood();
    this._updateHud();
    this.overlay.hidden = true;
  }

  _spawnFood() {
    const occupied = new Set(this.snake.map((s) => `${s.x},${s.y}`));
    const freeCells = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (!occupied.has(`${x},${y}`)) {
          freeCells.push({ x, y });
        }
      }
    }
    if (freeCells.length === 0) {
      this._handleGameOver(true);
      return;
    }
    this.food = freeCells[Math.floor(Math.random() * freeCells.length)];
  }

  _queueDirection(dirName) {
    if (this.isGameOver || this.isPaused || this.isWaitingAd) return;
    const candidate = DIRS[dirName];
    if (!candidate) return;

    const lastPlanned = this.nextDirQueue.length > 0
      ? this.nextDirQueue[this.nextDirQueue.length - 1]
      : this.dir;

    if (candidate === lastPlanned || isOpposite(candidate, lastPlanned)) return;
    if (this.nextDirQueue.length < 2) {
      this.nextDirQueue.push(candidate);
    }
  }

  _updateHud() {
    this.scoreEl.val.textContent = String(this.score);
    const speedMultiplier = (BASE_STEP_MS / this.stepIntervalMs).toFixed(1);
    this.speedEl.val.textContent = `${speedMultiplier}x`;
    this.bestEl.val.textContent = String(this.bestScore);
  }

  start() {
    this._render();
    this.ctx.loop.start((dt) => this._update(dt));
  }

  pause() {
    if (this.isGameOver || this.isPaused) return;
    this.isPaused = true;
    this._showOverlay({
      title: 'Paused',
      subtitle: 'Take a breather and resume whenever you are ready.',
      actions: [
        { label: 'Resume', className: 'btn btn-primary btn-block', onClick: () => this.resume() },
        { label: 'Restart', className: 'btn btn-secondary btn-block', onClick: () => this.restart() }
      ]
    });
  }

  resume() {
    if (!this.isPaused || this.isGameOver || this.isWaitingAd) return;
    this.isPaused = false;
    this.overlay.hidden = true;
    this.ctx.lifecycle.notifyResumed();
  }

  restart() {
    this._resetState();
    this._render();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    this.ctx.loop.stop();
  }

  _update(dt) {
    if (this.isPaused || this.isGameOver || this.isWaitingAd) return;

    this.stepAccumulator += dt * 1000;
    if (this.stepAccumulator < this.stepIntervalMs) return;
    this.stepAccumulator -= this.stepIntervalMs;

    if (this.nextDirQueue.length > 0) {
      this.dir = this.nextDirQueue.shift();
    }

    const head = this.snake[0];
    const nextHead = {
      x: head.x + this.dir.x,
      y: head.y + this.dir.y
    };

    // Wall collision
    if (
      nextHead.x < 0 ||
      nextHead.x >= GRID_SIZE ||
      nextHead.y < 0 ||
      nextHead.y >= GRID_SIZE
    ) {
      this._handleGameOver(false);
      return;
    }

    const willEat = nextHead.x === this.food.x && nextHead.y === this.food.y;
    const bodyToCheck = willEat ? this.snake : this.snake.slice(0, -1);

    // Self collision
    if (bodyToCheck.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)) {
      this._handleGameOver(false);
      return;
    }

    this.snake.unshift(nextHead);

    if (willEat) {
      this.score += 10;
      this.ctx.audio.play('score');
      this.bestScore = this.ctx.storage.setBestScore(this.score);
      // Gradually increase difficulty
      this.stepIntervalMs = Math.max(MIN_STEP_MS, BASE_STEP_MS - Math.floor(this.score / 20) * 6);
      this._spawnFood();
      this._updateHud();
      this.ctx.bridge.reportProgress({ score: this.score });
    } else {
      this.snake.pop();
    }

    this._render();
  }

  _handleGameOver(won) {
    this.isGameOver = true;
    this.ctx.audio.play(won ? 'win' : 'gameover');
    this.bestScore = this.ctx.storage.setBestScore(this.score);
    this._updateHud();
    this.ctx.bridge.reportGameOver(this.score, { won });
    this._render();

    const actions = [];
    if (!won && !this.extraLifeUsed && this.ctx.meta.supportsRewards) {
      actions.push({
        label: 'Watch ad for one extra life',
        className: 'btn btn-reward btn-block',
        onClick: (btn) => this._requestExtraLife(btn)
      });
    }
    actions.push({
      label: 'Play Again',
      className: 'btn btn-primary btn-block',
      onClick: () => this.restart()
    });
    actions.push({
      label: 'Exit to Store',
      className: 'btn btn-secondary btn-block',
      onClick: () => this.ctx.lifecycle.exitGame()
    });

    this._showOverlay({
      title: won ? 'Board Cleared!' : 'Game Over',
      subtitle: `Score: ${this.score}  •  Best: ${this.bestScore}`,
      actions
    });
  }

  async _requestExtraLife(buttonEl) {
    if (this.isWaitingAd || this.extraLifeUsed || this.ctx.bridge.hasPendingRewardRequest()) {
      return;
    }

    this.isWaitingAd = true;
    buttonEl.disabled = true;
    buttonEl.textContent = 'Requesting ad...';
    this.ctx.lifecycle.notifyPaused();

    const result = await this.ctx.bridge.requestRewardedAd('extra-life', {
      reason: 'game-over',
      score: this.score
    });

    this.isWaitingAd = false;

    if (result.status === 'rewarded') {
      this.extraLifeUsed = true;
      this._grantExtraLife();
      this.ctx.lifecycle.showToast('Extra life granted! Keep going!', 'success');
      return;
    }

    if (result.status === 'not-rewarded') {
      buttonEl.disabled = false;
      buttonEl.textContent = 'Watch ad for one extra life';
      this.ctx.lifecycle.showToast('Ad closed before completion. No extra life granted.', 'warning');
      return;
    }

    // Unavailable in browser or ad failed to load
    buttonEl.disabled = true;
    buttonEl.textContent = 'Rewarded ad unavailable';
    this.ctx.lifecycle.showToast('Rewarded ads are only available in the mobile app.', 'warning');
  }

  _grantExtraLife() {
    this.isGameOver = false;
    this.isPaused = false;
    this.overlay.hidden = true;

    // Safely reposition snake head near center if it hit a wall or itself, keeping length & score
    const mid = Math.floor(GRID_SIZE / 2);
    const length = Math.max(3, this.snake.length);
    const revived = [];
    for (let i = 0; i < length; i++) {
      revived.push({
        x: Math.max(0, mid - i),
        y: mid
      });
    }
    this.snake = revived;
    this.dir = DIRS.right;
    this.nextDirQueue = [];
    this.stepAccumulator = 0;
    this._spawnFood();
    this.ctx.lifecycle.notifyResumed();
    this._render();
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
        act.onClick(btn);
      });
      btnList.appendChild(btn);
    });

    card.append(h, p, btnList);
    this.overlay.replaceChildren(card);
    this.overlay.hidden = false;
  }

  _render() {
    const ctx = this.drawCtx;
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const cell = w / GRID_SIZE;

    // Background
    ctx.fillStyle = '#10141D';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = Math.max(1, w / 360);
    ctx.beginPath();
    for (let i = 1; i < GRID_SIZE; i++) {
      const pos = Math.round(i * cell) + 0.5;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, h);
      ctx.moveTo(0, pos);
      ctx.lineTo(w, pos);
    }
    ctx.stroke();

    // Food
    const fx = (this.food.x + 0.5) * cell;
    const fy = (this.food.y + 0.5) * cell;
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(fx, fy, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();

    // Snake segments
    for (let i = this.snake.length - 1; i >= 0; i--) {
      const seg = this.snake[i];
      const pad = cell * 0.1;
      const rx = seg.x * cell + pad;
      const ry = seg.y * cell + pad;
      const rw = cell - pad * 2;
      const rh = cell - pad * 2;

      ctx.fillStyle = i === 0 ? '#4ADE80' : '#22C55E';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(rx, ry, rw, rh, cell * 0.24);
      } else {
        ctx.rect(rx, ry, rw, rh);
      }
      ctx.fill();
    }
  }
}

export default new SnakeGame();
