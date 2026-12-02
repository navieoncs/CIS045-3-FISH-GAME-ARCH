/**
 * @fileoverview Unit tests for GameModel UID scoring and remote/AI pearl isolation.
 * @references
 *  - Built-in Node.js test runner (node:test, node:assert/strict)
 *  - Test cases added during student-directed bug-fix verification (Gemini-assisted).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../src/core/EventBus.js';
import { Events } from '../src/core/Events.js';
import { GameModel } from '../src/model/GameModel.js';

test('GameModel tracks kills and score for authenticated UIDs as well as local default id', () => {
  const bus = new EventBus();
  const model = new GameModel(bus);
  model.startGame({ uid: 'firebase-uid-123#tab_1', displayName: 'Siren' });

  bus.emit(Events.PEARL_COLLECTED, {
    id: 'fish-1',
    eaterId: 'firebase-uid-123#tab_1',
    eaterIsPlayer: true,
    value: 50,
  });

  bus.emit(Events.MERMAID_DEFEATED, {
    id: 'ai-1',
    killerId: 'firebase-uid-123#tab_1',
    killerIsPlayer: true,
    isPlayer: false,
  });

  assert.equal(model.score, 300);
  assert.equal(model.kills, 1);
});

test('GameModel ignores pearl points collected by remote or AI mermaids', () => {
  const bus = new EventBus();
  const model = new GameModel(bus);
  model.startGame({ uid: 'host-uid', displayName: 'Host' });

  bus.emit(Events.PEARL_COLLECTED, {
    id: 'fish-2',
    eaterId: 'remote-friend-uid',
    eaterIsPlayer: false,
    value: 50,
  });

  assert.equal(model.score, 0);
});
