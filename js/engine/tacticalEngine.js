// ============================================================================
// Tactical Combat Engine — Pathfinding, Auras, Skills, Combat, AI & Overtime
// ============================================================================

import { CANDIDATE_AURAS } from '../data/rosterAndClasses.js';
import { GRID_COLS, GRID_ROWS, STAGES, TERRAIN } from '../data/stages.js';
import { sfxEngine } from './sfxEngine.js';

export function tileKey(x, y) {
  return `${x},${y}`;
}

export function manhattan(x1, y1, x2, y2) {
  return Math.abs(x1 - x2) + Math.abs(y1 - y2);
}

export function inBounds(x, y) {
  return x >= 0 && x < GRID_COLS && y >= 0 && y < GRID_ROWS;
}

export function getUnitAt(battle, x, y, ignoreUnitId = null) {
  return (
    battle.units.find(
      (u) => u.alive && u.id !== ignoreUnitId && u.x === x && u.y === y
    ) || null
  );
}

// Compute all active Candidate Leader Auras + Squad Bond at a given tile (x, y)
export function computeAuraBuffsAt(battle, unit, x, y) {
  const buffs = {
    atk: 0,
    def: 0,
    mov: 0,
    crit: 0,
    avo: 0,
    regen: 0,
    cdReduction: 0,
    skillPowerMult: 1,
    activeAuras: [],
    squadBond: false
  };

  if (unit.team !== 'player') return buffs;

  const leaders = battle.units.filter(
    (u) => u.alive && u.team === 'player' && u.isLeader
  );

  for (const leader of leaders) {
    const aura = CANDIDATE_AURAS[leader.id];
    if (!aura) continue;
    const dist = manhattan(x, y, leader.x, leader.y);
    if (dist <= aura.radius) {
      if (aura.atkBonus) buffs.atk += aura.atkBonus;
      if (aura.defBonus) buffs.def += aura.defBonus;
      if (aura.movBonus) buffs.mov += aura.movBonus;
      if (aura.critBonus) buffs.crit += aura.critBonus;
      if (aura.avoBonus) buffs.avo += aura.avoBonus;
      if (aura.regenBonus) buffs.regen += aura.regenBonus;
      if (aura.cdReduction) buffs.cdReduction += aura.cdReduction;
      if (aura.skillPowerMult) buffs.skillPowerMult = Math.max(buffs.skillPowerMult, aura.skillPowerMult);
      buffs.activeAuras.push({
        leaderId: leader.id,
        leaderName: leader.name,
        auraName: aura.name,
        short: aura.short,
        color: aura.color
      });
    }
    // Squad Bond: aligned regular villagers within 3 tiles of their own squad leader
    if (!unit.isLeader && unit.squadLeaderId === leader.id && dist <= 3) {
      buffs.atk += 1;
      buffs.def += 1;
      buffs.squadBond = true;
    }
  }

  return buffs;
}

export function getEffectiveStats(battle, unit, atX = unit.x, atY = unit.y) {
  const tile = battle.grid[atY][atX];
  const terrain = TERRAIN[tile.terrain];
  const aura = computeAuraBuffsAt(battle, unit, atX, atY);
  const overtimeAtk = battle.isOvertime ? 3 : 0;
  const overtimeCrit = battle.isOvertime ? 15 : 0;

  const mov = Math.max(
    1,
    unit.mov +
      aura.mov +
      (unit.statuses.rallyMov || 0) -
      (unit.statuses.slowTurns > 0 ? 2 : 0)
  );
  const maxRange =
    unit.maxRange >= 2 ? unit.maxRange + terrain.rangeBonus : unit.maxRange;

  return {
    atk: unit.atk + aura.atk + terrain.atkBonus + (unit.statuses.rallyAtk || 0) + overtimeAtk,
    def: unit.def + aura.def + terrain.defBonus + (unit.statuses.guardDef || 0),
    mov,
    minRange: unit.minRange,
    maxRange,
    crit: Math.min(95, unit.crit + aura.crit + overtimeCrit),
    avo: terrain.avoBonus + aura.avo + (unit.statuses.evadeBoost || 0),
    terrain,
    aura
  };
}

// Dijkstra movement calculation
export function computeReachableTiles(battle, unit) {
  const eff = getEffectiveStats(battle, unit, unit.x, unit.y);
  const maxMov = eff.mov;
  const bestCost = new Map();
  const result = new Map();

  const startKey = tileKey(unit.x, unit.y);
  bestCost.set(startKey, 0);
  result.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });

  const queue = [{ x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();

    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;

      const tile = battle.grid[ny][nx];
      const terrain = TERRAIN[tile.terrain];
      if (!terrain.passable) continue;

      const occupant = getUnitAt(battle, nx, ny, unit.id);
      if (occupant && occupant.team !== unit.team) continue; // enemies block movement

      const nextCost = cur.cost + terrain.moveCost;
      if (nextCost > maxMov) continue;

      const k = tileKey(nx, ny);
      if (bestCost.has(k) && bestCost.get(k) <= nextCost) continue;
      bestCost.set(k, nextCost);

      const nextPath = [...cur.path, { x: nx, y: ny }];
      queue.push({ x: nx, y: ny, cost: nextCost, path: nextPath });

      // Can only stop on unoccupied tile (or own origin)
      if (!occupant) {
        result.set(k, { x: nx, y: ny, cost: nextCost, path: nextPath });
      }
    }
  }

  return result;
}

export function computeActionRanges(battle, unit, reachableMap, fixedOrigin = null, skillArmed = false) {
  const attackSet = new Set();
  const supportSet = new Set();
  const origins = fixedOrigin
    ? [{ x: fixedOrigin.x, y: fixedOrigin.y }]
    : Array.from(reachableMap.values());

  const canHeal = unit.supportType === 'heal';
  const canRally = unit.supportType === 'rally';
  const canGuardSelf = unit.supportType === 'guard' && skillArmed && unit.skillCooldown === 0;

  for (const pos of origins) {
    const eff = getEffectiveStats(battle, unit, pos.x, pos.y);

    if (canGuardSelf) {
      supportSet.add(tileKey(pos.x, pos.y));
    }

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const d = manhattan(pos.x, pos.y, x, y);
        if (d < eff.minRange || d > eff.maxRange) continue;
        const k = tileKey(x, y);
        if (!canGuardSelf) {
          attackSet.add(k);
        }
        if (canHeal || canRally) {
          supportSet.add(k);
        }
      }
    }
  }

  return { attackSet, supportSet };
}

export function findBestAttackOrigin(battle, unit, targetX, targetY, reachableMap, isSupport = false) {
  let best = null;
  let bestScore = -Infinity;

  for (const node of reachableMap.values()) {
    const eff = getEffectiveStats(battle, unit, node.x, node.y);
    const d = manhattan(node.x, node.y, targetX, targetY);
    if (d < eff.minRange || d > eff.maxRange) continue;

    // Score tile quality: terrain bonuses + leader auras + slight preference for staying closer/not burning
    const t = eff.terrain;
    let score =
      t.atkBonus * 4 +
      t.defBonus * 3 +
      (t.id === 'shrine' ? 12 : 0) -
      t.burnDmg * 3 +
      eff.aura.activeAuras.length * 4 -
      node.cost * 0.4;
    if (!isSupport && unit.maxRange >= 2 && d >= 2) {
      score += 5; // prefer safe ranged distance
    }
    if (node.x === unit.x && node.y === unit.y) {
      score += 1.5; // slight tie-breaker for current tile
    }

    if (score > bestScore) {
      bestScore = score;
      best = node;
    }
  }

  return best;
}

export function previewCombat(battle, attacker, defender, atkPos, useSkill = false) {
  const aEff = getEffectiveStats(battle, attacker, atkPos.x, atkPos.y);
  const dEff = getEffectiveStats(battle, defender, defender.x, defender.y);

  const skillActive = Boolean(
    useSkill && attacker.skill && attacker.skill.kind === 'attack' && attacker.skillCooldown === 0
  );
  const skillPower = skillActive ? aEff.aura.skillPowerMult : 1;

  const rawDefense =
    attacker.weaponType === 'magic' ? Math.floor(dEff.def * 0.45) : dEff.def;
  const skillBonusDmg = skillActive
    ? Math.round((attacker.skill.bonusDmg || 0) * skillPower)
    : 0;

  const damage = Math.max(2, aEff.atk + skillBonusDmg - rawDefense);
  const hitChance = Math.max(65, Math.min(100, 96 - dEff.avo + (skillActive ? 6 : 0)));
  const critChance = Math.min(
    95,
    aEff.crit + (skillActive ? attacker.skill.bonusCrit || 0 : 0)
  );

  // Knockback preview
  let knockbackInfo = null;
  if (skillActive && attacker.skill.knockback) {
    const dx = Math.sign(defender.x - atkPos.x);
    const dy = Math.sign(defender.y - atkPos.y);
    const kx = defender.x + dx;
    const ky = defender.y + dy;
    if (!inBounds(kx, ky) || !TERRAIN[battle.grid[ky][kx].terrain].passable || getUnitAt(battle, kx, ky)) {
      knockbackInfo = { blocked: true, crashDmg: 4, toX: defender.x, toY: defender.y };
    } else {
      knockbackInfo = { blocked: false, crashDmg: 0, toX: kx, toY: ky };
    }
  }

  // Splash preview (Pyromancer Cinder Burst)
  const splashTargets = [];
  if (skillActive && attacker.skill.splashDmg) {
    for (const u of battle.units) {
      if (
        u.alive &&
        u.team !== attacker.team &&
        u.id !== defender.id &&
        manhattan(u.x, u.y, defender.x, defender.y) === 1
      ) {
        splashTargets.push({ unit: u, dmg: Math.round(attacker.skill.splashDmg * skillPower) });
      }
    }
  }

  const totalPrimaryDmg = damage + (knockbackInfo?.crashDmg || 0);
  const defenderSurvives = defender.hp - totalPrimaryDmg > 0;

  // Counterattack check (defender counters if survives and attacker is within defender's weapon range)
  const dist = manhattan(atkPos.x, atkPos.y, defender.x, defender.y);
  const afterPosX = knockbackInfo && !knockbackInfo.blocked ? knockbackInfo.toX : defender.x;
  const afterPosY = knockbackInfo && !knockbackInfo.blocked ? knockbackInfo.toY : defender.y;
  const distAfterKb = manhattan(atkPos.x, atkPos.y, afterPosX, afterPosY);

  const canCounter =
    defenderSurvives &&
    distAfterKb >= dEff.minRange &&
    distAfterKb <= dEff.maxRange;

  let counterDamage = 0;
  let counterHit = 0;
  if (canCounter) {
    const aDefForCounter =
      defender.weaponType === 'magic' ? Math.floor(aEff.def * 0.45) : aEff.def;
    counterDamage = Math.max(1, dEff.atk - aDefForCounter);
    counterHit = Math.max(55, Math.min(98, 92 - aEff.avo));
  }

  // Expected Charisma gain for player actions
  let charismaGain = 0;
  let charismaLeaderId = null;
  if (attacker.team === 'player') {
    charismaLeaderId = attacker.isLeader ? attacker.id : attacker.squadLeaderId;
    if (attacker.isLeader) {
      charismaGain = defenderSurvives ? 3 : defender.isBoss ? 22 : 12;
    } else if (aEff.aura.activeAuras.some((a) => a.leaderId === attacker.squadLeaderId)) {
      charismaGain = defenderSurvives ? 2 : 6;
    }
  }

  return {
    kind: 'combat',
    attacker,
    defender,
    atkPos,
    skillActive,
    skillName: skillActive ? attacker.skill.name : null,
    damage,
    totalPrimaryDmg,
    hitChance,
    critChance,
    knockbackInfo,
    splashTargets,
    defenderAfterHp: Math.max(0, defender.hp - totalPrimaryDmg),
    canCounter,
    counterDamage,
    counterHit,
    attackerAfterHp: Math.max(0, attacker.hp - (canCounter ? counterDamage : 0)),
    aEff,
    dEff,
    charismaGain,
    charismaLeaderId
  };
}

export function previewSupport(battle, actor, target, actPos, useSkill = false) {
  const aEff = getEffectiveStats(battle, actor, actPos.x, actPos.y);
  const skillPower = aEff.aura.skillPowerMult;

  if (actor.supportType === 'heal') {
    const isSkill = useSkill && actor.skillCooldown === 0;
    const baseHeal = isSkill ? actor.skill.healAmount : 10;
    const healAmount = Math.round(baseHeal * skillPower);
    const actualHeal = Math.min(target.maxHp - target.hp, healAmount);
    const leaderId = actor.isLeader ? actor.id : actor.squadLeaderId;
    return {
      kind: 'support',
      supportType: 'heal',
      actor,
      target,
      actPos,
      skillActive: isSkill,
      skillName: isSkill ? actor.skill.name : 'Field Mend',
      healAmount,
      actualHeal,
      targetAfterHp: Math.min(target.maxHp, target.hp + healAmount),
      charismaGain: actualHeal > 0 ? (isSkill ? 12 : 7) : 3,
      charismaLeaderId: leaderId,
      aEff
    };
  }

  if (actor.supportType === 'rally') {
    const isSkill = useSkill && actor.skillCooldown === 0;
    const affected = battle.units.filter(
      (u) =>
        u.alive &&
        u.team === 'player' &&
        (u.id === target.id || (isSkill && manhattan(u.x, u.y, target.x, target.y) === 1))
    );
    const leaderId = actor.isLeader ? actor.id : actor.squadLeaderId;
    return {
      kind: 'support',
      supportType: 'rally',
      actor,
      target,
      actPos,
      skillActive: isSkill,
      skillName: isSkill ? actor.skill.name : 'Inspire',
      affectedCount: affected.length,
      atkBonus: isSkill ? 4 : 3,
      movBonus: isSkill ? 1 : 0,
      charismaGain: 6 + affected.length * 2,
      charismaLeaderId: leaderId,
      aEff
    };
  }

  // Warden Bulwark Vow
  const affected = battle.units.filter(
    (u) =>
      u.alive &&
      u.team === 'player' &&
      manhattan(u.x, u.y, actPos.x, actPos.y) <= 1
  );
  const leaderId = actor.isLeader ? actor.id : actor.squadLeaderId;
  return {
    kind: 'support',
    supportType: 'guard',
    actor,
    target: actor,
    actPos,
    skillActive: true,
    skillName: actor.skill.name,
    affectedCount: affected.length,
    guardDef: actor.skill.guardDef,
    charismaGain: 10,
    charismaLeaderId: leaderId,
    aEff
  };
}

// ============================================================================
// Async Battle Controller — Executes Actions, Animations, Enemy AI & Escalation
// ============================================================================

export class TacticalEngine {
  constructor(store, renderer, uiHooks) {
    this.store = store;
    this.renderer = renderer;
    this.uiHooks = uiHooks;
    this.busy = false;
  }

  getSpeedMult() {
    return this.store.getState().settings.speed === 2 ? 0.52 : 1;
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, Math.max(40, ms * this.getSpeedMult())));
  }

  selectUnit(unitId) {
    const state = this.store.getState();
    const b = state.battle;
    if (!b || b.turnPhase !== 'PLAYER' || this.busy) return;

    const unit = b.units.find((u) => u.id === unitId && u.alive);
    if (!unit) {
      this.clearSelection();
      return;
    }

    b.selectedUnitId = unit.id;
    b.pendingMove = null;
    b.skillArmed = false;
    b.forecast = null;
    sfxEngine.select();

    if (unit.team === 'player' && !unit.acted) {
      b.reachableMap = computeReachableTiles(b, unit);
      const { attackSet, supportSet } = computeActionRanges(b, unit, b.reachableMap, null, false);
      b.attackRangeSet = attackSet;
      b.supportRangeSet = supportSet;
    } else {
      // Allow inspecting enemy threat range!
      b.reachableMap = computeReachableTiles(b, unit);
      const { attackSet } = computeActionRanges(b, unit, b.reachableMap, null, false);
      b.attackRangeSet = attackSet;
      b.supportRangeSet = new Set();
    }

    this.store.notify();
  }

  clearSelection() {
    const b = this.store.getState().battle;
    if (!b) return;
    if (b.pendingMove) {
      const u = b.units.find((unit) => unit.id === b.pendingMove.unitId);
      if (u) {
        u.x = b.pendingMove.originX;
        u.y = b.pendingMove.originY;
        u.renderX = u.x;
        u.renderY = u.y;
      }
    }
    b.selectedUnitId = null;
    b.pendingMove = null;
    b.skillArmed = false;
    b.reachableMap = new Map();
    b.attackRangeSet = new Set();
    b.supportRangeSet = new Set();
    b.forecast = null;
    this.store.notify();
  }

  toggleSkillArmed() {
    const b = this.store.getState().battle;
    if (!b || b.turnPhase !== 'PLAYER' || this.busy || !b.selectedUnitId) return;
    const unit = b.units.find((u) => u.id === b.selectedUnitId);
    if (!unit || unit.team !== 'player' || unit.acted || !unit.skill || unit.skillCooldown > 0) return;

    // If Warden arms Bulwark Vow, allow immediate self-cast!
    b.skillArmed = !b.skillArmed;
    const origin = b.pendingMove ? { x: b.pendingMove.destX, y: b.pendingMove.destY } : null;
    const { attackSet, supportSet } = computeActionRanges(b, unit, b.reachableMap, origin, b.skillArmed);
    b.attackRangeSet = attackSet;
    b.supportRangeSet = supportSet;

    if (unit.supportType === 'guard' && b.skillArmed) {
      const pos = origin || { x: unit.x, y: unit.y };
      b.forecast = previewSupport(b, unit, unit, pos, true);
    } else {
      b.forecast = null;
    }
    this.store.notify();
  }

  async waitSelectedUnit() {
    const b = this.store.getState().battle;
    if (!b || b.turnPhase !== 'PLAYER' || this.busy || !b.selectedUnitId) return;
    const unit = b.units.find((u) => u.id === b.selectedUnitId);
    if (!unit || unit.team !== 'player' || unit.acted) return;

    this.finishUnitAction(unit);
    await this.afterPlayerAction();
  }

  handleTileHover(x, y) {
    const b = this.store.getState().battle;
    if (!b) return;
    if (!inBounds(x, y)) {
      b.hoveredTile = null;
      b.forecast = null;
      this.store.notify();
      return;
    }

    if (b.hoveredTile && b.hoveredTile.x === x && b.hoveredTile.y === y) return;
    b.hoveredTile = { x, y };
    b.forecast = null;

    if (b.turnPhase === 'PLAYER' && !this.busy && b.selectedUnitId) {
      const sel = b.units.find((u) => u.id === b.selectedUnitId);
      if (sel && sel.team === 'player' && !sel.acted) {
        const target = getUnitAt(b, x, y);
        const fixedOrigin = b.pendingMove ? { x: b.pendingMove.destX, y: b.pendingMove.destY } : null;

        if (sel.supportType === 'guard' && b.skillArmed && target && target.id === sel.id) {
          b.forecast = previewSupport(b, sel, sel, fixedOrigin || { x: sel.x, y: sel.y }, true);
        } else if (target && target.team === 'enemy' && b.attackRangeSet.has(tileKey(x, y))) {
          const atkOrigin = fixedOrigin
            ? fixedOrigin
            : findBestAttackOrigin(b, sel, x, y, b.reachableMap, false);
          if (atkOrigin) {
            const eff = getEffectiveStats(b, sel, atkOrigin.x, atkOrigin.y);
            const dist = manhattan(atkOrigin.x, atkOrigin.y, x, y);
            if (dist >= eff.minRange && dist <= eff.maxRange) {
              b.forecast = previewCombat(b, sel, target, atkOrigin, b.skillArmed);
            }
          }
        } else if (
          target &&
          target.team === 'player' &&
          target.id !== sel.id &&
          (sel.supportType === 'heal' || sel.supportType === 'rally') &&
          b.supportRangeSet.has(tileKey(x, y))
        ) {
          const actOrigin = fixedOrigin
            ? fixedOrigin
            : findBestAttackOrigin(b, sel, x, y, b.reachableMap, true);
          if (actOrigin) {
            const eff = getEffectiveStats(b, sel, actOrigin.x, actOrigin.y);
            const dist = manhattan(actOrigin.x, actOrigin.y, x, y);
            if (dist >= eff.minRange && dist <= eff.maxRange) {
              b.forecast = previewSupport(b, sel, target, actOrigin, b.skillArmed);
            }
          }
        }
      }
    }

    this.store.notify();
  }

  async handleTileClick(x, y) {
    const b = this.store.getState().battle;
    if (!b || b.turnPhase !== 'PLAYER' || this.busy || !inBounds(x, y)) return;

    const clickedUnit = getUnitAt(b, x, y);
    const sel = b.selectedUnitId
      ? b.units.find((u) => u.id === b.selectedUnitId && u.alive)
      : null;

    // 1. No active ready player unit selected -> select clicked unit
    if (!sel || sel.team !== 'player' || sel.acted) {
      if (clickedUnit) {
        this.selectUnit(clickedUnit.id);
      } else {
        this.clearSelection();
      }
      return;
    }

    const fixedOrigin = b.pendingMove ? { x: b.pendingMove.destX, y: b.pendingMove.destY } : null;

    // 2. Warden self-cast Bulwark Vow when armed and clicking self
    if (sel.supportType === 'guard' && b.skillArmed && clickedUnit && clickedUnit.id === sel.id) {
      const origin = fixedOrigin || { x: sel.x, y: sel.y };
      const plan = previewSupport(b, sel, sel, origin, true);
      await this.executeSupport(plan, null);
      return;
    }

    // 3. Clicking an enemy in attack range -> Turbo move (if needed) + Attack!
    if (clickedUnit && clickedUnit.team === 'enemy' && b.attackRangeSet.has(tileKey(x, y))) {
      const originNode = fixedOrigin
        ? { x: fixedOrigin.x, y: fixedOrigin.y, path: null }
        : findBestAttackOrigin(b, sel, x, y, b.reachableMap, false);

      if (originNode) {
        const eff = getEffectiveStats(b, sel, originNode.x, originNode.y);
        const dist = manhattan(originNode.x, originNode.y, x, y);
        if (dist >= eff.minRange && dist <= eff.maxRange) {
          const forecast = previewCombat(b, sel, clickedUnit, originNode, b.skillArmed);
          await this.executeCombat(forecast, fixedOrigin ? null : originNode.path);
          return;
        }
      }
    }

    // 4. Clicking an ally in support range (Mender Heal / Tactician Rally)
    if (
      clickedUnit &&
      clickedUnit.team === 'player' &&
      clickedUnit.id !== sel.id &&
      (sel.supportType === 'heal' || sel.supportType === 'rally') &&
      b.supportRangeSet.has(tileKey(x, y))
    ) {
      const originNode = fixedOrigin
        ? { x: fixedOrigin.x, y: fixedOrigin.y, path: null }
        : findBestAttackOrigin(b, sel, x, y, b.reachableMap, true);
      if (originNode) {
        const eff = getEffectiveStats(b, sel, originNode.x, originNode.y);
        const dist = manhattan(originNode.x, originNode.y, x, y);
        if (dist >= eff.minRange && dist <= eff.maxRange) {
          const plan = previewSupport(b, sel, clickedUnit, originNode, b.skillArmed);
          await this.executeSupport(plan, fixedOrigin ? null : originNode.path);
          return;
        }
      }
    }

    // 5. Clicking on self after moving (or before moving) -> confirm Wait!
    if (clickedUnit && clickedUnit.id === sel.id && b.pendingMove) {
      await this.waitSelectedUnit();
      return;
    }

    // 6. Clicking another ready allied unit when not mid-move -> switch selection
    if (!b.pendingMove && clickedUnit && clickedUnit.team === 'player' && clickedUnit.id !== sel.id) {
      this.selectUnit(clickedUnit.id);
      return;
    }

    // 7. Clicking a reachable empty tile -> stage movement (can still attack, skill, wait, or undo!)
    if (!b.pendingMove && !clickedUnit && b.reachableMap.has(tileKey(x, y))) {
      const node = b.reachableMap.get(tileKey(x, y));
      this.busy = true;
      sfxEngine.move();
      await this.renderer.animateMove(sel, node.path, this.getSpeedMult());
      const originX = sel.x;
      const originY = sel.y;
      sel.x = x;
      sel.y = y;
      sel.renderX = x;
      sel.renderY = y;

      b.pendingMove = {
        unitId: sel.id,
        originX,
        originY,
        destX: x,
        destY: y,
        path: node.path
      };
      const { attackSet, supportSet } = computeActionRanges(
        b,
        sel,
        b.reachableMap,
        { x, y },
        b.skillArmed
      );
      b.attackRangeSet = attackSet;
      b.supportRangeSet = supportSet;
      b.forecast = null;
      this.busy = false;

      this.store.notify();
      return;
    }

    // 8. Otherwise cancel/clear
    if (clickedUnit) {
      this.clearSelection();
      this.selectUnit(clickedUnit.id);
    } else {
      this.clearSelection();
    }
  }

  async executeCombat(forecast, movePath) {
    const b = this.store.getState().battle;
    const { attacker, defender, atkPos, skillActive } = forecast;
    this.busy = true;
    b.forecast = null;
    this.store.notify();

    if (movePath && movePath.length > 1) {
      sfxEngine.move();
      await this.renderer.animateMove(attacker, movePath, this.getSpeedMult());
      attacker.x = atkPos.x;
      attacker.y = atkPos.y;
      attacker.renderX = atkPos.x;
      attacker.renderY = atkPos.y;
    }

    // Trigger skill cooldown if used
    if (skillActive && attacker.skill) {
      attacker.skillCooldown = attacker.skill.cooldown;
      if (attacker.skill.grantEvasion) {
        attacker.statuses.evadeBoost = 25;
      }
    }

    // Roll primary strike
    const hitRoll = Math.random() * 100;
    const didHit = hitRoll <= forecast.hitChance;
    const didCrit = didHit && Math.random() * 100 <= forecast.critChance;
    const dealt = didHit ? (didCrit ? Math.round(forecast.damage * 1.55) : forecast.damage) : 0;

    const isRanged = attacker.weaponType === 'magic' || attacker.maxRange >= 2;
    if (attacker.weaponType === 'magic') sfxEngine.magic(skillActive);
    else if (attacker.maxRange >= 2) sfxEngine.bow();
    else sfxEngine.slash(didCrit);

    await this.renderer.animateLunge(
      attacker,
      defender,
      isRanged,
      skillActive,
      this.getSpeedMult()
    );

    const strikeAngle = Math.atan2(defender.y - attacker.y, defender.x - attacker.x);

    if (!didHit) {
      this.renderer.spawnPopup(defender.x, defender.y, 'MISS', '#DCD2C0');
      this.store.addLog(
        `${attacker.name} swings at ${defender.name}, but misses!`,
        attacker.team
      );
    } else {
      defender.hp = Math.max(0, defender.hp - dealt);
      this.renderer.triggerHitFlash(defender);
      if (attacker.weaponType === 'magic') {
        this.renderer.spawnShockwave(defender.x, defender.y, '#F28C28', skillActive ? 1.35 : 0.78);
      } else if (!isRanged) {
        this.renderer.spawnSlash(
          defender.x,
          defender.y,
          strikeAngle,
          didCrit ? '#F28C28' : skillActive ? '#E0C482' : '#FFF9F0',
          didCrit
        );
      }
      if (didCrit) {
        this.renderer.spawnShockwave(defender.x, defender.y, '#F28C28', 0.95);
      }
      this.renderer.spawnImpact(defender.x, defender.y, didCrit ? '#F28C28' : '#FFF9F0', didCrit);
      this.renderer.spawnPopup(
        defender.x,
        defender.y,
        didCrit ? `CRIT -${dealt}!` : `-${dealt}`,
        didCrit ? '#F28C28' : '#FFF9F0',
        didCrit
      );
      if (didCrit) this.renderer.triggerShake(8);
      else this.renderer.triggerShake(3.5);

      const skillNote = skillActive ? ` [${attacker.skill.name}]` : '';
      this.store.addLog(
        `${attacker.name}${skillNote} strikes ${defender.name} for ${dealt} DMG${didCrit ? ' (CRIT!)' : ''}.`,
        attacker.team
      );

      // Pinning slow
      if (skillActive && attacker.skill.slowTurns && defender.hp > 0) {
        defender.statuses.slowTurns = attacker.skill.slowTurns;
        this.renderer.spawnPopup(defender.x, defender.y - 0.35, 'PINNED', '#C5A45D');
      }

      // Knockback resolution
      if (forecast.knockbackInfo && defender.hp > 0) {
        sfxEngine.knockback();
        if (forecast.knockbackInfo.blocked) {
          defender.hp = Math.max(0, defender.hp - forecast.knockbackInfo.crashDmg);
          this.renderer.triggerHitFlash(defender);
          this.renderer.spawnKnockbackDust(defender.x, defender.y);
          this.renderer.triggerShake(6);
          this.renderer.spawnPopup(
            defender.x,
            defender.y - 0.4,
            `CRASH -${forecast.knockbackInfo.crashDmg}`,
            '#E35D25'
          );
          this.store.addLog(`${defender.name} slams into cover for 4 crash DMG!`, attacker.team);
        } else {
          this.renderer.spawnKnockbackDust(defender.x, defender.y);
          const kbPath = [
            { x: defender.x, y: defender.y },
            { x: forecast.knockbackInfo.toX, y: forecast.knockbackInfo.toY }
          ];
          await this.renderer.animateMove(defender, kbPath, this.getSpeedMult() * 0.65);
          defender.x = forecast.knockbackInfo.toX;
          defender.y = forecast.knockbackInfo.toY;
          defender.renderX = defender.x;
          defender.renderY = defender.y;
          this.renderer.spawnKnockbackDust(defender.x, defender.y);
          this.renderer.spawnPopup(defender.x, defender.y - 0.35, 'KNOCKBACK', '#C5A45D');
        }
      }

      // Pyromancer splash damage
      if (forecast.splashTargets.length > 0) {
        this.renderer.spawnShockwave(defender.x, defender.y, '#F28C28', 1.55);
        for (const sp of forecast.splashTargets) {
          if (!sp.unit.alive) continue;
          sp.unit.hp = Math.max(0, sp.unit.hp - sp.dmg);
          this.renderer.triggerHitFlash(sp.unit);
          this.renderer.spawnImpact(sp.unit.x, sp.unit.y, '#F28C28', false);
          this.renderer.spawnPopup(sp.unit.x, sp.unit.y, `-${sp.dmg}`, '#F28C28');
          if (sp.unit.hp <= 0) {
            this.handleUnitDefeated(sp.unit, attacker);
          }
        }
      }
    }

    // Check defender defeat
    if (defender.hp <= 0) {
      sfxEngine.defeat();
      this.handleUnitDefeated(defender, attacker);
    } else if (forecast.canCounter) {
      // Counterattack!
      const distAfter = manhattan(attacker.x, attacker.y, defender.x, defender.y);
      const dEff = getEffectiveStats(b, defender, defender.x, defender.y);
      if (distAfter >= dEff.minRange && distAfter <= dEff.maxRange) {
        await this.sleep(160);
        const counterRanged = defender.weaponType === 'magic' || defender.maxRange >= 2;
        if (defender.weaponType === 'magic') sfxEngine.magic(false);
        else if (defender.maxRange >= 2) sfxEngine.bow();
        else sfxEngine.slash(false);

        await this.renderer.animateLunge(
          defender,
          attacker,
          counterRanged,
          false,
          this.getSpeedMult()
        );
        const cHit = Math.random() * 100 <= forecast.counterHit;
        if (cHit) {
          attacker.hp = Math.max(0, attacker.hp - forecast.counterDamage);
          this.renderer.triggerHitFlash(attacker);
          if (!counterRanged) {
            const cAngle = Math.atan2(attacker.y - defender.y, attacker.x - defender.x);
            this.renderer.spawnSlash(attacker.x, attacker.y, cAngle, '#FFAE66', false);
          }
          this.renderer.spawnImpact(attacker.x, attacker.y, '#F28C28', false);
          this.renderer.spawnPopup(attacker.x, attacker.y, `-${forecast.counterDamage}`, '#FFAE66');
          this.renderer.triggerShake(3.5);
          this.store.addLog(
            `${defender.name} counters ${attacker.name} for ${forecast.counterDamage} DMG.`,
            defender.team
          );
          if (attacker.hp <= 0) {
            sfxEngine.defeat();
            this.handleUnitDefeated(attacker, defender);
          }
        } else {
          this.renderer.spawnPopup(attacker.x, attacker.y, 'DODGE', '#82E8C3');
        }
      }
    }

    // Award combat / leadership Charisma for player attackers
    if (attacker.team === 'player' && didHit) {
      const killed = !defender.alive;
      if (attacker.isLeader) {
        const gain = killed ? (defender.isBoss ? 22 : 12) : 3;
        this.store.awardCharisma(attacker.id, gain, 'combat');
        this.renderer.spawnPopup(attacker.x, attacker.y - 0.5, `+${gain} CHA`, '#E0C482');
      } else {
        const aEff = getEffectiveStats(b, attacker, attacker.x, attacker.y);
        if (aEff.aura.activeAuras.some((a) => a.leaderId === attacker.squadLeaderId)) {
          const gain = killed ? 6 : 2;
          this.store.awardCharisma(attacker.squadLeaderId, gain, 'leadership');
          if (killed) {
            this.renderer.spawnPopup(attacker.x, attacker.y - 0.5, `+${gain} Squad CHA`, '#C5A45D');
          }
        }
      }
    }

    await this.sleep(180);
    if (attacker.alive) {
      this.finishUnitAction(attacker);
    } else {
      b.selectedUnitId = null;
      b.pendingMove = null;
      b.reachableMap = new Map();
      b.attackRangeSet = new Set();
      b.supportRangeSet = new Set();
    }

    this.busy = false;
    this.store.notify();

    if (attacker.team === 'player') {
      await this.afterPlayerAction();
    }
  }

  async executeSupport(plan, movePath) {
    const b = this.store.getState().battle;
    const { actor, target, actPos, supportType, skillActive } = plan;
    this.busy = true;
    b.forecast = null;
    this.store.notify();

    if (movePath && movePath.length > 1) {
      await this.renderer.animateMove(actor, movePath, this.getSpeedMult());
      actor.x = actPos.x;
      actor.y = actPos.y;
      actor.renderX = actPos.x;
      actor.renderY = actPos.y;
    }

    if (skillActive && actor.skill) {
      actor.skillCooldown = actor.skill.cooldown;
    }

    if (supportType === 'heal') {
      const before = target.hp;
      target.hp = Math.min(target.maxHp, target.hp + plan.healAmount);
      target.statuses.slowTurns = 0;
      const healed = target.hp - before;
      this.renderer.spawnImpact(target.x, target.y, '#0FA373', true);
      this.renderer.spawnPopup(target.x, target.y, `+${healed} HP`, '#82E8C3', true);
      const vRec = this.store.getState().roster.find((r) => r.id === actor.rosterId);
      if (vRec) vRec.rescues += 1;

      this.store.awardCharisma(plan.charismaLeaderId, plan.charismaGain, 'rescues');
      this.renderer.spawnPopup(actor.x, actor.y - 0.45, `+${plan.charismaGain} CHA`, '#E0C482');
      this.store.addLog(
        `${actor.name} casts ${plan.skillName} on ${target.name} (+${healed} HP · +${plan.charismaGain} Charisma).`,
        'charisma'
      );
    } else if (supportType === 'rally') {
      const targets = b.units.filter(
        (u) =>
          u.alive &&
          u.team === 'player' &&
          (u.id === target.id || (skillActive && manhattan(u.x, u.y, target.x, target.y) === 1))
      );
      for (const ally of targets) {
        ally.statuses.rallyAtk = Math.max(ally.statuses.rallyAtk, plan.atkBonus);
        ally.statuses.rallyMov = Math.max(ally.statuses.rallyMov, plan.movBonus);
        if (skillActive && ally.skillCooldown > 0) ally.skillCooldown -= 1;
        this.renderer.spawnImpact(ally.x, ally.y, '#C5A45D', false);
        this.renderer.spawnPopup(ally.x, ally.y, 'RALLIED!', '#E0C482');
      }
      this.store.awardCharisma(plan.charismaLeaderId, plan.charismaGain, 'leadership');
      this.store.addLog(
        `${actor.name} sounds ${plan.skillName} for ${targets.length} ally unit(s) (+${plan.charismaGain} Charisma).`,
        'charisma'
      );
    } else if (supportType === 'guard') {
      const targets = b.units.filter(
        (u) => u.alive && u.team === 'player' && manhattan(u.x, u.y, actor.x, actor.y) <= 1
      );
      for (const ally of targets) {
        ally.statuses.guardDef = Math.max(ally.statuses.guardDef, plan.guardDef);
        this.renderer.spawnImpact(ally.x, ally.y, '#C5A45D', false);
        this.renderer.spawnPopup(ally.x, ally.y, `+${plan.guardDef} DEF`, '#E0C482');
      }
      this.store.awardCharisma(plan.charismaLeaderId, plan.charismaGain, 'rescues');
      this.store.addLog(
        `${actor.name} invokes Bulwark Vow (+${plan.guardDef} DEF to ${targets.length} units · +${plan.charismaGain} Charisma).`,
        'charisma'
      );
    }

    await this.sleep(200);
    this.finishUnitAction(actor);
    this.busy = false;
    this.store.notify();
    await this.afterPlayerAction();
  }

  handleUnitDefeated(victim, killer) {
    const state = this.store.getState();
    const b = state.battle;
    victim.alive = false;
    victim.hp = 0;

    if (killer && killer.team === 'player') {
      const vKiller = state.roster.find((r) => r.id === killer.rosterId);
      if (vKiller) vKiller.kills += 1;
    }

    if (victim.team === 'player') {
      const vRec = state.roster.find((r) => r.id === victim.rosterId);
      if (vRec) {
        // Injured in Stage 1-2; Fallen if already injured or downed in Stage 3 Final Trial
        const isFinalStage = b.stage.index === STAGES.length - 1;
        if (!vRec.isLeader && (vRec.status === 'INJURED' || isFinalStage)) {
          vRec.status = 'FALLEN';
          b.stageCasualties.push({ name: vRec.name, severity: 'FALLEN' });
          this.store.addLog(`${vRec.name} has FALLEN in the ash!`, 'overtime');
        } else {
          vRec.status = 'INJURED';
          b.stageCasualties.push({ name: vRec.name, severity: 'INJURED' });
          this.store.addLog(`${vRec.name} is severely INJURED and retreats!`, 'enemy');
        }
      }
    } else {
      this.store.addLog(`${victim.name} defeated!`, 'player');
    }
  }

  finishUnitAction(unit) {
    const b = this.store.getState().battle;
    unit.acted = true;

    // Check Shrine Capture reward when a player unit stops on a Sacred Shrine
    const tile = b.grid[unit.y][unit.x];
    if (unit.team === 'player' && tile.terrain === 'shrine' && tile.shrineOwner !== 'player') {
      tile.shrineOwner = 'player';
      const leaderId = unit.isLeader ? unit.id : unit.squadLeaderId;
      const bonus = unit.isLeader ? 15 : 8;
      this.store.awardCharisma(leaderId, bonus, 'objectives');
      const vRec = this.store.getState().roster.find((r) => r.id === unit.rosterId);
      if (vRec) vRec.objectives += 1;
      this.renderer.spawnPopup(unit.x, unit.y - 0.5, `SHRINE +${bonus} CHA`, '#E0C482', true);
      this.store.addLog(
        `${unit.name} claims the Sacred Shrine (+${bonus} Charisma)!`,
        'charisma'
      );
    }

    b.selectedUnitId = null;
    b.pendingMove = null;
    b.skillArmed = false;
    b.reachableMap = new Map();
    b.attackRangeSet = new Set();
    b.supportRangeSet = new Set();
    b.forecast = null;
  }

  async afterPlayerAction() {
    const state = this.store.getState();
    const b = state.battle;
    if (!b) return;

    if (this.checkBattleOutcome()) return;

    // Auto-End Turn toggle check
    const anyReady = b.units.some((u) => u.alive && u.team === 'player' && !u.acted);
    if (!anyReady && state.settings.autoAdvance) {
      await this.sleep(240);
      await this.endPlayerPhase();
    }
  }

  async endPlayerPhase() {
    const state = this.store.getState();
    const b = state.battle;
    if (!b || b.turnPhase !== 'PLAYER' || this.busy) return;

    this.clearSelection();
    if (this.checkBattleOutcome()) return;

    b.turnPhase = 'ENEMY';
    this.busy = true;
    this.store.notify();

    this.uiHooks.showPhaseBanner(`TURN ${b.turn}`, 'ENEMY PHASE', 'enemy');
    await this.sleep(540);

    // Run snappy Enemy AI turns
    const enemies = b.units.filter((u) => u.alive && u.team === 'enemy');
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      await this.runEnemyAI(enemy);
      if (this.checkBattleOutcome()) {
        this.busy = false;
        return;
      }
    }

    // Advance to next Player Turn
    await this.startNextPlayerTurn();
    this.busy = false;
    this.store.notify();
  }

  async runEnemyAI(enemy) {
    const b = this.store.getState().battle;
    const players = b.units.filter((u) => u.alive && u.team === 'player');
    if (players.length === 0) return;

    const reachable = computeReachableTiles(b, enemy);
    let bestAction = null;
    let bestScore = -Infinity;

    // Evaluate all reachable tile + target combinations
    for (const node of reachable.values()) {
      const eff = getEffectiveStats(b, enemy, node.x, node.y);
      for (const target of players) {
        const d = manhattan(node.x, node.y, target.x, target.y);
        if (d < eff.minRange || d > eff.maxRange) continue;
        const preview = previewCombat(b, enemy, target, node, false);
        let score = preview.damage * 2.2 - preview.counterDamage * 0.9;
        if (preview.defenderAfterHp === 0) score += 38; // prioritize lethal
        if (target.isLeader) score += 6; // pressure Candidate Leaders
        score += eff.terrain.defBonus * 2 + eff.terrain.atkBonus * 2;
        if (eff.terrain.burnDmg > 0) score -= 8;

        if (score > bestScore) {
          bestScore = score;
          bestAction = { type: 'attack', node, preview };
        }
      }
    }

    if (bestAction) {
      await this.executeCombat(bestAction.preview, bestAction.node.path);
      return;
    }

    // Otherwise advance toward nearest player or shrine
    let bestMove = null;
    let bestDistScore = -Infinity;
    for (const node of reachable.values()) {
      if (node.x === enemy.x && node.y === enemy.y) continue;
      let minD = Infinity;
      for (const p of players) {
        const d = manhattan(node.x, node.y, p.x, p.y);
        if (d < minD) minD = d;
      }
      const t = TERRAIN[b.grid[node.y][node.x].terrain];
      const score = -minD * 4 + t.defBonus * 1.5 - t.burnDmg * 3;
      if (score > bestDistScore) {
        bestDistScore = score;
        bestMove = node;
      }
    }

    if (bestMove && bestMove.path.length > 1) {
      await this.renderer.animateMove(enemy, bestMove.path, this.getSpeedMult());
      enemy.x = bestMove.x;
      enemy.y = bestMove.y;
      enemy.renderX = enemy.x;
      enemy.renderY = enemy.y;
      await this.sleep(90);
    }
  }

  async startNextPlayerTurn() {
    const state = this.store.getState();
    const b = state.battle;

    // Stage 2 Defend victory check before incrementing past turnLimit
    if (b.stage.winType === 'rout_or_defend' && b.turn >= b.turnLimit) {
      const shrineHeld = b.units.some(
        (u) =>
          u.alive &&
          u.team === 'player' &&
          b.grid[u.y][u.x].terrain === 'shrine'
      );
      if (shrineHeld) {
        this.store.addLog('Desa Kora held the Central Sacred Shrine through the siege!', 'charisma');
        this.completeStage(true);
        return;
      }
    }

    b.turn += 1;
    b.turnPhase = 'PLAYER';

    // Reset statuses, tick cooldowns, apply Shrine heal, Bima regen, and Ember burn
    for (const u of b.units) {
      if (!u.alive) continue;
      u.acted = false;
      u.statuses.guardDef = 0;
      u.statuses.rallyAtk = 0;
      u.statuses.rallyMov = 0;
      u.statuses.evadeBoost = 0;
      if (u.statuses.slowTurns > 0) u.statuses.slowTurns -= 1;

      if (u.team === 'player') {
        const aura = computeAuraBuffsAt(b, u, u.x, u.y);
        if (u.skillCooldown > 0) {
          u.skillCooldown = Math.max(0, u.skillCooldown - 1 - aura.cdReduction);
        }
        const tile = b.grid[u.y][u.x];
        const terrain = TERRAIN[tile.terrain];
        const totalHeal = terrain.healPerTurn + aura.regen;
        if (totalHeal > 0 && u.hp < u.maxHp) {
          const gained = Math.min(u.maxHp - u.hp, totalHeal);
          u.hp += gained;
          this.renderer.spawnPopup(u.x, u.y, `+${gained} HP`, '#82E8C3');
        }
        if (terrain.id === 'shrine' && u.isLeader) {
          this.store.awardCharisma(u.id, 6, 'objectives');
          this.renderer.spawnPopup(u.x, u.y - 0.45, '+6 Shrine CHA', '#E0C482');
        }
        if (terrain.burnDmg > 0) {
          const dmg = Math.min(u.hp - 1, terrain.burnDmg);
          if (dmg > 0) {
            u.hp -= dmg;
            this.renderer.spawnPopup(u.x, u.y, `BURN -${dmg}`, '#E35D25');
          }
        }
      } else {
        const terrain = TERRAIN[b.grid[u.y][u.x].terrain];
        if (terrain.burnDmg > 0 && u.hp > 1) {
          const dmg = Math.min(u.hp - 1, terrain.burnDmg);
          u.hp -= dmg;
          this.renderer.spawnPopup(u.x, u.y, `BURN -${dmg}`, '#F28C28');
        }
      }
    }

    // Overtime / Escalation Mechanic
    if (b.turn > b.turnLimit) {
      b.isOvertime = true;
      b.overtimeTurns += 1;
      this.igniteOvertimeRing(b);
      sfxEngine.overtime();
      this.renderer.triggerShake(6);
      this.store.addLog(
        `ASHFALL OVERTIME +${b.overtimeTurns}: Caldera ash ignites outer tiles! All fighters gain +3 ATK & +15% CRIT!`,
        'overtime'
      );
      this.uiHooks.showPhaseBanner(
        `OVERTIME +${b.overtimeTurns} · +3 ATK / +15% CRIT`,
        'ASHFALL ESCALATION',
        'overtime'
      );
    } else {
      this.uiHooks.showPhaseBanner(`TURN ${b.turn} / ${b.turnLimit}`, 'PLAYER PHASE', 'player');
    }

    this.store.notify();
  }

  igniteOvertimeRing(battle) {
    // Each overtime turn converts a band of outer plain tiles into Smoldering Ash ('ember')
    const ring = Math.min(2, battle.overtimeTurns - 1);
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const onRing =
          x === ring ||
          x === GRID_COLS - 1 - ring ||
          y === ring ||
          y === GRID_ROWS - 1 - ring;
        if (onRing && battle.grid[y][x].terrain === 'plains') {
          battle.grid[y][x].terrain = 'ember';
        }
      }
    }
  }

  checkBattleOutcome() {
    const state = this.store.getState();
    const b = state.battle;
    if (!b || state.phase !== 'BATTLE') return false;

    const alivePlayers = b.units.filter((u) => u.alive && u.team === 'player');
    const aliveLeaders = alivePlayers.filter((u) => u.isLeader);
    const aliveEnemies = b.units.filter((u) => u.alive && u.team === 'enemy');

    if (alivePlayers.length === 0 || aliveLeaders.length === 0) {
      this.completeStage(false);
      return true;
    }

    // Rout victory (always wins!)
    if (aliveEnemies.length === 0) {
      this.completeStage(true);
      return true;
    }

    // Stage 1 Seize Watch Shrine (9,1) by Candidate Leader
    if (b.stage.winType === 'rout_or_seize') {
      const leaderOnShrine = aliveLeaders.some(
        (l) => b.grid[l.y][l.x].terrain === 'shrine'
      );
      if (leaderOnShrine) {
        this.completeStage(true);
        return true;
      }
    }

    // Stage 3 Boss slain OR Candidate Leader seizes Northern Crown Shrine (5,0)
    if (b.stage.winType === 'boss_or_seize') {
      const bossAlive = aliveEnemies.some((e) => e.isBoss);
      const leaderOnCrown = aliveLeaders.some((l) => l.x === 5 && l.y === 0);
      if (!bossAlive || leaderOnCrown) {
        this.completeStage(true);
        return true;
      }
    }

    return false;
  }

  completeStage(victory) {
    const state = this.store.getState();
    const b = state.battle;
    if (!b) return;

    if (!victory) {
      sfxEngine.defeat();
      state.phase = 'DEFEAT';
      this.store.notify();
      return;
    }

    sfxEngine.victory();

    // Speed bonus Charisma to surviving leaders if cleared within turn limit!
    if (!b.isOvertime) {
      const survivingLeaders = b.units.filter(
        (u) => u.alive && u.team === 'player' && u.isLeader
      );
      for (const l of survivingLeaders) {
        this.store.awardCharisma(l.id, 8, 'objectives');
      }
      this.store.addLog('Swift Victory! Surviving Candidate Leaders earn +8 Charisma.', 'charisma');
    }

    // Let resting injured villagers recover for the next stage
    this.store.recoverRestingVillagers();

    state.stageHistory.push({
      stageId: b.stage.id,
      title: b.stage.title,
      turns: b.turn,
      overtime: b.isOvertime,
      casualties: [...b.stageCasualties]
    });

    if (state.stageIndex >= STAGES.length - 1) {
      state.phase = 'CORONATION';
    } else {
      state.phase = 'STAGE_CLEAR';
    }
    this.store.notify();
  }
}
