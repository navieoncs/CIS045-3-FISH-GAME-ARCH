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
    this.bus.on(Events.PEARL_COLLECTED, (payload) => {
      this.score += payload.value || 50;
    });

    this.bus.on(Events.MERMAID_DEFEATED, (payload) => {
      if (payload.killerId === 'player-local') {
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
