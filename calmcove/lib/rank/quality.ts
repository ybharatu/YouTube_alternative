/**
 * Quality signals: is this a video worth watching, independent of whether it is calm?
 *
 * The calm score answers "will this leave me feeling okay?". It says nothing about
 * whether the video is any good, so a calm but empty AI-assembled slideshow could
 * outrank a well-made documentary. This module adds the missing axis, using only
 * facts the YouTube Data API actually returns:
 *
 *   - `channels.list` statistics: subscriberCount, videoCount  → channel authority
 *   - `videos.list` statistics:  viewCount, likeCount          → reach and engagement
 *
 * `final = relevance × calm × freshness × quality`
 *
 * On dislike counts: the API does **not** expose them. `videos.list` returns
 * `viewCount, likeCount, favoriteCount, commentCount` and nothing else; YouTube
 * removed public dislike counts in December 2021. The like-to-view ratio is used
 * as the engagement proxy instead, which is the closest available signal.
 *
 * Every number here is a heuristic over public metadata. It is deliberately
 * explainable and every component is reported so the UI can show its work.
 */

export interface QualityInput {
  viewCount: number | null | undefined;
  likeCount: number | null | undefined;
  subscriberCount: number | null | undefined;
  channelVideoCount: number | null | undefined;
  channelTitle: string;
  title: string;
  description?: string;
}

export interface QualityBreakdown {
  /** Channel size, log-scaled, plus a curated educational bonus. */
  authority: number;
  /** Reach of this video, log-scaled. */
  popularity: number;
  /** likeCount / viewCount, saturating at a good ratio. */
  engagement: number;
  /** Penalty for declared AI generation or keyword-stuffed titles. */
  aiPenalty: number;
  quality: number;
  /** Raw inputs, so the panel can show the actual numbers. */
  likeRatio: number | null;
}

/**
 * Channels whose whole purpose is educational or natural-history output, and
 * which should not be punished for having a smaller audience than an
 * entertainment channel. Matched case-insensitively against the channel title.
 *
 * This is a small, editable starting list — not a judgement about anyone's
 * quality, and not required for a channel to score well (subscriber count does
 * most of the work).
 */
export const TRUSTED_CHANNEL_MARKERS: readonly string[] = [
  'national geographic', 'nat geo', 'bbc earth', 'bbc studios', 'pbs', 'nova',
  'smithsonian', 'david attenborough', 'bbc', 'nature on pbs', 'ted',
  'kurzgesagt', 'nasa', 'esa', 'zoo', 'aquarium', 'museum', 'university',
  'institute', 'academy', 'royal society', 'audubon', 'conservation',
  'sanctuary', 'wildlife trust', 'national park',
];

/** Phrases that declare machine generation outright. */
const DECLARED_AI_PATTERNS: readonly RegExp[] = [
  /\bai[- ]?(generated|generation|voice|voiced|narrat\w*|art|made|created|written|scripted)\b/i,
  /\b(made|created|generated) (with|by|using) ai\b/i,
  /\b(midjourney|stable diffusion|elevenlabs|synthesia|sora|runway|chatgpt|gpt-4|llm)\b/i,
  /\bai slop\b/i,
];

/** Weighted so a great channel can reach 1.0 and a poor one bottoms out near 0.05. */
const WEIGHTS = { base: 0.08, authority: 0.42, popularity: 0.32, engagement: 0.18 } as const;

/** A like-to-view ratio at or above this counts as fully engaged. */
export const GOOD_LIKE_RATIO = 0.04;

function logScore(value: number, floor: number, divisor: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.max(0, Math.min(1, (Math.log10(value + 10) - floor) / divisor));
}

/** Channel authority in 0..1 from subscriber count, plus the educational bonus. */
export function authorityScore(subscriberCount: number | null | undefined, channelTitle: string): number {
  const base = logScore(subscriberCount ?? 0, 0, 7.5);
  const title = channelTitle.toLowerCase();
  const trusted = TRUSTED_CHANNEL_MARKERS.some((marker) => title.includes(marker));
  return Math.max(0, Math.min(1, base + (trusted ? 0.12 : 0)));
}

/** Reach in 0..1. 1K views ≈ 0.10, 100K ≈ 0.50, 10M ≈ 0.90. */
export function popularityScore(viewCount: number | null | undefined): number {
  return logScore(viewCount ?? 0, 2.5, 5);
}

/** Engagement in 0..1 from the like-to-view ratio. */
export function engagementScore(
  likeCount: number | null | undefined,
  viewCount: number | null | undefined,
): { score: number; likeRatio: number | null } {
  if (!likeCount || !viewCount || viewCount <= 0) return { score: 0, likeRatio: null };
  const ratio = likeCount / viewCount;
  return { score: Math.max(0, Math.min(1, ratio / GOOD_LIKE_RATIO)), likeRatio: ratio };
}

/**
 * Penalty for machine-assembled-looking metadata. Deliberately modest and
 * limited to things that are actually observable: an outright AI declaration, or
 * a title stuffed with separators. Real slop detection needs the video itself,
 * and pretending otherwise would be dishonest.
 */
export function aiPenalty(title: string, description = ''): { penalty: number; reasons: string[] } {
  const reasons: string[] = [];
  let penalty = 0;

  const text = `${title} ${description.slice(0, 400)}`;
  if (DECLARED_AI_PATTERNS.some((re) => re.test(text))) {
    penalty += 0.25;
    reasons.push('declares AI generation');
  }

  const separators = (title.match(/[|•►»·]/g) ?? []).length;
  if (separators >= 3) {
    penalty += 0.1;
    reasons.push(`${separators} title separators`);
  }

  return { penalty: Math.min(0.35, penalty), reasons };
}

/** Combined quality in 0..1, with every component reported. */
export function computeQuality(input: QualityInput): {
  quality: number;
  breakdown: QualityBreakdown;
  factors: Array<{ code: string; label: string; delta: number; detail?: string }>;
} {
  const authority = authorityScore(input.subscriberCount, input.channelTitle);
  const popularity = popularityScore(input.viewCount);
  const { score: engagement, likeRatio } = engagementScore(input.likeCount, input.viewCount);
  const ai = aiPenalty(input.title, input.description);

  const raw = WEIGHTS.base
    + WEIGHTS.authority * authority
    + WEIGHTS.popularity * popularity
    + WEIGHTS.engagement * engagement
    - ai.penalty;
  const quality = Math.max(0.05, Math.min(1, raw));

  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const factors = [
    {
      code: 'quality-channel',
      label: `Channel authority (${input.subscriberCount ? `${Math.round(input.subscriberCount / 1000)}K subscribers` : 'unknown'})`,
      delta: Math.round(WEIGHTS.authority * authority * 1000) / 1000,
    },
    {
      code: 'quality-reach',
      label: `Reach (${input.viewCount ? `${input.viewCount.toLocaleString('en')} views` : 'unknown'})`,
      delta: Math.round(WEIGHTS.popularity * popularity * 1000) / 1000,
    },
    {
      code: 'quality-engagement',
      label: likeRatio === null
        ? 'Engagement (like count not public)'
        : `Engagement (${pct(likeRatio)} likes per view)`,
      delta: Math.round(WEIGHTS.engagement * engagement * 1000) / 1000,
    },
  ];
  if (ai.penalty > 0) {
    factors.push({
      code: 'quality-ai',
      label: `Possible auto-generated content (${ai.reasons.join(', ')})`,
      delta: -ai.penalty,
    });
  }

  return {
    quality: Math.round(quality * 10000) / 10000,
    breakdown: { authority, popularity, engagement, aiPenalty: ai.penalty, quality, likeRatio },
    factors,
  };
}
