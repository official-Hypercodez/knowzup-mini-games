/**
 * Space Shooter — Knowzup Mini-Game
 * Vertical arcade shooter with touch drag movement, 3 enemy types,
 * enemy projectiles, power-ups, VFX particles, screen shake, and rewarded continue.
 */

const VIRTUAL_W = 360;
const VIRTUAL_H = 440;
const MAX_BULLETS = 28;
const MAX_ENEMIES = 14;

const DIFFICULTIES = {
  normal: { label: 'Normal', spawnMs: 950, speedMult: 1 },
  hard: { label: 'Hard', spawnMs: 720, speedMult: 1.25 },
  ace: { label: 'Ace', spawnMs: 540, speedMult: 1.5 }
};

class SpaceShooterGame {
  init(context) {
    this.ctx = context;
    this.difficulty = context.settings?.difficulty || 'normal';
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.health = 3;
    this.maxHealth = 3;
    this.continueUsed = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWaitingAd = false;

    this.player = { x: VIRTUAL_W / 2, y: VIRTUAL_H - 46, r: 16, rapidTimer: 0 };
    this.bullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.powerUps = [];
    this.stars = Array.from({ length: 32 }, () => ({
      x: Math.random() * VIRTUAL_W,
      y: Math.random() * VIRTUAL_H,
      spd: 25 + Math.random() * 55,
      r: 1 + Math.random() * 1.2
    }));

    this.fireTimer = 0;
    this.spawnTimer = 0.5;
    this.keys = { left: false, right: false };

    this._buildUI();
    this._bindInput();
    this._resetGame();
    this._resizeCanvas();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'ss-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.scoreStat = this._createStat('Score', '0');
    this.hpStat = this._createStat('Shield', '♥♥♥');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreStat.wrap, this.hpStat.wrap, this.bestStat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'ss-toolbar';
    this.diffSelect = document.createElement('select');
    this.diffSelect.className = 'ss-select';
    this.diffSelect.setAttribute('aria-label', 'Difficulty');
    Object.entries(DIFFICULTIES).forEach(([key, cfg]) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `${cfg.label} Mode`;
      if (key === this.difficulty) opt.selected = true;
      this.diffSelect.appendChild(opt);
    });
    this.diffSelect.addEventListener('change', () => {
      this.difficulty = this.diffSelect.value;
      this.ctx.saveSettings({ difficulty: this.difficulty });
      this.restart();
    });
    toolbar.appendChild(this.diffSelect);

    const wrap = document.createElement('div');
    wrap.className = 'ss-board-wrap';
    this.boardWrap = wrap;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ss-canvas';
    this.canvas.setAttribute('aria-label', 'Space Shooter game');
    this.drawCtx = this.canvas.getContext('2d');
    wrap.appendChild(this.canvas);

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, toolbar, wrap, this.overlay);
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
    const moveShip = (clientX) => {
      if (this.isPaused || this.isGameOver || this.isWaitingAd) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const vx = ((clientX - rect.left) / rect.width) * VIRTUAL_W;
      this.player.x = Math.max(20, Math.min(VIRTUAL_W - 20, vx));
    };

    this.ctx.input.on(this.canvas, 'pointerdown', (e) => {
      e.preventDefault();
      moveShip(e.clientX);
    });

    this.ctx.input.on(this.canvas, 'pointermove', (e) => {
      if (e.buttons > 0 || e.pointerType === 'mouse') {
        moveShip(e.clientX);
      }
    });

    this.ctx.input.on(window, 'keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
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
    this.health = 3;
    this.continueUsed = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWaitingAd = false;
    this.player = { x: VIRTUAL_W / 2, y: VIRTUAL_H - 46, r: 16, rapidTimer: 0 };
    this.bullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.powerUps = [];
    this.fireTimer = 0;
    this.spawnTimer = 0.4;
    this.overlay.hidden = true;
    this.ctx.vfx.reset();
    this._updateHud();
  }

  _updateHud() {
    this.scoreStat.val.textContent = String(this.score);
    this.hpStat.val.textContent = '♥'.repeat(Math.max(0, this.health)) || '0';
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

  _spawnEnemy() {
    if (this.enemies.length >= MAX_ENEMIES) return;
    const cfg = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
    const roll = Math.random();
    let type = 'scout';
    let hp = 1;
    let r = 14;
    let speed = 95 * cfg.speedMult;
    let color = '#EF4444';

    if (roll > 0.78) {
      type = 'tank';
      hp = 3;
      r = 20;
      speed = 62 * cfg.speedMult;
      color = '#F59E0B';
    } else if (roll > 0.52) {
      type = 'shooter';
      hp = 2;
      r = 16;
      speed = 78 * cfg.speedMult;
      color = '#EC4899';
    }

    this.enemies.push({
      type,
      x: 24 + Math.random() * (VIRTUAL_W - 48),
      y: -24,
      hp,
      maxHp: hp,
      r,
      speed,
      color,
      shootTimer: 1.1 + Math.random() * 1.2
    });
  }

  _update(dt) {
    if (this.isPaused || this.isGameOver || this.isWaitingAd) return;

    this.ctx.vfx.update(dt);

    for (const s of this.stars) {
      s.y += s.spd * dt;
      if (s.y > VIRTUAL_H) {
        s.y = 0;
        s.x = Math.random() * VIRTUAL_W;
      }
    }

    if (this.keys.left) this.player.x = Math.max(20, this.player.x - 260 * dt);
    if (this.keys.right) this.player.x = Math.min(VIRTUAL_W - 20, this.player.x + 260 * dt);

    if (this.player.rapidTimer > 0) {
      this.player.rapidTimer = Math.max(0, this.player.rapidTimer - dt);
    }

    // Auto-fire
    this.fireTimer -= dt;
    const fireInterval = this.player.rapidTimer > 0 ? 0.13 : 0.24;
    if (this.fireTimer <= 0 && this.bullets.length < MAX_BULLETS) {
      this.fireTimer = fireInterval;
      this.bullets.push({ x: this.player.x, y: this.player.y - 16, vy: -420 });
    }

    // Spawn enemies
    const cfg = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnEnemy();
      this.spawnTimer = Math.max(0.35, (cfg.spawnMs / 1000) - Math.min(0.28, this.score / 2500));
    }

    // Player bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.y += b.vy * dt;
      if (b.y < -10) this.bullets.splice(i, 1);
    }

    // Enemy bullets
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      eb.y += eb.vy * dt;
      if (eb.y > VIRTUAL_H + 10) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(eb.x - this.player.x, eb.y - this.player.y) < this.player.r + 4) {
        this.enemyBullets.splice(i, 1);
        this._damagePlayer();
        if (this.isGameOver) return;
      }
    }

    // Power-ups
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.y += 95 * dt;
      if (pu.y > VIRTUAL_H + 20) {
        this.powerUps.splice(i, 1);
        continue;
      }
      if (Math.hypot(pu.x - this.player.x, pu.y - this.player.y) < this.player.r + 12) {
        this.ctx.audio.play('collectible');
        if (pu.kind === 'rapid') {
          this.player.rapidTimer = 6;
          this.ctx.vfx.popup(this.player.x, this.player.y - 24, 'RAPID FIRE!', { color: '#60A5FA' });
        } else {
          this.health = Math.min(this.maxHealth, this.health + 1);
          this._updateHud();
          this.ctx.vfx.popup(this.player.x, this.player.y - 24, '+1 SHIELD', { color: '#4ADE80' });
        }
        this.powerUps.splice(i, 1);
      }
    }

    // Enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      en.y += en.speed * dt;

      if (en.type === 'shooter') {
        en.shootTimer -= dt;
        if (en.shootTimer <= 0 && this.enemyBullets.length < 18) {
          en.shootTimer = 1.6;
          this.enemyBullets.push({ x: en.x, y: en.y + en.r, vy: 210 });
        }
      }

      // Bullet hits
      let destroyed = false;
      for (let j = this.bullets.length - 1; j >= 0; j--) {
        const b = this.bullets[j];
        if (Math.hypot(b.x - en.x, b.y - en.y) < en.r + 5) {
          this.bullets.splice(j, 1);
          en.hp -= 1;
          if (en.hp <= 0) {
            const pts = en.maxHp * 20;
            this.score += pts;
            this.bestScore = this.ctx.storage.setBestScore(this.score);
            this._updateHud();
            this.ctx.audio.play('score');
            this.ctx.vfx.burst(en.x, en.y, { count: 10, color: en.color, speed: 140 });
            this.ctx.vfx.popup(en.x, en.y, `+${pts}`, { color: '#F5F7FA' });

            if (Math.random() < 0.14) {
              this.powerUps.push({
                x: en.x,
                y: en.y,
                kind: Math.random() < 0.6 ? 'rapid' : 'shield'
              });
            }
            this.enemies.splice(i, 1);
            destroyed = true;
            break;
          } else {
            this.ctx.audio.play('move');
          }
        }
      }
      if (destroyed) continue;

      // Player collision or passed bottom
      if (Math.hypot(en.x - this.player.x, en.y - this.player.y) < en.r + this.player.r - 3) {
        this.enemies.splice(i, 1);
        this._damagePlayer();
        if (this.isGameOver) return;
      } else if (en.y > VIRTUAL_H + 24) {
        this.enemies.splice(i, 1);
      }
    }

    this._render();
  }

  _damagePlayer() {
    this.health -= 1;
    this.ctx.audio.play('collision');
    this.ctx.vfx.shake(7, 0.22);
    this.ctx.vfx.burst(this.player.x, this.player.y, { count: 12, color: '#EF4444', speed: 150 });
    this._updateHud();

    if (this.health <= 0) {
      this.isGameOver = true;
      this.ctx.audio.play('gameOver');
      this.bestScore = this.ctx.storage.setBestScore(this.score);
      this.ctx.bridge.reportGameOver(this.score);
      this._render();

      const actions = [];
      if (!this.continueUsed && this.ctx.meta.supportsRewards) {
        actions.push({
          label: 'Watch ad to Continue (+2 Shield)',
          className: 'btn btn-reward btn-block',
          onClick: (btn) => this._requestContinue(btn)
        });
      }
      actions.push({ label: 'Play Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() });
      actions.push({ label: 'Exit to Store', className: 'btn btn-secondary btn-block', onClick: () => this.ctx.lifecycle.exitGame() });

      this._showOverlay({
        title: 'Ship Destroyed',
        subtitle: `Score: ${this.score}  •  Best: ${this.bestScore}`,
        actions
      });
    }
  }

  async _requestContinue(btn) {
    if (this.isWaitingAd || this.continueUsed || this.ctx.bridge.hasPendingRewardRequest()) return;
    this.isWaitingAd = true;
    btn.disabled = true;
    btn.textContent = 'Requesting ad...';
    this.ctx.lifecycle.notifyPaused();

    const res = await this.ctx.bridge.requestRewardedAd('continue-game', {
      reason: 'game-over',
      score: this.score
    });
    this.isWaitingAd = false;

    if (res.status === 'rewarded') {
      this.continueUsed = true;
      this.health = 2;
      this.enemies = [];
      this.enemyBullets = [];
      this.isGameOver = false;
      this.isPaused = false;
      this.overlay.hidden = true;
      this.ctx.audio.play('reward');
      this._updateHud();
      this.ctx.lifecycle.notifyResumed();
      this.ctx.lifecycle.showToast('Shield restored! Continue fighting!', 'success');
      return;
    }

    if (res.status === 'not-rewarded') {
      btn.disabled = false;
      btn.textContent = 'Watch ad to Continue (+2 Shield)';
      this.ctx.lifecycle.showToast('Ad closed early. No continue granted.', 'warning');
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

    ctx.fillStyle = '#090C14';
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Stars
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    for (const s of this.stars) {
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }

    // Power-ups
    for (const pu of this.powerUps) {
      ctx.fillStyle = pu.kind === 'rapid' ? '#3B82F6' : '#22C55E';
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pu.kind === 'rapid' ? 'R' : '+', pu.x, pu.y + 3.5);
    }

    // Player bullets
    ctx.fillStyle = '#60A5FA';
    for (const b of this.bullets) {
      ctx.fillRect(b.x - 2, b.y - 8, 4, 12);
    }

    // Enemy bullets
    ctx.fillStyle = '#F87171';
    for (const eb of this.enemyBullets) {
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const en of this.enemies) {
      ctx.fillStyle = en.color;
      ctx.beginPath();
      ctx.moveTo(en.x, en.y + en.r);
      ctx.lineTo(en.x - en.r, en.y - en.r * 0.7);
      ctx.lineTo(en.x + en.r, en.y - en.r * 0.7);
      ctx.closePath();
      ctx.fill();
    }

    // Player ship
    ctx.fillStyle = '#4F7DF3';
    ctx.beginPath();
    ctx.moveTo(this.player.x, this.player.y - 18);
    ctx.lineTo(this.player.x - 15, this.player.y + 12);
    ctx.lineTo(this.player.x + 15, this.player.y + 12);
    ctx.closePath();
    ctx.fill();

    this.ctx.vfx.render(ctx);
    ctx.restore();
    ctx.restore();
  }
}

export default new SpaceShooterGame();
