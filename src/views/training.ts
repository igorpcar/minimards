import { renderTrainingDebugPanel } from '../debug';
import { iconEye, iconEyeOff, iconVolume } from '../icons';
import { playFeedbackSound } from '../sound';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../speech';
import type { TrainingState } from '../types';
import { el } from '../utils';

const BASE_TRANSITION_MS = 480;
const SENTENCE_AUTOPLAY_DELAY_MS = 1000;

function getAnimationSpeed(): number {
  if (typeof window === 'undefined') return 1;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue('--anim-speed');
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export interface TrainingViewCallbacks {
  onReveal: () => void;
  onRevealWord: () => void;
  onToggleAudioOnly: () => void;
  onAnswer: (remembered: boolean) => void;
  onPracticeAll: () => void;
  onExit: () => void;
}

export interface TrainingViewOptions {
  now: number;
  debugEnabled: boolean;
  isNewCard: boolean;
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
  let sentenceAutoplayTimer: number | null = null;
  let cardSurface: HTMLElement | null = null;
  let forgotBtn: HTMLButtonElement | null = null;
  let rememberBtn: HTMLButtonElement | null = null;
  let revealBtn: HTMLButtonElement | null = null;
  let wordMaskBtn: HTMLButtonElement | null = null;
  let wordAudioBtn: HTMLButtonElement | null = null;
  let sentenceAudioBtn: HTMLButtonElement | null = null;

  const wordHidden = Boolean(state.audioOnly && !state.wordRevealed && !state.revealed);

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

  const clearSentenceAutoplayTimer = () => {
    if (sentenceAutoplayTimer !== null) {
      window.clearTimeout(sentenceAutoplayTimer);
      sentenceAutoplayTimer = null;
    }
  };

  const clearTransitionTimer = () => {
    clearSentenceAutoplayTimer();
    if (transitionTimer !== null) {
      window.clearTimeout(transitionTimer);
      transitionTimer = null;
    }
  };

  let root: HTMLElement;

  const triggerAnswer = (remembered: boolean, fromSwipe = false) => {
    if (isTransitioning || state.finished || !currentCard) return;
    isTransitioning = true;
    clearSentenceAutoplayTimer();
    stopSpeaking();
    playFeedbackSound(remembered);

    const tone = remembered ? 'good' : 'bad';
    root.classList.add(`is-feedback-${tone}`);

    if (fromSwipe && cardSurface) {
      const surface = cardSurface;
      surface.classList.remove('is-swiping', 'is-snapback');
      surface.classList.add(`is-swipe-exiting-${tone}`);
      const direction = remembered ? 1 : -1;
      // Força reflow para a transição partir exatamente do pixel onde o dedo soltou
      void surface.offsetWidth;
      surface.style.transform = `translateX(${direction * 115}%) rotate(${direction * 9}deg)`;
    } else {
      cardSurface?.classList.add(`is-exiting-${tone}`);
    }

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
    if (revealBtn) revealBtn.disabled = true;
    if (wordMaskBtn) wordMaskBtn.disabled = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const baseMs = fromSwipe ? Math.round(BASE_TRANSITION_MS * 0.72) : BASE_TRANSITION_MS;
    const delay = prefersReduced ? 120 : Math.round(baseMs / getAnimationSpeed());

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

    if (event.key === ' ' || event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      clearSentenceAutoplayTimer();
      speakEnglish(currentCard.word, {
        onStart: () => wordAudioBtn?.classList.add('is-speaking'),
        onEnd: () => wordAudioBtn?.classList.remove('is-speaking'),
      });
      return;
    }

    if ((event.key === 's' || event.key === 'S') && state.revealed && currentCard.sentence) {
      event.preventDefault();
      clearSentenceAutoplayTimer();
      speakEnglish(currentCard.sentence, {
        onStart: () => sentenceAudioBtn?.classList.add('is-speaking'),
        onEnd: () => sentenceAudioBtn?.classList.remove('is-speaking'),
      });
      return;
    }

    // Atalhos de resposta funcionam antes e depois de mostrar a resposta
    if (event.key === '1' || event.key === 'ArrowLeft') {
      event.preventDefault();
      triggerAnswer(false);
      return;
    }

    if (event.key === '2' || event.key === 'ArrowRight') {
      event.preventDefault();
      triggerAnswer(true);
      return;
    }

    if ((event.key === 'r' || event.key === 'R') && wordHidden) {
      event.preventDefault();
      callbacks.onRevealWord();
      return;
    }

    if (event.key === 'Enter') {
      if (wordHidden) {
        event.preventDefault();
        callbacks.onRevealWord();
        return;
      }
      if (!state.revealed) {
        event.preventDefault();
        callbacks.onReveal();
      }
    }
  };

  window.addEventListener('keydown', handleKeyDown);

  const progressText = state.finished
    ? ''
    : `${Math.min(state.completedCount + 1, state.totalCount)} / ${state.totalCount}`;

  const audioOnlyToggle = !state.finished
    ? el(
        'button',
        {
          className: state.audioOnly
            ? 'btn-text training__mode-toggle is-active'
            : 'btn-text training__mode-toggle',
          attrs: {
            type: 'button',
            'aria-pressed': String(state.audioOnly),
            title: state.audioOnly
              ? 'Modo só áudio ativo — clique para mostrar palavras'
              : 'Treinar sem ver as palavras (só áudio)',
          },
          on: {
            click: () => {
              if (!isTransitioning) {
                callbacks.onToggleAudioOnly();
              }
            },
          },
        },
        state.audioOnly ? iconEyeOff(14) : iconEye(14),
        el('span', { text: 'Só áudio' }),
      )
    : null;

  const topBar = el(
    'header',
    { className: 'training__top' },
    el('span', { className: 'training__progress', text: progressText }),
    el(
      'div',
      { className: 'training__top-actions' },
      audioOnlyToggle,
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
    ),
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
    wordAudioBtn = speechAvailable
      ? createSpeakButton(currentCard.word, 'Ouvir palavra (Espaço)')
      : null;
    wordAudioBtn?.addEventListener('click', clearSentenceAutoplayTimer);

    let wordDisplay: HTMLElement;
    if (wordHidden) {
      wordMaskBtn = el(
        'button',
        {
          className: 'flashcard__word-mask',
          attrs: {
            type: 'button',
            'aria-label': 'Revelar palavra',
            title: 'Revelar palavra (Enter)',
          },
          on: {
            click: (event) => {
              event.stopPropagation();
              if (!isTransitioning) {
                callbacks.onRevealWord();
              }
            },
          },
        },
        el('span', { className: 'flashcard__word-mask-icon' }, iconEyeOff(34)),
        el('span', { className: 'flashcard__word-mask-label', text: 'Revelar palavra' }),
      );
      wordDisplay = wordMaskBtn;
    } else {
      wordDisplay = el('h1', {
        className:
          state.audioOnly && state.wordRevealed && !state.revealed
            ? 'flashcard__word flashcard__word--revealed'
            : 'flashcard__word',
        text: currentCard.word,
        attrs: { lang: 'en' },
      });
    }

    const wordRow = el(
      'div',
      { className: wordHidden ? 'flashcard__word-row is-masked' : 'flashcard__word-row' },
      wordDisplay,
      wordAudioBtn,
    );

    sentenceAudioBtn =
      state.revealed && currentCard.sentence && speechAvailable
        ? createSpeakButton(currentCard.sentence, 'Ouvir frase (S)', true)
        : null;
    sentenceAudioBtn?.addEventListener('click', clearSentenceAutoplayTimer);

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
                  sentenceAudioBtn,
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

    let suppressNextClick = false;

    cardSurface = el(
      'article',
      {
        className: state.revealed
          ? 'flashcard is-revealed'
          : options.isNewCard
            ? 'flashcard flashcard--enter'
            : 'flashcard',
        on: {
          click: () => {
            if (suppressNextClick) {
              suppressNextClick = false;
              return;
            }
            if (!state.revealed && !isTransitioning) {
              callbacks.onReveal();
            }
          },
        },
      },
      wordRow,
      answerBlock,
    );

    // Gesto de swipe no mobile (funciona antes e depois de revelar a resposta)
    const surface = cardSurface;
    let startX = 0;
    let startY = 0;
    let currentDx = 0;
    let swipeLocked: 'none' | 'horizontal' | 'vertical' = 'none';

    const resetSwipeVisual = (snapBack: boolean) => {
      surface.classList.remove('is-swiping', 'is-swiping-good', 'is-swiping-bad');
      if (snapBack) {
        surface.classList.add('is-snapback');
      }
      surface.style.transform = '';
    };

    surface.addEventListener(
      'touchstart',
      (event) => {
        if (isTransitioning || event.touches.length !== 1) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('button')) return;
        const touch = event.touches[0];
        if (!touch) return;
        startX = touch.clientX;
        startY = touch.clientY;
        currentDx = 0;
        swipeLocked = 'none';
        surface.classList.remove('is-snapback');
      },
      { passive: true },
    );

    surface.addEventListener(
      'touchmove',
      (event) => {
        if (isTransitioning || swipeLocked === 'vertical' || event.touches.length !== 1) return;
        const touch = event.touches[0];
        if (!touch) return;
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;

        if (swipeLocked === 'none') {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (Math.abs(dy) > Math.abs(dx)) {
            swipeLocked = 'vertical';
            return;
          }
          swipeLocked = 'horizontal';
          surface.classList.add('is-swiping');
        }

        currentDx = dx;
        const damped = Math.max(-240, Math.min(240, dx));
        const rotation = (damped * 0.032).toFixed(2);
        surface.style.transform = `translateX(${damped}px) rotate(${rotation}deg)`;
        surface.classList.toggle('is-swiping-good', damped > 24);
        surface.classList.toggle('is-swiping-bad', damped < -24);
      },
      { passive: true },
    );

    surface.addEventListener(
      'touchend',
      () => {
        if (swipeLocked !== 'horizontal' || isTransitioning) {
          swipeLocked = 'none';
          return;
        }
        const dx = currentDx;
        swipeLocked = 'none';
        currentDx = 0;
        suppressNextClick = true;

        if (Math.abs(dx) >= 76) {
          triggerAnswer(dx > 0, true);
        } else {
          resetSwipeVisual(true);
        }
      },
      { passive: true },
    );

    surface.addEventListener(
      'touchcancel',
      () => {
        swipeLocked = 'none';
        currentDx = 0;
        resetSwipeVisual(true);
      },
      { passive: true },
    );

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

    revealBtn = !state.revealed
      ? el('button', {
          className: 'btn btn--reveal',
          text: 'Mostrar resposta',
          attrs: { type: 'button', title: 'Atalho: Enter' },
          on: { click: callbacks.onReveal },
        })
      : null;

    const controls = el(
      'div',
      { className: 'training__controls-stack' },
      revealBtn,
      el('div', { className: 'training__controls' }, forgotBtn, rememberBtn),
    );

    const debugPanel = options.debugEnabled
      ? renderTrainingDebugPanel(state, options.now)
      : null;

    stage.append(cardSurface, controls);
    if (debugPanel) {
      stage.appendChild(debugPanel);
    }

    // Reproduz o áudio da palavra automaticamente assim que um novo card aparece
    if (!state.revealed && options.isNewCard && speechAvailable) {
      speakEnglish(currentCard.word, {
        silentError: true,
        onStart: () => wordAudioBtn?.classList.add('is-speaking'),
        onEnd: () => wordAudioBtn?.classList.remove('is-speaking'),
      });
    } else if (state.revealed && currentCard.sentence && speechAvailable) {
      // Ao mostrar a resposta, aguarda 1s e reproduz o áudio da frase automaticamente
      const sentenceText = currentCard.sentence;
      sentenceAutoplayTimer = window.setTimeout(() => {
        sentenceAutoplayTimer = null;
        if (isTransitioning) return;
        speakEnglish(sentenceText, {
          silentError: true,
          onStart: () => sentenceAudioBtn?.classList.add('is-speaking'),
          onEnd: () => sentenceAudioBtn?.classList.remove('is-speaking'),
        });
      }, SENTENCE_AUTOPLAY_DELAY_MS);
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
