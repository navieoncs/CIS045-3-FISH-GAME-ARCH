/**
 * @fileoverview Main requestAnimationFrame fixed-timestep loop coordinator and multiplayer sync controller.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Fixed-timestep accumulator loop, rAF error guard, and decoupled network publish loop.
 *  - By Me: Verified 60Hz decoupled multiplayer sync, join notifications, and clean room re-subscription.
 */
import { Events } from '../core/Events.js';
import { CONFIG } from '../config.js';

const FIXED_DT = 1 / (CONFIG.LOGIC_TICK_HZ || 60);
const MAX_SUB_STEPS = CONFIG.MAX_LOGIC_SUB_STEPS || 5;
const MAX_DT = Math.min(CONFIG.RENDER_MAX_DT || 0.1, 0.25); // seconds — clamp tab-switch spikes

export class GameController {
  constructor({ eventBus, arena, gameModel, inputController, arenaView = null, hudView = null, roomService = null }) {
    this.bus = eventBus;
    this.arena = arena;
    this.gameModel = gameModel;
    this.input = inputController;
    this.arenaView = arenaView;
    this.hudView = hudView;
    this.roomService = roomService;

    this.isRunning = false;
    this.lastTime = 0;
    this.animationFrameId = null;

    this.currentRoomId = null;
    this.roomUnsubscribe = null;

    // Fixed-tick accumulators (seconds).
    this.stepAccumulator = 0;
    this.networkAccumulator = 0;
    this.networkSendInterval = (CONFIG.NETWORK_SEND_INTERVAL_MS ?? CONFIG.NETWORK_SYNC_INTERVAL_MS ?? 1000 / 60) / 1000;

    this.#bindInputEvents();
  }

  #bindInputEvents() {
    // Discrete actions still flow through the event bus.
    this.bus.on(Events.INPUT_ATTACK, () => {
      if (!this.arena.player || !this.arena.player.isAlive) return;
      this.arena.player.attack();
    });

    this.bus.on(Events.INPUT_DASH, () => {
      if (!this.arena.player || !this.arena.player.isAlive) return;
      this.arena.player.dash();
    });

    /*
     * Continuous movement does NOT use the event bus. InputController.update()
     * caches the latest move in `this.input.lastMove` and GameController applies
     * it once per fixed logic tick (#applyContinuousInput). This decouples input
     * from the DOM mousemove frequency (no input event storm) while keeping
     * turning/boost response instant — the local player is client-side predicted.
     */
  }

  #applyContinuousInput() {
    const move = this.input.lastMove;
    const player = this.arena.player;
    if (!move || !player || !player.isAlive) return;
    const speedMult = player.isDashing ? 1.85 : 1.0;
    player.vx = move.vx * player.speed * speedMult;
    player.vy = move.vy * player.speed * speedMult;
    player.facing = move.facing;
  }

  #publishPlayerState() {
    const uid = this.gameModel.user?.uid || 'guest';
    const myName = this.gameModel.user?.displayName || 'Mermaid';
    if (!this.arena.player || !this.roomService) return;
    const state = this.arena.player.serialize();
    state.name = myName;
    this.roomService.publishState(this.currentRoomId, uid, state);
  }

  start(roomId = null) {
    if (this.isRunning) {
      this.stop();
    }
    this.isRunning = true;
    this.lastTime = performance.now();
    this.currentRoomId = roomId;
    this.stepAccumulator = 0;
    this.networkAccumulator = 0;

    this.input.attach();

    if (this.currentRoomId && this.roomService) {
      this.roomUnsubscribe = this.roomService.onRemoteState(this.currentRoomId, this.gameModel.user?.uid || 'guest', (remoteUid, remoteData) => {
        const isNewRemote = remoteData && !remoteData._removed && !this.arena.remotePlayers.has(remoteUid);
        this.arena.syncRemotePlayer(remoteUid, remoteData);
        if (isNewRemote) {
          this.hudView?.addNotification(
            `${remoteData.name || 'Player'} joined! (${this.arena.remotePlayers.size + 1} in arena)`,
            '#00e676'
          );
        }
      });
    }

    const loop = (currentTime) => {
      if (!this.isRunning) return;

      try {
        // 1. Frame time, clamped so switching tabs cannot cause huge jumps.
        const dt = Math.min((currentTime - this.lastTime) / 1000, MAX_DT);
        this.lastTime = currentTime;

        // 2. Fixed-tick simulation: game speed is independent of render FPS.
        this.stepAccumulator += dt;
        let subSteps = 0;
        while (this.stepAccumulator >= FIXED_DT && subSteps < MAX_SUB_STEPS) {
          this.input.update?.();
          this.#applyContinuousInput();
          if (this.gameModel.phase === 'playing') {
            this.arena.step(FIXED_DT);
          }
          this.stepAccumulator -= FIXED_DT;
          subSteps++;
        }
        // Interpolation alpha in [0, 1] for sub-tick render smoothing.
        const alpha = Math.min(1, Math.max(0, this.stepAccumulator / FIXED_DT));

        // 3. Network publish at a fixed rate, decoupled from the render rate (no catch-up bursts).
        if (this.currentRoomId && this.roomService) {
          this.networkAccumulator += dt;
          if (this.networkAccumulator >= this.networkSendInterval) {
            this.#publishPlayerState();
            this.networkAccumulator %= this.networkSendInterval;
          }
        }

        // 4. Variable-refresh render with sub-tick alpha; HUD throttled internally.
        this.arenaView?.render(dt, alpha, FIXED_DT);
        this.hudView?.update(dt);
      } catch (err) {
        console.error('[GameController] Loop error:', err);
      }

      this.animationFrameId = requestAnimationFrame(loop);
    };

    this.animationFrameId = requestAnimationFrame(loop);
  }

  stop() {
    this.isRunning = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.input.detach();
    this.stepAccumulator = 0;
    this.networkAccumulator = 0;

    if (this.roomUnsubscribe) {
      this.roomUnsubscribe();
      this.roomUnsubscribe = null;
    }
  }
}
