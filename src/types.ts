export interface CardSrs {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
  lastReviewedAt?: number;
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
}

export interface CardInput {
  word: string;
  translation: string;
  sentence?: string;
  sentenceTranslation?: string;
}

export type AppView = 'home' | 'training';

export type TrainingMode = 'due' | 'all';

export interface TrainingState {
  mode: TrainingMode;
  queue: Card[];
  totalCount: number;
  completedCount: number;
  lapsedIds: string[];
  revealed: boolean;
  finished: boolean;
}
