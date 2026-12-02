/**
 * @fileoverview Lightweight Publish/Subscribe EventBus (Observer pattern) for decoupled event-driven communication.
 * @references
 *  - AI Assistance (Claude Sonnet): Observer pattern implementation (on, emit, unsubscribe).
 *  - By Me: Reviewed event dispatch behavior and verified against unit tests in tests/eventbus.test.js.
 */
export class EventBus {
  #handlers = new Map();

  on(type, handler) {
    if (!this.#handlers.has(type)) this.#handlers.set(type, new Set());
    this.#handlers.get(type).add(handler);
    return () => this.#handlers.get(type).delete(handler);
  }

  emit(type, payload) {
    (this.#handlers.get(type) ?? []).forEach(h => h(payload));
  }
}
