export interface Card {
  id: string;
  word: string;
  translation: string;
  sentence?: string;
  sentenceTranslation?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CardInput {
  word: string;
  translation: string;
  sentence?: string;
  sentenceTranslation?: string;
}

export type AppView = 'home' | 'training';

export interface TrainingState {
  queue: Card[];
  currentIndex: number;
  revealed: boolean;
  finished: boolean;
}
