/**
 * main.js
 * Purpose: Composition root — builds all domain models, services, controllers, and views, and wires them via EventBus.
 * Themes: Software design principles (Dependency Injection, Composition Root, High Cohesion, Low Coupling).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { CONFIG } from './config.js';
import { EventBus } from './core/EventBus.js';
import { Events } from './core/Events.js';
import { initParallax, initAuth } from './loading.js';

// Services
import { MockAuthService } from './services/MockAuthService.js';
import { LocalPlayerStore } from './services/LocalPlayerStore.js';
import { MockFishService } from './services/MockFishService.js';
import { MockRoomService } from './services/MockRoomService.js';
import { FirebaseAuthService } from './services/FirebaseAuthService.js';
import { FirebasePlayerStore } from './services/FirebasePlayerStore.js';
import { HttpFishService } from './services/HttpFishService.js';
import { FirebaseRoomService } from './services/FirebaseRoomService.js';

// Models
import { Arena } from './model/Arena.js';
import { GameModel } from './model/GameModel.js';

// Controllers
import { InputController } from './controller/InputController.js';
import { GameController } from './controller/GameController.js';
import { RespawnController } from './controller/RespawnController.js';

// Views
import { ArenaView } from './view/ArenaView.js';
import { HudView } from './view/HudView.js';
import { PuzzleView } from './view/PuzzleView.js';

// ============================================================
// 1. Composition Root: Instantiate Services
// ============================================================
const bus = new EventBus();

const authService = CONFIG.USE_MOCKS
  ? new MockAuthService()
  : new FirebaseAuthService(CONFIG.FIREBASE);

const playerStore = CONFIG.USE_MOCKS
  ? new LocalPlayerStore()
  : new FirebasePlayerStore(CONFIG.FIREBASE);

const fishService = CONFIG.USE_MOCKS
  ? new MockFishService()
  : new HttpFishService(CONFIG.FISH_API_URL);

const roomService = CONFIG.USE_MOCKS
  ? new MockRoomService()
  : new FirebaseRoomService(CONFIG.FIREBASE);

// ============================================================
// 2. Instantiate Models
// ============================================================
const arena = new Arena(bus);
const gameModel = new GameModel(bus);

// ============================================================
// 3. Instantiate Canvas, Controllers & Views
// ============================================================
const canvas = document.getElementById('game-canvas');
const inputController = new InputController(bus, canvas);

const gameController = new GameController({
  eventBus: bus,
  arena,
  gameModel,
  inputController,
  roomService,
});

const respawnController = new RespawnController({
  eventBus: bus,
  fishService,
  gameModel,
  arena,
  playerStore,
});

const arenaView = new ArenaView(canvas, arena, bus);
const hudView = new HudView(document.body, arena, gameModel, bus);
const puzzleView = new PuzzleView(document.body, bus);

// ============================================================
// 4. Initialize Parallax Loading & Auth / Dashboard
// ============================================================
initParallax();
initAuth(authService, playerStore);

// ============================================================
// 5. Game Session Flow & Multiplayer Launcher
// ============================================================
const parallaxRoot = document.getElementById('parallax-root');
const authSection = document.getElementById('auth-section');

let activeRoomId = null;

function launchGame(roomId = null) {
  activeRoomId = roomId;

  // Hide page headers & auth panel
  if (parallaxRoot) parallaxRoot.classList.add('hidden');
  if (authSection) authSection.classList.add('hidden');
  canvas.classList.remove('hidden');

  // Obtain current player credentials
  const user = authService.currentUser || { uid: 'guest-' + Date.now(), displayName: 'Mermaid Warrior', isGuest: true };

  // Initialize arena world & start game session
  arena.init(user.displayName || 'Player', 1);
  gameModel.startGame(user);
  hudView.show();

  // Start game simulation loop & room sync
  gameController.start(roomId);

  if (roomId) {
    hudView.addNotification(`CONNECTED TO BATTLE ROOM: ${roomId}`, '#ab47bc');
  } else {
    hudView.addNotification('SOLO ARENA STARTED — DEFEAT MERMAIDS TO GROW!', '#00e5ff');
  }
}

function exitGame() {
  gameController.stop();

  if (activeRoomId && roomService) {
    const uid = gameModel.user?.uid || 'guest';
    roomService.leaveRoom(activeRoomId, uid);
    activeRoomId = null;
  }

  canvas.classList.add('hidden');
  hudView.hide();
  puzzleView.hide();

  if (parallaxRoot) parallaxRoot.classList.remove('hidden');
  if (authSection) authSection.classList.remove('hidden');
  authSection.scrollIntoView({ behavior: 'smooth' });
}

// Listen for UI launch requests
document.addEventListener('game:start', () => {
  launchGame(null);
});

document.addEventListener('room:join', (e) => {
  const roomId = e.detail?.roomId;
  launchGame(roomId);
});

bus.on('game:exit', () => {
  exitGame();
});

bus.on(Events.GAME_OVER, (payload) => {
  setTimeout(() => {
    alert(`GAME OVER!\nFinal Score: ${payload.finalScore}\nKills: ${payload.kills}`);
    exitGame();
  }, 1000);
});

// ============================================================
// 6. Direct Friend Link Detection (?room=ROOM_CODE)
// ============================================================
const urlParams = new URLSearchParams(window.location.search);
const inviteRoom = urlParams.get('room');

if (inviteRoom) {
  console.log(`[main] Detected invite link for room: ${inviteRoom}`);
  // Wait a short moment for auth state to hydrate
  setTimeout(() => {
    const user = authService.currentUser;
    if (user) {
      launchGame(inviteRoom);
    } else {
      // Direct friend to auth screen so they can log in or play as guest
      authSection?.scrollIntoView({ behavior: 'smooth' });
      alert(`You've been invited to Friendly Battle Room [${inviteRoom}]! Log in or click "Play as Guest" to join.`);
      // Hook one-time game start once user logs in
      const onUserAuth = (u) => {
        if (u) {
          launchGame(inviteRoom);
          authService.onAuthChange?.(() => {});
        }
      };
      authService.onAuthChange?.(onUserAuth);
    }
  }, 500);
}
