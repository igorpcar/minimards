export interface TranslationResult {
  primary: string;
  alternatives: string[];
}

const cache = new Map<string, TranslationResult>();

function dedupeSuggestions(primary: string, extras: string[], maxAlternatives = 3): string[] {
  const seen = new Set<string>([primary.toLowerCase()]);
  const result: string[] = [];

  for (const item of extras) {
    const cleaned = item.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxAlternatives) break;
  }

  return result;
}

function parseGoogleTranslateResponse(data: unknown): TranslationResult | null {
  if (!Array.isArray(data)) return null;

  const segments = data[0];
  if (!Array.isArray(segments)) return null;

  const parts: string[] = [];
  for (const segment of segments) {
    if (Array.isArray(segment) && typeof segment[0] === 'string') {
      parts.push(segment[0]);
    }
  }

  const primary = parts.join('').trim();
  if (!primary) return null;

  const extras: string[] = [];
  const dictGroups = data[1];
  if (Array.isArray(dictGroups)) {
    for (const group of dictGroups) {
      if (!Array.isArray(group)) continue;
      const terms = group[1];
      if (!Array.isArray(terms)) continue;
      for (const term of terms) {
        if (typeof term === 'string') {
          extras.push(term);
        }
      }
    }
  }

  return {
    primary,
    alternatives: dedupeSuggestions(primary, extras),
  };
}

export async function translateEnToPt(
  text: string,
  options: { includeAlternatives?: boolean; bypassCache?: boolean; signal?: AbortSignal } = {},
): Promise<TranslationResult | null> {
  const cleaned = text.trim();
  if (cleaned.length < 2) return null;

  const includeAlternatives = options.includeAlternatives ?? false;
  const cacheKey = `${includeAlternatives ? 'w' : 's'}:${cleaned.toLowerCase()}`;
  if (!options.bypassCache) {
    const cached = cache.get(cacheKey);
    if (cached) return cached;
  }

  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'en',
    tl: 'pt',
    q: cleaned,
  });
  params.append('dt', 't');
  if (includeAlternatives) {
    params.append('dt', 'bd');
  }

  const response = await fetch(
    `https://translate.googleapis.com/translate_a/single?${params.toString()}`,
    { signal: options.signal },
  );

  if (!response.ok) {
    throw new Error(`Erro na tradução (${response.status})`);
  }

  const data: unknown = await response.json();
  const parsed = parseGoogleTranslateResponse(data);
  if (!parsed) return null;

  const result: TranslationResult = includeAlternatives
    ? parsed
    : { primary: parsed.primary, alternatives: [] };

  cache.set(cacheKey, result);
  return result;
}
