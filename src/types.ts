export interface Card {
  id: string;
  word: string;
  translation: string;
  sentence?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CardInput {
  word: string;
  translation: string;
  sentence?: string;
}

export type AppView = 'home' | 'training';

export interface TrainingState {
  queue: Card[];
  currentIndex: number;
  revealed: boolean;
  finished: boolean;
}
