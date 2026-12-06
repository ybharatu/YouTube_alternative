/**
 * What counts as a Short.
 *
 * Kept in its own module (no framework or server imports) so the rule is
 * testable and so the feed service and the Shorts page cannot drift apart.
 *
 * CalmCove uses the widely used 60-second bound. A video whose length is unknown
 * is **not** treated as a Short: guessing would put ordinary videos in a vertical
 * Shorts column, which is worse than leaving them out. Unknown lengths can happen
 * when `contentDetails.duration` is missing from a response.
 */

/** Videos at or under this many seconds are treated as Shorts. */
export const SHORT_MAX_SECONDS = 60;

export interface LengthBearing {
  durationSeconds: number | null;
}

/** True only when the length is known and within the Shorts bound. */
export function isShort(video: LengthBearing): boolean {
  return video.durationSeconds !== null
    && video.durationSeconds > 0
    && video.durationSeconds <= SHORT_MAX_SECONDS;
}

/** True only when the length is known and longer than the Shorts bound. */
export function isLongForm(video: LengthBearing): boolean {
  return video.durationSeconds !== null && video.durationSeconds > SHORT_MAX_SECONDS;
}

/** The length could not be determined. */
export function isUnknownLength(video: LengthBearing): boolean {
  return video.durationSeconds === null || video.durationSeconds <= 0;
}
