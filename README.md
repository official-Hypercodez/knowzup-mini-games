# Knowzup Games — HTML5 Mini-Game Engine & Store

A lightweight, mobile-first, dark-mode HTML5 mini-game platform designed to be hosted as a static website and embedded inside a React Native Expo application via `react-native-webview`.

New games can be added by dropping a folder under `games/<id>/` and adding an entry to `data/games.json` — **no Android app rebuild or changes to the store/engine are required**.

---

## Project Structure

```text
knowzup-games/
├── index.html                  # App shell, CSP, store + fullscreen game stage
├── README.md
├── assets/
│   ├── icons/                  # Lightweight SVG icons (logo + game icons)
│   ├── images/                 # Optional local WebP covers
│   └── audio/                  # Optional external audio references
├── css/
│   ├── variables.css           # Dark-mode design tokens & safe-area vars
│   ├── base.css                # Reset, accessibility, reduced-motion
│   ├── layout.css              # Mobile-first container & section layout
│   ├── components.css          # Buttons, badges, modals, toasts, empty states
│   ├── home.css                # Store header, featured card, carousel, grid
│   └── game.css                # Fullscreen 100dvh game stage, top bar, HUD
├── data/
│   └── games.json              # Data-driven game catalog
├── js/
│   ├── app.js                  # Store orchestration & route handling
│   ├── router.js               # Hash SPA router (#/ and #/game/<id>)
│   ├── game-engine.js          # Lifecycle, rAF delta loop, input, VFX, canvas DPR, cleanup
│   ├── vfx-manager.js          # Pooled Canvas particles, screen shake, floating score popups
│   ├── game-registry.js        # Fetches & validates data/games.json
│   ├── game-loader.js          # Lazy CSS & ES module loader per game
│   ├── storage.js              # Versioned localStorage with memory fallback
│   ├── webview-bridge.js       # Isolated React Native WebView & rewarded-ad bridge
│   ├── audio-manager.js        # Per-game audio config + Web Audio API fallback
│   └── ui/
│       ├── game-card.js        # Featured card, game cards, empty states
│       ├── navigation.js       # Store <-> Game view switching & top-bar controls
│       ├── modal.js            # Accessible settings modal
│       └── toast.js            # Toast notifications
└── games/
    ├── brick-breaker/          # Canvas brick breaker + VFX + rewarded extra life
    ├── snake/                  # Canvas Snake + D-pad + swipe + rewarded extra life
    ├── flappy-flight/          # Side-scrolling glider + procedural gates + VFX
    ├── space-shooter/          # Vertical shooter + power-ups + rewarded continue
    ├── endless-runner/         # Double-jump runner + coins + rewarded revive
    ├── 2048/                   # 4x4 swipe puzzle + undo + win/game-over
    ├── minesweeper/            # Multi-size Minesweeper + mobile Flag Mode
    ├── sudoku/                 # Unique-solution 9x9 Sudoku + Notes + Undo/Redo + Hint
    ├── lights-out/             # Solvable 3x3/5x5/7x7 Lights Out + exact Hint
    ├── color-match/            # Stroop reaction game + combo multiplier
    ├── memory-match/           # 3 difficulties, move counter, timer, flip cards
    ├── tic-tac-toe/            # PvP & PvAI (Easy, Medium, Hard Minimax)
    ├── checkers/               # 8x8 Checkers + mandatory captures + Alpha-Beta AI
    ├── connect-four/           # 7x6 Connect Four + Alpha-Beta AI
    ├── rolling-ball/           # Lazy Three.js 3D rolling ball course
    └── cube-runner/            # Lazy Three.js 3D 3-lane endless runner
```

---

## Running Locally

Because the app uses ES modules (`type="module"`) and `fetch('data/games.json')`, serve it over HTTP(S) rather than `file://`:

```bash
# Option 1: Node.js
npx serve .

# Option 2: Python 3
python -m http.server 8080
```

Then open `http://localhost:8080` in Chrome DevTools mobile emulation (e.g., `360x800`) or on your phone over your local network.

---
## Live demo
[Knowzup-mini-games](https://official-hypercodez.github.io/knowzup-mini-games/)

---

## Deploying to Static Hosting

Upload the entire directory as-is to any static host:
- **Cloudflare Pages / Netlify / Vercel**: Set publish directory to `.` (no build step required).
- **GitHub Pages / Amazon S3 + CloudFront**: Upload files with standard MIME types (`application/javascript` for `.js`, `application/json` for `.json`, `image/svg+xml` for `.svg`).
- Ensure HTTPS is enabled so `react-native-webview` on Android does not block mixed content.

---

## Adding a New Game

### 1. Create the game folder

Create `games/<your-game-id>/` with:
- `index.html` (optional deep-link redirect to `../../#/game/<your-game-id>`)
- `game.css` (scoped styles for your game)
- `game.js` (default export implementing the engine lifecycle)

Example `games/tap-target/game.js`:

```js
class TapTargetGame {
  init(context) {
    this.ctx = context;
    this.score = 0;
    // Build DOM or <canvas> inside context.root
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    btn.textContent = 'Tap Me!';
    btn.addEventListener('click', () => {
      this.score += 10;
      this.ctx.audio.play('score');
      this.ctx.storage.setBestScore(this.score);
    });
    this.ctx.root.appendChild(btn);
  }

  start() {
    this.ctx.loop.start((dt) => {
      // Optional frame update using delta time (seconds)
    });
  }

  pause() {}
  resume() {}
  restart() {
    this.score = 0;
  }
  destroy() {
    // Engine automatically cleans up loops, timers, and registered input listeners
  }
}

export default new TapTargetGame();
```

### 2. Register in `data/games.json`

Add an entry to the `"games"` array in `data/games.json`:

```json
{
  "id": "tap-target",
  "name": "Tap Target",
  "description": "Tap the target before time runs out.",
  "category": "Arcade",
  "tags": ["arcade", "reflex"],
  "difficulty": "Easy",
  "icon": "assets/icons/logo.svg",
  "cover": "https://example.com/tap-target-cover.webp",
  "route": "games/tap-target/",
  "featured": false,
  "enabled": true,
  "orientation": "portrait",
  "supportsRewards": false,
  "rewardActions": [],
  "version": 1
}
```

No changes to `index.html`, `js/app.js`, or `js/game-engine.js` are needed.

---

## Game Engine Context API

`init(context)` receives:
- `context.gameId` — String ID from `games.json`
- `context.meta` — Full validated catalog entry
- `context.root` — Isolated DOM container inside the fullscreen stage
- `context.settings` / `context.saveSettings(obj)` — Per-game persisted settings
- `context.storage` — `{ getBestScore, setBestScore, getProgress, setProgress }`
- `context.audio` — `{ play, playMusic, pauseMusic, resumeMusic, stopMusic, isMuted }`
- `context.bridge` — `{ isNativeAvailable, requestRewardedAd, hasPendingRewardRequest, reportProgress, reportGameOver }`
- `context.loop` — `{ start(updateFn), stop() }` (`requestAnimationFrame` with delta time & auto visibility pause)
- `context.input` — `{ on, onSwipe, onResize }` (automatically cleaned up on `destroy`)
- `context.timers` — `{ setTimeout, clearTimeout, setInterval, clearInterval }` (automatically cleaned up on `destroy`)
- `context.canvas` — `{ fitSquare(canvas, containerEl, padding, maxCssSize) }` (DPR-aware responsive canvas)
- `context.lifecycle` — `{ notifyPaused, notifyResumed, showToast, exitGame }`

---

## React Native WebView & Rewarded-Ad Bridge

### Outbound Events (Web -> React Native via `window.ReactNativeWebView.postMessage`)

- `GAME_READY`, `GAME_STARTED`, `GAME_PAUSED`, `GAME_RESUMED`, `GAME_PROGRESS`, `GAME_OVER`, `GAME_EXIT`, `REQUEST_BACK`
- `REQUEST_REWARDED_AD`:
  ```json
  {
    "type": "REQUEST_REWARDED_AD",
    "requestId": "kz-snake-1733130000000-a1b2c3d4",
    "gameId": "snake",
    "action": "extra-life",
    "payload": { "reason": "game-over", "score": 40 }
  }
  ```

### Inbound Events (React Native -> Web via `webViewRef.current.postMessage(...)`)

- **Reward Granted**:
  ```json
  {
    "type": "REWARDED_AD_RESULT",
    "requestId": "kz-snake-1733130000000-a1b2c3d4",
    "status": "rewarded",
    "reward": { "type": "extra-life", "amount": 1 }
  }
  ```
- **Ad Closed Without Reward**:
  ```json
  {
    "type": "REWARDED_AD_RESULT",
    "requestId": "kz-snake-1733130000000-a1b2c3d4",
    "status": "not-rewarded",
    "reason": "closed"
  }
  ```
- **Ad Unavailable**:
  ```json
  {
    "type": "REWARDED_AD_RESULT",
    "requestId": "kz-snake-1733130000000-a1b2c3d4",
    "status": "unavailable"
  }
  ```
- **Android Hardware Back Button**:
  ```json
  { "type": "ANDROID_BACK" }
  ```

### Example Expo (`react-native-webview`) Integration

```tsx
import React, { useRef, useEffect } from 'react';
import { BackHandler } from 'react-native';
import { WebView } from 'react-native-webview';

export function GamesScreen() {
  const webViewRef = useRef<WebView>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      webViewRef.current?.postMessage(JSON.stringify({ type: 'ANDROID_BACK' }));
      return true;
    });
    return () => sub.remove();
  }, []);

  const handleMessage = async (event) => {
    const msg = JSON.parse(event.nativeEvent.data);
    if (msg.type === 'REQUEST_REWARDED_AD') {
      // Show your AdMob RewardedAd here, then respond:
      const earned = await showAdMobRewardedAd();
      webViewRef.current?.postMessage(JSON.stringify({
        type: 'REWARDED_AD_RESULT',
        requestId: msg.requestId,
        status: earned ? 'rewarded' : 'not-rewarded',
        reward: earned ? { type: msg.action, amount: 1 } : undefined
      }));
    } else if (msg.type === 'REQUEST_BACK' && msg.atRoot) {
      // Navigate back in React Navigation
    }
  };

  return (
    <WebView
      ref={webViewRef}
      source={{ uri: 'https://your-static-host.example.com/' }}
      onMessage={handleMessage}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
    />
  );
}
```

---

## External Assets & Licenses

- **Local UI & Game Icons** (`assets/icons/*.svg`): Original vector icons created for Knowzup Games (MIT / free for commercial redistribution with this project).
- **3D Engine** (`games/rolling-ball/`, `games/cube-runner/`): Three.js `0.170.0` (`three.module.js`, MIT License) loaded lazily via `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js` only when a 3D game is opened.
- **Audio**: `js/audio-manager.js` supports per-game `audio.music` and `audio.effects` URLs from `data/games.json` (OGG/MP3) with cooldown throttling and a zero-bundle Web Audio API synthesis fallback (`start`, `jump`, `collision`, `score`, `collectible`, `move`, `match`, `reward`, `victory`, `gameOver`, `click`).

---

## Testing in Android WebView

1. Host the site locally or on HTTPS staging.
2. Point your Expo `WebView` `source={{ uri }}` to the URL (use `adb reverse tcp:8080 tcp:8080` for local testing on a physical Android device).
3. Verify:
   - Store loads with `360px` width, safe-area insets, and no horizontal scroll.
   - All 4 games launch fullscreen, respond to touch/swipe, pause on app background, and clean up on back navigation.
   - Rewarded ad flow in Snake pauses on request, stays blocked if `not-rewarded` or `unavailable`, and grants 1 extra life only on `rewarded`.
