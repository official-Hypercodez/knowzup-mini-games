/**
 * Rolling Ball 3D — Knowzup Mini-Game
 * Lightweight Three.js 3D game loaded lazily on demand.
 * Simple geometry & Lambert materials (no expensive shadow maps).
 */

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

class RollingBall3DGame {
  async init(context) {
    this.ctx = context;
    this.score = 0;
    this.bestScore = context.storage.getBestScore();
    this.isPaused = false;
    this.isFinished = false;
    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.inputVec = { x: 0, z: 0 };
    this.keys = {};
    this.vel = { x: 0, z: 0 };
    this.gems = [];
    this.obstacles = [];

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
    root.className = 'rb-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.scoreStat = this._createStat('Score', '0');
    this.gemsStat = this._createStat('Gems', '0/8');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreStat.wrap, this.gemsStat.wrap, this.bestStat.wrap);

    this.stageWrap = document.createElement('div');
    this.stageWrap.className = 'rb-stage-wrap';

    const dpad = document.createElement('div');
    dpad.className = 'rb-dpad';
    dpad.setAttribute('aria-label', 'Ball controls');

    const pads = [
      { cls: 'rb-up', label: '▲', dx: 0, dz: -1, aria: 'Roll Forward' },
      { cls: 'rb-left', label: '◀', dx: -1, dz: 0, aria: 'Roll Left' },
      { cls: 'rb-down', label: '▼', dx: 0, dz: 1, aria: 'Roll Back' },
      { cls: 'rb-right', label: '▶', dx: 1, dz: 0, aria: 'Roll Right' }
    ];

    pads.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rb-pad-btn ${p.cls}`;
      btn.textContent = p.label;
      btn.setAttribute('aria-label', p.aria);
      this.ctx.input.on(btn, 'pointerdown', (e) => {
        e.preventDefault();
        this.inputVec.x = p.dx;
        this.inputVec.z = p.dz;
      });
      this.ctx.input.on(btn, 'pointerup', () => {
        this.inputVec.x = 0;
        this.inputVec.z = 0;
      });
      this.ctx.input.on(btn, 'pointercancel', () => {
        this.inputVec.x = 0;
        this.inputVec.z = 0;
      });
      dpad.appendChild(btn);
    });

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, this.stageWrap, dpad, this.overlay);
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

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);

    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    const dir = new THREE.DirectionalLight(0xffffff, 0.85);
    dir.position.set(6, 12, 8);
    this.scene.add(ambient, dir);

    // Platform
    const platGeo = new THREE.BoxGeometry(8, 0.6, 46);
    const platMat = new THREE.MeshLambertMaterial({ color: 0x1d2330 });
    this.platform = new THREE.Mesh(platGeo, platMat);
    this.platform.position.set(0, -0.3, -18);
    this.scene.add(this.platform);

    // Goal pad
    const goalGeo = new THREE.BoxGeometry(3.2, 0.15, 2.5);
    const goalMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
    this.goal = new THREE.Mesh(goalGeo, goalMat);
    this.goal.position.set(0, 0.08, -39);
    this.scene.add(this.goal);

    // Ball
    const ballGeo = new THREE.SphereGeometry(0.45, 20, 16);
    const ballMat = new THREE.MeshLambertMaterial({ color: 0x4f7df3 });
    this.ball = new THREE.Mesh(ballGeo, ballMat);
    this.scene.add(this.ball);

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
    this.ctx.input.on(window, 'keydown', (e) => {
      this.keys[e.code] = true;
    });
    this.ctx.input.on(window, 'keyup', (e) => {
      this.keys[e.code] = false;
    });
    this.ctx.input.onResize(() => this._resizeRenderer());
  }

  _resetWorld() {
    if (!this.THREE || !this.scene) return;
    const THREE = this.THREE;

    this.gems.forEach((g) => this.scene.remove(g.mesh));
    this.obstacles.forEach((o) => this.scene.remove(o));
    this.gems = [];
    this.obstacles = [];

    this.score = 0;
    this.gemsCollected = 0;
    this.isPaused = false;
    this.isFinished = false;
    this.overlay.hidden = true;

    this.ball.position.set(0, 0.45, 2);
    this.vel = { x: 0, z: 0 };

    // 8 Collectible gems
    const gemGeo = new THREE.OctahedronGeometry(0.35, 0);
    const gemMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24 });
    const gemCoords = [
      [-1.8, -3], [1.8, -7], [0, -12], [-2.2, -17],
      [2.0, -22], [0, -27], [-1.5, -32], [1.5, -35]
    ];
    gemCoords.forEach(([x, z]) => {
      const mesh = new THREE.Mesh(gemGeo, gemMat);
      mesh.position.set(x, 0.55, z);
      this.scene.add(mesh);
      this.gems.push({ mesh, collected: false });
    });

    // Obstacles
    const obsGeo = new THREE.BoxGeometry(1.5, 0.9, 1.0);
    const obsMat = new THREE.MeshLambertMaterial({ color: 0xef4444 });
    const obsCoords = [
      [0, -5], [-1.6, -10], [1.6, -15], [0, -20],
      [-2.0, -25], [2.0, -30], [0, -34]
    ];
    obsCoords.forEach(([x, z]) => {
      const mesh = new THREE.Mesh(obsGeo, obsMat);
      mesh.position.set(x, 0.45, z);
      this.scene.add(mesh);
      this.obstacles.push(mesh);
    });

    this._updateHud();
  }

  _updateHud() {
    this.scoreStat.val.textContent = String(this.score);
    this.gemsStat.val.textContent = `${this.gemsCollected}/8`;
    this.bestStat.val.textContent = String(this.bestScore);
  }

  start() {
    this.ctx.loop.start((dt) => this._update(dt));
  }

  pause() {
    if (this.isPaused || this.isFinished) return;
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
    if (!this.isPaused || this.isFinished) return;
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
    if (!this.renderer || !this.scene || !this.camera || this.isPaused || this.isFinished) {
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }

    let ax = this.inputVec.x;
    let az = this.inputVec.z;
    if (this.keys.ArrowLeft || this.keys.KeyA) ax -= 1;
    if (this.keys.ArrowRight || this.keys.KeyD) ax += 1;
    if (this.keys.ArrowUp || this.keys.KeyW) az -= 1;
    if (this.keys.ArrowDown || this.keys.KeyS) az += 1;

    const accel = 16;
    this.vel.x = (this.vel.x + ax * accel * dt) * 0.92;
    this.vel.z = (this.vel.z + az * accel * dt) * 0.92;

    this.ball.position.x += this.vel.x * dt;
    this.ball.position.z += this.vel.z * dt;
    this.ball.rotation.x -= this.vel.z * dt * 2;
    this.ball.rotation.z -= this.vel.x * dt * 2;

    // Fall off platform
    if (Math.abs(this.ball.position.x) > 4.2 || this.ball.position.z > 5.5 || this.ball.position.z < -41.5) {
      this._finish(false, 'Fell off the track!');
      return;
    }

    // Collect gems
    for (const g of this.gems) {
      if (g.collected) continue;
      g.mesh.rotation.y += dt * 2.5;
      const dx = g.mesh.position.x - this.ball.position.x;
      const dz = g.mesh.position.z - this.ball.position.z;
      if (dx * dx + dz * dz < 0.75) {
        g.collected = true;
        g.mesh.visible = false;
        this.gemsCollected += 1;
        this.score += 50;
        this.bestScore = this.ctx.storage.setBestScore(this.score);
        this.ctx.audio.play('collectible');
        this._updateHud();
      }
    }

    // Obstacles
    for (const o of this.obstacles) {
      const dx = Math.abs(o.position.x - this.ball.position.x);
      const dz = Math.abs(o.position.z - this.ball.position.z);
      if (dx < 1.05 && dz < 0.8) {
        this._finish(false, 'Hit an obstacle!');
        return;
      }
    }

    // Goal reached
    if (Math.abs(this.ball.position.z - this.goal.position.z) < 1.3 && Math.abs(this.ball.position.x) < 1.8) {
      this.score += 200;
      this.bestScore = this.ctx.storage.setBestScore(this.score);
      this._updateHud();
      this._finish(true, 'Course Complete!');
      return;
    }

    // Smooth camera follow
    this.camera.position.set(
      this.ball.position.x * 0.55,
      4.8,
      this.ball.position.z + 6.5
    );
    this.camera.lookAt(this.ball.position.x * 0.5, 0.3, this.ball.position.z - 3);

    this.renderer.render(this.scene, this.camera);
  }

  _finish(won, msg) {
    this.isFinished = true;
    this.ctx.audio.play(won ? 'victory' : 'gameOver');
    this.ctx.bridge.reportGameOver(this.score, { won });
    this._showOverlay({
      title: won ? 'Victory!' : 'Game Over',
      subtitle: `${msg}  •  Score: ${this.score}`,
      actions: [
        { label: 'Play Again', className: 'btn btn-primary btn-block', onClick: () => this.restart() },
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

export default new RollingBall3DGame();
