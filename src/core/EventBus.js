/**
 * EventBus.js
 * Purpose: Observer pattern implementation — subjects emit events, observers subscribe.
 * Themes: Event-driven programming, Software design principles (low coupling).
 * Generated with Claude Sonnet and reviewed by the student.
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
