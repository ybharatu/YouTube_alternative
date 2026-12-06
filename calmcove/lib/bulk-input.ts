/**
 * Parsing for the comma-separated inputs in Settings.
 *
 * Kept pure and free of Prisma/Next imports so the splitting rules are unit
 * testable — the edge cases here (stray commas, duplicates, very long pastes)
 * are exactly the kind that are tedious to check through the UI.
 */

/** How many entries one submission may add. */
export const BULK_ADD_LIMIT = 50;

/**
 * Splits a raw input into clean entries.
 *
 * - Separators are commas and newlines, so pasting a column works too.
 * - Entries are trimmed and truncated to `maxLength`.
 * - Empty entries (`,,` or a trailing comma) are dropped.
 * - Duplicates within one submission are dropped, case-insensitively, so
 *   "politics, Politics" adds one entry rather than two near-identical ones.
 * - At most `limit` entries are returned.
 */
export function parseBulkValues(
  raw: string,
  maxLength: number,
  limit: number = BULK_ADD_LIMIT,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const part of raw.split(/[,\n]/)) {
    const value = part.trim().slice(0, maxLength);
    if (!value) continue;

    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    out.push(value);
    if (out.length >= limit) break;
  }

  return out;
}
