// ============================================================================
// Main Entrypoint — Wires Store, Tactical Engine, Canvas Renderer & UI Modals
// ============================================================================

import { gameStore } from './state/gameState.js';
import { CanvasRenderer } from './engine/canvasRenderer.js';
import { TacticalEngine } from './engine/tacticalEngine.js';
import { DraftModalController } from './ui/draftModal.js';
import { HudController } from './ui/hud.js';
import { OutcomeModalController } from './ui/coronationModal.js';

function bootstrap() {
  const canvas = document.getElementById('tactical-canvas');
  const renderer = new CanvasRenderer(canvas, gameStore);

  let hud = null;
  const uiHooks = {
    showPhaseBanner: (sub, title, variant) => {
      if (hud) hud.showPhaseBanner(sub, title, variant);
    }
  };

  const engine = new TacticalEngine(gameStore, renderer, uiHooks);
  hud = new HudController(gameStore, engine);

  const launchStage = (stageIdx) => {
    gameStore.startStage(stageIdx);
    renderer.handleResize();
    const b = gameStore.getState().battle;
    if (b) {
      hud.showPhaseBanner(
        `STAGE ${b.stage.index + 1} · TURN 1 / ${b.turnLimit}`,
        b.stage.title.toUpperCase(),
        'player'
      );
    }
  };

  const retryStage = (stageIdx) => {
    // Restore injured leaders to READY for a clean stage retry
    const state = gameStore.getState();
    for (const v of state.roster) {
      if (v.isLeader && v.status !== 'READY') v.status = 'READY';
    }
    launchStage(stageIdx);
  };

  const draftModal = new DraftModalController(gameStore, launchStage);
  const outcomeModal = new OutcomeModalController(
    gameStore,
    launchStage,
    retryStage,
    () => gameStore.resetCampaign()
  );

  // Reactive UI render loop on every state update
  const syncUI = (state) => {
    hud.render(state);
    draftModal.render(state);
    outcomeModal.render(state);
  };

  gameStore.subscribe(syncUI);
  syncUI(gameStore.getState());
  requestAnimationFrame(() => renderer.handleResize());
  renderer.start();

  // ---- Canvas Pointer Controls ----

  canvas.addEventListener('mousemove', (ev) => {
    const { x, y } = renderer.screenToTile(ev.clientX, ev.clientY);
    engine.handleTileHover(x, y);
  });

  canvas.addEventListener('mouseleave', () => {
    engine.handleTileHover(-1, -1);
  });

  canvas.addEventListener('click', (ev) => {
    const { x, y } = renderer.screenToTile(ev.clientX, ev.clientY);
    engine.handleTileClick(x, y);
  });

  canvas.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    engine.clearSelection();
  });

  // ---- Keyboard Tactical Shortcuts ----

  window.addEventListener('keydown', (ev) => {
    const state = gameStore.getState();
    if (state.phase !== 'BATTLE') return;
    if (ev.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(ev.target.tagName)) return;

    const key = ev.key.toLowerCase();
    if (key === 'escape') {
      ev.preventDefault();
      engine.clearSelection();
    } else if (key === ' ') {
      ev.preventDefault();
      engine.endPlayerPhase();
    } else if (key === 's') {
      ev.preventDefault();
      engine.toggleSkillArmed();
    } else if (key === 'w') {
      ev.preventDefault();
      engine.waitSelectedUnit();
    } else if (key === 'a') {
      ev.preventDefault();
      gameStore.toggleShowAuras();
    } else if (key === 'm') {
      ev.preventDefault();
      gameStore.toggleSfx();
    } else if (key === '1') {
      if (state.settings.speed !== 1) gameStore.toggleSpeed();
    } else if (key === '2') {
      if (state.settings.speed !== 2) gameStore.toggleSpeed();
    } else if (key === 'tab') {
      ev.preventDefault();
      const b = state.battle;
      if (!b || b.turnPhase !== 'PLAYER') return;
      const readyUnits = b.units.filter((u) => u.alive && u.team === 'player' && !u.acted);
      if (readyUnits.length === 0) return;
      const curIdx = readyUnits.findIndex((u) => u.id === b.selectedUnitId);
      const next = readyUnits[(curIdx + 1) % readyUnits.length];
      engine.selectUnit(next.id);
    }
  });
}

window.addEventListener('DOMContentLoaded', bootstrap);
