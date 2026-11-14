/**
 * InputController.js
 * Purpose: Captures user input (keyboard & mouse) and converts DOM events into decoupled game events.
 * Themes: Event-driven programming (User events -> Game events), MVC (Controller tier).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { Events } from '../core/Events.js';

export class InputController {
  constructor(eventBus, canvas, arena = null) {
    this.bus = eventBus;
    this.canvas = canvas;
    this.arena = arena;

    this.keys = {
      up: false,
      down: false,
      left: false,
      right: false,
    };
    this.facingAngle = 0;
    this.isAttached = false;

    this.#bindListeners();
  }

  #bindListeners() {
    this.onKeyDown = (e) => {
      if (['KeyW', 'ArrowUp'].includes(e.code)) this.keys.up = true;
      if (['KeyS', 'ArrowDown'].includes(e.code)) this.keys.down = true;
      if (['KeyA', 'ArrowLeft'].includes(e.code)) this.keys.left = true;
      if (['KeyD', 'ArrowRight'].includes(e.code)) this.keys.right = true;

      if (e.code === 'Space') {
        e.preventDefault();
        this.bus.emit(Events.INPUT_ATTACK);
      }
      this.#dispatchMove();
    };

    this.onKeyUp = (e) => {
      if (['KeyW', 'ArrowUp'].includes(e.code)) this.keys.up = false;
      if (['KeyS', 'ArrowDown'].includes(e.code)) this.keys.down = false;
      if (['KeyA', 'ArrowLeft'].includes(e.code)) this.keys.left = false;
      if (['KeyD', 'ArrowRight'].includes(e.code)) this.keys.right = false;
      this.#dispatchMove();
    };

    this.onMouseMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      let targetX = rect.left + rect.width / 2;
      let targetY = rect.top + rect.height / 2;

      if (this.arena && this.arena.player) {
        const aWidth = 1920;
        const aHeight = 1080;
        const scale = Math.min(rect.width / aWidth, rect.height / aHeight);
        const offsetX = rect.left + (rect.width - aWidth * scale) / 2;
        const offsetY = rect.top + (rect.height - aHeight * scale) / 2;
        targetX = offsetX + this.arena.player.x * scale;
        targetY = offsetY + this.arena.player.y * scale;
      }

      const dx = e.clientX - targetX;
      const dy = e.clientY - targetY;

      this.facingAngle = Math.atan2(dy, dx);
      this.bus.emit(Events.INPUT_MOVE, {
        vx: this.#getVx(),
        vy: this.#getVy(),
        facing: this.facingAngle,
      });
    };

    this.onMouseDown = (e) => {
      if (e.button === 0) { // Left click
        this.bus.emit(Events.INPUT_ATTACK);
      }
    };
  }

  #getVx() {
    let x = 0;
    if (this.keys.left) x -= 1;
    if (this.keys.right) x += 1;
    return x;
  }

  #getVy() {
    let y = 0;
    if (this.keys.up) y -= 1;
    if (this.keys.down) y += 1;
    return y;
  }

  #dispatchMove() {
    let vx = this.#getVx();
    let vy = this.#getVy();

    // Normalize diagonal movement
    if (vx !== 0 && vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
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
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
  }

  detach() {
    if (!this.isAttached) return;
    this.isAttached = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
  }
}

