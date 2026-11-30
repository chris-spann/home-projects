// Fractional ranks (global order). Keys are compared by code point, NOT locale collation —
// Postgres' ORDER BY on text uses the database collation, so sort ranks in TypeScript.
import { generateKeyBetween } from "fractional-indexing";

export function compareRank(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortByRank<T extends { rank: string }>(items: readonly T[]): T[] {
  return [...items].sort((x, y) => compareRank(x.rank, y.rank));
}

export function maxRank(ranks: readonly string[]): string | null {
  let max: string | null = null;
  for (const r of ranks) if (max === null || r > max) max = r;
  return max;
}

export function minRank(ranks: readonly string[]): string | null {
  let min: string | null = null;
  for (const r of ranks) if (min === null || r < min) min = r;
  return min;
}

/** A rank after every existing rank. */
export function rankAtEnd(ranks: readonly string[]): string {
  return generateKeyBetween(maxRank(ranks), null);
}

/**
 * A rank strictly between `after` and `before` (either null = open end). Tolerates stale or
 * colliding neighbours: if they're equal or out of order, `allRanks` is used to find the next
 * distinct rank above `after` so the item still lands right after it.
 */
export function rankBetween(
  after: string | null,
  before: string | null,
  allRanks: readonly string[] = [],
): string {
  if (after !== null && before !== null && compareRank(after, before) >= 0) {
    return generateKeyBetween(after, minRank(allRanks.filter((r) => r > after)));
  }
  return generateKeyBetween(after, before);
}
