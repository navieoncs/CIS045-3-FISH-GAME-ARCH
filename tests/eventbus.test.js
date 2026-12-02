/**
 * @fileoverview Unit tests for EventBus publish/subscribe behavior.
 * @references
 *  - Built-in Node.js test runner (node:test, node:assert/strict)
 *  - Test cases drafted with AI assistance (Claude Sonnet); reviewed and verified by student.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../src/core/EventBus.js';

test('emit calls subscribed handler with payload', () => {
  const bus = new EventBus();
  let received;
  bus.on('test', (p) => received = p);
  bus.emit('test', 42);
  assert.equal(received, 42);
});

test('unsubscribe stops handler from being called', () => {
  const bus = new EventBus();
  let count = 0;
  const off = bus.on('test', () => count++);
  bus.emit('test');
  off();
  bus.emit('test');
  assert.equal(count, 1);
});

test('multiple handlers for same event all fire', () => {
  const bus = new EventBus();
  let total = 0;
  bus.on('x', () => total += 1);
  bus.on('x', () => total += 2);
  bus.emit('x');
  assert.equal(total, 3);
});

test('emit with no subscribers does not throw', () => {
  const bus = new EventBus();
  assert.doesNotThrow(() => bus.emit('nobody-listening'));
});

test('handlers from different events do not cross-fire', () => {
  const bus = new EventBus();
  let fired = false;
  bus.on('a', () => fired = true);
  bus.emit('b');
  assert.equal(fired, false);
});
