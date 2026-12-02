/**
 * @fileoverview Heads-up display (health, power, score, kill-feed notifications) driven by EventBus events.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Event-driven HUD DOM updates and throttled boost cooldown display.
 *  - By Me: Reviewed HUD metrics and UID-aware kill/damage event matching.
 */
import { Events } from '../core/Events.js';

export class HudView {
  // Throttle accumulator for boost cooldown text (was a 100 ms setInterval).
  #boostAccum = 0;

  constructor(container, arena, gameModel, eventBus) {
    this.container = container;
    this.arena = arena;
    this.gameModel = gameModel;
    this.bus = eventBus;

    this.element = null;
    this.#build();
    this.#bindEvents();
  }

  #build() {
    this.element = document.createElement('div');
    this.element.className = 'game-hud hidden';
    this.element.innerHTML = `
      <!-- Top Left: Health & Power -->
      <div class="hud-top-left">
        <div class="hud-health-card">
          <div class="hud-health-meta">
            <span class="hud-health-label">HEALTH</span>
            <span class="hud-health-val" id="hud-hp-text">100 / 100</span>
          </div>
          <div class="hud-hp-track">
            <div class="hud-hp-fill" id="hud-hp-bar" style="width: 100%;"></div>
          </div>
        </div>

        <div class="hud-power-badge" id="hud-power-badge">
          <span class="hud-power-lbl">POWER</span>
          <span class="hud-power-val" id="hud-power-text">1</span>
        </div>

        <div class="hud-power-badge" id="hud-dash-badge" style="border-color: rgba(0, 229, 255, 0.45); min-width: 60px;">
          <span class="hud-power-lbl">BOOST</span>
          <span class="hud-power-val" id="hud-dash-text" style="color: #00e5ff; font-size: 13px;">READY</span>
        </div>
      </div>

      <!-- Top Right: Score & Kills -->
      <div class="hud-top-right">
        <div class="hud-score-card">
          <div class="hud-stat-item">
            <span class="hud-stat-title">SCORE</span>
            <span class="hud-stat-num" id="hud-score-val">0</span>
          </div>
          <div class="hud-stat-item">
            <span class="hud-stat-title">KILLS</span>
            <span class="hud-stat-num" id="hud-kills-val">0</span>
          </div>
        </div>
      </div>

      <!-- Top Center: Kill Feed -->
      <div class="hud-kill-feed" id="hud-kill-feed"></div>

      <!-- Bottom Center: Controls Reminder -->
      <div class="hud-controls-hint">
        <span>Mouse: Swim</span> &bull; <span>Right-Click / Shift: Speed Boost</span> &bull; <span>Hit Enemies: Attack</span>
      </div>

      <!-- Top Right Exit -->
      <button class="btn-hud-exit" id="btn-hud-exit" title="Exit to Menu">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 6L6 18M6 6l12 12"/>
        </svg>
      </button>
    `;

    this.container.appendChild(this.element);

    this.hpBar = this.element.querySelector('#hud-hp-bar');
    this.hpText = this.element.querySelector('#hud-hp-text');
    this.powerText = this.element.querySelector('#hud-power-text');
    this.dashText = this.element.querySelector('#hud-dash-text');
    this.scoreVal = this.element.querySelector('#hud-score-val');
    this.killsVal = this.element.querySelector('#hud-kills-val');
    this.killFeed = this.element.querySelector('#hud-kill-feed');
    this.btnExit = this.element.querySelector('#btn-hud-exit');

    this.btnExit.addEventListener('click', () => {
      this.bus.emit('game:exit');
    });

  }

  #bindEvents() {
    this.bus.on(Events.MERMAID_DAMAGED, (p) => {
      if ((p.id === 'player-local' || p.id === this.arena.player?.id) && this.arena.player) {
        this.updateHealth();
      }
    });

    this.bus.on(Events.PEARL_COLLECTED, () => {
      this.updateHealth();
      this.scoreVal.textContent = this.gameModel.score.toLocaleString();
    });

    this.bus.on(Events.MERMAID_GREW, (p) => {
      if (p.id === 'player-local' || p.id === this.arena.player?.id) {
        this.powerText.textContent = p.power;
        this.updateHealth();
        this.addNotification(`POWER INCREASED TO LEVEL ${p.power}!`, '#00e5ff');
      }
    });

    this.bus.on(Events.MERMAID_DEFEATED, (p) => {
      this.scoreVal.textContent = this.gameModel.score.toLocaleString();
      this.killsVal.textContent = this.gameModel.kills;

      if (p.killerIsPlayer || p.killerId === 'player-local' || p.killerId === this.arena.player?.id) {
        this.addNotification(`You defeated ${p.victimName}! (+Power & Score)`, '#00e676');
      } else if (p.isPlayer) {
        this.addNotification(`You were defeated by ${p.killerName}!`, '#ff1744');
      } else {
        this.addNotification(`${p.killerName} defeated ${p.victimName}`, 'rgba(255,255,255,0.7)');
      }
    });

    this.bus.on(Events.RESPAWN_SUCCEEDED, () => {
      this.updateHealth();
      this.addNotification('RESPAWNED WITH FULL HEALTH (POWER PRESERVED)', '#00e5ff');
    });
  }

  updateHealth() {
    if (!this.arena.player) return;
    const hp = Math.max(0, Math.round(this.arena.player.health));
    const max = this.arena.player.maxHealth;
    const pct = Math.max(0, Math.min(100, (hp / max) * 100));

    this.hpBar.style.width = `${pct}%`;
    this.hpText.textContent = `${hp} / ${max}`;

    if (pct > 50) {
      this.hpBar.style.backgroundColor = '#00e676';
    } else if (pct > 25) {
      this.hpBar.style.backgroundColor = '#ffea00';
    } else {
      this.hpBar.style.backgroundColor = '#ff1744';
    }
  }

  addNotification(msg, color = '#fff') {
    const item = document.createElement('div');
    item.className = 'hud-feed-item';
    item.style.color = color;
    item.textContent = msg;
    this.killFeed.appendChild(item);

    setTimeout(() => {
      item.classList.add('fade-out');
      setTimeout(() => item.remove(), 400);
    }, 3000);
  }

  updateBoost() {
    if (!this.arena.player || !this.dashText) return;
    const cd = this.arena.player.dashCooldown || 0;
    if (cd <= 0) {
      this.dashText.textContent = 'READY';
      this.dashText.style.color = '#00e5ff';
    } else {
      this.dashText.textContent = `${(cd / 1000).toFixed(1)}s`;
      this.dashText.style.color = '#80deea';
    }
  }

  show() {
    this.element.classList.remove('hidden');
    this.updateHealth();
    this.updateBoost();
    if (this.arena.player) {
      this.powerText.textContent = this.arena.player.power;
    }
    this.scoreVal.textContent = this.gameModel.score.toLocaleString();
    this.killsVal.textContent = this.gameModel.kills;

    this.updateBoost();
  }

  hide() {
    this.element.classList.add('hidden');
  }

  /**
   * Called once per render frame by GameController. Boost text is refreshed at
   * most every 100 ms (replaces the previous setInterval).
   */
  update(dt) {
    if (!this.arena.player || !this.dashText) return;
    this.#boostAccum = (this.#boostAccum || 0) + dt;
    if (this.#boostAccum < 0.1) return;
    this.#boostAccum = 0;
    this.updateBoost();
  }

  updateBoost() {
    if (!this.arena.player || !this.dashText) return;
    const cd = this.arena.player.dashCooldown || 0;
    if (cd <= 0) {
      this.dashText.textContent = 'READY';
      this.dashText.style.color = '#00e5ff';
    } else {
      this.dashText.textContent = `${(cd / 1000).toFixed(1)}s`;
      this.dashText.style.color = '#80deea';
    }
  }
}
