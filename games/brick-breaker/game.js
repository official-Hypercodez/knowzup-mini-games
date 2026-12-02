/**
 * Brick Breaker — Knowzup Mini-Game
 * Canvas paddle & ball physics, multi-hit & bonus bricks, 3 levels,
 * VFX particle bursts, screen shake, and rewarded extra life.
 */

const VIRTUAL_W = 360;
const VIRTUAL_H = 440;
const PADDLE_H = 14;
const BALL_R = 7;

const BRICK_COLORS = {
  1: '#4F7DF3', // Normal
  2: '#7C5CFA', // Reinforced (2 hits)
  3: '#F59E0B', // Armored (3 hits)
  9: '#22C55E'  // Bonus (extra points)
};

const LEVELS = [
  // Level 1
  [
    [1, 1, 1, 1, 1, 1, 1],
    [1, 2, 1, 9, 1, 2, 1],
    [1, 1, 2, 1, 2, 1, 1],
    [1, 1, 1, 1, 1, 1, 1]
  ],
  // Level 2
  [
    [2, 2, 1, 9, 1, 2, 2],
    [1, 3, 2, 2, 2, 3, 1],
    [2, 1, 2, 1, 2, 1, 2],
    [1, 1, 1, 9, 1, 1, 1],
    [1, 2, 1, 1, 1, 2, 1]
  ],
  // Level 3
  [
    [3, 2, 3, 9, 3, 2, 3],
    [2, 3, 2, 3, 2, 3, 2],
    [2, 2, 9, 2, 9, 2, 2],
    [1, 2, 2, 1, 2, 2, 1],
    [1, 1, 1, 2, 1, 1, 1]
  ]
];

class BrickBreakerGame {
  init(context) {
    this.ctx = context;
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.lives = 3;
    this.levelIdx = 0;
    this.extraLifeUsed = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWaitingAd = false;
    this.ballLaunched = false;

    this.paddle = { w: 78, x: (VIRTUAL_W - 78) / 2, y: VIRTUAL_H - 34, targetX: null };
    this.ball = { x: VIRTUAL_W / 2, y: VIRTUAL_H - 44, vx: 0, vy: 0, speed: 240 };
    this.bricks = [];
    this.keys = { left: false, right: false };

    this._buildUI();
    this._bindInput();
    this._resetGame();
    this._resizeCanvas();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'bb-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.scoreStat = this._createStat('Score', '0');
    this.levelStat = this._createStat('Level', '1');
    this.livesStat = this._createStat('Lives', '3');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreStat.wrap, this.levelStat.wrap, this.livesStat.wrap, this.bestStat.wrap);

    const wrap = document.createElement('div');
    wrap.className = 'bb-board-wrap';
    this.boardWrap = wrap;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'bb-canvas';
    this.canvas.setAttribute('aria-label', 'Brick Breaker game board');
    this.drawCtx = this.canvas.getContext('2d');
    wrap.appendChild(this.canvas);

    const hint = document.createElement('div');
    hint.className = 'bb-hint';
    hint.textContent = 'Drag or move pointer to steer • Tap to launch ball';

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, wrap, hint, this.overlay);
    this.ctx.root.replaceChildren(root);
  }

  _createStat(label, value) {
    const wrap = document.createElement('div');
    wrap.className = 'hud-stat';
    wrap.style.minWidth = '64px';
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
    const movePaddleToClientX = (clientX) => {
      if (this.isPaused || this.isGameOver || this.isWaitingAd) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const vx = ((clientX - rect.left) / rect.width) * VIRTUAL_W;
      this.paddle.x = Math.max(8, Math.min(VIRTUAL_W - this.paddle.w - 8, vx - this.paddle.w / 2));
      if (!this.ballLaunched) {
        this.ball.x = this.paddle.x + this.paddle.w / 2;
      }
    };

    this.ctx.input.on(this.canvas, 'pointerdown', (e) => {
      e.preventDefault();
      movePaddleToClientX(e.clientX);
      if (!this.ballLaunched && !this.isPaused && !this.isGameOver) {
        this._launchBall();
      }
    });

    this.ctx.input.on(this.canvas, 'pointermove', (e) => {
      if (e.buttons > 0 || e.pointerType === 'mouse') {
        movePaddleToClientX(e.clientX);
      }
    });

    this.ctx.input.on(window, 'keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
      if ((e.code === 'Space' || e.code === 'ArrowUp') && !this.ballLaunched && !this.isPaused && !this.isGameOver) {
        e.preventDefault();
        this._launchBall();
      }
    });

    this.ctx.input.on(window, 'keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
    });

    this.ctx.input.onResize(() => this._resizeCanvas());
  }

  _resizeCanvas() {
    const rect = this.boardWrap.getBoundingClientRect();
    const availW = Math.max(200, rect.width - 8);
    const availH = Math.max(240, rect.height - 8);
    const ratio = VIRTUAL_W / VIRTUAL_H;
    let cssW = availW;
    let cssH = cssW / ratio;
    if (cssH > availH) {
      cssH = availH;
      cssW = cssH * ratio;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = `${Math.floor(cssW)}px`;
    this.canvas.style.height = `${Math.floor(cssH)}px`;
    this.canvas.width = Math.floor(VIRTUAL_W * dpr);
    this.canvas.height = Math.floor(VIRTUAL_H * dpr);
    this.dpr = dpr;
  }

  _resetGame() {
    this.score = 0;
    this.lives = 3;
    this.levelIdx = 0;
    this.extraLifeUsed = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWaitingAd = false;
    this.overlay.hidden = true;
    this.ctx.vfx.reset();
    this._loadLevel(0);
    this._resetBallOnPaddle();
    this._updateHud();
  }

  _loadLevel(idx) {
    const layout = LEVELS[idx % LEVELS.length];
    const cols = layout[0].length;
    const padX = 14;
    const gap = 6;
    const brickW = (VIRTUAL_W - padX * 2 - gap * (cols - 1)) / cols;
    const brickH = 18;
    const startY = 44;

    this.bricks = [];
    for (let r = 0; r < layout.length; r++) {
      for (let c = 0; c < cols; c++) {
        const type = layout[r][c];
        if (!type) continue;
        const hp = type === 9 ? 1 : type;
        this.bricks.push({
          x: padX + c * (brickW + gap),
          y: startY + r * (brickH + gap),
          w: brickW,
          h: brickH,
          hp,
          maxHp: hp,
          isBonus: type === 9,
          color: BRICK_COLORS[type] || BRICK_COLORS[1]
        });
      }
    }
  }

  _resetBallOnPaddle() {
    this.ballLaunched = false;
    this.paddle.w = Math.max(58, 78 - this.levelIdx * 5);
    this.paddle.x = (VIRTUAL_W - this.paddle.w) / 2;
    this.ball.x = this.paddle.x + this.paddle.w / 2;
    this.ball.y = this.paddle.y - BALL_R - 1;
    this.ball.speed = 245 + this.levelIdx * 24;
    this.ball.vx = 0;
    this.ball.vy = 0;
  }

  _launchBall() {
    this.ballLaunched = true;
    const angle = -Math.PI / 2 + (Math.random() * 0.5 - 0.25);
    this.ball.vx = Math.cos(angle) * this.ball.speed;
    this.ball.vy = Math.sin(angle) * this.ball.speed;
    this.ctx.audio.play('start');
  }

  _updateHud() {
    this.scoreStat.val.textContent = String(this.score);
    this.levelStat.val.textContent = String(this.levelIdx + 1);
    this.livesStat.val.textContent = String(this.lives);
    this.bestStat.val.textContent = String(this.bestScore);
  }

  start() {
    this._render();
    this.ctx.loop.start((dt) => this._update(dt));
  }

  pause() {
    if (this.isPaused || this.isGameOver) return;
    this.isPaused = true;
    this._showOverlay({
      title: 'Paused',
      subtitle: `Level ${this.levelIdx + 1}  •  Score: ${this.score}`,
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
    this._resetGame();
    this._render();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    this.ctx.loop.stop();
  }

  _update(dt) {
    if (this.isPaused || this.isGameOver || this.isWaitingAd) return;

    this.ctx.vfx.update(dt);

    // Keyboard paddle steering
    const paddleSpeed = 340;
    if (this.keys.left) {
      this.paddle.x = Math.max(8, this.paddle.x - paddleSpeed * dt);
    }
    if (this.keys.right) {
      this.paddle.x = Math.min(VIRTUAL_W - this.paddle.w - 8, this.paddle.x + paddleSpeed * dt);
    }

    if (!this.ballLaunched) {
      this.ball.x = this.paddle.x + this.paddle.w / 2;
      this._render();
      return;
    }

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;

    // Wall collisions
    if (this.ball.x - BALL_R <= 0) {
      this.ball.x = BALL_R;
      this.ball.vx = Math.abs(this.ball.vx);
      this.ctx.audio.play('move');
    } else if (this.ball.x + BALL_R >= VIRTUAL_W) {
      this.ball.x = VIRTUAL_W - BALL_R;
      this.ball.vx = -Math.abs(this.ball.vx);
      this.ctx.audio.play('move');
    }

    if (this.ball.y - BALL_R <= 0) {
      this.ball.y = BALL_R;
      this.ball.vy = Math.abs(this.ball.vy);
      this.ctx.audio.play('move');
    }

    // Paddle collision
    if (
      this.ball.vy > 0 &&
      this.ball.y + BALL_R >= this.paddle.y &&
      this.ball.y - BALL_R <= this.paddle.y + PADDLE_H &&
      this.ball.x >= this.paddle.x - BALL_R &&
      this.ball.x <= this.paddle.x + this.paddle.w + BALL_R
    ) {
      const hitPos = (this.ball.x - (this.paddle.x + this.paddle.w / 2)) / (this.paddle.w / 2);
      const clamped = Math.max(-0.92, Math.min(0.92, hitPos));
      const angle = clamped * (Math.PI / 3);
      this.ball.vx = Math.sin(angle) * this.ball.speed;
      this.ball.vy = -Math.cos(angle) * this.ball.speed;
      this.ball.y = this.paddle.y - BALL_R - 0.5;
      this.ctx.audio.play('jump');
    }

    // Brick collisions
    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const b = this.bricks[i];
      if (
        this.ball.x + BALL_R > b.x &&
        this.ball.x - BALL_R < b.x + b.w &&
        this.ball.y + BALL_R > b.y &&
        this.ball.y - BALL_R < b.y + b.h
      ) {
        const overlapLeft = this.ball.x + BALL_R - b.x;
        const overlapRight = b.x + b.w - (this.ball.x - BALL_R);
        const overlapTop = this.ball.y + BALL_R - b.y;
        const overlapBottom = b.y + b.h - (this.ball.y - BALL_R);
        const minOverlapX = Math.min(overlapLeft, overlapRight);
        const minOverlapY = Math.min(overlapTop, overlapBottom);

        if (minOverlapX < minOverlapY) {
          this.ball.vx *= -1;
        } else {
          this.ball.vy *= -1;
        }

        b.hp -= 1;
        if (b.hp <= 0) {
          const pts = b.isBonus ? 50 : b.maxHp * 15;
          this.score += pts;
          this.bestScore = this.ctx.storage.setBestScore(this.score);
          this.ctx.audio.play(b.isBonus ? 'collectible' : 'score');
          this.ctx.vfx.burst(b.x + b.w / 2, b.y + b.h / 2, {
            count: 10,
            color: b.color,
            speed: 140
          });
          this.ctx.vfx.popup(b.x + b.w / 2, b.y + b.h / 2, `+${pts}`, {
            color: b.isBonus ? '#4ADE80' : '#F5F7FA'
          });
          this.bricks.splice(i, 1);
        } else {
          this.score += 5;
          this.ctx.audio.play('collision');
          this.ctx.vfx.burst(b.x + b.w / 2, b.y + b.h / 2, { count: 4, color: '#929BAC', speed: 80 });
        }
        this._updateHud();
        break;
      }
    }

    // Level cleared
    if (this.bricks.length === 0) {
      this.levelIdx += 1;
      this.ctx.audio.play('victory');
      this.ctx.vfx.popup(VIRTUAL_W / 2, VIRTUAL_H / 2, `LEVEL ${this.levelIdx + 1}!`, {
        color: '#22C55E',
        fontSize: 18
      });
      this._loadLevel(this.levelIdx);
      this._resetBallOnPaddle();
      this._updateHud();
    }

    // Ball fell below paddle
    if (this.ball.y - BALL_R > VIRTUAL_H) {
      this.lives -= 1;
      this.ctx.audio.play('collision');
      this.ctx.vfx.shake(6, 0.22);
      this._updateHud();

      if (this.lives <= 0) {
        this._handleGameOver();
      } else {
        this._resetBallOnPaddle();
      }
    }

    this._render();
  }

  _handleGameOver() {
    this.isGameOver = true;
    this.ctx.audio.play('gameOver');
    this.bestScore = this.ctx.storage.setBestScore(this.score);
    this.ctx.bridge.reportGameOver(this.score, { level: this.levelIdx + 1 });

    const actions = [];
    if (!this.extraLifeUsed && this.ctx.meta.supportsRewards) {
      actions.push({
        label: 'Watch ad for +1 Extra Life',
        className: 'btn btn-reward btn-block',
        onClick: (btn) => this._requestExtraLife(btn)
      });
    }
    actions.push({ label: 'Play Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() });
    actions.push({ label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() });

    this._showOverlay({
      title: 'Game Over',
      subtitle: `Score: ${this.score}  •  Best: ${this.bestScore}`,
      actions
    });
  }

  async _requestExtraLife(btn) {
    if (this.isWaitingAd || this.extraLifeUsed || this.ctx.bridge.hasPendingRewardRequest()) return;
    this.isWaitingAd = true;
    btn.disabled = true;
    btn.textContent = 'Requesting ad...';
    this.ctx.lifecycle.notifyPaused();

    const res = await this.ctx.bridge.requestRewardedAd('extra-life', {
      reason: 'game-over',
      score: this.score
    });
    this.isWaitingAd = false;

    if (res.status === 'rewarded') {
      this.extraLifeUsed = true;
      this.lives = 1;
      this.isGameOver = false;
      this.isPaused = false;
      this.overlay.hidden = true;
      this.ctx.audio.play('reward');
      this._resetBallOnPaddle();
      this._updateHud();
      this.ctx.lifecycle.notifyResumed();
      this.ctx.lifecycle.showToast('Extra life granted!', 'success');
      return;
    }

    if (res.status === 'not-rewarded') {
      btn.disabled = false;
      btn.textContent = 'Watch ad for +1 Extra Life';
      this.ctx.lifecycle.showToast('Ad closed early. No extra life granted.', 'warning');
    } else {
      btn.disabled = true;
      btn.textContent = 'Rewarded ad unavailable';
      this.ctx.lifecycle.showToast('Rewarded ads are only available in the mobile app.', 'warning');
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
        a.onClick(b);
      });
      list.appendChild(b);
    });
    card.append(h, p, list);
    this.overlay.replaceChildren(card);
    this.overlay.hidden = false;
  }

  _render() {
    const ctx = this.drawCtx;
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr || 1, this.dpr || 1);
    this.ctx.vfx.applyShake(ctx);

    ctx.fillStyle = '#10141D';
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Bricks
    for (const b of this.bricks) {
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.45 + 0.55 * (b.hp / b.maxHp);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      } else {
        ctx.rect(b.x, b.y, b.w, b.h);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Paddle
    ctx.fillStyle = '#4F7DF3';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(this.paddle.x, this.paddle.y, this.paddle.w, PADDLE_H, 7);
    } else {
      ctx.rect(this.paddle.x, this.paddle.y, this.paddle.w, PADDLE_H);
    }
    ctx.fill();

    // Ball
    ctx.fillStyle = '#F5F7FA';
    ctx.beginPath();
    ctx.arc(this.ball.x, this.ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();

    this.ctx.vfx.render(ctx);
    ctx.restore();
    ctx.restore();
  }
}

export default new BrickBreakerGame();
