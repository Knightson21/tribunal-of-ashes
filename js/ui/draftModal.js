// ============================================================================
// Pre-Battle Drafting & Mandatory Class Assignment Modal
// Enforces: Free choice across 16 villagers, EVERY one of 8 classes filled (2 each)
// ============================================================================

import {
  CANDIDATE_AURAS,
  CLASS_LIST,
  CLASSES,
  REQUIRED_PER_CLASS
} from '../data/rosterAndClasses.js';
import { STAGES } from '../data/stages.js';
import { renderPortraitSVG } from './portraits.js';

export class DraftModalController {
  constructor(store, onStartBattle) {
    this.store = store;
    this.onStartBattle = onStartBattle;

    this.elModal = document.getElementById('draft-modal');
    this.elQuotaGrid = document.getElementById('class-quota-grid');
    this.elQuotaStatus = document.getElementById('quota-status-pill');
    this.elSquadsGrid = document.getElementById('draft-squads-grid');
    this.elValidationMsg = document.getElementById('draft-validation-msg');

    this.btnAutoAssign = document.getElementById('btn-auto-assign');
    this.btnShuffle = document.getElementById('btn-shuffle-assign');
    this.btnNewCampaign = document.getElementById('btn-new-campaign');
    this.btnStart = document.getElementById('btn-start-battle');
    this.btnClose = document.getElementById('btn-close-draft');

    this.bindEvents();
  }

  bindEvents() {
    this.btnAutoAssign.addEventListener('click', () => {
      this.store.autoAssignClasses(false);
    });

    this.btnShuffle.addEventListener('click', () => {
      this.store.autoAssignClasses(true);
    });

    if (this.btnNewCampaign) {
      this.btnNewCampaign.addEventListener('click', () => {
        this.store.resetCampaign(true);
      });
    }

    this.btnStart.addEventListener('click', () => {
      const validation = this.store.getDraftValidation();
      if (!validation.valid) return;
      this.hide();
      const state = this.store.getState();
      this.onStartBattle(state.campaignStarted ? state.stageIndex : 0);
    });

    this.btnClose.addEventListener('click', () => {
      const state = this.store.getState();
      if (state.campaignStarted) {
        state.phase = 'BATTLE';
        this.hide();
        this.store.notify();
      }
    });

    this.elSquadsGrid.addEventListener('change', (ev) => {
      const target = ev.target;
      if (target.dataset.role === 'class-select') {
        this.store.setVillagerClass(target.dataset.villagerId, target.value);
      } else if (target.dataset.role === 'squad-select') {
        this.store.setVillagerSquad(target.dataset.villagerId, target.value);
      }
    });
  }

  show() {
    this.elModal.classList.remove('hidden');
  }

  hide() {
    this.elModal.classList.add('hidden');
  }

  render(state) {
    if (state.phase !== 'DRAFT') {
      this.hide();
      return;
    }
    this.show();

    const validation = this.store.getDraftValidation();
    const lockedMidBattle = state.campaignStarted && state.battle !== null;

    // 1. Render 8-class quota bar
    this.elQuotaStatus.textContent = `${validation.filledClasses} / ${validation.totalClasses} Classes Filled`;
    this.elQuotaStatus.className = `quota-status ${validation.valid ? 'valid' : 'invalid'}`;

    this.elQuotaGrid.innerHTML = CLASS_LIST.map((cls) => {
      const count = validation.counts[cls.id] || 0;
      let statusCls = 'under';
      if (count === REQUIRED_PER_CLASS) statusCls = 'filled';
      else if (count > REQUIRED_PER_CLASS) statusCls = 'over';
      return `
        <div class="quota-slot ${statusCls}" title="${cls.name} — ${cls.role}: ${cls.skill.desc}">
          <div class="quota-slot-top">
            <span class="quota-class-name">${cls.name}</span>
            <span class="quota-count">${count}/${REQUIRED_PER_CLASS}</span>
          </div>
          <span class="quota-role-hint">${cls.role}</span>
        </div>
      `;
    }).join('');

    // 2. Render 4 Candidate Leader Squads
    const leaders = state.roster.filter((v) => v.isLeader);

    this.elSquadsGrid.innerHTML = leaders
      .map((leader) => {
        const aura = CANDIDATE_AURAS[leader.id];
        const members = state.roster.filter(
          (v) => v.id === leader.id || (!v.isLeader && v.squadLeaderId === leader.id)
        );

        const rowsHtml = members
          .map((v) => {
            const classOptions = [
              `<option value="">— Assign Class —</option>`,
              ...CLASS_LIST.map((cls) => {
                const selected = v.classId === cls.id ? 'selected' : '';
                const count = validation.counts[cls.id] || 0;
                const tag = count === REQUIRED_PER_CLASS && v.classId !== cls.id ? ' (Full)' : '';
                return `<option value="${cls.id}" ${selected}>${cls.name}${tag}</option>`;
              })
            ].join('');

            const squadCell = v.isLeader
              ? `<div class="leader-fixed-tag">Leader ${v.leaderIndex}</div>`
              : `<select class="draft-select" data-role="squad-select" data-villager-id="${v.id}" ${
                  lockedMidBattle ? 'disabled' : ''
                } aria-label="Squad for ${v.name}">
                  ${leaders
                    .map(
                      (l) =>
                        `<option value="${l.id}" ${
                          v.squadLeaderId === l.id ? 'selected' : ''
                        }>Squad ${l.leaderIndex}: ${l.name.split(' ')[0]}</option>`
                    )
                    .join('')}
                </select>`;

            const statusBadge =
              v.status === 'INJURED'
                ? `<span class="status-pill injured">INJURED</span>`
                : v.status === 'FALLEN'
                ? `<span class="status-pill fallen">FALLEN</span>`
                : '';

            const clsInfo = v.classId ? CLASSES[v.classId] : null;
            const subline = clsInfo
              ? `${v.trait} · ${clsInfo.skill.name}`
              : `${v.epithet} · ${v.trait}`;

            return `
              <div class="villager-row ${v.isLeader ? 'is-leader' : ''} ${
              !v.classId ? 'unassigned' : ''
            }">
                <div class="villager-info villager-info-flex">
                  ${renderPortraitSVG(v, 32)}
                  <div style="min-width:0;">
                    <div class="villager-name-line">
                      <span>${v.name}</span>
                      ${v.isLeader ? `<span class="leader-crown-pill">CANDIDATE</span>` : ''}
                      ${statusBadge}
                    </div>
                    <div class="villager-trait">${subline}</div>
                  </div>
                </div>
                <select class="draft-select ${!v.classId ? 'missing' : ''}" data-role="class-select" data-villager-id="${
              v.id
            }" ${lockedMidBattle ? 'disabled' : ''} aria-label="Class for ${v.name}">
                  ${classOptions}
                </select>
                ${squadCell}
              </div>
            `;
          })
          .join('');

        return `
          <div class="squad-column">
            <div class="squad-header">
              <div class="squad-leader-title">
                <span class="squad-badge" style="background:${aura.color}"></span>
                <span class="squad-name">Squad ${leader.leaderIndex} · ${leader.name}</span>
              </div>
              <span class="squad-aura-tag">${aura.name}: ${aura.short}</span>
            </div>
            ${rowsHtml}
          </div>
        `;
      })
      .join('');

    // 3. Validation Footer & Buttons
    const nextStage = STAGES[state.stageIndex] || STAGES[0];
    this.btnAutoAssign.disabled = lockedMidBattle;
    this.btnShuffle.disabled = lockedMidBattle;

    if (lockedMidBattle) {
      this.btnClose.classList.remove('hidden');
      if (this.btnNewCampaign) this.btnNewCampaign.classList.remove('hidden');
      this.btnStart.classList.add('hidden');
      this.elValidationMsg.className = 'validation-msg ok';
      this.elValidationMsg.textContent =
        'Battle in progress (auto-saved offline) — viewing active 16-villager Tribunal roster.';
    } else {
      this.btnClose.classList.add('hidden');
      if (this.btnNewCampaign) this.btnNewCampaign.classList.add('hidden');
      this.btnStart.classList.remove('hidden');
      this.btnStart.disabled = !validation.valid;
      this.btnStart.textContent = `Deploy to Stage ${nextStage.index + 1}: ${nextStage.title}`;

      if (validation.valid) {
        this.elValidationMsg.className = 'validation-msg ok';
        this.elValidationMsg.textContent =
          'All 8 core classes are filled (2 villagers each). Desa Kora is ready to march!';
      } else {
        this.elValidationMsg.className = 'validation-msg warn';
        const previewIssues = validation.issues.slice(0, 4).join(' · ');
        this.elValidationMsg.textContent = `Mandatory class rule: ${previewIssues}${
          validation.issues.length > 4 ? ' …' : ''
        }`;
      }
    }
  }
}
