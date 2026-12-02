# Complete First-Class Video Script (9:30 / Max 10:00)

> **Recording Rules from Brief:**
> - Max **10:00** (aim for **9:00–9:30** so you have a safe buffer).
> - **Your own voice**, one continuous take or minimal editing, **no AI voice/video**.
> - Start with a **short live demo**, then walk through **all 4 themes** in code — **critically discussing, justifying choices, and comparing alternative approaches** (this is what separates **70%+ First Class** from 60–69% 2:1).

---

## 0:00 – 1:30 | Live System Demonstration
**SHOW ON SCREEN:** Browser at `http://localhost:3000` (or your live Netlify URL).

1. **Landing & Auth:**
   - Click **Click to Enter** (`#scroll-cta`) to scroll smoothly to the Auth card.
   - Mention you support **Email/Password**, **Google OAuth**, and **Anonymous Guest** login; log in (or use Google/registered account) to open the **Player Dashboard** and click **Leaderboard**.
2. **Solo Arena & Fish API Respawn:**
   - Click **Solo Arena**. Swim with the mouse, right-click/`Shift` to boost, eat swimming fish to heal/score, and attack an AI mermaid.
   - Let an AI defeat you to trigger the **10-second Fish Game API Respawn Modal** — point out the puzzle image fetched from the external Fish API, type the fish count, and respawn with your **Power level preserved**.
   - Optionally trigger Game Over (or click **Play with Friends** and open the invite link in a second tab) to show multiplayer sync and score persistence.

---

## 1:30 – 3:30 | Theme 1: Software Design Principles (Low Coupling & High Cohesion)
**SHOW ON SCREEN:**
- File tree: `src/model/`, `src/view/`, `src/controller/`, `src/services/`, `src/core/`
- `src/config.js` (lines 8–19)
- `src/main.js` (lines 32–77)
- `src/services/FishService.js` vs `HttpFishService.js` / `MockFishService.js`

**WHAT TO SAY (Key First-Class Points):**
- *"I structured Mermaid Arena using a layered MVC architecture combined with Dependency Injection, aiming for **high cohesion** within modules and **low coupling** between them."*
- *"In `src/model/` — `Arena.js`, `Mermaid.js`, `AiBrain.js`, and `GameModel.js` — every class has one clear responsibility and zero DOM or network imports. Because of that, I can run all 34 unit tests directly in Node.js (`node --test tests/*.test.js`) without a browser."*
- *"In `src/main.js` (lines 32–77), I used a **Composition Root**: `main.js` reads `CONFIG.USE_MOCKS` in `src/config.js` (line 9) and injects either the real cloud/HTTP services (`FirebaseAuthService`, `FirebasePlayerStore`, `HttpFishService`, `HybridRoomService`) or the offline mocks (`MockAuthService`, `LocalPlayerStore`, `MockFishService`, `MockRoomService`). Controllers only depend on abstract service contracts like `FishService.js` and `PlayerStore.js`, never concrete APIs."*
- **Critical Evaluation & Alternatives (70%+):**
  - *"An **alternative approach** would have been putting physics, `fetch()` calls, and DOM updates in one monolithic script or using global singletons. That's faster to prototype, but it tightly couples the game to Firebase and the DOM, making unit testing and swapping backends very difficult."*
  - *"The trade-off with my approach is extra boilerplate and more files, and because JavaScript doesn't enforce abstract interfaces at compile time, another alternative would be migrating to **TypeScript** so interface contracts are checked statically."*

---

## 3:30 – 5:30 | Theme 2: Event-Driven Programming
**SHOW ON SCREEN:**
- `src/core/EventBus.js` & `src/core/Events.js`
- `src/core/StateMachine.js`
- `src/controller/RespawnController.js` (lines 22–120)
- `src/controller/InputController.js` (lines 28–59) & `src/controller/GameController.js` (lines 94–140)
- `src/main.js` (lines 153–199)

**WHAT TO SAY (Key First-Class Points):**
- *"The application is driven by three layers of events: DOM/input events, a custom Publish/Subscribe `EventBus`, and Firebase cloud listeners."*
- *"In `src/core/EventBus.js` and `Events.js`, components communicate via frozen event constants (`MERMAID_DEFEATED`, `PEARL_COLLECTED`, `PUZZLE_LOADED`, `GAME_OVER`). For example, when a mermaid dies in `Arena.js`, it emits `MERMAID_DEFEATED`; `GameModel`, `HudView`, and `RespawnController` each react independently without `Arena` holding references to any UI."*
- *"In `RespawnController.js` (lines 22–120), I paired `EventBus` with a **Finite State Machine** (`StateMachine.js`). Transitions like `playing -> counting -> playing` or `gameover` use **guards** (`isCorrect === true / false`), which prevents invalid state transitions such as submitting an answer twice or respawning after timeout."*
- *"In `InputController.js` (lines 28–59) and `GameController.js` (lines 94–140), discrete actions like attacks/dashes emit `EventBus` events, while continuous mouse movement is cached in `lastMove` and sampled once per fixed `requestAnimationFrame` tick (`FIXED_DT`) so DOM `mousemove` bursts don't flood the event bus."*
- **Justification & Trade-offs (70%+):**
  - *"I chose an `EventBus` + FSM over polling state inside `HudView`/`PuzzleView` or chaining direct callbacks because it keeps UI, audio/visual feedback, and respawn logic decoupled and easy to test. The trade-off is that event-driven flow is indirect, so centralizing all event names in `Events.js` is essential to keep debugging traceable."*

---

## 5:30 – 7:45 | Theme 3: Interoperability
**SHOW ON SCREEN:**
- `src/services/HttpFishService.js` (lines 12–95)
- `dev_server.py` (lines 92–120) & `netlify/functions/fish-proxy.js`
- `index.html` (lines 55–61: GSAP, ScrollTrigger, Lenis)
- `src/services/HybridRoomService.js` (lines 64–86, 200–308) & `src/model/Arena.js` (lines 410–530)

**WHAT TO SAY (Key First-Class Points):**
- *"My app interoperates with multiple external systems written in different architectures over standard web protocols:"*
  1. **External Fish Game API (HTTP/JSON):** *"In `HttpFishService.js` (lines 44–95), `getPuzzle()` sends an HTTP `GET` request with an `AbortController` `4000ms` timeout and retry logic. Because external APIs can change or differ in schema, `mapApiResponseToPuzzle()` (line 12) acts as an **Adapter** normalizing `question`/`image` and `fish`/`solution`/`count` fields (even preserving `0` without treating it as falsy). If the API is unreachable, it degrades gracefully to `MockFishService`."*
  2. **CORS Proxy (`dev_server.py` line 92 & `netlify/functions/fish-proxy.js`):** *"Browsers enforce Same-Origin/CORS policies that can block direct `fetch()` calls to third-party domains. To solve this cleanly, `HttpFishService` calls `/api/fish` first — locally handled by Python's `http.server` in `dev_server.py` and in production by a Netlify serverless function — which fetches from `marcconrad.com` server-side."*
  3. **Firebase Cloud SDKs & CDN Libraries:** *"I integrated Firebase v10.12.2 modular ES modules (Auth, Cloud Firestore, Realtime Database) alongside GSAP 3.12.5 and Lenis 1.0.42 in `index.html`."*
  4. **Multi-transport Multiplayer (`HybridRoomService.js`):** *"For multiplayer rooms, `HybridRoomService` bridges `BroadcastChannel` (same browser), Python REST polling (`/api/room/*`), and Firebase Realtime Database (`onValue` + periodic `get()` resync), paired with an 80ms snapshot interpolation buffer in `Arena.js` (lines 410–469) and a single-flight `#flushFirebasePublish()` queue (line 64) so network writes don't pile up."*
- **Critical Justification (70%+):**
  - *"An **alternative** to REST polling/Firebase RTDB is a dedicated **WebSocket** server (e.g. Socket.IO on Node.js), which would give lower latency and server-authoritative hit detection, but requires hosting a stateful Node server. Using Firebase RTDB + a static Netlify serverless proxy keeps deployment serverless and zero-maintenance."*

---

## 7:45 – 9:30 | Theme 4: Virtual Identity & Security
**SHOW ON SCREEN:**
- `src/services/FirebaseAuthService.js` (lines 74–140)
- `src/loading.js` (lines 570–670, 819–862)
- `src/services/FirebasePlayerStore.js` (lines 82–180)
- `firestore.rules` & `database.rules.json`

**WHAT TO SAY (Key First-Class Points):**
- *"Virtual identity is established through `FirebaseAuthService.js`, supporting **Email/Password** registration/login, **Google OAuth2 (`GoogleAuthProvider` + `signInWithPopup`)**, and **Anonymous guest** sessions, tracked via `onAuthStateChanged`."*
- *"Once authenticated, the user's verified Firebase `uid` acts as their identity key across the system: in `FirebasePlayerStore.js`, profiles and high scores are stored under `players/{uid}` in Cloud Firestore, and in `HybridRoomService.js`, tab-scoped UIDs are sanitized (`#safeUid`) to key room entries."*
- *"To make this secure, I enforce **authorization** at the database layer via `firestore.rules` (`request.auth != null && request.auth.uid == playerId`, plus integer `highScore >= 0` validation) and `database.rules.json`. On the client side, `loading.js` enforces email regex, 8+ character passwords, and renders leaderboard names using `textContent` (`createLeaderboardRow`, line 819) instead of `innerHTML` to prevent **XSS injection**."*
- **Critical Critique & Alternatives (70%+):**
  - *"Using Firebase Auth delegates password hashing, salting, and JWT token issuance to a hardened provider rather than risking weak custom crypto. An **alternative approach** would be a custom backend (e.g. PHP or Express) with `bcrypt`/`argon2` password hashing and `HttpOnly`, `Secure` session cookies."*
  - *"Critically looking at limitations: anonymous guest accounts are bound to the current browser session, and the local offline fallback endpoints in `dev_server.py` (`/api/players/*`) do not verify Firebase ID tokens — which is why production security relies on Firestore rules and would require Firebase Admin SDK token verification on a custom server."*

---

## 9:30 – 9:45 | Wrap-Up
**SHOW ON SCREEN:** Terminal showing `node --test tests\*.test.js` (**34 passed, 0 failed**).
- *"All 34 unit tests pass, and in `AI_USAGE.md` plus the header comments of every source file, I have clearly documented external libraries, AI-assisted scaffolding, and the parts written or modified by me. Thank you."*
