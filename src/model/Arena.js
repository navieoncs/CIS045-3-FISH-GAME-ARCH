/**
 * @fileoverview 2D Arena simulation model (bounds, knife arc collision, fish particles, AI & remote player sync).
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Arena physics, snapshot interpolation buffer, and combat/pearl resolution.
 *  - By Me: Directed multi-player spread spawns, distinct skins, killerIsPlayer/eaterIsPlayer event flags, and verified via tests/arena.test.js.
 */
import { CONFIG } from '../config.js';
import { Events } from '../core/Events.js';
import { Mermaid } from './Mermaid.js';
import { AiBrain } from './AiBrain.js';

// Remote entity interpolation configuration (see config.js).
const REMOTE_INTERPOLATION_DELAY_MS = CONFIG.REMOTE_INTERPOLATION_DELAY_MS ?? 80; // render behind live
const REMOTE_SNAPSHOT_BUFFER_MS = CONFIG.REMOTE_SNAPSHOT_BUFFER_MS ?? 200;        // snapshot retention
const REMOTE_MAX_SNAPSHOTS = 24;                                                    // per-remote buffer cap

export class Arena {
  constructor(eventBus) {
    this.bus = eventBus;
    this.width = CONFIG.ARENA_WIDTH || 2000;
    this.height = CONFIG.ARENA_HEIGHT || 2000;

    this.player = null;
    this.remotePlayers = new Map();
    // Snapshot buffer for entity interpolation: uid -> [{t, x, y, facing}], newest last.
    this.remoteSnapshots = new Map();
    this.aiMermaids = [];
    this.pearls = [];
    this.nextEntityId = 1;
    this.isFriendlyBattle = false;

    this.slashHitsThisSwing = new Set();

    // Reused working array for entity iteration. Returned array must not be
    // retained by callers beyond synchronous use; it is overwritten each call.
    this._allMermaids = [];
  }

  init(playerName = 'Player', power = (CONFIG.PLAYER_START_POWER || 1), isFriendlyBattle = false, playerId = 'player-local', isHost = false) {
    this.isFriendlyBattle = isFriendlyBattle;

    let spawnX = this.width / 2;
    let spawnY = this.height / 2;
    let spawnFacing = 0;
    let skinIndex = 0;

    if (isFriendlyBattle) {
      if (isHost) {
        spawnX = this.width / 2 - 200;
        spawnFacing = 0;
        skinIndex = 0;
      } else {
        const pos = this.findSafeSpawnPosition(220);
        spawnX = pos.x;
        spawnY = pos.y;
        spawnFacing = Math.atan2(this.height / 2 - spawnY, this.width / 2 - spawnX);
        let hash = 0;
        for (let i = 0; i < String(playerId).length; i++) {
          hash = ((hash << 5) - hash + String(playerId).charCodeAt(i)) | 0;
        }
        skinIndex = (Math.abs(hash) % 6) + 1;
      }
    }

    this.player = new Mermaid({
      id: playerId,
      name: playerName,
      x: spawnX,
      y: spawnY,
      facing: spawnFacing,
      power,
      isPlayer: true,
      skinIndex,
    });
    if (isFriendlyBattle) {
      this.player.invulnerableTimer = 2.0;
    }

    this.aiMermaids = [];
    this.remotePlayers.clear();
    this.pearls = [];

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
        skinIndex: (i % 5) + 2,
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
      if (species === 3) radius = 38;
      else if (species === 2) radius = 32;
      else if (species === 1 || species === 5) radius = 28;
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
    const list = this._allMermaids;
    list.length = 0;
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

    if (this.player) {
      this.player.step(dt);
    }

    const now = performance.now();
    for (const remote of this.remotePlayers.values()) {
      remote.step(dt);
      // Entity interpolation: render remote mermaids ~REMOTE_INTERPOLATION_DELAY_MS
      // behind live snapshot updates so they glide between server ticks instead
      // of snapping or stuttering. Falls back to target smoothing when no
      // snapshot history exists yet (e.g. just-joined remote).
      this.#interpolateRemote(remote, dt, now);
    }

    for (const { mermaid, brain } of this.aiMermaids) {
      brain.update(dt, allMermaids, this.pearls);
      mermaid.step(dt);
    }

    this.stepFish(dt);

    this.resolveContactAttacks();

    this.resolveCombat();

    this.resolvePearls();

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

        if (dist <= contactDist) {
          if (m1.canAttack()) {
            m1.attack();
          }
          if (m2.canAttack()) {
            m2.attack();
          }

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
        fish.facing += (Math.random() - 0.5) * 1.1;
      }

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
                killerIsPlayer: attacker.isPlayer,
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
            eaterIsPlayer: eater.isPlayer,
            value: fish.value,
            healthHealed: healed,
            x: fish.x,
            y: fish.y,
          });

          this.pearls.splice(i, 1);
          const facing = Math.random() * Math.PI * 2;
          const speed = 45 + Math.random() * 45;
          const species = Math.floor(Math.random() * 8);
          let radius = 26;
          if (species === 3) radius = 38;
          else if (species === 2) radius = 32;
          else if (species === 1 || species === 5) radius = 28;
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
    if (this.isFriendlyBattle) return;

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

  #lerpAngle(a, b, s) {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * s;
  }

  #interpolateRemote(remote, dt, now) {
    const snaps = this.remoteSnapshots.get(remote.id);
    const renderTime = now - REMOTE_INTERPOLATION_DELAY_MS;

    if (!snaps || snaps.length === 0) {
      // Fallback: smooth-track the latest target (no snapshot history yet).
      if (typeof remote.targetX === 'number' && typeof remote.targetY === 'number') {
        const factor = 1 - Math.exp(-25 * dt);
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
      return;
    }

    // Find the snapshot segment bracketing the render time.
    let idx = -1;
    for (let i = 0; i < snaps.length - 1; i++) {
      if (snaps[i].t <= renderTime && renderTime <= snaps[i + 1].t) {
        idx = i;
        break;
      }
    }

    if (idx >= 0) {
      const a = snaps[idx];
      const b = snaps[idx + 1];
      const span = b.t - a.t;
      const s = span > 0 ? (renderTime - a.t) / span : 0;
      remote.x = a.x + (b.x - a.x) * s;
      remote.y = a.y + (b.y - a.y) * s;
      remote.facing = this.#lerpAngle(a.facing ?? remote.facing, b.facing ?? remote.facing, s);
    } else if (renderTime > snaps[snaps.length - 1].t) {
      // Ahead of the latest snapshot: hold the latest known state (no extrapolation overshoot).
      const latest = snaps[snaps.length - 1];
      remote.x = latest.x;
      remote.y = latest.y;
      if (typeof latest.facing === 'number') remote.facing = latest.facing;
    } else {
      // Behind the earliest snapshot: snap to the earliest known state.
      const earliest = snaps[0];
      remote.x = earliest.x;
      remote.y = earliest.y;
      if (typeof earliest.facing === 'number') remote.facing = earliest.facing;
    }
    remote.vx = 0;
    remote.vy = 0;
  }

  syncRemotePlayer(uid, data) {
    if (!uid || !data) return;
    if (this.player && this.player.id === uid) return;
    if (data._removed) {
      this.removeRemotePlayer(uid);
      this.remoteSnapshots.delete(uid);
      return;
    }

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

    if (typeof data.x === 'number' && typeof data.y === 'number') {
      const now = performance.now();
      const snaps = this.remoteSnapshots.get(uid) || [];
      const jumped = snaps.length === 0 || Math.hypot(data.x - remote.x, data.y - remote.y) > 250;
      if (jumped) {
        // Large correction: snap immediately and reset the snapshot buffer.
        remote.x = data.x;
        remote.y = data.y;
        snaps.length = 0;
      }
      if (typeof data.facing === 'number') remote.facing = data.facing;

      // Record the authoritative snapshot for client-side interpolation.
      snaps.push({
        t: now,
        x: data.x,
        y: data.y,
        facing: typeof data.facing === 'number' ? data.facing : remote.facing,
      });
      const cutoff = now - REMOTE_SNAPSHOT_BUFFER_MS;
      while (snaps.length > 0 && snaps[0].t < cutoff) snaps.shift();
      if (snaps.length > REMOTE_MAX_SNAPSHOTS) snaps.shift();
      this.remoteSnapshots.set(uid, snaps);
    }

    // Keep target fields for the no-history fallback path.
    if (typeof data.x === 'number') remote.targetX = data.x;
    if (typeof data.y === 'number') remote.targetY = data.y;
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
