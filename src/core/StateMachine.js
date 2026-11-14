/**
 * StateMachine.js
 * Purpose: Reusable finite state machine with guards, entry/exit actions, and timed transitions.
 * Themes: Event-driven programming (statecharts, guard conditions, time events, entry actions).
 * Generated with Claude Sonnet and reviewed by the student.
 */
export class StateMachine {
  #states;
  #current;
  #clock;
  #timerHandle = null;

  /**
   * @param {Object} states - State config: { [name]: { onEnter?, onExit?, transitions: [{event, guard?, action?, target, after?}] } }
   * @param {string} initial - Initial state name
   * @param {Object} clock - Injectable clock: { now(), setTimeout(fn,ms), clearTimeout(h) } — defaults to global
   */
  constructor(states, initial, clock = { now: Date.now, setTimeout, clearTimeout }) {
    this.#states = states;
    this.#current = initial;
    this.#clock = clock;
    // Run onEnter for initial state
    states[initial]?.onEnter?.();
  }

  get currentState() { return this.#current; }

  /**
   * Attempt a transition triggered by event name and optional payload.
   * Checks guard if present. Runs exit, action, then enter in that order.
   */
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

  /**
   * Schedule a timed transition: fires event after ms milliseconds.
   * Clears any existing timer first.
   */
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
