/**
 * @fileoverview Mermaid combatant entity (health, power, knife attack cooldowns, dash, serialization).
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Combatant class structure, cooldown timers, and state serialization.
 *  - By Me: Tuned movement speeds, dash behavior, and verified stats/cooldowns in tests/mermaid.test.js.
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
    skinIndex = 0,
  } = {}) {
    this.id = id;
    this.name = name;
    this.isPlayer = isPlayer;
    this.isRemote = isRemote;
    this.skinIndex = skinIndex;

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;

    this.power = power;
    this.maxHealth = CONFIG.PLAYER_START_HEALTH || 100;
    this.health = this.maxHealth;
    this.knifeDamage = CONFIG.KNIFE_BASE_DAMAGE || 25;
    this.radius = 38;
    this.speed = 280;

    this.attackCooldown = 0;
    this.isAttacking = false;
    this.attackDuration = 0;
    this.swingId = 1;

    this.dashCooldown = 0;
    this.dashDuration = 0;
    this.maxDashCooldown = 2500;
    this.invulnerableTimer = 0;
  }

  #calculateMaxHealth(power) {
    return CONFIG.PLAYER_START_HEALTH || 100;
  }

  #calculateDamage(power) {
    return CONFIG.KNIFE_BASE_DAMAGE || 25;
  }

  get isAlive() {
    return this.health > 0;
  }

  get isDashing() {
    return this.dashDuration > 0;
  }

  canDash() {
    return this.isAlive && this.dashCooldown <= 0;
  }

  dash() {
    if (!this.canDash()) return false;
    this.dashCooldown = this.maxDashCooldown;
    this.dashDuration = 450;
    return true;
  }

  canAttack() {
    return this.isAlive && this.attackCooldown <= 0;
  }

  attack() {
    if (!this.canAttack()) return false;
    this.attackCooldown = CONFIG.KNIFE_COOLDOWN_MS || 600;
    this.isAttacking = true;
    this.attackDuration = 200;
    this.swingId = (this.swingId || 0) + 1;
    return true;
  }

  takeDamage(amount) {
    if (!this.isAlive) return 0;
    if (this.invulnerableTimer > 0) return 0;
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

    this.radius = 38;
    this.speed = 280;
    this.health = Math.min(this.maxHealth, this.health + 25);
  }

  step(dt) {

    if (this.attackCooldown > 0) {
      this.attackCooldown = Math.max(0, this.attackCooldown - dt * 1000);
    }
    if (this.attackDuration > 0) {
      this.attackDuration = Math.max(0, this.attackDuration - dt * 1000);
      if (this.attackDuration <= 0) {
        this.isAttacking = false;
      }
    }

    if (this.dashCooldown > 0) {
      this.dashCooldown = Math.max(0, this.dashCooldown - dt * 1000);
    }
    if (this.dashDuration > 0) {
      this.dashDuration = Math.max(0, this.dashDuration - dt * 1000);
    }

    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    }

    if (!this.isAlive) return;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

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
      isDashing: this.isDashing,
      skinIndex: this.skinIndex,
    };
  }
}
