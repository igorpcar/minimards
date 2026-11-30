import type { Card, CardInput, CardSrs, CardStats, DailyActivity, DeletedMap } from '../types';
import { generateId } from '../utils/helpers';
import { DEFAULT_EASE_FACTOR, MAX_EASE_FACTOR, MIN_EASE_FACTOR } from './srs';

const STORAGE_KEY = 'minimards:cards';
const DELETED_STORAGE_KEY = 'minimards:deleted';
const ACTIVITY_STORAGE_KEY = 'minimards:activity';
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

function parseCardStats(value: unknown): CardStats | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record.remembered !== 'number' || typeof record.forgot !== 'number') {
    return undefined;
  }
  const remembered = Math.max(0, Math.floor(record.remembered));
  const forgot = Math.max(0, Math.floor(record.forgot));
  const reviews =
    typeof record.reviews === 'number'
      ? Math.max(remembered + forgot, Math.floor(record.reviews))
      : remembered + forgot;
  if (reviews === 0) return undefined;
  return { reviews, remembered, forgot };
}

function normalizeOptionalText(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function formatDateKey(timestamp = Date.now()): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
      stats: parseCardStats(card.stats),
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

export function normalizeActivityMap(raw: unknown): DailyActivity {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const result: DailyActivity = {};
  for (const [dateKey, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!DATE_KEY_PATTERN.test(dateKey)) continue;
    if (typeof entry !== 'object' || entry === null) continue;
    const rec = entry as Record<string, unknown>;
    const remembered =
      typeof rec.remembered === 'number' && Number.isFinite(rec.remembered)
        ? Math.max(0, Math.floor(rec.remembered))
        : 0;
    const forgot =
      typeof rec.forgot === 'number' && Number.isFinite(rec.forgot)
        ? Math.max(0, Math.floor(rec.forgot))
        : 0;
    if (remembered + forgot > 0) {
      result[dateKey] = { remembered, forgot };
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

export function loadActivity(): DailyActivity {
  try {
    const raw = window.localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (!raw) return {};
    return normalizeActivityMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveActivity(activity: DailyActivity): void {
  window.localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(normalizeActivityMap(activity)));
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

export function recordCardReview(
  id: string,
  srs: CardSrs,
  remembered: boolean,
  now = Date.now(),
): { cards: Card[]; activity: DailyActivity } {
  const cards = loadCards();
  const updatedCards = cards.map((card) => {
    if (card.id !== id) return card;
    const prev = card.stats ?? { reviews: 0, remembered: 0, forgot: 0 };
    const nextStats: CardStats = {
      reviews: prev.reviews + 1,
      remembered: prev.remembered + (remembered ? 1 : 0),
      forgot: prev.forgot + (remembered ? 0 : 1),
    };
    return {
      ...card,
      srs,
      stats: nextStats,
    };
  });
  saveCards(updatedCards);

  const activity = loadActivity();
  const dateKey = formatDateKey(now);
  const prevDay = activity[dateKey] ?? { remembered: 0, forgot: 0 };
  activity[dateKey] = {
    remembered: prevDay.remembered + (remembered ? 1 : 0),
    forgot: prevDay.forgot + (remembered ? 0 : 1),
  };
  saveActivity(activity);

  return { cards: updatedCards, activity };
}

export function resetAllCardsSrs(): { cards: Card[]; activity: DailyActivity } {
  const cards = loadCards();
  const now = Date.now();
  const updated = cards.map((card) => {
    const { srs: _removedSrs, stats: _removedStats, ...rest } = card;
    return { ...rest, updatedAt: now };
  });
  saveCards(updated);
  saveActivity({});
  return { cards: updated, activity: {} };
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
