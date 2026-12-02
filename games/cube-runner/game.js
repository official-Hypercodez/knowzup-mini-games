/**
 * Endless Cube Runner 3D — Knowzup Mini-Game
 * Lightweight Three.js 3-lane endless runner with swipe/button lane switching & jumping.
 */

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
const LANES = [-2.2, 0, 2.2];

class CubeRunner3DGame {
  async init(context) {
    this.ctx = context;
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.laneIdx = 1;
    this.playerY = 0.45;
    this.playerVy = 0;
    this.speed = 11;
    this.isPaused = false;
    this.isGameOver = false;
    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.obstacles = [];
    this.coins = [];
    this.spawnTimer = 0.7;

    this._buildUI();

    try {
      this.THREE = await import(THREE_URL);
    } catch {
      this._showFallback('3D engine failed to load. Please check your internet connection.');
      return;
    }

    this._initScene();
    this._bindInput();
    this._resetWorld();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'cr-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.scoreStat = this._createStat('Score', '0');
    this.speedStat = this._createStat('Speed', '1.0x');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreStat.wrap, this.speedStat.wrap, this.bestStat.wrap);

    this.stageWrap = document.createElement('div');
    this.stageWrap.className = 'cr-stage-wrap';

    const controls = document.createElement('div');
    controls.className = 'cr-controls';

    const leftBtn = document.createElement('button');
    leftBtn.type = 'button';
    leftBtn.className = 'btn btn-secondary';
    leftBtn.textContent = '◀ Left';
    leftBtn.addEventListener('click', () => this._switchLane(-1));

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'btn btn-primary';
    jumpBtn.textContent = '▲ Jump';
    jumpBtn.addEventListener('click', () => this._jump());

    const rightBtn = document.createElement('button');
    rightBtn.type = 'button';
    rightBtn.className = 'btn btn-secondary';
    rightBtn.textContent = 'Right ▶';
    rightBtn.addEventListener('click', () => this._switchLane(1));

    controls.append(leftBtn, jumpBtn, rightBtn);

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, this.stageWrap, controls, this.overlay);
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

  _showFallback(msg) {
    const card = document.createElement('div');
    card.className = 'game-overlay-card';
    const h = document.createElement('h2');
    h.className = 'game-overlay-title';
    h.textContent = '3D Unavailable';
    const p = document.createElement('p');
    p.className = 'game-overlay-subtitle';
    p.textContent = msg;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-secondary btn-block';
    b.textContent = 'Back to Store';
    b.addEventListener('click', () => this.ctx.lifecycle.exitGame());
    card.append(h, p, b);
    this.overlay.replaceChildren(card);
    this.overlay.hidden = false;
  }

  _initScene() {
    const THREE = this.THREE;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    } catch {
      this._showFallback('WebGL is not supported on this device.');
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.stageWrap.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090c14);
    this.scene.fog = new THREE.Fog(0x090c14, 18, 52);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 80);
    this.camera.position.set(0, 3.6, 5.5);
    this.camera.lookAt(0, 0.6, -8);

    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    const dir = new THREE.DirectionalLight(0xffffff, 0.85);
    dir.position.set(4, 10, 6);
    this.scene.add(ambient, dir);

    // Track
    const trackGeo = new THREE.PlaneGeometry(7.2, 80);
    const trackMat = new THREE.MeshLambertMaterial({ color: 0x151922 });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.rotation.x = -Math.PI / 2;
    track.position.z = -30;
    this.scene.add(track);

    // Player cube
    const playerGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const playerMat = new THREE.MeshLambertMaterial({ color: 0x4f7df3 });
    this.player = new THREE.Mesh(playerGeo, playerMat);
    this.scene.add(this.player);

    this._resizeRenderer();
  }

  _resizeRenderer() {
    if (!this.renderer || !this.camera || !this.stageWrap) return;
    const rect = this.stageWrap.getBoundingClientRect();
    const w = Math.max(160, Math.floor(rect.width));
    const h = Math.max(160, Math.floor(rect.height));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _bindInput() {
    this.ctx.input.onSwipe(this.stageWrap, (dir) => {
      if (dir === 'left') this._switchLane(-1);
      else if (dir === 'right') this._switchLane(1);
      else if (dir === 'up') this._jump();
    }, 20);

    this.ctx.input.on(window, 'keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this._switchLane(-1);
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this._switchLane(1);
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this._jump();
      }
    });

    this.ctx.input.onResize(() => this._resizeRenderer());
  }

  _switchLane(delta) {
    if (this.isPaused || this.isGameOver) return;
    const next = Math.max(0, Math.min(2, this.laneIdx + delta));
    if (next !== this.laneIdx) {
      this.laneIdx = next;
      this.ctx.audio.play('move');
    }
  }

  _jump() {
    if (this.isPaused || this.isGameOver || this.playerY > 0.5) return;
    this.playerVy = 9.5;
    this.ctx.audio.play('jump');
  }

  _resetWorld() {
    if (!this.scene) return;
    this.obstacles.forEach((o) => this.scene.remove(o));
    this.coins.forEach((c) => this.scene.remove(c));
    this.obstacles = [];
    this.coins = [];

    this.score = 0;
    this.laneIdx = 1;
    this.playerY = 0.45;
    this.playerVy = 0;
    this.speed = 12;
    this.spawnTimer = 0.6;
    this.isPaused = false;
    this.isGameOver = false;
    this.overlay.hidden = true;
    this.player.position.set(LANES[1], 0.45, 0);
    this._updateHud();
  }

  _spawnRow() {
    const THREE = this.THREE;
    const obsLane = Math.floor(Math.random() * 3);
    const obsGeo = new THREE.BoxGeometry(1.1, 1.0, 1.0);
    const obsMat = new THREE.MeshLambertMaterial({ color: 0xef4444 });
    const obs = new THREE.Mesh(obsGeo, obsMat);
    obs.position.set(LANES[obsLane], 0.5, -45);
    this.scene.add(obs);
    this.obstacles.push(obs);

    if (Math.random() < 0.7) {
      const coinLane = (obsLane + 1 + Math.floor(Math.random() * 2)) % 3;
      const coinGeo = new THREE.OctahedronGeometry(0.4, 0);
      const coinMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24 });
      const coin = new THREE.Mesh(coinGeo, coinMat);
      coin.position.set(LANES[coinLane], 0.65, -45);
      this.scene.add(coin);
      this.coins.push(coin);
    }
  }

  _updateHud() {
    this.scoreStat.val.textContent = String(Math.floor(this.score));
    this.speedStat.val.textContent = `${(this.speed / 12).toFixed(1)}x`;
    this.bestStat.val.textContent = String(this.bestScore);
  }

  start() {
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
    if (!this.isPaused || this.isGameOver) return;
    this.isPaused = false;
    this.overlay.hidden = true;
    this.ctx.lifecycle.notifyResumed();
  }

  restart() {
    this._resetWorld();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    this.ctx.loop.stop();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }

  _update(dt) {
    if (!this.renderer || !this.scene || !this.camera || this.isPaused || this.isGameOver) {
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }

    this.speed = Math.min(24, this.speed + 0.28 * dt);
    this.score += dt * 10;
    const curFloor = Math.floor(this.score);
    if (curFloor > this.bestScore) {
      this.bestScore = this.ctx.storage.setBestScore(curFloor);
    }

    // Smooth lane lerp & jump gravity
    const targetX = LANES[this.laneIdx];
    this.player.position.x += (targetX - this.player.position.x) * Math.min(1, dt * 14);
    this.playerVy -= 24 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY < 0.45) {
      this.playerY = 0.45;
      this.playerVy = 0;
    }
    this.player.position.y = this.playerY;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnRow();
      this.spawnTimer = Math.max(0.55, 1.15 - (this.speed - 12) * 0.04);
    }

    // Move coins
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.position.z += this.speed * dt;
      c.rotation.y += dt * 3;
      if (c.position.z > 5) {
        this.scene.remove(c);
        this.coins.splice(i, 1);
        continue;
      }
      if (
        Math.abs(c.position.z - this.player.position.z) < 0.9 &&
        Math.abs(c.position.x - this.player.position.x) < 0.9
      ) {
        this.score += 30;
        this.bestScore = this.ctx.storage.setBestScore(Math.floor(this.score));
        this.ctx.audio.play('collectible');
        this.scene.remove(c);
        this.coins.splice(i, 1);
      }
    }

    // Move obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.position.z += this.speed * dt;
      if (o.position.z > 5) {
        this.scene.remove(o);
        this.obstacles.splice(i, 1);
        continue;
      }
      if (
        Math.abs(o.position.z - this.player.position.z) < 0.85 &&
        Math.abs(o.position.x - this.player.position.x) < 0.85 &&
        this.player.position.y < 1.15
      ) {
        this._handleGameOver();
        return;
      }
    }

    this._updateHud();
    this.renderer.render(this.scene, this.camera);
  }

  _handleGameOver() {
    this.isGameOver = true;
    const finalScore = Math.floor(this.score);
    this.bestScore = this.ctx.storage.setBestScore(finalScore);
    this.ctx.audio.play('collision');
    this.ctx.audio.play('gameOver');
    this._updateHud();
    this.ctx.bridge.reportGameOver(finalScore);

    this._showOverlay({
      title: 'Crashed!',
      subtitle: `Score: ${finalScore}  •  Best: ${this.bestScore}`,
      actions: [
        { label: 'Run Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() },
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
}

export default new CubeRunner3DGame();
