import { DEFAULT_EASE_FACTOR, MAX_EASE_FACTOR, MIN_EASE_FACTOR } from './srs';
import type { Card, CardInput, CardSrs, DeletedMap } from './types';
import { generateId } from './utils';

const STORAGE_KEY = 'minimards:cards';
const DELETED_STORAGE_KEY = 'minimards:deleted';
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function isValidCard(value: unknown): value is Card {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.word === 'string' &&
    typeof record.translation === 'string' &&
    (record.sentence === undefined || typeof record.sentence === 'string') &&
    (record.sentenceTranslation === undefined || typeof record.sentenceTranslation === 'string')
  );
}

function parseCardSrs(value: unknown): CardSrs | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (
    typeof record.repetitions !== 'number' ||
    typeof record.intervalDays !== 'number' ||
    typeof record.easeFactor !== 'number' ||
    typeof record.nextReviewAt !== 'number'
  ) {
    return undefined;
  }

  return {
    repetitions: Math.max(0, Math.floor(record.repetitions)),
    intervalDays: Math.max(0, Math.round(record.intervalDays)),
    easeFactor: Math.min(
      MAX_EASE_FACTOR,
      Math.max(
        MIN_EASE_FACTOR,
        Number.isFinite(record.easeFactor) ? record.easeFactor : DEFAULT_EASE_FACTOR,
      ),
    ),
    nextReviewAt: record.nextReviewAt,
    lastReviewedAt: typeof record.lastReviewedAt === 'number' ? record.lastReviewedAt : undefined,
  };
}

function normalizeOptionalText(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function normalizeCardsList(rawList: unknown): Card[] {
  if (!Array.isArray(rawList)) return [];
  const now = Date.now();
  return rawList.filter(isValidCard).map((card) => {
    const sentence = normalizeOptionalText(card.sentence);
    return {
      id: card.id,
      word: card.word.trim(),
      translation: card.translation.trim(),
      sentence,
      sentenceTranslation: sentence ? normalizeOptionalText(card.sentenceTranslation) : undefined,
      createdAt: typeof card.createdAt === 'number' ? card.createdAt : now,
      updatedAt: typeof card.updatedAt === 'number' ? card.updatedAt : now,
      srs: parseCardSrs(card.srs),
    };
  });
}

export function normalizeDeletedMap(raw: unknown, now = Date.now()): DeletedMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const result: DeletedMap = {};
  const cutoff = now - TOMBSTONE_TTL_MS;
  for (const [id, ts] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof ts === 'number' && Number.isFinite(ts) && ts >= cutoff) {
      result[id] = ts;
    }
  }
  return result;
}

export function loadCards(): Card[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return normalizeCardsList(parsed);
  } catch {
    return [];
  }
}

export function saveCards(cards: Card[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cards, null, 2));
}

export function loadDeletedIds(): DeletedMap {
  try {
    const raw = window.localStorage.getItem(DELETED_STORAGE_KEY);
    if (!raw) return {};
    return normalizeDeletedMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveDeletedIds(deleted: DeletedMap): void {
  const cleaned = normalizeDeletedMap(deleted);
  window.localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify(cleaned));
}

export function createCard(input: CardInput): Card[] {
  const cards = loadCards();
  const now = Date.now();
  const sentence = normalizeOptionalText(input.sentence);
  const nextCard: Card = {
    id: generateId(),
    word: input.word.trim(),
    translation: input.translation.trim(),
    sentence,
    sentenceTranslation: sentence ? normalizeOptionalText(input.sentenceTranslation) : undefined,
    createdAt: now,
    updatedAt: now,
  };
  const updated = [nextCard, ...cards];
  saveCards(updated);
  return updated;
}

export function updateCard(id: string, input: CardInput): Card[] {
  const cards = loadCards();
  const now = Date.now();
  const sentence = normalizeOptionalText(input.sentence);
  const updated = cards.map((card) => {
    if (card.id !== id) return card;
    return {
      ...card,
      word: input.word.trim(),
      translation: input.translation.trim(),
      sentence,
      sentenceTranslation: sentence ? normalizeOptionalText(input.sentenceTranslation) : undefined,
      updatedAt: now,
    };
  });
  saveCards(updated);
  return updated;
}

export function updateCardSrs(id: string, srs: CardSrs): Card[] {
  const cards = loadCards();
  const updated = cards.map((card) => {
    if (card.id !== id) return card;
    return {
      ...card,
      srs,
    };
  });
  saveCards(updated);
  return updated;
}

export function resetAllCardsSrs(): Card[] {
  const cards = loadCards();
  const now = Date.now();
  const updated = cards.map((card) => {
    const { srs: _removed, ...rest } = card;
    return { ...rest, updatedAt: now };
  });
  saveCards(updated);
  return updated;
}

export function deleteCard(id: string): Card[] {
  const cards = loadCards();
  const updated = cards.filter((card) => card.id !== id);
  saveCards(updated);

  const deleted = loadDeletedIds();
  deleted[id] = Date.now();
  saveDeletedIds(deleted);

  return updated;
}
