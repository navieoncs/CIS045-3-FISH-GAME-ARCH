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

    // In-game background image
    this.bgImage = new Image();
    this.bgImage.src = 'INGAMEBACKGROUND.jpeg';
    this.bgLoaded = false;
    this.bgImage.onload = () => {
      this.bgLoaded = true;
    };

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

    this.bus.on(Events.PEARL_COLLECTED, (payload) => {
      // Add floating green health recovery number
      this.damageTexts.push({
        x: payload.x,
        y: payload.y - 25,
        text: `+${payload.healthHealed || 15} HP`,
        life: 0.9,
        color: '#00e676',
      });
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
    const aWidth = CONFIG.ARENA_WIDTH || 1920;
    const aHeight = CONFIG.ARENA_HEIGHT || 1080;

    // 1. Draw INGAMEBACKGROUND.jpeg covering the entire viewport screen
    this.drawFullScreenBackground(ctx, width, height);

    // Fit the 1920x1080 arena box to the screen (never larger than 1080p, no overflow)
    const scale = Math.min(width / aWidth, height / aHeight);
    this.scale = scale;

    const renderW = aWidth * scale;
    const renderH = aHeight * scale;
    const offsetX = (width - renderW) / 2;
    const offsetY = (height - renderH) / 2;
    this.offsetX = offsetX;
    this.offsetY = offsetY;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 2. Draw INGAMEBACKGROUND.jpeg inside the 1920x1080 arena bounds
    if (this.bgLoaded && this.bgImage.complete && this.bgImage.naturalWidth > 0) {
      ctx.drawImage(this.bgImage, 0, 0, aWidth, aHeight);
      ctx.fillStyle = 'rgba(0, 15, 30, 0.1)';
      ctx.fillRect(0, 0, aWidth, aHeight);
    }

    // 3. Draw Arena Caustic Grid & 1080p Perimeter Boundaries
    this.drawArenaGrid(ctx);
    this.drawBoundaries(ctx);

    // 4. Draw Swimming Fish (which give hitpoints!)
    this.drawFishParticles(ctx);

    // 5. Draw All Mermaids
    const all = this.arena.getAllMermaids();
    for (const mermaid of all) {
      if (mermaid.isAlive) {
        this.drawMermaid(ctx, mermaid);
      }
    }

    // 6. Draw Floating Damage Numbers & Heals
    this.drawDamageTexts(ctx);

    ctx.restore();
  }

  drawFullScreenBackground(ctx, width, height) {
    if (this.bgLoaded && this.bgImage.complete && this.bgImage.naturalWidth > 0) {
      const imgW = this.bgImage.naturalWidth;
      const imgH = this.bgImage.naturalHeight;

      // Subtle parallax camera pan across the background
      const aWidth = CONFIG.ARENA_WIDTH || 1920;
      const aHeight = CONFIG.ARENA_HEIGHT || 1080;
      const panX = ((this.camera.x - aWidth / 2) / aWidth) * (width * 0.12);
      const panY = ((this.camera.y - aHeight / 2) / aHeight) * (height * 0.12);

      // Overscan to ensure no empty margins during camera tracking
      const overscan = 1.25;
      const targetW = width * overscan;
      const targetH = height * overscan;

      // Aspect cover scaling
      const scale = Math.max(targetW / imgW, targetH / imgH);
      const renderW = imgW * scale;
      const renderH = imgH * scale;

      const renderX = (width - renderW) / 2 - panX;
      const renderY = (height - renderH) / 2 - panY;

      ctx.drawImage(this.bgImage, renderX, renderY, renderW, renderH);

      // Atmospheric underwater tint for contrast
      ctx.fillStyle = 'rgba(0, 15, 30, 0.15)';
      ctx.fillRect(0, 0, width, height);
    } else {
      // Ocean deep gradient fallback
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#001322');
      grad.addColorStop(0.5, '#001c33');
      grad.addColorStop(1, '#000f1c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  drawArenaGrid(ctx) {
    const aWidth = CONFIG.ARENA_WIDTH || 1920;
    const aHeight = CONFIG.ARENA_HEIGHT || 1080;

    // Subtle caustic grid pattern inside the arena playing field
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.05)';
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
    const aWidth = CONFIG.ARENA_WIDTH || 1920;
    const aHeight = CONFIG.ARENA_HEIGHT || 1080;

    ctx.save();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.8)';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 18;
    ctx.strokeRect(0, 0, aWidth, aHeight);
    ctx.restore();
  }

  // Draw animated swimming fish particles that grant hitpoints when caught
  drawFishParticles(ctx) {
    for (const fish of this.arena.pearls) {
      ctx.save();
      ctx.translate(fish.x, fish.y);

      // Rotate fish towards swimming direction
      const facing = typeof fish.facing === 'number' ? fish.facing : 0;
      ctx.rotate(facing);

      const species = (fish.species ?? 0) % 4;
      const wiggle = Math.sin(fish.wigglePhase || 0) * 0.45; // tail flapping

      // Species color palettes:
      // 0: Clownfish (Orange / White stripes)
      // 1: Blue Tang (Cobalt Blue / Yellow tail)
      // 2: Yellow Tang (Bright Sunny Gold)
      // 3: Neon Tetra (Electric Cyan / Magenta)
      const palettes = [
        { body: '#ff7043', stripe: '#ffffff', fin: '#f4511e' },
        { body: '#1e88e5', stripe: '#ffd54f', fin: '#ffd54f' },
        { body: '#fdd835', stripe: '#fff9c4', fin: '#fbc02d' },
        { body: '#00e5ff', stripe: '#ff4081', fin: '#00b0ff' },
      ];
      const pal = palettes[species];

      // Bioluminescent healing aura (indicates this fish provides HP)
      ctx.save();
      ctx.shadowColor = '#00e676';
      ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(0, 230, 118, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, (fish.radius || 16) + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 1. Wiggling Caudal Tail Fin
      ctx.save();
      ctx.translate(-13, 0);
      ctx.rotate(wiggle);
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-9, -8);
      ctx.quadraticCurveTo(-6, 0, -9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 2. Dorsal Fin (Top)
      ctx.fillStyle = pal.fin;
      ctx.beginPath();
      ctx.moveTo(-3, -5);
      ctx.quadraticCurveTo(3, -11, 8, -4);
      ctx.closePath();
      ctx.fill();

      // 3. Fish Body (Tapered oval)
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4. Species Striping / Markings
      ctx.fillStyle = pal.stripe;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 3, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 5. Fish Eye with Shiny Highlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#001a2e';
      ctx.beginPath();
      ctx.arc(9, -2, 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 6. Overhead "+HP" badge so player knows to collect them
      ctx.save();
      ctx.font = 'bold 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#00e676';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 4;
      ctx.fillText('+HP', fish.x, fish.y - 12);
      ctx.restore();
    }
  }

  drawPearls(ctx) {
    this.drawFishParticles(ctx);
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

