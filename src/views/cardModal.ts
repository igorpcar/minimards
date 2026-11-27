import { fetchExampleSentences } from '../examples';
import { iconClose, iconRefresh, iconTrash } from '../icons';
import { translateEnToPt } from '../translate';
import type { Card, CardInput } from '../types';
import { el } from '../utils';

export interface CardModalCallbacks {
  onSave: (input: CardInput, existingId?: string) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

interface SuggestibleField<T extends HTMLInputElement | HTMLTextAreaElement> {
  wrapper: HTMLElement;
  input: T;
  isSuggestion: () => boolean;
  isLocked: () => boolean;
  setSuggestion: (value: string) => void;
  clearSuggestionOnly: () => void;
  setLoading: (loading: boolean) => void;
  setRefreshDisabled: (disabled: boolean) => void;
  unlock: () => void;
}

function createSuggestibleField<T extends HTMLInputElement | HTMLTextAreaElement>(options: {
  id: string;
  label: string;
  optional?: boolean;
  input: T;
  initialValue: string;
  refreshTitle: string;
  onUserInput?: () => void;
  onClear?: () => void;
  onRefresh: () => void;
}): SuggestibleField<T> {
  const { input, initialValue } = options;
  let suggestionActive = false;
  let userLocked = initialValue.trim().length > 0;
  let loading = false;

  input.value = initialValue;

  const badge = el('span', {
    className: 'field__badge',
    text: 'sugestão',
    attrs: { hidden: true },
  });

  const syncVisuals = () => {
    input.classList.toggle('is-suggestion', suggestionActive);
    badge.hidden = !suggestionActive;
    clearBtn.disabled = input.value.length === 0;
  };

  const clearBtn = el(
    'button',
    {
      className: 'field-action-btn',
      attrs: {
        type: 'button',
        'aria-label': `Limpar ${options.label.toLowerCase()}`,
        title: 'Limpar',
        disabled: initialValue.length === 0,
      },
      on: {
        click: () => {
          suggestionActive = false;
          userLocked = true;
          input.value = '';
          syncVisuals();
          options.onClear?.();
          input.focus();
        },
      },
    },
    iconClose(14),
  );

  const refreshBtn = el(
    'button',
    {
      className: 'field-action-btn',
      attrs: {
        type: 'button',
        'aria-label': options.refreshTitle,
        title: options.refreshTitle,
      },
      on: {
        click: () => {
          if (loading) return;
          userLocked = false;
          options.onRefresh();
        },
      },
    },
    iconRefresh(14),
  );

  input.addEventListener('input', () => {
    suggestionActive = false;
    userLocked = true;
    syncVisuals();
    options.onUserInput?.();
  });

  const labelEl = el(
    'div',
    { className: 'field__label-row' },
    el(
      'label',
      { className: 'field__label', attrs: { for: options.id } },
      options.label,
      options.optional
        ? el('span', { className: 'field__optional', text: ' (opcional)' })
        : null,
    ),
    badge,
  );

  const controlRow = el(
    'div',
    { className: 'field__control' },
    input,
    el('div', { className: 'field__actions' }, clearBtn, refreshBtn),
  );

  const wrapper = el('div', { className: 'field' }, labelEl, controlRow);

  return {
    wrapper,
    input,
    isSuggestion: () => suggestionActive,
    isLocked: () => userLocked,
    setSuggestion: (value: string) => {
      input.value = value;
      suggestionActive = value.trim().length > 0;
      userLocked = false;
      syncVisuals();
    },
    clearSuggestionOnly: () => {
      if (!suggestionActive) return;
      input.value = '';
      suggestionActive = false;
      syncVisuals();
    },
    setLoading: (nextLoading: boolean) => {
      loading = nextLoading;
      refreshBtn.classList.toggle('is-spinning', nextLoading);
      if (nextLoading) {
        refreshBtn.setAttribute('aria-busy', 'true');
      } else {
        refreshBtn.removeAttribute('aria-busy');
      }
    },
    setRefreshDisabled: (disabled: boolean) => {
      refreshBtn.disabled = disabled;
    },
    unlock: () => {
      userLocked = false;
    },
  };
}

export function renderCardModal(
  card: Card | null,
  callbacks: CardModalCallbacks,
): { element: HTMLElement; cleanup: () => void; focus: () => void } {
  const isEditing = card !== null;
  let confirmingDelete = false;

  let wordDebounce: number | null = null;
  let sentenceDebounce: number | null = null;
  let wordTransAbort: AbortController | null = null;
  let exampleAbort: AbortController | null = null;
  let sentenceTransAbort: AbortController | null = null;

  let wordTransReqId = 0;
  let exampleReqId = 0;
  let sentenceTransReqId = 0;

  let cachedExamplesWord = '';
  let cachedExamples: string[] = [];
  let cachedExampleIndex = 0;

  const clearTimersAndAborts = () => {
    if (wordDebounce !== null) {
      window.clearTimeout(wordDebounce);
      wordDebounce = null;
    }
    if (sentenceDebounce !== null) {
      window.clearTimeout(sentenceDebounce);
      sentenceDebounce = null;
    }
    wordTransAbort?.abort();
    exampleAbort?.abort();
    sentenceTransAbort?.abort();
    wordTransAbort = null;
    exampleAbort = null;
    sentenceTransAbort = null;
  };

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

  const syncRefreshAvailability = () => {
    const hasWord = wordInput.value.trim().length >= 2;
    const hasSentence = sentenceInput.value.trim().length >= 2;
    translationField.setRefreshDisabled(!hasWord);
    sentenceField.setRefreshDisabled(!hasWord || wordInput.value.trim().split(/\s+/).length > 4);
    sentenceTranslationField.setRefreshDisabled(!hasSentence);
  };

  const fetchWordTranslation = (force: boolean) => {
    const word = wordInput.value.trim();
    wordTransAbort?.abort();
    wordTransAbort = null;

    if (word.length < 2) {
      translationField.setLoading(false);
      translationField.clearSuggestionOnly();
      return;
    }

    if (!force && translationField.isLocked()) return;

    const reqId = ++wordTransReqId;
    wordTransAbort = new AbortController();
    translationField.setLoading(true);

    void translateEnToPt(word, {
      includeAlternatives: true,
      bypassCache: force,
      signal: wordTransAbort.signal,
    })
      .then((result) => {
        if (reqId !== wordTransReqId) return;
        translationField.setLoading(false);
        if (!result) return;
        if (!force && translationField.isLocked()) return;
        const suggestion = [result.primary, ...result.alternatives].join(', ');
        translationField.setSuggestion(suggestion);
      })
      .catch((error: unknown) => {
        if (reqId !== wordTransReqId) return;
        translationField.setLoading(false);
        if (error instanceof DOMException && error.name === 'AbortError') return;
      });
  };

  const fetchSentenceTranslation = (force: boolean) => {
    const sentence = sentenceInput.value.trim();
    sentenceTransAbort?.abort();
    sentenceTransAbort = null;

    if (sentence.length < 2) {
      sentenceTranslationField.setLoading(false);
      sentenceTranslationField.clearSuggestionOnly();
      return;
    }

    if (!force && sentenceTranslationField.isLocked()) return;

    const reqId = ++sentenceTransReqId;
    sentenceTransAbort = new AbortController();
    sentenceTranslationField.setLoading(true);

    void translateEnToPt(sentence, {
      includeAlternatives: false,
      bypassCache: force,
      signal: sentenceTransAbort.signal,
    })
      .then((result) => {
        if (reqId !== sentenceTransReqId) return;
        sentenceTranslationField.setLoading(false);
        if (!result) return;
        if (!force && sentenceTranslationField.isLocked()) return;
        sentenceTranslationField.setSuggestion(result.primary);
      })
      .catch((error: unknown) => {
        if (reqId !== sentenceTransReqId) return;
        sentenceTranslationField.setLoading(false);
        if (error instanceof DOMException && error.name === 'AbortError') return;
      });
  };

  const applyExampleSentence = (sentence: string) => {
    sentenceField.setSuggestion(sentence);
    syncRefreshAvailability();
    if (!sentenceTranslationField.isLocked() || sentenceTranslationField.isSuggestion()) {
      sentenceTranslationField.unlock();
      fetchSentenceTranslation(false);
    }
  };

  const fetchExample = (forceCycle: boolean) => {
    const word = wordInput.value.trim();
    const wordKey = word.toLowerCase();

    if (word.length < 2 || word.split(/\s+/).length > 4) {
      exampleAbort?.abort();
      exampleAbort = null;
      sentenceField.setLoading(false);
      sentenceField.clearSuggestionOnly();
      sentenceTranslationField.clearSuggestionOnly();
      return;
    }

    if (!forceCycle && sentenceField.isLocked()) return;

    if (forceCycle && cachedExamplesWord === wordKey && cachedExamples.length > 1) {
      cachedExampleIndex = (cachedExampleIndex + 1) % cachedExamples.length;
      const next = cachedExamples[cachedExampleIndex];
      if (next) {
        applyExampleSentence(next);
        return;
      }
    }

    exampleAbort?.abort();
    const reqId = ++exampleReqId;
    exampleAbort = new AbortController();
    sentenceField.setLoading(true);

    void fetchExampleSentences(word, {
      bypassCache: forceCycle && cachedExamples.length <= 1,
      signal: exampleAbort.signal,
    })
      .then((list) => {
        if (reqId !== exampleReqId) return;
        sentenceField.setLoading(false);
        cachedExamplesWord = wordKey;
        cachedExamples = list;
        cachedExampleIndex = 0;

        const first = list[0];
        if (!first) return;
        if (!forceCycle && sentenceField.isLocked()) return;
        applyExampleSentence(first);
      })
      .catch((error: unknown) => {
        if (reqId !== exampleReqId) return;
        sentenceField.setLoading(false);
        if (error instanceof DOMException && error.name === 'AbortError') return;
      });
  };

  const translationField = createSuggestibleField({
    id: 'card-translation',
    label: 'Tradução',
    input: translationInput,
    initialValue: card?.translation ?? '',
    refreshTitle: 'Sugerir tradução',
    onRefresh: () => fetchWordTranslation(true),
  });

  const sentenceField = createSuggestibleField({
    id: 'card-sentence',
    label: 'Frase',
    optional: true,
    input: sentenceInput,
    initialValue: card?.sentence ?? '',
    refreshTitle: 'Sugerir outra frase',
    onUserInput: () => {
      syncRefreshAvailability();
      if (sentenceDebounce !== null) window.clearTimeout(sentenceDebounce);
      sentenceDebounce = window.setTimeout(() => {
        sentenceDebounce = null;
        fetchSentenceTranslation(false);
      }, 500);
    },
    onClear: () => {
      syncRefreshAvailability();
      sentenceTranslationField.clearSuggestionOnly();
    },
    onRefresh: () => fetchExample(true),
  });

  const sentenceTranslationField = createSuggestibleField({
    id: 'card-sentence-translation',
    label: 'Tradução da frase',
    optional: true,
    input: sentenceTranslationInput,
    initialValue: card?.sentenceTranslation ?? '',
    refreshTitle: 'Sugerir tradução da frase',
    onRefresh: () => fetchSentenceTranslation(true),
  });

  wordInput.addEventListener('input', () => {
    syncRefreshAvailability();
    if (wordDebounce !== null) window.clearTimeout(wordDebounce);

    const word = wordInput.value.trim();
    if (word.length < 2) {
      wordTransAbort?.abort();
      exampleAbort?.abort();
      sentenceTransAbort?.abort();
      translationField.setLoading(false);
      sentenceField.setLoading(false);
      sentenceTranslationField.setLoading(false);
      translationField.clearSuggestionOnly();
      sentenceField.clearSuggestionOnly();
      sentenceTranslationField.clearSuggestionOnly();
      return;
    }

    wordDebounce = window.setTimeout(() => {
      wordDebounce = null;
      fetchWordTranslation(false);
      fetchExample(false);
    }, 440);
  });

  syncRefreshAvailability();

  if (card?.word && !card.sentence) {
    fetchExample(false);
  } else if (card?.sentence && !card.sentenceTranslation) {
    fetchSentenceTranslation(false);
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
    translationField.wrapper,
    sentenceField.wrapper,
    sentenceTranslationField.wrapper,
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
      className: 'modal modal--card',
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
      clearTimersAndAborts();
      window.removeEventListener('keydown', handleKeyDown);
    },
    focus: () => {
      wordInput.focus();
      wordInput.setSelectionRange(wordInput.value.length, wordInput.value.length);
    },
  };
}
