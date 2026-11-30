import { getDueCards } from '../../core/srs';
import { isSpeechSupported } from '../../services/speech';
import type { Card, SyncState, TrainingMode } from '../../types';
import { renderPaginationControls } from '../../ui/components/pagination';
import {
  iconBarChart,
  iconBrandLogo,
  iconCloud,
  iconHeadphones,
  iconPlay,
  iconPlus,
  iconSearch,
} from '../../ui/icons';
import { el } from '../../utils/dom';
import { renderCardRow } from './cardRow';

const CARDS_PER_PAGE = 6;

export interface HomeViewCallbacks {
  onCreateClick: () => void;
  onEditClick: (card: Card) => void;
  onDeleteClick: (card: Card) => void;
  onStartTraining: (mode: TrainingMode, options?: { audioOnly?: boolean }) => void;
  onOpenAnalytics: () => void;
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
            className: 'btn btn--primary btn--train',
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
            className: 'btn btn--ghost btn--train',
            attrs: {
              type: 'button',
              title: 'Todos os cards revisados hoje. Clique para praticar todos mesmo assim.',
            },
            on: { click: () => callbacks.onStartTraining('all') },
          },
          iconPlay(13),
          el('span', { className: 'btn__label-full', text: 'Praticar todos' }),
          el('span', { className: 'btn__label-short', text: 'Praticar' }),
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

  const analyticsButton = el(
    'button',
    {
      className: 'icon-btn header-icon-btn',
      attrs: {
        type: 'button',
        'aria-label': 'Ver progresso e análise',
        title: 'Progresso',
      },
      on: { click: callbacks.onOpenAnalytics },
    },
    iconBarChart(16),
  );

  const audioTrainButton =
    hasCards && isSpeechSupported()
      ? el(
          'button',
          {
            className: 'btn btn--ghost btn--audio-train',
            attrs: {
              type: 'button',
              'aria-label': 'Treinar apenas com áudio',
              title:
                dueCount > 0
                  ? 'Treinar devidos apenas com áudio (sem ver as palavras)'
                  : 'Praticar todos apenas com áudio (sem ver as palavras)',
            },
            on: {
              click: () =>
                callbacks.onStartTraining(dueCount > 0 ? 'due' : 'all', { audioOnly: true }),
            },
          },
          iconHeadphones(14),
          el('span', { className: 'btn__label-audio', text: 'Só áudio' }),
        )
      : null;

  const headerUtilities = el(
    'div',
    { className: 'header__utilities' },
    analyticsButton,
    syncButton,
  );

  const headerPrimary = el(
    'div',
    { className: 'header__primary' },
    el(
      'button',
      {
        className: 'btn btn--ghost btn--new-card',
        attrs: { type: 'button', 'aria-label': 'Novo card', title: 'Novo card' },
        on: { click: callbacks.onCreateClick },
      },
      iconPlus(15),
      el('span', { className: 'btn__label-full', text: 'Novo card' }),
      el('span', { className: 'btn__label-short', text: 'Novo' }),
    ),
    audioTrainButton,
    trainButton,
  );

  const header = el(
    'header',
    { className: hasCards ? 'header' : 'header header--empty' },
    el(
      'div',
      { className: 'brand' },
      iconBrandLogo(28),
      el('h1', { className: 'brand__name', text: 'minimards' }),
    ),
    headerUtilities,
    headerPrimary,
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
    let currentTotalPages = 1;
    let resetActiveDeleteConfirm: (() => void) | null = null;

    const handleConfirmStart = (resetSelf: () => void) => {
      if (resetActiveDeleteConfirm && resetActiveDeleteConfirm !== resetSelf) {
        resetActiveDeleteConfirm();
      }
      resetActiveDeleteConfirm = resetSelf;
    };

    const goToPage = (targetPage: number) => {
      const clamped = Math.min(Math.max(1, targetPage), currentTotalPages);
      if (clamped === currentPage) return;
      currentPage = clamped;
      callbacks.onPageChange(currentPage);
      renderPage();
    };

    let touchStartX = 0;
    let touchStartY = 0;
    let trackingSwipe = false;

    listContainer.addEventListener(
      'touchstart',
      (event) => {
        if (event.touches.length !== 1 || currentTotalPages <= 1) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('button, input, a')) return;
        const touch = event.touches[0];
        if (!touch) return;
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        trackingSwipe = true;
      },
      { passive: true },
    );

    listContainer.addEventListener(
      'touchend',
      (event) => {
        if (!trackingSwipe) return;
        trackingSwipe = false;
        const touch = event.changedTouches[0];
        if (!touch) return;
        const dx = touch.clientX - touchStartX;
        const dy = touch.clientY - touchStartY;
        if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          goToPage(dx < 0 ? currentPage + 1 : currentPage - 1);
        }
      },
      { passive: true },
    );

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

      resetActiveDeleteConfirm?.();
      resetActiveDeleteConfirm = null;

      listContainer.replaceChildren();
      paginationContainer.replaceChildren();

      if (filtered.length === 0) {
        currentTotalPages = 1;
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
      currentTotalPages = totalPages;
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
        ...pageCards.map((card) =>
          renderCardRow(
            card,
            callbacks.onEditClick,
            callbacks.onDeleteClick,
            handleConfirmStart,
            options,
          ),
        ),
      );
      listContainer.appendChild(list);
      listContainer.scrollTop = 0;

      renderPaginationControls(paginationContainer, {
        page: clampedPage,
        totalPages,
        onPageChange: goToPage,
      });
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
