// ============================================================================
// HTML5 Canvas 2D Tactical Battlefield Renderer & Inline Animation Engine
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
    this.offsetX = 0;
    this.offsetY = 0;
    this.dpr = window.devicePixelRatio || 1;

    // Inline visual effects
    this.popups = [];
    this.particles = [];
    this.projectiles = [];
    this.shakeAmp = 0;
    this.activeAnimations = new Set();

    this.rafId = null;
    this.lastTime = performance.now();

    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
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

  // ---- Inline Animation Promises ----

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
    const lungeDist = isRanged ? 0.18 : 0.44;

    if (isRanged) {
      this.projectiles.push({
        fromX: startX + 0.5,
        fromY: startY + 0.5,
        toX: defender.x + 0.5,
        toY: defender.y + 0.5,
        t: 0,
        duration: duration / 1000,
        color: isSkill ? '#F28C28' : attacker.weaponType === 'magic' ? '#E0C482' : '#FFF9F0'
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

  spawnImpact(tileX, tileY, color = '#FFF9F0', big = false) {
    const count = big ? 16 : 9;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = (big ? 2.8 : 1.9) * (0.6 + Math.random() * 0.8);
      this.particles.push({
        x: tileX + 0.5,
        y: tileY + 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: big ? 0.42 : 0.28,
        size: big ? 4.2 : 2.8,
        color
      });
    }
  }

  spawnPopup(tileX, tileY, text, color = '#FFF9F0', bold = false) {
    this.popups.push({
      x: tileX + 0.5,
      y: tileY + 0.25,
      text,
      color,
      bold,
      life: 0,
      maxLife: bold ? 1.15 : 0.9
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
      p.vx *= 0.92;
      p.vy *= 0.92;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt / pr.duration;
      if (pr.t >= 1) this.projectiles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      pop.y -= 0.72 * dt;
      if (pop.life >= pop.maxLife) this.popups.splice(i, 1);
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

    // Apply micro screen-shake on hit
    if (this.shakeAmp > 0) {
      const sx = (Math.random() - 0.5) * 2 * this.shakeAmp;
      const sy = (Math.random() - 0.5) * 2 * this.shakeAmp;
      ctx.translate(sx, sy);
    }

    // 1. Draw Terrain Grid
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        this.drawTile(ctx, b.grid[y][x], x, y, ts, timeSec, b.isOvertime);
      }
    }

    // 2. Draw Candidate Leader Aura Fields
    if (state.settings.showAuras) {
      this.drawLeaderAuras(ctx, b, ts, timeSec);
    }

    // 3. Draw Tactical Overlays (Reachable, Attackable, Support)
    this.drawTacticalOverlays(ctx, b, ts, timeSec);

    // 4. Draw Movement Path Preview
    this.drawPathPreview(ctx, b, ts);

    // 5. Draw Hover Reticle
    if (b.hoveredTile) {
      const { x, y } = b.hoveredTile;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 249, 240, 0.75)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      ctx.restore();
    }

    // 6. Draw Units (sorted slightly by Y so lower units overlap nicely)
    const aliveUnits = b.units
      .filter((u) => u.alive)
      .sort((a, c) => a.renderY - c.renderY);
    for (const unit of aliveUnits) {
      const isSelected = b.selectedUnitId === unit.id;
      this.drawUnit(ctx, unit, ts, timeSec, isSelected);
    }

    // 7. Draw Projectiles, Particles & Popups
    this.drawProjectiles(ctx, ts);
    this.drawParticles(ctx, ts);
    this.drawPopups(ctx, ts);

    ctx.restore();
  }

  drawTile(ctx, tile, x, y, ts, timeSec, isOvertime) {
    const px = x * ts;
    const py = y * ts;
    const hash = ((x * 73 + y * 137) % 19) / 19;

    // Base surface by terrain
    switch (tile.terrain) {
      case 'plains': {
        const shade = (x + y) % 2 === 0 ? '#23211e' : '#1f1d1a';
        ctx.fillStyle = shade;
        ctx.fillRect(px, py, ts, ts);
        // Subtle ash stone fleck
        ctx.fillStyle = 'rgba(255, 249, 240, 0.03)';
        ctx.fillRect(px + hash * (ts - 14) + 4, py + ((hash * 31) % 1) * (ts - 14) + 4, 5, 3);
        break;
      }

      case 'forest': {
        ctx.fillStyle = '#1b2620';
        ctx.fillRect(px, py, ts, ts);
        // Stylized emerald Cinder Grove canopy clusters
        const cx = px + ts * 0.5;
        const cy = py + ts * 0.5;
        ctx.fillStyle = 'rgba(8, 118, 83, 0.34)';
        ctx.beginPath();
        ctx.arc(cx - ts * 0.14, cy + ts * 0.06, ts * 0.24, 0, Math.PI * 2);
        ctx.arc(cx + ts * 0.15, cy + ts * 0.04, ts * 0.22, 0, Math.PI * 2);
        ctx.arc(cx, cy - ts * 0.12, ts * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 163, 115, 0.42)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy - ts * 0.12, ts * 0.2, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        break;
      }

      case 'rock': {
        // Elevated High Ground basalt terrace
        ctx.fillStyle = '#2d2924';
        ctx.fillRect(px, py, ts, ts);
        // Raised plateau inner bevel
        ctx.fillStyle = '#38332c';
        ctx.fillRect(px + 4, py + 4, ts - 8, ts - 10);
        ctx.fillStyle = 'rgba(197, 164, 93, 0.16)';
        ctx.fillRect(px + 4, py + 4, ts - 8, 3);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillRect(px + 4, py + ts - 7, ts - 8, 3);
        // Subtle elevation chevron
        ctx.strokeStyle = 'rgba(255, 249, 240, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.36, py + ts * 0.58);
        ctx.lineTo(px + ts * 0.5, py + ts * 0.42);
        ctx.lineTo(px + ts * 0.64, py + ts * 0.58);
        ctx.stroke();
        break;
      }

      case 'wall': {
        ctx.fillStyle = '#121110';
        ctx.fillRect(px, py, ts, ts);
        // Faceted obsidian basalt spire
        ctx.fillStyle = '#1d1b19';
        ctx.beginPath();
        ctx.moveTo(px + 6, py + ts - 5);
        ctx.lineTo(px + ts * 0.3, py + 8);
        ctx.lineTo(px + ts * 0.72, py + 6);
        ctx.lineTo(px + ts - 6, py + ts - 6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 249, 240, 0.12)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      }

      case 'shrine': {
        ctx.fillStyle = '#262118';
        ctx.fillRect(px, py, ts, ts);
        const pulse = 0.55 + 0.25 * Math.sin(timeSec * 3.1);
        const cx = px + ts * 0.5;
        const cy = py + ts * 0.5;
        // Glowing gold shrine seal
        ctx.save();
        ctx.strokeStyle = `rgba(197, 164, 93, ${pulse})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx, py + 7);
        ctx.lineTo(px + ts - 7, cy);
        ctx.lineTo(cx, py + ts - 7);
        ctx.lineTo(px + 7, cy);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = `rgba(197, 164, 93, ${0.14 + 0.1 * pulse})`;
        ctx.fill();

        // Inner hearth diamond
        ctx.fillStyle = tile.shrineOwner === 'player' ? '#0FA373' : '#C5A45D';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx, cy + 8);
        ctx.lineTo(cx - 8, cy);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'ember': {
        ctx.fillStyle = '#241713';
        ctx.fillRect(px, py, ts, ts);
        const glow = 0.45 + 0.35 * Math.sin(timeSec * 4.5 + x * 1.3 + y);
        ctx.strokeStyle = `rgba(242, 140, 40, ${glow})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + 10, py + ts * 0.35);
        ctx.lineTo(px + ts * 0.48, py + ts * 0.54);
        ctx.lineTo(px + ts - 10, py + ts * 0.3);
        ctx.moveTo(px + ts * 0.48, py + ts * 0.54);
        ctx.lineTo(px + ts * 0.58, py + ts - 10);
        ctx.stroke();
        ctx.fillStyle = `rgba(242, 140, 40, ${0.12 + 0.08 * glow})`;
        ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
        break;
      }
    }

    // Subtle crisp tile grid hairline
    ctx.strokeStyle = isOvertime
      ? 'rgba(242, 140, 40, 0.12)'
      : 'rgba(255, 249, 240, 0.065)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
  }

  drawLeaderAuras(ctx, battle, ts, timeSec) {
    const leaders = battle.units.filter((u) => u.alive && u.team === 'player' && u.isLeader);
    const pulse = 0.08 + 0.03 * Math.sin(timeSec * 2.5);

    for (const leader of leaders) {
      const aura = CANDIDATE_AURAS[leader.id];
      if (!aura) continue;
      const emphasized = battle.selectedUnitId === leader.id;
      const alpha = emphasized ? 0.2 : pulse;

      for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
          const d = manhattan(leader.x, leader.y, x, y);
          if (d === 0 || d > aura.radius) continue;
          ctx.fillStyle = this.hexToRgba(aura.color, alpha * 0.65);
          ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
          if (emphasized) {
            ctx.strokeStyle = this.hexToRgba(aura.color, 0.45);
            ctx.lineWidth = 1;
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
    const pulse = 0.22 + 0.08 * Math.sin(timeSec * 4);

    // Reachable movement tiles
    if (!battle.pendingMove) {
      for (const node of battle.reachableMap.values()) {
        if (node.x === sel.x && node.y === sel.y) continue;
        const px = node.x * ts;
        const py = node.y * ts;
        ctx.fillStyle = isEnemyInspect
          ? 'rgba(242, 140, 40, 0.16)'
          : 'rgba(15, 163, 115, 0.28)';
        ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
        ctx.strokeStyle = isEnemyInspect
          ? 'rgba(242, 140, 40, 0.45)'
          : 'rgba(61, 212, 160, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px + 2.5, py + 2.5, ts - 5, ts - 5);
      }
    }

    // Attackable tiles (warm orange)
    for (const key of battle.attackRangeSet) {
      const [x, y] = key.split(',').map(Number);
      if (!battle.pendingMove && battle.reachableMap.has(key) && !(x === sel.x && y === sel.y)) {
        // Only paint orange border over reachable tiles if an enemy stands on it
        const occ = battle.units.find((u) => u.alive && u.x === x && u.y === y);
        if (!occ || occ.team === sel.team) continue;
      }
      const px = x * ts;
      const py = y * ts;
      ctx.fillStyle = `rgba(242, 140, 40, ${pulse})`;
      ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
      ctx.strokeStyle = 'rgba(242, 140, 40, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 2.5, py + 2.5, ts - 5, ts - 5);
    }

    // Support tiles (muted gold — Mender heal, Tactician rally, Warden guard)
    for (const key of battle.supportRangeSet) {
      const [x, y] = key.split(',').map(Number);
      const occ = battle.units.find((u) => u.alive && u.x === x && u.y === y);
      if (!occ || occ.team !== 'player') continue;
      if (occ.id === sel.id && sel.supportType !== 'guard') continue;
      const px = x * ts;
      const py = y * ts;
      ctx.fillStyle = 'rgba(197, 164, 93, 0.32)';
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
    ctx.strokeStyle = '#FFF9F0';
    ctx.lineWidth = 3;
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

    // Destination dot
    const last = path[path.length - 1];
    ctx.setLineDash([]);
    ctx.fillStyle = '#0FA373';
    ctx.beginPath();
    ctx.arc((last.x + 0.5) * ts, (last.y + 0.5) * ts, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawUnit(ctx, unit, ts, timeSec, isSelected) {
    const cx = (unit.renderX + 0.5) * ts;
    const cy = (unit.renderY + 0.5) * ts;
    const r = ts * (unit.isLeader || unit.isBoss ? 0.36 : 0.31);

    ctx.save();
    if (unit.acted && unit.team === 'player') {
      ctx.globalAlpha = 0.56;
    }

    // Selected pulse halo
    if (isSelected) {
      const haloR = r + 5 + Math.sin(timeSec * 6) * 2;
      ctx.strokeStyle = unit.team === 'player' ? '#FFF9F0' : '#F28C28';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.85, r * 0.9, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Token body
    let bodyFill = '#087653';
    let rimColor = '#7EE3BD';
    if (unit.team === 'enemy') {
      bodyFill = unit.isBoss ? '#6E2216' : '#3E2118';
      rimColor = unit.isBoss ? '#F28C28' : '#E07A3A';
    } else if (unit.isLeader) {
      const aura = CANDIDATE_AURAS[unit.id];
      bodyFill = '#1D332B';
      rimColor = aura ? aura.color : '#C5A45D';
    }

    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Rim & Leader double-ring
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = unit.isLeader || unit.isBoss ? 2.8 : 2;
    ctx.stroke();

    if (unit.isLeader) {
      ctx.strokeStyle = '#FFF9F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 3.5, 0, Math.PI * 2);
      ctx.stroke();

      // Golden Crown crest above Candidate Leader token
      ctx.fillStyle = '#E0C482';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - r + 1);
      ctx.lineTo(cx - 6, cy - r - 6);
      ctx.lineTo(cx - 2, cy - r - 2);
      ctx.lineTo(cx, cy - r - 8);
      ctx.lineTo(cx + 2, cy - r - 2);
      ctx.lineTo(cx + 6, cy - r - 6);
      ctx.lineTo(cx + 8, cy - r + 1);
      ctx.closePath();
      ctx.fill();
    }

    if (unit.isBoss) {
      // Warlord twin horns
      ctx.fillStyle = '#F28C28';
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - r + 2);
      ctx.lineTo(cx - 12, cy - r - 7);
      ctx.lineTo(cx - 4, cy - r - 1);
      ctx.moveTo(cx + 9, cy - r + 2);
      ctx.lineTo(cx + 12, cy - r - 7);
      ctx.lineTo(cx + 4, cy - r - 1);
      ctx.fill();
    }

    // Class Glyph & Crisp Role Lettering
    ctx.fillStyle = '#FFF9F0';
    ctx.font = `700 ${Math.max(10, Math.round(ts * 0.19))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(unit.glyph, cx, cy - 1);

    // Status indicators (Buff / Guard / Slow)
    if (unit.statuses.guardDef > 0) {
      ctx.strokeStyle = '#E0C482';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Skill-ready gold pip (top right of player token)
    if (unit.team === 'player' && unit.skill && unit.skillCooldown === 0 && !unit.acted) {
      ctx.fillStyle = '#F28C28';
      ctx.beginPath();
      ctx.arc(cx + r * 0.72, cy - r * 0.68, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Compact bottom HP bar
    const barW = ts * 0.74;
    const barH = 5;
    const bx = cx - barW / 2;
    const by = cy + r + 3;
    const ratio = Math.max(0, Math.min(1, unit.hp / unit.maxHp));

    ctx.fillStyle = 'rgba(15, 14, 13, 0.92)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle =
      unit.team === 'player'
        ? ratio > 0.35
          ? '#0FA373'
          : '#F28C28'
        : '#E35D25';
    ctx.fillRect(bx, by, barW * ratio, barH);

    ctx.restore();
  }

  drawProjectiles(ctx, ts) {
    for (const pr of this.projectiles) {
      const x = (pr.fromX + (pr.toX - pr.fromX) * pr.t) * ts;
      const y = (pr.fromY + (pr.toY - pr.fromY) * pr.t) * ts;
      const tx = (pr.fromX + (pr.toX - pr.fromX) * Math.max(0, pr.t - 0.25)) * ts;
      const ty = (pr.fromY + (pr.toY - pr.fromY) * Math.max(0, pr.t - 0.25)) * ts;

      ctx.save();
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#FFF9F0';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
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
      ctx.arc(p.x * ts, p.y * ts, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPopups(ctx, ts) {
    for (const pop of this.popups) {
      const alpha = Math.min(1, (1 - pop.life / pop.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `${pop.bold ? 800 : 700} ${pop.bold ? 15 : 12.5}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(18, 17, 15, 0.92)';
      ctx.strokeText(pop.text, pop.x * ts, pop.y * ts);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x * ts, pop.y * ts);
      ctx.restore();
    }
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
