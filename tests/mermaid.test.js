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

test('mermaid grows when defeating enemy and scales stats', () => {
  const m = new Mermaid({ id: 'm3', power: 1 });
  const initialMaxHp = m.maxHealth;
  const initialDmg = m.knifeDamage;
  const initialRadius = m.radius;

  m.grow(1);
  assert.equal(m.power, 2);
  assert.ok(m.maxHealth > initialMaxHp);
  assert.ok(m.knifeDamage > initialDmg);
  assert.ok(m.radius > initialRadius);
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

