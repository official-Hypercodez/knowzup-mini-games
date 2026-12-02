/**
 * Color Match — Knowzup Mini-Game
 * Fast Stroop-style color matching with combo multipliers, 3 difficulties,
 * accessible color+label buttons, timer, and sound effects.
 */

const COLORS = [
  { id: 'blue', name: 'BLUE', hex: '#4F7DF3' },
  { id: 'green', name: 'GREEN', hex: '#22C55E' },
  { id: 'red', name: 'RED', hex: '#EF4444' },
  { id: 'amber', name: 'GOLD', hex: '#F59E0B' },
  { id: 'violet', name: 'VIOLET', hex: '#A78BFA' },
  { id: 'cyan', name: 'CYAN', hex: '#22D3EE' }
];

const DIFFICULTIES = {
  easy: { label: 'Relaxed (45s)', duration: 45, choices: 4 },
  medium: { label: 'Standard (30s)', duration: 30, choices: 4 },
  hard: { label: 'Blitz (25s)', duration: 25, choices: 6 }
};

class ColorMatchGame {
  init(context) {
    this.ctx = context;
    const saved = context.settings || {};
    this.difficulty = DIFFICULTIES[saved.difficulty] ? saved.difficulty : 'medium';
    this.bestScore = context.storage.getBestScore();
    this.score = 0;
    this.combo = 0;
    this.timeLeft = DIFFICULTIES[this.difficulty].duration;
    this.isPaused = false;
    this.isGameOver = false;
    this.timerId = null;
    this.targetColor = null;

    this._buildUI();
    this._resetGame();
  }

  _buildUI() {
    const root = document.createElement('div');
    root.className = 'cm-root';

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    this.scoreStat = this._createStat('Score', '0');
    this.timeStat = this._createStat('Time', '30s');
    this.bestStat = this._createStat('Best', String(this.bestScore));
    hud.append(this.scoreStat.wrap, this.timeStat.wrap, this.bestStat.wrap);

    const toolbar = document.createElement('div');
    toolbar.className = 'cm-toolbar';
    this.diffButtons = {};
    Object.entries(DIFFICULTIES).forEach(([k, cfg]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cm-diff-btn';
      b.textContent = cfg.label;
      b.addEventListener('click', () => {
        this.ctx.audio.play('click');
        this.difficulty = k;
        this.ctx.saveSettings({ difficulty: k });
        this._resetGame();
      });
      toolbar.appendChild(b);
      this.diffButtons[k] = b;
    });

    const card = document.createElement('div');
    card.className = 'cm-prompt-card';

    const rule = document.createElement('div');
    rule.className = 'cm-rule';
    rule.textContent = 'Tap the INK COLOR of the word';

    this.wordEl = document.createElement('div');
    this.wordEl.className = 'cm-word';

    this.comboEl = document.createElement('div');
    this.comboEl.className = 'cm-combo';

    card.append(rule, this.wordEl, this.comboEl);

    this.optionsEl = document.createElement('div');
    this.optionsEl.className = 'cm-options';

    this.overlay = document.createElement('div');
    this.overlay.className = 'game-overlay';
    this.overlay.hidden = true;

    root.append(hud, toolbar, card, this.optionsEl, this.overlay);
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

  _resetGame() {
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
      this.timerId = null;
    }

    const cfg = DIFFICULTIES[this.difficulty];
    this.score = 0;
    this.combo = 0;
    this.timeLeft = cfg.duration;
    this.isPaused = false;
    this.isGameOver = false;
    this.overlay.hidden = true;

    Object.entries(this.diffButtons).forEach(([k, btn]) => {
      btn.classList.toggle('is-active', k === this.difficulty);
    });

    this._nextChallenge();
    this._updateHud();

    this.timerId = this.ctx.timers.setInterval(() => {
      if (!this.isPaused && !this.isGameOver) {
        this.timeLeft -= 1;
        this.timeStat.val.textContent = `${this.timeLeft}s`;
        if (this.timeLeft <= 0) {
          this._handleGameOver();
        }
      }
    }, 1000);
  }

  _nextChallenge() {
    const cfg = DIFFICULTIES[this.difficulty];
    const pool = COLORS.slice(0, cfg.choices);
    const ink = pool[Math.floor(Math.random() * pool.length)];
    let word = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && word.id === ink.id && Math.random() < 0.75) {
      const others = pool.filter((c) => c.id !== ink.id);
      word = others[Math.floor(Math.random() * others.length)];
    }

    this.targetColor = ink;
    this.wordEl.textContent = word.name;
    this.wordEl.style.color = ink.hex;

    const frag = document.createDocumentFragment();
    pool.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cm-opt-btn';

      const swatch = document.createElement('span');
      swatch.className = 'cm-swatch';
      swatch.style.backgroundColor = c.hex;

      const label = document.createElement('span');
      label.textContent = c.name;

      btn.append(swatch, label);
      btn.addEventListener('click', () => this._handleAnswer(c.id));
      frag.appendChild(btn);
    });
    this.optionsEl.replaceChildren(frag);
  }

  _handleAnswer(chosenId) {
    if (this.isPaused || this.isGameOver) return;

    if (chosenId === this.targetColor.id) {
      this.combo += 1;
      const mult = Math.min(4, 1 + Math.floor(this.combo / 4));
      this.score += 10 * mult;
      this.bestScore = this.ctx.storage.setBestScore(this.score);
      this.ctx.audio.play('score');
      this.comboEl.textContent = this.combo >= 2 ? `${this.combo}x Streak (${mult}x pts)` : '';
    } else {
      this.combo = 0;
      this.score = Math.max(0, this.score - 5);
      this.ctx.audio.play('collision');
      this.comboEl.textContent = 'Streak broken!';
    }

    this._updateHud();
    this._nextChallenge();
  }

  _updateHud() {
    this.scoreStat.val.textContent = String(this.score);
    this.timeStat.val.textContent = `${this.timeLeft}s`;
    this.bestStat.val.textContent = String(this.bestScore);
  }

  _handleGameOver() {
    this.isGameOver = true;
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.bestScore = this.ctx.storage.setBestScore(this.score);
    this._updateHud();
    this.ctx.audio.play('victory');
    this.ctx.bridge.reportGameOver(this.score);

    this._showOverlay({
      title: "Time's Up!",
      subtitle: `Score: ${this.score}  •  Best: ${this.bestScore}`,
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

  start() {}

  pause() {
    if (this.isPaused || this.isGameOver) return;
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
    if (!this.isPaused || this.isGameOver) return;
    this.isPaused = false;
    this.overlay.hidden = true;
    this.ctx.lifecycle.notifyResumed();
  }

  restart() {
    this._resetGame();
    this.ctx.lifecycle.notifyResumed();
  }

  destroy() {
    if (this.timerId) {
      this.ctx.timers.clearInterval(this.timerId);
    }
  }
}

export default new ColorMatchGame();
