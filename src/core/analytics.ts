import type { Card, DailyActivity } from '../types';
import { DEFAULT_EASE_FACTOR, isCardDue } from './srs';
import { formatDateKey } from './storage';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DayActivityPoint {
  dateKey: string;
  label: string;
  remembered: number;
  forgot: number;
  total: number;
}

export interface DifficultCardMetric {
  card: Card;
  reviews: number;
  remembered: number;
  forgot: number;
  accuracy: number | null;
  easeFactor: number;
}

export interface AnalyticsSummary {
  totalCards: number;
  masteredCount: number;
  learningCount: number;
  newCount: number;
  dueCount: number;
  totalReviews: number;
  totalRemembered: number;
  totalForgot: number;
  accuracyPercent: number | null;
  streakDays: number;
  todayReviews: number;
  last14Days: DayActivityPoint[];
  difficultCards: DifficultCardMetric[];
  strongestCards: Card[];
}

export function isCardMastered(card: Card): boolean {
  return Boolean(card.srs && card.srs.repetitions >= 3 && card.srs.intervalDays >= 14);
}

function computeStreakDays(activity: DailyActivity, now: number): number {
  const hasActivityOn = (timestamp: number): boolean => {
    const entry = activity[formatDateKey(timestamp)];
    return Boolean(entry && entry.remembered + entry.forgot > 0);
  };

  let cursor = now;
  if (!hasActivityOn(cursor)) {
    // if no training happened today yet, check if the streak held through yesterday
    cursor -= DAY_MS;
    if (!hasActivityOn(cursor)) return 0;
  }

  let streak = 0;
  while (hasActivityOn(cursor)) {
    streak += 1;
    cursor -= DAY_MS;
  }
  return streak;
}

function buildLast14Days(activity: DailyActivity, now: number): DayActivityPoint[] {
  const days: DayActivityPoint[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const ts = now - offset * DAY_MS;
    const dateKey = formatDateKey(ts);
    const entry = activity[dateKey];
    const remembered = entry?.remembered ?? 0;
    const forgot = entry?.forgot ?? 0;
    const label = new Date(ts).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
    days.push({
      dateKey,
      label,
      remembered,
      forgot,
      total: remembered + forgot,
    });
  }
  return days;
}

export function getDifficultCardMetrics(cards: readonly Card[]): DifficultCardMetric[] {
  const items: DifficultCardMetric[] = [];

  for (const card of cards) {
    const reviews = card.stats?.reviews ?? 0;
    const remembered = card.stats?.remembered ?? 0;
    const forgot = card.stats?.forgot ?? 0;
    const easeFactor = card.srs?.easeFactor ?? DEFAULT_EASE_FACTOR;

    // consider difficult if there are recorded misses or the SM-2 easeFactor dropped
    if (forgot === 0 && easeFactor >= DEFAULT_EASE_FACTOR - 0.05) {
      continue;
    }

    const accuracy = reviews > 0 ? Math.round((remembered / reviews) * 100) : null;
    items.push({
      card,
      reviews,
      remembered,
      forgot,
      accuracy,
      easeFactor,
    });
  }

  items.sort((a, b) => {
    if (b.forgot !== a.forgot) return b.forgot - a.forgot;
    const accA = a.accuracy ?? 100;
    const accB = b.accuracy ?? 100;
    if (accA !== accB) return accA - accB;
    return a.easeFactor - b.easeFactor;
  });

  return items;
}

export function getHardCards(cards: readonly Card[]): Card[] {
  return getDifficultCardMetrics(cards).map((item) => item.card);
}

export function computeAnalytics(
  cards: readonly Card[],
  activity: DailyActivity,
  now = Date.now(),
): AnalyticsSummary {
  let masteredCount = 0;
  let learningCount = 0;
  let newCount = 0;
  let dueCount = 0;

  let cardReviews = 0;
  let cardRemembered = 0;
  let cardForgot = 0;

  for (const card of cards) {
    if (isCardDue(card, now)) {
      dueCount += 1;
    }

    if (!card.srs) {
      newCount += 1;
    } else if (isCardMastered(card)) {
      masteredCount += 1;
    } else {
      learningCount += 1;
    }

    if (card.stats) {
      cardReviews += card.stats.reviews;
      cardRemembered += card.stats.remembered;
      cardForgot += card.stats.forgot;
    }
  }

  let activityRemembered = 0;
  let activityForgot = 0;
  for (const entry of Object.values(activity)) {
    activityRemembered += entry.remembered;
    activityForgot += entry.forgot;
  }

  const totalRemembered = Math.max(cardRemembered, activityRemembered);
  const totalForgot = Math.max(cardForgot, activityForgot);
  const totalReviews = Math.max(cardReviews, totalRemembered + totalForgot);
  const accuracyPercent =
    totalReviews > 0 ? Math.round((totalRemembered / totalReviews) * 100) : null;

  const todayEntry = activity[formatDateKey(now)];
  const todayReviews = (todayEntry?.remembered ?? 0) + (todayEntry?.forgot ?? 0);

  const strongestCards = cards
    .filter((card) => Boolean(card.srs && card.srs.repetitions >= 2))
    .sort((a, b) => {
      const intDiff = (b.srs?.intervalDays ?? 0) - (a.srs?.intervalDays ?? 0);
      if (intDiff !== 0) return intDiff;
      return (b.srs?.easeFactor ?? 0) - (a.srs?.easeFactor ?? 0);
    })
    .slice(0, 5);

  return {
    totalCards: cards.length,
    masteredCount,
    learningCount,
    newCount,
    dueCount,
    totalReviews,
    totalRemembered,
    totalForgot,
    accuracyPercent,
    streakDays: computeStreakDays(activity, now),
    todayReviews,
    last14Days: buildLast14Days(activity, now),
    difficultCards: getDifficultCardMetrics(cards),
    strongestCards,
  };
}
