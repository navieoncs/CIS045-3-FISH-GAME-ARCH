// tests/arena.test.js
// Purpose: Unit tests for Arena (world bounds, knife collisions, pearl gathering).
// Run: node --test tests/arena.test.js
// Generated with Claude Sonnet and reviewed by the student.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Arena } from '../src/model/Arena.js';
import { EventBus } from '../src/core/EventBus.js';
import { Events } from '../src/core/Events.js';

test('arena initializes player, AI mermaids, and pearls', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Player1', 1);

  assert.ok(arena.player);
  assert.equal(arena.player.name, 'Player1');
  assert.equal(arena.aiMermaids.length, 5);
  assert.equal(arena.pearls.length, 15);
});

test('knife combat registers hit and deals damage to enemy in arc', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Attacker', 1);

  // Position an enemy right in front of the player
  const victim = arena.aiMermaids[0].mermaid;
  victim.x = arena.player.x + 40;
  victim.y = arena.player.y;
  arena.player.facing = 0; // facing right toward victim

  const damagedEvents = [];
  bus.on(Events.MERMAID_DAMAGED, (e) => { damagedEvents.push(e); });

  arena.player.attack();
  arena.step(0.016); // step 1 frame

  const hitOnVictim = damagedEvents.find(e => e.attackerId === arena.player.id);
  assert.ok(hitOnVictim);
  assert.equal(hitOnVictim.id, victim.id);
  assert.equal(hitOnVictim.attackerId, arena.player.id);
});

test('collecting pearl emits event and heals player', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Player', 1);

  arena.player.takeDamage(30);
  const hpBefore = arena.player.health;

  // Place a pearl right on player
  arena.pearls[0].x = arena.player.x;
  arena.pearls[0].y = arena.player.y;

  let collected = false;
  bus.on(Events.PEARL_COLLECTED, () => { collected = true; });

  arena.step(0.016);

  assert.equal(collected, true);
  assert.ok(arena.player.health > hpBefore);
});

test('friendly battle mode initializes with 0 AI bots (pure player duel)', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('HostPlayer', 1, true, 'host-123', true); // isFriendlyBattle = true, isHost = true

  assert.equal(arena.aiMermaids.length, 0);
  assert.equal(arena.isFriendlyBattle, true);
  assert.equal(arena.player.id, 'host-123');
  assert.equal(arena.player.x, 760); // 1920 / 2 - 200
  assert.equal(arena.player.facing, 0);
});

test('fish particles move and wander across the 1080p arena', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Player', 1);

  const initialFish = arena.pearls[0];
  const startX = initialFish.x;
  const startY = initialFish.y;

  // Step 10 frames
  for (let i = 0; i < 10; i++) {
    arena.step(0.016);
  }

  // Fish must move in the water
  assert.ok(initialFish.x !== startX || initialFish.y !== startY);
  assert.ok(initialFish.x >= initialFish.radius && initialFish.x <= arena.width);
  assert.ok(initialFish.y >= initialFish.radius && initialFish.y <= arena.height);
});

test('remote player synchronization updates position and adds remote mermaid', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Host', 1, true, 'host-uid', true);

  // Sync a remote friend
  arena.syncRemotePlayer('friend-uid', {
    name: 'Tidal Blade',
    x: 1200,
    y: 1000,
    facing: Math.PI,
    health: 95,
    maxHealth: 100,
    power: 2,
    isAttacking: false,
  });

  assert.equal(arena.remotePlayers.size, 1);
  const friend = arena.remotePlayers.get('friend-uid');
  assert.ok(friend);
  assert.equal(friend.name, 'Tidal Blade');
  assert.equal(friend.isRemote, true);
  assert.equal(arena.getAllMermaids().length, 2); // Exactly 2 players, 0 AI bots
});
