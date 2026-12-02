/**
 * @fileoverview Lightweight Publish/Subscribe EventBus (Observer pattern) for decoupled event-driven communication.
 * @references
 *  - Generated with AI assistance (Claude Sonnet); reviewed by student (see AI_USAGE.md).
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
