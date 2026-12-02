/**
 * @fileoverview Autonomous AI controller implementing Wander, Chase, Flee, and Attack states.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): FSM AI steering and target-selection logic.
 *  - By Me: Reviewed AI aggression/flee thresholds and tested in solo arena gameplay.
 */
import { CONFIG } from '../config.js';

export const AiState = Object.freeze({
  WANDER: 'wander',
  CHASE:  'chase',
  FLEE:   'flee',
  ATTACK: 'attack',
});

export class AiBrain {
  constructor(mermaid) {
    this.mermaid = mermaid;
    this.state = AiState.WANDER;
    this.target = null;
    this.wanderAngle = Math.random() * Math.PI * 2;
    this.wanderTimer = 0;
  }

  update(dt, nearbyMermaids = [], nearbyPearls = []) {
    if (!this.mermaid.isAlive) {
      this.mermaid.vx = 0;
      this.mermaid.vy = 0;
      return;
    }

    const aliveOthers = nearbyMermaids.filter(m => m.id !== this.mermaid.id && m.isAlive);

    let nearestStronger = null;
    let minFleeDist = Infinity;
    let nearestWeaker = null;
    let minChaseDist = Infinity;

    for (const other of aliveOthers) {
      const dx = other.x - this.mermaid.x;
      const dy = other.y - this.mermaid.y;
      const dist = Math.hypot(dx, dy);

      if (other.power > this.mermaid.power) {
        if (dist < (CONFIG.AI_FLEE_RANGE || 250) && dist < minFleeDist) {
          minFleeDist = dist;
          nearestStronger = other;
        }
      } else {
        if (dist < (CONFIG.AI_CHASE_RANGE || 300) && dist < minChaseDist) {
          minChaseDist = dist;
          nearestWeaker = other;
        }
      }
    }

    if (nearestStronger) {
      this.state = AiState.FLEE;
      this.target = nearestStronger;
    } else if (nearestWeaker) {
      if (minChaseDist <= (CONFIG.KNIFE_RANGE || 80) + this.mermaid.radius) {
        this.state = AiState.ATTACK;
      } else {
        this.state = AiState.CHASE;
      }
      this.target = nearestWeaker;
    } else {
      this.state = AiState.WANDER;
      this.target = null;
    }

    switch (this.state) {
      case AiState.FLEE: {
        const dx = this.mermaid.x - this.target.x;
        const dy = this.mermaid.y - this.target.y;
        const angle = Math.atan2(dy, dx);
        this.mermaid.facing = angle;
        this.mermaid.vx = Math.cos(angle) * this.mermaid.speed * 1.1;
        this.mermaid.vy = Math.sin(angle) * this.mermaid.speed * 1.1;
        break;
      }

      case AiState.ATTACK: {
        const dx = this.target.x - this.mermaid.x;
        const dy = this.target.y - this.mermaid.y;
        const angle = Math.atan2(dy, dx);
        this.mermaid.facing = angle;
        this.mermaid.vx = Math.cos(angle) * this.mermaid.speed * 0.4;
        this.mermaid.vy = Math.sin(angle) * this.mermaid.speed * 0.4;
        if (this.mermaid.canAttack()) {
          this.mermaid.attack();
        }
        break;
      }

      case AiState.CHASE: {
        const dx = this.target.x - this.mermaid.x;
        const dy = this.target.y - this.mermaid.y;
        const angle = Math.atan2(dy, dx);
        this.mermaid.facing = angle;
        this.mermaid.vx = Math.cos(angle) * this.mermaid.speed;
        this.mermaid.vy = Math.sin(angle) * this.mermaid.speed;
        break;
      }

      case AiState.WANDER:
      default: {

        if (nearbyPearls.length > 0) {
          const pearl = nearbyPearls[0];
          const dx = pearl.x - this.mermaid.x;
          const dy = pearl.y - this.mermaid.y;
          const angle = Math.atan2(dy, dx);
          this.mermaid.facing = angle;
          this.mermaid.vx = Math.cos(angle) * this.mermaid.speed * 0.7;
          this.mermaid.vy = Math.sin(angle) * this.mermaid.speed * 0.7;
        } else {
          this.wanderTimer -= dt;
          if (this.wanderTimer <= 0) {
            this.wanderAngle += (Math.random() - 0.5) * 1.5;
            this.wanderTimer = 1.5 + Math.random() * 2;
          }
          this.mermaid.facing = this.wanderAngle;
          this.mermaid.vx = Math.cos(this.wanderAngle) * this.mermaid.speed * 0.6;
          this.mermaid.vy = Math.sin(this.wanderAngle) * this.mermaid.speed * 0.6;
        }
        break;
      }
    }
  }
}
