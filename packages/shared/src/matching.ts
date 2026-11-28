/**
 * Resolves spoken references ("maths", "the gravity room", "physics palace")
 * to stable ids. Used by the app when executing navigation commands and by
 * the mock agent. Deterministic and dependency-free.
 */

const FILLER_WORDS = new Set([
  'the', 'my', 'a', 'an', 'our', 'to', 'of', 'room', 'palace', 'palacio', 'sala', 'cuarto',
  'el', 'la', 'de', 'del', 'mi', 'please', 'one',
]);

const SYNONYMS: Record<string, string> = {
  maths: 'mathematics',
  math: 'mathematics',
  matematicas: 'mathematics',
  mates: 'mathematics',
  fisica: 'physics',
  cs: 'computer science',
  informatica: 'computer science',
  computing: 'computer science',
  multiplicacion: 'multiplication',
  gravedad: 'gravity',
  biologia: 'biology',
};

export function normalizeText(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ');
  return base
    .split(/\s+/)
    .filter((word) => word && !FILLER_WORDS.has(word))
    .map((word) => SYNONYMS[word] ?? word)
    .join(' ')
    .trim();
}

export interface Named {
  id: string;
  name: string;
  /** Extra searchable text (subject, topic, key concepts). */
  aliases?: string[];
}

export type MatchResult<T> =
  | { kind: 'match'; item: T; score: number }
  | { kind: 'ambiguous'; candidates: T[] }
  | { kind: 'none' };

function scoreCandidate(query: string, candidate: Named): number {
  if (!query) return 0;
  if (candidate.id === query) return 100;
  const name = normalizeText(candidate.name);
  if (name === query) return 90;
  const aliases = (candidate.aliases ?? []).map(normalizeText);
  if (aliases.includes(query)) return 80;
  if (name.startsWith(query) || query.startsWith(name)) return 70;
  if (name.includes(query) || (name && query.includes(name))) return 60;
  if (aliases.some((alias) => alias && (alias.includes(query) || query.includes(alias)))) return 50;
  const queryTokens = new Set(query.split(' '));
  const tokens = [name, ...aliases].join(' ').split(' ').filter(Boolean);
  const overlap = tokens.filter((token) => queryTokens.has(token) || [...queryTokens].some((q) => q.length > 3 && token.startsWith(q))).length;
  return overlap > 0 ? 20 + Math.min(20, overlap * 10) : 0;
}

export function resolveByName<T extends Named>(items: readonly T[], rawQuery: string): MatchResult<T> {
  const trimmed = rawQuery.trim();
  const byId = items.find((item) => item.id === trimmed);
  if (byId) return { kind: 'match', item: byId, score: 100 };

  const query = normalizeText(trimmed);
  const scored = items
    .map((item) => ({ item, score: scoreCandidate(query, item) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best) return { kind: 'none' };
  const tied = scored.filter((entry) => entry.score === best.score);
  if (tied.length > 1) return { kind: 'ambiguous', candidates: tied.map((entry) => entry.item) };
  return { kind: 'match', item: best.item, score: best.score };
}
