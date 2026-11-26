import { renderTrainingDebugPanel } from '../debug';
import { iconVolume } from '../icons';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../speech';
import type { TrainingState } from '../types';
import { el } from '../utils';

export interface TrainingViewCallbacks {
  onReveal: () => void;
  onAnswer: (remembered: boolean) => void;
  onPracticeAll: () => void;
  onExit: () => void;
}

export interface TrainingViewOptions {
  now: number;
  debugEnabled: boolean;
}

function createSpeakButton(text: string, label: string, subtle = false): HTMLButtonElement {
  const button = el(
    'button',
    {
      className: subtle ? 'audio-pill audio-pill--subtle' : 'audio-pill',
      attrs: {
        type: 'button',
        'aria-label': label,
        title: label,
      },
      on: {
        click: (event) => {
          event.stopPropagation();
          speakEnglish(text, {
            onStart: () => button.classList.add('is-speaking'),
            onEnd: () => button.classList.remove('is-speaking'),
          });
        },
      },
    },
    iconVolume(subtle ? 14 : 16),
  );
  return button;
}

export function renderTrainingView(
  state: TrainingState,
  nextSessionHint: string | null,
  callbacks: TrainingViewCallbacks,
  options: TrainingViewOptions,
): { element: HTMLElement; cleanup: () => void } {
  const currentCard = state.queue[0];
  const speechAvailable = isSpeechSupported();

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      stopSpeaking();
      callbacks.onExit();
      return;
    }

    if (state.finished || !currentCard) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        callbacks.onExit();
      }
      return;
    }

    if (event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      speakEnglish(currentCard.word);
      return;
    }

    if ((event.key === 's' || event.key === 'S') && state.revealed && currentCard.sentence) {
      event.preventDefault();
      speakEnglish(currentCard.sentence);
      return;
    }

    if (!state.revealed) {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        callbacks.onReveal();
      }
      return;
    }

    if (event.key === '1' || event.key === 'ArrowLeft') {
      event.preventDefault();
      stopSpeaking();
      callbacks.onAnswer(false);
    } else if (event.key === '2' || event.key === 'ArrowRight') {
      event.preventDefault();
      stopSpeaking();
      callbacks.onAnswer(true);
    }
  };

  window.addEventListener('keydown', handleKeyDown);

  const progressText = state.finished
    ? ''
    : `${Math.min(state.completedCount + 1, state.totalCount)} / ${state.totalCount}`;

  const topBar = el(
    'header',
    { className: 'training__top' },
    el('span', { className: 'training__progress', text: progressText }),
    el('button', {
      className: 'btn-text',
      text: 'Encerrar',
      attrs: { type: 'button' },
      on: {
        click: () => {
          stopSpeaking();
          callbacks.onExit();
        },
      },
    }),
  );

  const stage = el('main', { className: 'training__stage' });

  if (state.finished || !currentCard) {
    stage.appendChild(
      el(
        'section',
        { className: 'training__done' },
        el(
          'div',
          { className: 'training__done-header' },
          el('h1', { className: 'training__done-title', text: 'Sessão concluída' }),
          nextSessionHint
            ? el('p', { className: 'training__done-hint', text: nextSessionHint })
            : null,
        ),
        el(
          'div',
          { className: 'training__done-actions' },
          el('button', {
            className: 'btn btn--ghost',
            text: 'Praticar todos',
            attrs: { type: 'button' },
            on: { click: callbacks.onPracticeAll },
          }),
          el('button', {
            className: 'btn btn--primary',
            text: 'Voltar',
            attrs: { type: 'button' },
            on: { click: callbacks.onExit },
          }),
        ),
      ),
    );
  } else {
    const wordRow = el(
      'div',
      { className: 'flashcard__word-row' },
      el('h1', {
        className: 'flashcard__word',
        text: currentCard.word,
        attrs: { lang: 'en' },
      }),
      speechAvailable ? createSpeakButton(currentCard.word, 'Ouvir palavra (A)') : null,
    );

    const answerBlock = state.revealed
      ? el(
          'div',
          { className: 'flashcard__answer' },
          el('div', { className: 'flashcard__divider', attrs: { 'aria-hidden': 'true' } }),
          el('p', {
            className: 'flashcard__translation',
            text: currentCard.translation,
          }),
          currentCard.sentence
            ? el(
                'div',
                { className: 'flashcard__sentence-block' },
                el(
                  'div',
                  { className: 'flashcard__sentence-row' },
                  el('p', {
                    className: 'flashcard__sentence',
                    text: currentCard.sentence,
                    attrs: { lang: 'en' },
                  }),
                  speechAvailable
                    ? createSpeakButton(currentCard.sentence, 'Ouvir frase (S)', true)
                    : null,
                ),
                currentCard.sentenceTranslation
                  ? el('p', {
                      className: 'flashcard__sentence-translation',
                      text: currentCard.sentenceTranslation,
                    })
                  : null,
              )
            : null,
        )
      : null;

    const cardSurface = el(
      'article',
      {
        className: state.revealed ? 'flashcard is-revealed' : 'flashcard',
        on: {
          click: () => {
            if (!state.revealed) {
              callbacks.onReveal();
            }
          },
        },
      },
      wordRow,
      answerBlock,
    );

    const controls = state.revealed
      ? el(
          'div',
          { className: 'training__controls' },
          el('button', {
            className: 'btn btn--response btn--forgot',
            text: 'Não lembrei',
            attrs: { type: 'button', title: 'Atalho: 1 ou ←' },
            on: {
              click: () => {
                stopSpeaking();
                callbacks.onAnswer(false);
              },
            },
          }),
          el('button', {
            className: 'btn btn--response btn--remembered',
            text: 'Lembrei',
            attrs: { type: 'button', title: 'Atalho: 2 ou →' },
            on: {
              click: () => {
                stopSpeaking();
                callbacks.onAnswer(true);
              },
            },
          }),
        )
      : el(
          'div',
          { className: 'training__controls' },
          el('button', {
            className: 'btn btn--reveal',
            text: 'Mostrar resposta',
            attrs: { type: 'button', title: 'Atalho: Espaço' },
            on: { click: callbacks.onReveal },
          }),
        );

    const debugPanel = options.debugEnabled
      ? renderTrainingDebugPanel(state, options.now)
      : null;

    stage.append(cardSurface, controls);
    if (debugPanel) {
      stage.appendChild(debugPanel);
    }
  }

  const root = el('div', { className: 'training' }, topBar, stage);

  return {
    element: root,
    cleanup: () => {
      window.removeEventListener('keydown', handleKeyDown);
    },
  };
}
