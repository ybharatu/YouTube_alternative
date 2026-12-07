import type { ScoreFactor, ScoredVideo } from './rank';

/** Plain, serialisable card data passed from server components to the UI. */
export interface CardData {
  youtubeId: string;
  title: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  channelYoutubeId: string;
  channelTitle: string;
  /** Channel avatar, or null to fall back to initials. */
  channelThumbnailUrl: string | null;
  viewCount: number | null;
  publishedAt: string;
  topic: string | null;
  categoryName: string | null;
  score: number;
  relevance: number;
  calm: number;
  freshness: number;
  quality: number;
  isExploration: boolean;
  source: string;
  factors: ScoreFactor[];
  novelty: string | null;
}

/** Converts a ranked item into card data without leaking Date/BigInt objects. */
export function toCardData(item: ScoredVideo): CardData {
  const published = item.video.publishedAt instanceof Date
    ? item.video.publishedAt
    : new Date(item.video.publishedAt);
  return {
    youtubeId: item.video.youtubeId,
    title: item.video.title,
    thumbnailUrl: item.video.thumbnailUrl ?? `https://i.ytimg.com/vi/${item.video.youtubeId}/hqdefault.jpg`,
    durationSeconds: item.video.durationSeconds ?? null,
    channelYoutubeId: item.video.channelYoutubeId,
    channelTitle: item.video.channelTitle,
    channelThumbnailUrl: item.video.channelThumbnailUrl ?? null,
    viewCount: item.video.viewCount ?? null,
    publishedAt: published.toISOString(),
    topic: item.video.topic,
    categoryName: item.video.categoryName,
    score: item.score,
    relevance: item.relevance,
    calm: item.calm,
    freshness: item.freshness,
    quality: item.quality,
    isExploration: item.isExploration,
    source: item.source,
    factors: item.factors,
    novelty: item.isExploration ? 'Something outside your usual topics' : null,
  };
}
