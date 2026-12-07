import type { CardData } from './card';

/**
 * Builds card data for rows that come from the user's own library (likes,
 * playlists, history) rather than from the ranked feed.
 *
 * These rows were never ranked for this page, so inventing a score would be
 * dishonest: score, calm and freshness are 0 and the single factor says so
 * explicitly. The UI keeps the numbers out of the way for these cards.
 */
export function cardFromVideo(
  video: {
    youtubeId: string;
    title: string;
    thumbnailUrl: string | null;
    durationSeconds: number | null;
    publishedAt: Date | string;
    viewCount: bigint | number | null;
    topic: string | null;
    categoryName: string | null;
    channel: { youtubeId: string; title: string; thumbnailUrl: string | null } | null;
  },
  source = 'library',
): CardData {
  const published = video.publishedAt instanceof Date ? video.publishedAt : new Date(video.publishedAt);
  return {
    youtubeId: video.youtubeId,
    title: video.title,
    thumbnailUrl: video.thumbnailUrl ?? `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`,
    durationSeconds: video.durationSeconds ?? null,
    channelYoutubeId: video.channel?.youtubeId ?? '',
    channelTitle: video.channel?.title ?? 'Unknown channel',
    channelThumbnailUrl: video.channel?.thumbnailUrl ?? null,
    viewCount: video.viewCount === null ? null : Number(video.viewCount),
    publishedAt: published.toISOString(),
    topic: video.topic ?? null,
    categoryName: video.categoryName ?? null,
    score: 0,
    relevance: 0,
    calm: 0,
    freshness: 0,
    quality: 0,
    isExploration: false,
    source,
    factors: [{
      code: 'unranked',
      label: 'Not ranked',
      delta: 0,
      detail: 'This row comes from your own library, so CalmCove has not scored it.',
    }],
    novelty: null,
  };
}
