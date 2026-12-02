/**
 * @fileoverview Captures keyboard and mouse/pointer DOM events and emits normalized game input events.
 * @references
 *  - Generated with AI assistance (Claude Sonnet / Gemini); reviewed by student (see AI_USAGE.md).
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
    // Latest normalized move, updated on mouse move and consumed once per logic
    // tick by GameController (#applyContinuousInput). Decouples input from the
    // DOM mousemove frequency while keeping control instant (client-side prediction).
    this.lastMove = null;

    this.#bindListeners();
  }

  #bindListeners() {
    this.onMouseMove = (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.hasMouse = true;
      this.update();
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

    const rect = this.canvas.getBoundingClientRect();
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

    // Cache instead of emitting: GameController consumes lastMove once per logic tick.
    this.lastMove = {
      vx,
      vy,
      facing: this.facingAngle,
    };
    return this.lastMove;
  }

  attach() {
    if (this.isAttached) return;
    this.isAttached = true;
    window.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
  }

  detach() {
    if (!this.isAttached) return;
    this.isAttached = false;
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
