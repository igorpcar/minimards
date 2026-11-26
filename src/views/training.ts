import { renderTrainingDebugPanel } from '../debug';
import { iconVolume } from '../icons';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../speech';
import type { TrainingState } from '../types';
import { el } from '../utils';

const BASE_TRANSITION_MS = 480;

function getAnimationSpeed(): number {
  if (typeof window === 'undefined') return 1;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue('--anim-speed');
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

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

function createDoneCheckMark(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'training__done-mark');
  svg.setAttribute('width', '44');
  svg.setAttribute('height', '44');
  svg.setAttribute('viewBox', '0 0 44 44');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML =
    '<circle class="done-mark__circle" cx="22" cy="22" r="19" stroke="currentColor" stroke-width="1.5" />' +
    '<path class="done-mark__check" d="M14.5 22.5L19.5 27.5L29.5 16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />';
  return svg;
}

export function renderTrainingView(
  state: TrainingState,
  nextSessionHint: string | null,
  callbacks: TrainingViewCallbacks,
  options: TrainingViewOptions,
): { element: HTMLElement; cleanup: () => void } {
  const currentCard = state.queue[0];
  const speechAvailable = isSpeechSupported();

  let isTransitioning = false;
  let transitionTimer: number | null = null;
  let cardSurface: HTMLElement | null = null;
  let forgotBtn: HTMLButtonElement | null = null;
  let rememberBtn: HTMLButtonElement | null = null;

  const progressRatio = state.finished
    ? 1
    : state.totalCount > 0
      ? state.completedCount / state.totalCount
      : 0;

  const progressFill = el('div', {
    className: state.finished ? 'training__bar-fill is-complete' : 'training__bar-fill',
  });
  progressFill.style.transform = `scaleX(${progressRatio})`;

  const progressBar = el(
    'div',
    { className: 'training__bar', attrs: { 'aria-hidden': 'true' } },
    progressFill,
  );

  const ambientWash = el('div', {
    className: 'training__wash',
    attrs: { 'aria-hidden': 'true' },
  });

  const ambientRing = el('div', {
    className: 'training__ring',
    attrs: { 'aria-hidden': 'true' },
  });

  const clearTransitionTimer = () => {
    if (transitionTimer !== null) {
      window.clearTimeout(transitionTimer);
      transitionTimer = null;
    }
  };

  let root: HTMLElement;

  const triggerAnswer = (remembered: boolean) => {
    if (isTransitioning || state.finished || !currentCard) return;
    isTransitioning = true;
    stopSpeaking();

    const tone = remembered ? 'good' : 'bad';
    root.classList.add(`is-feedback-${tone}`);
    cardSurface?.classList.add(`is-exiting-${tone}`);

    if (remembered) {
      rememberBtn?.classList.add('is-selected');
      const nextRatio = state.totalCount > 0
        ? Math.min(1, (state.completedCount + 1) / state.totalCount)
        : 1;
      progressFill.style.transform = `scaleX(${nextRatio})`;
    } else {
      forgotBtn?.classList.add('is-selected');
    }

    if (forgotBtn) forgotBtn.disabled = true;
    if (rememberBtn) rememberBtn.disabled = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = prefersReduced ? 120 : Math.round(BASE_TRANSITION_MS / getAnimationSpeed());

    transitionTimer = window.setTimeout(() => {
      transitionTimer = null;
      callbacks.onAnswer(remembered);
    }, delay);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      clearTransitionTimer();
      stopSpeaking();
      callbacks.onExit();
      return;
    }

    if (isTransitioning) return;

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
      triggerAnswer(false);
    } else if (event.key === '2' || event.key === 'ArrowRight') {
      event.preventDefault();
      triggerAnswer(true);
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
          clearTransitionTimer();
          stopSpeaking();
          callbacks.onExit();
        },
      },
    }),
  );

  const stage = el('main', { className: 'training__stage' }, ambientRing);

  if (state.finished || !currentCard) {
    stage.appendChild(
      el(
        'section',
        { className: 'training__done' },
        createDoneCheckMark(),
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

    cardSurface = el(
      'article',
      {
        className: state.revealed ? 'flashcard is-revealed' : 'flashcard flashcard--enter',
        on: {
          click: () => {
            if (!state.revealed && !isTransitioning) {
              callbacks.onReveal();
            }
          },
        },
      },
      wordRow,
      answerBlock,
    );

    let controls: HTMLElement;
    if (state.revealed) {
      forgotBtn = el(
        'button',
        {
          className: 'btn btn--response btn--forgot',
          attrs: { type: 'button', title: 'Atalho: 1 ou ←' },
          on: { click: () => triggerAnswer(false) },
        },
        el('span', { className: 'response-dot response-dot--bad', attrs: { 'aria-hidden': 'true' } }),
        el('span', { text: 'Não lembrei' }),
      );

      rememberBtn = el(
        'button',
        {
          className: 'btn btn--response btn--remembered',
          attrs: { type: 'button', title: 'Atalho: 2 ou →' },
          on: { click: () => triggerAnswer(true) },
        },
        el('span', { className: 'response-dot response-dot--good', attrs: { 'aria-hidden': 'true' } }),
        el('span', { text: 'Lembrei' }),
      );

      controls = el(
        'div',
        { className: 'training__controls training__controls--revealed' },
        forgotBtn,
        rememberBtn,
      );
    } else {
      controls = el(
        'div',
        { className: 'training__controls' },
        el('button', {
          className: 'btn btn--reveal',
          text: 'Mostrar resposta',
          attrs: { type: 'button', title: 'Atalho: Espaço' },
          on: { click: callbacks.onReveal },
        }),
      );
    }

    const debugPanel = options.debugEnabled
      ? renderTrainingDebugPanel(state, options.now)
      : null;

    stage.append(cardSurface, controls);
    if (debugPanel) {
      stage.appendChild(debugPanel);
    }
  }

  root = el('div', { className: 'training' }, progressBar, ambientWash, topBar, stage);

  return {
    element: root,
    cleanup: () => {
      clearTransitionTimer();
      window.removeEventListener('keydown', handleKeyDown);
    },
  };
}
