import { formatCardDebugLine } from '../debug';
import {
  iconBrandLogo,
  iconChevronLeft,
  iconChevronRight,
  iconCloud,
  iconEdit,
  iconPlay,
  iconPlus,
  iconSearch,
  iconVolume,
} from '../icons';
import { isSpeechSupported, speakEnglish } from '../speech';
import { formatShortDueLabel, getDueCards } from '../srs';
import type { Card, SyncState, TrainingMode } from '../types';
import { el } from '../utils';

const CARDS_PER_PAGE = 6;

export interface HomeViewCallbacks {
  onCreateClick: () => void;
  onEditClick: (card: Card) => void;
  onStartTraining: (mode: TrainingMode) => void;
  onOpenSync: () => void;
  onSearchChange: (query: string) => void;
  onPageChange: (page: number) => void;
}

export interface HomeViewOptions {
  now: number;
  debugEnabled: boolean;
  sync: SyncState;
  page: number;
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

function renderCardRow(
  card: Card,
  onEditClick: (card: Card) => void,
  options: HomeViewOptions,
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
    el('div', { className: 'card-row__content' }, wordLine, sentenceBlock, debugLine),
    actions,
  );
}

export function renderHomeView(
  cards: Card[],
  searchQuery: string,
  callbacks: HomeViewCallbacks,
  options: HomeViewOptions,
): HTMLElement {
  const hasCards = cards.length > 0;
  const dueCount = getDueCards(cards, options.now).length;

  const trainButton = hasCards
    ? dueCount > 0
      ? el(
          'button',
          {
            className: 'btn btn--primary',
            attrs: { type: 'button' },
            on: { click: () => callbacks.onStartTraining('due') },
          },
          iconPlay(13),
          el('span', { text: 'Treinar' }),
          el('span', { className: 'btn__badge', text: String(dueCount) }),
        )
      : el(
          'button',
          {
            className: 'btn btn--ghost',
            attrs: {
              type: 'button',
              title: 'Todos os cards revisados hoje. Clique para praticar todos mesmo assim.',
            },
            on: { click: () => callbacks.onStartTraining('all') },
          },
          iconPlay(13),
          el('span', { text: 'Praticar todos' }),
        )
    : null;

  const syncTitle =
    options.sync.status === 'syncing'
      ? 'Sincronizando com GitHub Gist...'
      : options.sync.status === 'error'
        ? 'Erro na sincronização com GitHub Gist'
        : options.sync.status === 'idle'
          ? 'Sincronizado com GitHub Gist'
          : 'Sincronizar com GitHub Gist';

  const syncClass = [
    'icon-btn',
    'sync-btn',
    options.sync.status === 'syncing' ? 'is-syncing' : '',
    options.sync.status === 'idle' ? 'is-connected' : '',
    options.sync.status === 'error' ? 'is-error' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const syncButton = el(
    'button',
    {
      className: syncClass,
      attrs: {
        type: 'button',
        'aria-label': syncTitle,
        title: syncTitle,
      },
      on: { click: callbacks.onOpenSync },
    },
    iconCloud(16),
    options.sync.status === 'idle' || options.sync.status === 'error'
      ? el('span', { className: 'sync-btn__dot', attrs: { 'aria-hidden': 'true' } })
      : null,
  );

  const headerActions = el(
    'div',
    { className: 'header__actions' },
    syncButton,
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
    trainButton,
  );

  const header = el(
    'header',
    { className: 'header' },
    el(
      'div',
      { className: 'brand' },
      iconBrandLogo(28),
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
    const paginationContainer = el('nav', {
      className: 'pagination',
      attrs: { 'aria-label': 'Paginação de cards' },
    });

    let currentQuery = searchQuery;
    let currentPage = Math.max(1, options.page);

    const renderPage = () => {
      const normalized = currentQuery.trim().toLowerCase();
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
      paginationContainer.replaceChildren();

      if (filtered.length === 0) {
        paginationContainer.hidden = true;
        listContainer.appendChild(
          el('p', {
            className: 'no-results',
            text: 'Nenhum card encontrado.',
          }),
        );
        return;
      }

      const totalPages = Math.max(1, Math.ceil(filtered.length / CARDS_PER_PAGE));
      const clampedPage = Math.min(Math.max(1, currentPage), totalPages);
      if (clampedPage !== currentPage) {
        currentPage = clampedPage;
        callbacks.onPageChange(clampedPage);
      }

      const start = (clampedPage - 1) * CARDS_PER_PAGE;
      const pageCards = filtered.slice(start, start + CARDS_PER_PAGE);

      const list = el(
        'ul',
        { className: 'card-list card-list--page' },
        ...pageCards.map((card) => renderCardRow(card, callbacks.onEditClick, options)),
      );
      listContainer.appendChild(list);
      listContainer.scrollTop = 0;

      const prevBtn = el(
        'button',
        {
          className: 'pagination__btn',
          attrs: {
            type: 'button',
            disabled: clampedPage <= 1,
            'aria-label': 'Página anterior',
            title: 'Página anterior',
          },
          on: {
            click: () => {
              if (currentPage <= 1) return;
              currentPage -= 1;
              callbacks.onPageChange(currentPage);
              renderPage();
            },
          },
        },
        iconChevronLeft(15),
      );

      const nextBtn = el(
        'button',
        {
          className: 'pagination__btn',
          attrs: {
            type: 'button',
            disabled: clampedPage >= totalPages,
            'aria-label': 'Próxima página',
            title: 'Próxima página',
          },
          on: {
            click: () => {
              if (currentPage >= totalPages) return;
              currentPage += 1;
              callbacks.onPageChange(currentPage);
              renderPage();
            },
          },
        },
        iconChevronRight(15),
      );

      paginationContainer.hidden = false;
      paginationContainer.append(
        prevBtn,
        el('span', {
          className: 'pagination__info',
          text: `${clampedPage} / ${totalPages}`,
        }),
        nextBtn,
      );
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
          currentQuery = (event.target as HTMLInputElement).value;
          currentPage = 1;
          callbacks.onSearchChange(currentQuery);
          callbacks.onPageChange(1);
          renderPage();
        },
      },
    });

    const toolbar = el(
      'div',
      { className: 'toolbar' },
      el('label', { className: 'search-box' }, iconSearch(14), searchInput),
      countLabel,
    );

    renderPage();
    main.append(toolbar, listContainer, paginationContainer);
  }

  return el('div', { className: 'shell' }, header, main);
}
