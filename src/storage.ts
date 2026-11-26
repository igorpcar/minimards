import type { Card, CardInput } from './types';
import { generateId } from './utils';

const STORAGE_KEY = 'minimards:cards';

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

function normalizeOptionalText(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function loadCards(): Card[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(isValidCard).map((card) => {
      const sentence = normalizeOptionalText(card.sentence);
      return {
        id: card.id,
        word: card.word.trim(),
        translation: card.translation.trim(),
        sentence,
        sentenceTranslation: sentence ? normalizeOptionalText(card.sentenceTranslation) : undefined,
        createdAt: typeof card.createdAt === 'number' ? card.createdAt : now,
        updatedAt: typeof card.updatedAt === 'number' ? card.updatedAt : now,
      };
    });
  } catch {
    return [];
  }
}

export function saveCards(cards: Card[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cards, null, 2));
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

export function deleteCard(id: string): Card[] {
  const cards = loadCards();
  const updated = cards.filter((card) => card.id !== id);
  saveCards(updated);
  return updated;
}
