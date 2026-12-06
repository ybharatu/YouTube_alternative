/**
 * YouTube Data API v3 client.
 *
 * Design constraints (see docs/reference-spec.md and the compliance section of
 * docs/progress.md):
 * - Every call is charged against a local daily quota ledger *before* it is made,
 *   using YouTube's documented unit costs. `search.list` is by far the most
 *   expensive, so callers should prefer uploads playlists and charts.
 * - Every response body is cached with an explicit expiry. Cached YouTube data
 *   is treated as perishable: TTLs are short (see TTL_MS) and expired rows are
 *   purged, keeping well inside the 30-day storage limit in the API Terms.
 * - Nothing is scraped. Only the documented JSON API is used, and video playback
 *   happens exclusively through the official IFrame player.
 */
import 'server-only';
import { createHash } from 'node:crypto';
import { prisma } from '../db';

/**
 * Overridable for testing failure modes (network errors, 5xx) without touching
 * the real API. Defaults to the documented public endpoint.
 */
const API_BASE = (process.env.YOUTUBE_API_BASE_URL?.trim() || 'https://www.googleapis.com/youtube/v3').replace(/\/+$/, '');

/** Documented quota unit costs for the endpoints CalmCove uses. */
export const QUOTA_COST = {
  search: 100,
  videos: 1,
  channels: 1,
  playlistItems: 1,
  videoCategories: 1,
  commentThreads: 1,
} as const;

/** Cache lifetimes. Kept short and documented; YouTube data is perishable. */
export const TTL_MS = {
  videos: 6 * 60 * 60 * 1000,
  channels: 24 * 60 * 60 * 1000,
  search: 12 * 60 * 60 * 1000,
  playlistItems: 60 * 60 * 1000,
  charts: 6 * 60 * 60 * 1000,
  categories: 7 * 24 * 60 * 60 * 1000,
} as const;

export class YouTubeError extends Error {
  code: string;
  status?: number;
  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = 'YouTubeError';
    this.code = code;
    this.status = status;
  }
}

export class MissingApiKeyError extends YouTubeError {
  constructor() {
    super('missing_api_key', 'No YOUTUBE_API_KEY is configured.');
    this.name = 'MissingApiKeyError';
  }
}

export class QuotaExhaustedError extends YouTubeError {
  used: number;
  limit: number;
  resetsAt: Date;
  constructor(used: number, limit: number, resetsAt: Date, detail?: string) {
    super(
      'quota_exhausted',
      detail ?? `Daily YouTube API quota exhausted (${used}/${limit} units). Resets at ${resetsAt.toISOString()}.`,
      403,
    );
    this.name = 'QuotaExhaustedError';
    this.used = used;
    this.limit = limit;
    this.resetsAt = resetsAt;
  }
}

export class InvalidApiKeyError extends YouTubeError {
  constructor(detail: string) {
    super('invalid_api_key', detail, 400);
    this.name = 'InvalidApiKeyError';
  }
}

export class ApiDisabledError extends YouTubeError {
  constructor(detail: string) {
    super('api_disabled', detail, 403);
    this.name = 'ApiDisabledError';
  }
}

export class NetworkError extends YouTubeError {
  constructor(detail: string) {
    super('network_error', detail);
    this.name = 'NetworkError';
  }
}

export function getApiKey(): string | null {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  return key ? key : null;
}

export function isDemoMode(): boolean {
  return getApiKey() === null;
}

export function quotaLimit(): number {
  const raw = Number(process.env.YOUTUBE_QUOTA_DAILY ?? '10000');
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 10000;
}

/** UTC day key used by the quota ledger. */
export function quotaDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Next UTC midnight — when the Google-side quota resets. */
export function quotaResetAt(now = new Date()): Date {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next;
}

export async function readQuota(now = new Date()) {
  const day = quotaDay(now);
  const row = await prisma.apiQuotaUsage.findUnique({ where: { day } });
  const limit = quotaLimit();
  const used = row?.unitsUsed ?? 0;
  return { day, used, limit, remaining: Math.max(0, limit - used), resetsAt: quotaResetAt(now) };
}

/** Charges units up front and throws when the daily budget is spent. */
export async function chargeQuota(units: number, now = new Date()): Promise<void> {
  const limit = quotaLimit();
  const day = quotaDay(now);
  const row = await prisma.apiQuotaUsage.findUnique({ where: { day } });
  const used = row?.unitsUsed ?? 0;
  if (used + units > limit) {
    throw new QuotaExhaustedError(used, limit, quotaResetAt(now));
  }
  await prisma.apiQuotaUsage.upsert({
    where: { day },
    create: { day, unitsUsed: units },
    update: { unitsUsed: { increment: units } },
  });
}

/** Returns a cached payload, or runs `producer` and caches its result. */
export async function withCache<T>(
  namespace: string,
  params: unknown,
  ttlMs: number,
  producer: () => Promise<T>,
  now = new Date(),
): Promise<T> {
  const key = `${namespace}:${createHash('sha256').update(JSON.stringify(params)).digest('hex').slice(0, 32)}`;
  const hit = await prisma.apiCache.findUnique({ where: { key } });
  if (hit && hit.expiresAt.getTime() > now.getTime()) {
    return JSON.parse(hit.payload) as T;
  }
  const value = await producer();
  const expiresAt = new Date(now.getTime() + ttlMs);
  await prisma.apiCache.upsert({
    where: { key },
    create: { key, payload: JSON.stringify(value), expiresAt },
    update: { payload: JSON.stringify(value), expiresAt },
  });
  return value;
}

/** Deletes expired cache rows. Called opportunistically, never on the hot path. */
export async function purgeExpiredCache(now = new Date()): Promise<number> {
  const res = await prisma.apiCache.deleteMany({ where: { expiresAt: { lt: now } } });
  return res.count;
}

interface YtListResponse<T> {
  items?: T[];
  nextPageToken?: string;
  pageInfo?: { totalResults: number; resultsPerPage: number };
  error?: {
    code: number;
    message: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

/** Performs one API request, mapping failures onto typed errors. */
async function ytGet<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  units: number,
): Promise<YtListResponse<T>> {
  const key = getApiKey();
  if (!key) throw new MissingApiKeyError();
  await chargeQuota(units);

  const url = new URL(`${API_BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  url.searchParams.set('key', key);

  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  } catch (err) {
    throw new NetworkError(`Could not reach the YouTube Data API: ${(err as Error).message}`);
  }

  const text = await res.text();
  let json: YtListResponse<T> & { error?: { code: number; message: string; errors?: Array<{ reason?: string }> } };
  try {
    json = JSON.parse(text);
  } catch {
    throw new YouTubeError('malformed_response', `YouTube returned a non-JSON response (HTTP ${res.status}).`, res.status);
  }

  if (!res.ok || json.error) {
    const reason = json.error?.errors?.[0]?.reason ?? '';
    const message = json.error?.message ?? `HTTP ${res.status}`;
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
      const q = await readQuota();
      throw new QuotaExhaustedError(q.used, q.limit, q.resetsAt, message);
    }
    if (reason === 'keyInvalid' || reason === 'badRequest' || /API key not valid/i.test(message)) {
      throw new InvalidApiKeyError(message);
    }
    if (reason === 'accessNotConfigured' || reason === 'forbidden' || reason === 'ipRefererBlocked') {
      throw new ApiDisabledError(message);
    }
    throw new YouTubeError('api_error', message, res.status);
  }
  return json;
}

export interface YtVideoItem {
  id: string;
  snippet?: {
    title?: string; description?: string; channelId?: string; channelTitle?: string;
    publishedAt?: string; tags?: string[]; categoryId?: string;
    defaultAudioLanguage?: string; defaultLanguage?: string;
    thumbnails?: Record<string, { url?: string; width?: number; height?: number }>;
  };
  contentDetails?: { duration?: string; caption?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
}

/** Parses an ISO-8601 duration (PT1H2M3S) into seconds. */
export function parseDuration(iso?: string): number | null {
  if (!iso) return null;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return null;
  const [, d, h, mi, s] = m;
  return (Number(d ?? 0) * 86400) + (Number(h ?? 0) * 3600) + (Number(mi ?? 0) * 60) + Number(s ?? 0);
}

export function bestThumbnail(snippet?: YtVideoItem['snippet']): string | null {
  const t = snippet?.thumbnails;
  if (!t) return null;
  return (t.maxres ?? t.standard ?? t.high ?? t.medium ?? t.default)?.url ?? null;
}

/** videos.list accepts up to 50 ids per call — batched and cached. */
export async function fetchVideosByIds(ids: readonly string[]): Promise<YtVideoItem[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];

  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += 50) batches.push(unique.slice(i, i + 50));

  const out: YtVideoItem[] = [];
  for (const batch of batches) {
    const items = await withCache(
      'videos.list',
      { id: batch.join(','), part: 'snippet,contentDetails,statistics' },
      TTL_MS.videos,
      async () => {
        const res = await ytGet<YtVideoItem>('videos', {
          part: 'snippet,contentDetails,statistics',
          id: batch.join(','),
          maxResults: 50,
        }, QUOTA_COST.videos);
        return res.items ?? [];
      },
    );
    out.push(...items);
  }
  return out;
}

export interface YtChannelItem {
  id: string;
  snippet?: {
    title?: string; description?: string; publishedAt?: string;
    thumbnails?: Record<string, { url?: string }>;
  };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
  /** Channel authority signals. `subscriberCount` is absent when hidden. */
  statistics?: {
    subscriberCount?: string;
    videoCount?: string;
    viewCount?: string;
    hiddenSubscriberCount?: boolean;
  };
}

export async function fetchChannelsByIds(ids: readonly string[]): Promise<YtChannelItem[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];
  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += 50) batches.push(unique.slice(i, i + 50));

  const out: YtChannelItem[] = [];
  for (const batch of batches) {
    const items = await withCache(
      'channels.list',
      { id: batch.join(','), part: 'snippet,contentDetails,statistics' },
      TTL_MS.channels,
      async () => {
        const res = await ytGet<YtChannelItem>('channels', {
          part: 'snippet,contentDetails,statistics',
          id: batch.join(','),
          maxResults: 50,
        }, QUOTA_COST.channels);
        return res.items ?? [];
      },
    );
    out.push(...items);
  }
  return out;
}

/** Recent uploads for a channel, via its uploads playlist (1 unit, not 100). */
export interface ChannelUploadsPage {
  ids: string[];
  nextPageToken: string | null;
  totalResults: number | null;
}

/**
 * One page of a channel's uploads playlist.
 *
 * `fetchChannelUploads` only ever returns the first N, which is why a channel
 * page could not browse past the newest handful. This walks the playlist with
 * `nextPageToken` (50 videos per quota unit) and reports whether more exist.
 */
export async function fetchChannelUploadsPage(
  channelId: string,
  opts: { pageToken?: string | null; maxResults?: number; knownUploadsId?: string | null } = {},
): Promise<ChannelUploadsPage> {
  const max = Math.min(50, Math.max(1, opts.maxResults ?? 50));

  let uploads = opts.knownUploadsId ?? null;
  if (!uploads) {
    const [channel] = await fetchChannelsByIds([channelId]);
    uploads = channel?.contentDetails?.relatedPlaylists?.uploads ?? null;
  }
  if (!uploads) return { ids: [], nextPageToken: null, totalResults: null };

  const playlistId = uploads;
  return withCache(
    'playlistItems.page',
    { playlistId, pageToken: opts.pageToken ?? '', maxResults: max },
    TTL_MS.playlistItems,
    async () => {
      const res = await ytGet<{ contentDetails?: { videoId?: string } }>(
        'playlistItems',
        {
          part: 'contentDetails',
          playlistId,
          maxResults: max,
          ...(opts.pageToken ? { pageToken: opts.pageToken } : {}),
        },
        QUOTA_COST.playlistItems,
      );
      return {
        ids: (res.items ?? [])
          .map((i) => i.contentDetails?.videoId)
          .filter((v): v is string => Boolean(v)),
        nextPageToken: res.nextPageToken ?? null,
        totalResults: res.pageInfo?.totalResults ?? null,
      };
    },
  );
}

export async function fetchChannelUploads(
  channelId: string,
  max = 15,
  knownUploadsId?: string | null,
): Promise<string[]> {
  // The uploads playlist id is already stored on the channel row, so a cold feed
  // does not need a `channels.list` round trip per channel just to rediscover it.
  // That halves the number of sequential requests a cold feed makes.
  let uploads = knownUploadsId ?? null;
  if (!uploads) {
    const [channel] = await fetchChannelsByIds([channelId]);
    uploads = channel?.contentDetails?.relatedPlaylists?.uploads ?? null;
  }
  if (!uploads) return [];
  const ids = await withCache(
    'playlistItems.list',
    { playlistId: uploads, maxResults: max },
    TTL_MS.playlistItems,
    async () => {
      const res = await ytGet<{ contentDetails?: { videoId?: string } }>('playlistItems', {
        part: 'contentDetails',
        playlistId: uploads,
        maxResults: Math.min(50, max),
      }, QUOTA_COST.playlistItems);
      return (res.items ?? [])
        .map((i) => i.contentDetails?.videoId)
        .filter((v): v is string => Boolean(v));
    },
  );
  return ids;
}

export interface SearchOptions {
  query: string;
  maxResults?: number;
  publishedAfter?: Date;
  order?: 'relevance' | 'date' | 'viewCount';
  videoDuration?: 'any' | 'short' | 'medium' | 'long';
  safeSearch?: 'none' | 'moderate' | 'strict';
}

/**
 * search.list is 100 units, so results are cached for 12 hours and callers are
 * expected to prefer subscriptions and charts.
 */
export async function searchVideoIds(opts: SearchOptions): Promise<string[]> {
  const params = {
    q: opts.query,
    maxResults: Math.min(50, opts.maxResults ?? 15),
    order: opts.order ?? 'relevance',
    videoDuration: opts.videoDuration ?? 'any',
    safeSearch: opts.safeSearch ?? 'moderate',
    publishedAfter: opts.publishedAfter?.toISOString(),
    type: 'video',
  };
  return withCache('search.list', params, TTL_MS.search, async () => {
    const res = await ytGet<{ id?: { videoId?: string } }>('search', {
      part: 'snippet',
      ...params,
    }, QUOTA_COST.search);
    return (res.items ?? [])
      .map((i) => i.id?.videoId)
      .filter((v): v is string => Boolean(v));
  });
}

/** mostPopular chart for one category. 1 unit — cheap variety without search. */
export async function fetchMostPopular(opts: {
  videoCategoryId?: string;
  regionCode?: string;
  maxResults?: number;
} = {}): Promise<string[]> {
  const params = {
    videoCategoryId: opts.videoCategoryId ?? '',
    regionCode: opts.regionCode ?? 'US',
    maxResults: Math.min(50, opts.maxResults ?? 20),
  };
  return withCache('videos.chart', params, TTL_MS.charts, async () => {
    const res = await ytGet<YtVideoItem>('videos', {
      part: 'snippet,contentDetails,statistics',
      chart: 'mostPopular',
      ...params,
    }, QUOTA_COST.videos);
    return (res.items ?? []).map((i) => i.id).filter(Boolean);
  });
}

/** Category id -> display name for a region, cached for a week. */
export async function fetchCategoryNames(regionCode = 'US'): Promise<Record<string, string>> {
  return withCache('videoCategories.list', { regionCode }, TTL_MS.categories, async () => {
    const res = await ytGet<{ id: string; snippet?: { title?: string } }>('videoCategories', {
      part: 'snippet',
      regionCode,
    }, QUOTA_COST.videoCategories);
    const map: Record<string, string> = {};
    for (const item of res.items ?? []) {
      if (item.snippet?.title) map[item.id] = item.snippet.title;
    }
    return map;
  });
}

export interface YtComment {
  id: string;
  author: string;
  text: string;
  likeCount: number;
  publishedAt: string;
}

/**
 * Top-level comments for a video. Only called when the user has explicitly
 * enabled comments in Settings (they are hidden by default), and cached for an
 * hour. `commentThreads.list` costs 1 unit.
 */
export async function fetchComments(youtubeId: string, maxResults = 15): Promise<YtComment[]> {
  return withCache('commentThreads.list', { youtubeId, maxResults }, TTL_MS.playlistItems, async () => {
    const res = await ytGet<{
      id: string;
      snippet?: {
        topLevelComment?: {
          snippet?: {
            authorDisplayName?: string;
            textDisplay?: string;
            likeCount?: number;
            publishedAt?: string;
          };
        };
      };
    }>('commentThreads', {
      part: 'snippet',
      videoId: youtubeId,
      maxResults: Math.min(50, maxResults),
      order: 'relevance',
      textFormat: 'plainText',
    }, QUOTA_COST.commentThreads);

    return (res.items ?? [])
      .map((item) => {
        const s = item.snippet?.topLevelComment?.snippet;
        if (!s?.textDisplay) return null;
        return {
          id: item.id,
          author: s.authorDisplayName ?? 'Unknown',
          text: s.textDisplay.slice(0, 600),
          likeCount: s.likeCount ?? 0,
          publishedAt: s.publishedAt ?? new Date(0).toISOString(),
        };
      })
      .filter((c): c is YtComment => c !== null);
  });
}
