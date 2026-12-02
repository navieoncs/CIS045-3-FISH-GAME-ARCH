/**
 * @fileoverview Unit tests for Arena initialization, combat, pearls, and remote player sync.
 * @references
 *  - Built-in Node.js test runner (node:test, node:assert/strict)
 *  - Test cases drafted with AI assistance (Claude Sonnet / Gemini); reviewed and verified by student.
 */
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

  const victim = arena.aiMermaids[0].mermaid;
  victim.x = arena.player.x + 40;
  victim.y = arena.player.y;
  arena.player.facing = 0;

  const damagedEvents = [];
  bus.on(Events.MERMAID_DAMAGED, (e) => { damagedEvents.push(e); });

  arena.player.attack();
  arena.step(0.016);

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
  arena.init('HostPlayer', 1, true, 'host-123', true);

  assert.equal(arena.aiMermaids.length, 0);
  assert.equal(arena.isFriendlyBattle, true);
  assert.equal(arena.player.id, 'host-123');
  assert.equal(arena.player.x, 760);
  assert.equal(arena.player.facing, 0);
});

test('fish particles move and wander across the 1080p arena', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Player', 1);

  const initialFish = arena.pearls[0];
  const startX = initialFish.x;
  const startY = initialFish.y;

  for (let i = 0; i < 10; i++) {
    arena.step(0.016);
  }

  assert.ok(initialFish.x !== startX || initialFish.y !== startY);
  assert.ok(initialFish.x >= initialFish.radius && initialFish.x <= arena.width);
  assert.ok(initialFish.y >= initialFish.radius && initialFish.y <= arena.height);
});

test('remote player synchronization updates position and adds remote mermaid', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Host', 1, true, 'host-uid', true);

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
  assert.equal(arena.getAllMermaids().length, 2);

  arena.syncRemotePlayer('friend-2', { name: 'Coral Fang', x: 500, y: 400 });
  arena.syncRemotePlayer('friend-3', { name: 'Deep Siren', x: 900, y: 700 });
  assert.equal(arena.remotePlayers.size, 3);
  assert.equal(arena.getAllMermaids().length, 4);

  arena.syncRemotePlayer('friend-2', { _removed: true });
  assert.equal(arena.remotePlayers.size, 2);
  assert.equal(arena.getAllMermaids().length, 3);
});

test('bumping or hitting an enemy mermaid automatically triggers attack and deals damage on contact', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Attacker', 1);

  const victim = arena.aiMermaids[0].mermaid;

  victim.x = arena.player.x + arena.player.radius + victim.radius - 2;
  victim.y = arena.player.y;

  const damagedEvents = [];
  bus.on(Events.MERMAID_DAMAGED, (e) => { damagedEvents.push(e); });

  arena.step(0.016);

  assert.equal(arena.player.isAttacking, true, 'Player should automatically attack on contact');
  const hitOnVictim = damagedEvents.find(e => e.attackerId === arena.player.id && e.id === victim.id);
  assert.ok(hitOnVictim, 'Victim should take damage from contact attack');
});

test('each hit reduces victim hitpoints by 25% and takes exactly 4 hits to defeat', () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Attacker', 1);

  const victim = arena.aiMermaids[0].mermaid;
  victim.x = arena.player.x + 40;
  victim.y = arena.player.y;
  arena.player.facing = 0;

  assert.equal(victim.health, 100);

  arena.player.attack();
  arena.step(0.016);
  assert.equal(victim.health, 75, 'Hit 1 reduces HP to 75%');

  arena.player.attackCooldown = 0;
  arena.player.attack();
  arena.step(0.016);
  assert.equal(victim.health, 50, 'Hit 2 reduces HP to 50%');

  arena.player.attackCooldown = 0;
  arena.player.attack();
  arena.step(0.016);
  assert.equal(victim.health, 25, 'Hit 3 reduces HP to 25%');

  arena.player.attackCooldown = 0;
  arena.player.attack();
  arena.step(0.016);
  assert.equal(victim.health, 0, 'Hit 4 reduces HP to 0%');
  assert.equal(victim.isAlive, false, 'Victim should be defeated after 4 hits');
});
