/**
 * @fileoverview Captures keyboard and mouse/pointer DOM events and computes normalized player movement/aiming.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): DOM event listeners, dead-zone ramp math, and cached bounding-rect optimization.
 *  - By Me: Tuned mouse/dash controls and verified layout-reflow-free input handling.
 */
import { Events } from '../core/Events.js';

export class InputController {
  constructor(eventBus, canvas, arena = null) {
    this.bus = eventBus;
    this.canvas = canvas;
    this.arena = arena;

    this.mouseX = 0;
    this.mouseY = 0;
    this.hasMouse = false;
    this.facingAngle = 0;
    this.isAttached = false;
    this.cachedRect = null;
    // Latest normalized move, updated on mouse move and consumed once per logic
    // tick by GameController (#applyContinuousInput). Decouples input from the
    // DOM mousemove frequency while keeping control instant (client-side prediction).
    this.lastMove = { vx: 0, vy: 0, facing: 0 };

    this.#bindListeners();
  }

  #updateCachedRect = () => {
    if (this.canvas) {
      this.cachedRect = this.canvas.getBoundingClientRect();
    }
  };

  #bindListeners() {
    this.onMouseMove = (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.hasMouse = true;
    };

    this.onMouseDown = (e) => {
      if (e.button === 0) {
        this.bus.emit(Events.INPUT_ATTACK);
      } else if (e.button === 2) {
        e.preventDefault();
        this.bus.emit(Events.INPUT_DASH);
      }
    };

    this.onContextMenu = (e) => {
      e.preventDefault();
      this.bus.emit(Events.INPUT_DASH);
    };

    this.onKeyDown = (e) => {

      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') {
        e.preventDefault();
        this.bus.emit(Events.INPUT_DASH);
      }
    };
  }

  update() {
    if (!this.hasMouse || !this.canvas || !this.arena || !this.arena.player || !this.arena.player.isAlive) {
      return;
    }

    if (!this.cachedRect || this.cachedRect.width === 0 || this.cachedRect.height === 0) {
      this.cachedRect = this.canvas.getBoundingClientRect();
    }
    const rect = this.cachedRect;
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const aWidth = 1920;
    const aHeight = 1080;
    const scale = Math.min(rect.width / aWidth, rect.height / aHeight);
    const offsetX = rect.left + (rect.width - aWidth * scale) / 2;
    const offsetY = rect.top + (rect.height - aHeight * scale) / 2;

    const playerScreenX = offsetX + this.arena.player.x * scale;
    const playerScreenY = offsetY + this.arena.player.y * scale;

    const dx = this.mouseX - playerScreenX;
    const dy = this.mouseY - playerScreenY;
    const dist = Math.hypot(dx, dy);

    this.facingAngle = Math.atan2(dy, dx);

    const deadZone = 18 * scale;
    const rampDist = 110 * scale;

    let vx = 0;
    let vy = 0;

    if (dist > deadZone) {
      const speedFactor = Math.min(1, (dist - deadZone) / rampDist);
      vx = (dx / dist) * speedFactor;
      vy = (dy / dist) * speedFactor;
    }

    // Reuse lastMove object to avoid per-tick allocations in the main loop.
    this.lastMove.vx = vx;
    this.lastMove.vy = vy;
    this.lastMove.facing = this.facingAngle;
    return this.lastMove;
  }

  attach() {
    if (this.isAttached) return;
    this.isAttached = true;
    this.#updateCachedRect();
    window.addEventListener('resize', this.#updateCachedRect);
    window.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
  }

  detach() {
    if (!this.isAttached) return;
    this.isAttached = false;
    window.removeEventListener('resize', this.#updateCachedRect);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
