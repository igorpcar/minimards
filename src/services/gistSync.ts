import {
  loadActivity,
  loadCards,
  loadDeletedIds,
  normalizeActivityMap,
  normalizeCardsList,
  normalizeDeletedMap,
  saveActivity,
  saveCards,
  saveDeletedIds,
} from '../core/storage';
import type { Card, CardSrs, CardStats, DailyActivity, DeletedMap, GistConfig } from '../types';

const GIST_CONFIG_KEY = 'minimards:gist';
const GIST_FILENAME = 'minimards.json';
const GIST_DESCRIPTION = 'minimards — flashcards data';
const GITHUB_API = 'https://api.github.com';

interface GistPayload {
  version: 1;
  updatedAt: number;
  cards: Card[];
  deletedIds: DeletedMap;
  activity: DailyActivity;
}

interface GitHubGistFile {
  filename?: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

interface GitHubGistResponse {
  id: string;
  html_url?: string;
  files?: Record<string, GitHubGistFile>;
}

export function loadGistConfig(): GistConfig | null {
  try {
    const raw = window.localStorage.getItem(GIST_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GistConfig>;
    if (typeof parsed.token !== 'string' || typeof parsed.gistId !== 'string') return null;
    const token = parsed.token.trim();
    const gistId = parsed.gistId.trim();
    if (!token || !gistId) return null;
    return {
      token,
      gistId,
      htmlUrl: typeof parsed.htmlUrl === 'string' ? parsed.htmlUrl : undefined,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveGistConfig(config: GistConfig): void {
  window.localStorage.setItem(GIST_CONFIG_KEY, JSON.stringify(config));
}

export function clearGistConfig(): void {
  window.localStorage.removeItem(GIST_CONFIG_KEY);
}

function buildHeaders(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

async function parseGitHubError(response: Response): Promise<string> {
  if (response.status === 401) {
    return 'Token inválido ou expirado. Verifique as permissões (escopo gist).';
  }
  if (response.status === 403) {
    return 'Sem permissão no GitHub. Confirme se o token possui acesso a Gists.';
  }
  if (response.status === 404) {
    return 'Gist não encontrado. Verifique o Gist ID ou deixe em branco para criar um novo.';
  }
  try {
    const body = (await response.json()) as { message?: string };
    if (body.message) return `GitHub: ${body.message}`;
  } catch {
    // fallback genérico
  }
  return `Erro ao comunicar com o GitHub (HTTP ${response.status}).`;
}

function pickNewerSrs(a: CardSrs | undefined, b: CardSrs | undefined): CardSrs | undefined {
  if (!a) return b;
  if (!b) return a;
  const timeA = a.lastReviewedAt ?? a.nextReviewAt;
  const timeB = b.lastReviewedAt ?? b.nextReviewAt;
  return timeB > timeA ? b : a;
}

function mergeStats(a: CardStats | undefined, b: CardStats | undefined): CardStats | undefined {
  if (!a) return b;
  if (!b) return a;
  const remembered = Math.max(a.remembered, b.remembered);
  const forgot = Math.max(a.forgot, b.forgot);
  const reviews = Math.max(a.reviews, b.reviews, remembered + forgot);
  return reviews > 0 ? { reviews, remembered, forgot } : undefined;
}

function mergeTwoCards(local: Card, remote: Card): Card {
  const base = remote.updatedAt > local.updatedAt ? remote : local;
  const srs = pickNewerSrs(local.srs, remote.srs);
  const stats = mergeStats(local.stats, remote.stats);
  return {
    ...base,
    createdAt: Math.min(local.createdAt, remote.createdAt),
    srs,
    stats,
  };
}

function mergeActivityMaps(local: DailyActivity, remote: DailyActivity): DailyActivity {
  const result: DailyActivity = {};
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  for (const key of keys) {
    const a = local[key];
    const b = remote[key];
    const remembered = Math.max(a?.remembered ?? 0, b?.remembered ?? 0);
    const forgot = Math.max(a?.forgot ?? 0, b?.forgot ?? 0);
    if (remembered + forgot > 0) {
      result[key] = { remembered, forgot };
    }
  }
  return result;
}

export function mergeDatasets(
  localCards: readonly Card[],
  localDeleted: DeletedMap,
  remoteCards: readonly Card[],
  remoteDeleted: DeletedMap,
  now = Date.now(),
  localActivity: DailyActivity = {},
  remoteActivity: DailyActivity = {},
): { cards: Card[]; deletedIds: DeletedMap; activity: DailyActivity } {
  const deletedIds: DeletedMap = normalizeDeletedMap({ ...localDeleted }, now);
  for (const [id, ts] of Object.entries(normalizeDeletedMap(remoteDeleted, now))) {
    const existing = deletedIds[id];
    if (existing === undefined || ts > existing) {
      deletedIds[id] = ts;
    }
  }

  const byId = new Map<string, Card>();
  for (const card of localCards) {
    byId.set(card.id, card);
  }
  for (const remote of remoteCards) {
    const existing = byId.get(remote.id);
    if (!existing) {
      byId.set(remote.id, remote);
    } else {
      byId.set(remote.id, mergeTwoCards(existing, remote));
    }
  }

  const mergedCards: Card[] = [];
  for (const card of byId.values()) {
    const deletedAt = deletedIds[card.id];
    const lastActivity = Math.max(card.updatedAt, card.srs?.lastReviewedAt ?? 0);
    if (deletedAt !== undefined && deletedAt >= lastActivity) {
      continue;
    }
    if (deletedAt !== undefined && lastActivity > deletedAt) {
      delete deletedIds[card.id];
    }
    mergedCards.push(card);
  }

  mergedCards.sort((a, b) => b.createdAt - a.createdAt);

  const activity = mergeActivityMaps(
    normalizeActivityMap(localActivity),
    normalizeActivityMap(remoteActivity),
  );

  return { cards: mergedCards, deletedIds, activity };
}

function serializePayload(
  cards: Card[],
  deletedIds: DeletedMap,
  activity: DailyActivity,
  updatedAt = Date.now(),
): string {
  const payload: GistPayload = {
    version: 1,
    updatedAt,
    cards,
    deletedIds,
    activity,
  };
  return JSON.stringify(payload, null, 2);
}

function fingerprintDataset(
  cards: readonly Card[],
  deletedIds: DeletedMap,
  activity: DailyActivity,
): string {
  const sortedDeleted = Object.keys(deletedIds)
    .sort()
    .map((key) => [key, deletedIds[key]]);
  const sortedActivity = Object.keys(activity)
    .sort()
    .map((key) => [key, activity[key]]);
  return JSON.stringify({ cards, deletedIds: sortedDeleted, activity: sortedActivity });
}

function parseRemoteContent(raw: string): {
  cards: Card[];
  deletedIds: DeletedMap;
  activity: DailyActivity;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { cards: [], deletedIds: {}, activity: {} };

  const parsed: unknown = JSON.parse(trimmed);
  if (Array.isArray(parsed)) {
    return { cards: normalizeCardsList(parsed), deletedIds: {}, activity: {} };
  }
  if (typeof parsed === 'object' && parsed !== null) {
    const obj = parsed as Record<string, unknown>;
    return {
      cards: normalizeCardsList(obj.cards),
      deletedIds: normalizeDeletedMap(obj.deletedIds),
      activity: normalizeActivityMap(obj.activity),
    };
  }
  return { cards: [], deletedIds: {}, activity: {} };
}

async function readGistDataset(
  gist: GitHubGistResponse,
): Promise<{ cards: Card[]; deletedIds: DeletedMap; activity: DailyActivity; hasFile: boolean }> {
  const file = gist.files?.[GIST_FILENAME];
  if (!file) {
    return { cards: [], deletedIds: {}, activity: {}, hasFile: false };
  }

  let content = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url);
    if (!rawRes.ok) {
      throw new Error(`Não foi possível baixar o conteúdo completo do Gist (HTTP ${rawRes.status}).`);
    }
    content = await rawRes.text();
  }

  try {
    const parsed = parseRemoteContent(content);
    return { ...parsed, hasFile: true };
  } catch {
    throw new Error('O arquivo minimards.json no Gist não contém um JSON válido.');
  }
}

async function fetchGistById(token: string, gistId: string): Promise<GitHubGistResponse> {
  const response = await fetch(`${GITHUB_API}/gists/${encodeURIComponent(gistId)}`, {
    method: 'GET',
    headers: buildHeaders(token),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(await parseGitHubError(response));
  }
  return (await response.json()) as GitHubGistResponse;
}

async function findExistingMinimardsGist(token: string): Promise<GitHubGistResponse | null> {
  const response = await fetch(`${GITHUB_API}/gists?per_page=100`, {
    method: 'GET',
    headers: buildHeaders(token),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(await parseGitHubError(response));
  }
  const gists = (await response.json()) as GitHubGistResponse[];
  const found = gists.find((gist) => Boolean(gist.files?.[GIST_FILENAME]));
  if (!found) return null;
  return fetchGistById(token, found.id);
}

async function createMinimardsGist(
  token: string,
  cards: Card[],
  deletedIds: DeletedMap,
  activity: DailyActivity,
): Promise<GitHubGistResponse> {
  const response = await fetch(`${GITHUB_API}/gists`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: serializePayload(cards, deletedIds, activity),
        },
      },
    }),
  });
  if (!response.ok) {
    throw new Error(await parseGitHubError(response));
  }
  return (await response.json()) as GitHubGistResponse;
}

async function patchMinimardsGist(
  token: string,
  gistId: string,
  cards: Card[],
  deletedIds: DeletedMap,
  activity: DailyActivity,
): Promise<GitHubGistResponse> {
  const response = await fetch(`${GITHUB_API}/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    headers: buildHeaders(token),
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      files: {
        [GIST_FILENAME]: {
          content: serializePayload(cards, deletedIds, activity),
        },
      },
    }),
  });
  if (!response.ok) {
    throw new Error(await parseGitHubError(response));
  }
  return (await response.json()) as GitHubGistResponse;
}

export interface SyncResult {
  config: GistConfig;
  cards: Card[];
  activity: DailyActivity;
  pushed: boolean;
}

function extractGistId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/gist\.github\.com\/(?:[^/]+\/)?([a-f0-9]+)/i);
  if (match?.[1]) return match[1];
  return trimmed;
}

export async function connectGist(tokenInput: string, gistIdInput?: string): Promise<SyncResult> {
  const token = tokenInput.trim();
  if (!token) {
    throw new Error('Informe um token do GitHub.');
  }

  const explicitId = extractGistId(gistIdInput ?? '');
  const localCards = loadCards();
  const localDeleted = loadDeletedIds();
  const localActivity = loadActivity();

  let gist: GitHubGistResponse | null = null;

  if (explicitId) {
    gist = await fetchGistById(token, explicitId);
  } else {
    gist = await findExistingMinimardsGist(token);
  }

  if (!gist) {
    const created = await createMinimardsGist(token, localCards, localDeleted, localActivity);
    const config: GistConfig = {
      token,
      gistId: created.id,
      htmlUrl: created.html_url,
      lastSyncedAt: Date.now(),
    };
    saveGistConfig(config);
    return { config, cards: localCards, activity: localActivity, pushed: true };
  }

  const remote = await readGistDataset(gist);
  const merged = mergeDatasets(
    localCards,
    localDeleted,
    remote.cards,
    remote.deletedIds,
    Date.now(),
    localActivity,
    remote.activity,
  );
  saveCards(merged.cards);
  saveDeletedIds(merged.deletedIds);
  saveActivity(merged.activity);

  const remoteFp = fingerprintDataset(remote.cards, remote.deletedIds, remote.activity);
  const mergedFp = fingerprintDataset(merged.cards, merged.deletedIds, merged.activity);
  let pushed = false;

  if (!remote.hasFile || remoteFp !== mergedFp) {
    await patchMinimardsGist(token, gist.id, merged.cards, merged.deletedIds, merged.activity);
    pushed = true;
  }

  const config: GistConfig = {
    token,
    gistId: gist.id,
    htmlUrl: gist.html_url,
    lastSyncedAt: Date.now(),
  };
  saveGistConfig(config);

  return { config, cards: merged.cards, activity: merged.activity, pushed };
}

export async function syncWithGist(config: GistConfig): Promise<SyncResult> {
  const gist = await fetchGistById(config.token, config.gistId);
  const remote = await readGistDataset(gist);

  const localCards = loadCards();
  const localDeleted = loadDeletedIds();
  const localActivity = loadActivity();
  const merged = mergeDatasets(
    localCards,
    localDeleted,
    remote.cards,
    remote.deletedIds,
    Date.now(),
    localActivity,
    remote.activity,
  );

  saveCards(merged.cards);
  saveDeletedIds(merged.deletedIds);
  saveActivity(merged.activity);

  const remoteFp = fingerprintDataset(remote.cards, remote.deletedIds, remote.activity);
  const mergedFp = fingerprintDataset(merged.cards, merged.deletedIds, merged.activity);
  let pushed = false;

  if (!remote.hasFile || remoteFp !== mergedFp) {
    await patchMinimardsGist(
      config.token,
      config.gistId,
      merged.cards,
      merged.deletedIds,
      merged.activity,
    );
    pushed = true;
  }

  const updatedConfig: GistConfig = {
    ...config,
    htmlUrl: gist.html_url ?? config.htmlUrl,
    lastSyncedAt: Date.now(),
  };
  saveGistConfig(updatedConfig);

  return { config: updatedConfig, cards: merged.cards, activity: merged.activity, pushed };
}
