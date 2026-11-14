# Mermaid Arena: Implementation Plan (CIS045-3 Assignment 1)

Put this file in the root of the repo and tell the IDE agent: *"Read PLAN.md fully before doing anything. Follow section 0 as standing rules. Work one stage at a time."*

---

## 0. Standing rules for the AI agent (read first)

1. **Plain HTML + CSS + JavaScript ES modules. No framework, no bundler, no build step.** Firebase is loaded from the official CDN ES-module URLs. This keeps the code easy for the student to read and explain on video.
2. **Every file has a header comment**: purpose, which of the four themes it supports, and `Author: <student name>` or `Generated with <tool name> and reviewed by the student`. Any code taken from the internet, a book or an LLM is marked with a comment and logged in `AI_USAGE.md`. (The brief requires this.)
3. **Small files, one responsibility each.** If a file does two jobs, split it. Do not create "utils.js" dumping grounds.
4. **Components talk only through interfaces and events** (section 4). No view may import a service. No model may import a view, service or `document`/`window`.
5. **All tunable numbers live in `src/config.js`** (speeds, damage, timers, API URL, Firebase config).
6. **Every external dependency (Fish API, Firebase Auth, Firebase database) sits behind an interface with a real and a mock implementation.** The game must run fully offline with mocks by changing one flag in `config.js`.
7. **Pure game logic (model, state machine, event bus) must be testable in Node** with `node --test` (no DOM).
8. **Comment the *why*, not the *what*.** The student must be able to explain every design choice in a 10-minute video.
9. **Do not invent the Fish API response format.** It is unknown until `docs/fish-api-notes.md` is filled in (section 8). Isolate all parsing in one mapper function.
10. Keep the visual style simple and cartoon (no gore). Shapes and simple sprites are fine.

---

## 1. Brief summary (what is actually assessed)

| Item | Detail |
|---|---|
| Unit | CIS045-3 Distributed Service Architectures, 60% coursework |
| Main deliverable | **Video, max 10 min, student's own voice**, starts with a short demo, then discusses four themes *in the context of the code* |
| Four themes | Software design principles (low coupling, high cohesion), event-driven programming, interoperability, virtual identity |
| Also submit | Full source code (dedicated submission, not only in the video), with any third-party/LLM code referenced in comments. Optional: transcript, design docs, testing evidence |
| Evidence | Must present work to the tutor **in Week 8 or earlier** |
| Code requirement | Must use the **Fish Game API** (https://marcconrad.com/uob/fish/doc.php) and be complex enough for a meaningful video |
| Deadline | **04/12/2026, before 10:00** |
| Grade caps | Cap 58 for one issue, cap 48 for two or more: (a) did not present code in/before Week 8; (b) code does not address the case study (Fish API); (c) no dedicated code submission; (d) video lacks the student's own voice |
| Not allowed | Generative AI for the video. AI-generated *code* is allowed if referenced |

**Important:** confirm with the tutor immediately what the Week 8 session date is and book your slot. If it has already passed, ask the tutor what evidence they will accept.

---

## 2. Game concept

**Mermaid Arena**: a top-down underwater arena. Each mermaid carries a knife. Bigger/stronger mermaids beat weaker ones; winners grow.

### Core rules (all values in `config.js`)
- The arena is a rectangle (e.g. 2000x2000) with a camera following the player. Draw on an HTML canvas.
- A mermaid has: `id`, `name`, `position`, `velocity`, `facing`, `health`, `maxHealth`, `power` (level), `knifeDamage`, `radius`, `attackCooldown`.
- **Move**: WASD/arrow keys or mouse direction. **Attack**: Space or mouse click: a short knife arc in the facing direction; if it overlaps an enemy hitbox within range, apply damage.
- `knifeDamage` and `maxHealth` scale with `power`. Defeating a mermaid gives the killer score and +power (growth).
- **AI mermaids** (3 to 8) use a small state machine: Wander, Chase (if a weaker mermaid is in range), Flee (if a stronger one is), Attack (if in knife range).
- Small collectible pearls spawn randomly and give a little score/health (keeps the arena lively).

### The Fish API respawn mechanic (the case-study hook)
When the **player's** mermaid is defeated:
1. State becomes `Counting`. The game fetches a fish-counting puzzle from the Fish API.
2. **Once the puzzle has loaded and is displayed**, a **10-second countdown** starts (not at death, so slow networks do not unfairly punish the player).
3. Player types the number of fish and submits.
4. Correct and within 10 s: **respawn at a random safe position with the same `power`** (keeps existing power), full health.
5. Wrong, timeout, or API failure after retries: **Game Over**. Power resets, score is saved to the player's profile.

(API failure policy: retry once, then fall back to `MockFishService` and show a small "offline puzzle" notice. Document this as a robustness decision.)

---

## 3. Staged delivery (build in this order; each stage must be demo-able)

| Stage | Content | Needed by |
|---|---|---|
| **0** | Repo, folder structure, config, EventBus, state machine, tests set up, README, AI_USAGE.md | Start |
| **1 (Week 8 demo)** | Single-player arena, AI mermaids, knife fights, growth, respawn puzzle with 10 s timer using **MockFishService**, HUD, login with **MockAuthService**, local scores | Before Week 8 session |
| **1b** | Plug in the real Fish API (`HttpFishService`) once format is known | As soon as doc is pasted |
| **2** | Firebase Auth (email+password), per-player profile and high scores in Realtime Database, dashboard with game modes (Solo, Friendly Battle, Leaderboard), security rules | After Week 8 feedback |
| **3 (stretch)** | Friendly Battle: create room, shareable link `?room=ID`, login gate, 2 to 4 players synced through Firebase | Only if Stage 2 is done and tested |
| **4** | Polish, tests, docs, deploy to Netlify, **feature freeze**, then record the video | Freeze at least 8 days before deadline |

Suggested calendar (adjust to your tutor's advice): Stage 0-1 by 17 Nov, Stage 1b-2 by 24 Nov, Stage 3 attempt until 28 Nov (cut if behind), feature freeze 28 Nov, record video 29 Nov to 1 Dec, submit by 2 Dec (not on the last morning).

---

## 4. Architecture

### 4.1 Overview (3-tier view from lecture slide 736, with MVC inside the app)

```
 INTERFACE tier                LOGIC tier                         DATA / EXTERNAL tier
 ┌───────────────┐   events   ┌──────────────────────────┐       ┌────────────────────────┐
 │ Views (canvas,│◄───────────│ Model (Arena, Mermaid,    │       │ Fish Web API (HTTP+JSON│
 │ HUD, puzzle,  │  observe   │  GameModel)               │       │  ) via FishService     │
 │ login, dash)  │            └────────────▲─────────────┘       ├────────────────────────┤
 └──────▲────────┘                         │ updates              │ Firebase Auth via      │
        │ user events              ┌───────┴────────┐             │  AuthService           │
        └──────────────────────────► Controllers     │────────────►│ Firebase Realtime DB   │
                                   │ (Game, Respawn, │ interfaces  │  via PlayerStore /     │
                                   │  Input, App)    │             │  RoomService           │
                                   └────────────────┘             └────────────────────────┘
```

- **MVC / Observer** (slides 82, 120): the Model is the subject, Views register as observers through the EventBus, Controllers change the Model.
- **Interfaces** (slides 40, 49): controllers depend on `FishService`, `AuthService`, `PlayerStore`, `RoomService` abstractions, never on concrete classes.
- **Recycling Machine responsibilities** (slides 56-63): label every class as *Knowing*, *Doing* or *Controlling* (table in 4.3).

### 4.2 Folder structure

```
mermaid-arena/
  index.html
  css/style.css
  src/
    main.js                      # composition root: builds objects, injects dependencies
    config.js                    # all tunables + flags (USE_MOCKS, API URL, Firebase config)
    core/
      EventBus.js                # subscribe/publish (Observer / Handlers pattern)
      Events.js                  # constant names of every event
      StateMachine.js            # tiny reusable FSM with guards, entry/exit actions, timed transitions
    model/
      Mermaid.js                 # knowing: stats; doing: takeDamage, grow, canAttack
      AiBrain.js                 # AI state machine for non-player mermaids (pure logic)
      Arena.js                   # knowing: all mermaids, pearls, bounds; doing: step(dt), collision, spawn
      GameModel.js               # knowing: score, power kept, game phase; emits events
    services/                    # everything that touches the outside world
      FishService.js             # interface: getPuzzle() -> {imageUrl|imageData, expectedCount?, id}
      HttpFishService.js         # real API call (fetch), timeout, retry, mapper
      MockFishService.js         # offline puzzles
      AuthService.js             # interface: register, login, logout, currentUser, onAuthChange
      FirebaseAuthService.js
      MockAuthService.js
      PlayerStore.js             # interface: loadProfile, saveScore, topScores
      FirebasePlayerStore.js
      LocalPlayerStore.js
      RoomService.js             # interface (Stage 3): createRoom, joinRoom, publishState, onRemoteState
      FirebaseRoomService.js
    controller/
      AppController.js           # screen flow: login -> dashboard -> game
      GameController.js          # game loop, wires input -> model
      RespawnController.js       # Counting state, 10 s timer, answer check
      InputController.js         # DOM key/mouse events -> game events
    view/
      ArenaView.js               # canvas renderer
      HudView.js                 # health, power, score
      PuzzleView.js              # fish image, input, countdown
      LoginView.js
      DashboardView.js
  netlify/functions/fish-proxy.js   # ONLY if the Fish API blocks browser calls (CORS)
  netlify.toml
  tests/
    eventbus.test.js  statemachine.test.js  mermaid.test.js  arena.test.js
    respawn.test.js   mapper.test.js
  docs/
    fish-api-notes.md            # paste API doc here (section 8)
    class-diagram.md  sequence-respawn.md  statechart-game.md  design-decisions.md
    testing-evidence.md  week8-notes.md  video-script.md
  README.md
  AI_USAGE.md
```

### 4.3 Responsibilities (Knowing / Doing / Controlling)

| Class | Knowing | Doing | Controlling |
|---|---|---|---|
| `Mermaid` | own stats, position | takeDamage, grow, attack timing | none |
| `Arena` | all mermaids, pearls, bounds | step(dt), hit detection, spawning | none |
| `GameModel` | score, power, phase | start, applyKill, reset | none |
| `GameController` | none | runs loop | tells Arena to step, feeds input |
| `RespawnController` | puzzle, deadline | timer, validate answer | coordinates FishService + GameModel |
| `HttpFishService` | URL, response format | fetch + map | none |
| `*View` | how to draw | render on events | none |

If a class does more than one column's job for different concerns, split it. This table is your **high cohesion** evidence.

### 4.4 Event catalogue (`core/Events.js`)

| Event | Raised by | Payload | Handled by |
|---|---|---|---|
| `input:move` / `input:attack` | InputController | direction / none | GameController |
| `mermaid:damaged` | Arena | id, amount, health | HudView, ArenaView (hit flash) |
| `mermaid:defeated` | Arena | id, killerId | GameModel, RespawnController |
| `mermaid:grew` | Mermaid/GameModel | id, power | HudView |
| `pearl:collected` | Arena | id, value | GameModel |
| `puzzle:requested` | RespawnController | none | PuzzleView (show loading) |
| `puzzle:loaded` | RespawnController | puzzle | PuzzleView, starts timer |
| `puzzle:failedToLoad` | RespawnController | error | PuzzleView (offline notice) |
| `answer:submitted` | PuzzleView | number | RespawnController |
| `timer:tick` (time event) | RespawnController | secondsLeft | PuzzleView |
| `respawn:succeeded` | RespawnController | power | Arena, GameModel, HudView |
| `game:over` | RespawnController/GameModel | finalScore | AppController, PlayerStore |
| `auth:changed` | AuthService | user or null | AppController |
| `room:remoteState` (Stage 3) | RoomService | players | Arena (remote mermaids) |

### 4.5 State machines (statechart notation from slides 625-653)

**Player life cycle (RespawnController uses `StateMachine.js`):**
```
Playing --mermaid:defeated--> Counting
   Counting: entry/ request puzzle; on puzzle:loaded do/ start 10 s countdown
Counting --answer:submitted [answer == expected]--> Playing  (action/ respawn keeping power)
Counting --answer:submitted [answer != expected]--> GameOver
Counting --after 10 seconds--> GameOver                      (time event)
Counting --puzzle failed after retry--> Counting (mock puzzle, action/ show offline notice)
GameOver: entry/ save score, reset power
```
**App screens:** `LoggedOut -> Dashboard -> InGame -> Dashboard` with `login[credentials valid]` and `logout`.

**AI mermaid:** `Wander <-> Chase <-> Attack`, `Flee` when a stronger mermaid is near.

Mention in the video: **guard condition** (`[answer == expected]`), **time event** (`after 10 seconds`), **entry actions**.

---

## 5. Key code skeletons (the agent should follow these shapes)

### 5.1 EventBus (Observer pattern, "Don't call us, we'll call you")
```js
// src/core/EventBus.js
export class EventBus {
  #handlers = new Map();
  on(type, handler) {
    if (!this.#handlers.has(type)) this.#handlers.set(type, new Set());
    this.#handlers.get(type).add(handler);
    return () => this.#handlers.get(type).delete(handler); // unsubscribe function
  }
  emit(type, payload) {
    (this.#handlers.get(type) ?? []).forEach(h => h(payload));
  }
}
```

### 5.2 Service interface in JavaScript (no `interface` keyword, so use an abstract base class)
```js
// src/services/FishService.js
export class FishService {
  /** @returns {Promise<{id:string, imageSrc:string, expectedCount:number|null}>} */
  async getPuzzle() { throw new Error('FishService.getPuzzle not implemented'); }
  /** @returns {Promise<boolean>} true if the guess is right (local check or server check) */
  async checkAnswer(puzzle, guess) { throw new Error('not implemented'); }
}
```
`HttpFishService` and `MockFishService` extend it. `RespawnController` receives a `FishService` in its constructor (dependency injection from `main.js`), so it never knows which one it has.

### 5.3 Composition root (`main.js`)
```js
const bus = new EventBus();
const fish = CONFIG.USE_MOCKS ? new MockFishService() : new HttpFishService(CONFIG.FISH_API_URL);
const auth = CONFIG.USE_MOCKS ? new MockAuthService() : new FirebaseAuthService(CONFIG.FIREBASE);
const store = CONFIG.USE_MOCKS ? new LocalPlayerStore() : new FirebasePlayerStore(CONFIG.FIREBASE);
// build model, controllers, views; pass bus + services in
```

---

## 6. Interoperability: Fish API (rubric row 3)

Use the slide 678 framing in code comments and in the video: **Logic, Location, Protocol**.

- **Logic**: `HttpFishService` (fetch call, timeout via `AbortController`, one retry, then error).
- **Location**: `CONFIG.FISH_API_URL` (a URL).
- **Protocol**: HTTP GET (or as per the doc), JSON response, possibly a base64 image (slides 682-686). Use `response.json()` / `blob()` as appropriate (slide 686).
- **Mapper**: one function `mapApiResponseToPuzzle(raw)` is the *only* place that knows the API's field names. Unit test it with a saved sample response in `tests/`.
- **CORS check (do this on day one of Stage 1b)**: call the API from the deployed Netlify site. If the browser blocks it, add `netlify/functions/fish-proxy.js` that forwards the request server-side, and point `FISH_API_URL` at `/.netlify/functions/fish-proxy`. Record which case applied in `design-decisions.md`.
- **Failure handling**: timeout 4 s, one retry, fall back to `MockFishService` with an on-screen notice.
- **Answer checking**: depends on the doc. If the response contains the expected answer, it is visible to the client (cheating risk, discuss it). If the API has a separate check endpoint, use that through `checkAnswer`.
- **Discussion points** (slide 688 and 724): dependence on someone else's service, uptime, cost and legality, latency vs the 10-second rule.

> **TODO for student:** paste the full text of the doc page into `docs/fish-api-notes.md` and paste one real sample response. The agent must read it before writing `HttpFishService`.

---

## 7. Virtual identity (rubric row 4)

### Implementation
- **Firebase Authentication, email + password** behind `AuthService`. Use a username field stored in the profile (display name).
- Flow: LoggedOut screen -> register/login -> Firebase returns an ID token (a signed token) -> the SDK stores it on the client and attaches it to database requests -> database **security rules** check `auth.uid`.
- Per-player profile in Realtime Database: `players/{uid} = { displayName, highScore, gamesPlayed, bestPower, createdAt }`.
- Logout clears the session. Friendly Battle links **require login first** (store the room id, log in, then redirect to the room).
- `MockAuthService` stores users in memory/localStorage so Stage 1 works without Firebase.

### Database rules (Realtime Database; tighten before submission)
```json
{
  "rules": {
    "players": {
      "$uid": {
        ".read": "auth != null",
        ".write": "auth != null && auth.uid === $uid",
        "highScore": { ".validate": "newData.isNumber() && newData.val() >= 0" }
      }
    },
    "rooms": {
      "$roomId": {
        ".read": "auth != null",
        "meta": { ".write": "auth != null && !data.exists()" },
        "players": { "$uid": { ".write": "auth != null && auth.uid === $uid" } }
      }
    }
  }
}
```
Firebase web config keys are public by design; **the rules are the protection**. Say this in the video.

### Critical discussion points (needed for 70%+)
- Password vs cookie vs token vs IP address vs third-party login (slides 703-710); why tokens/passkeys/OAuth, and what you chose and why.
- What the token is, where it is stored (client side), how it is sent, what happens if it is stolen (slide 705).
- **Security vs usability** trade-off (slides 701, 710): staying logged in vs typing a password every time.
- Real vs virtual identity (slide 702): the email is the link to a real person; display names are not unique real identities.
- **Weakness**: game logic runs in the browser, so a player can tamper with their client (score, power). Identity protects *accounts*, not *game integrity*. Production fix: authoritative server or Cloud Functions validating scores.
- Alternative approaches you considered: own Node/Express server with sessions and cookies (more control, more work, needs hosting), passkeys, Google sign-in (OAuth, slide 710).

---

## 8. Friendly Battle (Stage 3, stretch)

- Dashboard button "Friendly Battle" creates `rooms/{roomId}` and shows a link `https://<site>/?room=<roomId>` plus a copy button.
- A friend opens the link, is forced through login, then joins the room.
- **Sync model**: each client is authoritative for its *own* mermaid and writes `{x, y, facing, health, power, attacking}` to `rooms/{roomId}/players/{uid}` about 10 times per second. Clients read the others and **interpolate** positions for smoothness.
- Damage: the attacker's client detects a hit and writes a `hit` event; the victim's client applies it. (Simple but trusting: discuss as a limitation versus a server-authoritative design.)
- Use `onDisconnect().remove()` for presence cleanup. Limit rooms to 2 to 4 players.
- Remote mermaids use the **same `Mermaid` class**; only their input source differs (shows reuse and low coupling).
- The Fish respawn rule applies per player.
- If time runs short, cut this stage. The project is complete without it.

---

## 9. Testing (evidence for the additional material)

Use Node's built-in runner (`node --test tests/`). No browser needed because model code has no DOM dependency.

| Test | Checks |
|---|---|
| `eventbus.test.js` | subscribe, emit, unsubscribe |
| `statemachine.test.js` | guards, entry actions, timed transition |
| `mermaid.test.js` | damage, death, growth scaling |
| `arena.test.js` | knife hit/miss, bounds, defeat event, respawn position safe |
| `respawn.test.js` | correct answer keeps power, wrong answer -> game over, timeout -> game over, timer starts only after `puzzle:loaded` (use fake timers / injected clock) |
| `mapper.test.js` | real saved sample API response maps correctly; bad response throws |

Also record in `docs/testing-evidence.md`: manual test table (steps, expected, actual, screenshot), API failure test (disconnect network), login failure tests, and the Netlify deployed-site test.

---

## 10. Deployment

- GitHub repo (commit often with meaningful messages: this is evidence you worked on the code). Connect to Netlify; publish directory is the repo root (no build command).
- `netlify.toml` minimal: publish `.`, functions directory `netlify/functions` (only if proxy is needed).
- Add the Netlify domain to Firebase Authentication **authorised domains**.
- The submitted code must be readable without access to your Firebase project, so keep `USE_MOCKS` working and explain in README how to run both modes.

---

## 11. Rubric map (what the marker looks for, what to show, what to say for 70%+)

| Row | Evidence in code | What to say for the top band |
|---|---|---|
| **1 Structure** | `model/`, `view/`, `controller/`, `services/`, `core/`; interfaces + mocks; class diagram; responsibilities table | Name each component and its single responsibility. Show that `RespawnController` depends only on the `FishService` interface and swap in the mock live. **Critically discuss alternatives**: one big `Game` class (tight coupling), pure MVC vs Recycling Machine style controller, inheritance vs interfaces, why services are separate from the model. Mention the trade-off: more files and indirection for more testability/reuse. |
| **2 Events** | `EventBus`, `Events.js`, DOM listeners in `InputController`, time event, state machine | Show events being *generated* (keys, collisions, timer, API results) and the *mechanisms that handle them* (listeners, bus, state machine). **Justify** Observer over direct calls (model does not know views; Hollywood principle, slide 82). Mention event queue/loop (slides 71, 78), objects as events (slide 79), time event and guard from the statechart. Alternative: direct method calls or polling; polling wastes work and couples components. |
| **3 Interoperability** | `HttpFishService`, mapper, mock, (Firebase SDK), proxy if used | State logic/location/protocol for the Fish API (and Firebase). Show a real request/response in dev tools. **Critically justify** using a web API versus implementing the puzzle yourself: reuse, cost, availability, latency, CORS, legality (slide 688); error handling and fallback; why JSON/HTTP is the de facto standard (slide 685). |
| **4 Identity** | `AuthService`, Firebase Auth, security rules, login gate, profile data | Explain exactly how identity is established (credentials -> token -> stored on client -> sent with requests -> rules check uid). Discuss the alternatives and trade-offs listed in section 7, and honestly state the client-side tampering limit and the fix. |

---

## 12. Video plan (max 10:00; must be your own voice; light or no editing)

You can write a transcript, but **speak it yourself and do not use AI voice or AI-written narration for the video**. Rehearse twice, record in one or two takes.

| Time | Content |
|---|---|
| 0:00-1:00 | **Live demo**: login, dashboard, fight, die, solve puzzle, respawn with power kept, game over, high score |
| 1:00-3:15 | **Design principles**: folder/class structure, responsibilities, interfaces, swap mock/real live, alternatives |
| 3:15-5:15 | **Events**: show EventBus and a flow from key press to damage to HUD update; time event; state machine diagram |
| 5:15-7:15 | **Interoperability**: logic/location/protocol, dev tools network tab, error handling, mapper, why Fish API, CORS/proxy |
| 7:15-9:30 | **Virtual identity**: login flow, token, rules, trade-offs, alternatives, weakness and fix |
| 9:30-10:00 | One-line comparison tying the four themes together (e.g. interfaces made the mock and real services interchangeable, events decoupled UI from logic, tokens tie events to a user) |

Stay inside the code: show real files on screen while speaking.

---

## 13. Submission checklist

- [ ] Video <= 10 min, own voice, starts with demo, covers all four themes in context of the code
- [ ] **Dedicated code submission** (zip of repo without `node_modules`) separate from the video
- [ ] README: how to run (mock mode and real mode), structure, how to run tests
- [ ] `AI_USAGE.md`: table of file, what was generated/borrowed, source, what you changed
- [ ] Comments in code marking all third-party/LLM code
- [ ] Design docs (diagrams), testing evidence, optional transcript
- [ ] **Evidence of Week 8 presentation** (tutor note/email/screenshot) saved in `docs/week8-notes.md`
- [ ] Commit history shows steady work
- [ ] Netlify link works; Firebase rules set; no secrets other than public Firebase config in repo
- [ ] Submitted at least a few hours before **10:00 on 04/12/2026**

---

## 14. Week 8 demo checklist (minimum to show the tutor)

- [ ] Runs from the browser; mermaid moves; knife attack works; AI mermaids fight
- [ ] Death triggers the puzzle screen with a 10 s countdown (mock puzzle is fine; real API if available)
- [ ] Correct answer respawns with the same power
- [ ] Login screen and per-player score (mock is fine)
- [ ] Be ready to answer: why these components? what events exist? how does it talk to the API? how do you identify the player?
- [ ] Show repo structure and the architecture diagram; write down the feedback you get in `docs/week8-notes.md`

---

## 15. Prompt pack for the IDE agent (paste one at a time)

1. **Stage 0**: "Read PLAN.md. Create the folder structure from section 4.2 with empty module files containing only the header comment. Implement `EventBus`, `Events.js` and `StateMachine.js` (guards, entry/exit actions, timed transitions with an injectable clock) and tests for them. Create README.md and AI_USAGE.md."
2. **Model**: "Implement `Mermaid`, `Arena`, `AiBrain` and `GameModel` as DOM-free classes that emit events on the bus per section 4.4. Add tests from section 9. Do not import any view or service."
3. **Views and input**: "Implement `ArenaView` (canvas, camera follow), `HudView`, `InputController`, and `GameController` with a fixed-timestep loop. Views only subscribe to events."
4. **Respawn**: "Implement `FishService`, `MockFishService` and `RespawnController` per sections 4.5 and 5. Timer starts on `puzzle:loaded`. Add the respawn tests. Show a `PuzzleView` with a countdown."
5. **Auth (mock)**: "Implement `AuthService`, `MockAuthService`, `PlayerStore`, `LocalPlayerStore`, `LoginView`, `DashboardView` and `AppController` screen flow."
6. **Real Fish API**: "Read docs/fish-api-notes.md. Implement `HttpFishService` and the mapper with timeout, one retry and mock fallback. Add `mapper.test.js` using the saved sample response."
7. **Firebase**: "Implement `FirebaseAuthService` and `FirebasePlayerStore` via CDN ES modules, loading config from `config.js`. Add database rules file `database.rules.json`. Keep mocks working."
8. **Friendly Battle (stretch)**: "Implement `RoomService` and `FirebaseRoomService` per section 8, reuse `Mermaid` for remote players, add the `?room=` link flow behind the login gate."
9. **Docs**: "Generate Mermaid diagrams (class, respawn sequence, game statechart) in `docs/`, and a `design-decisions.md` listing each design choice with the alternative considered and why it was rejected."

After each step: run `node --test tests/`, open the game, and read the generated code so you can explain it.

---

## 16. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Fish API format unknown / CORS blocked | Mock service first; mapper isolated; Netlify proxy ready |
| Multiplayer eats the schedule | It is Stage 3 and optional; freeze features on the date in section 3 |
| Can't explain AI-generated code on video | Read every file; keep files small; rehearse with the code open |
| Firebase free-tier limits or rules mistakes | Low update rate; test rules with two accounts; keep mock mode |
| Video over 10 min or not authentic | Follow section 12 timings; no AI voice; minimal editing |
| Missing Week 8 evidence | Book the slot now; save proof in `docs/week8-notes.md` |
