/**
 * @fileoverview Unit tests for Mermaid stats, damage, power growth, attack, and dash cooldowns.
 * @references
 *  - Built-in Node.js test runner (node:test, node:assert/strict)
 *  - Test cases drafted with AI assistance (Claude Sonnet); reviewed and verified by student.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mermaid } from '../src/model/Mermaid.js';

test('mermaid initializes with default stats', () => {
  const m = new Mermaid({ id: 'm1', name: 'Ariel', power: 1 });
  assert.equal(m.id, 'm1');
  assert.equal(m.health, 100);
  assert.equal(m.maxHealth, 100);
  assert.equal(m.power, 1);
  assert.equal(m.isAlive, true);
});

test('mermaid takes damage and dies when health reaches zero', () => {
  const m = new Mermaid({ id: 'm2', power: 1 });
  const dmg = m.takeDamage(40);
  assert.equal(dmg, 40);
  assert.equal(m.health, 60);
  assert.equal(m.isAlive, true);

  m.takeDamage(70);
  assert.equal(m.health, 0);
  assert.equal(m.isAlive, false);
});

test('mermaid power level increases upon defeat while physical size stays constant', () => {
  const m = new Mermaid({ id: 'm3', power: 1 });
  const initialRadius = m.radius;

  m.grow(1);
  assert.equal(m.power, 2);
  assert.equal(m.radius, initialRadius, 'Mermaid size stays constant and does not get bigger');
});

test('knife attack triggers cooldown and prevents spamming', () => {
  const m = new Mermaid({ id: 'm4', power: 1 });
  assert.equal(m.canAttack(), true);

  const attacked = m.attack();
  assert.equal(attacked, true);
  assert.equal(m.isAttacking, true);
  assert.equal(m.canAttack(), false);

  m.step(0.7);
  assert.equal(m.canAttack(), true);
  assert.equal(m.isAttacking, false);
});

test('speed boost dash triggers cooldown, activates isDashing, and recovers after cooldown', () => {
  const m = new Mermaid({ id: 'm5', power: 1 });
  assert.equal(m.canDash(), true);
  assert.equal(m.isDashing, false);

  const dashed = m.dash();
  assert.equal(dashed, true);
  assert.equal(m.isDashing, true);
  assert.equal(m.canDash(), false);

  m.step(0.5);
  assert.equal(m.isDashing, false);
  assert.equal(m.canDash(), false);

  m.step(2.1);
  assert.equal(m.canDash(), true);
});
