// ============================================================================
// Stage Clear Intermission, Defeat Screen & Chieftain Coronation Ending Modal
// ============================================================================

import { CLASSES } from '../data/rosterAndClasses.js';
import { STAGES } from '../data/stages.js';
import { renderPortraitSVG } from './portraits.js';

export class OutcomeModalController {
  constructor(store, onNextStage, onRetryStage, onNewCampaign) {
    this.store = store;
    this.onNextStage = onNextStage;
    this.onRetryStage = onRetryStage;
    this.onNewCampaign = onNewCampaign;

    this.elModal = document.getElementById('outcome-modal');
    this.elEyebrow = document.getElementById('outcome-eyebrow');
    this.elTitle = document.getElementById('outcome-title');
    this.elSubtitle = document.getElementById('outcome-subtitle');
    this.elBody = document.getElementById('outcome-body');
    this.elNote = document.getElementById('outcome-note');
    this.elActions = document.getElementById('outcome-actions');
  }

  hide() {
    this.elModal.classList.add('hidden');
  }

  show() {
    this.elModal.classList.remove('hidden');
  }

  render(state) {
    if (
      state.phase !== 'STAGE_CLEAR' &&
      state.phase !== 'CORONATION' &&
      state.phase !== 'DEFEAT'
    ) {
      this.hide();
      return;
    }

    this.show();
    if (state.phase === 'STAGE_CLEAR') {
      this.renderStageClear(state);
    } else if (state.phase === 'CORONATION') {
      this.renderCoronation(state);
    } else {
      this.renderDefeat(state);
    }
  }

  renderStandingsCards(standings, highlightWinner = false) {
    return `
      <div class="standings-grid">
        ${standings
          .map(
            ({ leader, aura, score }, idx) => `
          <div class="standing-box ${highlightWinner && idx === 0 ? 'winner' : ''}">
            <div class="standing-rank">#${idx + 1} ${idx === 0 ? '· LEADING' : ''}</div>
            <div class="standing-name" style="color:${idx === 0 ? 'var(--cream)' : 'var(--cream-soft)'}">
              ${leader.name}
            </div>
            <div class="standing-score">${score.total} <span style="font-size:11px; color:var(--cream-muted);">CHA</span></div>
            <div class="standing-breakdown">
              Combat ${score.combat} · Rescues ${score.rescues}<br/>
              Shrines ${score.objectives} · Squad ${score.leadership}
            </div>
            <div style="font-size:10.5px; color:${aura.color}; margin-top:5px;">${aura.name}</div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  renderStageClear(state) {
    const b = state.battle;
    const nextStage = STAGES[state.stageIndex + 1];
    const standings = this.store.getCandidateStandings();

    this.elEyebrow.textContent = `STAGE ${b.stage.index + 1} OF ${STAGES.length} CLEARED`;
    this.elTitle.textContent = `Victory — ${b.stage.title}`;
    this.elSubtitle.textContent = `Completed in ${b.turn} turn(s)${
      b.isOvertime ? ' (Ashfall Overtime triggered)' : ' (Swift Victory bonus awarded!)'
    }. Resting villagers recover before the next march.`;

    const casualtyHtml =
      b.stageCasualties.length === 0
        ? '<span style="color:#82E8C3;">Zero casualties! Every deployed villager stood unbroken.</span>'
        : b.stageCasualties
            .map((c) => `${c.name} (${c.severity})`)
            .join(' · ');

    this.elBody.innerHTML = `
      ${this.renderStandingsCards(standings, true)}
      <div class="coronation-hero" style="padding:13px 16px;">
        <div class="coronation-kicker">Stage Report &amp; Next Trial</div>
        <div style="margin-top:6px; font-size:12.5px; color:var(--cream-soft);">
          <strong>Casualties:</strong> ${casualtyHtml}
        </div>
        <div style="margin-top:6px; font-size:12.5px; color:var(--cream-soft);">
          <strong>Up Next — Stage ${nextStage.index + 1}: ${nextStage.title}:</strong> ${nextStage.briefing}
        </div>
      </div>
    `;

    this.elNote.className = 'validation-msg ok';
    this.elNote.textContent = `Deploying ${nextStage.deployCount} villagers (${nextStage.objectiveText}).`;

    this.elActions.innerHTML = '';
    const btnNext = document.createElement('button');
    btnNext.className = 'primary-btn large';
    btnNext.textContent = `Advance to Stage ${nextStage.index + 1}: ${nextStage.title}`;
    btnNext.addEventListener('click', () => this.onNextStage(state.stageIndex + 1));
    this.elActions.appendChild(btnNext);
  }

  renderCoronation(state) {
    const standings = this.store.getCandidateStandings();
    const champion = standings[0];
    const fallenCount = state.roster.filter((v) => v.status === 'FALLEN').length;
    const injuredCount = state.roster.filter((v) => v.status === 'INJURED').length;

    let villageFate = '';
    if (fallenCount === 0 && injuredCount <= 2) {
      villageFate =
        'All sixteen villagers return to the hearthfires alive. Songs of the Unbroken Sixteen echo across the caldera for generations.';
    } else if (fallenCount === 0) {
      villageFate = `Though ${injuredCount} villagers bear scars from the ash, not a single soul of Desa Kora was lost. The village heals together in quiet pride.`;
    } else if (fallenCount <= 2) {
      villageFate = `Desa Kora endures, though ${fallenCount} fallen villager(s) are carved into the shrine basalt. Their sacrifice anchors the new chieftain's oath.`;
    } else {
      villageFate = `Victory came at a steep cost — ${fallenCount} villagers fell to the embers. The ash crown rests heavy as the survivors swear to rebuild from memory.`;
    }

    this.elEyebrow.textContent = 'TRIBUNAL OF ASHES · CHIEFTAIN CORONATION';
    this.elTitle.textContent = `${champion.leader.name} — ${champion.aura.coronationTitle}`;
    this.elSubtitle.textContent = `Desa Kora’s three trials are complete. By popular devotion and battlefield deeds, the village crowns its new Chieftain.`;

    const honorRoll = state.roster
      .map((v) => {
        const clsName = CLASSES[v.classId]?.name || 'Villager';
        const statusCls = v.status.toLowerCase();
        return `
          <div class="honor-item ${statusCls}">
            <div class="honor-name">${v.name}${v.isLeader ? ' ★' : ''}</div>
            <div class="honor-sub">${clsName} · ${v.status}</div>
            <div class="honor-sub">Kills ${v.kills} · Rescues ${v.rescues}</div>
          </div>
        `;
      })
      .join('');

    this.elBody.innerHTML = `
      <div class="coronation-hero">
        <div class="coronation-hero-flex">
          ${renderPortraitSVG(champion.leader, 84)}
          <div>
            <div class="coronation-kicker">The Fate of Desa Kora · ${champion.score.total} Total Charisma</div>
            <h3 class="coronation-winner-name">${champion.leader.name} Ascends</h3>
            <p class="coronation-narrative">${champion.aura.endingSummary}</p>
            <p class="coronation-narrative" style="margin-top:8px; color:var(--gold-bright);">${villageFate}</p>
          </div>
        </div>
      </div>

      <div>
        <div class="panel-header compact">
          <h3 class="panel-title">Final Candidate Standings</h3>
          <span class="mono-tag">4 Candidates</span>
        </div>
        ${this.renderStandingsCards(standings, true)}
      </div>

      <div>
        <div class="panel-header compact">
          <h3 class="panel-title">Honor Roll of the Sixteen Villagers</h3>
          <span class="mono-tag">${16 - fallenCount}/16 Survived · ${fallenCount} Fallen</span>
        </div>
        <div class="honor-roll-grid">${honorRoll}</div>
      </div>
    `;

    this.elNote.className = 'validation-msg ok';
    this.elNote.textContent = 'Thank you for playing Tribunal of Ashes (Fire Emblem Turbo)!';

    this.elActions.innerHTML = '';
    const btnRestart = document.createElement('button');
    btnRestart.className = 'primary-btn large';
    btnRestart.textContent = 'New Campaign · Redraft All 16 Villagers';
    btnRestart.addEventListener('click', () => this.onNewCampaign());
    this.elActions.appendChild(btnRestart);
  }

  renderDefeat(state) {
    const b = state.battle;
    const standings = this.store.getCandidateStandings();

    this.elEyebrow.textContent = `STAGE ${b.stage.index + 1} · DEFEAT`;
    this.elTitle.textContent = 'The Ash Consumes the Line';
    this.elSubtitle.textContent =
      'All Candidate Leaders fell or retreated from the battlefield. Regroup and strike again.';

    this.elBody.innerHTML = `
      ${this.renderStandingsCards(standings, false)}
    `;

    this.elNote.className = 'validation-msg warn';
    this.elNote.textContent = 'Tip: Keep units inside Candidate Leader auras (+ATK, +DEF, +MOV, -CD) and claim High Ground.';

    this.elActions.innerHTML = '';
    const btnRetry = document.createElement('button');
    btnRetry.className = 'primary-btn large';
    btnRetry.textContent = `Retry Stage ${b.stage.index + 1}: ${b.stage.title}`;
    btnRetry.addEventListener('click', () => this.onRetryStage(state.stageIndex));

    const btnReset = document.createElement('button');
    btnReset.className = 'ctrl-btn';
    btnReset.textContent = 'Redraft Campaign';
    btnReset.addEventListener('click', () => this.onNewCampaign());

    this.elActions.appendChild(btnReset);
    this.elActions.appendChild(btnRetry);
  }
}
