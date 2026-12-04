// ============================================================================
// Battle HUD Controller — Top Bar, Candidate Standings, Unit/Terrain Inspector,
// Tactical Combat Forecast, Floating Action Bar, and Phase Banners
// ============================================================================

import { CANDIDATE_AURAS } from '../data/rosterAndClasses.js';
import { STAGES, TERRAIN } from '../data/stages.js';
import { computeAuraBuffsAt, getEffectiveStats, getUnitAt } from '../engine/tacticalEngine.js';
import { sfxEngine } from '../engine/sfxEngine.js';
import { renderPortraitSVG } from './portraits.js';

export class HudController {
  constructor(store, engine) {
    this.store = store;
    this.engine = engine;
    this.bannerTimer = null;

    // Top bar elements
    this.elStageBadge = document.getElementById('stage-badge');
    this.elStageName = document.getElementById('stage-name');
    this.elObjective = document.getElementById('stage-objective');
    this.elTurnTracker = document.getElementById('turn-tracker');
    this.elTurnCount = document.getElementById('turn-count');
    this.elOvertimeBadge = document.getElementById('overtime-badge');
    this.elPhaseIndicator = document.getElementById('phase-indicator');

    this.btnSpeed = document.getElementById('btn-speed');
    this.btnAutoAdvance = document.getElementById('btn-auto-advance');
    this.btnAuras = document.getElementById('btn-auras');
    this.btnSfx = document.getElementById('btn-sfx');
    this.btnOpenDraft = document.getElementById('btn-open-draft');
    this.btnEndTurn = document.getElementById('btn-end-turn');

    // Left rail
    this.elCandidateList = document.getElementById('candidate-list');
    this.elTileCoords = document.getElementById('tile-coords');
    this.elTerrainInspector = document.getElementById('terrain-inspector');

    // Right rail
    this.elRosterAlive = document.getElementById('roster-alive-count');
    this.elUnitInspector = document.getElementById('unit-inspector');
    this.elForecastTag = document.getElementById('forecast-tag');
    this.elCombatForecast = document.getElementById('combat-forecast');
    this.elCasualtyTag = document.getElementById('stage-casualty-tag');
    this.elCombatLog = document.getElementById('combat-log');

    // Floating action bar & phase banner
    this.elActionBar = document.getElementById('unit-action-bar');
    this.btnActionSkill = document.getElementById('btn-action-skill');
    this.elActionSkillLabel = document.getElementById('action-skill-label');
    this.btnActionWait = document.getElementById('btn-action-wait');
    this.btnActionUndo = document.getElementById('btn-action-undo');

    this.elBanner = document.getElementById('phase-banner');
    this.elBannerSub = document.getElementById('phase-banner-sub');
    this.elBannerTitle = document.getElementById('phase-banner-title');

    this.bindEvents();
  }

  bindEvents() {
    this.btnSpeed.addEventListener('click', () => this.store.toggleSpeed());
    this.btnAutoAdvance.addEventListener('click', () => this.store.toggleAutoAdvance());
    this.btnAuras.addEventListener('click', () => this.store.toggleShowAuras());
    if (this.btnSfx) {
      this.btnSfx.addEventListener('click', () => this.store.toggleSfx());
    }
    this.btnOpenDraft.addEventListener('click', () => {
      const state = this.store.getState();
      if (state.phase === 'BATTLE') {
        state.phase = 'DRAFT';
        this.store.notify();
      }
    });
    this.btnEndTurn.addEventListener('click', () => this.engine.endPlayerPhase());

    this.btnActionSkill.addEventListener('click', () => this.engine.toggleSkillArmed());
    this.btnActionWait.addEventListener('click', () => this.engine.waitSelectedUnit());
    this.btnActionUndo.addEventListener('click', () => this.engine.clearSelection());

    this.elCandidateList.addEventListener('click', (ev) => {
      const card = ev.target.closest('.candidate-card');
      if (!card) return;
      const leaderId = card.dataset.leaderId;
      if (leaderId) this.engine.selectUnit(leaderId);
    });
  }

  showPhaseBanner(subText, titleText, variant = 'player') {
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.elBannerSub.textContent = subText;
    this.elBannerTitle.textContent = titleText;
    this.elBanner.className = `phase-banner ${variant}`;
    const duration = this.store.getState().settings.speed === 2 ? 620 : 920;
    this.bannerTimer = setTimeout(() => {
      this.elBanner.classList.add('hidden');
    }, duration);
  }

  render(state) {
    const b = state.battle;

    // Turbo control toggles
    const sfxOn = state.settings.sfxEnabled !== false;
    sfxEngine.setEnabled(sfxOn);
    this.btnSpeed.textContent = `${state.settings.speed}x`;
    this.btnSpeed.classList.toggle('active', state.settings.speed === 2);
    this.btnAutoAdvance.classList.toggle('active', state.settings.autoAdvance);
    this.btnAuras.classList.toggle('active', state.settings.showAuras);
    if (this.btnSfx) {
      this.btnSfx.classList.toggle('active', sfxOn);
      this.btnSfx.textContent = sfxOn ? 'SFX' : 'Muted';
    }

    // Roster health & live turn readiness summary
    const healthy = state.roster.filter((v) => v.status === 'READY').length;
    const injured = state.roster.filter((v) => v.status === 'INJURED').length;
    const fallen = state.roster.filter((v) => v.status === 'FALLEN').length;
    if (b) {
      const deployed = b.units.filter((u) => u.alive && u.team === 'player');
      const readyNow = deployed.filter((u) => !u.acted).length;
      this.elRosterAlive.textContent = `${readyNow}/${deployed.length} Ready · ${16 - fallen}/16 Alive`;
    } else {
      this.elRosterAlive.textContent = `${healthy} Ready · ${16 - fallen}/16 Alive`;
    }
    this.elCasualtyTag.textContent =
      fallen > 0 ? `${injured} Inj · ${fallen} Fallen` : `${injured} Injured`;

    // Candidate Leaders Standings (always visible!)
    this.renderCandidateStandings(state);

    if (!b) return;

    // Top bar stage & turn
    this.elStageBadge.textContent = `STAGE ${b.stage.index + 1}/${STAGES.length}`;
    this.elStageName.textContent = b.stage.title;
    this.elObjective.textContent = b.stage.objectiveText;
    this.elTurnCount.textContent = `${b.turn} / ${b.turnLimit}`;
    this.elTurnTracker.classList.toggle('overtime', b.isOvertime);
    this.elOvertimeBadge.classList.toggle('hidden', !b.isOvertime);
    if (b.isOvertime) {
      this.elOvertimeBadge.textContent = `OVERTIME +${b.overtimeTurns}`;
    }

    const isPlayer = b.turnPhase === 'PLAYER';
    this.elPhaseIndicator.textContent = isPlayer ? 'PLAYER PHASE' : 'ENEMY PHASE';
    this.elPhaseIndicator.className = `phase-indicator ${isPlayer ? 'player' : 'enemy'}`;
    this.btnEndTurn.disabled = !isPlayer || this.engine.busy;

    this.renderTerrainInspector(b);
    this.renderUnitInspector(b);
    this.renderForecast(b);
    this.renderActionBar(b);
    this.renderCombatLog(b);
  }

  renderCandidateStandings(state) {
    const standings = this.store.getCandidateStandings();
    const maxScore = Math.max(25, ...standings.map((s) => s.score.total));
    const b = state.battle;

    this.elCandidateList.innerHTML = standings
      .map(({ leader, aura, score }, rankIdx) => {
        const unit = b ? b.units.find((u) => u.id === leader.id) : null;
        const hpStr = unit
          ? unit.alive
            ? `HP ${unit.hp}/${unit.maxHp}`
            : 'RETREATED'
          : leader.status;
        const pct = Math.min(100, Math.round((score.total / maxScore) * 100));
        const isLeading = rankIdx === 0 && score.total > 0;
        const isDown = unit && !unit.alive;

        const portraitHtml = renderPortraitSVG(unit || leader, 36);

        return `
          <div class="candidate-card ${isLeading ? 'leading' : ''} ${
          isDown ? 'injured' : ''
        }" data-leader-id="${leader.id}">
            <div class="candidate-row-flex">
              ${portraitHtml}
              <div class="candidate-body-col">
                <div class="candidate-top">
                  <div class="candidate-identity">
                    <span class="candidate-name">${leader.name}${
          isLeading ? '<span class="candidate-rank-crown">★</span>' : ''
        }</span>
                  </div>
                  <span class="charisma-score">${score.total} CHA</span>
                </div>
                <div class="candidate-meta">
                  <span>${unit ? unit.className : leader.classId || 'Unassigned'}</span>
                  <span>${hpStr}</span>
                </div>
              </div>
            </div>
            <div class="candidate-aura-line">
              <strong>${aura.name}:</strong> ${aura.short}
            </div>
            <div class="charisma-bar-track">
              <div class="charisma-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  renderTerrainInspector(battle) {
    const h = battle.hoveredTile;
    if (!h) {
      this.elTileCoords.textContent = '—';
      this.elTerrainInspector.innerHTML =
        '<div class="empty-hint">Hover any tile to inspect terrain cover, elevation, and active Candidate Leader auras.</div>';
      return;
    }

    const tile = battle.grid[h.y][h.x];
    const terrain = TERRAIN[tile.terrain];
    this.elTileCoords.textContent = `(${h.x}, ${h.y})`;

    // Preview which Candidate Leader auras reach this tile
    const dummyPlayer = { team: 'player', isLeader: true };
    const auraPreview = computeAuraBuffsAt(battle, dummyPlayer, h.x, h.y);

    const tags = [];
    if (terrain.defBonus) tags.push(`<span class="mini-pill emerald">+${terrain.defBonus} DEF</span>`);
    if (terrain.atkBonus) tags.push(`<span class="mini-pill gold">+${terrain.atkBonus} ATK</span>`);
    if (terrain.avoBonus) tags.push(`<span class="mini-pill emerald">+${terrain.avoBonus}% AVO</span>`);
    if (terrain.rangeBonus) tags.push(`<span class="mini-pill gold">+1 Ranged Range</span>`);
    if (terrain.healPerTurn) tags.push(`<span class="mini-pill gold">+${terrain.healPerTurn} HP/turn</span>`);
    if (terrain.burnDmg) tags.push(`<span class="mini-pill orange">-${terrain.burnDmg} Burn</span>`);
    for (const a of auraPreview.activeAuras) {
      tags.push(`<span class="mini-pill gold">Aura: ${a.auraName}</span>`);
    }

    this.elTerrainInspector.innerHTML = `
      <div class="terrain-name-row">
        <span class="terrain-title">${terrain.name}</span>
        <span class="terrain-cost">${terrain.passable ? `MOV ${terrain.moveCost}` : 'IMPASSABLE'}</span>
      </div>
      <div style="font-size:11.5px; color:var(--cream-soft);">${terrain.desc}</div>
      ${tags.length ? `<div class="terrain-tags">${tags.join('')}</div>` : ''}
    `;
  }

  renderUnitInspector(battle) {
    let unit = battle.selectedUnitId
      ? battle.units.find((u) => u.id === battle.selectedUnitId && u.alive)
      : null;

    // If nothing selected, show hovered unit
    if (!unit && battle.hoveredTile) {
      unit = getUnitAt(battle, battle.hoveredTile.x, battle.hoveredTile.y);
    }

    if (!unit) {
      this.elUnitInspector.innerHTML =
        '<div class="empty-hint">Click any villager to move &amp; act, or click an enemy to inspect their threat range.</div>';
      return;
    }

    const eff = getEffectiveStats(battle, unit, unit.x, unit.y);
    const hpPct = Math.round((unit.hp / unit.maxHp) * 100);
    const cardType = unit.team === 'enemy' ? 'enemy' : unit.isLeader ? 'leader' : 'ally';

    const auraBadges = eff.aura.activeAuras
      .map((a) => `<span class="mini-pill gold">${a.auraName}</span>`)
      .join('');
    const bondBadge = eff.aura.squadBond
      ? `<span class="mini-pill emerald">Squad Bond (+1/+1)</span>`
      : '';
    const overtimeBadge = battle.isOvertime
      ? `<span class="mini-pill orange">Overtime (+3 ATK/+15% CRIT)</span>`
      : '';

    const skillBlock = unit.skill
      ? `
        <div class="skill-box">
          <div class="skill-box-head">
            <span class="skill-name">${unit.skill.name}</span>
            <span class="skill-cd">${
              unit.skillCooldown === 0 ? 'READY' : `CD: ${unit.skillCooldown}t`
            }</span>
          </div>
          <div class="skill-desc">${unit.skill.desc}</div>
        </div>
      `
      : '';

    const leaderAuraInfo =
      unit.isLeader && CANDIDATE_AURAS[unit.id]
        ? `<div style="margin-top:6px; font-size:11px; color:var(--gold-bright);">Passive Aura: <strong>${CANDIDATE_AURAS[unit.id].name}</strong> (${CANDIDATE_AURAS[unit.id].short})</div>`
        : '';

    this.elUnitInspector.innerHTML = `
      <div class="unit-card ${cardType}">
        <div class="unit-header-row">
          <div class="unit-header-identity">
            ${renderPortraitSVG(unit, 46)}
            <div style="min-width:0;">
              <div class="unit-name">${unit.name}</div>
              <div class="unit-role">${unit.className} · ${
      unit.weaponType === 'magic' ? 'Magic' : 'Physical'
    } · Rng ${eff.minRange}${eff.maxRange > eff.minRange ? `–${eff.maxRange}` : ''}</div>
            </div>
          </div>
          <span class="mini-pill ${unit.acted ? '' : 'emerald'}">${
      unit.team === 'enemy' ? (unit.isBoss ? 'BOSS' : 'FOE') : unit.acted ? 'ACTED' : 'READY'
    }</span>
        </div>

        <div class="unit-hp-bar">
          <div class="hp-label-row">
            <span>HP</span>
            <span>${unit.hp} / ${unit.maxHp}</span>
          </div>
          <div class="hp-track">
            <div class="hp-fill ${unit.team === 'player' ? 'ally' : 'enemy'}" style="width:${hpPct}%"></div>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-box">
            <span class="stat-label">ATK</span>
            <span class="stat-val ${eff.atk > unit.atk ? 'buffed' : ''}">${eff.atk}</span>
          </div>
          <div class="stat-box">
            <span class="stat-label">DEF</span>
            <span class="stat-val ${eff.def > unit.def ? 'buffed' : ''}">${eff.def}</span>
          </div>
          <div class="stat-box">
            <span class="stat-label">MOV</span>
            <span class="stat-val ${eff.mov > unit.mov ? 'buffed' : ''}">${eff.mov}</span>
          </div>
          <div class="stat-box">
            <span class="stat-label">CRIT</span>
            <span class="stat-val ${eff.crit > unit.crit ? 'buffed' : ''}">${eff.crit}%</span>
          </div>
        </div>

        ${leaderAuraInfo}
        ${
          auraBadges || bondBadge || overtimeBadge
            ? `<div class="terrain-tags">${auraBadges}${bondBadge}${overtimeBadge}</div>`
            : ''
        }
        ${skillBlock}
      </div>
    `;
  }

  renderForecast(battle) {
    const f = battle.forecast;
    if (!f) {
      this.elForecastTag.textContent = 'STANDBY';
      this.elCombatForecast.innerHTML =
        '<div class="empty-hint">Select a ready villager and hover an enemy in orange range (or an ally for Mender/Tactician) to preview combat, auras, and Charisma.</div>';
      return;
    }

    if (f.kind === 'support') {
      this.elForecastTag.textContent = f.skillName.toUpperCase();
      let details = '';
      if (f.supportType === 'heal') {
        details = `
          <div class="forecast-metrics">
            <div class="forecast-metric"><span>HEAL</span><strong class="emerald">+${f.healAmount}</strong></div>
            <div class="forecast-metric"><span>TARGET HP</span><strong>${f.target.hp}→${f.targetAfterHp}</strong></div>
            <div class="forecast-metric"><span>CHARISMA</span><strong class="gold">+${f.charismaGain}</strong></div>
          </div>
        `;
      } else if (f.supportType === 'rally') {
        details = `
          <div class="forecast-metrics">
            <div class="forecast-metric"><span>ALLIES</span><strong class="gold">${f.affectedCount}</strong></div>
            <div class="forecast-metric"><span>BUFF</span><strong class="emerald">+${f.atkBonus} ATK${f.movBonus ? '/+1M' : ''}</strong></div>
            <div class="forecast-metric"><span>CHARISMA</span><strong class="gold">+${f.charismaGain}</strong></div>
          </div>
        `;
      } else {
        details = `
          <div class="forecast-metrics">
            <div class="forecast-metric"><span>SHIELDED</span><strong class="gold">${f.affectedCount}</strong></div>
            <div class="forecast-metric"><span>DEF BUFF</span><strong class="emerald">+${f.guardDef} DEF</strong></div>
            <div class="forecast-metric"><span>CHARISMA</span><strong class="gold">+${f.charismaGain}</strong></div>
          </div>
        `;
      }

      this.elCombatForecast.innerHTML = `
        <div class="forecast-card">
          <div class="forecast-versus">
            <div class="forecast-side forecast-side-flex">${renderPortraitSVG(f.actor, 28)}<div class="forecast-unit-name">${f.actor.name}</div></div>
            <div class="forecast-vs-badge">${f.skillName}</div>
            <div class="forecast-side right forecast-side-flex right">${renderPortraitSVG(f.target, 28)}<div class="forecast-unit-name">${f.target.name}</div></div>
          </div>
          ${details}
        </div>
      `;
      return;
    }

    // Combat Forecast
    this.elForecastTag.textContent = f.skillActive ? f.skillName.toUpperCase() : 'STRIKE';
    const extras = [];
    if (f.knockbackInfo) {
      extras.push(
        f.knockbackInfo.blocked
          ? `<span class="mini-pill orange">Crash +4 DMG</span>`
          : `<span class="mini-pill gold">Knockback 1</span>`
      );
    }
    if (f.splashTargets.length > 0) {
      extras.push(
        `<span class="mini-pill orange">Splash ×${f.splashTargets.length}</span>`
      );
    }
    if (f.charismaGain > 0) {
      extras.push(`<span class="mini-pill gold">+${f.charismaGain} Charisma</span>`);
    }
    for (const a of f.aEff.aura.activeAuras) {
      extras.push(`<span class="mini-pill emerald">${a.auraName}</span>`);
    }

    this.elCombatForecast.innerHTML = `
      <div class="forecast-card">
        <div class="forecast-versus">
          <div class="forecast-side forecast-side-flex">
            ${renderPortraitSVG(f.attacker, 30)}
            <div style="min-width:0;">
              <div class="forecast-unit-name">${f.attacker.name}</div>
              <div class="forecast-hp-proj">HP ${f.attacker.hp} → <span class="${
      f.attackerAfterHp === 0 ? 'lethal' : ''
    }">${f.attackerAfterHp}</span></div>
            </div>
          </div>
          <div class="forecast-vs-badge">VS</div>
          <div class="forecast-side right forecast-side-flex right">
            ${renderPortraitSVG(f.defender, 30)}
            <div style="min-width:0;">
              <div class="forecast-unit-name">${f.defender.name}</div>
              <div class="forecast-hp-proj">HP ${f.defender.hp} → <span class="${
      f.defenderAfterHp === 0 ? 'lethal' : ''
    }">${f.defenderAfterHp === 0 ? 'KO!' : f.defenderAfterHp}</span></div>
            </div>
          </div>
        </div>

        <div class="forecast-metrics">
          <div class="forecast-metric">
            <span>DMG</span>
            <strong class="orange">${f.totalPrimaryDmg}</strong>
          </div>
          <div class="forecast-metric">
            <span>HIT / CRIT</span>
            <strong class="gold">${f.hitChance}% / ${f.critChance}%</strong>
          </div>
          <div class="forecast-metric">
            <span>COUNTER</span>
            <strong>${f.canCounter ? `-${f.counterDamage}` : 'NONE'}</strong>
          </div>
        </div>

        ${extras.length ? `<div class="terrain-tags">${extras.join('')}</div>` : ''}
      </div>
    `;
  }

  renderActionBar(battle) {
    const sel = battle.selectedUnitId
      ? battle.units.find((u) => u.id === battle.selectedUnitId && u.alive)
      : null;

    const show =
      battle.turnPhase === 'PLAYER' &&
      !this.engine.busy &&
      sel &&
      sel.team === 'player' &&
      !sel.acted;

    this.elActionBar.classList.toggle('hidden', !show);
    if (!show) return;

    const canSkill = Boolean(sel.skill && sel.skillCooldown === 0);
    this.btnActionSkill.disabled = !canSkill;
    this.btnActionSkill.classList.toggle('armed', battle.skillArmed);
    this.elActionSkillLabel.textContent = sel.skill
      ? canSkill
        ? sel.skill.name
        : `${sel.skill.name} (${sel.skillCooldown}t)`
      : 'No Skill';

    this.btnActionUndo.querySelector('span:last-child').textContent = battle.pendingMove
      ? 'Undo Move'
      : 'Deselect';
  }

  renderCombatLog(battle) {
    this.elCombatLog.innerHTML = battle.combatLog
      .slice(0, 14)
      .map(
        (entry) =>
          `<div class="log-entry ${entry.kind}">${
            entry.turn ? `<strong style="color:var(--cream-muted); margin-right:4px;">T${entry.turn}</strong>` : ''
          }${entry.text}</div>`
      )
      .join('');
  }
}
