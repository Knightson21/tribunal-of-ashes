// ============================================================================
// Centralized State Store for Tribunal of Ashes
// Manages: Roster & Class Assignments, Candidate Charisma, Stage Progression,
//          Grid State, Turn Counter, and Turbo Settings.
// ============================================================================

import {
  CANDIDATE_AURAS,
  CLASS_LIST,
  CLASSES,
  REQUIRED_PER_CLASS,
  createInitialRoster,
  validateClassAssignments
} from '../data/rosterAndClasses.js';
import { STAGES, parseStageGrid, ENEMY_TEMPLATES } from '../data/stages.js';

function createInitialCharisma() {
  const map = {};
  for (const leaderId of Object.keys(CANDIDATE_AURAS)) {
    map[leaderId] = {
      total: 0,
      combat: 0,
      rescues: 0,
      objectives: 0,
      leadership: 0
    };
  }
  return map;
}

const SAVE_KEY = 'tribunal_of_ashes_save_v1';

class GameStateStore {
  constructor() {
    this.listeners = new Set();
    if (!this.loadFromStorage()) {
      this.resetCampaign(false);
    }
  }

  resetCampaign(clearSaved = true) {
    if (clearSaved) this.clearStorage();
    this.state = {
      phase: 'DRAFT', // 'DRAFT' | 'BATTLE' | 'STAGE_CLEAR' | 'CORONATION' | 'DEFEAT'
      campaignStarted: false,
      stageIndex: 0,
      roster: createInitialRoster(),
      charisma: createInitialCharisma(),
      stageHistory: [],
      settings: {
        speed: 1, // 1 or 2
        autoAdvance: true,
        showAuras: true,
        sfxEnabled: true
      },
      battle: null
    };
    this.notify();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.saveToStorage();
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  saveToStorage() {
    try {
      if (!this.state) return;
      const b = this.state.battle;
      const serializable = {
        version: 1,
        phase: this.state.phase,
        campaignStarted: this.state.campaignStarted,
        stageIndex: this.state.stageIndex,
        roster: this.state.roster,
        charisma: this.state.charisma,
        stageHistory: this.state.stageHistory,
        settings: this.state.settings,
        battle: b
          ? {
              stageIndex: b.stage.index,
              grid: b.grid,
              units: b.units.map((u) => ({
                ...u,
                renderX: u.x,
                renderY: u.y
              })),
              turn: b.turn,
              turnLimit: b.turnLimit,
              isOvertime: b.isOvertime,
              overtimeTurns: b.overtimeTurns,
              turnPhase: b.turnPhase === 'ENEMY' ? 'PLAYER' : b.turnPhase,
              stageCasualties: b.stageCasualties,
              stageCharismaStart: b.stageCharismaStart,
              combatLog: b.combatLog
            }
          : null
      };
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  loadFromStorage() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.roster) || data.roster.length !== 16) {
        return false;
      }

      let hydratedBattle = null;
      if (data.battle && STAGES[data.battle.stageIndex]) {
        hydratedBattle = {
          stage: STAGES[data.battle.stageIndex],
          grid: data.battle.grid,
          units: data.battle.units.map((u) => ({
            ...u,
            renderX: u.x,
            renderY: u.y
          })),
          turn: data.battle.turn || 1,
          turnLimit: data.battle.turnLimit || STAGES[data.battle.stageIndex].turnLimit,
          isOvertime: Boolean(data.battle.isOvertime),
          overtimeTurns: data.battle.overtimeTurns || 0,
          turnPhase: 'PLAYER',
          selectedUnitId: null,
          pendingMove: null,
          skillArmed: false,
          hoveredTile: null,
          reachableMap: new Map(),
          attackRangeSet: new Set(),
          supportRangeSet: new Set(),
          forecast: null,
          stageCasualties: data.battle.stageCasualties || [],
          stageCharismaStart: data.battle.stageCharismaStart || {},
          combatLog: data.battle.combatLog || []
        };
      }

      this.state = {
        phase: data.phase || 'DRAFT',
        campaignStarted: Boolean(data.campaignStarted),
        stageIndex: data.stageIndex || 0,
        roster: data.roster,
        charisma: data.charisma || createInitialCharisma(),
        stageHistory: data.stageHistory || [],
        settings: data.settings || { speed: 1, autoAdvance: true, showAuras: true },
        battle: hydratedBattle
      };
      return true;
    } catch {
      return false;
    }
  }

  clearStorage() {
    try {
      window.localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  getState() {
    return this.state;
  }

  // ---- Draft & Roster Mutations ----

  setVillagerClass(villagerId, classId) {
    const v = this.state.roster.find((r) => r.id === villagerId);
    if (!v) return;
    v.classId = classId;
    this.notify();
  }

  setVillagerSquad(villagerId, squadLeaderId) {
    const v = this.state.roster.find((r) => r.id === villagerId);
    if (!v || v.isLeader) return;
    v.squadLeaderId = squadLeaderId;
    this.notify();
  }

  autoAssignClasses(shuffle = false) {
    // Guarantees every one of the 8 core classes has exactly 2 villagers (16 total).
    if (!shuffle) {
      // Assign each villager their preferred class (which already totals 2 per class!)
      const counts = Object.fromEntries(CLASS_LIST.map((c) => [c.id, 0]));
      for (const v of this.state.roster) {
        if (v.preferredClass && counts[v.preferredClass] < REQUIRED_PER_CLASS) {
          v.classId = v.preferredClass;
          counts[v.preferredClass]++;
        } else {
          v.classId = '';
        }
      }
      // Fill any remainder
      for (const v of this.state.roster) {
        if (!v.classId) {
          const open = CLASS_LIST.find((c) => counts[c.id] < REQUIRED_PER_CLASS);
          if (open) {
            v.classId = open.id;
            counts[open.id]++;
          }
        }
      }
    } else {
      // Build exact pool of 16 class slots (2 of each) and Fisher-Yates shuffle
      const pool = [];
      for (const cls of CLASS_LIST) {
        for (let i = 0; i < REQUIRED_PER_CLASS; i++) {
          pool.push(cls.id);
        }
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      this.state.roster.forEach((v, idx) => {
        v.classId = pool[idx];
      });
    }
    this.notify();
  }

  getDraftValidation() {
    return validateClassAssignments(this.state.roster);
  }

  // ---- Charisma & Standings ----

  awardCharisma(leaderId, amount, category = 'combat') {
    const entry = this.state.charisma[leaderId];
    if (!entry || amount <= 0) return;
    entry.total += amount;
    if (entry[category] !== undefined) {
      entry[category] += amount;
    }
  }

  getCandidateStandings() {
    const leaders = this.state.roster.filter((v) => v.isLeader);
    return leaders
      .map((leader) => ({
        leader,
        aura: CANDIDATE_AURAS[leader.id],
        score: this.state.charisma[leader.id]
      }))
      .sort((a, b) => {
        if (b.score.total !== a.score.total) return b.score.total - a.score.total;
        return a.leader.leaderIndex - b.leader.leaderIndex;
      });
  }

  // ---- Stage Initialization ----

  startStage(stageIndex) {
    const stage = STAGES[stageIndex];
    if (!stage) return;

    this.state.stageIndex = stageIndex;
    this.state.campaignStarted = true;
    this.state.phase = 'BATTLE';

    // Select deployed villagers:
    // Always prioritize surviving Candidate Leaders first, then READY villagers
    // trying to maximize class diversity, then INJURED villagers (with 75% HP) if needed.
    const leaders = this.state.roster.filter((v) => v.isLeader && v.status !== 'FALLEN');
    const readyRegulars = this.state.roster.filter((v) => !v.isLeader && v.status === 'READY');
    const injuredRegulars = this.state.roster.filter((v) => !v.isLeader && v.status === 'INJURED');

    const chosen = [...leaders];
    const coveredClasses = new Set(chosen.map((v) => v.classId));

    // Pass 1: pick READY villagers that cover classes not yet deployed
    for (const v of readyRegulars) {
      if (chosen.length >= stage.deployCount) break;
      if (!coveredClasses.has(v.classId)) {
        chosen.push(v);
        coveredClasses.add(v.classId);
      }
    }
    // Pass 2: fill remaining slots with READY villagers balanced across squads
    for (const v of readyRegulars) {
      if (chosen.length >= stage.deployCount) break;
      if (!chosen.includes(v)) chosen.push(v);
    }
    // Pass 3: if roster took heavy injuries, pull injured regulars at reduced HP
    for (const v of injuredRegulars) {
      if (chosen.length >= stage.deployCount) break;
      if (!chosen.includes(v)) chosen.push(v);
    }

    const playerUnits = chosen.map((v, idx) => {
      const cls = CLASSES[v.classId] || CLASSES.vanguard;
      const spawn = stage.playerSpawns[idx % stage.playerSpawns.length];
      const maxHp = cls.stats.hp + (v.bonus?.hp || 0);
      const startHp = v.status === 'INJURED' ? Math.max(10, Math.round(maxHp * 0.72)) : maxHp;
      v.battlesFought += 1;

      return {
        id: v.id,
        rosterId: v.id,
        team: 'player',
        name: v.name,
        epithet: v.epithet,
        isLeader: v.isLeader,
        leaderIndex: v.leaderIndex || null,
        squadLeaderId: v.squadLeaderId,
        classId: cls.id,
        className: cls.name,
        glyph: cls.glyph,
        weaponType: cls.weaponType,
        supportType: cls.supportType,
        x: spawn.x,
        y: spawn.y,
        renderX: spawn.x,
        renderY: spawn.y,
        hp: startHp,
        maxHp,
        atk: cls.stats.atk + (v.bonus?.atk || 0),
        def: cls.stats.def + (v.bonus?.def || 0),
        mov: cls.stats.mov,
        minRange: cls.stats.minRange,
        maxRange: cls.stats.maxRange,
        crit: cls.stats.crit + (v.bonus?.crit || 0),
        skill: cls.skill,
        skillCooldown: 0,
        acted: false,
        alive: true,
        wasInjuredStart: v.status === 'INJURED',
        statuses: {
          guardDef: 0,
          rallyAtk: 0,
          rallyMov: 0,
          slowTurns: 0,
          evadeBoost: 0
        }
      };
    });

    const enemyUnits = stage.enemies.map((spec, idx) => {
      const tmpl = ENEMY_TEMPLATES[spec.template];
      return {
        id: `enemy_${stage.index}_${idx}`,
        team: 'enemy',
        name: tmpl.name,
        epithet: tmpl.isBoss ? 'Enemy Commander' : 'Caldera Force',
        isLeader: false,
        isBoss: Boolean(tmpl.isBoss),
        classId: tmpl.templateId,
        className: tmpl.className,
        glyph: tmpl.glyph,
        weaponType: tmpl.weaponType,
        supportType: null,
        x: spec.x,
        y: spec.y,
        renderX: spec.x,
        renderY: spec.y,
        hp: tmpl.stats.hp,
        maxHp: tmpl.stats.hp,
        atk: tmpl.stats.atk,
        def: tmpl.stats.def,
        mov: tmpl.stats.mov,
        minRange: tmpl.stats.minRange,
        maxRange: tmpl.stats.maxRange,
        crit: tmpl.stats.crit,
        skill: null,
        skillCooldown: 0,
        acted: false,
        alive: true,
        statuses: {
          guardDef: 0,
          rallyAtk: 0,
          rallyMov: 0,
          slowTurns: 0,
          evadeBoost: 0
        }
      };
    });

    const grid = parseStageGrid(stage.mapRows);

    this.state.battle = {
      stage,
      grid,
      units: [...playerUnits, ...enemyUnits],
      turn: 1,
      turnLimit: stage.turnLimit,
      isOvertime: false,
      overtimeTurns: 0,
      turnPhase: 'PLAYER', // 'PLAYER' | 'ENEMY' | 'ANIMATING'
      selectedUnitId: null,
      pendingMove: null, // { unitId, originX, originY, destX, destY, path }
      skillArmed: false,
      hoveredTile: null,
      reachableMap: new Map(), // key "x,y" -> { x, y, cost, path }
      attackRangeSet: new Set(), // key "x,y"
      supportRangeSet: new Set(), // key "x,y"
      forecast: null,
      stageCasualties: [],
      stageCharismaStart: Object.fromEntries(
        Object.entries(this.state.charisma).map(([k, v]) => [k, v.total])
      ),
      combatLog: [
        {
          kind: 'charisma',
          text: `Stage ${stage.index + 1}: ${stage.title} begins. ${stage.objectiveText}.`
        }
      ]
    };

    this.notify();
  }

  addLog(text, kind = 'player') {
    const b = this.state.battle;
    if (!b) return;
    b.combatLog.unshift({ kind, text, turn: b.turn });
    if (b.combatLog.length > 32) b.combatLog.length = 32;
  }

  toggleSpeed() {
    this.state.settings.speed = this.state.settings.speed === 1 ? 2 : 1;
    this.notify();
  }

  toggleAutoAdvance() {
    this.state.settings.autoAdvance = !this.state.settings.autoAdvance;
    this.notify();
  }

  toggleShowAuras() {
    this.state.settings.showAuras = !this.state.settings.showAuras;
    this.notify();
  }

  toggleSfx() {
    this.state.settings.sfxEnabled = this.state.settings.sfxEnabled === false;
    this.notify();
  }

  recoverRestingVillagers() {
    // Villagers who were INJURED and sat out a stage recover to READY!
    const deployedIds = new Set(
      (this.state.battle?.units || []).filter((u) => u.team === 'player').map((u) => u.rosterId)
    );
    for (const v of this.state.roster) {
      if (v.status === 'INJURED' && !deployedIds.has(v.id)) {
        v.status = 'READY';
      }
    }
  }
}

export const gameStore = new GameStateStore();
