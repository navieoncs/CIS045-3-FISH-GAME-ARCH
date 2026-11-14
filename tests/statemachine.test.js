// tests/statemachine.test.js
// Purpose: Unit tests for StateMachine (FSM with guards, entry/exit, timed transitions).
// Run: node --test tests/statemachine.test.js
// Generated with Claude Sonnet and reviewed by the student.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StateMachine } from '../src/core/StateMachine.js';

test('initial state is set correctly', () => {
  const sm = new StateMachine({ idle: { transitions: [] } }, 'idle');
  assert.equal(sm.currentState, 'idle');
});

test('onEnter is called for initial state', () => {
  let entered = false;
  new StateMachine({ idle: { onEnter: () => entered = true, transitions: [] } }, 'idle');
  assert.equal(entered, true);
});

test('transition changes state', () => {
  const sm = new StateMachine({
    idle: { transitions: [{ event: 'go', target: 'running' }] },
    running: { transitions: [] }
  }, 'idle');
  sm.transition('go');
  assert.equal(sm.currentState, 'running');
});

test('guard blocks transition when it returns false', () => {
  const sm = new StateMachine({
    idle: { transitions: [{ event: 'go', guard: () => false, target: 'running' }] },
    running: { transitions: [] }
  }, 'idle');
  sm.transition('go');
  assert.equal(sm.currentState, 'idle');
});

test('onExit and onEnter called in correct order', () => {
  const log = [];
  const sm = new StateMachine({
    idle: {
      onExit: () => log.push('exit-idle'),
      transitions: [{ event: 'go', target: 'running' }]
    },
    running: {
      onEnter: () => log.push('enter-running'),
      transitions: []
    }
  }, 'idle');
  sm.transition('go');
  assert.deepEqual(log, ['exit-idle', 'enter-running']);
});

test('timed transition fires after delay', async () => {
  let timerCb;
  const fakeClock = {
    now: Date.now,
    setTimeout: (fn, ms) => { timerCb = fn; return 1; },
    clearTimeout: () => {}
  };
  const sm = new StateMachine({
    counting: { transitions: [{ event: 'timeout', target: 'gameover' }] },
    gameover: { transitions: [] }
  }, 'counting', fakeClock);
  sm.startTimer('timeout', 10000);
  timerCb(); // simulate timer firing
  assert.equal(sm.currentState, 'gameover');
});
