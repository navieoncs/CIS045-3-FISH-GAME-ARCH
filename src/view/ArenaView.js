/**
 * @fileoverview HTML5 Canvas renderer for the 1080p arena, character sprites, knife slash arcs, and swimming fish.
 * @references
 *  - AI Assistance (Claude Sonnet / Gemini): Canvas 2D rendering pipeline, offscreen stamp/background caching, and viewport culling.
 *  - By Me: Supplied original visual assets (INGAMEBACKGROUND.jpeg, mermaid-1..7.png, Mermaids 1..7.jpg), uniform character sizing, and local player glow aura.
 */
import { Events } from '../core/Events.js';
import { CONFIG } from '../config.js';

export class ArenaView {
  // Offscreen stamp caches: expensive gradients/glows/shadows painted once per
  // size onto offscreen canvases and stamped every frame.
  #stampCache = new Map();
  // Per-mermaid wake emission distance accumulators.
  #wakeAccums = new Map();
  // Pre-rendered 1080p arena background cache to avoid re-decoding/tinting every frame.
  #bgCache = null;

  constructor(canvas, arena, eventBus) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.arena = arena;
    this.bus = eventBus;

    this.camera = { x: 1000, y: 1000 };
    this.damageTexts = [];
    this.hitFlashes = new Map();

    this.bgImage = new Image();
    this.bgImage.src = 'INGAMEBACKGROUND.jpeg';
    this.bgLoaded = false;
    this.bgImage.onload = () => {
      this.bgLoaded = true;
      const aWidth = CONFIG.ARENA_WIDTH || 1920;
      const aHeight = CONFIG.ARENA_HEIGHT || 1080;
      const cache = this.#createOffscreen(aWidth, aHeight);
      const c = cache.getContext('2d');
      c.drawImage(this.bgImage, 0, 0, aWidth, aHeight);
      c.fillStyle = 'rgba(0, 15, 30, 0.1)';
      c.fillRect(0, 0, aWidth, aHeight);
      this.#bgCache = cache;
    };

    this.mermaidSkins = [];
    for (let i = 1; i <= 7; i++) {
      const png = new Image();
      png.src = `mermaid-${i}.png`;
      const jpg = new Image();
      jpg.src = encodeURI(`Mermaids (${i}).jpg`);
      this.mermaidSkins.push({ png, jpg });
    }

    this.ambientBubbles = [];
    for (let i = 0; i < 90; i++) {
      const tier = Math.random();
      const r = tier < 0.65 ? (2.5 + Math.random() * 3.5) : (tier < 0.9 ? (7 + Math.random() * 5) : (14 + Math.random() * 9));
      this.ambientBubbles.push({
        baseX: Math.random() * (CONFIG.ARENA_WIDTH || 1920),
        x: 0,
        y: Math.random() * (CONFIG.ARENA_HEIGHT || 1080),
        r,
        speed: 25 + (r * 2.5) + Math.random() * 25,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleSpeed: 1.6 + Math.random() * 2.2,
        wobbleAmp: 6 + (r * 0.9),
        opacity: tier < 0.65 ? (0.45 + Math.random() * 0.3) : (0.7 + Math.random() * 0.25),
        layer: tier < 0.65 ? 'back' : (tier < 0.9 ? 'mid' : 'front'),
      });
    }

    this.wakeBubbles = [];

    this.popRipples = [];

    // Offscreen render caches: expensive gradients/glows/shadows are painted
    // once per size onto offscreen canvases and stamped every frame instead of
    // being re-vectorized per bubble/glow per frame.
    // Viewport culling margin (arena-space px) around the visible window.
    this.cullMargin = CONFIG.VIEW_CULL_MARGIN_PX || 140;

    this.#initResize();
    this.#bindEvents();
    // NOTE: the render loop is driven by GameController (single rAF source).
    // Do not start a second, independent loop here.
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

      this.damageTexts.push({
        x: payload.x,
        y: payload.y - 30,
        text: `-${payload.amount} (-25%)`,
        life: 0.85,
        color: payload.id === 'player-local' ? '#ff5252' : '#00e5ff',
      });

      this.hitFlashes.set(payload.id, performance.now() + 150);
    });

    this.bus.on(Events.PEARL_COLLECTED, (payload) => {

      this.damageTexts.push({
        x: payload.x,
        y: payload.y - 25,
        text: `+${payload.healthHealed || 15} HP`,
        life: 0.9,
        color: '#00e676',
      });
    });
  }

  #getStamp(key, size, draw) {
    let canvas = this.#stampCache.get(key);
    if (!canvas) {
      canvas = this.#createOffscreen(size, size);
      const c = canvas.getContext('2d');
      draw(c, size / 2, size / 2);
      this.#stampCache.set(key, canvas);
    }
    return canvas;
  }

  #createOffscreen(width, height) {
    if (typeof OffscreenCanvas !== 'undefined') {
      try {
        return new OffscreenCanvas(width, height);
      } catch (_) {
        // Fall through to a hidden in-DOM canvas.
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  /** True if an arena-space circle (x, y, r) may be inside the viewport. */
  #isVisible(x, y, r) {
    const margin = this.cullMargin + Math.max(0, r);
    return (
      x + r > this.viewLeft - margin &&
      x - r < this.viewRight + margin &&
      y + r > this.viewTop - margin &&
      y - r < this.viewBottom + margin
    );
  }

  render(dt = 0.016, alpha = 0, logicDt = dt) {
    const { ctx, canvas } = this;
    const width = canvas.width;
    const height = canvas.height;
    const aWidth = CONFIG.ARENA_WIDTH || 1920;
    const aHeight = CONFIG.ARENA_HEIGHT || 1080;
    const time = performance.now() * 0.001;

    if (this.arena?.player) {
      const targetCamX = this.arena.player.x;
      const targetCamY = this.arena.player.y;
      this.camera.x += (targetCamX - this.camera.x) * (1 - Math.exp(-8 * dt));
      this.camera.y += (targetCamY - this.camera.y) * (1 - Math.exp(-8 * dt));
    }

    this.drawFullScreenBackground(ctx, width, height);

    const scale = Math.min(width / aWidth, height / aHeight);
    this.scale = scale;

    const renderW = aWidth * scale;
    const renderH = aHeight * scale;
    const offsetX = (width - renderW) / 2;
    const offsetY = (height - renderH) / 2;
    this.offsetX = offsetX;
    this.offsetY = offsetY;

    // Viewport in arena space (for culling off-screen entities).
    const invScale = 1 / scale;
    this.viewLeft = -offsetX * invScale;
    this.viewTop = -offsetY * invScale;
    this.viewRight = this.viewLeft + width * invScale;
    this.viewBottom = this.viewTop + height * invScale;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    if (this.#bgCache) {
      ctx.drawImage(this.#bgCache, 0, 0, aWidth, aHeight);
    } else if (this.bgLoaded && this.bgImage.complete && this.bgImage.naturalWidth > 0) {
      ctx.drawImage(this.bgImage, 0, 0, aWidth, aHeight);
      ctx.fillStyle = 'rgba(0, 15, 30, 0.1)';
      ctx.fillRect(0, 0, aWidth, aHeight);
    }

    this.drawAmbientBubbles(ctx, aWidth, aHeight, dt, time, 'back');

    this.drawArenaGrid(ctx);
    this.drawBoundaries(ctx);

    this.drawAmbientBubbles(ctx, aWidth, aHeight, dt, time, 'mid');

    this.drawFishParticles(ctx, time);

    this.updateAndDrawWakeBubbles(ctx, dt);

    const all = this.arena.getAllMermaids();
    for (const mermaid of all) {
      if (!mermaid.isAlive) continue;
      const mRadius = mermaid.radius || 38;
      if (!this.#isVisible(mermaid.x, mermaid.y, mRadius)) continue;

      // Sub-tick interpolation between fixed logic ticks for smooth render on
      // high-refresh displays (frame-rate independent).
      const renderX = mermaid.x + mermaid.vx * alpha * logicDt;
      const renderY = mermaid.y + mermaid.vy * alpha * logicDt;

      this.drawMermaid(ctx, mermaid, renderX, renderY);

      this.emitMermaidWake(mermaid, renderX, renderY, dt);
    }

    this.drawAmbientBubbles(ctx, aWidth, aHeight, dt, time, 'front');

    this.drawPopRipples(ctx, dt);

    this.drawDamageTexts(ctx, dt);

    ctx.restore();
  }

  drawSingleBubble(ctx, x, y, r, opacity = 1) {
    if (r <= 0) return;
    const pad = 4;
    const stampSize = Math.max(8, Math.ceil(r) * 2 + pad * 2);
    const stampKey = `bubble-${Math.max(2, Math.round(r))}`;
    const stamp = this.#getStamp(stampKey, stampSize, (c, cx, cy) => {
      const rr = Math.max(0.5, r);
      const bodyGrad = c.createRadialGradient(cx - rr * 0.35, cy - rr * 0.35, rr * 0.05, cx, cy, rr);
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      bodyGrad.addColorStop(0.5, 'rgba(180, 240, 255, 0.02)');
      bodyGrad.addColorStop(0.85, 'rgba(0, 220, 255, 0.12)');
      bodyGrad.addColorStop(1, 'rgba(180, 245, 255, 0.32)');
      c.fillStyle = bodyGrad;
      c.beginPath();
      c.arc(cx, cy, rr, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = 'rgba(190, 245, 255, 0.55)';
      c.lineWidth = Math.max(0.65, rr * 0.065);
      c.stroke();

      c.fillStyle = 'rgba(255, 255, 255, 0.82)';
      c.beginPath();
      c.ellipse(cx - rr * 0.36, cy - rr * 0.36, Math.max(1, rr * 0.28), Math.max(0.6, rr * 0.15), -Math.PI / 4, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = 'rgba(255, 255, 255, 0.25)';
      c.beginPath();
      c.arc(cx + rr * 0.35, cy + rr * 0.35, Math.max(0.6, rr * 0.12), 0, Math.PI * 2);
      c.fill();
    });

    // Opacity is applied at stamp time so each distinct radius is vectorized once.
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctx.drawImage(stamp, x - r - pad, y - r - pad, stampSize, stampSize);
    ctx.restore();
  }

  drawAmbientBubbles(ctx, aWidth, aHeight, dt, time, targetLayer) {
    for (const b of this.ambientBubbles) {
      if (b.layer !== targetLayer) continue;

      b.y -= b.speed * dt;
      b.wobblePhase += b.wobbleSpeed * dt;
      b.x = b.baseX + Math.sin(b.wobblePhase) * b.wobbleAmp;

      if (b.y < -15) {
        if (b.r >= 6 && this.popRipples.length < 30) {
          this.popRipples.push({
            x: b.x,
            y: 2,
            r: 3,
            maxR: 12 + b.r * 0.8,
            life: 1.0,
          });
        }
        b.y = aHeight + 20 + Math.random() * 80;
        b.baseX = 40 + Math.random() * (aWidth - 80);
      }

      // Physics keeps running for every bubble, but off-screen bubbles are not drawn.
      if (!this.#isVisible(b.x, b.y, b.r)) continue;

      this.drawSingleBubble(ctx, b.x, b.y, b.r, b.opacity);
    }
  }

  emitMermaidWake(m, renderX, renderY, dt) {
    const spd = Math.hypot(m.vx, m.vy);
    const isDashing = Boolean(m.isDashing);

    if (spd <= 15 && !m.isAttacking && !isDashing) {
      this.#wakeAccums.delete(m.id);
      return;
    }

    // Distance-based emission: wake segments keep consistent spacing regardless
    // of frame rate (the analog of snake body segment spacing here).
    let accum = (this.#wakeAccums.get(m.id) || 0) + spd * dt;
    const spacing = 16; // arena px between wake segments
    const maxEmitPerTick = 6;
    let emitted = 0;
    const tailDist = m.radius * 1.1;

    while (accum >= spacing && emitted < maxEmitPerTick) {
      accum -= spacing;
      emitted++;
      if (this.wakeBubbles.length >= 120) break;
      const jitter = (Math.random() - 0.5) * (isDashing ? 24 : 14);
      const bx = renderX - Math.cos(m.facing) * tailDist + jitter;
      const by = renderY - Math.sin(m.facing) * tailDist + jitter;
      const wakeSpeed = (isDashing ? 60 : 25) + Math.random() * 35;

      this.wakeBubbles.push({
        x: bx,
        y: by,
        vx: (Math.random() - 0.5) * (isDashing ? 40 : 20) - Math.cos(m.facing) * (isDashing ? 35 : 15),
        vy: -wakeSpeed,
        r: (isDashing ? 3.5 : 2.2) + Math.random() * (isDashing ? 5.5 : 3.8),
        life: 1.0,
        maxLife: 0.65 + Math.random() * 0.45,
        glow: isDashing ? '#00e5ff' : (m.isPlayer ? '#00e5ff' : '#ab47bc'),
      });
    }

    this.#wakeAccums.set(m.id, accum);
  }

  updateAndDrawWakeBubbles(ctx, dt) {
    for (let i = this.wakeBubbles.length - 1; i >= 0; i--) {
      const b = this.wakeBubbles[i];
      b.life -= dt / b.maxLife;

      if (b.life <= 0) {
        this.wakeBubbles.splice(i, 1);
        continue;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += dt * 3.5;

      this.drawSingleBubble(ctx, b.x, b.y, b.r, b.life * 0.85);
    }
  }

  drawPopRipples(ctx, dt) {
    for (let i = this.popRipples.length - 1; i >= 0; i--) {
      const rip = this.popRipples[i];
      rip.life -= dt * 2.2;
      rip.r += dt * 30;

      if (rip.life <= 0 || rip.r >= rip.maxR) {
        this.popRipples.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, rip.life * 0.7);
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(rip.x, rip.y, rip.r, rip.r * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawFullScreenBackground(ctx, width, height) {
    if (this.bgLoaded && this.bgImage.complete && this.bgImage.naturalWidth > 0) {
      const imgW = this.bgImage.naturalWidth;
      const imgH = this.bgImage.naturalHeight;

      const aWidth = CONFIG.ARENA_WIDTH || 1920;
      const aHeight = CONFIG.ARENA_HEIGHT || 1080;
      const panX = ((this.camera.x - aWidth / 2) / aWidth) * (width * 0.12);
      const panY = ((this.camera.y - aHeight / 2) / aHeight) * (height * 0.12);

      const overscan = 1.25;
      const targetW = width * overscan;
      const targetH = height * overscan;

      const scale = Math.max(targetW / imgW, targetH / imgH);
      const renderW = imgW * scale;
      const renderH = imgH * scale;

      const renderX = (width - renderW) / 2 - panX;
      const renderY = (height - renderH) / 2 - panY;

      ctx.drawImage(this.bgImage, renderX, renderY, renderW, renderH);

      ctx.fillStyle = 'rgba(0, 15, 30, 0.15)';
      ctx.fillRect(0, 0, width, height);
    } else {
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
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.7)';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 18;
    ctx.strokeRect(0, 0, aWidth, aHeight);
    ctx.restore();
  }

  drawFishParticles(ctx, time) {
    for (const fish of this.arena.pearls) {
      if (!this.#isVisible(fish.x, fish.y, fish.radius || 24)) continue;

      ctx.save();
      ctx.translate(fish.x, fish.y);

      const facing = typeof fish.facing === 'number' ? fish.facing : 0;
      const isFacingLeft = Math.abs(facing) > Math.PI / 2;
      ctx.rotate(facing);
      if (isFacingLeft) {
        ctx.scale(1, -1);
      }

      const species = (fish.species ?? 0) % 8;
      const wiggle = Math.sin(fish.wigglePhase || 0);

      let creatureScale = 1.45;
      if (species === 3) creatureScale = 2.1;
      else if (species === 2) creatureScale = 1.8;
      else if (species === 1 || species === 5) creatureScale = 1.55;
      else creatureScale = 1.45;

      ctx.save();
      ctx.shadowColor = '#00e676';
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(0, 230, 118, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, (fish.radius || 24) + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.scale(creatureScale, creatureScale);

      switch (species) {
        case 0:
          this.drawClownfish(ctx, wiggle);
          break;
        case 1:
          this.drawJellyfish(ctx, wiggle, time);
          break;
        case 2:
          this.drawSeaTurtle(ctx, wiggle);
          break;
        case 3:
          this.drawDolphin(ctx, wiggle);
          break;
        case 4:
          this.drawPufferfish(ctx, wiggle);
          break;
        case 5:
          this.drawOctopus(ctx, wiggle, time);
          break;
        case 6:
          this.drawSeahorse(ctx, wiggle);
          break;
        case 7:
        default:
          this.drawAngelfish(ctx, wiggle);
          break;
      }

      ctx.restore();

      ctx.restore();

      ctx.save();
      ctx.font = 'bold 11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#00e676';
      ctx.shadowColor = '#000000';
      ctx.shadowBlur = 4;
      ctx.fillText('+HP', fish.x, fish.y - (fish.radius || 24) - 6);
      ctx.restore();
    }
  }

  drawClownfish(ctx, wiggle) {
    ctx.save();

    ctx.save();
    ctx.translate(-16, 0);
    ctx.rotate(wiggle * 0.45);
    ctx.fillStyle = '#ff6d00';
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-12, -9);
    ctx.quadraticCurveTo(-8, 0, -12, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ff6d00';
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -7);
    ctx.quadraticCurveTo(4, -14, 10, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff6d00';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(5, 0, 3.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-4, 0, 3.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-13, 0, 2.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(10, -2.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a237e';
    ctx.beginPath();
    ctx.arc(11, -2.5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(12, -3.2, 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#212121';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(14, 2, 2.5, 0.2, Math.PI * 0.8);
    ctx.stroke();

    ctx.restore();
  }

  drawJellyfish(ctx, wiggle, time) {
    ctx.save();
    const pulse = 1 + Math.sin(wiggle * 2) * 0.12;

    ctx.strokeStyle = 'rgba(240, 98, 146, 0.75)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const ty = -10 + i * 4;
      const wavePhase = time * 4 + i * 0.8;
      ctx.beginPath();
      ctx.moveTo(-8, ty);
      ctx.bezierCurveTo(
        -18, ty + Math.sin(wavePhase) * 6,
        -28, ty - Math.sin(wavePhase) * 6,
        -38, ty + Math.sin(wavePhase * 1.2) * 4
      );
      ctx.stroke();
    }

    ctx.save();
    ctx.shadowColor = '#ff4081';
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(255, 64, 129, 0.4)';
    ctx.beginPath();
    ctx.arc(0, 0, 10 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const bellGrad = ctx.createRadialGradient(4, 0, 2, 0, 0, 16 * pulse);
    bellGrad.addColorStop(0, '#ffffff');
    bellGrad.addColorStop(0.3, '#f48fb1');
    bellGrad.addColorStop(0.7, '#ec407a');
    bellGrad.addColorStop(1, '#c2185b');
    ctx.fillStyle = bellGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14 * pulse, 12 / pulse, 0, -Math.PI / 2, Math.PI / 2);
    ctx.bezierCurveTo(0, 10, -6, 6, -6, 0);
    ctx.bezierCurveTo(-6, -6, 0, -10, 0, -12);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#f8bbd0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  drawSeaTurtle(ctx, wiggle) {
    ctx.save();

    ctx.save();
    ctx.fillStyle = '#43a047';
    ctx.strokeStyle = '#1b5e20';
    ctx.lineWidth = 1.5;
    ctx.save();
    ctx.translate(6, -10);
    ctx.rotate(-0.4 + wiggle * 0.35);
    ctx.beginPath();
    ctx.ellipse(0, -12, 5, 14, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(6, 10);
    ctx.rotate(0.4 - wiggle * 0.35);
    ctx.beginPath();
    ctx.ellipse(0, 12, 5, 14, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    ctx.fillStyle = '#388e3c';
    ctx.beginPath();
    ctx.ellipse(-14, -8, 3.5, 7, -0.4, 0, Math.PI * 2);
    ctx.ellipse(-14, 8, 3.5, 7, 0.4, 0, Math.PI * 2);
    ctx.moveTo(-16, 0);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-17, 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2e7d32';
    ctx.strokeStyle = '#a5d6a7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#81c784';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 9, 6, 0, 0, Math.PI * 2);
    ctx.moveTo(-11, 0); ctx.lineTo(-2, 0); ctx.lineTo(7, 0);
    ctx.moveTo(-2, -6); ctx.lineTo(-2, 6);
    ctx.stroke();

    ctx.fillStyle = '#4caf50';
    ctx.strokeStyle = '#1b5e20';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(16, 0, 7, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(17, -2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(18, -2.5, 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawDolphin(ctx, wiggle) {
    ctx.save();

    ctx.save();
    ctx.translate(-22, 0);
    ctx.rotate(wiggle * 0.3);
    ctx.fillStyle = '#1976d2';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-9, -12);
    ctx.quadraticCurveTo(-6, 0, -9, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#1565c0';
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.quadraticCurveTo(0, -18, 6, -7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2196f3';
    ctx.beginPath();
    ctx.moveTo(22, 1);
    ctx.quadraticCurveTo(12, -10, -10, -8);
    ctx.quadraticCurveTo(-18, -4, -22, 0);
    ctx.quadraticCurveTo(-15, 6, 0, 8);
    ctx.quadraticCurveTo(15, 6, 22, 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(18, 2);
    ctx.quadraticCurveTo(8, 2, -10, 2);
    ctx.quadraticCurveTo(-18, 2, -22, 0);
    ctx.quadraticCurveTo(-15, 6, 0, 8);
    ctx.quadraticCurveTo(15, 6, 18, 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1976d2';
    ctx.beginPath();
    ctx.ellipse(4, 5, 7, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0d47a1';
    ctx.beginPath();
    ctx.arc(12, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(12.5, -2.4, 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0d47a1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(16, 2, 4, 0.1, 0.8);
    ctx.stroke();

    ctx.restore();
  }

  drawPufferfish(ctx, wiggle) {
    ctx.save();

    ctx.save();
    ctx.translate(-14, 0);
    ctx.rotate(wiggle * 0.6);
    ctx.fillStyle = '#ffa726';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-8, -6);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#f57c00';
    const spikeCount = 10;
    for (let i = 0; i < spikeCount; i++) {
      const angle = (i * 2 * Math.PI) / spikeCount;
      const sx = Math.cos(angle) * 14;
      const sy = Math.sin(angle) * 14;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(Math.cos(angle) * 18, Math.sin(angle) * 18);
      ctx.lineTo(Math.cos(angle + 0.2) * 13, Math.sin(angle + 0.2) * 13);
      ctx.closePath();
      ctx.fill();
    }

    const pGrad = ctx.createRadialGradient(2, -3, 3, 0, 0, 14);
    pGrad.addColorStop(0, '#fff9c4');
    pGrad.addColorStop(0.5, '#ffca28');
    pGrad.addColorStop(1, '#ffa000');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 64, 129, 0.6)';
    ctx.beginPath();
    ctx.arc(5, 4, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(6, -3, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#212121';
    ctx.beginPath();
    ctx.arc(6.5, -3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7.5, -4, 1.4, 0, Math.PI * 2);
    ctx.arc(5.5, -2, 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff80ab';
    ctx.beginPath();
    ctx.arc(13, 2, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawOctopus(ctx, wiggle, time) {
    ctx.save();

    ctx.strokeStyle = '#ec407a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const spread = (i - 3.5) * 3;
      const tentacleWave = Math.sin(time * 5 + i * 0.7);
      ctx.beginPath();
      ctx.moveTo(-6, spread);
      ctx.bezierCurveTo(
        -14, spread + tentacleWave * 5,
        -22, spread - tentacleWave * 6,
        -28, spread + tentacleWave * 4
      );
      ctx.stroke();

      ctx.fillStyle = '#f8bbd0';
      ctx.beginPath();
      ctx.arc(-16, spread + tentacleWave * 2, 1.3, 0, Math.PI * 2);
      ctx.arc(-24, spread - tentacleWave * 3, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    const headGrad = ctx.createRadialGradient(4, -4, 2, 2, 0, 15);
    headGrad.addColorStop(0, '#f8bbd0');
    headGrad.addColorStop(0.5, '#f06292');
    headGrad.addColorStop(1, '#d81b60');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(3, 0, 14, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8, -3, 4, 0, Math.PI * 2);
    ctx.arc(8, 4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a237e';
    ctx.beginPath();
    ctx.arc(9, -3, 2.5, 0, Math.PI * 2);
    ctx.arc(9, 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(10, -4, 1.1, 0, Math.PI * 2);
    ctx.arc(10, 3, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#880e4f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(12, 0.5, 2.5, 0.2, Math.PI - 0.2);
    ctx.stroke();

    ctx.restore();
  }

  drawSeahorse(ctx, wiggle) {
    ctx.save();
    ctx.rotate(0.2);

    ctx.fillStyle = 'rgba(255, 171, 145, 0.8)';
    ctx.beginPath();
    ctx.ellipse(-6, -2, 3, 8 + wiggle * 2, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(-2, 12);
    ctx.rotate(wiggle * 0.2);
    ctx.strokeStyle = '#ff7043';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-6, 8, -8, 16, -2, 18);
    ctx.bezierCurveTo(4, 20, 6, 12, 1, 14);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ff8a80';
    ctx.beginPath();
    ctx.ellipse(0, 4, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    for (let y = -2; y <= 10; y += 3) {
      ctx.beginPath();
      ctx.moveTo(-3, y);
      ctx.lineTo(4, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#ff7043';
    ctx.beginPath();
    ctx.arc(2, -9, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff5722';
    ctx.beginPath();
    ctx.moveTo(5, -11);
    ctx.lineTo(15, -10);
    ctx.lineTo(15, -7);
    ctx.lineTo(5, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffab91';
    ctx.beginPath();
    ctx.moveTo(-2, -15);
    ctx.lineTo(1, -12);
    ctx.lineTo(-4, -10);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(4, -10, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(4.5, -10, 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawAngelfish(ctx, wiggle) {
    ctx.save();

    ctx.save();
    ctx.translate(-15, 0);
    ctx.rotate(wiggle * 0.4);
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -7);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#ffee58';
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(-2, -22);
    ctx.lineTo(6, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffee58';
    ctx.beginPath();
    ctx.moveTo(-4, 8);
    ctx.lineTo(0, 20);
    ctx.lineTo(6, 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffee58';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#212121';
    ctx.beginPath();
    ctx.ellipse(4, 0, 3, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(-5, 0, 3.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(9, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.arc(9.5, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(9.8, -2, 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawPearls(ctx) {
    this.drawFishParticles(ctx, performance.now() * 0.001);
  }

  drawMermaid(ctx, m, renderX = m.x, renderY = m.y) {
    ctx.save();
    ctx.translate(renderX, renderY);

    const isHit = this.hitFlashes.get(m.id) > performance.now();

    if (m.isAttacking) {
      this.drawSlashArc(ctx, m);
    }

    const facing = m.facing || 0;
    const isFacingLeft = Math.abs(facing) > Math.PI / 2;
    const flipX = isFacingLeft ? -1 : 1;

    const swimTilt = Math.sin(facing) * 0.2;

    const entitySeed = typeof m.id === 'string' ? m.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) : 0;
    const swimBob = Math.sin(performance.now() * 0.0035 + entitySeed * 0.5) * 2.5;

    if (m.isDashing) {
      ctx.save();
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 20;
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.8)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * 1.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (m.invulnerableTimer > 0) {
      ctx.save();
      const pulse = Math.sin(performance.now() * 0.012) * 0.3 + 0.7;
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 18;
      ctx.strokeStyle = `rgba(0, 229, 255, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * 1.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const skinIdx = Math.abs(m.skinIndex ?? 0) % (this.mermaidSkins.length || 7);
    const skin = this.mermaidSkins[skinIdx];
    const sprite = (skin?.png?.complete && skin.png.naturalWidth > 0)
      ? skin.png
      : ((skin?.jpg?.complete && skin.jpg.naturalWidth > 0) ? skin.jpg : null);

    const targetSize = 155;
    let spriteWidth = targetSize * 0.72;
    let spriteHeight = targetSize;
    if (sprite && sprite.complete && sprite.naturalWidth > 0 && sprite.naturalHeight > 0) {
      const fitScale = Math.min(targetSize / sprite.naturalWidth, targetSize / sprite.naturalHeight);
      spriteWidth = sprite.naturalWidth * fitScale;
      spriteHeight = sprite.naturalHeight * fitScale;
    }

    ctx.save();
    ctx.translate(0, swimBob);
    ctx.scale(flipX, 1);
    ctx.rotate(swimTilt * flipX);

    // Subtle always-on glow so the player is easy to spot in the arena.
    if (m.isPlayer) {
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 14;
    }

    if (sprite && sprite.complete && sprite.naturalWidth > 0) {
      if (isHit) {
        ctx.filter = 'brightness(2.2) drop-shadow(0 0 12px #ffffff)';
      }
      ctx.drawImage(sprite, -spriteWidth / 2, -spriteHeight * 0.52, spriteWidth, spriteHeight);
    } else {
      this.drawProceduralMermaid(ctx, m, isHit);
    }
    ctx.restore();

    ctx.restore();

    this.drawOverheadBar(ctx, m, spriteHeight, renderX, renderY);
  }

  drawProceduralMermaid(ctx, m, isHit) {
    const tailColor = isHit ? '#ffffff' : (m.isPlayer ? '#00e5ff' : (m.isRemote ? '#ab47bc' : '#26a69a'));
    ctx.fillStyle = tailColor;
    ctx.beginPath();
    ctx.ellipse(0, m.radius * 0.8, m.radius * 0.5, m.radius * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isHit ? '#ffffff' : (m.isPlayer ? '#00b0ff' : (m.isRemote ? '#8e24aa' : '#00897b'));
    ctx.beginPath();
    ctx.arc(0, 0, m.radius * 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffe0b2';
    ctx.beginPath();
    ctx.arc(0, -m.radius * 0.8, m.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSlashArc(ctx, m) {
    ctx.save();
    const range = (CONFIG.KNIFE_RANGE || 80) + m.radius;
    const arcHalf = ((CONFIG.KNIFE_ARC_DEGREES || 60) * Math.PI) / 360;

    ctx.strokeStyle = m.isPlayer ? 'rgba(0, 229, 255, 0.75)' : 'rgba(255, 82, 82, 0.75)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.shadowColor = m.isPlayer ? '#00e5ff' : '#ff5252';
    ctx.shadowBlur = 16;

    ctx.beginPath();
    ctx.arc(0, 0, range, m.facing - arcHalf, m.facing + arcHalf);
    ctx.stroke();
    ctx.restore();
  }

  drawOverheadBar(ctx, m, spriteHeight = 185, x = m.x, y = m.y) {
    ctx.save();
    const barWidth = Math.max(64, m.radius * 1.8);
    const barHeight = 7;

    const headTop = y - (spriteHeight * 0.52);
    const barY = headTop - 18;

    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = m.isPlayer ? '#00e5ff' : (m.isRemote ? '#e1bee7' : '#e0f7fa');
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 5;
    ctx.fillText(`${m.name} [Lv.${m.power}]`, x, barY - 6);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x - barWidth / 2, barY, barWidth, barHeight, 3);
      ctx.fill();
    } else {
      ctx.fillRect(x - barWidth / 2, barY, barWidth, barHeight);
    }

    const healthPercent = Math.max(0, m.health / m.maxHealth);
    ctx.fillStyle = healthPercent > 0.5 ? '#00e676' : (healthPercent > 0.25 ? '#ffea00' : '#ff1744');
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x - barWidth / 2, barY, barWidth * healthPercent, barHeight, 3);
      ctx.fill();
    } else {
      ctx.fillRect(x - barWidth / 2, barY, barWidth * healthPercent, barHeight);
    }

    if (m.isPlayer) {
      const boostY = barY + barHeight + 3;
      const boostH = 3;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(x - barWidth / 2, boostY, barWidth, boostH);

      const isReady = (m.dashCooldown || 0) <= 0;
      const boostPct = isReady ? 1.0 : Math.max(0, 1 - (m.dashCooldown / (m.maxDashCooldown || 2500)));
      ctx.fillStyle = isReady ? '#00e5ff' : '#0288d1';
      ctx.fillRect(x - barWidth / 2, boostY, barWidth * boostPct, boostH);
    }

    ctx.restore();
  }

  drawDamageTexts(ctx, dt = 0.016) {
    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const dtObj = this.damageTexts[i];
      dtObj.life -= dt / 0.85; // 0.85 s lifetime (frame-rate independent)
      dtObj.y -= 36 * dt;      // 36 px/s upward (frame-rate independent)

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
