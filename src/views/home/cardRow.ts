import { formatShortDueLabel } from '../../core/srs';
import { formatCardDebugLine } from '../../debug/debugState';
import { isSpeechSupported } from '../../services/speech';
import type { Card } from '../../types';
import { createAudioButton } from '../../ui/components/audioButton';
import { iconEdit, iconTrash } from '../../ui/icons';
import { el } from '../../utils/dom';

export interface CardRowOptions {
  now: number;
  debugEnabled: boolean;
}

function createDeleteButton(
  card: Card,
  onDeleteClick: (card: Card) => void,
  onConfirmStart: (resetSelf: () => void) => void,
): HTMLButtonElement {
  let confirming = false;
  let resetTimer: number | null = null;
  const confirmLabel = el('span', { text: 'Excluir?' });

  const reset = () => {
    if (resetTimer !== null) {
      window.clearTimeout(resetTimer);
      resetTimer = null;
    }
    if (!confirming) return;
    confirming = false;
    btn.classList.remove('is-confirming');
    btn.setAttribute('aria-label', `Excluir ${card.word}`);
    btn.setAttribute('title', 'Excluir');
    if (confirmLabel.parentNode === btn) {
      btn.removeChild(confirmLabel);
    }
  };

  const btn = el(
    'button',
    {
      className: 'icon-btn icon-btn--danger',
      attrs: {
        type: 'button',
        'aria-label': `Excluir ${card.word}`,
        title: 'Excluir',
      },
      on: {
        click: (event) => {
          event.stopPropagation();
          if (!confirming) {
            onConfirmStart(reset);
            confirming = true;
            btn.classList.add('is-confirming');
            btn.setAttribute('aria-label', `Confirmar exclusão de ${card.word}`);
            btn.setAttribute('title', 'Clique novamente para excluir');
            btn.appendChild(confirmLabel);
            resetTimer = window.setTimeout(reset, 3500);
            return;
          }
          reset();
          onDeleteClick(card);
        },
        blur: () => {
          reset();
        },
      },
    },
    iconTrash(15),
  );

  return btn;
}

export function renderCardRow(
  card: Card,
  onEditClick: (card: Card) => void,
  onDeleteClick: (card: Card) => void,
  onConfirmStart: (resetSelf: () => void) => void,
  options: CardRowOptions,
): HTMLLIElement {
  const speechAvailable = isSpeechSupported();

  const wordLine = el(
    'div',
    { className: 'card-row__word-line' },
    el('span', { className: 'card-row__word', text: card.word, attrs: { lang: 'en' } }),
    el('span', { className: 'card-row__sep', text: '·', attrs: { 'aria-hidden': 'true' } }),
    el('span', { className: 'card-row__translation', text: card.translation }),
  );

  const sentenceBlock = card.sentence
    ? el(
        'div',
        { className: 'card-row__sentence-block' },
        el(
          'div',
          { className: 'card-row__sentence-line' },
          el('p', {
            className: 'card-row__sentence',
            text: card.sentence,
            attrs: { lang: 'en' },
          }),
          speechAvailable
            ? createAudioButton(card.sentence, { label: 'Ouvir frase', compact: true })
            : null,
        ),
        card.sentenceTranslation
          ? el('p', {
              className: 'card-row__sentence-translation',
              text: card.sentenceTranslation,
            })
          : null,
      )
    : null;

  const debugLine = options.debugEnabled
    ? el('p', {
        className: 'card-row__debug',
        text: formatCardDebugLine(card, options.now),
      })
    : null;

  const dueLabel = formatShortDueLabel(card, options.now);

  const actions = el(
    'div',
    { className: 'card-row__actions' },
    dueLabel
      ? el('span', {
          className: 'card-row__due',
          text: dueLabel,
          attrs: { title: 'Próxima revisão agendada' },
        })
      : null,
    speechAvailable ? createAudioButton(card.word, { label: 'Ouvir palavra' }) : null,
    el(
      'button',
      {
        className: 'icon-btn',
        attrs: {
          type: 'button',
          'aria-label': `Editar ${card.word}`,
          title: 'Editar',
        },
        on: {
          click: () => onEditClick(card),
        },
      },
      iconEdit(15),
    ),
    createDeleteButton(card, onDeleteClick, onConfirmStart),
  );

  return el(
    'li',
    { className: 'card-row' },
    el('div', { className: 'card-row__content' }, wordLine, sentenceBlock, debugLine),
    actions,
  );
}
