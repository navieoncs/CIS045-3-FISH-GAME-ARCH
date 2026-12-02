/**
 * @fileoverview Application Composition Root — wires EventBus, MVC components, and external services via Dependency Injection.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Composition root wiring, invite-link auth helper (ensureAuthForInvite), and room event listeners.
 *  - By Me: Integrated Firebase/Fish API services, directed duplicate saveScore fix on Game Over, and reviewed all dependency wiring.
 */
import { CONFIG } from './config.js';
import { EventBus } from './core/EventBus.js';
import { Events } from './core/Events.js';
import { initParallax, initAuth, getOrCreatePlayer } from './loading.js';

import { MockAuthService } from './services/MockAuthService.js';
import { LocalPlayerStore } from './services/LocalPlayerStore.js';
import { MockFishService } from './services/MockFishService.js';
import { MockRoomService } from './services/MockRoomService.js';
import { FirebaseAuthService } from './services/FirebaseAuthService.js';
import { FirebasePlayerStore } from './services/FirebasePlayerStore.js';
import { HttpFishService } from './services/HttpFishService.js';
import { HybridRoomService } from './services/HybridRoomService.js';

import { Arena } from './model/Arena.js';
import { GameModel } from './model/GameModel.js';

import { InputController } from './controller/InputController.js';
import { GameController } from './controller/GameController.js';
import { RespawnController } from './controller/RespawnController.js';

import { ArenaView } from './view/ArenaView.js';
import { HudView } from './view/HudView.js';
import { PuzzleView } from './view/PuzzleView.js';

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

const arena = new Arena(bus);
const gameModel = new GameModel(bus);

const canvas = document.getElementById('game-canvas');
const inputController = new InputController(bus, canvas, arena);

// Views are constructed here so GameController can drive a single rAF loop.
const arenaView = new ArenaView(canvas, arena, bus);
const hudView = new HudView(document.body, arena, gameModel, bus);
const puzzleView = new PuzzleView(document.body, bus);

const gameController = new GameController({
  eventBus: bus,
  arena,
  gameModel,
  inputController,
  arenaView,
  hudView,
  roomService,
});

const respawnController = new RespawnController({
  eventBus: bus,
  fishService,
  gameModel,
  arena,
  playerStore,
});

initParallax();
initAuth(authService, playerStore);

const parallaxRoot = document.getElementById('parallax-root');
const authSection = document.getElementById('auth-section');

let activeRoomId = null;

function launchGame(roomId = null, isHost = false) {
  activeRoomId = roomId;

  if (parallaxRoot) parallaxRoot.classList.add('hidden');
  if (authSection) authSection.classList.add('hidden');
  canvas.classList.remove('hidden');

  const user = getOrCreatePlayer(authService);

  if (playerStore) {
    const saveUid = user.accountUid || (user.uid ? user.uid.replace(/#.*/, '') : 'guest_player');
    const safeUid = String(saveUid).replace(/[.#$\[\]]/g, '_');
    playerStore.initProfile(safeUid, user.displayName).catch(() => {});
  }

  const isFriendlyBattle = Boolean(roomId);
  arena.init(user.displayName || 'Player', 1, isFriendlyBattle, user.uid, isHost);
  gameModel.startGame(user);
  respawnController.reset();
  puzzleView.hide();
  hudView.show();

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
    hudView.addNotification(`BATTLE ROOM [${roomId}] — MULTIPLAYER ARENA`, '#ab47bc');
  } else {
    hudView.addNotification('SOLO ARENA STARTED — DEFEAT MERMAIDS TO GROW!', '#00e5ff');
  }
}

function exitGame() {
  const alreadySavedOnGameOver = gameModel.phase === 'gameover';
  gameController.stop();

  if (!alreadySavedOnGameOver && playerStore && gameModel.user && (gameModel.score || 0) > 0) {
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

  document.dispatchEvent(new CustomEvent('auth:refresh', { bubbles: true }));

  authSection.scrollIntoView({ behavior: 'smooth' });
}

document.addEventListener('game:start', () => {
  launchGame(null, false);
});

document.addEventListener('room:join', (e) => {
  const roomId = e.detail?.roomId;
  const isHost = Boolean(e.detail?.isHost);
  launchGame(roomId, isHost);
});

document.addEventListener('room:created', (e) => {
  const { roomId, hostUser } = e.detail;
  activeRoomId = roomId;
  console.log(`[main] Room created: ${roomId} by host ${hostUser.displayName}`);

  roomService.joinRoom(roomId, {
    uid: hostUser.uid,
    name: hostUser.displayName,
    isHost: true,
    skinIndex: 0,
  });

  let unsubFriend = null;
  unsubFriend = roomService.onFriendJoined(roomId, hostUser.uid, (friendUid, friendData) => {
    console.log(`[main] Friend joined room ${roomId}! Auto-launching host into battleground...`, friendData);
    unsubFriend?.();

    const friendsOverlay = document.getElementById('friends-overlay');
    if (friendsOverlay) friendsOverlay.classList.add('hidden');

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

const urlParams = new URLSearchParams(window.location.search);
const inviteRoom = urlParams.get('room');

async function ensureAuthForInvite() {
  if (authService?.currentUser) return;

  if (authService?.onAuthChange) {
    const existing = await new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          unsub?.();
          resolve(null);
        }
      }, 600);
      const unsub = authService.onAuthChange((user) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          unsub?.();
          resolve(user);
        }
      });
    });
    if (existing) return;
  }

  if (authService?.loginAnonymous) {
    await authService.loginAnonymous().catch(() => null);
  }
}

if (inviteRoom) {
  console.log(`[main] Detected invite link for room: ${inviteRoom}`);
  ensureAuthForInvite().finally(() => {
    if (!gameController.isRunning) {
      launchGame(inviteRoom, false);
    }
  });
}
