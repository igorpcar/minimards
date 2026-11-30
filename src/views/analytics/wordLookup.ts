import { isCardMastered } from '../../core/analytics';
import { DEFAULT_EASE_FACTOR, formatShortDueLabel, isCardDue } from '../../core/srs';
import type { Card } from '../../types';
import { createAudioButton } from '../../ui/components/audioButton';
import { iconSearch } from '../../ui/icons';
import { el } from '../../utils/dom';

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
        speechAvailable
          ? createAudioButton(card.word, {
              label: `Ouvir ${card.word}`,
              title: 'Ouvir palavra',
            })
          : null,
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

export function renderWordLookupSection(
  cards: readonly Card[],
  now: number,
  speechAvailable: boolean,
): HTMLElement {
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
        const aExact =
          a.word.toLowerCase() === query ? 0 : a.word.toLowerCase().startsWith(query) ? 1 : 2;
        const bExact =
          b.word.toLowerCase() === query ? 0 : b.word.toLowerCase().startsWith(query) ? 1 : 2;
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

  return el(
    'section',
    { className: 'analytics-section' },
    el('h2', { className: 'analytics-section__title', text: 'Consultar palavra' }),
    el('label', { className: 'search-box word-lookup__box' }, iconSearch(14), lookupInput),
    lookupResults,
    lookupDetail,
  );
}
