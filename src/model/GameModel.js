/**
 * @fileoverview Session state model tracking player score, kills, active user identity, and game phase.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Event-driven score/kill/phase tracking class.
 *  - By Me: Fixed authenticated UID kill/score attribution and remote-player pearl isolation; verified via tests/gamemodel.test.js.
 */
import { Events } from '../core/Events.js';

export class GameModel {
  constructor(eventBus) {
    this.bus = eventBus;
    this.score = 0;
    this.kills = 0;
    this.phase = 'lobby';
    this.user = null;

    this.#bindEvents();
  }

  #bindEvents() {
    this.bus.on(Events.PEARL_COLLECTED, (payload = {}) => {
      const isLocalEater =
        payload.eaterIsPlayer === true ||
        payload.eaterId === 'player-local' ||
        (this.user?.uid && payload.eaterId === this.user.uid) ||
        (payload.eaterIsPlayer === undefined && payload.eaterId === undefined);

      if (isLocalEater) {
        this.score += payload.value || 50;
      }
    });

    this.bus.on(Events.MERMAID_DEFEATED, (payload = {}) => {
      const isLocalKiller =
        payload.killerIsPlayer === true ||
        payload.killerId === 'player-local' ||
        (this.user?.uid && payload.killerId === this.user.uid);

      if (isLocalKiller) {
        this.kills++;
        this.score += 250;
      }
      if (payload.isPlayer) {
        this.phase = 'counting';
      }
    });

    this.bus.on(Events.RESPAWN_SUCCEEDED, () => {
      this.phase = 'playing';
    });

    this.bus.on(Events.GAME_OVER, () => {
      this.phase = 'gameover';
    });
  }

  startGame(user) {
    this.user = user;
    this.score = 0;
    this.kills = 0;
    this.phase = 'playing';
  }

  reset() {
    this.score = 0;
    this.kills = 0;
    this.phase = 'lobby';
  }
}
