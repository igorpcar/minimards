import { computeAnalytics, type DifficultCardMetric } from '../../core/analytics';
import { isSpeechSupported, stopSpeaking } from '../../services/speech';
import type { Card, DailyActivity } from '../../types';
import { createAudioButton } from '../../ui/components/audioButton';
import { renderPaginationControls } from '../../ui/components/pagination';
import { iconChevronLeft, iconPlay } from '../../ui/icons';
import { el } from '../../utils/dom';
import { renderWordLookupSection } from './wordLookup';

const DIFFICULT_PER_PAGE = 5;

export interface AnalyticsViewCallbacks {
  onBack: () => void;
  onPracticeHard: () => void;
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
    speechAvailable
      ? createAudioButton(item.card.word, {
          label: `Ouvir ${item.card.word}`,
          title: 'Ouvir palavra',
        })
      : null,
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
  const lookupSection = renderWordLookupSection(cards, now, speechAvailable);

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

      renderPaginationControls(paginationNav, {
        page: difficultPage,
        totalPages,
        hideOnSinglePage: true,
        onPageChange: (nextPage) => {
          difficultPage = nextPage;
          renderDifficultPage();
        },
      });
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
