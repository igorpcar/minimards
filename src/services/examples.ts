const cache = new Map<string, string[]>();

const HTML_ENTITIES: Record<string, string> = {
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': ' ',
};

export function cleanExampleText(raw: string): string {
  const withoutTags = raw.replace(/<[^>]*>/g, '');
  const decoded = withoutTags
    .replace(/&(?:quot|#39|apos|amp|lt|gt|nbsp);/g, (entity) => HTML_ENTITIES[entity] ?? entity)
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const num = Number.parseInt(code, 10);
      return Number.isFinite(num) ? String.fromCharCode(num) : '';
    });

  const normalized = decoded.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';

  // ensure a capitalized first letter and clean ending punctuation when missing
  const capitalized = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  return /[.!?]["']?$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

function rankExamples(candidates: string[], maxCount = 6): string[] {
  const seen = new Set<string>();
  const valid: string[] = [];

  for (const candidate of candidates) {
    const cleaned = cleanExampleText(candidate);
    if (cleaned.length < 12 || cleaned.length > 140) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(cleaned);
  }

  // prefer natural sentences of ideal length for flashcards (~28 to 85 chars)
  valid.sort((a, b) => {
    const score = (len: number) => {
      if (len >= 28 && len <= 85) return 0;
      return Math.min(Math.abs(len - 28), Math.abs(len - 85));
    };
    return score(a.length) - score(b.length);
  });

  return valid.slice(0, maxCount);
}

export function parseFreeDictionaryExamples(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  const examples: string[] = [];

  for (const entry of data) {
    if (typeof entry !== 'object' || entry === null) continue;
    const meanings = (entry as { meanings?: unknown }).meanings;
    if (!Array.isArray(meanings)) continue;

    for (const meaning of meanings) {
      if (typeof meaning !== 'object' || meaning === null) continue;
      const definitions = (meaning as { definitions?: unknown }).definitions;
      if (!Array.isArray(definitions)) continue;

      for (const def of definitions) {
        if (typeof def !== 'object' || def === null) continue;
        const example = (def as { example?: unknown }).example;
        if (typeof example === 'string') {
          examples.push(example);
        }
      }
    }
  }

  return examples;
}

export function parseGoogleExamples(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  const examples: string[] = [];
  const container = data[13];

  if (!Array.isArray(container)) return examples;
  const list = container[0];
  if (!Array.isArray(list)) return examples;

  for (const item of list) {
    if (Array.isArray(item) && typeof item[0] === 'string') {
      examples.push(item[0]);
    }
  }

  return examples;
}

async function fetchFromFreeDictionary(word: string, signal?: AbortSignal): Promise<string[]> {
  if (/\s/.test(word)) return [];
  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
      { signal },
    );
    if (!response.ok) return [];
    const data: unknown = await response.json();
    return parseFreeDictionaryExamples(data);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return [];
  }
}

async function fetchFromGoogleExamples(word: string, signal?: AbortSignal): Promise<string[]> {
  try {
    const params = new URLSearchParams({
      client: 'gtx',
      sl: 'en',
      tl: 'pt',
      dt: 'ex',
      q: word,
    });
    const response = await fetch(
      `https://translate.googleapis.com/translate_a/single?${params.toString()}`,
      { signal },
    );
    if (!response.ok) return [];
    const data: unknown = await response.json();
    return parseGoogleExamples(data);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return [];
  }
}

export async function fetchExampleSentences(
  word: string,
  options: { bypassCache?: boolean; signal?: AbortSignal } = {},
): Promise<string[]> {
  const cleaned = word.trim();
  if (cleaned.length < 2) return [];
  // avoid fetching examples for inputs that already look like long sentences
  if (cleaned.split(/\s+/).length > 4) return [];

  const cacheKey = cleaned.toLowerCase();
  if (!options.bypassCache) {
    const cached = cache.get(cacheKey);
    if (cached) return cached;
  }

  const [dictExamples, googleExamples] = await Promise.all([
    fetchFromFreeDictionary(cleaned, options.signal),
    fetchFromGoogleExamples(cleaned, options.signal),
  ]);

  const ranked = rankExamples([...dictExamples, ...googleExamples]);
  cache.set(cacheKey, ranked);
  return ranked;
}
