import './style.css';

import { getHardCards } from './analytics';
import {
  createDebugLogEntry,
  getVirtualNow,
  IS_DEBUG_FEATURE_ENABLED,
  loadDebugState,
  renderDebugDock,
  saveDebugState,
  type DebugState,
} from './debug';
import { clearGistConfig, connectGist, loadGistConfig, syncWithGist } from './gistSync';
import { playSessionCompleteSound } from './sound';
import { stopSpeaking } from './speech';
import { calculateNextSrs, formatNextSessionHint, getDueCards, reinsertCard } from './srs';
import {
  createCard,
  deleteCard,
  loadActivity,
  loadCards,
  recordCardReview,
  resetAllCardsSrs,
  updateCard,
} from './storage';
import type {
  AppView,
  Card,
  CardInput,
  DailyActivity,
  SyncState,
  TrainingMode,
  TrainingState,
} from './types';
import { shuffle } from './utils';
import { renderAnalyticsView } from './views/analytics';
import { renderCardModal } from './views/cardModal';
import { renderHomeView } from './views/home';
import { renderSyncModal } from './views/syncModal';
import { renderTrainingView } from './views/training';

const rootElement = document.querySelector<HTMLDivElement>('#app');
if (!rootElement) {
  throw new Error('Elemento raiz #app não encontrado.');
}
const root: HTMLDivElement = rootElement;

const SYNC_DEBOUNCE_MS = 1500;

interface AppState {
  cards: Card[];
  activity: DailyActivity;
  view: AppView;
  searchQuery: string;
  currentPage: number;
  cardModalOpen: boolean;
  syncModalOpen: boolean;
  editingCard: Card | null;
  training: TrainingState | null;
  debug: DebugState;
  sync: SyncState;
}

const initialGistConfig = loadGistConfig();

const state: AppState = {
  cards: loadCards(),
  activity: loadActivity(),
  view: 'home',
  searchQuery: '',
  currentPage: 1,
  cardModalOpen: false,
  syncModalOpen: false,
  editingCard: null,
  training: null,
  debug: loadDebugState(),
  sync: {
    config: initialGistConfig,
    status: initialGistConfig ? 'idle' : 'disconnected',
    error: null,
    dirty: false,
  },
};

let activeCleanups: Array<() => void> = [];
let syncDebounceTimer: number | null = null;
let syncInFlight = false;
let trainingCardFresh = false;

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

function cancelScheduledSync(): void {
  if (syncDebounceTimer !== null) {
    window.clearTimeout(syncDebounceTimer);
    syncDebounceTimer = null;
  }
}

async function runSync(): Promise<void> {
  const config = state.sync.config;
  if (!config) return;

  cancelScheduledSync();

  if (syncInFlight) {
    state.sync = { ...state.sync, dirty: true };
    return;
  }

  syncInFlight = true;
  state.sync = {
    ...state.sync,
    status: 'syncing',
    error: null,
    dirty: false,
  };
  if (shouldRenderSyncStatus()) render();

  try {
    const result = await syncWithGist(config);
    state.cards = result.cards;
    state.activity = result.activity;
    state.sync = {
      ...state.sync,
      config: result.config,
      status: 'idle',
      error: null,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Erro desconhecido ao sincronizar com o GitHub.';
    state.sync = {
      ...state.sync,
      status: 'error',
      error: message,
    };
  } finally {
    syncInFlight = false;
    if (shouldRenderSyncStatus()) render();

    if (state.sync.dirty && state.sync.config && state.sync.status !== 'error') {
      scheduleSync(400);
    }
  }
}

function scheduleSync(delayMs = SYNC_DEBOUNCE_MS): void {
  if (!state.sync.config) return;
  state.sync = { ...state.sync, dirty: true };
  cancelScheduledSync();
  syncDebounceTimer = window.setTimeout(() => {
    syncDebounceTimer = null;
    void runSync();
  }, delayMs);
}

async function handleConnectGist(token: string, gistId: string): Promise<void> {
  cancelScheduledSync();
  syncInFlight = true;
  state.sync = {
    ...state.sync,
    status: 'syncing',
    error: null,
  };
  render();

  try {
    const result = await connectGist(token, gistId);
    state.cards = result.cards;
    state.activity = result.activity;
    state.sync = {
      config: result.config,
      status: 'idle',
      error: null,
      dirty: false,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Não foi possível conectar ao GitHub Gist.';
    state.sync = {
      ...state.sync,
      status: state.sync.config ? 'error' : 'disconnected',
      error: message,
    };
  } finally {
    syncInFlight = false;
    render();
  }
}

function handleDisconnectGist(): void {
  cancelScheduledSync();
  clearGistConfig();
  state.sync = {
    config: null,
    status: 'disconnected',
    error: null,
    dirty: false,
  };
  render();
}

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

function startTraining(
  requestedMode?: TrainingMode,
  options?: { audioOnly?: boolean },
): void {
  if (state.cards.length === 0) return;

  const now = getNow();
  const dueCards = getDueCards(state.cards, now);
  const hardCards = getHardCards(state.cards);

  let mode: TrainingMode;
  let pool: Card[];

  if (requestedMode === 'hard' && hardCards.length > 0) {
    mode = 'hard';
    pool = hardCards;
  } else if (requestedMode === 'all') {
    mode = 'all';
    pool = state.cards;
  } else if (dueCards.length > 0) {
    mode = 'due';
    pool = dueCards;
  } else {
    mode = 'all';
    pool = state.cards;
  }

  stopSpeaking();
  state.view = 'training';
  state.cardModalOpen = false;
  state.syncModalOpen = false;
  state.editingCard = null;
  trainingCardFresh = true;
  state.training = {
    mode,
    audioOnly: options?.audioOnly ?? false,
    wordRevealed: false,
    queue: shuffle(pool),
    totalCount: pool.length,
    completedCount: 0,
    lapsedIds: [],
    revealed: false,
    finished: false,
  };
  render();
}

function exitTraining(): void {
  stopSpeaking();
  state.view = 'home';
  state.training = null;
  render();
  if (state.sync.config && state.sync.dirty) {
    void runSync();
  }
}

function revealCurrentCard(): void {
  if (!state.training || state.training.finished || state.training.revealed) return;
  state.training = {
    ...state.training,
    revealed: true,
    wordRevealed: true,
  };
  render();
}

function revealCurrentWord(): void {
  if (!state.training || state.training.finished || state.training.wordRevealed) return;
  state.training = {
    ...state.training,
    wordRevealed: true,
  };
  render();
}

function toggleTrainingAudioOnly(): void {
  if (!state.training || state.training.finished) return;
  const nextAudioOnly = !state.training.audioOnly;
  state.training = {
    ...state.training,
    audioOnly: nextAudioOnly,
    wordRevealed: nextAudioOnly ? state.training.revealed : false,
  };
  render();
}

function answerCurrentCard(remembered: boolean): void {
  if (!state.training || state.training.finished) return;
  const currentCard = state.training.queue[0];
  if (!currentCard) return;

  const now = getNow();
  const hadLapsedInSession = state.training.lapsedIds.includes(currentCard.id);
  const prevSrs = currentCard.srs;
  const nextSrs = calculateNextSrs(currentCard, remembered, {
    hadLapsedInSession,
    isEarlyPractice: state.training.mode !== 'due',
    now,
  });

  const reviewed = recordCardReview(currentCard.id, nextSrs, remembered, now);
  state.cards = reviewed.cards;
  state.activity = reviewed.activity;

  const updatedCard =
    state.cards.find((card) => card.id === currentCard.id) ?? { ...currentCard, srs: nextSrs };
  const remaining = state.training.queue.slice(1);

  if (IS_DEBUG_FEATURE_ENABLED && state.debug.enabled) {
    const entry = createDebugLogEntry(currentCard, prevSrs, nextSrs, remembered);
    state.debug = {
      ...state.debug,
      logs: [entry, ...state.debug.logs].slice(0, 6),
    };
  }

  let finished = false;
  if (remembered) {
    finished = remaining.length === 0;
    trainingCardFresh = !finished;
    state.training = {
      ...state.training,
      queue: remaining,
      completedCount: state.training.completedCount + 1,
      revealed: false,
      wordRevealed: false,
      finished,
    };
  } else {
    trainingCardFresh = true;
    state.training = {
      ...state.training,
      queue: reinsertCard(remaining, updatedCard, 3),
      lapsedIds: hadLapsedInSession
        ? state.training.lapsedIds
        : [...state.training.lapsedIds, currentCard.id],
      revealed: false,
      wordRevealed: false,
      finished: false,
    };
  }

  if (finished) {
    playSessionCompleteSound();
  }

  if (finished && state.sync.config) {
    void runSync();
  } else {
    scheduleSync();
  }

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
  scheduleSync(600);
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
  scheduleSync(800);
  render();
}

function handleDeleteCard(id: string): void {
  state.cards = deleteCard(id);
  state.cardModalOpen = false;
  state.editingCard = null;
  scheduleSync(800);
  render();
}

function render(): void {
  clearActiveCleanups();
  root.replaceChildren();

  const debugActive = IS_DEBUG_FEATURE_ENABLED && state.debug.enabled;
  document.body.classList.toggle('has-debug-dock', debugActive);

  const now = getNow();
  const dueCount = getDueCards(state.cards, now).length;

  if (state.view === 'training' && state.training) {
    const isNewCard = trainingCardFresh;
    trainingCardFresh = false;
    const currentAudioOnly = state.training.audioOnly;
    const nextHint = state.training.finished
      ? formatNextSessionHint(state.cards, now)
      : null;
    const trainingView = renderTrainingView(
      state.training,
      nextHint,
      {
        onReveal: revealCurrentCard,
        onRevealWord: revealCurrentWord,
        onToggleAudioOnly: toggleTrainingAudioOnly,
        onAnswer: answerCurrentCard,
        onPracticeAll: () => startTraining('all', { audioOnly: currentAudioOnly }),
        onExit: exitTraining,
      },
      { now, debugEnabled: debugActive, isNewCard },
    );
    activeCleanups.push(trainingView.cleanup);
    root.appendChild(trainingView.element);
  } else if (state.view === 'analytics') {
    const analyticsView = renderAnalyticsView(state.cards, state.activity, now, {
      onBack: closeAnalytics,
      onPracticeHard: () => startTraining('hard'),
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
        onStartTraining: (mode, options) => startTraining(mode, options),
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
        onConnect: handleConnectGist,
        onSyncNow: runSync,
        onDisconnect: handleDisconnectGist,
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
    void runSync();
  }
});

render();

if (state.sync.config) {
  void runSync();
}
