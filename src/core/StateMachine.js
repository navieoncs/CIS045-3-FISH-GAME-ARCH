/**
 * @fileoverview Reusable Finite State Machine supporting guards, onEnter/onExit hooks, and timed transitions.
 * @references
 *  - Generated with AI assistance (Claude Sonnet); reviewed by student (see AI_USAGE.md).
 */
export class StateMachine {
  #states;
  #current;
  #clock;
  #timerHandle = null;

  constructor(states, initial, clock = { now: Date.now, setTimeout, clearTimeout }) {
    this.#states = states;
    this.#current = initial;
    this.#clock = clock;

    states[initial]?.onEnter?.();
  }

  get currentState() { return this.#current; }

  transition(event, payload) {
    const stateDef = this.#states[this.#current];
    if (!stateDef) return false;
    const trans = stateDef.transitions?.find(
      t => t.event === event && (!t.guard || t.guard(payload))
    );
    if (!trans) return false;
    this.#clearTimer();
    stateDef.onExit?.();
    trans.action?.(payload);
    this.#current = trans.target;
    this.#states[trans.target]?.onEnter?.();
    return true;
  }

  startTimer(event, ms, payload) {
    this.#clearTimer();
    this.#timerHandle = this.#clock.setTimeout(() => {
      this.transition(event, payload);
    }, ms);
  }

  #clearTimer() {
    if (this.#timerHandle !== null) {
      this.#clock.clearTimeout(this.#timerHandle);
      this.#timerHandle = null;
    }
  }

  destroy() { this.#clearTimer(); }
}
