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
            {
              event: 'game:restart',
              target: 'playing',
            },
          ],
        },
        counting: {
          onEnter: () => {},
          transitions: [
            {
              event: 'game:restart',
              target: 'playing',
            },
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
            {
              event: 'player:defeated',
              target: 'counting',
              action: () => this.#onRequestPuzzle(),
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
    this.arena.player.isAttacking = false;
    this.arena.player.attackCooldown = 0;
    this.arena.player.attackDuration = 0;
    this.arena.player.dashCooldown = 0;
    this.arena.player.dashDuration = 0;
    this.arena.player.invulnerableTimer = 2.0; // 2 seconds spawn immunity
    this.arena.slashHitsThisSwing?.clear();

    this.bus.emit(Events.RESPAWN_SUCCEEDED, {
      power: this.arena.player.power,
      x: safePos.x,
      y: safePos.y,
    });
  }

  reset() {
    this.#stopCountdown();
    this.currentPuzzle = null;
    this.countdownSeconds = CONFIG.RESPAWN_COUNTDOWN_S || 10;
    if (this.fsm && this.fsm.currentState !== 'playing') {
      this.fsm.transition('game:restart');
    }
  }

  #onGameOver() {
    // Save high score to store when player does not count the fish or times out
    if (this.playerStore && this.gameModel.user) {
      const user = this.gameModel.user;
      const saveUid = user.accountUid || (user.uid ? user.uid.replace(/#.*/, '') : 'guest_player');
      const safeUid = String(saveUid).replace(/[.#$\[\]]/g, '_');
      const displayName = user.displayName || 'Mermaid Warrior';
      const finalScore = this.gameModel.score || 0;
      const finalPower = this.arena.player?.power || 1;

      this.playerStore.saveScore(
        safeUid,
        finalScore,
        finalPower,
        displayName
      ).catch(e => console.warn('[RespawnController] Save score failed:', e));

      try {
        if (typeof localStorage !== 'undefined') {
          const localProfiles = JSON.parse(localStorage.getItem('mermaid_arena_profiles') || '{}');
          const existing = localProfiles[safeUid] || {
            uid: safeUid,
            displayName,
            highScore: 0,
            gamesPlayed: 0,
            bestPower: 1,
          };
          existing.displayName = displayName;
          existing.gamesPlayed = (existing.gamesPlayed || 0) + 1;
          existing.highScore = Math.max(existing.highScore || 0, finalScore);
          existing.bestPower = Math.max(existing.bestPower || 1, finalPower);
          localProfiles[safeUid] = existing;
          localStorage.setItem('mermaid_arena_profiles', JSON.stringify(localProfiles));
        }
      } catch (err) {
        console.warn('[RespawnController] Local cache update error:', err);
      }
    }
  }

  destroy() {
    this.#stopCountdown();
    this.fsm.destroy();
  }
}

