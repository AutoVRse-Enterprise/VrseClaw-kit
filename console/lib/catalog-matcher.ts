// ─── Catalog Matcher ─────────────────────────────────────────────────────────
// Token-overlap fuzzy scoring, used by the validator for "did you mean?"
// typo suggestions. No longer interacts with storyboard gaps — those are gone.
// Pure functions, no React.

import type { EnhancedArtSceneCatalog } from './art-scene-catalog';

// ─── Prefix Helpers ─────────────────────────────────────────────────────────

const KNOWN_PREFIXES = ['GRB_', 'TCH_', 'SMP_', 'PVT_', 'PP_'];

/** Strip art naming prefix: "GRB_SafetyDoor_D" → "SafetyDoor_D" */
export function stripPrefix(name: string): string {
  for (const pfx of KNOWN_PREFIXES) {
    if (name.startsWith(pfx)) return name.slice(pfx.length);
  }
  return name;
}

// ─── Tokenizer ──────────────────────────────────────────────────────────────

const NOISE_WORDS = new Set([
  'the', 'a', 'an', 'into', 'onto', 'with', 'to', 'on', 'in',
  'of', 'and', 'or', 'is', 'for', 'from', 'by',
]);

/**
 * Tokenize text into comparable lowercase tokens.
 * Splits on underscores, spaces, hyphens, and camelCase/PascalCase boundaries.
 */
export function tokenize(text: string, keepSingleChars = false): string[] {
  let clean = text;
  for (const pfx of KNOWN_PREFIXES) {
    if (clean.startsWith(pfx)) { clean = clean.slice(pfx.length); break; }
  }
  const parts = clean.split(/[_\s\-—]+/);
  const tokens: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    const camelParts = part.replace(/([a-z])([A-Z])/g, '$1 $2')
                           .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
                           .split(/\s+/);
    for (const cp of camelParts) {
      const lower = cp.toLowerCase();
      if (!lower) continue;
      if (lower.length === 1) {
        if (keepSingleChars) tokens.push(lower);
        continue;
      }
      if (NOISE_WORDS.has(lower)) continue;
      tokens.push(lower);
    }
  }
  return tokens;
}

// ─── Scoring ────────────────────────────────────────────────────────────────

/**
 * Score how well a query string fuzzy-matches a catalog name.
 * Returns 0.0 (no match) to 1.0+ (perfect match or better with suffix bonus).
 * Used by the validator to suggest "did you mean X?" for typos.
 */
export function scoreMatch(query: string, catalogName: string): number {
  const queryTokens = tokenize(query, true);
  const catalogTokens = tokenize(catalogName, true);
  if (queryTokens.length === 0 || catalogTokens.length === 0) return 0;

  const querySet = new Set(queryTokens);
  let overlapCount = 0;
  for (const t of catalogTokens) if (querySet.has(t)) overlapCount++;

  // Ratio against the larger set so near-equal names score highest.
  const ratio = overlapCount / Math.max(queryTokens.length, catalogTokens.length);

  // Small bonus when token sets overlap symmetrically (handles slight reorderings).
  const catalogSet = new Set(catalogTokens);
  let symmetricHits = 0;
  for (const t of querySet) if (catalogSet.has(t)) symmetricHits++;
  const symmetricBonus = symmetricHits / Math.max(querySet.size, catalogSet.size) * 0.2;

  return ratio + symmetricBonus;
}

/**
 * Find the best fuzzy match for a query string across an entire catalog.
 * Returns null if no match exceeds the threshold.
 */
export function findBestCatalogMatch(
  query: string,
  catalog: EnhancedArtSceneCatalog,
  threshold = 0.3,
): { name: string; score: number } | null {
  let best: { name: string; score: number } | null = null;
  for (const obj of catalog.objects) {
    const score = scoreMatch(query, obj.name);
    if (score >= threshold && (!best || score > best.score)) {
      best = { name: obj.name, score };
    }
  }
  return best;
}
