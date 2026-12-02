/**
 * Flappy Flight — Knowzup Mini-Game
 * Original side-scrolling glider obstacle avoidance with parallax stars,
 * procedural gates, VFX particles, screen shake, and jump/score/collision SFX.
 */

const VIRTUAL_W = 340;
const VIRTUAL_H = 460;
const GRAVITY = 880;
const FLAP_VEL = -310;
const PIPE_W = 50;

class FlappyFlightGame {
  init(context) {
    this.ctx = context;
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.isPaused = false;
    this.isGameOver = false;
    this.hasStarted = false;

    this.bird = { x: 86, y: VIRTUAL_H / 2, vy: 0, r: 14 };
    this.pipes = [];
    this.stars = Array.from({ length: 28 }, () => ({
      x: Math.random() * VIRTUAL_W,
      y: Math.random() * (VIRTUAL_H - 40),
      r: 1 + Math.random() * 1.5,
      spd: 20 + Math.random() * 35
    }));
    this.spawnTimer = 0;

    this._buildUI();
    this._bindInput();
    this._resetState();
    this._resizeCanvas();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'ff-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.scoreStat = this._createStat('Score', '0');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreStat.wrap, this.bestStat.wrap);

    const wrap = document.createElement('div');
    wrap.className = 'ff-board-wrap';
    this.boardWrap = wrap;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ff-canvas';
    this.canvas.setAttribute('aria-label', 'Flappy Flight game');
    this.drawCtx = this.canvas.getContext('2d');
    wrap.appendChild(this.canvas);

    const hint = document.createElement('div');
    hint.className = 'ff-hint';
    hint.textContent = 'Tap anywhere or press Space to boost';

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
      this._flap();
    });

    this.ctx.input.on(window, 'keydown', (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this._flap();
      }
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

  _resetState() {
    this.score = 0;
    this.isPaused = false;
    this.isGameOver = false;
    this.hasStarted = false;
    this.bird = { x: 86, y: VIRTUAL_H / 2, vy: 0, r: 14 };
    this.pipes = [];
    this.spawnTimer = 0.6;
    this.overlay.hidden = true;
    this.ctx.vfx.reset();
    this._updateHud();
  }

  _flap() {
    if (this.isPaused || this.isGameOver) return;
    if (!this.hasStarted) {
      this.hasStarted = true;
      this.ctx.audio.play('start');
    } else {
      this.ctx.audio.play('jump');
    }
    this.bird.vy = FLAP_VEL;
    this.ctx.vfx.burst(this.bird.x - 10, this.bird.y + 4, {
      count: 5,
      color: '#60A5FA',
      speed: 70,
      size: 3,
      life: 0.3
    });
  }

  _spawnPipe() {
    const gap = Math.max(106, 146 - Math.min(40, this.score * 1.4));
    const margin = 56;
    const topH = margin + Math.random() * (VIRTUAL_H - gap - margin * 2 - 24);
    this.pipes.push({
      x: VIRTUAL_W + 10,
      topH,
      gap,
      passed: false
    });
  }

  _updateHud() {
    this.scoreStat.val.textContent = String(this.score);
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
      subtitle: `Score: ${this.score}`,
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
    this._resetState();
    this._render();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    this.ctx.loop.stop();
  }

  _update(dt) {
    if (this.isPaused || this.isGameOver) return;

    this.ctx.vfx.update(dt);

    // Parallax stars
    for (const s of this.stars) {
      s.x -= s.spd * dt;
      if (s.x < 0) {
        s.x = VIRTUAL_W;
        s.y = Math.random() * (VIRTUAL_H - 40);
      }
    }

    if (!this.hasStarted) {
      this.bird.y = VIRTUAL_H / 2 + Math.sin(performance.now() * 0.005) * 6;
      this._render();
      return;
    }

    const scrollSpeed = 145 + Math.min(85, this.score * 2.2);

    this.bird.vy += GRAVITY * dt;
    this.bird.y += this.bird.vy * dt;

    if (this.bird.y - this.bird.r < 0) {
      this.bird.y = this.bird.r;
      this.bird.vy = 0;
    }
    if (this.bird.y + this.bird.r > VIRTUAL_H - 20) {
      this._triggerGameOver();
      return;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnPipe();
      this.spawnTimer = Math.max(1.15, 1.65 - this.score * 0.015);
    }

    for (let i = this.pipes.length - 1; i >= 0; i--) {
      const p = this.pipes[i];
      p.x -= scrollSpeed * dt;

      if (!p.passed && p.x + PIPE_W < this.bird.x) {
        p.passed = true;
        this.score += 1;
        this.bestScore = this.ctx.storage.setBestScore(this.score);
        this.ctx.audio.play('score');
        this.ctx.vfx.popup(this.bird.x, this.bird.y - 24, '+1', { color: '#4ADE80' });
        this._updateHud();
      }

      // Collision check
      const withinX = this.bird.x + this.bird.r - 3 > p.x && this.bird.x - this.bird.r + 3 < p.x + PIPE_W;
      if (withinX) {
        const hitTop = this.bird.y - this.bird.r + 3 < p.topH;
        const hitBot = this.bird.y + this.bird.r - 3 > p.topH + p.gap;
        if (hitTop || hitBot) {
          this._triggerGameOver();
          return;
        }
      }

      if (p.x + PIPE_W < -20) {
        this.pipes.splice(i, 1);
      }
    }

    this._render();
  }

  _triggerGameOver() {
    this.isGameOver = true;
    this.ctx.audio.play('collision');
    this.ctx.audio.play('gameOver');
    this.ctx.vfx.shake(7, 0.25);
    this.ctx.vfx.burst(this.bird.x, this.bird.y, {
      count: 14,
      color: ['#F59E0B', '#EF4444'],
      speed: 160
    });
    this.bestScore = this.ctx.storage.setBestScore(this.score);
    this._updateHud();
    this.ctx.bridge.reportGameOver(this.score);
    this._render();

    this._showOverlay({
      title: 'Flight Ended',
      subtitle: `Score: ${this.score}  •  Best: ${this.bestScore}`,
      actions: [
        { label: 'Fly Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() },
        { label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() }
      ]
    });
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

  _render() {
    const ctx = this.drawCtx;
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr || 1, this.dpr || 1);
    this.ctx.vfx.applyShake(ctx);

    ctx.fillStyle = '#0E1525';
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Stars
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (const s of this.stars) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Obstacles
    ctx.fillStyle = '#22C55E';
    for (const p of this.pipes) {
      ctx.fillRect(p.x, 0, PIPE_W, p.topH);
      const botY = p.topH + p.gap;
      ctx.fillRect(p.x, botY, PIPE_W, VIRTUAL_H - 20 - botY);
    }

    // Ground strip
    ctx.fillStyle = '#1D2330';
    ctx.fillRect(0, VIRTUAL_H - 20, VIRTUAL_W, 20);

    // Original glider craft
    ctx.save();
    ctx.translate(this.bird.x, this.bird.y);
    const tilt = Math.max(-0.45, Math.min(0.65, this.bird.vy / 450));
    ctx.rotate(tilt);

    ctx.fillStyle = '#4F7DF3';
    ctx.beginPath();
    ctx.arc(0, 0, this.bird.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.lineTo(18, 0);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(5, -4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (!this.hasStarted && !this.isGameOver) {
      ctx.fillStyle = '#F5F7FA';
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TAP TO LAUNCH', VIRTUAL_W / 2, VIRTUAL_H / 2 - 42);
    }

    this.ctx.vfx.render(ctx);
    ctx.restore();
    ctx.restore();
  }
}

export default new FlappyFlightGame();
