import { el } from '../../utils/dom';
import { iconClose, iconRefresh } from '../icons';

export interface SuggestibleField<T extends HTMLInputElement | HTMLTextAreaElement> {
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

export interface SuggestibleFieldOptions<T extends HTMLInputElement | HTMLTextAreaElement> {
  id: string;
  label: string;
  optional?: boolean;
  input: T;
  initialValue: string;
  refreshTitle: string;
  onUserInput?: () => void;
  onClear?: () => void;
  onRefresh: () => void;
}

export function createSuggestibleField<T extends HTMLInputElement | HTMLTextAreaElement>(
  options: SuggestibleFieldOptions<T>,
): SuggestibleField<T> {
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
