# Mermaid Arena

> **Live Game (Netlify):** https://angrymermaid.netlify.app/  
> **CIS045-3 Distributed Service Architectures — Assignment 1**  
> An underwater arena battle game built with plain HTML, CSS, and vanilla JavaScript ES modules.

---

## Project Overview

**Mermaid Arena** (codename: *Angry Mermaids*) is a top-down underwater arena fighter.  
Each mermaid carries a knife, battles AI opponents, and grows stronger by defeating enemies.  
A unique **Fish API respawn mechanic** ties the game into a real external web service:  
when the player is defeated, they must count fish in a puzzle image within 10 seconds to respawn.

| Item | Detail |
|------|--------|
| Unit | CIS045-3 — Distributed Service Architectures, 60% coursework |
| Four Themes | Software design principles · Event-driven programming · Interoperability · Virtual identity |
| Deadline | **04/12/2026 before 10:00** |
| Fish API | <https://marcconrad.com/uob/fish/api.php> |

---

## How to Run

**No build step. No npm install. Start the included Python local server:**

```bash
python dev_server.py
# Then open http://localhost:3000
```

> [!IMPORTANT]
> Use `python dev_server.py` rather than opening `index.html` via `file://` or a generic static server. `dev_server.py` serves the ES modules and provides `/api/fish` (CORS proxy for the Marc Conrad Fish Game API), `/api/room/*` (1v1 multiplayer relay), and `/api/players/*` / `/api/leaderboard` local fallbacks.

---

## Configuration Modes

All tunable values and feature flags live in **[`src/config.js`](src/config.js)**.

### Mock Mode (offline development)

```js
// src/config.js
export const CONFIG = Object.freeze({
  USE_MOCKS: true,   // offline mode: uses MockAuthService + LocalPlayerStore + MockFishService
  ...
});
```

- Login / Register works with any email + password ≥ 8 chars (stored in `localStorage`)
- Scores saved to `localStorage` and local `dev_server.py` endpoints
- Fish puzzles served from a local SVG mock (`MockFishService`, no network needed)

### Real Mode (current default — Firebase + Live Fish API)

```js
USE_MOCKS: false,
FISH_API_URL: 'https://marcconrad.com/uob/fish/api.php',
FIREBASE: {
  apiKey: 'YOUR_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  databaseURL: 'https://YOUR_PROJECT-default-rtdb.firebaseio.com',
  projectId: 'YOUR_PROJECT',
  ...
},
```

With `USE_MOCKS: false` (currently enabled in `src/config.js`), the app uses Firebase Authentication, Cloud Firestore (`players`), Firebase Realtime Database (`rooms`), and the live Marc Conrad Fish Game API.

---

## Folder Structure

```
mermaid-arena/
  index.html                       # Entry point — loads CDN libs (GSAP, Lenis) + src/main.js
  dev_server.py                    # Local HTTP server + Fish API CORS proxy + room/DB relay
  database.json                    # Local player data used by dev_server.py
  firestore.rules                  # Cloud Firestore security rules for players collection
  database.rules.json              # Firebase Realtime Database security rules for rooms
  netlify.toml                     # Netlify static publish + Fish API redirect
  netlify/functions/
    fish-proxy.js                  # Netlify serverless Fish API CORS proxy
  Home Screen.mp4                  # Landing-screen hero video
  INGAMEBACKGROUND.jpeg            # Underwater arena background
  mermaid-1.png ... mermaid-7.png  # Mermaid character sprites
  css/style.css                    # All styles (parallax, auth card, dashboard, HUD, modal)
  src/
    main.js                        # Composition root — dependency injection
    config.js                      # All tunables + USE_MOCKS flag + API/Firebase config
    loading.js                     # Parallax hero init + auth/dashboard/leaderboard/room UI
    core/
      EventBus.js                  # Observer pattern — publish / subscribe
      Events.js                    # Central registry of all event name constants
      StateMachine.js              # Reusable FSM with guards, entry/exit, timers
    model/                         # Game entities & arena simulation — no DOM, testable in Node
      Mermaid.js
      AiBrain.js
      Arena.js
      GameModel.js
    services/                      # External-world interfaces + real/mock implementations
      FishService.js               # Interface: getPuzzle, checkAnswer
      HttpFishService.js           # Real Fish API (fetch + timeout + retry + mapper)
      MockFishService.js           # Offline SVG puzzles
      AuthService.js               # Interface: register, login, logout, onAuthChange
      FirebaseAuthService.js       # Firebase Authentication (email/password + anonymous)
      MockAuthService.js           # localStorage auth (mock)
      PlayerStore.js               # Interface: loadProfile, saveScore, topScores
      FirebasePlayerStore.js       # Cloud Firestore player store + local fallbacks
      LocalPlayerStore.js          # localStorage/REST implementation (mock)
      RoomService.js               # Interface: createRoom, joinRoom, publishState, onRemoteState, leaveRoom
      HybridRoomService.js         # Multi-transport sync (REST relay + BroadcastChannel + localStorage + Firebase RTDB)
      MockRoomService.js           # BroadcastChannel local multi-tab sync (mock)
    controller/                    # Wires input & events → model → views/services
      GameController.js
      RespawnController.js
      InputController.js
    view/                          # Canvas + HUD + Puzzle modal renderers
      ArenaView.js
      HudView.js
      PuzzleView.js
  tests/
    eventbus.test.js
    statemachine.test.js
    mermaid.test.js
    arena.test.js
    gamemodel.test.js
    respawn.test.js
    mapper.test.js
  README.md
  AI_USAGE.md
```

---

## Running Tests

Tests use the **built-in Node.js test runner** — no extra packages needed.

```bash
node --test tests/*.test.js
```

Run a single test file:

```bash
node --test tests/eventbus.test.js
```

> [!NOTE]
> Game logic (EventBus, StateMachine, Mermaid, Arena) is designed to run in **Node without a DOM**  
> so tests are fast and require no browser environment.

---

## Deployment Notes

If deploying to Netlify, [netlify.toml](netlify.toml) publishes `.` and redirects `/api/fish` to [netlify/functions/fish-proxy.js](netlify/functions/fish-proxy.js) so the Marc Conrad Fish Game API works without browser CORS issues. Firebase Auth, Cloud Firestore, and Firebase Realtime Database handle authentication, score persistence, and cross-device 1v1 room sync directly from the browser. When running locally, `python dev_server.py` provides `/api/fish`, `/api/room/*`, and `/api/players/*`.

---

## AI Usage

See [`AI_USAGE.md`](AI_USAGE.md) for a full log of all AI-generated and AI-assisted code, with citations and review notes, as required by the CIS045-3 brief.
