import { computeAnalytics, isCardMastered, type DifficultCardMetric } from '../analytics';
import {
  iconChevronLeft,
  iconChevronRight,
  iconPlay,
  iconSearch,
  iconVolume,
} from '../icons';
import { isSpeechSupported, speakEnglish, stopSpeaking } from '../speech';
import { DEFAULT_EASE_FACTOR, formatShortDueLabel, isCardDue } from '../srs';
import type { Card, DailyActivity } from '../types';
import { el } from '../utils';

const DIFFICULT_PER_PAGE = 5;

export interface AnalyticsViewCallbacks {
  onBack: () => void;
  onPracticeHard: () => void;
}

function createAudioButton(word: string): HTMLButtonElement {
  const btn = el(
    'button',
    {
      className: 'icon-btn',
      attrs: {
        type: 'button',
        'aria-label': `Ouvir ${word}`,
        title: 'Ouvir palavra',
      },
      on: {
        click: () => {
          speakEnglish(word, {
            onStart: () => btn.classList.add('is-speaking'),
            onEnd: () => btn.classList.remove('is-speaking'),
          });
        },
      },
    },
    iconVolume(15),
  );
  return btn;
}

function renderDifficultRow(item: DifficultCardMetric, speechAvailable: boolean): HTMLLIElement {
  const ratioGood =
    item.reviews > 0 ? Math.round((item.remembered / item.reviews) * 100) : 0;
  const ratioBad = item.reviews > 0 ? 100 - ratioGood : 100;

  const metaParts: string[] = [];
  if (item.forgot > 0) {
    metaParts.push(`${item.forgot} ${item.forgot === 1 ? 'erro' : 'erros'}`);
  }
  if (item.accuracy !== null) {
    metaParts.push(`${item.accuracy}% acerto`);
  } else {
    metaParts.push(`ease ${item.easeFactor.toFixed(2)}`);
  }

  const goodFill = el('span', { className: 'mini-bar__good' });
  goodFill.style.width = `${ratioGood}%`;
  const badFill = el('span', { className: 'mini-bar__bad' });
  badFill.style.width = `${ratioBad}%`;

  return el(
    'li',
    { className: 'analytics-row' },
    el(
      'div',
      { className: 'analytics-row__main' },
      el(
        'div',
        { className: 'analytics-row__title-line' },
        el('span', { className: 'card-row__word', text: item.card.word, attrs: { lang: 'en' } }),
        el('span', { className: 'card-row__sep', text: '·', attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'card-row__translation', text: item.card.translation }),
      ),
      el(
        'div',
        { className: 'analytics-row__meter' },
        el('div', { className: 'mini-bar', attrs: { 'aria-hidden': 'true' } }, goodFill, badFill),
        el('span', { className: 'analytics-row__stat', text: metaParts.join(' · ') }),
      ),
    ),
    speechAvailable ? createAudioButton(item.card.word) : null,
  );
}

function formatShortDateTime(timestamp?: number): string {
  if (!timestamp) return '—';
  return new Date(timestamp).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatNextReviewDetail(card: Card, now: number): string {
  if (!card.srs) return 'Nunca revisada';
  if (isCardDue(card, now)) return 'Devida agora';
  const shortLabel = formatShortDueLabel(card, now);
  const dateStr = new Date(card.srs.nextReviewAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
  return shortLabel ? `${shortLabel} (${dateStr})` : dateStr;
}

function renderWordDetailCard(
  card: Card,
  now: number,
  speechAvailable: boolean,
): HTMLElement {
  const reviews = card.stats?.reviews ?? 0;
  const remembered = card.stats?.remembered ?? 0;
  const forgot = card.stats?.forgot ?? 0;
  const accuracy = reviews > 0 ? Math.round((remembered / reviews) * 100) : null;
  const ease = card.srs?.easeFactor ?? DEFAULT_EASE_FACTOR;
  const reps = card.srs?.repetitions ?? 0;

  let statusLabel = 'Nova';
  let statusClass = 'word-stat__badge';
  if (isCardMastered(card)) {
    statusLabel = 'Dominada';
    statusClass = 'word-stat__badge word-stat__badge--good';
  } else if (card.srs) {
    statusLabel = 'Em progresso';
    statusClass = 'word-stat__badge word-stat__badge--learning';
  }

  let meterBar: HTMLElement | null = null;
  if (reviews > 0) {
    const goodPct = Math.round((remembered / reviews) * 100);
    const badPct = 100 - goodPct;
    const goodSeg = el('span', { className: 'mini-bar__good' });
    goodSeg.style.width = `${goodPct}%`;
    const badSeg = el('span', { className: 'mini-bar__bad' });
    badSeg.style.width = `${badPct}%`;
    meterBar = el(
      'div',
      { className: 'word-stat__bar', attrs: { 'aria-hidden': 'true' } },
      goodSeg,
      badSeg,
    );
  }

  const statItem = (label: string, value: Node | string) =>
    el(
      'div',
      { className: 'word-stat__item' },
      el('span', { className: 'word-stat__label', text: label }),
      typeof value === 'string'
        ? el('strong', { className: 'word-stat__value', text: value })
        : value,
    );

  const reviewBreakdown = el(
    'strong',
    { className: 'word-stat__value' },
    el('span', { className: 'word-stat__good', text: `${remembered}` }),
    ' / ',
    el('span', { className: 'word-stat__bad', text: `${forgot}` }),
  );

  return el(
    'div',
    { className: 'word-stat-card' },
    el(
      'div',
      { className: 'word-stat__head' },
      el(
        'div',
        { className: 'word-stat__identity' },
        el('span', { className: 'word-stat__word', text: card.word, attrs: { lang: 'en' } }),
        el('span', { className: 'word-stat__translation', text: card.translation }),
      ),
      el(
        'div',
        { className: 'word-stat__head-right' },
        el('span', { className: statusClass, text: statusLabel }),
        speechAvailable ? createAudioButton(card.word) : null,
      ),
    ),
    meterBar,
    el(
      'div',
      { className: 'word-stat__grid' },
      statItem('Taxa de acerto', accuracy !== null ? `${accuracy}%` : '—'),
      statItem('Acertos / Erros', reviewBreakdown),
      statItem('Sequência SM-2', reps === 1 ? '1 seguido' : `${reps} seguidos`),
      statItem('Próxima revisão', formatNextReviewDetail(card, now)),
      statItem('Facilidade (ease)', ease.toFixed(2)),
      statItem('Última revisão', formatShortDateTime(card.srs?.lastReviewedAt)),
    ),
  );
}

export function renderAnalyticsView(
  cards: Card[],
  activity: DailyActivity,
  now: number,
  callbacks: AnalyticsViewCallbacks,
): { element: HTMLElement; cleanup: () => void } {
  const summary = computeAnalytics(cards, activity, now);
  const speechAvailable = isSpeechSupported();

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      stopSpeaking();
      callbacks.onBack();
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  const header = el(
    'header',
    { className: 'analytics__header' },
    el(
      'button',
      {
        className: 'btn btn--ghost analytics__back',
        attrs: { type: 'button' },
        on: {
          click: () => {
            stopSpeaking();
            callbacks.onBack();
          },
        },
      },
      iconChevronLeft(15),
      el('span', { text: 'Voltar' }),
    ),
    el('h1', { className: 'analytics__title', text: 'Progresso' }),
  );

  // 1. Métricas principais
  const accuracyValue =
    summary.accuracyPercent !== null ? `${summary.accuracyPercent}%` : '—';
  const accuracySub =
    summary.totalReviews > 0
      ? `${summary.totalRemembered} acertos · ${summary.totalForgot} erros`
      : 'Sem revisões ainda';

  const masteredSub =
    summary.dueCount > 0
      ? `${summary.dueCount} ${summary.dueCount === 1 ? 'devido hoje' : 'devidos hoje'}`
      : summary.totalCards > 0
        ? 'Tudo em dia'
        : 'Nenhum card';

  const streakLabel =
    summary.streakDays === 1 ? '1 dia' : `${summary.streakDays} dias`;
  const todaySub =
    summary.todayReviews === 1
      ? '1 revisão hoje'
      : `${summary.todayReviews} revisões hoje`;

  const kpiGrid = el(
    'section',
    { className: 'kpi-grid', attrs: { 'aria-label': 'Resumo geral' } },
    el(
      'div',
      { className: 'kpi-card' },
      el('span', { className: 'kpi-card__label', text: 'Taxa de acerto' }),
      el('strong', { className: 'kpi-card__value', text: accuracyValue }),
      el('span', { className: 'kpi-card__sub', text: accuracySub }),
    ),
    el(
      'div',
      { className: 'kpi-card' },
      el('span', { className: 'kpi-card__label', text: 'Dominadas' }),
      el('strong', {
        className: 'kpi-card__value',
        text: `${summary.masteredCount} / ${summary.totalCards}`,
      }),
      el('span', { className: 'kpi-card__sub', text: masteredSub }),
    ),
    el(
      'div',
      { className: 'kpi-card' },
      el('span', { className: 'kpi-card__label', text: 'Sequência' }),
      el('strong', { className: 'kpi-card__value', text: streakLabel }),
      el('span', { className: 'kpi-card__sub', text: todaySub }),
    ),
  );

  // 2. Distribuição do vocabulário
  const total = Math.max(1, summary.totalCards);
  const segMastered = el('span', { className: 'dist-bar__seg dist-bar__seg--mastered' });
  segMastered.style.width = `${(summary.masteredCount / total) * 100}%`;
  const segLearning = el('span', { className: 'dist-bar__seg dist-bar__seg--learning' });
  segLearning.style.width = `${(summary.learningCount / total) * 100}%`;
  const segNew = el('span', { className: 'dist-bar__seg dist-bar__seg--new' });
  segNew.style.width = `${(summary.newCount / total) * 100}%`;

  const distributionSection = el(
    'section',
    { className: 'analytics-section' },
    el('h2', { className: 'analytics-section__title', text: 'Domínio do vocabulário' }),
    el('div', { className: 'dist-bar' }, segMastered, segLearning, segNew),
    el(
      'div',
      { className: 'dist-legend' },
      el(
        'span',
        { className: 'dist-legend__item' },
        el('span', { className: 'dist-dot dist-dot--mastered' }),
        `Dominadas (${summary.masteredCount})`,
      ),
      el(
        'span',
        { className: 'dist-legend__item' },
        el('span', { className: 'dist-dot dist-dot--learning' }),
        `Em progresso (${summary.learningCount})`,
      ),
      el(
        'span',
        { className: 'dist-legend__item' },
        el('span', { className: 'dist-dot dist-dot--new' }),
        `Novas (${summary.newCount})`,
      ),
    ),
  );

  // 3. Atividade dos últimos 14 dias
  const maxDayTotal = Math.max(1, ...summary.last14Days.map((d) => d.total));
  const bars = summary.last14Days.map((day) => {
    const heightPct = day.total > 0 ? Math.max(12, Math.round((day.total / maxDayTotal) * 100)) : 0;
    const goodPct = day.total > 0 ? Math.round((day.remembered / day.total) * 100) : 0;
    const badPct = day.total > 0 ? 100 - goodPct : 0;

    const stack = el('div', { className: 'activity-col__stack' });
    stack.style.height = `${heightPct}%`;

    if (day.total > 0) {
      const badPart = el('span', { className: 'activity-col__bad' });
      badPart.style.height = `${badPct}%`;
      const goodPart = el('span', { className: 'activity-col__good' });
      goodPart.style.height = `${goodPct}%`;
      stack.append(badPart, goodPart);
    }

    const tooltip =
      day.total > 0
        ? `${day.label}: ${day.remembered} acertos, ${day.forgot} erros`
        : `${day.label}: sem revisões`;

    return el(
      'div',
      {
        className: day.total > 0 ? 'activity-col' : 'activity-col is-empty',
        attrs: { title: tooltip, 'aria-label': tooltip },
      },
      el('div', { className: 'activity-col__track' }, stack),
    );
  });

  const firstLabel = summary.last14Days[0]?.label ?? '';
  const activitySection = el(
    'section',
    { className: 'analytics-section' },
    el('h2', { className: 'analytics-section__title', text: 'Últimos 14 dias' }),
    el('div', { className: 'activity-chart' }, ...bars),
    el(
      'div',
      { className: 'activity-axis' },
      el('span', { text: firstLabel }),
      el('span', { text: 'hoje' }),
    ),
  );

  // 3.5. Consultar palavra específica (abaixo, na coluna esquerda)
  let selectedCardId: string | null = null;
  const lookupResults = el('div', { className: 'word-lookup__results' });
  const lookupDetail = el('div', { className: 'word-lookup__detail' });

  const lookupInput = el('input', {
    className: 'search-input',
    attrs: {
      type: 'search',
      placeholder: 'Buscar palavra ou tradução...',
      'aria-label': 'Consultar estatísticas de uma palavra',
      autocomplete: 'off',
    },
  });

  const renderLookup = () => {
    const query = lookupInput.value.trim().toLowerCase();
    lookupResults.replaceChildren();
    lookupDetail.replaceChildren();

    if (!query) {
      selectedCardId = null;
      lookupDetail.appendChild(
        el('p', {
          className: 'word-lookup__hint',
          text: 'Digite uma palavra para consultar acertos, erros e agendamento SM-2.',
        }),
      );
      return;
    }

    const matches = cards
      .filter(
        (c) =>
          c.word.toLowerCase().includes(query) ||
          c.translation.toLowerCase().includes(query),
      )
      .sort((a, b) => {
        const aExact = a.word.toLowerCase() === query ? 0 : a.word.toLowerCase().startsWith(query) ? 1 : 2;
        const bExact = b.word.toLowerCase() === query ? 0 : b.word.toLowerCase().startsWith(query) ? 1 : 2;
        if (aExact !== bExact) return aExact - bExact;
        return a.word.localeCompare(b.word);
      });

    if (matches.length === 0) {
      selectedCardId = null;
      lookupDetail.appendChild(
        el('p', {
          className: 'word-lookup__hint',
          text: 'Nenhuma palavra encontrada.',
        }),
      );
      return;
    }

    const exactMatch = matches.find((c) => c.word.toLowerCase() === query);
    const activeCard =
      matches.find((c) => c.id === selectedCardId) ??
      exactMatch ??
      (matches.length === 1 ? matches[0] : null);

    if (matches.length > 1) {
      const chips = matches.slice(0, 6).map((card) => {
        const isSelected = activeCard?.id === card.id;
        return el('button', {
          className: isSelected ? 'lookup-chip is-selected' : 'lookup-chip',
          text: card.word,
          attrs: { type: 'button', lang: 'en', title: card.translation },
          on: {
            click: () => {
              selectedCardId = card.id;
              renderLookup();
            },
          },
        });
      });
      lookupResults.append(...chips);
    }

    if (activeCard) {
      selectedCardId = activeCard.id;
      lookupDetail.appendChild(renderWordDetailCard(activeCard, now, speechAvailable));
    } else {
      lookupDetail.appendChild(
        el('p', {
          className: 'word-lookup__hint',
          text: 'Selecione uma palavra acima para ver os detalhes.',
        }),
      );
    }
  };

  lookupInput.addEventListener('input', () => {
    selectedCardId = null;
    renderLookup();
  });

  renderLookup();

  const lookupSection = el(
    'section',
    { className: 'analytics-section' },
    el('h2', { className: 'analytics-section__title', text: 'Consultar palavra' }),
    el('label', { className: 'search-box word-lookup__box' }, iconSearch(14), lookupInput),
    lookupResults,
    lookupDetail,
  );

  // 4. Onde você mais falha
  const hasDifficult = summary.difficultCards.length > 0;
  const difficultHeader = el(
    'div',
    { className: 'analytics-section__head' },
    el('h2', { className: 'analytics-section__title', text: 'Onde você mais falha' }),
    hasDifficult
      ? el(
          'button',
          {
            className: 'btn btn--ghost analytics__practice-btn',
            attrs: { type: 'button' },
            on: {
              click: () => {
                stopSpeaking();
                callbacks.onPracticeHard();
              },
            },
          },
          iconPlay(12),
          el('span', { text: 'Treinar difíceis' }),
        )
      : null,
  );

  let difficultContent: HTMLElement;
  let difficultPagination: HTMLElement | null = null;

  if (hasDifficult) {
    const difficultListContainer = el('div', { className: 'analytics-list-wrap' });
    const paginationNav = el('nav', {
      className: 'pagination pagination--compact',
      attrs: { 'aria-label': 'Paginação de palavras difíceis' },
    });

    const totalPages = Math.max(1, Math.ceil(summary.difficultCards.length / DIFFICULT_PER_PAGE));
    let difficultPage = 1;

    const renderDifficultPage = () => {
      const start = (difficultPage - 1) * DIFFICULT_PER_PAGE;
      const pageItems = summary.difficultCards.slice(start, start + DIFFICULT_PER_PAGE);

      difficultListContainer.replaceChildren(
        el(
          'ul',
          { className: 'analytics-list card-list--page' },
          ...pageItems.map((item) => renderDifficultRow(item, speechAvailable)),
        ),
      );

      paginationNav.replaceChildren();
      if (totalPages <= 1) {
        paginationNav.hidden = true;
        return;
      }

      const prevBtn = el(
        'button',
        {
          className: 'pagination__btn',
          attrs: {
            type: 'button',
            disabled: difficultPage <= 1,
            'aria-label': 'Página anterior',
            title: 'Página anterior',
          },
          on: {
            click: () => {
              if (difficultPage <= 1) return;
              difficultPage -= 1;
              renderDifficultPage();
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
            disabled: difficultPage >= totalPages,
            'aria-label': 'Próxima página',
            title: 'Próxima página',
          },
          on: {
            click: () => {
              if (difficultPage >= totalPages) return;
              difficultPage += 1;
              renderDifficultPage();
            },
          },
        },
        iconChevronRight(15),
      );

      paginationNav.hidden = false;
      paginationNav.append(
        prevBtn,
        el('span', {
          className: 'pagination__info',
          text: `${difficultPage} / ${totalPages}`,
        }),
        nextBtn,
      );
    };

    renderDifficultPage();
    difficultContent = difficultListContainer;
    difficultPagination = paginationNav;
  } else {
    difficultContent = el('p', {
      className: 'analytics-empty',
      text:
        summary.totalReviews > 0
          ? 'Nenhuma palavra com falhas registradas até agora.'
          : 'Treine seus cards para acompanhar onde você tem mais dificuldade.',
    });
  }

  const difficultSection = el(
    'section',
    { className: 'analytics-section' },
    difficultHeader,
    difficultContent,
    difficultPagination,
  );

  // 5. Mais dominadas (opcional quando já há cards com 2+ acertos seguidos)
  const strongestSection =
    summary.strongestCards.length > 0
      ? el(
          'section',
          { className: 'analytics-section' },
          el('h2', { className: 'analytics-section__title', text: 'Mais consolidadas' }),
          el(
            'ul',
            { className: 'analytics-list' },
            ...summary.strongestCards.map((card) =>
              el(
                'li',
                { className: 'analytics-row analytics-row--compact' },
                el(
                  'div',
                  { className: 'analytics-row__title-line' },
                  el('span', {
                    className: 'card-row__word',
                    text: card.word,
                    attrs: { lang: 'en' },
                  }),
                  el('span', {
                    className: 'card-row__sep',
                    text: '·',
                    attrs: { 'aria-hidden': 'true' },
                  }),
                  el('span', { className: 'card-row__translation', text: card.translation }),
                ),
                el('span', {
                  className: 'analytics-pill--good',
                  text: `${card.srs?.intervalDays ?? 0}d`,
                  attrs: { title: 'Intervalo atual no SM-2' },
                }),
              ),
            ),
          ),
        )
      : null;

  const leftColumn = el(
    'div',
    { className: 'analytics__col analytics__col--left' },
    kpiGrid,
    distributionSection,
    activitySection,
    lookupSection,
  );

  const rightColumn = el(
    'div',
    { className: 'analytics__col analytics__col--right' },
    difficultSection,
    strongestSection,
  );

  const content = el('main', { className: 'analytics__body' }, leftColumn, rightColumn);

  const root = el('div', { className: 'shell shell--scroll' }, header, content);

  return {
    element: root,
    cleanup: () => {
      window.removeEventListener('keydown', handleKeyDown);
    },
  };
}
