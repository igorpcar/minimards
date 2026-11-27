import { calculateNextSrs, DEFAULT_EASE_FACTOR, isCardDue } from './srs';
import type { Card, CardSrs, TrainingState } from './types';
import { el } from './utils';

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
      dayOffset: typeof parsed.dayOffset === 'number' && Number.isFinite(parsed.dayOffset)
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
  const dueStatus = due
    ? 'devido agora'
    : `próx ${formatShortDate(card.srs.nextReviewAt)}`;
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

export function renderTrainingDebugPanel(state: TrainingState, now: number): HTMLElement | null {
  const current = state.queue[0];
  if (state.finished || !current) return null;

  const hadLapsed = state.lapsedIds.includes(current.id);
  const isEarlyPractice = state.mode === 'all';
  const previewForgot = calculateNextSrs(current, false, {
    hadLapsedInSession: hadLapsed,
    isEarlyPractice,
    now,
  });
  const previewRemember = calculateNextSrs(current, true, {
    hadLapsedInSession: hadLapsed,
    isEarlyPractice,
    now,
  });

  const queuePreview = state.queue
    .slice(0, 8)
    .map((card, index) => (index === 0 ? `[${card.word}]` : card.word))
    .join(' → ');
  const overflow = state.queue.length > 8 ? ` (+${state.queue.length - 8})` : '';

  const modeLabel =
    state.mode === 'due'
      ? 'modo: devidos'
      : state.mode === 'hard'
        ? 'modo: difíceis'
        : 'modo: praticar todos';
  const flags: string[] = [modeLabel];
  if (hadLapsed) flags.push('errou nesta sessão');

  return el(
    'aside',
    { className: 'debug-card' },
    el(
      'div',
      { className: 'debug-card__row' },
      el('span', { className: 'debug-card__key', text: 'Card' }),
      el('span', {
        className: 'debug-card__val',
        text: `${formatCardDebugLine(current, now)} · ${flags.join(' · ')}`,
      }),
    ),
    el(
      'div',
      { className: 'debug-card__row' },
      el('span', { className: 'debug-card__key', text: 'Se errar' }),
      el('span', {
        className: 'debug-card__val',
        text: `rep ${previewForgot.repetitions} · ease ${previewForgot.easeFactor.toFixed(2)} · reinsere +3 na fila`,
      }),
    ),
    el(
      'div',
      { className: 'debug-card__row' },
      el('span', { className: 'debug-card__key', text: 'Se lembrar' }),
      el('span', {
        className: 'debug-card__val',
        text: `rep ${previewRemember.repetitions} · int ${previewRemember.intervalDays}d · ease ${previewRemember.easeFactor.toFixed(2)} · próx ${formatShortDate(previewRemember.nextReviewAt)}`,
      }),
    ),
    el(
      'div',
      { className: 'debug-card__row' },
      el('span', { className: 'debug-card__key', text: `Fila (${state.queue.length})` }),
      el('span', { className: 'debug-card__val', text: `${queuePreview}${overflow}` }),
    ),
  );
}

export interface DebugDockCallbacks {
  onToggle: () => void;
  onAdvanceDays: (days: number) => void;
  onResetClock: () => void;
  onResetSrs: () => void;
}

export function renderDebugDock(
  debug: DebugState,
  dueCount: number,
  totalCards: number,
  callbacks: DebugDockCallbacks,
): HTMLElement {
  if (!debug.enabled) {
    return el('button', {
      className: 'debug-trigger',
      text: 'debug',
      attrs: {
        type: 'button',
        title: 'Ativar modo debug do algoritmo SM-2',
      },
      on: { click: callbacks.onToggle },
    });
  }

  const now = getVirtualNow(debug);
  const dateLabel =
    debug.dayOffset === 0
      ? `hoje (${formatShortDate(now)})`
      : `+${debug.dayOffset}d (${formatShortDate(now)})`;

  const logsBlock =
    debug.logs.length > 0
      ? el(
          'div',
          { className: 'debug-dock__logs' },
          ...debug.logs.slice(0, 3).map((entry) =>
            el(
              'div',
              {
                className: entry.remembered
                  ? 'debug-log debug-log--ok'
                  : 'debug-log debug-log--miss',
              },
              el('strong', { text: `${entry.word}: ` }),
              entry.summary,
            ),
          ),
        )
      : null;

  return el(
    'aside',
    { className: 'debug-dock', attrs: { 'aria-label': 'Painel de debug SM-2' } },
    el(
      'div',
      { className: 'debug-dock__top' },
      el(
        'div',
        { className: 'debug-dock__info' },
        el('span', { className: 'debug-dock__tag', text: 'SM-2 DEBUG' }),
        el('span', {
          className: 'debug-dock__clock',
          text: `${dateLabel} · ${dueCount}/${totalCards} devidos`,
        }),
      ),
      el(
        'div',
        { className: 'debug-dock__actions' },
        el('button', {
          className: 'debug-btn',
          text: '+1d',
          attrs: { type: 'button', title: 'Avançar 1 dia no relógio virtual' },
          on: { click: () => callbacks.onAdvanceDays(1) },
        }),
        el('button', {
          className: 'debug-btn',
          text: '+6d',
          attrs: { type: 'button', title: 'Avançar 6 dias no relógio virtual' },
          on: { click: () => callbacks.onAdvanceDays(6) },
        }),
        el('button', {
          className: 'debug-btn',
          text: '+15d',
          attrs: { type: 'button', title: 'Avançar 15 dias no relógio virtual' },
          on: { click: () => callbacks.onAdvanceDays(15) },
        }),
        debug.dayOffset > 0
          ? el('button', {
              className: 'debug-btn',
              text: 'Hoje',
              attrs: { type: 'button', title: 'Voltar relógio para hoje' },
              on: { click: callbacks.onResetClock },
            })
          : null,
        el('button', {
          className: 'debug-btn debug-btn--warn',
          text: 'Reset SRS',
          attrs: { type: 'button', title: 'Zerar histórico SM-2 de todos os cards' },
          on: { click: callbacks.onResetSrs },
        }),
        el('button', {
          className: 'debug-btn',
          text: 'Fechar',
          attrs: { type: 'button' },
          on: { click: callbacks.onToggle },
        }),
      ),
    ),
    logsBlock,
  );
}
