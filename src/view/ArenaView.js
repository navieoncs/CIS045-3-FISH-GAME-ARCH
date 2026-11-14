/**
 * ArenaView.js
 * Purpose: Canvas-based visual rendering engine with camera tracking, particles, slash arcs, and damage effects.
 * Themes: MVC (View tier — pure observer listening to model/bus, never mutates state).
 * Generated with Claude Sonnet and reviewed by the student.
 */
import { Events } from '../core/Events.js';
import { CONFIG } from '../config.js';

export class ArenaView {
  constructor(canvas, arena, eventBus) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.arena = arena;
    this.bus = eventBus;

    this.camera = { x: 1000, y: 1000 };
    this.damageTexts = []; // Floating damage numbers
    this.hitFlashes = new Map(); // id -> flashEndTime

    this.#initResize();
    this.#bindEvents();
    this.#startRenderLoop();
  }

  #initResize() {
    const resize = () => {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', resize);
    resize();
  }

  #bindEvents() {
    this.bus.on(Events.MERMAID_DAMAGED, (payload) => {
      // Add floating damage number
      this.damageTexts.push({
        x: payload.x,
        y: payload.y - 30,
        text: `-${payload.amount}`,
        life: 0.8,
        color: payload.id === 'player-local' ? '#ff5252' : '#00e5ff',
      });
      // Set hit flash for 150ms
      this.hitFlashes.set(payload.id, performance.now() + 150);
    });
  }

  #startRenderLoop() {
    const render = () => {
      this.render();
      requestAnimationFrame(render);
    };
    requestAnimationFrame(render);
  }

  render() {
    const { ctx, canvas } = this;
    const width = canvas.width;
    const height = canvas.height;

    // Smooth camera tracking onto player
    if (this.arena.player) {
      this.camera.x += (this.arena.player.x - this.camera.x) * 0.1;
      this.camera.y += (this.arena.player.y - this.camera.y) * 0.1;
    }

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // Camera offset translation
    const offsetX = width / 2 - this.camera.x;
    const offsetY = height / 2 - this.camera.y;
    ctx.translate(offsetX, offsetY);

    // 1. Draw Deep Ocean Arena Floor & Grid
    this.drawBackground(ctx);

    // 2. Draw Arena Boundaries
    this.drawBoundaries(ctx);

    // 3. Draw Collectible Pearls
    this.drawPearls(ctx);

    // 4. Draw All Mermaids
    const all = this.arena.getAllMermaids();
    for (const mermaid of all) {
      if (mermaid.isAlive) {
        this.drawMermaid(ctx, mermaid);
      }
    }

    // 5. Draw Floating Damage Numbers
    this.drawDamageTexts(ctx);

    ctx.restore();
  }

  drawBackground(ctx) {
    const aWidth = CONFIG.ARENA_WIDTH || 2000;
    const aHeight = CONFIG.ARENA_HEIGHT || 2000;

    // Ocean deep gradient
    const grad = ctx.createLinearGradient(0, 0, aWidth, aHeight);
    grad.addColorStop(0, '#001322');
    grad.addColorStop(0.5, '#001c33');
    grad.addColorStop(1, '#000f1c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, aWidth, aHeight);

    // Subtle caustic grid pattern
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.04)';
    ctx.lineWidth = 1;
    const gridSize = 100;
    for (let x = 0; x <= aWidth; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, aHeight);
      ctx.stroke();
    }
    for (let y = 0; y <= aHeight; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(aWidth, y);
      ctx.stroke();
    }
  }

  drawBoundaries(ctx) {
    const aWidth = CONFIG.ARENA_WIDTH || 2000;
    const aHeight = CONFIG.ARENA_HEIGHT || 2000;

    ctx.save();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.6)';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 15;
    ctx.strokeRect(0, 0, aWidth, aHeight);
    ctx.restore();
  }

  drawPearls(ctx) {
    for (const pearl of this.arena.pearls) {
      ctx.save();
      ctx.translate(pearl.x, pearl.y);

      // Glow
      ctx.shadowColor = '#80deea';
      ctx.shadowBlur = 12;

      // Pearl body
      const pGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, pearl.radius);
      pGrad.addColorStop(0, '#ffffff');
      pGrad.addColorStop(0.6, '#b2ebf2');
      pGrad.addColorStop(1, '#00bcd4');
      ctx.fillStyle = pGrad;

      ctx.beginPath();
      ctx.arc(0, 0, pearl.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawMermaid(ctx, m) {
    ctx.save();
    ctx.translate(m.x, m.y);

    const isHit = this.hitFlashes.get(m.id) > performance.now();

    // 1. Draw Knife Slash Arc when attacking
    if (m.isAttacking) {
      this.drawSlashArc(ctx, m);
    }

    // 2. Rotate to facing angle
    ctx.rotate(m.facing);

    // Mermaid Tail (back)
    const tailColor = isHit ? '#ffffff' : (m.isPlayer ? '#00e5ff' : (m.isRemote ? '#ab47bc' : '#26a69a'));
    ctx.fillStyle = tailColor;
    ctx.beginPath();
    ctx.ellipse(-m.radius * 0.9, 0, m.radius * 0.7, m.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fin flippers
    ctx.beginPath();
    ctx.moveTo(-m.radius * 1.5, -m.radius * 0.5);
    ctx.lineTo(-m.radius * 1.2, 0);
    ctx.lineTo(-m.radius * 1.5, m.radius * 0.5);
    ctx.closePath();
    ctx.fill();

    // Mermaid Body
    const bodyColor = isHit ? '#ffffff' : (m.isPlayer ? '#00b0ff' : (m.isRemote ? '#8e24aa' : '#00897b'));
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
    ctx.fill();

    // Head / Face
    ctx.fillStyle = '#ffe0b2';
    ctx.beginPath();
    ctx.arc(m.radius * 0.4, 0, m.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#001a2e';
    ctx.beginPath();
    ctx.arc(m.radius * 0.6, -m.radius * 0.18, 2.5, 0, Math.PI * 2);
    ctx.arc(m.radius * 0.6, m.radius * 0.18, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Hair
    ctx.fillStyle = m.isPlayer ? '#00e5ff' : '#004d40';
    ctx.beginPath();
    ctx.arc(m.radius * 0.2, 0, m.radius * 0.52, Math.PI * 0.6, Math.PI * 1.4);
    ctx.fill();

    // 3. Knife
    ctx.save();
    ctx.translate(m.radius * 0.7, m.radius * 0.6);
    // Knife handle
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(0, -3, 8, 6);
    // Knife blade (shining steel)
    ctx.fillStyle = '#eceff1';
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.lineTo(24, 0);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore(); // Undo rotation

    // 4. Overhead Name & Health Bar
    this.drawOverheadBar(ctx, m);
  }

  drawSlashArc(ctx, m) {
    ctx.save();
    const range = (CONFIG.KNIFE_RANGE || 80) + m.radius;
    const arcHalf = ((CONFIG.KNIFE_ARC_DEGREES || 60) * Math.PI) / 360;

    ctx.strokeStyle = m.isPlayer ? 'rgba(0, 229, 255, 0.7)' : 'rgba(255, 82, 82, 0.7)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.shadowColor = m.isPlayer ? '#00e5ff' : '#ff5252';
    ctx.shadowBlur = 15;

    ctx.beginPath();
    ctx.arc(0, 0, range, m.facing - arcHalf, m.facing + arcHalf);
    ctx.stroke();
    ctx.restore();
  }

  drawOverheadBar(ctx, m) {
    ctx.save();
    const barWidth = Math.max(50, m.radius * 2);
    const barHeight = 6;
    const barY = m.y - m.radius - 20;

    // Name tag & Power
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = m.isPlayer ? '#00e5ff' : (m.isRemote ? '#e1bee7' : '#e0f7fa');
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    ctx.fillText(`${m.name} [Lv.${m.power}]`, m.x, barY - 4);

    // Health bar background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(m.x - barWidth / 2, barY, barWidth, barHeight);

    // Health bar fill
    const healthPercent = Math.max(0, m.health / m.maxHealth);
    ctx.fillStyle = healthPercent > 0.5 ? '#00e676' : (healthPercent > 0.25 ? '#ffea00' : '#ff1744');
    ctx.fillRect(m.x - barWidth / 2, barY, barWidth * healthPercent, barHeight);

    ctx.restore();
  }

  drawDamageTexts(ctx) {
    const now = performance.now();
    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const dtObj = this.damageTexts[i];
      dtObj.life -= 0.02;
      dtObj.y -= 0.6; // float upward

      if (dtObj.life <= 0) {
        this.damageTexts.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, dtObj.life);
      ctx.font = 'bold 16px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = dtObj.color;
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 4;
      ctx.fillText(dtObj.text, dtObj.x, dtObj.y);
      ctx.restore();
    }
  }
}

