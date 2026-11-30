import type { SyncState } from '../../types';
import { el } from '../../utils/dom';
import { iconClose, iconRefresh } from '../icons';

const GITHUB_TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=gist&description=minimards';

export interface SyncModalCallbacks {
  onConnect: (token: string, gistId: string) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onDisconnect: () => void;
  onClose: () => void;
}

function formatLastSynced(timestamp?: number): string {
  if (!timestamp) return 'Ainda não sincronizado';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 15) return 'Sincronizado agora';
  if (diffSec < 60) return `Sincronizado há ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Sincronizado há ${diffMin} min`;
  return `Sincronizado em ${new Date(timestamp).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function renderSyncModal(
  sync: SyncState,
  callbacks: SyncModalCallbacks,
): { element: HTMLElement; cleanup: () => void; focus: () => void } {
  const config = sync.config;
  const isBusy = sync.status === 'syncing';

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      callbacks.onClose();
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  let focusTarget: HTMLElement | null = null;
  let body: HTMLElement;

  if (!config) {
    const tokenInput = el('input', {
      className: 'field__input',
      attrs: {
        id: 'gist-token',
        name: 'token',
        type: 'password',
        required: true,
        autocomplete: 'off',
        placeholder: 'ghp_... ou github_pat_...',
      },
    });
    focusTarget = tokenInput;

    const gistIdInput = el('input', {
      className: 'field__input',
      attrs: {
        id: 'gist-id',
        name: 'gistId',
        type: 'text',
        autocomplete: 'off',
        placeholder: 'Opcional — detecta ou cria automaticamente',
      },
    });

    const errorText = el('p', {
      className: 'form-error',
      text: sync.error ?? '',
      attrs: { role: 'alert', hidden: !sync.error },
    });

    const submitBtn = el('button', {
      className: 'btn btn--primary',
      text: isBusy ? 'Conectando...' : 'Conectar',
      attrs: { type: 'submit', disabled: isBusy },
    });

    body = el(
      'form',
      {
        className: 'modal__form',
        attrs: { novalidate: true },
        on: {
          submit: (event) => {
            event.preventDefault();
            const token = tokenInput.value.trim();
            if (!token) {
              errorText.textContent = 'Informe seu token do GitHub com permissão de gist.';
              errorText.hidden = false;
              tokenInput.focus();
              return;
            }
            errorText.hidden = true;
            void callbacks.onConnect(token, gistIdInput.value.trim());
          },
        },
      },
      el(
        'p',
        { className: 'sync-desc' },
        'Salve seus cards em um Gist privado na sua conta do GitHub. ',
        el('a', {
          className: 'sync-link',
          text: 'Criar token (escopo gist)',
          attrs: {
            href: GITHUB_TOKEN_URL,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
        }),
      ),
      el(
        'div',
        { className: 'field' },
        el('label', {
          className: 'field__label',
          text: 'GitHub Token',
          attrs: { for: 'gist-token' },
        }),
        tokenInput,
      ),
      el(
        'div',
        { className: 'field' },
        el(
          'label',
          { className: 'field__label', attrs: { for: 'gist-id' } },
          'Gist ID ',
          el('span', { className: 'field__optional', text: '(opcional)' }),
        ),
        gistIdInput,
      ),
      errorText,
      el(
        'div',
        { className: 'modal__footer' },
        el('div', { className: 'modal__footer-left' }),
        el(
          'div',
          { className: 'modal__footer-right' },
          el('button', {
            className: 'btn btn--ghost',
            text: 'Cancelar',
            attrs: { type: 'button' },
            on: { click: callbacks.onClose },
          }),
          submitBtn,
        ),
      ),
    );
  } else {
    const gistUrl = config.htmlUrl ?? `https://gist.github.com/${config.gistId}`;
    const shortId =
      config.gistId.length > 14 ? `${config.gistId.slice(0, 12)}…` : config.gistId;

    const statusDotClass =
      sync.status === 'error'
        ? 'sync-status-dot sync-status-dot--bad'
        : sync.status === 'syncing'
          ? 'sync-status-dot sync-status-dot--syncing'
          : 'sync-status-dot sync-status-dot--good';

    const syncNowBtn = el(
      'button',
      {
        className: 'btn btn--primary',
        attrs: { type: 'button', disabled: isBusy },
        on: {
          click: () => {
            void callbacks.onSyncNow();
          },
        },
      },
      iconRefresh(14),
      el('span', { text: isBusy ? 'Sincronizando...' : 'Sincronizar' }),
    );
    focusTarget = syncNowBtn;

    body = el(
      'div',
      { className: 'modal__form' },
      el(
        'div',
        { className: 'sync-summary' },
        el(
          'div',
          { className: 'sync-summary__row' },
          el('span', { className: statusDotClass, attrs: { 'aria-hidden': 'true' } }),
          el('span', {
            className: 'sync-summary__state',
            text:
              sync.status === 'syncing'
                ? 'Sincronizando...'
                : sync.status === 'error'
                  ? 'Falha na última sincronização'
                  : formatLastSynced(config.lastSyncedAt),
          }),
        ),
        el(
          'div',
          { className: 'sync-summary__meta' },
          el('span', { className: 'sync-summary__id', text: `minimards.json · ${shortId}` }),
          el('a', {
            className: 'sync-link',
            text: 'Abrir no GitHub',
            attrs: {
              href: gistUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
          }),
        ),
      ),
      sync.error
        ? el('p', { className: 'form-error', text: sync.error, attrs: { role: 'alert' } })
        : null,
      el(
        'p',
        { className: 'sync-note' },
        'As alterações são salvas localmente na hora e enviadas automaticamente para o Gist privado.',
      ),
      el(
        'div',
        { className: 'modal__footer' },
        el(
          'div',
          { className: 'modal__footer-left' },
          el('button', {
            className: 'btn btn--danger-ghost',
            text: 'Desconectar',
            attrs: {
              type: 'button',
              title: 'Remove apenas o token deste navegador (seus cards locais são mantidos)',
            },
            on: { click: callbacks.onDisconnect },
          }),
        ),
        el('div', { className: 'modal__footer-right' }, syncNowBtn),
      ),
    );
  }

  const dialog = el(
    'div',
    {
      className: 'modal',
      attrs: {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'sync-modal-title',
      },
      on: {
        click: (event) => event.stopPropagation(),
      },
    },
    el(
      'div',
      { className: 'modal__header' },
      el('h2', {
        className: 'modal__title',
        text: 'Sincronização · GitHub Gist',
        attrs: { id: 'sync-modal-title' },
      }),
      el(
        'button',
        {
          className: 'icon-btn',
          attrs: { type: 'button', 'aria-label': 'Fechar' },
          on: { click: callbacks.onClose },
        },
        iconClose(16),
      ),
    ),
    body,
  );

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      on: { click: callbacks.onClose },
    },
    dialog,
  );

  return {
    element: backdrop,
    cleanup: () => {
      window.removeEventListener('keydown', handleKeyDown);
    },
    focus: () => {
      focusTarget?.focus();
    },
  };
}
