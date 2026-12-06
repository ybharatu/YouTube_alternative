/**
 * Comma-separated entry parsing for the Settings forms.
 *
 * The splitting rules are where the fiddly cases live — stray commas, pasted
 * columns, case-variant duplicates, huge pastes — so they are pinned here rather
 * than checked by hand through the UI.
 */
import { describe, expect, it } from 'vitest';
import { BULK_ADD_LIMIT, parseBulkValues } from '../lib/bulk-input';

describe('parseBulkValues', () => {
  it('splits on commas and trims each entry', () => {
    expect(parseBulkValues('pottery, birdwatching , woodwork', 40))
      .toEqual(['pottery', 'birdwatching', 'woodwork']);
  });

  it('treats newlines as separators, so a pasted column works', () => {
    expect(parseBulkValues('pottery\nbirdwatching\nwoodwork', 40))
      .toEqual(['pottery', 'birdwatching', 'woodwork']);
    expect(parseBulkValues('a,\nb, c', 40)).toEqual(['a', 'b', 'c']);
  });

  it('drops empty entries from stray or trailing commas', () => {
    expect(parseBulkValues('a,, b,', 40)).toEqual(['a', 'b']);
    expect(parseBulkValues('   ,  , ', 40)).toEqual([]);
    expect(parseBulkValues('', 40)).toEqual([]);
  });

  it('drops duplicates within one submission, ignoring case', () => {
    expect(parseBulkValues('politics, Politics, POLITICS', 40)).toEqual(['politics']);
    expect(parseBulkValues('a, b, a', 40)).toEqual(['a', 'b']);
  });

  it('keeps the first spelling of a duplicate', () => {
    expect(parseBulkValues('Metallica, metallica', 40)).toEqual(['Metallica']);
  });

  it('truncates each entry to the maximum length', () => {
    const long = 'x'.repeat(120);
    expect(parseBulkValues(long, 40)[0]).toHaveLength(40);
  });

  it('caps how many entries one submission can add', () => {
    const many = Array.from({ length: 200 }, (_, i) => `topic-${i}`).join(',');
    expect(parseBulkValues(many, 40)).toHaveLength(BULK_ADD_LIMIT);
    expect(parseBulkValues(many, 40, 3)).toEqual(['topic-0', 'topic-1', 'topic-2']);
  });

  it('leaves a single value alone, so the old behaviour still holds', () => {
    expect(parseBulkValues('pottery', 40)).toEqual(['pottery']);
  });

  it('keeps internal spaces and apostrophes intact', () => {
    expect(parseBulkValues("you won't believe, deep sea", 80))
      .toEqual(["you won't believe", 'deep sea']);
  });
});
