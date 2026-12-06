/**
 * The Shorts / long-form split.
 *
 * The Shorts page used to be permanently empty: `gatherCandidates` had no branch
 * for `scope === 'shorts'`, so it collected zero videos and the page had nothing
 * to render, while the home feed happily listed Shorts.
 */
import { describe, expect, it } from 'vitest';
import { SHORT_MAX_SECONDS, isLongForm, isShort, isUnknownLength } from '../lib/video-kind';

describe('Shorts classification', () => {
  it('treats anything up to the bound as a Short', () => {
    expect(isShort({ durationSeconds: 15 })).toBe(true);
    expect(isShort({ durationSeconds: SHORT_MAX_SECONDS })).toBe(true);
  });

  it('excludes anything longer', () => {
    expect(isShort({ durationSeconds: SHORT_MAX_SECONDS + 1 })).toBe(false);
    expect(isLongForm({ durationSeconds: 600 })).toBe(true);
  });

  it('never guesses when the length is unknown', () => {
    expect(isShort({ durationSeconds: null })).toBe(false);
    expect(isLongForm({ durationSeconds: null })).toBe(false);
    expect(isUnknownLength({ durationSeconds: null })).toBe(true);
    expect(isUnknownLength({ durationSeconds: 0 })).toBe(true);
  });

  it('classifies every known length as exactly one of the two', () => {
    for (const seconds of [1, 30, 60, 61, 600, 7200]) {
      const short = isShort({ durationSeconds: seconds });
      const long = isLongForm({ durationSeconds: seconds });
      expect(short !== long).toBe(true);
    }
  });
});
