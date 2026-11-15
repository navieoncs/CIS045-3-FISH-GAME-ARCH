// tests/mermaid.test.js
// Purpose: Unit tests for Mermaid entity (stats, damage, growth, knife timing).
// Run: node --test tests/mermaid.test.js
// Generated with Claude Sonnet and reviewed by the student.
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

  // Stepping forward in time reduces cooldown
  m.step(0.7); // 700ms elapsed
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

  // Stepping 0.5s: dash duration (450ms) expires, but cooldown (2500ms) still active
  m.step(0.5);
  assert.equal(m.isDashing, false);
  assert.equal(m.canDash(), false);

  // Stepping remaining 2.1s completes cooldown
  m.step(2.1);
  assert.equal(m.canDash(), true);
});


