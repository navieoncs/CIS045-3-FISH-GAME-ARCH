/**
 * Arena.js
 * Purpose: Game world coordinator managing space, bounds, collision, combat, and entity lifecycles.
 * Themes: Software design principles (High cohesion, low coupling), Event-driven architecture.
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { CONFIG } from '../config.js';
import { Events } from '../core/Events.js';
import { Mermaid } from './Mermaid.js';
import { AiBrain } from './AiBrain.js';

export class Arena {
  constructor(eventBus) {
    this.bus = eventBus;
    this.width = CONFIG.ARENA_WIDTH || 2000;
    this.height = CONFIG.ARENA_HEIGHT || 2000;

    this.player = null;
    this.remotePlayers = new Map(); // uid -> Mermaid
    this.aiMermaids = []; // Array of { mermaid: Mermaid, brain: AiBrain }
    this.pearls = [];     // Array of { id, x, y, radius, value }
    this.nextEntityId = 1;
    this.isFriendlyBattle = false;

    this.slashHitsThisSwing = new Set(); // Prevents multi-hit per knife slash
  }

  init(playerName = 'Player', power = (CONFIG.PLAYER_START_POWER || 1), isFriendlyBattle = false, playerId = 'player-local', isHost = false) {
    this.isFriendlyBattle = isFriendlyBattle;

    const spawnX = isFriendlyBattle
      ? (isHost ? this.width / 2 - 200 : this.width / 2 + 200)
      : this.width / 2;
    const spawnFacing = isFriendlyBattle ? (isHost ? 0 : Math.PI) : 0;

    this.player = new Mermaid({
      id: playerId,
      name: playerName,
      x: spawnX,
      y: this.height / 2,
      facing: spawnFacing,
      power,
      isPlayer: true,
    });

    this.aiMermaids = [];
    this.remotePlayers.clear();
    this.pearls = [];

    // Only spawn AI bots in solo mode — in friendly battles, ONLY the two player accounts fight!
    if (!isFriendlyBattle) {
      this.spawnAiMermaids(CONFIG.AI_COUNT || 5);
    }
    this.spawnPearls(CONFIG.PEARL_COUNT || 15);
  }

  spawnAiMermaids(count) {
    const aiNames = ['Abyss Lurker', 'Coral Fang', 'Tidal Hunter', 'Siren Blade', 'Deep Nomad', 'Foam Viper'];
    for (let i = 0; i < count; i++) {
      const pos = this.findSafeSpawnPosition();
      const aiPower = Math.max(1, (this.player?.power || 1) + Math.floor(Math.random() * 3) - 1);
      const mermaid = new Mermaid({
        id: `ai-${this.nextEntityId++}`,
        name: aiNames[i % aiNames.length],
        x: pos.x,
        y: pos.y,
        power: aiPower,
      });
      const brain = new AiBrain(mermaid);
      this.aiMermaids.push({ mermaid, brain });
    }
  }

  spawnPearls(count) {
    for (let i = 0; i < count; i++) {
      this.pearls.push({
        id: `pearl-${this.nextEntityId++}`,
        x: 60 + Math.random() * (this.width - 120),
        y: 60 + Math.random() * (this.height - 120),
        radius: 12,
        value: CONFIG.PEARL_SCORE_VALUE || 50,
        healthValue: CONFIG.PEARL_HEALTH_VALUE || 10,
      });
    }
  }

  findSafeSpawnPosition(minDist = 300) {
    for (let attempts = 0; attempts < 30; attempts++) {
      const x = 100 + Math.random() * (this.width - 200);
      const y = 100 + Math.random() * (this.height - 200);

      const all = this.getAllMermaids();
      const tooClose = all.some(m => Math.hypot(m.x - x, m.y - y) < minDist);
      if (!tooClose) return { x, y };
    }
    return { x: this.width * 0.2 + Math.random() * this.width * 0.6, y: this.height * 0.2 + Math.random() * this.height * 0.6 };
  }

  getAllMermaids() {
    const list = [];
    if (this.player) list.push(this.player);
    for (const remote of this.remotePlayers.values()) list.push(remote);
    for (const ai of this.aiMermaids) list.push(ai.mermaid);
    return list;
  }

  step(dt) {
    if (this.slashHitsThisSwing.size > 200) {
      this.slashHitsThisSwing.clear();
    }
    const allMermaids = this.getAllMermaids();

    // 1. Step Player
    if (this.player) {
      this.player.step(dt);
    }

    // 2. Step Remote Players
    for (const remote of this.remotePlayers.values()) {
      remote.step(dt);
    }

    // 3. Update & Step AI
    for (const { mermaid, brain } of this.aiMermaids) {
      brain.update(dt, allMermaids, this.pearls);
      mermaid.step(dt);
    }

    // 4. Resolve Combat (Knife Hits)
    this.resolveCombat();

    // 5. Collect Pearls
    this.resolvePearls();

    // 6. Respawn defeated AI mermaids to keep arena lively
    this.replenishAi();
  }

  resolveCombat() {
    const allMermaids = this.getAllMermaids();

    for (const attacker of allMermaids) {
      if (!attacker.isAlive || !attacker.isAttacking) continue;

      const attackRange = (CONFIG.KNIFE_RANGE || 80) + attacker.radius;
      const arcHalf = ((CONFIG.KNIFE_ARC_DEGREES || 60) * (Math.PI / 180)) / 2;

      for (const victim of allMermaids) {
        if (victim.id === attacker.id || !victim.isAlive) continue;

        const hitKey = `${attacker.id}->${victim.id}-${Math.floor(attacker.attackCooldown)}`;
        if (this.slashHitsThisSwing.has(hitKey)) continue;

        const dx = victim.x - attacker.x;
        const dy = victim.y - attacker.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= attackRange + victim.radius) {
          // Check if victim is inside knife facing arc
          const angleToVictim = Math.atan2(dy, dx);
          let angleDiff = Math.abs(angleToVictim - attacker.facing);
          while (angleDiff > Math.PI) angleDiff = Math.abs(angleDiff - Math.PI * 2);

          if (angleDiff <= arcHalf) {
            this.slashHitsThisSwing.add(hitKey);
            const dmg = victim.takeDamage(attacker.knifeDamage);

            this.bus.emit(Events.MERMAID_DAMAGED, {
              id: victim.id,
              attackerId: attacker.id,
              amount: dmg,
              health: victim.health,
              x: victim.x,
              y: victim.y,
            });

            if (!victim.isAlive) {
              attacker.grow(CONFIG.GROWTH_POWER_PER_KILL || 1);
              this.bus.emit(Events.MERMAID_GREW, {
                id: attacker.id,
                power: attacker.power,
              });

              this.bus.emit(Events.MERMAID_DEFEATED, {
                id: victim.id,
                victimName: victim.name,
                killerId: attacker.id,
                killerName: attacker.name,
                isPlayer: victim.isPlayer,
              });
            }
          }
        }
      }
    }
  }

  resolvePearls() {
    if (!this.player || !this.player.isAlive) return;

    for (let i = this.pearls.length - 1; i >= 0; i--) {
      const pearl = this.pearls[i];
      const dist = Math.hypot(this.player.x - pearl.x, this.player.y - pearl.y);
      if (dist <= this.player.radius + pearl.radius) {
        this.player.heal(pearl.healthValue);
        this.bus.emit(Events.PEARL_COLLECTED, {
          id: pearl.id,
          value: pearl.value,
          x: pearl.x,
          y: pearl.y,
        });

        // Respawn pearl in a fresh spot
        this.pearls.splice(i, 1);
        this.pearls.push({
          id: `pearl-${this.nextEntityId++}`,
          x: 60 + Math.random() * (this.width - 120),
          y: 60 + Math.random() * (this.height - 120),
          radius: 12,
          value: CONFIG.PEARL_SCORE_VALUE || 50,
          healthValue: CONFIG.PEARL_HEALTH_VALUE || 10,
        });
      }
    }
  }

  replenishAi() {
    if (this.isFriendlyBattle) return; // In friendly battle mode, never spawn AI bots!

    const aliveAi = this.aiMermaids.filter(ai => ai.mermaid.isAlive);
    const targetCount = CONFIG.AI_COUNT || 5;
    if (aliveAi.length < targetCount) {
      const pos = this.findSafeSpawnPosition();
      const aiPower = Math.max(1, (this.player?.power || 1) + Math.floor(Math.random() * 3) - 1);
      const mermaid = new Mermaid({
        id: `ai-${this.nextEntityId++}`,
        name: `Siren-${this.nextEntityId}`,
        x: pos.x,
        y: pos.y,
        power: aiPower,
      });
      const brain = new AiBrain(mermaid);
      this.aiMermaids.push({ mermaid, brain });
    }
  }

  // --- Remote Multiplayer Sync (Friendly Battle) ---
  syncRemotePlayer(uid, data) {
    if (!uid || !data) return;
    if (this.player && this.player.id === uid) return; // Don't sync self as remote

    let remote = this.remotePlayers.get(uid);
    if (!remote) {
      remote = new Mermaid({
        id: uid,
        name: data.name || 'Friend',
        x: typeof data.x === 'number' ? data.x : this.width / 2 + 200,
        y: typeof data.y === 'number' ? data.y : this.height / 2,
        power: data.power || 1,
        isRemote: true,
      });
      this.remotePlayers.set(uid, remote);
    }

    // Smooth position interpolation
    if (typeof data.x === 'number') remote.x = remote.x + (data.x - remote.x) * 0.4;
    if (typeof data.y === 'number') remote.y = remote.y + (data.y - remote.y) * 0.4;
    if (typeof data.facing === 'number') remote.facing = data.facing;
    if (typeof data.health === 'number') remote.health = data.health;
    if (typeof data.maxHealth === 'number') remote.maxHealth = data.maxHealth;
    if (typeof data.power === 'number') remote.power = data.power;
    remote.isAttacking = Boolean(data.isAttacking);
  }

  removeRemotePlayer(uid) {
    this.remotePlayers.delete(uid);
  }
}

