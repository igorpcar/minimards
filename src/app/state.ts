import { loadActivity, loadCards } from '../core/storage';
import { loadDebugState, type DebugState } from '../debug/debugState';
import { loadGistConfig } from '../services/gistSync';
import type { AppView, Card, DailyActivity, SyncState, TrainingState } from '../types';

export interface AppState {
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

export function createInitialAppState(): AppState {
  const initialGistConfig = loadGistConfig();

  return {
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
}
