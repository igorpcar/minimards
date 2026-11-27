import { formatCardDebugLine } from '../debug';
import {
  iconBarChart,
  iconBrandLogo,
  iconChevronLeft,
  iconChevronRight,
  iconCloud,
  iconEdit,
  iconHeadphones,
  iconPlay,
  iconPlus,
  iconSearch,
  iconTrash,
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

function renderCardRow(
  card: Card,
  onEditClick: (card: Card) => void,
  onDeleteClick: (card: Card) => void,
  onConfirmStart: (resetSelf: () => void) => void,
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
    createDeleteButton(card, onDeleteClick, onConfirmStart),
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
          el('span', { className: 'btn__label-full', text: 'Só áudio' }),
        )
      : null;

  const headerActions = el(
    'div',
    { className: 'header__actions' },
    analyticsButton,
    syncButton,
    el(
      'button',
      {
        className: 'btn btn--ghost btn--new-card',
        attrs: { type: 'button', 'aria-label': 'Novo card', title: 'Novo card' },
        on: { click: callbacks.onCreateClick },
      },
      iconPlus(15),
      el('span', { className: 'btn__label-full', text: 'Novo card' }),
    ),
    audioTrainButton,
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
            click: () => goToPage(currentPage - 1),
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
            click: () => goToPage(currentPage + 1),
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
