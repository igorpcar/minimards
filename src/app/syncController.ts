import { clearGistConfig, connectGist, syncWithGist } from '../services/gistSync';
import type { AppState } from './state';

const SYNC_DEBOUNCE_MS = 1500;

export interface SyncControllerDeps {
  onRender: () => void;
  shouldRenderStatus: () => boolean;
}

export interface SyncController {
  runSync: () => Promise<void>;
  scheduleSync: (delayMs?: number) => void;
  cancelScheduledSync: () => void;
  connect: (token: string, gistId: string) => Promise<void>;
  disconnect: () => void;
}

export function createSyncController(
  state: AppState,
  deps: SyncControllerDeps,
): SyncController {
  let syncDebounceTimer: number | null = null;
  let syncInFlight = false;

  const cancelScheduledSync = (): void => {
    if (syncDebounceTimer !== null) {
      window.clearTimeout(syncDebounceTimer);
      syncDebounceTimer = null;
    }
  };

  const scheduleSync = (delayMs = SYNC_DEBOUNCE_MS): void => {
    if (!state.sync.config) return;
    state.sync = { ...state.sync, dirty: true };
    cancelScheduledSync();
    syncDebounceTimer = window.setTimeout(() => {
      syncDebounceTimer = null;
      void runSync();
    }, delayMs);
  };

  const runSync = async (): Promise<void> => {
    const config = state.sync.config;
    if (!config) return;

    cancelScheduledSync();

    if (syncInFlight) {
      state.sync = { ...state.sync, dirty: true };
      return;
    }

    syncInFlight = true;
    state.sync = {
      ...state.sync,
      status: 'syncing',
      error: null,
      dirty: false,
    };
    if (deps.shouldRenderStatus()) deps.onRender();

    try {
      const result = await syncWithGist(config);
      state.cards = result.cards;
      state.activity = result.activity;
      state.sync = {
        ...state.sync,
        config: result.config,
        status: 'idle',
        error: null,
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Erro desconhecido ao sincronizar com o GitHub.';
      state.sync = {
        ...state.sync,
        status: 'error',
        error: message,
      };
    } finally {
      syncInFlight = false;
      if (deps.shouldRenderStatus()) deps.onRender();

      if (state.sync.dirty && state.sync.config && state.sync.status !== 'error') {
        scheduleSync(400);
      }
    }
  };

  const connect = async (token: string, gistId: string): Promise<void> => {
    cancelScheduledSync();
    syncInFlight = true;
    state.sync = {
      ...state.sync,
      status: 'syncing',
      error: null,
    };
    deps.onRender();

    try {
      const result = await connectGist(token, gistId);
      state.cards = result.cards;
      state.activity = result.activity;
      state.sync = {
        config: result.config,
        status: 'idle',
        error: null,
        dirty: false,
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Não foi possível conectar ao GitHub Gist.';
      state.sync = {
        ...state.sync,
        status: state.sync.config ? 'error' : 'disconnected',
        error: message,
      };
    } finally {
      syncInFlight = false;
      deps.onRender();
    }
  };

  const disconnect = (): void => {
    cancelScheduledSync();
    clearGistConfig();
    state.sync = {
      config: null,
      status: 'disconnected',
      error: null,
      dirty: false,
    };
    deps.onRender();
  };

  return {
    runSync,
    scheduleSync,
    cancelScheduledSync,
    connect,
    disconnect,
  };
}
