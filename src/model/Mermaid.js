/**
 * Mermaid.js
 * Purpose: Domain entity representing a mermaid combatant (player, AI, or remote friend).
 * Themes: Software design principles (High cohesion, low coupling — knowing stats & doing actions, no views/DOM).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { CONFIG } from '../config.js';

export class Mermaid {
  constructor({
    id,
    name = 'Mermaid',
    x = 1000,
    y = 1000,
    facing = 0,
    power = CONFIG.PLAYER_START_POWER || 1,
    isPlayer = false,
    isRemote = false,
  } = {}) {
    this.id = id;
    this.name = name;
    this.isPlayer = isPlayer;
    this.isRemote = isRemote;

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing; // Radians: 0 = right, PI/2 = down, etc.

    this.power = power;
    this.maxHealth = this.#calculateMaxHealth(power);
    this.health = this.maxHealth;
    this.knifeDamage = this.#calculateDamage(power);
    this.radius = 25 + (power - 1) * 3;
    this.speed = Math.max(140, 220 - (power - 1) * 5); // Larger mermaids are slightly heavier

    this.attackCooldown = 0; // ms remaining before can slash again
    this.isAttacking = false;
    this.attackDuration = 0; // timer for the visual slash arc
  }

  #calculateMaxHealth(power) {
    return CONFIG.PLAYER_START_HEALTH + (power - 1) * (CONFIG.HEALTH_SCALE_PER_POWER || 20);
  }

  #calculateDamage(power) {
    return CONFIG.KNIFE_BASE_DAMAGE + (power - 1) * (CONFIG.DAMAGE_SCALE_PER_POWER || 5);
  }

  get isAlive() {
    return this.health > 0;
  }

  canAttack() {
    return this.isAlive && this.attackCooldown <= 0;
  }

  attack() {
    if (!this.canAttack()) return false;
    this.attackCooldown = CONFIG.KNIFE_COOLDOWN_MS || 600;
    this.isAttacking = true;
    this.attackDuration = 200; // 200ms swing duration
    return true;
  }

  takeDamage(amount) {
    if (!this.isAlive) return 0;
    const actualDamage = Math.min(this.health, Math.max(0, amount));
    this.health -= actualDamage;
    return actualDamage;
  }

  heal(amount) {
    if (!this.isAlive) return 0;
    const actualHeal = Math.min(this.maxHealth - this.health, amount);
    this.health += actualHeal;
    return actualHeal;
  }

  grow(powerBonus = (CONFIG.GROWTH_POWER_PER_KILL || 1)) {
    this.power += powerBonus;
    const oldMax = this.maxHealth;
    this.maxHealth = this.#calculateMaxHealth(this.power);
    this.health += (this.maxHealth - oldMax); // Gain extra health on level up
    this.knifeDamage = this.#calculateDamage(this.power);
    this.radius = 25 + (this.power - 1) * 3;
    this.speed = Math.max(140, 220 - (this.power - 1) * 5);
  }

  step(dt) {
    // Update attack timers
    if (this.attackCooldown > 0) {
      this.attackCooldown = Math.max(0, this.attackCooldown - dt * 1000);
    }
    if (this.attackDuration > 0) {
      this.attackDuration = Math.max(0, this.attackDuration - dt * 1000);
      if (this.attackDuration <= 0) {
        this.isAttacking = false;
      }
    }

    if (!this.isAlive) return;

    // Movement integration
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Arena boundary clamping
    const width = CONFIG.ARENA_WIDTH || 2000;
    const height = CONFIG.ARENA_HEIGHT || 2000;
    this.x = Math.max(this.radius, Math.min(width - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(height - this.radius, this.y));
  }

  serialize() {
    return {
      id: this.id,
      name: this.name,
      x: Math.round(this.x),
      y: Math.round(this.y),
      facing: Number(this.facing.toFixed(2)),
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      power: this.power,
      isAttacking: this.isAttacking,
    };
  }
}

