/**
 * InputController.js
 * Purpose: Captures user mouse input to steer the mermaid towards the cursor.
 *          WASD movement removed in favor of pure mouse-driven swimming.
 * Themes: Event-driven programming (User events -> Game events), MVC (Controller tier).
 * Generated with Claude Sonnet and reviewed by the student.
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
      if (e.button === 0) { // Left click: active slash
        this.bus.emit(Events.INPUT_ATTACK);
      } else if (e.button === 2) { // Right click: speed boost dash
        e.preventDefault();
        this.bus.emit(Events.INPUT_DASH);
      }
    };

    this.onContextMenu = (e) => {
      e.preventDefault(); // Prevent browser right-click context menu
      this.bus.emit(Events.INPUT_DASH);
    };

    this.onKeyDown = (e) => {
      // Do not intercept keystrokes when typing into input fields (e.g. puzzle modal)
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }
      // Shift key or Space can also trigger speed boost dash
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

    // Deadzone: stop moving when cursor is directly over the mermaid center (prevents vibrating)
    const deadZone = 18 * scale;
    const rampDist = 110 * scale;

    let vx = 0;
    let vy = 0;

    if (dist > deadZone) {
      const speedFactor = Math.min(1, (dist - deadZone) / rampDist);
      vx = (dx / dist) * speedFactor;
      vy = (dy / dist) * speedFactor;
    }

    this.bus.emit(Events.INPUT_MOVE, {
      vx,
      vy,
      facing: this.facingAngle,
    });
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


