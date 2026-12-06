/** Shared normalised shapes for YouTube metadata, whichever source produced it. */

export interface NormalizedVideo {
  youtubeId: string;
  title: string;
  description: string;
  channelYoutubeId: string;
  channelTitle: string;
  publishedAt: Date;
  durationSeconds: number | null;
  viewCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  thumbnailUrl: string | null;
  categoryId: string | null;
  categoryName: string | null;
  tags: string[];
  defaultLanguage: string | null;
  hasCaptions: boolean;
  isFixture: boolean;
  channelThumbnailUrl: string | null;
  uploadsId: string | null;
  topic: string | null;
}

export interface NormalizedChannel {
  youtubeId: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  uploadsId: string | null;
  topic: string | null;
}
