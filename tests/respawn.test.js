// tests/respawn.test.js
// Purpose: Unit tests for the Fish API respawn state machine (puzzle solve, power preservation, game over).
// Run: node --test tests/respawn.test.js
// Generated with Claude Sonnet and reviewed by the student.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../src/core/EventBus.js';
import { Events } from '../src/core/Events.js';
import { Arena } from '../src/model/Arena.js';
import { GameModel } from '../src/model/GameModel.js';
import { RespawnController } from '../src/controller/RespawnController.js';
import { MockFishService } from '../src/services/MockFishService.js';

test('correct puzzle answer respawns player keeping existing power level', async () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Player', 3); // starts with power 3
  const gameModel = new GameModel(bus);
  const fishService = new MockFishService();

  const controller = new RespawnController({
    eventBus: bus,
    fishService,
    gameModel,
    arena,
  });

  let respawned = false;
  bus.on(Events.RESPAWN_SUCCEEDED, (p) => {
    respawned = true;
    assert.equal(p.power, 3); // Power level must be preserved!
  });

  // 1. Player is defeated
  arena.player.health = 0;
  bus.emit(Events.MERMAID_DEFEATED, { id: 'player-local', isPlayer: true });

  // 2. Wait for mock puzzle to load
  await new Promise(r => setTimeout(r, 450));
  assert.equal(controller.fsm.currentState, 'counting');

  // 3. Submit correct answer
  const correctCount = controller.currentPuzzle.expectedCount;
  bus.emit(Events.ANSWER_SUBMITTED, correctCount);

  await new Promise(r => setTimeout(r, 20));

  assert.equal(respawned, true);
  assert.equal(controller.fsm.currentState, 'playing');
  assert.equal(arena.player.power, 3);
  assert.equal(arena.player.health, arena.player.maxHealth);

  controller.destroy();
});

test('wrong puzzle answer triggers game over and resets phase', async () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Player', 2);
  const gameModel = new GameModel(bus);
  const fishService = new MockFishService();

  const controller = new RespawnController({
    eventBus: bus,
    fishService,
    gameModel,
    arena,
  });

  let gameOverEmitted = false;
  bus.on(Events.GAME_OVER, () => { gameOverEmitted = true; });

  // 1. Defeat player
  arena.player.health = 0;
  bus.emit(Events.MERMAID_DEFEATED, { id: 'player-local', isPlayer: true });

  await new Promise(r => setTimeout(r, 450));

  // 2. Submit wrong answer
  bus.emit(Events.ANSWER_SUBMITTED, 9999);
  await new Promise(r => setTimeout(r, 20));

  assert.equal(gameOverEmitted, true);
  assert.equal(controller.fsm.currentState, 'gameover');

  controller.destroy();
});

test('failing to count fish saves high score to playerStore on gameover', async () => {
  const bus = new EventBus();
  const arena = new Arena(bus);
  arena.init('Player', 2);
  const gameModel = new GameModel(bus);
  gameModel.startGame({ uid: 'user-xyz', displayName: 'Coral Queen', isGuest: false });
  gameModel.score = 2450;
  const fishService = new MockFishService();

  let savedUid = null;
  let savedScore = null;
  let savedName = null;
  const mockPlayerStore = {
    saveScore: async (uid, score, power, name) => {
      savedUid = uid;
      savedScore = score;
      savedName = name;
    },
  };

  const controller = new RespawnController({
    eventBus: bus,
    fishService,
    gameModel,
    arena,
    playerStore: mockPlayerStore,
  });

  // 1. Defeat player
  arena.player.health = 0;
  bus.emit(Events.MERMAID_DEFEATED, { id: 'player-local', isPlayer: true });

  await new Promise(r => setTimeout(r, 450));

  // 2. Submit wrong answer (didn't count correctly)
  bus.emit(Events.ANSWER_SUBMITTED, 9999);
  await new Promise(r => setTimeout(r, 20));

  assert.equal(controller.fsm.currentState, 'gameover');
  assert.equal(savedUid, 'user-xyz');
  assert.equal(savedScore, 2450);
  assert.equal(savedName, 'Coral Queen');

  controller.destroy();
});

