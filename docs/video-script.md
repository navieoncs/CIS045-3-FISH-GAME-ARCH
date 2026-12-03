# Complete First-Class Video Script (9:30 / Max 10:00)

> **Recording Rules from Brief:**
> - Max **10:00** (aim for **9:00–9:30** so you have a safe buffer).
> - **Your own voice**, one continuous take or minimal editing, **no AI voice/video**.
> - Start with a **short live demo**, then walk through **all 4 themes** in code — **critically discussing, justifying choices, and comparing alternative approaches** (this is what separates **70%+ First Class** from 60–69% 2:1).

---

## 0:00 – 1:30 | Live System Demonstration
- Open the game (`http://localhost:3000` or Netlify URL), click **Click to Enter**, log in (Email/Password or Google), open **Leaderboard**, and launch **Solo Arena**.
- Swim, dash, eat fish, attack an AI, get defeated, solve the **10s Fish Game API Respawn Modal**, and respawn keeping Power.

## 1:30 – 3:30 | Theme 1: Software Design Principles (Low Coupling & High Cohesion)
- Show `src/model/`, `src/view/`, `src/controller/`, `src/services/`, `src/core/`, `src/config.js` (`USE_MOCKS`), `src/main.js` (Composition Root DI), and `FishService.js` vs `HttpFishService.js`/`MockFishService.js`.
- Contrast DI + interfaces against monolithic scripts/singletons and note TypeScript as a static-typing alternative.

## 3:30 – 5:30 | Theme 2: Event-Driven Programming
- Show `EventBus.js`, `Events.js`, `StateMachine.js`, `RespawnController.js`, `InputController.js`, and `GameController.js`.
- Justify Pub/Sub + guarded FSM over polling/direct callbacks and note indirect-flow trade-offs.

## 5:30 – 7:45 | Theme 3: Interoperability
- Show `HttpFishService.js` (`mapApiResponseToPuzzle`, `AbortController`, fallback), `dev_server.py` / `netlify/functions/fish-proxy.js` (CORS proxy), `index.html` (GSAP/Lenis CDNs), and `HybridRoomService.js` / `Arena.js` (80ms snapshot interpolation).
- Compare serverless RTDB + proxy against a stateful WebSocket server.

## 7:45 – 9:30 | Theme 4: Virtual Identity & Security
- Show `FirebaseAuthService.js` (Email/Password, Google OAuth, Anonymous), `loading.js` (validation & `textContent` XSS-safe leaderboard), `FirebasePlayerStore.js`, `firestore.rules`, and `database.rules.json`.
- Compare managed Firebase Auth against custom server sessions (`HttpOnly` cookies + `bcrypt`) and note local fallback limitations.

## 9:30 – 9:45 | Wrap-Up
- Show `node --test tests\*.test.js` passing (34/34) and `@references` comments in source files.
