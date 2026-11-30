import type { Card, CardSrs } from '../types';

export const DEFAULT_EASE_FACTOR = 2.5;
export const MIN_EASE_FACTOR = 1.3;
export const MAX_EASE_FACTOR = 3.0;
const DAY_MS = 24 * 60 * 60 * 1000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isCardDue(card: Card, now = Date.now()): boolean {
  if (!card.srs) return true;
  return card.srs.nextReviewAt <= now;
}

export function getDueCards(cards: readonly Card[], now = Date.now()): Card[] {
  return cards.filter((card) => isCardDue(card, now));
}

export interface ReviewOptions {
  hadLapsedInSession?: boolean;
  isEarlyPractice?: boolean;
  now?: number;
}

/**
 * SM-2 adaptado para resposta binária ("Lembrei" / "Não lembrei").
 */
export function calculateNextSrs(
  card: Card,
  remembered: boolean,
  options: ReviewOptions = {},
): CardSrs {
  const now = options.now ?? Date.now();
  const hadLapsedInSession = options.hadLapsedInSession ?? false;
  const isEarlyPractice = options.isEarlyPractice ?? false;

  const prevReps = card.srs?.repetitions ?? 0;
  const prevInterval = card.srs?.intervalDays ?? 0;
  const prevEase = card.srs?.easeFactor ?? DEFAULT_EASE_FACTOR;

  if (!remembered) {
    // Se já errou este card na sessão atual, evita penalizar o easeFactor repetidamente.
    const nextEase = hadLapsedInSession
      ? prevEase
      : clamp(roundTwo(prevEase - 0.2), MIN_EASE_FACTOR, MAX_EASE_FACTOR);

    return {
      repetitions: 0,
      intervalDays: 1,
      easeFactor: nextEase,
      nextReviewAt: now,
      lastReviewedAt: now,
    };
  }

  // Em prática antecipada ("Praticar todos"), lembrar de um card ainda não vencido
  // preserva o agendamento futuro para não distorcer o intervalo já conquistado.
  if (isEarlyPractice && card.srs && card.srs.nextReviewAt > now && !hadLapsedInSession) {
    return {
      ...card.srs,
      lastReviewedAt: now,
    };
  }

  // Se lembrou após ter errado na mesma sessão, agenda para amanhã sem recuperar o easeFactor.
  if (hadLapsedInSession) {
    return {
      repetitions: 1,
      intervalDays: 1,
      easeFactor: prevEase,
      nextReviewAt: now + DAY_MS,
      lastReviewedAt: now,
    };
  }

  const nextReps = prevReps + 1;
  let nextIntervalDays: number;

  if (nextReps === 1) {
    nextIntervalDays = 1;
  } else if (nextReps === 2) {
    nextIntervalDays = 6;
  } else {
    nextIntervalDays = Math.max(1, Math.round(prevInterval * prevEase));
  }

  const nextEase = clamp(roundTwo(prevEase + 0.05), MIN_EASE_FACTOR, MAX_EASE_FACTOR);

  return {
    repetitions: nextReps,
    intervalDays: nextIntervalDays,
    easeFactor: nextEase,
    nextReviewAt: now + nextIntervalDays * DAY_MS,
    lastReviewedAt: now,
  };
}

export function reinsertCard(remainingQueue: readonly Card[], card: Card, offset = 3): Card[] {
  const next = [...remainingQueue];
  const insertAt = Math.min(offset, next.length);
  next.splice(insertAt, 0, card);
  return next;
}

export function formatShortDueLabel(card: Card, now = Date.now()): string | null {
  if (!card.srs || card.srs.nextReviewAt <= now) return null;
  const diffDays = Math.max(1, Math.ceil((card.srs.nextReviewAt - now) / DAY_MS));
  return diffDays === 1 ? 'amanhã' : `em ${diffDays}d`;
}

export function formatNextSessionHint(cards: readonly Card[], now = Date.now()): string | null {
  let earliestFuture: number | null = null;

  for (const card of cards) {
    if (!card.srs || card.srs.nextReviewAt <= now) {
      return null;
    }
    if (earliestFuture === null || card.srs.nextReviewAt < earliestFuture) {
      earliestFuture = card.srs.nextReviewAt;
    }
  }

  if (earliestFuture === null) return null;

  const diffDays = Math.max(1, Math.ceil((earliestFuture - now) / DAY_MS));
  return diffDays === 1
    ? 'Próxima revisão amanhã'
    : `Próxima revisão em ${diffDays} dias`;
}
