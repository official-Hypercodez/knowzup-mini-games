/**
 * React Native WebView Communication Bridge
 * Handles outbound events to React Native and inbound messages from React Native.
 * Never grants rewards without a confirmed REWARDED_AD_RESULT ("rewarded") message.
 */

const VALID_AD_STATUSES = new Set(['rewarded', 'not-rewarded', 'unavailable']);
const REQUEST_TIMEOUT_MS = 90000;

function generateRequestId(gameId = 'app') {
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `kz-${gameId}-${Date.now()}-${rand}`;
}

class WebViewBridge {
  constructor() {
    this._pendingRewardRequests = new Map();
    this._processedRequestIds = new Set();
    this._listeners = new Map();
    this._boundOnMessage = this._handleIncomingMessage.bind(this);
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;
    window.addEventListener('message', this._boundOnMessage);
    document.addEventListener('message', this._boundOnMessage);
  }

  destroy() {
    if (!this._initialized) return;
    window.removeEventListener('message', this._boundOnMessage);
    document.removeEventListener('message', this._boundOnMessage);
    this._pendingRewardRequests.forEach((entry) => clearTimeout(entry.timer));
    this._pendingRewardRequests.clear();
    this._listeners.clear();
    this._initialized = false;
  }

  isNativeAvailable() {
    return Boolean(
      typeof window !== 'undefined' &&
      window.ReactNativeWebView &&
      typeof window.ReactNativeWebView.postMessage === 'function'
    );
  }

  on(eventType, handler) {
    if (typeof handler !== 'function') return () => {};
    if (!this._listeners.has(eventType)) {
      this._listeners.set(eventType, new Set());
    }
    const set = this._listeners.get(eventType);
    set.add(handler);
    return () => set.delete(handler);
  }

  _emit(eventType, data) {
    const handlers = this._listeners.get(eventType);
    if (!handlers) return;
    handlers.forEach((fn) => {
      try {
        fn(data);
      } catch (err) {
        console.error('[WebViewBridge] Listener error:', err);
      }
    });
  }

  sendEvent(type, payload = {}) {
    if (typeof type !== 'string' || !type) return false;
    const message = {
      type,
      timestamp: Date.now(),
      ...payload
    };

    if (!this.isNativeAvailable()) {
      return false;
    }

    try {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
      return true;
    } catch (err) {
      console.warn('[WebViewBridge] Failed to postMessage:', err);
      return false;
    }
  }

  requestRewardedAd({ gameId, action, payload = {} }) {
    if (!gameId || !action) {
      return Promise.resolve({
        status: 'unavailable',
        reason: 'invalid-request'
      });
    }

    // Prevent concurrent pending ad requests for the same game+action
    for (const pending of this._pendingRewardRequests.values()) {
      if (pending.gameId === gameId && pending.action === action) {
        return pending.promise;
      }
    }

    if (!this.isNativeAvailable()) {
      return Promise.resolve({
        status: 'unavailable',
        reason: 'bridge-unavailable'
      });
    }

    const requestId = generateRequestId(gameId);

    let resolveFn;
    const promise = new Promise((resolve) => {
      resolveFn = resolve;
    });

    const timer = setTimeout(() => {
      if (this._pendingRewardRequests.has(requestId)) {
        this._pendingRewardRequests.delete(requestId);
        resolveFn({
          status: 'unavailable',
          requestId,
          reason: 'timeout'
        });
      }
    }, REQUEST_TIMEOUT_MS);

    this._pendingRewardRequests.set(requestId, {
      gameId,
      action,
      promise,
      resolve: resolveFn,
      timer
    });

    const sent = this.sendEvent('REQUEST_REWARDED_AD', {
      requestId,
      gameId,
      action,
      payload
    });

    if (!sent) {
      clearTimeout(timer);
      this._pendingRewardRequests.delete(requestId);
      resolveFn({
        status: 'unavailable',
        requestId,
        reason: 'post-failed'
      });
    }

    return promise;
  }

  hasPendingRewardRequest(gameId) {
    for (const pending of this._pendingRewardRequests.values()) {
      if (!gameId || pending.gameId === gameId) return true;
    }
    return false;
  }

  _handleIncomingMessage(event) {
    let data = event?.data;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        return; // Ignore non-JSON messages from unrelated scripts/extensions
      }
    }

    if (!data || typeof data !== 'object' || typeof data.type !== 'string') {
      return;
    }

    if (data.type === 'REWARDED_AD_RESULT') {
      this._handleRewardedAdResult(data);
      return;
    }

    if (data.type === 'REQUEST_BACK' || data.type === 'ANDROID_BACK') {
      this._emit('BACK_PRESSED', data);
      return;
    }

    this._emit(data.type, data);
  }

  _handleRewardedAdResult(data) {
    const { requestId, status } = data;
    if (typeof requestId !== 'string' || !VALID_AD_STATUSES.has(status)) {
      return;
    }

    // Ignore duplicate confirmations
    if (this._processedRequestIds.has(requestId)) {
      return;
    }

    const pending = this._pendingRewardRequests.get(requestId);
    if (!pending) {
      return;
    }

    this._processedRequestIds.add(requestId);
    clearTimeout(pending.timer);
    this._pendingRewardRequests.delete(requestId);

    if (status === 'rewarded') {
      const reward = data.reward && typeof data.reward === 'object'
        ? data.reward
        : { type: pending.action, amount: 1 };
      pending.resolve({
        status: 'rewarded',
        requestId,
        reward
      });
    } else if (status === 'not-rewarded') {
      pending.resolve({
        status: 'not-rewarded',
        requestId,
        reason: typeof data.reason === 'string' ? data.reason : 'closed'
      });
    } else {
      pending.resolve({
        status: 'unavailable',
        requestId,
        reason: typeof data.reason === 'string' ? data.reason : 'unavailable'
      });
    }
  }
}

export const webviewBridge = new WebViewBridge();
