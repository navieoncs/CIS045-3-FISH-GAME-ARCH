# Design Decisions — CIS045-3 Four Themes

## 1. Software Design Principles (Low Coupling & High Cohesion)
- **Layered MVC + Service Boundaries:** Domain logic (`src/model/`) has zero DOM or network dependencies, allowing 34 Node.js unit tests to run directly without a browser. Rendering (`src/view/`) and external I/O (`src/services/`) are separated from simulation.
- **Composition Root & Dependency Injection (`src/main.js`):** Concrete services (`FirebaseAuthService` vs `MockAuthService`, `FirebasePlayerStore` vs `LocalPlayerStore`, `HttpFishService` vs `MockFishService`, `HybridRoomService` vs `MockRoomService`) are instantiated in one place based on `CONFIG.USE_MOCKS` (`src/config.js`) and injected into controllers.
- **Alternative Considered:** Using global singletons or importing Firebase directly inside `Arena.js` or `RespawnController.js` would be quicker initially, but would create tight coupling and make offline testing and future backend replacement much harder.

## 2. Event-Driven Programming
- **Publish/Subscribe (`src/core/EventBus.js` + `src/core/Events.js`):** Components emit frozen event constants (`MERMAID_DEFEATED`, `PEARL_COLLECTED`, `PUZZLE_LOADED`, `GAME_OVER`) instead of holding direct references between `Arena`, `HudView`, `PuzzleView`, and `GameModel`.
- **Finite State Machine (`src/core/StateMachine.js`):** `RespawnController` pairs `EventBus` events with an explicit FSM (`playing` -> `counting` -> `playing` or `gameover`) using transition guards (`isCorrect === true` / `false`).
- **DOM & Cloud Event Sources:** `InputController` caches mouse movement and emits discrete attack/dash events; `GameController` drives a fixed-timestep `requestAnimationFrame` loop; Firebase uses observer callbacks (`onAuthStateChanged`, `onValue`).

## 3. Interoperability
- **External Fish Game API (`HttpFishService.js`):** Integrates `https://marcconrad.com/uob/fish/api.php` over HTTP/JSON with an `AbortController` timeout (`4000ms`), retry logic, `mapApiResponseToPuzzle()` schema normalization, and `MockFishService` fallback.
- **CORS Proxy (`dev_server.py` & `netlify/functions/fish-proxy.js`):** Calls `/api/fish` server-side to avoid browser CORS blocks against `marcconrad.com`.
- **Firebase SDK & UI Libraries:** Integrates Firebase JS SDK v10.12.2 (Auth, Firestore, Realtime DB) and GSAP/Lenis via CDN in `index.html`.
- **Multiplayer Sync (`HybridRoomService.js`):** Combines HTTP relay, `BroadcastChannel`, `localStorage`, and Firebase Realtime Database (`onValue` + periodic `get()` resync + single-flight `#flushFirebasePublish()`) with an 80ms snapshot interpolation buffer in `Arena.js`.

## 4. Virtual Identity & Security
- **Managed Identity (`FirebaseAuthService.js`):** Uses Firebase Authentication (Email/Password, Google OAuth2 via `GoogleAuthProvider`, and Anonymous sign-in) without storing plaintext passwords in application storage.
- **UID-Scoped Persistence & Authorization:** Authenticated `uid` values key Cloud Firestore profiles (`players/{uid}` in `FirebasePlayerStore.js`) and Realtime Database rooms (`rooms/{roomId}/players/{uid}`), enforced by `firestore.rules` and `database.rules.json`.
- **Defensive Validation & XSS Protection:** Registration validates email syntax and minimum 8-character passwords (`src/loading.js`); leaderboard rows render usernames with `textContent` instead of `innerHTML`.
- **Alternatives & Limitations:** An alternative is a custom backend with server-side sessions, `HttpOnly`/`Secure` cookies, and `bcrypt`/`argon2` hashing. A known limitation is that local fallback endpoints in `dev_server.py` (`/api/players/*`) do not verify Firebase ID tokens offline.
