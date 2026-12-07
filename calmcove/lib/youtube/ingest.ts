import 'server-only';
import { prisma } from '../db';
import {
  bestThumbnail, fetchCategoryNames, parseDuration, type YtVideoItem, type YtChannelItem,
} from './client';
import type { NormalizedVideo } from './types';
import type { RankableVideo } from '../rank';

/** Converts a YouTube API video item into CalmCove's normalised shape. */
export function normalizeYtVideo(
  item: YtVideoItem,
  categoryNames: Record<string, string> = {},
): NormalizedVideo | null {
  const snippet = item.snippet;
  if (!item.id || !snippet?.title || !snippet.channelId) return null;
  const categoryId = snippet.categoryId ?? null;
  return {
    youtubeId: item.id,
    title: snippet.title,
    description: snippet.description ?? '',
    channelYoutubeId: snippet.channelId,
    channelTitle: snippet.channelTitle ?? 'Unknown channel',
    publishedAt: snippet.publishedAt ? new Date(snippet.publishedAt) : new Date(0),
    durationSeconds: parseDuration(item.contentDetails?.duration),
    viewCount: item.statistics?.viewCount ? Number(item.statistics.viewCount) : null,
    likeCount: item.statistics?.likeCount ? Number(item.statistics.likeCount) : null,
    commentCount: item.statistics?.commentCount ? Number(item.statistics.commentCount) : null,
    thumbnailUrl: bestThumbnail(snippet),
    categoryId,
    categoryName: categoryId ? categoryNames[categoryId] ?? null : null,
    tags: snippet.tags ?? [],
    defaultLanguage: snippet.defaultAudioLanguage ?? snippet.defaultLanguage ?? null,
    hasCaptions: item.contentDetails?.caption === 'true',
    isFixture: false,
    // Deliberately null. `videos.list` returns *video* thumbnails, never the
    // channel's avatar — that only comes from `channels.list`. Reading
    // `snippet.thumbnails` here labelled a video frame as the channel's picture,
    // and `upsertVideos` then overwrote the real avatar with it. The channel
    // avatar is set from `normalizeYtChannel` instead, which is the correct source.
    channelThumbnailUrl: null,
    uploadsId: null,
    topic: null,
  };
}

export function normalizeYtChannel(item: YtChannelItem): {
  youtubeId: string; title: string; description: string | null;
  thumbnailUrl: string | null; uploadsId: string | null;
  subscriberCount: number | null; channelVideoCount: number | null; channelViewCount: bigint | null;
} | null {
  if (!item.id || !item.snippet?.title) return null;
  const stats = item.statistics ?? {};
  // A channel can hide its subscriber count; leave it null rather than guessing.
  const subscribers = stats.subscriberCount !== undefined && stats.hiddenSubscriberCount !== true
    ? Number(stats.subscriberCount)
    : null;
  return {
    youtubeId: item.id,
    title: item.snippet.title,
    description: item.snippet.description ?? null,
    thumbnailUrl: item.snippet.thumbnails?.default?.url ?? null,
    uploadsId: item.contentDetails?.relatedPlaylists?.uploads ?? null,
    subscriberCount: subscribers !== null && Number.isFinite(subscribers) ? subscribers : null,
    channelVideoCount: stats.videoCount ? Number(stats.videoCount) : null,
    channelViewCount: stats.viewCount ? BigInt(stats.viewCount) : null,
  };
}

/**
 * Fetches and stores channel statistics for the given channels, skipping any
 * fetched within `maxAgeMs`. Costs 1 quota unit per 50 channels, so this is the
 * cheapest part of building a feed.
 */
export async function ensureChannelStats(
  channelYoutubeIds: readonly string[],
  maxAgeMs = 24 * 60 * 60 * 1000,
): Promise<number> {
  const unique = [...new Set(channelYoutubeIds.filter(Boolean))];
  if (unique.length === 0) return 0;

  const rows = await prisma.youTubeChannel.findMany({
    where: { youtubeId: { in: unique } },
    select: { youtubeId: true, statsCachedAt: true },
  });
  const fresh = new Set(
    rows
      .filter((r) => r.statsCachedAt && Date.now() - r.statsCachedAt.getTime() < maxAgeMs)
      .map((r) => r.youtubeId),
  );
  const stale = unique.filter((id) => !fresh.has(id));
  if (stale.length === 0) return 0;

  const { fetchChannelsByIds } = await import('./client');
  const items = await fetchChannelsByIds(stale);
  let updated = 0;
  for (const item of items) {
    const channel = normalizeYtChannel(item);
    if (!channel) continue;
    await prisma.youTubeChannel.upsert({
      where: { youtubeId: channel.youtubeId },
      create: { ...channel, statsCachedAt: new Date() },
      update: {
        subscriberCount: channel.subscriberCount,
        channelVideoCount: channel.channelVideoCount,
        channelViewCount: channel.channelViewCount,
        uploadsId: channel.uploadsId,
        // `channels.list` is the only source of a channel's avatar. Without it
        // here the value was written once at create and then clobbered by
        // `upsertVideos` with a video frame, permanently.
        ...(channel.thumbnailUrl ? { thumbnailUrl: channel.thumbnailUrl } : {}),
        statsCachedAt: new Date(),
      },
    });
    updated += 1;
  }
  return updated;
}

/** Stores channels and videos, returning the local Video rows. */
export async function upsertVideos(videos: readonly NormalizedVideo[]) {
  if (videos.length === 0) return [];

  const channelByYtId = new Map<string, NormalizedVideo>();
  for (const v of videos) channelByYtId.set(v.channelYoutubeId, v);

  await prisma.$transaction(async (tx) => {
    for (const v of channelByYtId.values()) {
      await tx.youTubeChannel.upsert({
        where: { youtubeId: v.channelYoutubeId },
        create: {
          youtubeId: v.channelYoutubeId,
          title: v.channelTitle,
          thumbnailUrl: v.channelThumbnailUrl,
          uploadsId: v.uploadsId,
          topic: v.topic,
        },
        update: {
          title: v.channelTitle,
          ...(v.channelThumbnailUrl ? { thumbnailUrl: v.channelThumbnailUrl } : {}),
          ...(v.uploadsId ? { uploadsId: v.uploadsId } : {}),
          cachedAt: new Date(),
        },
      });
    }
    const channels = await tx.youTubeChannel.findMany({
      where: { youtubeId: { in: [...channelByYtId.keys()] } },
      select: { id: true, youtubeId: true },
    });
    const channelIdByYtId = new Map(channels.map((c) => [c.youtubeId, c.id]));

    for (const v of videos) {
      const channelId = channelIdByYtId.get(v.channelYoutubeId) ?? null;
      const data = {
        title: v.title,
        description: v.description,
        publishedAt: v.publishedAt,
        durationSeconds: v.durationSeconds,
        viewCount: v.viewCount === null ? null : BigInt(Math.round(v.viewCount)),
        likeCount: v.likeCount,
        commentCount: v.commentCount,
        thumbnailUrl: v.thumbnailUrl,
        categoryId: v.categoryId,
        categoryName: v.categoryName,
        tags: JSON.stringify(v.tags ?? []),
        defaultLanguage: v.defaultLanguage,
        hasCaptions: v.hasCaptions,
        topic: v.topic,
        isFixture: v.isFixture,
        cachedAt: new Date(),
        channelId,
      };
      await tx.video.upsert({
        where: { youtubeId: v.youtubeId },
        create: { youtubeId: v.youtubeId, ...data },
        update: data,
      });
    }
  }, { timeout: 30_000 });

  return prisma.video.findMany({
    where: { youtubeId: { in: videos.map((v) => v.youtubeId) } },
    include: { channel: true },
  });
}

type VideoWithChannel = Awaited<ReturnType<typeof upsertVideos>>[number];

export function toRankable(video: VideoWithChannel): RankableVideo {
  let tags: string[] = [];
  try {
    const parsed: unknown = JSON.parse(video.tags || '[]');
    if (Array.isArray(parsed)) tags = parsed.filter((t): t is string => typeof t === 'string');
  } catch {
    tags = [];
  }
  return {
    youtubeId: video.youtubeId,
    title: video.title,
    description: video.description,
    tags,
    channelYoutubeId: video.channel?.youtubeId ?? 'unknown',
    channelTitle: video.channel?.title ?? 'Unknown channel',
    channelThumbnailUrl: video.channel?.thumbnailUrl ?? null,
    topic: video.topic,
    categoryId: video.categoryId,
    categoryName: video.categoryName,
    publishedAt: video.publishedAt,
    durationSeconds: video.durationSeconds,
    viewCount: video.viewCount === null ? null : Number(video.viewCount),
    likeCount: video.likeCount,
    commentCount: video.commentCount,
    hasCaptions: video.hasCaptions,
    defaultLanguage: video.defaultLanguage,
    thumbnailUrl: video.thumbnailUrl,
    channelSubscriberCount: video.channel?.subscriberCount ?? null,
    channelVideoCount: video.channel?.channelVideoCount ?? null,
  };
}

/** Loads already-cached videos from the local database by YouTube id. */
export async function loadVideosByYoutubeIds(ids: readonly string[]) {
  if (ids.length === 0) return [];
  return prisma.video.findMany({
    where: { youtubeId: { in: [...ids] } },
    include: { channel: true },
  });
}

/**
 * Fetches any of `ids` that are missing or stale locally, then returns the full
 * set from the database. Keeps repeated page loads free of API calls.
 */
export async function ensureVideos(ids: readonly string[], maxAgeMs: number) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];

  const cached = await prisma.video.findMany({
    where: { youtubeId: { in: unique } },
    select: { youtubeId: true, cachedAt: true },
  });
  const fresh = new Set(
    cached.filter((c) => Date.now() - c.cachedAt.getTime() < maxAgeMs).map((c) => c.youtubeId),
  );
  const missing = unique.filter((id) => !fresh.has(id));

  if (missing.length > 0) {
    // Imported lazily so demo mode never pulls in the network path.
    const { fetchVideosByIds } = await import('./client');
    const categoryNames = await fetchCategoryNames().catch(() => ({} as Record<string, string>));
    const items = await fetchVideosByIds(missing);
    const normalized = items
      .map((i) => normalizeYtVideo(i, categoryNames))
      .filter((v): v is NormalizedVideo => v !== null);
    if (normalized.length > 0) await upsertVideos(normalized);
  }

  let rows = await loadVideosByYoutubeIds(unique);

  // Channel authority feeds the quality score, so it is fetched for whatever we
  // are about to return — including videos that were already cached. The rows
  // are re-read afterwards, otherwise this request would see the old nulls.
  const channelIds = rows
    .map((r) => r.channel?.youtubeId)
    .filter((id): id is string => Boolean(id));
  const updated = await ensureChannelStats(channelIds).catch(() => 0);
  if (updated > 0) rows = await loadVideosByYoutubeIds(unique);
  return rows;
}
