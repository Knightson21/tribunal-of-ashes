// ============================================================================
// Enhanced HTML5 Canvas 2D Renderer — 2.5D Terrain, Animated Class Sprites,
// Atmospheric Ash/Ember Lighting, Delayed HP Drain & Juicy Inline Combat VFX
// ============================================================================

import { CANDIDATE_AURAS } from '../data/rosterAndClasses.js';
import { GRID_COLS, GRID_ROWS } from '../data/stages.js';
import { manhattan, tileKey } from './tacticalEngine.js';

export class CanvasRenderer {
  constructor(canvas, store) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.store = store;

    this.tileSize = 68;
    this.dpr = window.devicePixelRatio || 1;

    // Inline visual effects
    this.popups = [];
    this.particles = [];
    this.projectiles = [];
    this.slashes = [];
    this.shockwaves = [];
    this.pillars = [];
    this.hitFlashes = new Map(); // unitId -> remaining seconds
    this.shakeAmp = 0;
    this.activeAnimations = new Set();

    // Ambient floating caldera ash & ember motes
    this.ambientMotes = Array.from({ length: 34 }, () => this.createAmbientMote(true));

    this.rafId = null;
    this.lastTime = performance.now();

    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
  }

  createAmbientMote(randomY = false) {
    const isEmber = Math.random() < 0.36;
    return {
      x: Math.random() * GRID_COLS,
      y: randomY ? Math.random() * GRID_ROWS : GRID_ROWS + Math.random() * 0.6,
      vx: (Math.random() - 0.35) * 0.28,
      vy: -(0.18 + Math.random() * 0.34),
      size: isEmber ? 1.5 + Math.random() * 2.1 : 1.1 + Math.random() * 1.4,
      alpha: 0.25 + Math.random() * 0.55,
      isEmber,
      phase: Math.random() * Math.PI * 2
    };
  }

  handleResize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const availW = Math.max(320, rect.width - 20);
    const availH = Math.max(256, rect.height - 56);

    this.tileSize = Math.floor(Math.min(availW / GRID_COLS, availH / GRID_ROWS));
    const width = this.tileSize * GRID_COLS;
    const height = this.tileSize * GRID_ROWS;

    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
  }

  screenToTile(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = Math.floor((clientX - rect.left) / (rect.width / GRID_COLS));
    const y = Math.floor((clientY - rect.top) / (rect.height / GRID_ROWS));
    return { x, y };
  }

  start() {
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.updateEffects(dt);
      this.render(now / 1000);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  // ---- Inline Animation Promises & VFX Triggers ----

  animateMove(unit, path, speedMult = 1) {
    if (!path || path.length < 2) return Promise.resolve();
    const stepMs = Math.max(36, 76 * speedMult);
    const totalMs = stepMs * (path.length - 1);

    return new Promise((resolve) => {
      const anim = {
        elapsed: 0,
        duration: totalMs,
        update(dtMs) {
          this.elapsed += dtMs;
          const progress = Math.min(1, this.elapsed / this.duration);
          const scaled = progress * (path.length - 1);
          const idx = Math.min(path.length - 2, Math.floor(scaled));
          const frac = scaled - idx;
          const a = path[idx];
          const b = path[idx + 1];
          if (b.x > a.x) unit.facing = 1;
          else if (b.x < a.x) unit.facing = -1;
          unit.renderX = a.x + (b.x - a.x) * frac;
          unit.renderY = a.y + (b.y - a.y) * frac;
          if (progress >= 1) {
            unit.renderX = path[path.length - 1].x;
            unit.renderY = path[path.length - 1].y;
            resolve();
            return true;
          }
          return false;
        }
      };
      this.activeAnimations.add(anim);
    });
  }

  animateLunge(attacker, defender, isRanged, isSkill, speedMult = 1) {
    const duration = Math.max(120, 210 * speedMult);
    const startX = attacker.x;
    const startY = attacker.y;
    const dx = defender.x - startX;
    const dy = defender.y - startY;
    const dist = Math.hypot(dx, dy) || 1;
    const lungeDist = isRanged ? 0.16 : 0.46;

    if (dx > 0) attacker.facing = 1;
    else if (dx < 0) attacker.facing = -1;

    if (isRanged) {
      this.projectiles.push({
        fromX: startX + 0.5,
        fromY: startY + 0.42,
        toX: defender.x + 0.5,
        toY: defender.y + 0.44,
        t: 0,
        duration: duration / 1000,
        isMagic: attacker.weaponType === 'magic',
        isSkill,
        color: isSkill ? '#F28C28' : attacker.weaponType === 'magic' ? '#FFBA66' : '#FFF9F0'
      });
    }

    return new Promise((resolve) => {
      const anim = {
        elapsed: 0,
        duration,
        update(dtMs) {
          this.elapsed += dtMs;
          const p = Math.min(1, this.elapsed / this.duration);
          const curve = Math.sin(p * Math.PI);
          attacker.renderX = startX + (dx / dist) * lungeDist * curve;
          attacker.renderY = startY + (dy / dist) * lungeDist * curve;
          if (p >= 1) {
            attacker.renderX = startX;
            attacker.renderY = startY;
            resolve();
            return true;
          }
          return false;
        }
      };
      this.activeAnimations.add(anim);
    });
  }

  triggerHitFlash(unit) {
    if (!unit) return;
    this.hitFlashes.set(unit.id, 0.15);
  }

  spawnSlash(tileX, tileY, angle = 0, color = '#FFF9F0', isCrit = false) {
    this.slashes.push({
      x: tileX + 0.5,
      y: tileY + 0.48,
      angle,
      color,
      isCrit,
      life: 0,
      maxLife: isCrit ? 0.34 : 0.24
    });
  }

  spawnShockwave(tileX, tileY, color = '#F28C28', maxRadius = 1.15) {
    this.shockwaves.push({
      x: tileX + 0.5,
      y: tileY + 0.5,
      color,
      maxRadius,
      life: 0,
      maxLife: 0.42
    });
  }

  spawnHealPillar(tileX, tileY, color = '#0FA373') {
    this.pillars.push({
      x: tileX + 0.5,
      y: tileY + 0.5,
      color,
      life: 0,
      maxLife: 0.52
    });
  }

  spawnKnockbackDust(tileX, tileY) {
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.7 + Math.random() * 1.4;
      this.particles.push({
        x: tileX + 0.5,
        y: tileY + 0.65,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.5 - 0.4,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.15,
        size: 4 + Math.random() * 3.5,
        color: '#9C9283'
      });
    }
  }

  spawnImpact(tileX, tileY, color = '#FFF9F0', big = false) {
    const count = big ? 20 : 11;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = (big ? 3.2 : 2.1) * (0.55 + Math.random() * 0.85);
      this.particles.push({
        x: tileX + 0.5,
        y: tileY + 0.48,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: big ? 0.46 : 0.3,
        size: big ? 4.4 : 3.0,
        color
      });
    }
  }

  spawnPopup(tileX, tileY, text, color = '#FFF9F0', bold = false) {
    this.popups.push({
      x: tileX + 0.5,
      y: tileY + 0.2,
      text,
      color,
      bold,
      life: 0,
      maxLife: bold ? 1.2 : 0.92
    });
  }

  triggerShake(amount = 4) {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  updateEffects(dt) {
    const dtMs = dt * 1000;
    for (const anim of Array.from(this.activeAnimations)) {
      if (anim.update(dtMs)) {
        this.activeAnimations.delete(anim);
      }
    }

    // Smooth HP drain trail for all units
    const b = this.store.getState().battle;
    if (b) {
      for (const u of b.units) {
        if (u.displayHp === undefined) u.displayHp = u.hp;
        if (Math.abs(u.displayHp - u.hp) > 0.08) {
          u.displayHp += (u.hp - u.displayHp) * Math.min(1, dt * 6.5);
        } else {
          u.displayHp = u.hp;
        }
      }
    }

    for (const [uid, rem] of Array.from(this.hitFlashes.entries())) {
      if (rem - dt <= 0) this.hitFlashes.delete(uid);
      else this.hitFlashes.set(uid, rem - dt);
    }

    if (this.shakeAmp > 0.1) {
      this.shakeAmp *= Math.pow(0.001, dt);
    } else {
      this.shakeAmp = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.91;
      p.vy *= 0.91;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt / pr.duration;
      if (pr.t >= 1) this.projectiles.splice(i, 1);
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life += dt;
      if (s.life >= s.maxLife) this.slashes.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) this.shockwaves.splice(i, 1);
    }

    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const pl = this.pillars[i];
      pl.life += dt;
      if (pl.life >= pl.maxLife) this.pillars.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      pop.y -= 0.72 * dt;
      if (pop.life >= pop.maxLife) this.popups.splice(i, 1);
    }

    // Update ambient volcanic ash / ember motes
    const overtimeMult = b && b.isOvertime ? 2.1 : 1;
    for (const m of this.ambientMotes) {
      m.x += m.vx * dt * overtimeMult;
      m.y += m.vy * dt * overtimeMult;
      m.phase += dt * 2.4;
      if (m.y < -0.4 || m.x < -0.5 || m.x > GRID_COLS + 0.5) {
        Object.assign(m, this.createAmbientMote(false));
      }
    }
  }

  // ---- Main Render Pipeline ----

  render(timeSec) {
    const state = this.store.getState();
    const b = state.battle;
    const ctx = this.ctx;
    const ts = this.tileSize;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const w = GRID_COLS * ts;
    const h = GRID_ROWS * ts;
    ctx.clearRect(0, 0, w, h);

    if (!b) {
      ctx.fillStyle = '#171717';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return;
    }

    if (this.shakeAmp > 0) {
      const sx = (Math.random() - 0.5) * 2 * this.shakeAmp;
      const sy = (Math.random() - 0.5) * 2 * this.shakeAmp;
      ctx.translate(sx, sy);
    }

    // 1. 2.5D Textured Terrain Grid
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        this.drawTile(ctx, b.grid[y][x], x, y, ts, timeSec, b.isOvertime);
      }
    }

    // 2. Candidate Leader Aura Fields
    if (state.settings.showAuras) {
      this.drawLeaderAuras(ctx, b, ts, timeSec);
    }

    // 3. Tactical Overlays (Reachable, Attackable, Support)
    this.drawTacticalOverlays(ctx, b, ts, timeSec);

    // 4. Movement Path Preview
    this.drawPathPreview(ctx, b, ts);

    // 5. Hover Corner Reticle
    if (b.hoveredTile) {
      this.drawHoverReticle(ctx, b.hoveredTile.x, b.hoveredTile.y, ts, timeSec);
    }

    // 6. Ground Shockwaves & Healing Pillars (behind/around units)
    this.drawShockwaves(ctx, ts);
    this.drawPillars(ctx, ts);

    // 7. Animated Character Sprites (sorted by Y for clean 2.5D depth)
    const aliveUnits = b.units
      .filter((u) => u.alive)
      .sort((a, c) => a.renderY - c.renderY);
    for (const unit of aliveUnits) {
      const isSelected = b.selectedUnitId === unit.id;
      this.drawUnitSprite(ctx, unit, ts, timeSec, isSelected);
    }

    // 8. Foreground Combat VFX: Slashes, Projectiles, Sparks & Popups
    this.drawSlashes(ctx, ts);
    this.drawProjectiles(ctx, ts);
    this.drawParticles(ctx, ts);
    this.drawPopups(ctx, ts);

    // 9. Atmospheric Drifting Ash/Ember Layer + Subtle Vignette
    this.drawAtmosphere(ctx, w, h, ts, timeSec, b.isOvertime);

    ctx.restore();
  }

  // ---- 2.5D Textured Terrain ----

  drawTile(ctx, tile, x, y, ts, timeSec, isOvertime) {
    const px = x * ts;
    const py = y * ts;
    const seed = ((x * 73 + y * 137 + x * y * 19) % 29) / 29;
    const seed2 = ((x * 41 + y * 97) % 23) / 23;

    switch (tile.terrain) {
      case 'plains': {
        // Warm volcanic flagstone tile
        const base = (x + y) % 2 === 0 ? '#24211D' : '#201D1A';
        ctx.fillStyle = base;
        ctx.fillRect(px, py, ts, ts);

        // Subtle stone inner slab highlight & shade
        ctx.fillStyle = 'rgba(255, 249, 240, 0.025)';
        ctx.fillRect(px + 2, py + 2, ts - 4, 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(px + 2, py + ts - 4, ts - 4, 2);

        // Seeded stone micro-pebbles & faint crack
        ctx.fillStyle = 'rgba(255, 249, 240, 0.045)';
        ctx.fillRect(px + 6 + seed * (ts - 18), py + 8 + seed2 * (ts - 18), 4, 2);
        if (seed > 0.68) {
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + ts * 0.2, py + ts * 0.7);
          ctx.lineTo(px + ts * 0.38, py + ts * 0.58);
          ctx.lineTo(px + ts * 0.45, py + ts * 0.66);
          ctx.stroke();
        }
        break;
      }

      case 'forest': {
        // Deep moss-ash forest floor
        ctx.fillStyle = '#18241E';
        ctx.fillRect(px, py, ts, ts);

        const sway = Math.sin(timeSec * 1.9 + x * 0.9 + y * 0.7) * 1.4;
        const cx = px + ts * 0.5;
        const cy = py + ts * 0.54;

        // Ground shadow under trees
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.beginPath();
        ctx.ellipse(cx + 2, cy + ts * 0.22, ts * 0.34, ts * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();

        // Twin trunks
        ctx.fillStyle = '#3B2C22';
        ctx.fillRect(cx - ts * 0.18, cy + 1, 4, ts * 0.22);
        ctx.fillRect(cx + ts * 0.1, cy + 3, 4, ts * 0.2);

        // Back dark canopy
        ctx.fillStyle = '#0B4D38';
        ctx.beginPath();
        ctx.arc(cx - ts * 0.15 + sway * 0.5, cy - ts * 0.02, ts * 0.21, 0, Math.PI * 2);
        ctx.arc(cx + ts * 0.16 + sway * 0.6, cy + ts * 0.02, ts * 0.19, 0, Math.PI * 2);
        ctx.fill();

        // Upper bright emerald canopy crown
        ctx.fillStyle = '#0D7856';
        ctx.beginPath();
        ctx.arc(cx + sway, cy - ts * 0.14, ts * 0.22, 0, Math.PI * 2);
        ctx.fill();

        // Warm top-left rim light on leaves
        ctx.fillStyle = 'rgba(130, 232, 195, 0.28)';
        ctx.beginPath();
        ctx.arc(cx - ts * 0.06 + sway, cy - ts * 0.2, ts * 0.11, 0, Math.PI * 2);
        ctx.fill();

        // Tiny gold pollen/ember speck
        ctx.fillStyle = 'rgba(224, 196, 130, 0.5)';
        ctx.fillRect(cx + ts * 0.14 + sway, cy - ts * 0.22, 2, 2);
        break;
      }

      case 'rock': {
        // 2.5D Extruded High Ground Basalt Plateau
        ctx.fillStyle = '#1E1B18';
        ctx.fillRect(px, py, ts, ts);

        // Front dark cliff face
        ctx.fillStyle = '#25211D';
        ctx.fillRect(px + 3, py + ts - 12, ts - 6, 10);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(px + 3, py + ts - 4, ts - 6, 3);

        // Elevated flat plateau top
        const grad = ctx.createLinearGradient(px, py, px, py + ts - 10);
        grad.addColorStop(0, '#463F36');
        grad.addColorStop(1, '#342F29');
        ctx.fillStyle = grad;
        ctx.fillRect(px + 3, py + 3, ts - 6, ts - 13);

        // Sunlit warm-gold top bevel
        ctx.fillStyle = 'rgba(224, 196, 130, 0.28)';
        ctx.fillRect(px + 3, py + 3, ts - 6, 2.5);
        ctx.fillRect(px + 3, py + 3, 2, ts - 13);

        // Carved double-chevron elevation marker
        ctx.strokeStyle = 'rgba(255, 249, 240, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.36, py + ts * 0.44);
        ctx.lineTo(px + ts * 0.5, py + ts * 0.31);
        ctx.lineTo(px + ts * 0.64, py + ts * 0.44);
        ctx.moveTo(px + ts * 0.41, py + ts * 0.55);
        ctx.lineTo(px + ts * 0.5, py + ts * 0.46);
        ctx.lineTo(px + ts * 0.59, py + ts * 0.55);
        ctx.stroke();
        break;
      }

      case 'wall': {
        // Towering Obsidian Basalt Monolith
        ctx.fillStyle = '#141210';
        ctx.fillRect(px, py, ts, ts);

        // Cast ground shadow to bottom-right
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.beginPath();
        ctx.ellipse(px + ts * 0.56, py + ts * 0.78, ts * 0.36, ts * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();

        // Main jagged obsidian spire (left sunlit facet + right deep facet)
        ctx.fillStyle = '#2B2724';
        ctx.beginPath();
        ctx.moveTo(px + 7, py + ts - 8);
        ctx.lineTo(px + ts * 0.28, py + 9);
        ctx.lineTo(px + ts * 0.52, py + 5);
        ctx.lineTo(px + ts * 0.5, py + ts - 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#1A1715';
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.52, py + 5);
        ctx.lineTo(px + ts * 0.78, py + 12);
        ctx.lineTo(px + ts - 6, py + ts - 8);
        ctx.lineTo(px + ts * 0.5, py + ts - 6);
        ctx.closePath();
        ctx.fill();

        // Crisp basalt mineral rim highlight
        ctx.strokeStyle = 'rgba(224, 196, 130, 0.24)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px + 7, py + ts - 8);
        ctx.lineTo(px + ts * 0.28, py + 9);
        ctx.lineTo(px + ts * 0.52, py + 5);
        ctx.stroke();
        break;
      }

      case 'shrine': {
        // Ancestral Sacred Ash Shrine with radial gold glow & rotating runes
        ctx.fillStyle = '#241F17';
        ctx.fillRect(px, py, ts, ts);

        const cx = px + ts * 0.5;
        const cy = py + ts * 0.5;
        const pulse = 0.62 + 0.24 * Math.sin(timeSec * 3.0);
        const owned = tile.shrineOwner === 'player';

        // Warm radial light bloom
        const glowGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, ts * 0.56);
        glowGrad.addColorStop(
          0,
          owned ? `rgba(15, 163, 115, ${0.42 * pulse})` : `rgba(224, 196, 130, ${0.38 * pulse})`
        );
        glowGrad.addColorStop(1, 'rgba(197, 164, 93, 0)');
        ctx.fillStyle = glowGrad;
        ctx.fillRect(px, py, ts, ts);

        // Stepped carved altar stone
        ctx.fillStyle = '#332C22';
        ctx.fillRect(px + 6, py + 6, ts - 12, ts - 12);
        ctx.strokeStyle = 'rgba(197, 164, 93, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px + 6.5, py + 6.5, ts - 13, ts - 13);

        // Slowly rotating sacred rune ring
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(timeSec * 0.45);
        ctx.strokeStyle = owned
          ? `rgba(126, 227, 189, ${pulse})`
          : `rgba(224, 196, 130, ${pulse})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, ts * 0.3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Center glowing shrine diamond crystal
        ctx.fillStyle = owned ? '#0FA373' : '#E0C482';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 9);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx, cy + 9);
        ctx.lineTo(cx - 8, cy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFF9F0';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'ember': {
        // Smoldering Caldera Ash with glowing magma fissures
        ctx.fillStyle = '#211410';
        ctx.fillRect(px, py, ts, ts);

        const glow = 0.52 + 0.36 * Math.sin(timeSec * 4.4 + x * 1.4 + y * 0.9);
        const cx = px + ts * 0.5;
        const cy = py + ts * 0.5;

        const heatGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, ts * 0.52);
        heatGrad.addColorStop(0, `rgba(242, 140, 40, ${0.32 * glow})`);
        heatGrad.addColorStop(1, 'rgba(227, 93, 37, 0)');
        ctx.fillStyle = heatGrad;
        ctx.fillRect(px, py, ts, ts);

        // Glowing lava cracks
        ctx.strokeStyle = `rgba(242, 140, 40, ${glow})`;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px + 9, py + ts * 0.32);
        ctx.lineTo(px + ts * 0.48, py + ts * 0.53);
        ctx.lineTo(px + ts - 9, py + ts * 0.28);
        ctx.moveTo(px + ts * 0.48, py + ts * 0.53);
        ctx.lineTo(px + ts * 0.6, py + ts - 9);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 240, 195, ${glow * 0.7})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        break;
      }
    }

    // Subtle crisp tile grid hairline
    ctx.strokeStyle = isOvertime
      ? 'rgba(242, 140, 40, 0.14)'
      : 'rgba(255, 249, 240, 0.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
  }

  drawHoverReticle(ctx, x, y, ts, timeSec) {
    const px = x * ts;
    const py = y * ts;
    const len = Math.max(8, ts * 0.22);
    const pad = 2.5 + Math.sin(timeSec * 6) * 1;

    ctx.save();
    ctx.strokeStyle = '#FFF9F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(px + pad, py + pad + len);
    ctx.lineTo(px + pad, py + pad);
    ctx.lineTo(px + pad + len, py + pad);
    // Top-right
    ctx.moveTo(px + ts - pad - len, py + pad);
    ctx.lineTo(px + ts - pad, py + pad);
    ctx.lineTo(px + ts - pad, py + pad + len);
    // Bottom-right
    ctx.moveTo(px + ts - pad, py + ts - pad - len);
    ctx.lineTo(px + ts - pad, py + ts - pad);
    ctx.lineTo(px + ts - pad - len, py + ts - pad);
    // Bottom-left
    ctx.moveTo(px + pad + len, py + ts - pad);
    ctx.lineTo(px + pad, py + ts - pad);
    ctx.lineTo(px + pad, py + ts - pad - len);
    ctx.stroke();
    ctx.restore();
  }

  drawLeaderAuras(ctx, battle, ts, timeSec) {
    const leaders = battle.units.filter((u) => u.alive && u.team === 'player' && u.isLeader);
    const pulse = 0.075 + 0.025 * Math.sin(timeSec * 2.5);

    for (const leader of leaders) {
      const aura = CANDIDATE_AURAS[leader.id];
      if (!aura) continue;
      const emphasized = battle.selectedUnitId === leader.id;
      const alpha = emphasized ? 0.19 : pulse;

      for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
          const d = manhattan(leader.x, leader.y, x, y);
          if (d === 0 || d > aura.radius) continue;
          ctx.fillStyle = this.hexToRgba(aura.color, alpha * 0.65);
          ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
          if (emphasized) {
            ctx.strokeStyle = this.hexToRgba(aura.color, 0.5);
            ctx.lineWidth = 1.1;
            ctx.strokeRect(x * ts + 3, y * ts + 3, ts - 6, ts - 6);
          }
        }
      }
    }
  }

  drawTacticalOverlays(ctx, battle, ts, timeSec) {
    if (!battle.selectedUnitId) return;
    const sel = battle.units.find((u) => u.id === battle.selectedUnitId);
    if (!sel) return;

    const isEnemyInspect = sel.team === 'enemy';
    const pulse = 0.22 + 0.07 * Math.sin(timeSec * 4.2);

    if (!battle.pendingMove) {
      for (const node of battle.reachableMap.values()) {
        if (node.x === sel.x && node.y === sel.y) continue;
        const px = node.x * ts;
        const py = node.y * ts;
        ctx.fillStyle = isEnemyInspect
          ? 'rgba(242, 140, 40, 0.16)'
          : 'rgba(15, 163, 115, 0.26)';
        ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
        ctx.strokeStyle = isEnemyInspect
          ? 'rgba(242, 140, 40, 0.45)'
          : 'rgba(61, 212, 160, 0.58)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px + 2.5, py + 2.5, ts - 5, ts - 5);
      }
    }

    for (const key of battle.attackRangeSet) {
      const [x, y] = key.split(',').map(Number);
      if (!battle.pendingMove && battle.reachableMap.has(key) && !(x === sel.x && y === sel.y)) {
        const occ = battle.units.find((u) => u.alive && u.x === x && u.y === y);
        if (!occ || occ.team === sel.team) continue;
      }
      const px = x * ts;
      const py = y * ts;
      ctx.fillStyle = `rgba(242, 140, 40, ${pulse})`;
      ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
      ctx.strokeStyle = 'rgba(242, 140, 40, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2.5, py + 2.5, ts - 5, ts - 5);
    }

    for (const key of battle.supportRangeSet) {
      const [x, y] = key.split(',').map(Number);
      const occ = battle.units.find((u) => u.alive && u.x === x && u.y === y);
      if (!occ || occ.team !== 'player') continue;
      if (occ.id === sel.id && sel.supportType !== 'guard') continue;
      const px = x * ts;
      const py = y * ts;
      ctx.fillStyle = 'rgba(197, 164, 93, 0.3)';
      ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
      ctx.strokeStyle = '#E0C482';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
    }
  }

  drawPathPreview(ctx, battle, ts) {
    if (!battle.selectedUnitId || battle.pendingMove || !battle.hoveredTile) return;
    const sel = battle.units.find((u) => u.id === battle.selectedUnitId);
    if (!sel || sel.team !== 'player' || sel.acted) return;

    let path = null;
    if (battle.forecast && battle.forecast.atkPos) {
      const node = battle.reachableMap.get(
        tileKey(battle.forecast.atkPos.x, battle.forecast.atkPos.y)
      );
      if (node) path = node.path;
    } else if (battle.forecast && battle.forecast.actPos) {
      const node = battle.reachableMap.get(
        tileKey(battle.forecast.actPos.x, battle.forecast.actPos.y)
      );
      if (node) path = node.path;
    } else {
      const node = battle.reachableMap.get(
        tileKey(battle.hoveredTile.x, battle.hoveredTile.y)
      );
      if (node) path = node.path;
    }

    if (!path || path.length < 2) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 249, 240, 0.9)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    path.forEach((pt, idx) => {
      const cx = (pt.x + 0.5) * ts;
      const cy = (pt.y + 0.5) * ts;
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    const last = path[path.length - 1];
    ctx.setLineDash([]);
    ctx.fillStyle = '#0FA373';
    ctx.beginPath();
    ctx.arc((last.x + 0.5) * ts, (last.y + 0.5) * ts, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFF9F0';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // ---- Animated Character Sprites on Grid ----

  drawUnitSprite(ctx, unit, ts, timeSec, isSelected) {
    const cx = (unit.renderX + 0.5) * ts;
    const cy = (unit.renderY + 0.5) * ts;
    const scale = (ts / 64) * (unit.isBoss ? 1.12 : unit.isLeader ? 1.05 : 0.96);
    const phaseOff = (unit.x * 0.7 + unit.y * 1.1);
    const bob = unit.acted ? 0 : Math.sin(timeSec * 3.6 + phaseOff) * 1.6 * scale;
    const facing = unit.facing || (unit.team === 'enemy' ? -1 : 1);
    const flashing = this.hitFlashes.has(unit.id);

    ctx.save();
    if (unit.acted && unit.team === 'player') {
      ctx.globalAlpha = 0.54;
    }

    // Ground selection ring / Leader Aura base ring
    const baseY = cy + 16 * scale;
    if (isSelected) {
      const pulse = 1 + Math.sin(timeSec * 6.5) * 0.08;
      ctx.strokeStyle = unit.team === 'player' ? '#FFF9F0' : '#F28C28';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, baseY, 21 * scale * pulse, 9.5 * scale * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (unit.isLeader) {
      const aura = CANDIDATE_AURAS[unit.id];
      const auraCol = aura ? aura.color : '#C5A45D';
      ctx.strokeStyle = auraCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, baseY, 17 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = this.hexToRgba(auraCol, 0.16);
      ctx.fill();
    } else if (unit.isBoss) {
      ctx.strokeStyle = '#F28C28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, baseY, 19 * scale, 8 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft elliptical drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY, 13.5 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Guard / Bulwark dashed shield aura
    if (unit.statuses.guardDef > 0) {
      ctx.strokeStyle = '#E0C482';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy - 2 * scale, 21 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // ---- Draw Miniature Character Silhouette (mirrored by facing) ----
    ctx.save();
    ctx.translate(cx, cy - 1 * scale + bob);
    ctx.scale(facing * scale, scale);

    this.paintCharacterBody(ctx, unit, timeSec, flashing);
    ctx.restore();

    // Candidate Leader floating golden crown above sprite
    if (unit.isLeader) {
      const aura = CANDIDATE_AURAS[unit.id];
      const crownY = cy - 24 * scale + bob * 0.6;
      ctx.fillStyle = aura ? aura.color : '#E0C482';
      ctx.beginPath();
      ctx.moveTo(cx - 7 * scale, crownY + 4 * scale);
      ctx.lineTo(cx - 6 * scale, crownY - 2 * scale);
      ctx.lineTo(cx - 2 * scale, crownY + 1.5 * scale);
      ctx.lineTo(cx, crownY - 4 * scale);
      ctx.lineTo(cx + 2 * scale, crownY + 1.5 * scale);
      ctx.lineTo(cx + 6 * scale, crownY - 2 * scale);
      ctx.lineTo(cx + 7 * scale, crownY + 4 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Skill-ready ember gem pip (top-right)
    if (unit.team === 'player' && unit.skill && unit.skillCooldown === 0 && !unit.acted) {
      const gx = cx + 19 * scale;
      const gy = cy - 17 * scale;
      ctx.fillStyle = '#F28C28';
      ctx.beginPath();
      ctx.moveTo(gx, gy - 4.5);
      ctx.lineTo(gx + 4, gy);
      ctx.lineTo(gx, gy + 4.5);
      ctx.lineTo(gx - 4, gy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFF9F0';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Crisp compact HP bar with delayed white/gold damage drain
    const barW = ts * 0.78;
    const barH = 5.5;
    const bx = cx - barW / 2;
    const by = cy + ts * 0.34;
    const hpRatio = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
    const dispRatio = Math.max(hpRatio, Math.min(1, (unit.displayHp ?? unit.hp) / unit.maxHp));

    ctx.fillStyle = 'rgba(13, 12, 10, 0.94)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    // Delayed damage trail
    if (dispRatio > hpRatio) {
      ctx.fillStyle = '#FFF3D6';
      ctx.fillRect(bx, by, barW * dispRatio, barH);
    }
    ctx.fillStyle =
      unit.team === 'player'
        ? hpRatio > 0.35
          ? '#0FA373'
          : '#F28C28'
        : '#E35D25';
    ctx.fillRect(bx, by, barW * hpRatio, barH);

    // Subtle tiny class glyph tag (bottom-left corner of tile for instant tactical ID)
    ctx.font = `700 ${Math.max(8, Math.round(ts * 0.135))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(15, 14, 12, 0.9)';
    ctx.strokeText(unit.glyph, bx, by - 1.5);
    ctx.fillStyle = unit.team === 'player' ? '#E0D6C4' : '#FFBF85';
    ctx.fillText(unit.glyph, bx, by - 1.5);

    ctx.restore();
  }

  paintCharacterBody(ctx, unit, timeSec, flashing) {
    const isEnemy = unit.team === 'enemy';
    const cls = unit.classId;
    const capeSway = Math.sin(timeSec * 4 + (unit.x + unit.y)) * 1.8;

    // Color palette per team & class
    let cloak = isEnemy ? '#4E2218' : '#0B6E4F';
    let armor = isEnemy ? '#2E2320' : '#263832';
    let trim = isEnemy ? '#F28C28' : unit.isLeader ? '#E0C482' : '#7EE3BD';
    const skin = isEnemy ? '#5E4B44' : '#D4A07B';

    if (!isEnemy) {
      if (cls === 'blademaster') { cloak = '#8F3A1E'; trim = '#F28C28'; }
      else if (cls === 'pyromancer') { cloak = '#6C2A1B'; trim = '#F28C28'; }
      else if (cls === 'warden') { cloak = '#393734'; armor = '#47433D'; trim = '#C5A45D'; }
      else if (cls === 'mender') { cloak = '#185A4B'; trim = '#E0C482'; }
      else if (cls === 'tactician') { cloak = '#694D24'; trim = '#E0C482'; }
      else if (cls === 'ranger') { cloak = '#1F563F'; trim = '#C5A45D'; }
    } else if (unit.isBoss) {
      cloak = '#691B13';
      armor = '#231A18';
      trim = '#F28C28';
    }

    if (flashing) {
      cloak = '#FFF9F0';
      armor = '#FFF9F0';
      trim = '#FFF9F0';
    }

    // 1. Flowing cape/scarf behind torso
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(-14 - capeSway * 0.5, 11);
    ctx.lineTo(-3, 12);
    ctx.closePath();
    ctx.fill();

    // 2. Boots / legs
    ctx.fillStyle = flashing ? '#FFF9F0' : '#1A1816';
    ctx.fillRect(-6, 8, 4.5, 8);
    ctx.fillRect(2, 8, 4.5, 8);

    // 3. Torso / tunic / armor plate
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.roundRect(-8, -6, 16, 16, 4);
    ctx.fill();

    // Shoulder sash / trim
    ctx.fillStyle = trim;
    ctx.fillRect(-8, -5.5, 16, 3);
    ctx.fillRect(-2, -3, 4, 11);

    // 4. Head & Helmet/Hood
    ctx.fillStyle = flashing ? '#FFF9F0' : skin;
    ctx.beginPath();
    ctx.arc(0, -12, 6.2, 0, Math.PI * 2);
    ctx.fill();

    if (isEnemy) {
      // Spiked obsidian helm + glowing ember eye
      ctx.fillStyle = flashing ? '#FFF9F0' : '#241C19';
      ctx.beginPath();
      ctx.arc(0, -13, 6.8, Math.PI, Math.PI * 2);
      ctx.lineTo(6.8, -10);
      ctx.lineTo(-6.8, -10);
      ctx.closePath();
      ctx.fill();
      if (unit.isBoss) {
        ctx.fillStyle = '#F28C28';
        ctx.beginPath();
        ctx.moveTo(-5, -17); ctx.lineTo(-10, -25); ctx.lineTo(-2, -18);
        ctx.moveTo(5, -17); ctx.lineTo(10, -25); ctx.lineTo(2, -18);
        ctx.fill();
      }
      if (!flashing) {
        ctx.fillStyle = '#FFBE6B';
        ctx.fillRect(1.5, -12.5, 3.2, 1.8);
      }
    } else if (cls === 'vanguard' || cls === 'warden') {
      // Crested iron/gold helm
      ctx.fillStyle = flashing ? '#FFF9F0' : '#3E3A35';
      ctx.beginPath();
      ctx.arc(0, -13.2, 6.8, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = trim;
      ctx.fillRect(-1.2, -21, 2.6, 8);
    } else if (cls === 'ranger' || cls === 'pyromancer') {
      // Hooded cowl
      ctx.fillStyle = cloak;
      ctx.beginPath();
      ctx.arc(0, -12.6, 7.2, Math.PI * 0.85, Math.PI * 2.1);
      ctx.lineTo(-5, -8);
      ctx.closePath();
      ctx.fill();
    } else {
      // Dark hair cap + headband
      ctx.fillStyle = flashing ? '#FFF9F0' : '#211C19';
      ctx.beginPath();
      ctx.arc(0, -13.5, 6.4, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = trim;
      ctx.fillRect(-6, -15, 12, 2.2);
    }

    // 5. Iconic Class Weapon (held forward in facing direction)
    ctx.save();
    switch (cls) {
      case 'blademaster': {
        // Curved glowing Ash Kris blade
        ctx.strokeStyle = flashing ? '#FFF9F0' : '#FFF3DC';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(7, 4);
        ctx.quadraticCurveTo(16, -4, 12, -17);
        ctx.stroke();
        ctx.strokeStyle = '#F28C28';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      }
      case 'vanguard': {
        // Long spear + kite shield
        ctx.strokeStyle = '#C5A45D';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-4, 12);
        ctx.lineTo(15, -18);
        ctx.stroke();
        ctx.fillStyle = '#FFF9F0';
        ctx.beginPath();
        ctx.moveTo(17, -21); ctx.lineTo(17, -14); ctx.lineTo(11, -16);
        ctx.closePath();
        ctx.fill();
        // Kite shield
        ctx.fillStyle = '#1E2D28';
        ctx.strokeStyle = '#C5A45D';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(4, -3); ctx.lineTo(12, -1); ctx.lineTo(11, 8); ctx.lineTo(7, 12); ctx.lineTo(3, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'ranger':
      case 'skirmisher': {
        // Curved terrace longbow
        ctx.strokeStyle = trim;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(7, -1, 12, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,249,240,0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(9, -12.5);
        ctx.lineTo(9, 10.5);
        ctx.stroke();
        break;
      }
      case 'pyromancer':
      case 'pyro_cultist': {
        // Cinder staff with flickering flame orb
        ctx.strokeStyle = '#7C5A3B';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(10, 14);
        ctx.lineTo(11, -13);
        ctx.stroke();
        const flameR = 4.6 + Math.sin(timeSec * 9 + unit.x) * 1.1;
        ctx.fillStyle = '#F28C28';
        ctx.beginPath();
        ctx.arc(11, -16, flameR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF5D6';
        ctx.beginPath();
        ctx.arc(11, -16.5, flameR * 0.48, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'warden':
      case 'shieldbearer': {
        // Heavy tower shield + halberd
        ctx.fillStyle = '#2B2724';
        ctx.strokeStyle = trim;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(4, -7, 11, 19, 2.5);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#8F7A5A';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-6, 14);
        ctx.lineTo(-8, -19);
        ctx.stroke();
        ctx.fillStyle = '#E6DCD0';
        ctx.fillRect(-13, -19, 6, 7);
        break;
      }
      case 'strider': {
        // Twin swift daggers
        ctx.strokeStyle = '#FFF9F0';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(8, 2); ctx.lineTo(17, -6);
        ctx.moveTo(-8, 4); ctx.lineTo(-15, 0);
        ctx.stroke();
        break;
      }
      case 'mender': {
        // Glowing emerald shrine staff
        ctx.strokeStyle = '#C5A45D';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(10, 14);
        ctx.lineTo(10, -14);
        ctx.stroke();
        ctx.fillStyle = '#0FA373';
        ctx.beginPath();
        ctx.moveTo(10, -21); ctx.lineTo(14.5, -15.5); ctx.lineTo(10, -10); ctx.lineTo(5.5, -15.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFF9F0';
        ctx.beginPath();
        ctx.arc(10, -15.5, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'tactician': {
        // Fluttering Desa Kora War Banner
        ctx.strokeStyle = '#C5A45D';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-9, 14);
        ctx.lineTo(-9, -22);
        ctx.stroke();
        ctx.fillStyle = '#F28C28';
        ctx.beginPath();
        ctx.moveTo(-9, -21);
        ctx.lineTo(-22 - capeSway * 0.6, -17);
        ctx.lineTo(-9, -11);
        ctx.closePath();
        ctx.fill();
        // Warhorn in front hand
        ctx.strokeStyle = '#E0C482';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(10, -1, 5, -0.5, 1.8);
        ctx.stroke();
        break;
      }
      default: {
        // Raider / Captain / Warlord heavy axe or glaive
        ctx.strokeStyle = '#7A5B40';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(7, 13);
        ctx.lineTo(13, -17);
        ctx.stroke();
        ctx.fillStyle = unit.isBoss ? '#F28C28' : '#D6C6B2';
        ctx.beginPath();
        ctx.moveTo(12, -16);
        ctx.lineTo(20, -12);
        ctx.lineTo(17, -4);
        ctx.lineTo(10, -8);
        ctx.closePath();
        ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  // ---- Combat VFX Drawers ----

  drawSlashes(ctx, ts) {
    for (const s of this.slashes) {
      const p = s.life / s.maxLife;
      const alpha = Math.max(0, 1 - p);
      ctx.save();
      ctx.translate(s.x * ts, s.y * ts);
      ctx.rotate(s.angle);
      ctx.globalAlpha = alpha;

      const rad = ts * (s.isCrit ? 0.56 : 0.42);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = (s.isCrit ? 6.5 : 4.2) * (1 - p * 0.6);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rad, -Math.PI * 0.55 + p * 0.4, Math.PI * 0.55 + p * 0.3);
      ctx.stroke();

      if (s.isCrit) {
        ctx.strokeStyle = '#FFF9F0';
        ctx.lineWidth = 2.5 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.85, -Math.PI * 0.45 + p * 0.4, Math.PI * 0.45 + p * 0.3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawShockwaves(ctx, ts) {
    for (const sw of this.shockwaves) {
      const p = sw.life / sw.maxLife;
      const radius = ts * sw.maxRadius * (0.2 + 0.8 * Math.sin(p * Math.PI * 0.5));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3.5 * (1 - p * 0.7);
      ctx.beginPath();
      ctx.arc(sw.x * ts, sw.y * ts, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPillars(ctx, ts) {
    for (const pl of this.pillars) {
      const p = pl.life / pl.maxLife;
      const alpha = Math.sin(p * Math.PI);
      const x = pl.x * ts;
      const y = pl.y * ts;
      const beamW = ts * 0.48 * (1 - p * 0.35);

      ctx.save();
      ctx.globalAlpha = alpha * 0.75;
      const grad = ctx.createLinearGradient(x, y + ts * 0.35, x, y - ts * 0.9);
      grad.addColorStop(0, pl.color);
      grad.addColorStop(0.5, '#E0C482');
      grad.addColorStop(1, 'rgba(255, 249, 240, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - beamW / 2, y - ts * 0.85, beamW, ts * 1.2);
      ctx.restore();
    }
  }

  drawProjectiles(ctx, ts) {
    for (const pr of this.projectiles) {
      const x = (pr.fromX + (pr.toX - pr.fromX) * pr.t) * ts;
      const y = (pr.fromY + (pr.toY - pr.fromY) * pr.t) * ts;
      const tx = (pr.fromX + (pr.toX - pr.fromX) * Math.max(0, pr.t - 0.3)) * ts;
      const ty = (pr.fromY + (pr.toY - pr.fromY) * Math.max(0, pr.t - 0.3)) * ts;

      ctx.save();
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = pr.isMagic ? 5.2 : 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#FFF9F0';
      ctx.beginPath();
      ctx.arc(x, y, pr.isMagic ? 5.5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawParticles(ctx, ts) {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * ts, p.y * ts, p.size * (0.35 + 0.65 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPopups(ctx, ts) {
    for (const pop of this.popups) {
      const alpha = Math.min(1, (1 - pop.life / pop.maxLife) * 1.65);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `${pop.bold ? 800 : 700} ${pop.bold ? 15.5 : 12.5}px "JetBrains Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = 'rgba(16, 14, 12, 0.94)';
      ctx.strokeText(pop.text, pop.x * ts, pop.y * ts);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x * ts, pop.y * ts);
      ctx.restore();
    }
  }

  drawAtmosphere(ctx, w, h, ts, timeSec, isOvertime) {
    // Drifting volcanic ash & glowing ember motes
    ctx.save();
    for (const m of this.ambientMotes) {
      const px = m.x * ts + Math.sin(m.phase) * 5;
      const py = m.y * ts;
      const flicker = 0.65 + 0.35 * Math.sin(m.phase * 2.1);
      ctx.globalAlpha = m.alpha * flicker * (isOvertime ? 1.25 : 0.85);
      ctx.fillStyle = m.isEmber || isOvertime ? '#F28C28' : '#D6CCB8';
      ctx.beginPath();
      ctx.arc(px, py, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Subtle dark-warm vignette around board edges (flares warm-orange in Overtime)
    ctx.save();
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.36,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(
      1,
      isOvertime
        ? `rgba(227, 93, 37, ${0.22 + 0.08 * Math.sin(timeSec * 4)})`
        : 'rgba(10, 9, 8, 0.32)'
    );
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
}
