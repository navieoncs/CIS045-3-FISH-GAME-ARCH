/**
 * RespawnController.js
 * Purpose: Coordinates the Fish API fish-counting puzzle, 10s countdown, and player lifecycle.
 * Themes: Event-driven programming (Finite state machine, guards, time events), Interoperability (Fish API).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { Events } from '../core/Events.js';
import { StateMachine } from '../core/StateMachine.js';
import { CONFIG } from '../config.js';

export class RespawnController {
  constructor({ eventBus, fishService, gameModel, arena, playerStore, clock = { now: Date.now, setTimeout, clearTimeout } }) {
    this.bus = eventBus;
    this.fishService = fishService;
    this.gameModel = gameModel;
    this.arena = arena;
    this.playerStore = playerStore;
    this.clock = clock;

    this.currentPuzzle = null;
    this.countdownSeconds = CONFIG.RESPAWN_COUNTDOWN_S || 10;
    this.countdownTimer = null;

    this.fsm = this.#buildStateMachine();
    this.#bindBusEvents();
  }

  #buildStateMachine() {
    return new StateMachine(
      {
        playing: {
          transitions: [
            {
              event: 'player:defeated',
              target: 'counting',
              action: () => this.#onRequestPuzzle(),
            },
          ],
        },
        counting: {
          onEnter: () => {},
          transitions: [
            {
              event: 'answer:submitted',
              guard: ({ isCorrect }) => isCorrect === true,
              target: 'playing',
              action: () => this.#onRespawnSuccess(),
            },
            {
              event: 'answer:submitted',
              guard: ({ isCorrect }) => isCorrect === false,
              target: 'gameover',
              action: () => this.#onGameOver(),
            },
            {
              event: 'timer:timeout',
              target: 'gameover',
              action: () => this.#onGameOver(),
            },
          ],
          onExit: () => {
            this.#stopCountdown();
          },
        },
        gameover: {
          onEnter: () => {
            this.bus.emit(Events.GAME_OVER, {
              finalScore: this.gameModel.score,
              kills: this.gameModel.kills,
            });
          },
          transitions: [
            {
              event: 'game:restart',
              target: 'playing',
            },
          ],
        },
      },
      'playing',
      this.clock
    );
  }

  #bindBusEvents() {
    this.bus.on(Events.MERMAID_DEFEATED, (payload) => {
      if (payload.isPlayer) {
        this.fsm.transition('player:defeated');
      }
    });

    this.bus.on(Events.ANSWER_SUBMITTED, async (guess) => {
      if (this.fsm.currentState !== 'counting' || !this.currentPuzzle) return;
      const isCorrect = await this.fishService.checkAnswer(this.currentPuzzle, guess);
      this.fsm.transition('answer:submitted', { isCorrect });
    });
  }

  async #onRequestPuzzle() {
    this.bus.emit(Events.PUZZLE_REQUESTED);

    try {
      this.currentPuzzle = await this.fishService.getPuzzle();
      this.bus.emit(Events.PUZZLE_LOADED, this.currentPuzzle);
      this.#startCountdown();
    } catch (err) {
      console.warn('[RespawnController] Puzzle fetch failed:', err);
      this.bus.emit(Events.PUZZLE_FAILED_TO_LOAD, err);
      // Timeout immediately if offline puzzle also fails
      this.fsm.transition('timer:timeout');
    }
  }

  #startCountdown() {
    this.#stopCountdown();
    this.countdownSeconds = CONFIG.RESPAWN_COUNTDOWN_S || 10;
    this.bus.emit(Events.TIMER_TICK, this.countdownSeconds);

    this.countdownTimer = setInterval(() => {
      this.countdownSeconds -= 1;
      this.bus.emit(Events.TIMER_TICK, this.countdownSeconds);

      if (this.countdownSeconds <= 0) {
        this.#stopCountdown();
        this.fsm.transition('timer:timeout');
      }
    }, 1000);
  }

  #stopCountdown() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  #onRespawnSuccess() {
    // Respawn with full health, keeping existing power!
    const safePos = this.arena.findSafeSpawnPosition();
    this.arena.player.x = safePos.x;
    this.arena.player.y = safePos.y;
    this.arena.player.health = this.arena.player.maxHealth;
    this.arena.player.vx = 0;
    this.arena.player.vy = 0;

    this.bus.emit(Events.RESPAWN_SUCCEEDED, {
      power: this.arena.player.power,
      x: safePos.x,
      y: safePos.y,
    });
  }

  #onGameOver() {
    // Save high score to store if user is signed in
    if (this.playerStore && this.gameModel.user && !this.gameModel.user.isGuest) {
      this.playerStore.saveScore(
        this.gameModel.user.uid,
        this.gameModel.score,
        this.arena.player?.power || 1
      ).catch(e => console.warn('[RespawnController] Save score failed:', e));
    }
  }

  destroy() {
    this.#stopCountdown();
    this.fsm.destroy();
  }
}

