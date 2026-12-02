/**
 * Endless Runner — Knowzup Mini-Game
 * Tap-to-jump (with double jump), procedural obstacles & collectible orbs,
 * increasing speed, runner animation, VFX, and optional rewarded revive.
 */

const VIRTUAL_W = 360;
const VIRTUAL_H = 380;
const GROUND_Y = 310;
const GRAVITY = 1350;
const JUMP_VEL = -510;

class EndlessRunnerGame {
  init(context) {
    this.ctx = context;
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.speed = 210;
    this.reviveUsed = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWaitingAd = false;

    this.runner = { x: 64, y: GROUND_Y - 34, w: 26, h: 34, vy: 0, jumpsLeft: 2, runPhase: 0 };
    this.obstacles = [];
    this.coins = [];
    this.spawnTimer = 0.8;
    this.groundOffset = 0;

    this._buildUI();
    this._bindInput();
    this._resetGame();
    this._resizeCanvas();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'er-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.scoreStat = this._createStat('Score', '0');
    this.speedStat = this._createStat('Speed', '1.0x');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreStat.wrap, this.speedStat.wrap, this.bestStat.wrap);

    const wrap = document.createElement('div');
    wrap.className = 'er-board-wrap';
    this.boardWrap = wrap;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'er-canvas';
    this.canvas.setAttribute('aria-label', 'Endless Runner game');
    this.drawCtx = this.canvas.getContext('2d');
    wrap.appendChild(this.canvas);

    const hint = document.createElement('div');
    hint.className = 'er-hint';
    hint.textContent = 'Tap anywhere or press Space to Jump (Double-Jump supported)';

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, wrap, hint, this.overlay);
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
    this.ctx.input.on(this.canvas, 'pointerdown', (e) => {
      e.preventDefault();
      this._jump();
    });

    this.ctx.input.on(window, 'keydown', (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this._jump();
      }
    });

    this.ctx.input.onResize(() => this._resizeCanvas());
  }

  _resizeCanvas() {
    const rect = this.boardWrap.getBoundingClientRect();
    const availW = Math.max(200, rect.width - 8);
    const availH = Math.max(220, rect.height - 8);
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
    this.speed = 215;
    this.reviveUsed = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWaitingAd = false;
    this.runner = { x: 64, y: GROUND_Y - 34, w: 26, h: 34, vy: 0, jumpsLeft: 2, runPhase: 0 };
    this.obstacles = [];
    this.coins = [];
    this.spawnTimer = 0.8;
    this.overlay.hidden = true;
    this.ctx.vfx.reset();
    this._updateHud();
  }

  _jump() {
    if (this.isPaused || this.isGameOver || this.isWaitingAd) return;
    if (this.runner.jumpsLeft <= 0) return;

    this.runner.vy = JUMP_VEL;
    this.runner.jumpsLeft -= 1;
    this.ctx.audio.play('jump');
    this.ctx.vfx.burst(this.runner.x + 12, this.runner.y + this.runner.h, {
      count: 6,
      color: '#60A5FA',
      speed: 90,
      size: 3,
      life: 0.25
    });
  }

  _spawnSegment() {
    const roll = Math.random();
    if (roll < 0.35) {
      // Low block + coin arc
      this.obstacles.push({ x: VIRTUAL_W + 20, y: GROUND_Y - 30, w: 24, h: 30, color: '#EF4444' });
      this.coins.push({ x: VIRTUAL_W + 32, y: GROUND_Y - 76, r: 9 });
    } else if (roll < 0.7) {
      // Tall barrier
      this.obstacles.push({ x: VIRTUAL_W + 20, y: GROUND_Y - 46, w: 22, h: 46, color: '#F59E0B' });
      this.coins.push({ x: VIRTUAL_W + 76, y: GROUND_Y - 30, r: 9 });
    } else {
      // Flying drone
      this.obstacles.push({ x: VIRTUAL_W + 20, y: GROUND_Y - 78, w: 28, h: 20, color: '#EC4899' });
      this.coins.push({ x: VIRTUAL_W + 34, y: GROUND_Y - 22, r: 9 });
    }
  }

  _updateHud() {
    this.scoreStat.val.textContent = String(Math.floor(this.score));
    this.speedStat.val.textContent = `${(this.speed / 215).toFixed(1)}x`;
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
      subtitle: `Score: ${Math.floor(this.score)}`,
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
    this.speed = Math.min(430, this.speed + 4.5 * dt);
    this.score += dt * 12;
    this.groundOffset = (this.groundOffset + this.speed * dt) % 28;
    this.runner.runPhase += dt * 14;

    const currentFloor = Math.floor(this.score);
    if (currentFloor > this.bestScore) {
      this.bestScore = this.ctx.storage.setBestScore(currentFloor);
    }

    // Gravity
    this.runner.vy += GRAVITY * dt;
    this.runner.y += this.runner.vy * dt;
    if (this.runner.y >= GROUND_Y - this.runner.h) {
      this.runner.y = GROUND_Y - this.runner.h;
      this.runner.vy = 0;
      this.runner.jumpsLeft = 2;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnSegment();
      this.spawnTimer = Math.max(0.75, 1.45 - (this.speed - 215) / 380);
    }

    // Collectibles
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.x -= this.speed * dt;
      if (c.x < -20) {
        this.coins.splice(i, 1);
        continue;
      }
      const rx = this.runner.x + this.runner.w / 2;
      const ry = this.runner.y + this.runner.h / 2;
      if (Math.hypot(c.x - rx, c.y - ry) < c.r + 16) {
        this.score += 25;
        this.bestScore = this.ctx.storage.setBestScore(Math.floor(this.score));
        this.ctx.audio.play('collectible');
        this.ctx.vfx.burst(c.x, c.y, { count: 8, color: '#FBBF24', speed: 110 });
        this.ctx.vfx.popup(c.x, c.y, '+25', { color: '#FBBF24' });
        this.coins.splice(i, 1);
      }
    }

    // Obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.x -= this.speed * dt;
      if (o.x + o.w < -20) {
        this.obstacles.splice(i, 1);
        continue;
      }
      if (
        this.runner.x + this.runner.w - 4 > o.x &&
        this.runner.x + 4 < o.x + o.w &&
        this.runner.y + this.runner.h - 3 > o.y &&
        this.runner.y + 3 < o.y + o.h
      ) {
        this._handleGameOver();
        return;
      }
    }

    this._updateHud();
    this._render();
  }

  _handleGameOver() {
    this.isGameOver = true;
    const finalScore = Math.floor(this.score);
    this.bestScore = this.ctx.storage.setBestScore(finalScore);
    this.ctx.audio.play('collision');
    this.ctx.audio.play('gameOver');
    this.ctx.vfx.shake(7, 0.22);
    this.ctx.vfx.burst(this.runner.x + 12, this.runner.y + 16, { count: 14, color: '#EF4444', speed: 160 });
    this._updateHud();
    this.ctx.bridge.reportGameOver(finalScore);
    this._render();

    const actions = [];
    if (!this.reviveUsed && this.ctx.meta.supportsRewards) {
      actions.push({
        label: 'Watch ad to Revive',
        className: 'btn btn-reward btn-block',
        onClick: (btn) => this._requestRevive(btn)
      });
    }
    actions.push({ label: 'Run Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() });
    actions.push({ label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() });

    this._showOverlay({
      title: 'Wiped Out',
      subtitle: `Score: ${finalScore}  •  Best: ${this.bestScore}`,
      actions
    });
  }

  async _requestRevive(btn) {
    if (this.isWaitingAd || this.reviveUsed || this.ctx.bridge.hasPendingRewardRequest()) return;
    this.isWaitingAd = true;
    btn.disabled = true;
    btn.textContent = 'Requesting ad...';
    this.ctx.lifecycle.notifyPaused();

    const res = await this.ctx.bridge.requestRewardedAd('revive', {
      reason: 'game-over',
      score: Math.floor(this.score)
    });
    this.isWaitingAd = false;

    if (res.status === 'rewarded') {
      this.reviveUsed = true;
      this.obstacles = [];
      this.isGameOver = false;
      this.isPaused = false;
      this.runner.y = GROUND_Y - this.runner.h;
      this.runner.vy = 0;
      this.runner.jumpsLeft = 2;
      this.overlay.hidden = true;
      this.ctx.audio.play('reward');
      this.ctx.lifecycle.notifyResumed();
      this.ctx.lifecycle.showToast('Revived! Keep running!', 'success');
      return;
    }

    if (res.status === 'not-rewarded') {
      btn.disabled = false;
      btn.textContent = 'Watch ad to Revive';
      this.ctx.lifecycle.showToast('Ad closed early. No revive granted.', 'warning');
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

    ctx.fillStyle = '#101522';
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Ground
    ctx.fillStyle = '#1D2330';
    ctx.fillRect(0, GROUND_Y, VIRTUAL_W, VIRTUAL_H - GROUND_Y);
    ctx.strokeStyle = 'rgba(79, 125, 243, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(VIRTUAL_W, GROUND_Y);
    ctx.stroke();

    // Ground track ticks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let x = -this.groundOffset; x < VIRTUAL_W; x += 28) {
      ctx.fillRect(x, GROUND_Y + 10, 12, 3);
    }

    // Coins
    for (const c of this.coins) {
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Obstacles
    for (const o of this.obstacles) {
      ctx.fillStyle = o.color;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(o.x, o.y, o.w, o.h, 5);
      } else {
        ctx.rect(o.x, o.y, o.w, o.h);
      }
      ctx.fill();
    }

    // Runner with stride bob
    const onGround = this.runner.y >= GROUND_Y - this.runner.h - 1;
    const bob = onGround ? Math.sin(this.runner.runPhase) * 2.5 : 0;
    ctx.fillStyle = '#4F7DF3';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(this.runner.x, this.runner.y + bob, this.runner.w, this.runner.h - bob, 7);
    } else {
      ctx.rect(this.runner.x, this.runner.y + bob, this.runner.w, this.runner.h - bob);
    }
    ctx.fill();

    // Visor
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(this.runner.x + 14, this.runner.y + 7 + bob, 9, 6);

    this.ctx.vfx.render(ctx);
    ctx.restore();
    ctx.restore();
  }
}

export default new EndlessRunnerGame();
