# Design Decisions — CIS045-3 Four Themes

This document summarizes the key architectural decisions and trade-offs across the four assignment themes.

## 1. Software Design Principles (Low Coupling & High Cohesion)
- **Layered MVC + Service Boundaries:** Domain logic (`src/model/`) has zero DOM or network dependencies, allowing 34 Node.js unit tests to run directly without a browser. Rendering (`src/view/`) and external I/O (`src/services/`) are separated from simulation.
- **Composition Root & Dependency Injection (`src/main.js`):** Concrete services (`FirebaseAuthService` vs `MockAuthService`, `FirebasePlayerStore` vs `LocalPlayerStore`, `HttpFishService` vs `MockFishService`, `HybridRoomService` vs `MockRoomService`) are instantiated in one place based on `CONFIG.USE_MOCKS` (`src/config.js`) and injected into controllers.
- **Alternative Considered:** Using global singletons or importing Firebase directly inside `Arena.js` or `RespawnController.js` would be quicker initially, but would create tight coupling and make offline testing and future backend replacement much harder.

## 2. Event-Driven Programming
- **Publish/Subscribe (`src/core/EventBus.js` + `src/core/Events.js`):** Rather than holding direct references between `Arena`, `HudView`, `PuzzleView`, and `GameModel`, components emit frozen event constants (`MERMAID_DEFEATED`, `PEARL_COLLECTED`, `PUZZLE_LOADED`, `GAME_OVER`).
- **Finite State Machine (`src/core/StateMachine.js`):** `RespawnController` pairs `EventBus` events with an explicit FSM (`playing` -> `counting` -> `playing` or `gameover`) using transition guards (`isCorrect === true` / `false`), preventing invalid double-submissions or timer races.
- **DOM & Cloud Event Sources:** `InputController` normalizes keyboard/mouse DOM events, `loading.js` dispatches `CustomEvent`s (`game:start`, `room:join`, `room:created`), and Firebase uses observer callbacks (`onAuthStateChanged`, `onValue`).
- **Trade-off:** Event-driven flows decouple modules cleanly, though debugging call chains requires disciplined event naming via `Events.js`.

## 3. Interoperability
- **External Fish Game API (`HttpFishService.js`):** Integrates `https://marcconrad.com/uob/fish/api.php` over HTTP/JSON with an `AbortController` timeout (`4000ms`), retry logic, an adapter (`mapApiResponseToPuzzle`) that normalizes `question`/`image` and `fish`/`solution`/`count` fields, and graceful degradation to `MockFishService`.
- **CORS Proxy & Local Relay (`dev_server.py`):** Browser `fetch()` requests to third-party origins can encounter CORS restrictions, so `HttpFishService` first calls `/api/fish` on `dev_server.py` (which fetches the upstream API server-side) before trying direct fetch or offline fallback.
- **Firebase SDK & UI Libraries:** Integrates Firebase JS SDK v10.12.2 (Auth, Firestore, Realtime DB) and GSAP/Lenis via CDN in `index.html`.
- **Multiplayer Sync (`HybridRoomService.js`):** Combines HTTP polling (`/api/room/*`), `BroadcastChannel`, `localStorage` events, and Firebase Realtime Database so both same-browser tabs and separate machines can sync room state. Trade-off: HTTP polling has higher overhead than dedicated WebSockets, so Firebase RTDB `onValue` listeners handle real-time cloud push when online.

## 4. Virtual Identity & Security
- **Managed Identity (`FirebaseAuthService.js`):** Uses Firebase Authentication (Email/Password and Anonymous sign-in) to manage password hashing, credential verification, and session persistence without storing plaintext passwords in application storage.
- **UID-Scoped Persistence & Authorization:** Authenticated `uid` values key player profiles in Cloud Firestore (`players/{uid}` in `FirebasePlayerStore.js`) and room entries in Realtime Database (`rooms/{roomId}/players/{uid}` in `HybridRoomService.js`), governed by `firestore.rules` and `database.rules.json` (`auth != null && auth.uid === $uid`).
- **Defensive Output & Validation:** Registration validates email syntax, display name length, and minimum 8-character passwords (`src/loading.js`). Leaderboard rows render usernames via `textContent` rather than `innerHTML` to prevent HTML/XSS injection.
- **Honest Critique & Alternatives:** An alternative approach is a custom backend using server-side sessions, HTTP-only `Secure` cookies, and `bcrypt`/`argon2` password hashing, or OAuth2/Google Sign-In. A known limitation of the current local fallback (`dev_server.py` `/api/players/*`) is that it does not verify Firebase ID tokens when running purely offline, whereas production Firestore/RTDB access is protected by Firebase Auth rules.
