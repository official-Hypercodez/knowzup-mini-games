/**
 * Reusable Visual Effects (VFX) Manager
 * Pooled Canvas particles, screen shake, and floating score popups.
 * Respects prefers-reduced-motion and caps particles for low-end Android devices.
 */

const MAX_PARTICLES = 120;
const MAX_POPUPS = 24;

function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export class VFXManager {
  constructor() {
    this._particles = [];
    this._pool = [];
    this._popups = [];
    this._shakeTime = 0;
    this._shakeDuration = 0;
    this._shakeIntensity = 0;
    this._reducedMotion = prefersReducedMotion();
  }

  reset() {
    while (this._particles.length > 0) {
      this._pool.push(this._particles.pop());
    }
    this._popups.length = 0;
    this._shakeTime = 0;
    this._shakeDuration = 0;
    this._shakeIntensity = 0;
  }

  /**
   * Spawn a burst of pooled particles at (x, y) in canvas coordinates.
   */
  burst(x, y, {
    count = 10,
    color = '#4F7DF3',
    speed = 120,
    size = 4,
    life = 0.45,
    gravity = 220
  } = {}) {
    if (this._reducedMotion) return;
    const actualCount = Math.min(count, 20);
    for (let i = 0; i < actualCount; i++) {
      if (this._particles.length >= MAX_PARTICLES) {
        const recycled = this._particles.shift();
        this._pool.push(recycled);
      }
      const p = this._pool.pop() || {};
      const angle = (Math.PI * 2 * i) / actualCount + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.life = life * (0.75 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.color = Array.isArray(color) ? color[i % color.length] : color;
      p.gravity = gravity;
      this._particles.push(p);
    }
  }

  /**
   * Spawn a floating text / score popup on canvas.
   */
  popup(x, y, text, { color = '#F5F7FA', life = 0.7, vy = -48, fontSize = 14 } = {}) {
    if (this._popups.length >= MAX_POPUPS) {
      this._popups.shift();
    }
    this._popups.push({
      x,
      y,
      text: String(text),
      color,
      life: this._reducedMotion ? Math.min(life, 0.35) : life,
      maxLife: life,
      vy: this._reducedMotion ? 0 : vy,
      fontSize
    });
  }

  /**
   * Trigger a lightweight screen shake.
   */
  shake(intensity = 5, duration = 0.18) {
    if (this._reducedMotion) return;
    this._shakeIntensity = Math.min(12, Math.max(1, intensity));
    this._shakeDuration = duration;
    this._shakeTime = duration;
  }

  update(dt) {
    if (this._shakeTime > 0) {
      this._shakeTime = Math.max(0, this._shakeTime - dt);
    }

    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this._pool.push(p);
        this._particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this._popups.length - 1; i >= 0; i--) {
      const pop = this._popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this._popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
    }
  }

  /**
   * Apply current shake offset to canvas 2D context (pair with ctx.restore()).
   */
  applyShake(ctx) {
    ctx.save();
    if (this._shakeTime > 0 && this._shakeDuration > 0) {
      const factor = this._shakeTime / this._shakeDuration;
      const dx = (Math.random() * 2 - 1) * this._shakeIntensity * factor;
      const dy = (Math.random() * 2 - 1) * this._shakeIntensity * factor;
      ctx.translate(dx, dy);
    }
  }

  render(ctx) {
    for (let i = 0; i < this._particles.length; i++) {
      const p = this._particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < this._popups.length; i++) {
      const pop = this._popups[i];
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pop.color;
      ctx.font = `700 ${pop.fontSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    ctx.globalAlpha = 1;
  }
}
