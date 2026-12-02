/**
 * Lightweight Toast Notification Manager
 */
const container = document.getElementById('toast-container');

export function showToast(message, variant = 'default', durationMs = 2600) {
  if (!container || !message) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  if (variant === 'success' || variant === 'warning' || variant === 'danger') {
    toast.classList.add(`toast-${variant}`);
  }
  toast.setAttribute('role', 'status');

  const text = document.createElement('span');
  text.textContent = message;
  toast.appendChild(text);

  container.appendChild(toast);

  // Limit visible toasts to 3
  while (container.children.length > 3) {
    container.firstElementChild?.remove();
  }

  window.setTimeout(() => {
    toast.remove();
  }, durationMs);
}
