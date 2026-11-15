/**
 * main.js
 * Purpose: Composition root — builds all domain models, services, controllers, and views, and wires them via EventBus.
 * Themes: Software design principles (Dependency Injection, Composition Root, High Cohesion, Low Coupling).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { CONFIG } from './config.js';
import { EventBus } from './core/EventBus.js';
import { Events } from './core/Events.js';
import { initParallax, initAuth, getOrCreatePlayer } from './loading.js';

// Services
import { MockAuthService } from './services/MockAuthService.js';
import { LocalPlayerStore } from './services/LocalPlayerStore.js';
import { MockFishService } from './services/MockFishService.js';
import { MockRoomService } from './services/MockRoomService.js';
import { FirebaseAuthService } from './services/FirebaseAuthService.js';
import { FirebasePlayerStore } from './services/FirebasePlayerStore.js';
import { HttpFishService } from './services/HttpFishService.js';
import { HybridRoomService } from './services/HybridRoomService.js';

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
  : new HybridRoomService(CONFIG.FIREBASE);

// ============================================================
// 2. Instantiate Models
// ============================================================
const arena = new Arena(bus);
const gameModel = new GameModel(bus);

// ============================================================
// 3. Instantiate Canvas, Controllers & Views
// ============================================================
const canvas = document.getElementById('game-canvas');
const inputController = new InputController(bus, canvas, arena);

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

function launchGame(roomId = null, isHost = false) {
  activeRoomId = roomId;

  // Hide page headers & auth panel
  if (parallaxRoot) parallaxRoot.classList.add('hidden');
  if (authSection) authSection.classList.add('hidden');
  canvas.classList.remove('hidden');

  // Obtain current player credentials (unique per browser tab)
  const user = getOrCreatePlayer(authService);

  // Ensure player is registered in database
  if (playerStore) {
    const saveUid = user.accountUid || (user.uid ? user.uid.replace(/#.*/, '') : 'guest_player');
    const safeUid = String(saveUid).replace(/[.#$\[\]]/g, '_');
    playerStore.initProfile(safeUid, user.displayName).catch(() => {});
  }

  // Initialize arena world & start game session
  const isFriendlyBattle = Boolean(roomId);
  arena.init(user.displayName || 'Player', 1, isFriendlyBattle, user.uid, isHost);
  gameModel.startGame(user);
  respawnController.reset();
  puzzleView.hide();
  hudView.show();

  // Start game simulation loop & room sync
  gameController.start(roomId);

  if (roomId && roomService) {
    roomService.joinRoom(roomId, {
      uid: user.uid,
      name: user.displayName,
      isHost: isHost,
      skinIndex: arena.player?.skinIndex ?? (isHost ? 0 : 1),
    });
  }

  if (roomId) {
    hudView.addNotification(`1v1 DUEL: BATTLE ROOM [${roomId}] (NO BOTS)`, '#ab47bc');
  } else {
    hudView.addNotification('SOLO ARENA STARTED — DEFEAT MERMAIDS TO GROW!', '#00e5ff');
  }
}

function exitGame() {
  gameController.stop();

  // Save current game score to database on exit
  if (playerStore && gameModel.user && (gameModel.score || 0) > 0) {
    const user = gameModel.user;
    const saveUid = user.accountUid || (user.uid ? user.uid.replace(/#.*/, '') : 'guest_player');
    const safeUid = String(saveUid).replace(/[.#$\[\]]/g, '_');
    playerStore.saveScore(safeUid, gameModel.score, arena.player?.power || 1, user.displayName)
      .catch(e => console.warn('[exitGame] Save score error:', e));
  }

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

  // Trigger dashboard refresh to update High Score and stats
  document.dispatchEvent(new CustomEvent('auth:refresh', { bubbles: true }));

  authSection.scrollIntoView({ behavior: 'smooth' });
}

// Listen for UI launch requests
document.addEventListener('game:start', () => {
  launchGame(null, false);
});

document.addEventListener('room:join', (e) => {
  const roomId = e.detail?.roomId;
  const isHost = Boolean(e.detail?.isHost);
  launchGame(roomId, isHost);
});

// Host created a room in "Play with Friends"
document.addEventListener('room:created', (e) => {
  const { roomId, hostUser } = e.detail;
  activeRoomId = roomId;
  console.log(`[main] Room created: ${roomId} by host ${hostUser.displayName}`);

  // Announce host presence to the room
  roomService.joinRoom(roomId, {
    uid: hostUser.uid,
    name: hostUser.displayName,
    isHost: true,
  });

  // Listen for when a friend joins this room
  // AUTOMATICALLY LAUNCH HOST INTO THE BATTLEGROUND AS SOON AS FRIEND OPENS THE LINK!
  let unsubFriend = null;
  unsubFriend = roomService.onFriendJoined(roomId, hostUser.uid, (friendUid, friendData) => {
    console.log(`[main] Friend joined room ${roomId}! Auto-launching host into battleground...`, friendData);
    unsubFriend?.();

    // Close the friends modal if open
    const friendsOverlay = document.getElementById('friends-overlay');
    if (friendsOverlay) friendsOverlay.classList.add('hidden');

    // Launch battleground for host if not already in game
    if (!gameController.isRunning) {
      launchGame(roomId, true);
    }
    hudView.addNotification(`OPPONENT CONNECTED: ${friendData.name || 'Friend'} entered the arena!`, '#00e676');
  });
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
  // Immediately obtain or create a unique guest/player session for this browser tab
  const guestUser = getOrCreatePlayer(authService);
  
  // Directly launch into the battleground with NO blocking login prompts or alerts!
  setTimeout(() => {
    launchGame(inviteRoom, false);
    // Announce presence so host is instantly notified to auto-launch
    roomService.joinRoom(inviteRoom, {
      uid: guestUser.uid,
      name: guestUser.displayName,
      isHost: false,
    });
  }, 150);
}
