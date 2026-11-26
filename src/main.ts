import './style.css';

import { stopSpeaking } from './speech';
import { createCard, deleteCard, loadCards, updateCard } from './storage';
import type { AppView, Card, CardInput, TrainingState } from './types';
import { shuffle } from './utils';
import { renderCardModal } from './views/cardModal';
import { renderHomeView } from './views/home';
import { renderTrainingView } from './views/training';

const rootElement = document.querySelector<HTMLDivElement>('#app');
if (!rootElement) {
  throw new Error('Elemento raiz #app não encontrado.');
}
const root: HTMLDivElement = rootElement;

interface AppState {
  cards: Card[];
  view: AppView;
  searchQuery: string;
  modalOpen: boolean;
  editingCard: Card | null;
  training: TrainingState | null;
}

const state: AppState = {
  cards: loadCards(),
  view: 'home',
  searchQuery: '',
  modalOpen: false,
  editingCard: null,
  training: null,
};

let activeCleanups: Array<() => void> = [];

function clearActiveCleanups(): void {
  for (const fn of activeCleanups) {
    fn();
  }
  activeCleanups = [];
}

function startTraining(): void {
  if (state.cards.length === 0) return;
  stopSpeaking();
  state.view = 'training';
  state.modalOpen = false;
  state.editingCard = null;
  state.training = {
    queue: shuffle(state.cards),
    currentIndex: 0,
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
}

function revealCurrentCard(): void {
  if (!state.training || state.training.finished || state.training.revealed) return;
  state.training = {
    ...state.training,
    revealed: true,
  };
  render();
}

function answerCurrentCard(_remembered: boolean): void {
  if (!state.training || state.training.finished) return;
  const nextIndex = state.training.currentIndex + 1;
  const finished = nextIndex >= state.training.queue.length;
  state.training = {
    ...state.training,
    currentIndex: nextIndex,
    revealed: false,
    finished,
  };
  render();
}

function openCreateModal(): void {
  state.editingCard = null;
  state.modalOpen = true;
  render();
}

function openEditModal(card: Card): void {
  state.editingCard = card;
  state.modalOpen = true;
  render();
}

function closeModal(): void {
  state.modalOpen = false;
  state.editingCard = null;
  render();
}

function handleSaveCard(input: CardInput, existingId?: string): void {
  state.cards = existingId ? updateCard(existingId, input) : createCard(input);
  state.modalOpen = false;
  state.editingCard = null;
  render();
}

function handleDeleteCard(id: string): void {
  state.cards = deleteCard(id);
  state.modalOpen = false;
  state.editingCard = null;
  render();
}

function render(): void {
  clearActiveCleanups();
  root.replaceChildren();

  if (state.view === 'training' && state.training) {
    const trainingView = renderTrainingView(state.training, {
      onReveal: revealCurrentCard,
      onAnswer: answerCurrentCard,
      onRestart: startTraining,
      onExit: exitTraining,
    });
    activeCleanups.push(trainingView.cleanup);
    root.appendChild(trainingView.element);
    return;
  }

  const homeView = renderHomeView(state.cards, state.searchQuery, {
    onCreateClick: openCreateModal,
    onEditClick: openEditModal,
    onStartTraining: startTraining,
    onSearchChange: (query) => {
      state.searchQuery = query;
    },
  });
  root.appendChild(homeView);

  if (state.modalOpen) {
    const modal = renderCardModal(state.editingCard, {
      onSave: handleSaveCard,
      onDelete: handleDeleteCard,
      onClose: closeModal,
    });
    activeCleanups.push(modal.cleanup);
    root.appendChild(modal.element);
    modal.focus();
  }
}

render();
