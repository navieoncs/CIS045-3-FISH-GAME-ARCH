# Video Script & Timing Guide (Max 10 Minutes)

> Remember: **Do not read a script word-for-word robotically** and **do not use AI voice/video**. Use these bullet points as a checklist while speaking naturally in your own voice and walking through live code in your editor.

## 0:00 – 1:30 | Live System Demonstration
- Launch the game (`python dev_server.py` -> `http://localhost:3000`).
- Show the parallax landing screen, scroll to Auth, register/log in (or show existing account) and load the player dashboard + leaderboard.
- Start **Solo Arena**: move with WASD/arrows, attack AI mermaids, eat swimming fish to heal/score, and let an AI defeat you.
- Show the **Fish API Respawn Modal** (10-second countdown + puzzle image fetched from `/api/fish`), enter the correct fish count to respawn with your Power preserved, then trigger Game Over to show score persistence.
- Optionally show **Play with Friends** (room code / 2-tab 1v1 duel).

## 1:30 – 3:30 | Theme 1: Software Design Principles (Low Coupling & High Cohesion)
- Open `src/main.js` and `src/config.js`: explain the **Composition Root** and **Dependency Injection** (`USE_MOCKS` swapping `Mock*` vs `Firebase*`/`HttpFishService`).
- Show `src/model/` (`Arena.js`, `Mermaid.js`, `AiBrain.js`, `GameModel.js`) vs `src/view/` (`ArenaView.js`, `HudView.js`, `PuzzleView.js`) vs `src/controller/` (`GameController.js`, `RespawnController.js`, `InputController.js`) vs `src/services/`.
- Explain high cohesion (each class has one responsibility; `model/` has zero DOM dependencies so 34 Node unit tests run headlessly).
- **Critical comparison / alternatives:** Contrast this DI + interface pattern with global singletons or putting physics/fetch/DOM in one monolithic file; note trade-offs (more files/boilerplate, runtime interface checks instead of TypeScript compile-time checks).

## 3:30 – 5:30 | Theme 2: Event-Driven Programming
- Open `src/core/EventBus.js` and `src/core/Events.js`: show publish/subscribe and frozen event names.
- Open `src/controller/RespawnController.js` and `src/core/StateMachine.js`: show how `MERMAID_DEFEATED` and `ANSWER_SUBMITTED` drive guarded FSM transitions (`playing` -> `counting` -> `playing` / `gameover`).
- Mention DOM events (`InputController.js`), browser `CustomEvent`s (`game:start`, `room:join`, `room:created` in `src/loading.js` & `src/main.js`), and Firebase listeners (`onAuthStateChanged`, `onValue`).
- **Justification:** Why pub/sub + FSM avoids polling state in views and prevents race conditions (e.g., submitting after timeout), while noting the trade-off of indirect control flow.

## 5:30 – 7:45 | Theme 3: Interoperability
- Open `src/services/HttpFishService.js` and `dev_server.py`: explain HTTP `GET` + JSON parsing, `mapApiResponseToPuzzle()` schema normalization, `AbortController` 4s timeout, retry, `MockFishService` fallback, and why `dev_server.py` proxies `/api/fish` to solve CORS.
- Open `src/services/HybridRoomService.js` and `index.html`: show Firebase v10.12.2 SDK integration alongside GSAP + Lenis, and multi-transport sync (`BroadcastChannel`, `localStorage`, `/api/room/*`, Firebase RTDB).
- **Critical justification:** Why an adapter/mapper protects your game model if the external Fish API changes, and compare HTTP polling vs. WebSockets / Firebase Realtime DB `onValue` push.

## 7:45 – 9:45 | Theme 4: Virtual Identity
- Open `src/services/FirebaseAuthService.js`, `src/loading.js`, `firestore.rules`, and `database.rules.json`.
- Explain how Firebase Authentication issues a unique `uid` and manages sessions (`onAuthStateChanged`) without storing plaintext passwords in the app.
- Show how `uid` scopes Cloud Firestore profiles (`players/{uid}` in `FirebasePlayerStore.js`) and RTDB rooms (`rooms/{roomId}/players/{uid}`), enforced by security rules (`auth != null && auth.uid === $uid`), plus input validation and XSS-safe `textContent` rendering on the leaderboard.
- **Critical critique & alternatives:** Compare managed Firebase Auth vs. custom server sessions with HTTP-only cookies + `bcrypt`, or OAuth2/Google SSO; honestly note limitations (anonymous guest accounts are device/session-bound, and the local `dev_server.py` fallback endpoints do not validate Firebase ID tokens).

## 9:45 – 10:00 | Wrap-up
- Briefly show `node --test tests/*.test.js` passing (34/34) and conclude before 10:00.
