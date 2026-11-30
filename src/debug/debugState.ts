import { DEFAULT_EASE_FACTOR, isCardDue } from '../core/srs';
import type { Card, CardSrs } from '../types';

const DEBUG_STORAGE_KEY = 'minimards:debug';
const DAY_MS = 24 * 60 * 60 * 1000;

export const IS_DEBUG_FEATURE_ENABLED =
  import.meta.env.VITE_DEBUG === 'true' || import.meta.env.VITE_DEBUG === '1';

export interface DebugLogEntry {
  word: string;
  remembered: boolean;
  summary: string;
}

export interface DebugState {
  enabled: boolean;
  dayOffset: number;
  logs: DebugLogEntry[];
}

export function loadDebugState(): DebugState {
  if (!IS_DEBUG_FEATURE_ENABLED) {
    return { enabled: false, dayOffset: 0, logs: [] };
  }
  try {
    const raw = window.localStorage.getItem(DEBUG_STORAGE_KEY);
    if (!raw) return { enabled: true, dayOffset: 0, logs: [] };
    const parsed = JSON.parse(raw) as Partial<DebugState>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      dayOffset:
        typeof parsed.dayOffset === 'number' && Number.isFinite(parsed.dayOffset)
          ? Math.max(0, Math.floor(parsed.dayOffset))
          : 0,
      logs: [],
    };
  } catch {
    return { enabled: true, dayOffset: 0, logs: [] };
  }
}

export function saveDebugState(debug: DebugState): void {
  if (!IS_DEBUG_FEATURE_ENABLED) return;
  window.localStorage.setItem(
    DEBUG_STORAGE_KEY,
    JSON.stringify({ enabled: debug.enabled, dayOffset: debug.dayOffset }),
  );
}

export function getVirtualNow(debug: DebugState): number {
  if (!IS_DEBUG_FEATURE_ENABLED) return Date.now();
  return Date.now() + debug.dayOffset * DAY_MS;
}

export function formatShortDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
}

export function formatCardDebugLine(card: Card, now: number): string {
  if (!card.srs) {
    return 'novo · ease 2.50 · devido agora';
  }
  const due = isCardDue(card, now);
  const dueStatus = due ? 'devido agora' : `próx ${formatShortDate(card.srs.nextReviewAt)}`;
  return `rep ${card.srs.repetitions} · int ${card.srs.intervalDays}d · ease ${card.srs.easeFactor.toFixed(2)} · ${dueStatus}`;
}

export function createDebugLogEntry(
  card: Card,
  prevSrs: CardSrs | undefined,
  nextSrs: CardSrs,
  remembered: boolean,
): DebugLogEntry {
  const prevRep = prevSrs?.repetitions ?? 0;
  const prevInt = prevSrs?.intervalDays ?? 0;
  const prevEase = prevSrs?.easeFactor ?? DEFAULT_EASE_FACTOR;
  const action = remembered ? 'Lembrei' : 'Não lembrei';
  const suffix = remembered ? `→ próx ${nextSrs.intervalDays}d` : '→ volta na fila';
  return {
    word: card.word,
    remembered,
    summary: `${action} · rep ${prevRep}→${nextSrs.repetitions} · int ${prevInt}d→${nextSrs.intervalDays}d · ease ${prevEase.toFixed(2)}→${nextSrs.easeFactor.toFixed(2)} ${suffix}`,
  };
}
