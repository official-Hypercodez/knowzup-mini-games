/**
 * Accessible Settings & Dialog Modal
 */
import { storage } from '../storage.js';
import { audioManager } from '../audio-manager.js';
import { showToast } from './toast.js';

const modalRoot = document.getElementById('modal-root');

export function closeModal() {
  if (!modalRoot) return;
  modalRoot.hidden = true;
  modalRoot.replaceChildren();
}

function createSwitchRow({ id, title, subtitle, checked, onChange }) {
  const row = document.createElement('div');
  row.className = 'setting-row';

  const labelWrap = document.createElement('div');
  labelWrap.className = 'setting-label';

  const strong = document.createElement('strong');
  strong.textContent = title;
  const span = document.createElement('span');
  span.textContent = subtitle;

  labelWrap.append(strong, span);

  const switchLabel = document.createElement('label');
  switchLabel.className = 'switch';
  switchLabel.setAttribute('for', id);

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.checked = Boolean(checked);
  input.addEventListener('change', () => onChange(input.checked));

  const track = document.createElement('span');
  track.className = 'switch-track';

  switchLabel.append(input, track);
  row.append(labelWrap, switchLabel);
  return row;
}

export function openSettingsModal({ onResetData, onClose } = {}) {
  if (!modalRoot) return;
  const current = storage.getSettings();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeModal();
      if (typeof onClose === 'function') onClose();
    }
  });

  const sheet = document.createElement('div');
  sheet.className = 'modal-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', 'settings-modal-title');

  const header = document.createElement('div');
  header.className = 'modal-header';

  const title = document.createElement('h2');
  title.id = 'settings-modal-title';
  title.className = 'modal-title';
  title.textContent = 'Settings';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn';
  closeBtn.setAttribute('aria-label', 'Close settings');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => {
    closeModal();
    if (typeof onClose === 'function') onClose();
  });

  header.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'modal-body';

  body.appendChild(
    createSwitchRow({
      id: 'setting-sound',
      title: 'Sound Effects',
      subtitle: 'Play UI and game action sounds',
      checked: current.soundEnabled,
      onChange: (enabled) => {
        storage.updateSettings({ soundEnabled: enabled });
        audioManager.setMute(!enabled);
        if (enabled) audioManager.play('click');
      }
    })
  );

  body.appendChild(
    createSwitchRow({
      id: 'setting-music',
      title: 'Background Music',
      subtitle: 'Play ambient audio when supported by a game',
      checked: current.musicEnabled,
      onChange: (enabled) => {
        storage.updateSettings({ musicEnabled: enabled });
        audioManager.setMusicEnabled(enabled);
      }
    })
  );

  // Volume slider row
  const volRow = document.createElement('div');
  volRow.className = 'setting-row';
  const volLabel = document.createElement('div');
  volLabel.className = 'setting-label';
  const volTitle = document.createElement('strong');
  volTitle.textContent = 'Audio Volume';
  const volSub = document.createElement('span');
  volSub.textContent = `${Math.round(current.volume * 100)}%`;
  volLabel.append(volTitle, volSub);

  const volInput = document.createElement('input');
  volInput.type = 'range';
  volInput.min = '0';
  volInput.max = '100';
  volInput.value = String(Math.round(current.volume * 100));
  volInput.setAttribute('aria-label', 'Audio volume');
  volInput.style.width = '120px';
  volInput.addEventListener('input', () => {
    const vol = Number(volInput.value) / 100;
    volSub.textContent = `${volInput.value}%`;
    storage.updateSettings({ volume: vol });
    audioManager.setVolume(vol);
  });

  volRow.append(volLabel, volInput);
  body.appendChild(volRow);

  // Clear local data button
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-secondary btn-block';
  resetBtn.textContent = 'Reset Local Scores & History';
  resetBtn.addEventListener('click', () => {
    storage.clearAll();
    audioManager.setMute(false);
    audioManager.setVolume(0.8);
    showToast('Local scores and recent history cleared.', 'success');
    closeModal();
    if (typeof onResetData === 'function') onResetData();
    if (typeof onClose === 'function') onClose();
  });

  body.appendChild(resetBtn);
  sheet.append(header, body);
  backdrop.appendChild(sheet);

  modalRoot.replaceChildren(backdrop);
  modalRoot.hidden = false;
  closeBtn.focus();
}
