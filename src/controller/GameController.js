/**
 * GameController.js
 * Purpose: Game loop coordinator — fixed timestep simulation, feeds input to model, synchronizes multiplayer.
 * Themes: Software design principles (Controller tier, Recycling machine pattern), Low coupling.
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { Events } from '../core/Events.js';
import { CONFIG } from '../config.js';

export class GameController {
  constructor({ eventBus, arena, gameModel, inputController, roomService = null }) {
    this.bus = eventBus;
    this.arena = arena;
    this.gameModel = gameModel;
    this.input = inputController;
    this.roomService = roomService;

    this.isRunning = false;
    this.lastTime = 0;
    this.animationFrameId = null;

    // Multiplayer room sync
    this.currentRoomId = null;
    this.syncIntervalTimer = null;

    this.#bindInputEvents();
  }

  #bindInputEvents() {
    this.bus.on(Events.INPUT_MOVE, (data) => {
      if (!this.arena.player || !this.arena.player.isAlive) return;
      const speedMult = this.arena.player.isDashing ? 1.85 : 1.0;
      this.arena.player.vx = data.vx * this.arena.player.speed * speedMult;
      this.arena.player.vy = data.vy * this.arena.player.speed * speedMult;
      this.arena.player.facing = data.facing;
    });

    this.bus.on(Events.INPUT_ATTACK, () => {
      if (!this.arena.player || !this.arena.player.isAlive) return;
      this.arena.player.attack();
    });

    this.bus.on(Events.INPUT_DASH, () => {
      if (!this.arena.player || !this.arena.player.isAlive) return;
      this.arena.player.dash();
    });
  }

  start(roomId = null) {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTime = performance.now();
    this.currentRoomId = roomId;

    this.input.attach();

    // Start 60Hz network sync if playing in a friendly battle room
    if (this.currentRoomId && this.roomService) {
      this.#startMultiplayerSync();
    }

    const loop = (currentTime) => {
      if (!this.isRunning) return;

      const dt = Math.min((currentTime - this.lastTime) / 1000, 0.1); // clamp delta to 100ms
      this.lastTime = currentTime;

      // Only advance physics and arena while actively playing
      if (this.gameModel.phase === 'playing') {
        this.input.update?.();
        this.arena.step(dt);
      }

      this.animationFrameId = requestAnimationFrame(loop);
    };

    this.animationFrameId = requestAnimationFrame(loop);
  }

  #startMultiplayerSync() {
    const uid = this.gameModel.user?.uid || 'guest';
    const myName = this.gameModel.user?.displayName || 'Mermaid';

    // 1. Listen for other players in the room
    this.roomUnsubscribe = this.roomService.onRemoteState(this.currentRoomId, uid, (remoteUid, remoteData) => {
      this.arena.syncRemotePlayer(remoteUid, remoteData);
    });

    // 2. Broadcast own state at 60Hz (~16.67ms refresh rate)
    const syncInterval = CONFIG.NETWORK_SYNC_INTERVAL_MS || (1000 / 60);
    this.syncIntervalTimer = setInterval(() => {
      if (!this.arena.player) return;
      const state = this.arena.player.serialize();
      state.name = myName;
      this.roomService.publishState(this.currentRoomId, uid, state);
    }, syncInterval);
  }

  stop() {
    this.isRunning = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.input.detach();

    if (this.syncIntervalTimer) {
      clearInterval(this.syncIntervalTimer);
      this.syncIntervalTimer = null;
    }
    if (this.roomUnsubscribe) {
      this.roomUnsubscribe();
      this.roomUnsubscribe = null;
    }
  }
}

