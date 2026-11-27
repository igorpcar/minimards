export interface CardSrs {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
  lastReviewedAt?: number;
}

export interface CardStats {
  reviews: number;
  remembered: number;
  forgot: number;
}

export interface Card {
  id: string;
  word: string;
  translation: string;
  sentence?: string;
  sentenceTranslation?: string;
  createdAt: number;
  updatedAt: number;
  srs?: CardSrs;
  stats?: CardStats;
}

export interface CardInput {
  word: string;
  translation: string;
  sentence?: string;
  sentenceTranslation?: string;
}

export interface DailyActivityEntry {
  remembered: number;
  forgot: number;
}

export type DailyActivity = Record<string, DailyActivityEntry>;

export type DeletedMap = Record<string, number>;

export interface GistConfig {
  token: string;
  gistId: string;
  htmlUrl?: string;
  lastSyncedAt?: number;
}

export type SyncStatus = 'disconnected' | 'idle' | 'syncing' | 'error';

export interface SyncState {
  config: GistConfig | null;
  status: SyncStatus;
  error: string | null;
  dirty: boolean;
}

export type AppView = 'home' | 'training' | 'analytics';

export type TrainingMode = 'due' | 'all' | 'hard';

export interface TrainingState {
  mode: TrainingMode;
  audioOnly: boolean;
  wordRevealed: boolean;
  queue: Card[];
  totalCount: number;
  completedCount: number;
  lapsedIds: string[];
  revealed: boolean;
  finished: boolean;
}
