# Code Provenance, External Software & AI Usage Log (CIS045-3 Assignment 1)

In accordance with the CIS045-3 assignment brief, this document (together with `@references` comments at the top of every source file) clearly identifies what was created/customized by the student, what comes from external third-party software/APIs, and where generative AI was used to assist with code.

## 1. Student Design, Configuration & Modifications
- **Game Concept & Visual Assets:** Original game concept (*Angry Mermaids*), hero video (`Home Screen.mp4`), arena background (`INGAMEBACKGROUND.jpeg`), and mermaid sprite sheets (`mermaid-1..7.png`, `Mermaids (1..7).jpg`).
- **Cloud & API Configuration (`src/config.js`):** Configured Firebase project (`anrgymermaids` — Auth, Firestore, Realtime Database), `USE_MOCKS: false`, and live Marc Conrad Fish Game API integration.
- **Tuning, Integration & Fixes:** Tuned combat/movement parameters (`Mermaid.js`, `config.js`), tested and directed fixes for UID-based scoring (`Arena.js`, `GameModel.js`), duplicate save prevention (`main.js`), XSS-safe leaderboard DOM rendering (`loading.js`), and Firestore security rules (`firestore.rules`).
- **Architecture Review & Video Presentation:** Reviewed all modules, verified all 34 unit tests (`tests/*.test.js`), and produced the original video walkthrough in the student's own voice.

## 2. External Third-Party Software & Web Services Used
- **Marc Conrad Fish Game API:** `https://marcconrad.com/uob/fish/api.php` (docs: `https://marcconrad.com/uob/fish/doc.php`) — consumed via `src/services/HttpFishService.js` and proxied via `dev_server.py`.
- **Firebase JS SDK v10.12.2 (Google CDN):** `firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js`, `firebase-database.js` — used in `FirebaseAuthService.js`, `FirebasePlayerStore.js`, and `HybridRoomService.js`.
- **GSAP & ScrollTrigger 3.12.5 (GreenSock CDN)** and **Lenis 1.0.42 (jsDelivr CDN):** Loaded in `index.html` and used in `src/loading.js` (`initParallax`) for landing-page scroll animations.
- **Platform Runtimes:** Python 3 standard library (`http.server`, `socketserver`, `urllib.request`, `json` in `dev_server.py`) and Node.js built-in test runner (`node:test`, `node:assert/strict` in `tests/*.test.js`).

## 3. AI-Assisted Code Log (Per File)

| File | What was generated | Source | What student changed |
|---|---|---|---|
| `src/config.js` | Tunable game parameters and Firebase credentials | Claude Sonnet / Gemini | Configured with user Firebase project credentials |
| `src/core/EventBus.js` | Observer pattern implementation | Claude Sonnet | Reviewed |
| `src/core/Events.js` | Event constant registry | Claude Sonnet | Reviewed |
| `src/core/StateMachine.js` | Reusable FSM with timed transitions and guards | Claude Sonnet | Reviewed |
| `src/model/Mermaid.js` | Combatant entity (health, power, knife damage, growth) | Claude Sonnet / Gemini | Reviewed & tuned movement speeds |
| `src/model/AiBrain.js` | FSM AI decision-maker (Wander, Chase, Flee, Attack) | Claude Sonnet / Gemini | Reviewed |
| `src/model/Arena.js` | 2D World space, boundaries, knife collision, pearls, remote sync | Claude Sonnet / Gemini | Reviewed |
| `src/model/GameModel.js` | Score, kills, and game phase session manager | Claude Sonnet / Gemini | Reviewed |
| `src/services/AuthService.js` | Abstract authentication interface | Claude Sonnet | Reviewed |
| `src/services/MockAuthService.js` | localStorage mock auth for offline development | Claude Sonnet | Reviewed |
| `src/services/FirebaseAuthService.js` | Firebase Auth (email+password) via CDN modular SDK | Claude Sonnet / Gemini | Reviewed |
| `src/services/PlayerStore.js` | Abstract persistence interface for scores | Claude Sonnet | Reviewed |
| `src/services/LocalPlayerStore.js` | localStorage mock store | Claude Sonnet | Reviewed |
| `src/services/FirebasePlayerStore.js` | Cloud Firestore player profile & leaderboard storage (with local REST/localStorage fallbacks) | Claude Sonnet / Gemini | Reviewed |
| `src/services/FishService.js` | Abstract Fish API interface | Claude Sonnet | Reviewed |
| `src/services/HttpFishService.js` | HTTP client with AbortController timeout & retry | Claude Sonnet / Gemini | Reviewed |
| `src/services/MockFishService.js` | Offline SVG fish puzzle fallback | Claude Sonnet | Reviewed |
| `src/services/RoomService.js` | Abstract multiplayer room interface | Claude Sonnet / Gemini | Reviewed |
| `src/services/HybridRoomService.js` | Multi-transport room service (BroadcastChannel + localStorage + Firebase) | Claude Sonnet / Gemini | Reviewed & tested |
| `src/services/MockRoomService.js` | BroadcastChannel local multi-window sync | Claude Sonnet / Gemini | Reviewed |
| `src/controller/InputController.js` | Keyboard & mouse input handler | Claude Sonnet / Gemini | Reviewed |
| `src/controller/GameController.js` | Fixed timestep loop & multiplayer synchronizer | Claude Sonnet / Gemini | Reviewed |
| `src/controller/RespawnController.js` | 10s countdown & Fish puzzle state machine | Claude Sonnet / Gemini | Reviewed |
| `src/view/ArenaView.js` | Canvas renderer, 1080p fit, Mermaids.jpg character rendering, knife slash arcs, swimming fish health particles | Claude Sonnet / Gemini | Reviewed & tested |
| `src/view/HudView.js` | Live health, power level, score, kill feed | Claude Sonnet / Gemini | Reviewed |
| `src/view/PuzzleView.js` | 10s countdown bar and fish counting modal | Claude Sonnet / Gemini | Reviewed |
| `src/loading.js` | Parallax hero initialization and Auth/Dashboard UI | Claude Sonnet / Gemini | Reviewed |
| `index.html` | HTML markup, video background, and canvas layer | Claude Sonnet / Gemini | Reviewed |
| `css/style.css` | Complete stylesheet for parallax, dashboard, HUD, and modal | Claude Sonnet / Gemini | Reviewed |
| `database.rules.json` | Firebase Realtime Database security rules | Claude Sonnet / Gemini | Reviewed |
| `firestore.rules` | Cloud Firestore security rules for `players/{uid}` | Gemini | Reviewed |
| `dev_server.py` | Local Python HTTP relay, persistent DB fallback, and `/api/fish` CORS proxy | Gemini | Reviewed & tested |
| `netlify.toml` | Netlify static publish + `/api/fish` redirect configuration | Gemini | Reviewed |
| `netlify/functions/fish-proxy.js` | Netlify serverless CORS proxy for the Marc Conrad Fish Game API | Gemini | Reviewed & syntax-checked |

