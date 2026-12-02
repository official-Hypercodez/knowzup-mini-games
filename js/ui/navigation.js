/**
 * Navigation & View Switching Controller
 * Manages Store <-> Fullscreen Game View transitions and top-bar controls.
 */
import { router } from '../router.js';
import { gameEngine } from '../game-engine.js';
import { audioManager } from '../audio-manager.js';

const storeView = document.getElementById('store-view');
const gameView = document.getElementById('game-view');
const gameTopbarTitle = document.getElementById('game-topbar-title');
const backBtn = document.getElementById('game-back-btn');
const restartBtn = document.getElementById('game-restart-btn');
const pauseBtn = document.getElementById('game-pause-btn');
const gameSettingsBtn = document.getElementById('game-settings-btn');

export function showStoreView() {
  document.body.classList.remove('is-game-active');
  if (gameView) gameView.hidden = true;
  if (storeView) storeView.hidden = false;
}

export function showGameView(gameTitle = 'Game') {
  document.body.classList.add('is-game-active');
  if (gameTopbarTitle) gameTopbarTitle.textContent = gameTitle;
  if (storeView) storeView.hidden = true;
  if (gameView) gameView.hidden = false;
  updatePauseButtonIcon(false);
}

export function updatePauseButtonIcon(isPaused) {
  if (!pauseBtn) return;
  pauseBtn.setAttribute('aria-label', isPaused ? 'Resume game' : 'Pause game');
  pauseBtn.replaceChildren();
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (isPaused) {
    const poly = document.createElementNS(svgNS, 'polygon');
    poly.setAttribute('points', '6 4 20 12 6 20 6 4');
    svg.appendChild(poly);
  } else {
    const r1 = document.createElementNS(svgNS, 'rect');
    r1.setAttribute('x', '6');
    r1.setAttribute('y', '4');
    r1.setAttribute('width', '4');
    r1.setAttribute('height', '16');
    const r2 = document.createElementNS(svgNS, 'rect');
    r2.setAttribute('x', '14');
    r2.setAttribute('y', '4');
    r2.setAttribute('width', '4');
    r2.setAttribute('height', '16');
    svg.append(r1, r2);
  }
  pauseBtn.appendChild(svg);
}

export function bindNavigationControls({ onOpenSettings }) {
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      audioManager.play('click');
      router.navigateHome();
    });
  }

  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      audioManager.play('click');
      gameEngine.restart();
      updatePauseButtonIcon(false);
    });
  }

  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      audioManager.play('click');
      const paused = gameEngine.togglePause();
      updatePauseButtonIcon(paused);
    });
  }

  if (gameSettingsBtn && typeof onOpenSettings === 'function') {
    gameSettingsBtn.addEventListener('click', () => {
      audioManager.play('click');
      const wasPaused = gameEngine.isPaused();
      if (!wasPaused) {
        gameEngine.pause();
        updatePauseButtonIcon(true);
      }
      onOpenSettings({
        onClose: () => {
          if (!wasPaused) {
            gameEngine.resume();
            updatePauseButtonIcon(false);
          }
        }
      });
    });
  }
}
