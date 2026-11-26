import { fetchExampleSentences } from '../examples';
import { iconClose, iconRefresh, iconTrash } from '../icons';
import { translateEnToPt, type TranslationResult } from '../translate';
import type { Card, CardInput } from '../types';
import { el } from '../utils';

export interface CardModalCallbacks {
  onSave: (input: CardInput, existingId?: string) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

interface SuggestionController {
  container: HTMLElement;
  trigger: (sourceText: string) => void;
  syncSelection: () => void;
  cleanup: () => void;
}

function createSuggestionController(options: {
  targetInput: HTMLInputElement | HTMLTextAreaElement;
  includeAlternatives: boolean;
  delayMs: number;
  multiline?: boolean;
}): SuggestionController {
  const { targetInput, includeAlternatives, delayMs, multiline = false } = options;
  const container = el('div', {
    className: multiline ? 'suggestion-bar suggestion-bar--multiline' : 'suggestion-bar',
    attrs: { hidden: true, 'aria-live': 'polite' },
  });

  let debounceTimer: number | null = null;
  let abortController: AbortController | null = null;
  let lastResult: TranslationResult | null = null;
  let requestId = 0;

  const cancelPending = () => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
  };

  const renderSuggestions = (result: TranslationResult) => {
    lastResult = result;
    const suggestion = [result.primary, ...result.alternatives].join(', ');
    const isApplied = targetInput.value.trim().toLowerCase() === suggestion.toLowerCase();

    container.replaceChildren(
      el('span', { className: 'suggestion-bar__label', text: 'Sugestão:' }),
      el('button', {
        className: isApplied ? 'suggestion-chip is-applied' : 'suggestion-chip',
        text: suggestion,
        attrs: {
          type: 'button',
          title: 'Clique para usar esta tradução',
        },
        on: {
          click: () => {
            targetInput.value = suggestion;
            targetInput.dispatchEvent(new Event('input', { bubbles: true }));
            targetInput.focus();
            renderSuggestions(result);
          },
        },
      }),
    );
    container.hidden = false;
  };

  const syncSelection = () => {
    if (lastResult && !container.hidden) {
      renderSuggestions(lastResult);
    }
  };

  const trigger = (sourceText: string) => {
    cancelPending();
    const cleaned = sourceText.trim();

    if (cleaned.length < 2) {
      lastResult = null;
      container.replaceChildren();
      container.hidden = true;
      return;
    }

    const currentRequest = ++requestId;
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      abortController = new AbortController();

      container.replaceChildren(
        el('span', { className: 'suggestion-bar__status', text: 'Buscando tradução...' }),
      );
      container.hidden = false;

      void translateEnToPt(cleaned, {
        includeAlternatives,
        signal: abortController.signal,
      })
        .then((result) => {
          if (currentRequest !== requestId) return;
          if (!result) {
            lastResult = null;
            container.replaceChildren();
            container.hidden = true;
            return;
          }
          renderSuggestions(result);
        })
        .catch((error: unknown) => {
          if (currentRequest !== requestId) return;
          if (error instanceof DOMException && error.name === 'AbortError') return;
          lastResult = null;
          container.replaceChildren();
          container.hidden = true;
        });
    }, delayMs);
  };

  return {
    container,
    trigger,
    syncSelection,
    cleanup: cancelPending,
  };
}

function createExampleSuggestionController(options: {
  targetInput: HTMLTextAreaElement;
  delayMs: number;
}): SuggestionController {
  const { targetInput, delayMs } = options;
  const container = el('div', {
    className: 'suggestion-bar suggestion-bar--multiline',
    attrs: { hidden: true, 'aria-live': 'polite' },
  });

  let debounceTimer: number | null = null;
  let abortController: AbortController | null = null;
  let examples: string[] = [];
  let activeIndex = 0;
  let requestId = 0;

  const cancelPending = () => {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
  };

  const renderCurrent = () => {
    const current = examples[activeIndex];
    if (!current) {
      container.replaceChildren();
      container.hidden = true;
      return;
    }

    const isApplied = targetInput.value.trim().toLowerCase() === current.toLowerCase();

    const nextButton =
      examples.length > 1
        ? el(
            'button',
            {
              className: 'suggestion-next',
              attrs: {
                type: 'button',
                title: `Ver outra frase (${activeIndex + 1}/${examples.length})`,
                'aria-label': 'Ver outra sugestão de frase',
              },
              on: {
                click: () => {
                  activeIndex = (activeIndex + 1) % examples.length;
                  renderCurrent();
                },
              },
            },
            iconRefresh(12),
          )
        : null;

    container.replaceChildren(
      el('span', { className: 'suggestion-bar__label', text: 'Sugestão:' }),
      el('button', {
        className: isApplied ? 'suggestion-chip is-applied' : 'suggestion-chip',
        text: current,
        attrs: {
          type: 'button',
          lang: 'en',
          title: 'Clique para usar esta frase',
        },
        on: {
          click: () => {
            targetInput.value = current;
            targetInput.dispatchEvent(new Event('input', { bubbles: true }));
            targetInput.focus();
            renderCurrent();
          },
        },
      }),
      ...(nextButton ? [nextButton] : []),
    );
    container.hidden = false;
  };

  const syncSelection = () => {
    if (examples.length > 0 && !container.hidden) {
      renderCurrent();
    }
  };

  const trigger = (wordText: string) => {
    cancelPending();
    const cleaned = wordText.trim();

    if (cleaned.length < 2 || cleaned.split(/\s+/).length > 4) {
      examples = [];
      activeIndex = 0;
      container.replaceChildren();
      container.hidden = true;
      return;
    }

    const currentRequest = ++requestId;
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      abortController = new AbortController();

      container.replaceChildren(
        el('span', { className: 'suggestion-bar__status', text: 'Buscando frase...' }),
      );
      container.hidden = false;

      void fetchExampleSentences(cleaned, { signal: abortController.signal })
        .then((list) => {
          if (currentRequest !== requestId) return;
          examples = list;
          activeIndex = 0;
          renderCurrent();
        })
        .catch((error: unknown) => {
          if (currentRequest !== requestId) return;
          if (error instanceof DOMException && error.name === 'AbortError') return;
          examples = [];
          activeIndex = 0;
          container.replaceChildren();
          container.hidden = true;
        });
    }, delayMs);
  };

  return {
    container,
    trigger,
    syncSelection,
    cleanup: cancelPending,
  };
}

export function renderCardModal(
  card: Card | null,
  callbacks: CardModalCallbacks,
): { element: HTMLElement; cleanup: () => void; focus: () => void } {
  const isEditing = card !== null;
  let confirmingDelete = false;

  const wordInput = el('input', {
    className: 'field__input',
    attrs: {
      id: 'card-word',
      name: 'word',
      type: 'text',
      required: true,
      autocomplete: 'off',
      spellcheck: 'true',
      lang: 'en',
      placeholder: 'ex: resilient',
      value: card?.word ?? '',
    },
  });

  const translationInput = el('input', {
    className: 'field__input',
    attrs: {
      id: 'card-translation',
      name: 'translation',
      type: 'text',
      required: true,
      autocomplete: 'off',
      lang: 'pt-BR',
      placeholder: 'ex: resiliente',
      value: card?.translation ?? '',
    },
  });

  const sentenceInput = el('textarea', {
    className: 'field__input field__textarea',
    attrs: {
      id: 'card-sentence',
      name: 'sentence',
      rows: '2',
      lang: 'en',
      spellcheck: 'true',
      placeholder: 'ex: She stayed resilient through every challenge.',
    },
  });
  sentenceInput.value = card?.sentence ?? '';

  const sentenceTranslationInput = el('textarea', {
    className: 'field__input field__textarea',
    attrs: {
      id: 'card-sentence-translation',
      name: 'sentenceTranslation',
      rows: '2',
      lang: 'pt-BR',
      placeholder: 'ex: Ela permaneceu resiliente em todos os desafios.',
    },
  });
  sentenceTranslationInput.value = card?.sentenceTranslation ?? '';

  const wordSuggestion = createSuggestionController({
    targetInput: translationInput,
    includeAlternatives: true,
    delayMs: 420,
  });

  const exampleSuggestion = createExampleSuggestionController({
    targetInput: sentenceInput,
    delayMs: 480,
  });

  const sentenceSuggestion = createSuggestionController({
    targetInput: sentenceTranslationInput,
    includeAlternatives: false,
    delayMs: 520,
    multiline: true,
  });

  const sentenceTranslationField = el(
    'div',
    {
      className: 'field field--nested',
      attrs: {
        hidden: !card?.sentence && !card?.sentenceTranslation,
      },
    },
    el(
      'label',
      { className: 'field__label', attrs: { for: 'card-sentence-translation' } },
      'Tradução da frase ',
      el('span', { className: 'field__optional', text: '(opcional)' }),
    ),
    sentenceTranslationInput,
    sentenceSuggestion.container,
  );

  wordInput.addEventListener('input', () => {
    wordSuggestion.trigger(wordInput.value);
    exampleSuggestion.trigger(wordInput.value);
  });

  translationInput.addEventListener('input', () => {
    wordSuggestion.syncSelection();
  });

  sentenceInput.addEventListener('input', () => {
    const hasSentence = sentenceInput.value.trim().length > 0;
    sentenceTranslationField.hidden = !hasSentence;
    exampleSuggestion.syncSelection();
    sentenceSuggestion.trigger(sentenceInput.value);
  });

  sentenceTranslationInput.addEventListener('input', () => {
    sentenceSuggestion.syncSelection();
  });

  if (card?.word && !card.sentence) {
    exampleSuggestion.trigger(card.word);
  }

  if (card?.sentence && !card.sentenceTranslation) {
    sentenceSuggestion.trigger(card.sentence);
  }

  const errorText = el('p', {
    className: 'form-error',
    attrs: { role: 'alert', hidden: true },
  });

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      callbacks.onClose();
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  let deleteButton: HTMLButtonElement | null = null;
  if (isEditing && card && callbacks.onDelete) {
    const deleteLabel = el('span', { text: 'Excluir' });
    deleteButton = el(
      'button',
      {
        className: 'btn btn--danger-ghost',
        attrs: { type: 'button' },
        on: {
          click: () => {
            if (!confirmingDelete) {
              confirmingDelete = true;
              deleteLabel.textContent = 'Confirmar';
              deleteButton?.classList.add('is-confirming');
              return;
            }
            callbacks.onDelete?.(card.id);
          },
        },
      },
      iconTrash(14),
      deleteLabel,
    );
  }

  const form = el(
    'form',
    {
      className: 'modal__form',
      attrs: { novalidate: true },
      on: {
        submit: (event) => {
          event.preventDefault();
          const word = wordInput.value.trim();
          const translation = translationInput.value.trim();
          const sentence = sentenceInput.value.trim();
          const sentenceTranslation = sentenceTranslationInput.value.trim();

          if (!word || !translation) {
            errorText.textContent = 'Preencha a palavra e a tradução.';
            errorText.hidden = false;
            (!word ? wordInput : translationInput).focus();
            return;
          }

          errorText.hidden = true;
          callbacks.onSave(
            {
              word,
              translation,
              sentence: sentence || undefined,
              sentenceTranslation: sentence && sentenceTranslation ? sentenceTranslation : undefined,
            },
            card?.id,
          );
        },
      },
    },
    el(
      'div',
      { className: 'field' },
      el('label', { className: 'field__label', text: 'Palavra', attrs: { for: 'card-word' } }),
      wordInput,
    ),
    el(
      'div',
      { className: 'field' },
      el('label', {
        className: 'field__label',
        text: 'Tradução',
        attrs: { for: 'card-translation' },
      }),
      translationInput,
      wordSuggestion.container,
    ),
    el(
      'div',
      { className: 'field' },
      el(
        'label',
        { className: 'field__label', attrs: { for: 'card-sentence' } },
        'Frase ',
        el('span', { className: 'field__optional', text: '(opcional)' }),
      ),
      sentenceInput,
      exampleSuggestion.container,
    ),
    sentenceTranslationField,
    errorText,
    el(
      'div',
      { className: 'modal__footer' },
      el('div', { className: 'modal__footer-left' }, deleteButton),
      el(
        'div',
        { className: 'modal__footer-right' },
        el('button', {
          className: 'btn btn--ghost',
          text: 'Cancelar',
          attrs: { type: 'button' },
          on: { click: callbacks.onClose },
        }),
        el('button', {
          className: 'btn btn--primary',
          text: isEditing ? 'Salvar' : 'Adicionar',
          attrs: { type: 'submit' },
        }),
      ),
    ),
  );

  const dialog = el(
    'div',
    {
      className: 'modal',
      attrs: {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'modal-title',
      },
      on: {
        click: (event) => event.stopPropagation(),
      },
    },
    el(
      'div',
      { className: 'modal__header' },
      el('h2', {
        className: 'modal__title',
        text: isEditing ? 'Editar card' : 'Novo card',
        attrs: { id: 'modal-title' },
      }),
      el(
        'button',
        {
          className: 'icon-btn',
          attrs: { type: 'button', 'aria-label': 'Fechar' },
          on: { click: callbacks.onClose },
        },
        iconClose(16),
      ),
    ),
    form,
  );

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      on: {
        click: callbacks.onClose,
      },
    },
    dialog,
  );

  return {
    element: backdrop,
    cleanup: () => {
      window.removeEventListener('keydown', handleKeyDown);
      wordSuggestion.cleanup();
      exampleSuggestion.cleanup();
      sentenceSuggestion.cleanup();
    },
    focus: () => {
      wordInput.focus();
      wordInput.setSelectionRange(wordInput.value.length, wordInput.value.length);
    },
  };
}
