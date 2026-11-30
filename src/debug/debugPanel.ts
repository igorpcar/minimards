import { calculateNextSrs } from '../core/srs';
import type { TrainingState } from '../types';
import { el } from '../utils/dom';
import {
  formatCardDebugLine,
  formatShortDate,
  getVirtualNow,
  type DebugState,
} from './debugState';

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
