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
      skinIndex: isFriendlyBattle ? (isHost ? 0 : 1) : 0,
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
        skinIndex: (i % 5) + 2, // Skins 2 to 6 (Mermaids 3 to 7)
      });
      const brain = new AiBrain(mermaid);
      this.aiMermaids.push({ mermaid, brain });
    }
  }

  spawnPearls(count) {
    for (let i = 0; i < count; i++) {
      const facing = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 45;
      const species = i % 8;
      let radius = 26;
      if (species === 3) radius = 38; // Dolphin: larger & majestic
      else if (species === 2) radius = 32; // Sea Turtle
      else if (species === 1 || species === 5) radius = 28; // Jellyfish & Octopus
      else radius = 25; // Clownfish, Pufferfish, Seahorse, Angelfish

      this.pearls.push({
        id: `fish-${this.nextEntityId++}`,
        x: 80 + Math.random() * (this.width - 160),
        y: 80 + Math.random() * (this.height - 160),
        vx: Math.cos(facing) * speed,
        vy: Math.sin(facing) * speed,
        facing,
        speed,
        turnTimer: 1 + Math.random() * 2,
        wigglePhase: Math.random() * Math.PI * 2,
        radius,
        value: CONFIG.PEARL_SCORE_VALUE || 50,
        healthValue: CONFIG.PEARL_HEALTH_VALUE || 15,
        species,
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

    // 2. Step Remote Players with continuous 60fps exponential smoothing
    for (const remote of this.remotePlayers.values()) {
      remote.step(dt);
      if (typeof remote.targetX === 'number' && typeof remote.targetY === 'number') {
        const factor = 1 - Math.exp(-25 * dt); // Buttery smooth 60fps tracking
        const prevX = remote.x;
        const prevY = remote.y;
        remote.x += (remote.targetX - remote.x) * factor;
        remote.y += (remote.targetY - remote.y) * factor;
        if (dt > 0) {
          remote.vx = (remote.x - prevX) / dt;
          remote.vy = (remote.y - prevY) / dt;
        }
      }
      if (typeof remote.targetFacing === 'number') {
        let diff = remote.targetFacing - remote.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const factor = 1 - Math.exp(-25 * dt);
        remote.facing += diff * factor;
      }
    }

    // 3. Update & Step AI
    for (const { mermaid, brain } of this.aiMermaids) {
      brain.update(dt, allMermaids, this.pearls);
      mermaid.step(dt);
    }

    // 4. Update Swimming Fish (Hitpoints particles)
    this.stepFish(dt);

    // 5. Contact Collisions (Bumping into an enemy counts as an attack)
    this.resolveContactAttacks();

    // 6. Resolve Combat (Damage resolution, slash arcs, and kills)
    this.resolveCombat();

    // 7. Collect Swimming Fish (Heal hitpoints)
    this.resolvePearls();

    // 8. Respawn defeated AI mermaids to keep arena lively
    this.replenishAi();
  }

  resolveContactAttacks() {
    const allMermaids = this.getAllMermaids();

    for (let i = 0; i < allMermaids.length; i++) {
      const m1 = allMermaids[i];
      if (!m1.isAlive) continue;

      for (let j = i + 1; j < allMermaids.length; j++) {
        const m2 = allMermaids[j];
        if (!m2.isAlive) continue;

        const dx = m2.x - m1.x;
        const dy = m2.y - m1.y;
        const dist = Math.hypot(dx, dy);
        const contactDist = m1.radius + m2.radius;

        // When touching / colliding with each other, it counts as an attack!
        if (dist <= contactDist) {
          if (m1.canAttack()) {
            m1.attack();
          }
          if (m2.canAttack()) {
            m2.attack();
          }

          // Gentle separation impulse so bodies don't stick or overlap
          if (dist > 0.001) {
            const overlap = (contactDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            m1.x -= nx * overlap;
            m1.y -= ny * overlap;
            m2.x += nx * overlap;
            m2.y += ny * overlap;
          }
        }
      }
    }
  }

  stepFish(dt) {
    for (const fish of this.pearls) {
      fish.turnTimer = (fish.turnTimer || 0) - dt;
      if (fish.turnTimer <= 0) {
        fish.turnTimer = 1.2 + Math.random() * 2.0;
        fish.facing += (Math.random() - 0.5) * 1.1; // Smooth wandering
      }

      // Smooth turning away from 1080p boundaries
      const margin = 80;
      if (fish.x < margin && Math.cos(fish.facing) < 0) {
        fish.facing = Math.PI - fish.facing + (Math.random() - 0.5) * 0.4;
      } else if (fish.x > this.width - margin && Math.cos(fish.facing) > 0) {
        fish.facing = Math.PI - fish.facing + (Math.random() - 0.5) * 0.4;
      }
      if (fish.y < margin && Math.sin(fish.facing) < 0) {
        fish.facing = -fish.facing + (Math.random() - 0.5) * 0.4;
      } else if (fish.y > this.height - margin && Math.sin(fish.facing) > 0) {
        fish.facing = -fish.facing + (Math.random() - 0.5) * 0.4;
      }

      const spd = fish.speed || 55;
      fish.vx = Math.cos(fish.facing) * spd;
      fish.vy = Math.sin(fish.facing) * spd;

      fish.x += fish.vx * dt;
      fish.y += fish.vy * dt;

      // Ensure fish stay bounded inside the 1080p box
      fish.x = Math.max(fish.radius, Math.min(this.width - fish.radius, fish.x));
      fish.y = Math.max(fish.radius, Math.min(this.height - fish.radius, fish.y));

      fish.wigglePhase = (fish.wigglePhase || 0) + dt * 12;
    }
  }

  resolveCombat() {
    const allMermaids = this.getAllMermaids();

    for (const attacker of allMermaids) {
      if (!attacker.isAlive || !attacker.isAttacking) continue;

      const attackRange = (CONFIG.KNIFE_RANGE || 80) + attacker.radius;
      const arcHalf = ((CONFIG.KNIFE_ARC_DEGREES || 60) * (Math.PI / 180)) / 2;

      for (const victim of allMermaids) {
        if (victim.id === attacker.id || !victim.isAlive) continue;

        const hitKey = `${attacker.id}->${victim.id}-swing-${attacker.swingId || 0}`;
        if (this.slashHitsThisSwing.has(hitKey)) continue;

        const dx = victim.x - attacker.x;
        const dy = victim.y - attacker.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= attackRange + victim.radius) {
          // Direct physical contact/hit OR inside attack facing arc
          const isContact = dist <= attacker.radius + victim.radius;
          let inArc = false;
          if (!isContact) {
            const angleToVictim = Math.atan2(dy, dx);
            let angleDiff = Math.abs(angleToVictim - attacker.facing);
            while (angleDiff > Math.PI) angleDiff = Math.abs(angleDiff - Math.PI * 2);
            inArc = angleDiff <= arcHalf;
          }

          if (isContact || inArc) {
            this.slashHitsThisSwing.add(hitKey);
            // Exactly 25% of victim max health per hit (takes exactly 4 hits to kill)
            const damage = Math.round(victim.maxHealth * 0.25);
            const dmg = victim.takeDamage(damage);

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
    const eaters = [this.player, ...this.remotePlayers.values()].filter(p => p && p.isAlive);
    if (eaters.length === 0) return;

    for (let i = this.pearls.length - 1; i >= 0; i--) {
      const fish = this.pearls[i];
      for (const eater of eaters) {
        const dist = Math.hypot(eater.x - fish.x, eater.y - fish.y);
        if (dist <= eater.radius + fish.radius) {
          const healed = eater.heal(fish.healthValue);
          this.bus.emit(Events.PEARL_COLLECTED, {
            id: fish.id,
            eaterId: eater.id,
            value: fish.value,
            healthHealed: healed,
            x: fish.x,
            y: fish.y,
          });

          // Respawn a new swimming sea creature in a fresh spot
          this.pearls.splice(i, 1);
          const facing = Math.random() * Math.PI * 2;
          const speed = 45 + Math.random() * 45;
          const species = Math.floor(Math.random() * 8);
          let radius = 26;
          if (species === 3) radius = 38; // Dolphin
          else if (species === 2) radius = 32; // Sea Turtle
          else if (species === 1 || species === 5) radius = 28; // Jellyfish & Octopus
          else radius = 25;

          this.pearls.push({
            id: `fish-${this.nextEntityId++}`,
            x: 80 + Math.random() * (this.width - 160),
            y: 80 + Math.random() * (this.height - 160),
            vx: Math.cos(facing) * speed,
            vy: Math.sin(facing) * speed,
            facing,
            speed,
            turnTimer: 1 + Math.random() * 2,
            wigglePhase: Math.random() * Math.PI * 2,
            radius,
            value: CONFIG.PEARL_SCORE_VALUE || 50,
            healthValue: CONFIG.PEARL_HEALTH_VALUE || 15,
            species,
          });
          break;
        }
      }
    }
  }

  replenishAi() {
    if (this.isFriendlyBattle) return; // In friendly battle mode, never spawn AI bots!

    // Filter out defeated AI mermaids to keep the entity array clean
    this.aiMermaids = this.aiMermaids.filter(ai => ai.mermaid.isAlive);
    const targetCount = CONFIG.AI_COUNT || 5;
    while (this.aiMermaids.length < targetCount) {
      const pos = this.findSafeSpawnPosition();
      const aiPower = Math.max(1, (this.player?.power || 1) + Math.floor(Math.random() * 3) - 1);
      const mermaid = new Mermaid({
        id: `ai-${this.nextEntityId++}`,
        name: `Siren-${this.nextEntityId}`,
        x: pos.x,
        y: pos.y,
        power: aiPower,
        skinIndex: (this.nextEntityId % 5) + 2,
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
        skinIndex: typeof data.skinIndex === 'number' ? data.skinIndex : 1,
      });
      remote.targetX = remote.x;
      remote.targetY = remote.y;
      remote.targetFacing = remote.facing;
      this.remotePlayers.set(uid, remote);
    }

    if (typeof data.skinIndex === 'number') remote.skinIndex = data.skinIndex;

    // Smooth position interpolation targets (instant snap on huge teleport/spawn > 250px)
    if (typeof data.x === 'number') {
      remote.targetX = data.x;
      if (Math.hypot(data.x - remote.x, (data.y ?? remote.y) - remote.y) > 250) {
        remote.x = data.x;
      }
    }
    if (typeof data.y === 'number') {
      remote.targetY = data.y;
      if (Math.hypot((data.x ?? remote.x) - remote.x, data.y - remote.y) > 250) {
        remote.y = data.y;
      }
    }
    if (typeof data.facing === 'number') remote.targetFacing = data.facing;
    if (typeof data.health === 'number') remote.health = data.health;
    if (typeof data.maxHealth === 'number') remote.maxHealth = data.maxHealth;
    if (typeof data.power === 'number') remote.power = data.power;
    remote.isAttacking = Boolean(data.isAttacking);
    if (typeof data.isDashing === 'boolean') remote.isDashing = data.isDashing;
  }

  removeRemotePlayer(uid) {
    this.remotePlayers.delete(uid);
  }
}

