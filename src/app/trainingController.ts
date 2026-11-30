import { getHardCards } from '../core/analytics';
import { calculateNextSrs, getDueCards, reinsertCard } from '../core/srs';
import { recordCardReview } from '../core/storage';
import { createDebugLogEntry, IS_DEBUG_FEATURE_ENABLED } from '../debug/debugState';
import { playSessionCompleteSound } from '../services/sound';
import { stopSpeaking } from '../services/speech';
import type { Card, TrainingMode } from '../types';
import { shuffle } from '../utils/helpers';
import type { AppState } from './state';

export interface TrainingControllerDeps {
  getNow: () => number;
  onRender: () => void;
  onSyncNow: () => Promise<void>;
  onScheduleSync: () => void;
}

export interface TrainingController {
  start: (requestedMode?: TrainingMode, options?: { audioOnly?: boolean }) => void;
  exit: () => void;
  reveal: () => void;
  revealWord: () => void;
  toggleAudioOnly: () => void;
  answer: (remembered: boolean) => void;
  consumeFreshCardFlag: () => boolean;
}

export function createTrainingController(
  state: AppState,
  deps: TrainingControllerDeps,
): TrainingController {
  let trainingCardFresh = false;

  const consumeFreshCardFlag = (): boolean => {
    const isNewCard = trainingCardFresh;
    trainingCardFresh = false;
    return isNewCard;
  };

  const start = (requestedMode?: TrainingMode, options?: { audioOnly?: boolean }): void => {
    if (state.cards.length === 0) return;

    const now = deps.getNow();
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
    deps.onRender();
  };

  const exit = (): void => {
    stopSpeaking();
    state.view = 'home';
    state.training = null;
    deps.onRender();
    if (state.sync.config && state.sync.dirty) {
      void deps.onSyncNow();
    }
  };

  const reveal = (): void => {
    if (!state.training || state.training.finished || state.training.revealed) return;
    state.training = {
      ...state.training,
      revealed: true,
      wordRevealed: true,
    };
    deps.onRender();
  };

  const revealWord = (): void => {
    if (!state.training || state.training.finished || state.training.wordRevealed) return;
    state.training = {
      ...state.training,
      wordRevealed: true,
    };
    deps.onRender();
  };

  const toggleAudioOnly = (): void => {
    if (!state.training || state.training.finished) return;
    const nextAudioOnly = !state.training.audioOnly;
    state.training = {
      ...state.training,
      audioOnly: nextAudioOnly,
      wordRevealed: nextAudioOnly ? state.training.revealed : false,
    };
    deps.onRender();
  };

  const answer = (remembered: boolean): void => {
    if (!state.training || state.training.finished) return;
    const currentCard = state.training.queue[0];
    if (!currentCard) return;

    const now = deps.getNow();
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
      void deps.onSyncNow();
    } else {
      deps.onScheduleSync();
    }

    deps.onRender();
  };

  return {
    start,
    exit,
    reveal,
    revealWord,
    toggleAudioOnly,
    answer,
    consumeFreshCardFlag,
  };
}
