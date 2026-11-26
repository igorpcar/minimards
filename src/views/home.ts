import { iconEdit, iconPlay, iconPlus, iconSearch, iconVolume } from '../icons';
import { isSpeechSupported, speakEnglish } from '../speech';
import type { Card } from '../types';
import { el } from '../utils';

export interface HomeViewCallbacks {
  onCreateClick: () => void;
  onEditClick: (card: Card) => void;
  onStartTraining: () => void;
  onSearchChange: (query: string) => void;
}

function createAudioButton(text: string, label: string, compact = false): HTMLButtonElement {
  const btn = el(
    'button',
    {
      className: compact ? 'icon-btn icon-btn--xs' : 'icon-btn',
      attrs: {
        type: 'button',
        'aria-label': label,
        title: label,
      },
      on: {
        click: (event) => {
          event.stopPropagation();
          speakEnglish(text, {
            onStart: () => btn.classList.add('is-speaking'),
            onEnd: () => btn.classList.remove('is-speaking'),
          });
        },
      },
    },
    iconVolume(compact ? 13 : 15),
  );
  return btn;
}

function renderCardRow(card: Card, onEditClick: (card: Card) => void): HTMLLIElement {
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
          speechAvailable ? createAudioButton(card.sentence, 'Ouvir frase', true) : null,
        ),
        card.sentenceTranslation
          ? el('p', {
              className: 'card-row__sentence-translation',
              text: card.sentenceTranslation,
            })
          : null,
      )
    : null;

  const actions = el(
    'div',
    { className: 'card-row__actions' },
    speechAvailable ? createAudioButton(card.word, 'Ouvir palavra') : null,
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
  );

  return el(
    'li',
    { className: 'card-row' },
    el('div', { className: 'card-row__content' }, wordLine, sentenceBlock),
    actions,
  );
}

export function renderHomeView(
  cards: Card[],
  searchQuery: string,
  callbacks: HomeViewCallbacks,
): HTMLElement {
  const hasCards = cards.length > 0;

  const headerActions = el(
    'div',
    { className: 'header__actions' },
    el(
      'button',
      {
        className: 'btn btn--ghost',
        attrs: { type: 'button' },
        on: { click: callbacks.onCreateClick },
      },
      iconPlus(15),
      el('span', { text: 'Novo card' }),
    ),
    hasCards
      ? el(
          'button',
          {
            className: 'btn btn--primary',
            attrs: { type: 'button' },
            on: { click: callbacks.onStartTraining },
          },
          iconPlay(13),
          el('span', { text: 'Treinar' }),
        )
      : null,
  );

  const header = el(
    'header',
    { className: 'header' },
    el(
      'div',
      { className: 'brand' },
      el('h1', { className: 'brand__name', text: 'minimards' }),
    ),
    headerActions,
  );

  const main = el('main', { className: 'home__main' });

  if (!hasCards) {
    main.appendChild(
      el(
        'section',
        { className: 'empty-state' },
        el('p', { className: 'empty-state__title', text: 'Nenhum card cadastrado' }),
        el('p', {
          className: 'empty-state__desc',
          text: 'Adicione palavras em inglês com tradução e frase opcional para começar a praticar.',
        }),
        el(
          'button',
          {
            className: 'btn btn--primary',
            attrs: { type: 'button' },
            on: { click: callbacks.onCreateClick },
          },
          iconPlus(15),
          el('span', { text: 'Adicionar primeiro card' }),
        ),
      ),
    );
  } else {
    const countLabel = el('span', { className: 'toolbar__count' });
    const listContainer = el('div', { className: 'card-list-wrap' });

    const renderFilteredList = (query: string) => {
      const normalized = query.trim().toLowerCase();
      const filtered = normalized
        ? cards.filter(
            (c) =>
              c.word.toLowerCase().includes(normalized) ||
              c.translation.toLowerCase().includes(normalized) ||
              (c.sentence?.toLowerCase().includes(normalized) ?? false) ||
              (c.sentenceTranslation?.toLowerCase().includes(normalized) ?? false),
          )
        : cards;

      countLabel.textContent =
        normalized && filtered.length !== cards.length
          ? `${filtered.length} de ${cards.length}`
          : `${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`;

      listContainer.replaceChildren();

      if (filtered.length === 0) {
        listContainer.appendChild(
          el('p', {
            className: 'no-results',
            text: 'Nenhum card encontrado.',
          }),
        );
        return;
      }

      const list = el(
        'ul',
        { className: 'card-list' },
        ...filtered.map((card) => renderCardRow(card, callbacks.onEditClick)),
      );
      listContainer.appendChild(list);
    };

    const searchInput = el('input', {
      className: 'search-input',
      attrs: {
        type: 'search',
        placeholder: 'Filtrar cards...',
        value: searchQuery,
        'aria-label': 'Filtrar cards',
      },
      on: {
        input: (event) => {
          const value = (event.target as HTMLInputElement).value;
          callbacks.onSearchChange(value);
          renderFilteredList(value);
        },
      },
    });

    const toolbar = el(
      'div',
      { className: 'toolbar' },
      el('label', { className: 'search-box' }, iconSearch(14), searchInput),
      countLabel,
    );

    renderFilteredList(searchQuery);
    main.append(toolbar, listContainer);
  }

  return el('div', { className: 'shell' }, header, main);
}
