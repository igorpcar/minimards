import { iconClose, iconTrash } from '../icons';
import type { Card, CardInput } from '../types';
import { el } from '../utils';

export interface CardModalCallbacks {
  onSave: (input: CardInput, existingId?: string) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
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
    ),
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
    },
    focus: () => {
      wordInput.focus();
      wordInput.setSelectionRange(wordInput.value.length, wordInput.value.length);
    },
  };
}
