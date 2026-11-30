import './styles/index.css';

import { createInitialAppState } from './app/state';
import { createSyncController } from './app/syncController';
import { createTrainingController } from './app/trainingController';
import { formatNextSessionHint, getDueCards } from './core/srs';
import { createCard, deleteCard, resetAllCardsSrs, updateCard } from './core/storage';
import { renderDebugDock } from './debug/debugPanel';
import {
  getVirtualNow,
  IS_DEBUG_FEATURE_ENABLED,
  saveDebugState,
} from './debug/debugState';
import { stopSpeaking } from './services/speech';
import type { Card, CardInput } from './types';
import { renderCardModal } from './ui/modals/cardModal';
import { renderSyncModal } from './ui/modals/syncModal';
import { renderAnalyticsView } from './views/analytics/analyticsView';
import { renderHomeView } from './views/home/homeView';
import { renderTrainingView } from './views/training/trainingView';

const rootElement = document.querySelector<HTMLDivElement>('#app');
if (!rootElement) {
  throw new Error('Elemento raiz #app não encontrado.');
}
const root: HTMLDivElement = rootElement;

const state = createInitialAppState();
let activeCleanups: Array<() => void> = [];

function clearActiveCleanups(): void {
  for (const fn of activeCleanups) {
    fn();
  }
  activeCleanups = [];
}

function getNow(): number {
  return getVirtualNow(state.debug);
}

function shouldRenderSyncStatus(): boolean {
  if (state.view === 'training') return false;
  if (state.cardModalOpen) return false;
  return true;
}

const syncController = createSyncController(state, {
  onRender: render,
  shouldRenderStatus: shouldRenderSyncStatus,
});

const trainingController = createTrainingController(state, {
  getNow,
  onRender: render,
  onSyncNow: () => syncController.runSync(),
  onScheduleSync: () => syncController.scheduleSync(),
});

function openAnalytics(): void {
  stopSpeaking();
  state.cardModalOpen = false;
  state.syncModalOpen = false;
  state.editingCard = null;
  state.view = 'analytics';
  render();
}

function closeAnalytics(): void {
  stopSpeaking();
  state.view = 'home';
  render();
}

function toggleDebug(): void {
  state.debug = {
    ...state.debug,
    enabled: !state.debug.enabled,
  };
  saveDebugState(state.debug);
  render();
}

function advanceDebugDays(days: number): void {
  state.debug = {
    ...state.debug,
    dayOffset: state.debug.dayOffset + days,
  };
  saveDebugState(state.debug);
  render();
}

function resetDebugClock(): void {
  state.debug = {
    ...state.debug,
    dayOffset: 0,
  };
  saveDebugState(state.debug);
  render();
}

function handleResetSrs(): void {
  stopSpeaking();
  const reset = resetAllCardsSrs();
  state.cards = reset.cards;
  state.activity = reset.activity;
  state.training = null;
  state.view = 'home';
  state.debug = {
    ...state.debug,
    dayOffset: 0,
    logs: [],
  };
  saveDebugState(state.debug);
  syncController.scheduleSync(600);
  render();
}

function openCreateModal(): void {
  state.editingCard = null;
  state.syncModalOpen = false;
  state.cardModalOpen = true;
  render();
}

function openEditModal(card: Card): void {
  state.editingCard = card;
  state.syncModalOpen = false;
  state.cardModalOpen = true;
  render();
}

function closeCardModal(): void {
  state.cardModalOpen = false;
  state.editingCard = null;
  render();
}

function openSyncModal(): void {
  state.cardModalOpen = false;
  state.editingCard = null;
  state.syncModalOpen = true;
  render();
}

function closeSyncModal(): void {
  state.syncModalOpen = false;
  if (!state.sync.config && state.sync.error) {
    state.sync = { ...state.sync, error: null };
  }
  render();
}

function handleSaveCard(input: CardInput, existingId?: string): void {
  state.cards = existingId ? updateCard(existingId, input) : createCard(input);
  if (!existingId) {
    state.currentPage = 1;
  }
  state.cardModalOpen = false;
  state.editingCard = null;
  syncController.scheduleSync(800);
  render();
}

function handleDeleteCard(id: string): void {
  state.cards = deleteCard(id);
  state.cardModalOpen = false;
  state.editingCard = null;
  syncController.scheduleSync(800);
  render();
}

function render(): void {
  clearActiveCleanups();
  root.replaceChildren();

  const debugActive = IS_DEBUG_FEATURE_ENABLED && state.debug.enabled;
  const modalOpen = state.view === 'home' && (state.cardModalOpen || state.syncModalOpen);
  document.body.classList.toggle('has-debug-dock', debugActive);
  document.body.classList.toggle('has-modal-open', modalOpen);

  const now = getNow();
  const dueCount = getDueCards(state.cards, now).length;

  if (state.view === 'training' && state.training) {
    const isNewCard = trainingController.consumeFreshCardFlag();
    const currentAudioOnly = state.training.audioOnly;
    const nextHint = state.training.finished
      ? formatNextSessionHint(state.cards, now)
      : null;
    const trainingView = renderTrainingView(
      state.training,
      nextHint,
      {
        onReveal: trainingController.reveal,
        onRevealWord: trainingController.revealWord,
        onToggleAudioOnly: trainingController.toggleAudioOnly,
        onAnswer: trainingController.answer,
        onPracticeAll: () => trainingController.start('all', { audioOnly: currentAudioOnly }),
        onExit: trainingController.exit,
      },
      { now, debugEnabled: debugActive, isNewCard },
    );
    activeCleanups.push(trainingView.cleanup);
    root.appendChild(trainingView.element);
  } else if (state.view === 'analytics') {
    const analyticsView = renderAnalyticsView(state.cards, state.activity, now, {
      onBack: closeAnalytics,
      onPracticeHard: () => trainingController.start('hard'),
    });
    activeCleanups.push(analyticsView.cleanup);
    root.appendChild(analyticsView.element);
  } else {
    const homeView = renderHomeView(
      state.cards,
      state.searchQuery,
      {
        onCreateClick: openCreateModal,
        onEditClick: openEditModal,
        onDeleteClick: (card) => handleDeleteCard(card.id),
        onStartTraining: (mode, options) => trainingController.start(mode, options),
        onOpenAnalytics: openAnalytics,
        onOpenSync: openSyncModal,
        onSearchChange: (query) => {
          state.searchQuery = query;
        },
        onPageChange: (page) => {
          state.currentPage = page;
        },
      },
      { now, debugEnabled: debugActive, sync: state.sync, page: state.currentPage },
    );
    root.appendChild(homeView);

    if (state.cardModalOpen) {
      const modal = renderCardModal(state.editingCard, {
        onSave: handleSaveCard,
        onDelete: handleDeleteCard,
        onClose: closeCardModal,
      });
      activeCleanups.push(modal.cleanup);
      root.appendChild(modal.element);
      modal.focus();
    } else if (state.syncModalOpen) {
      const modal = renderSyncModal(state.sync, {
        onConnect: syncController.connect,
        onSyncNow: syncController.runSync,
        onDisconnect: syncController.disconnect,
        onClose: closeSyncModal,
      });
      activeCleanups.push(modal.cleanup);
      root.appendChild(modal.element);
      modal.focus();
    }
  }

  if (IS_DEBUG_FEATURE_ENABLED) {
    root.appendChild(
      renderDebugDock(state.debug, dueCount, state.cards.length, {
        onToggle: toggleDebug,
        onAdvanceDays: advanceDebugDays,
        onResetClock: resetDebugClock,
        onResetSrs: handleResetSrs,
      }),
    );
  }
}

window.addEventListener('online', () => {
  if (state.sync.config && (state.sync.dirty || state.sync.status === 'error')) {
    void syncController.runSync();
  }
});

render();

if (state.sync.config) {
  void syncController.runSync();
}
