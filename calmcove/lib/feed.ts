import 'server-only';
import { prisma } from './db';
import { buildFeed, inferTopic, type Candidate, type FeedPage, type ScoredVideo } from './rank';
import { buildUserContext } from './user-context';
import { FIXTURE_CHANNELS, fixtureVideos } from './youtube/fixtures';
import { toRankable, upsertVideos, ensureVideos, normalizeYtVideo } from './youtube/ingest';
import {
  ApiDisabledError, InvalidApiKeyError, MissingApiKeyError, NetworkError, QuotaExhaustedError,
  YouTubeError, fetchChannelUploads, fetchChannelUploadsPage, fetchMostPopular, fetchVideosByIds,
  isDemoMode, readQuota,
  searchVideoIds,
} from './youtube/client';
import type { NormalizedVideo } from './youtube/types';
import { SHORT_MAX_SECONDS, isShort } from './video-kind';

export interface FeedNotice {
  kind: 'demo' | 'quota' | 'error' | 'info';
  message: string;
}

export interface FeedResult {
  page: FeedPage;
  notices: FeedNotice[];
  demoMode: boolean;
  quota: { used: number; limit: number; remaining: number; resetsAt: string } | null;
}

export const PAGE_SIZE = 12;

/**
 * A channel page shows fewer per page and lets you keep asking for more.
 *
 * The cap is the opposite of the feed's anti-rut rules: on a mixed feed one
 * channel must not dominate, but on that channel's own page the viewer has
 * explicitly asked for it, so the per-channel and per-topic caps are lifted.
 */
export const CHANNEL_PAGE_SIZE = 5;

/**
 * Lifts the anti-rut caps for a channel's own page.
 *
 * This includes the sensitive-content allowance. Every video on a channel such as
 * TEDx Talks is category 29 ("Nonprofits & Activism"), which CalmCove treats as
 * sensitive, so the default allowance of 2 per day silently capped that page at
 * **two videos per request** — "show 5 more" produced 2. The allowance exists to
 * stop distressing content flooding a mixed feed, not to hide a channel the
 * viewer deliberately opened.
 */
function withChannelCaps<T extends object>(ctx: T): T {
  const settings = (ctx as { settings?: object }).settings ?? {};
  // The cast is because `settings` is a precise type here and a widened literal
  // object there; the three keys set are all real fields of it.
  return {
    ...ctx,
    settings: { ...settings, perChannelCap: 1000, perTopicCap: 1000, newsAllowancePerDay: 1000 },
  } as T;
}

/** Search filters that map onto real YouTube Data API search parameters. */
export type DurationFilter = 'any' | 'short' | 'medium' | 'long';

export interface SearchFilters {
  /** Only videos published within this many days. */
  withinDays?: number;
  duration?: DurationFilter;
}

/** YouTube's own duration buckets, in seconds. */
export function matchesDuration(seconds: number | null, duration: DurationFilter): boolean {
  if (duration === 'any') return true;
  if (seconds === null) return false;
  if (duration === 'short') return seconds < 240;
  if (duration === 'medium') return seconds >= 240 && seconds <= 1200;
  return seconds > 1200; // long
}

/** Category ids that CalmCove uses for cheap "variety" charts (1 unit each). */
/**
 * Category charts used as a cheap, quota-friendly candidate source (1 unit each).
 *
 * Music (10) is deliberately **not** in the default: it was one of only two chart
 * sources feeding the home feed, which made music dominate the feed. Add it back,
 * or choose your own ids, with `CALMCOVE_CHART_CATEGORIES=27,28,10`.
 */
const CHART_CATEGORY_IDS = (process.env.CALMCOVE_CHART_CATEGORIES?.trim() || '27,28')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);

const MAX_SUBSCRIPTION_CHANNELS = 16;
const MAX_INTEREST_SEARCHES = 2;
const UPLOADS_PER_CHANNEL = 6;

function describeError(err: unknown): string {
  if (err instanceof QuotaExhaustedError) return err.message;
  if (err instanceof MissingApiKeyError) return 'No YouTube API key configured.';
  if (err instanceof InvalidApiKeyError) return 'The YouTube API key was rejected. Check YOUTUBE_API_KEY.';
  if (err instanceof ApiDisabledError) return 'The YouTube Data API v3 is not enabled for this key/project.';
  if (err instanceof NetworkError) return 'Could not reach the YouTube API. Showing locally cached results.';
  if (err instanceof YouTubeError) return err.message;
  return `Unexpected error: ${(err as Error).message}`;
}

let fixturesSeededFor: string | null = null;

/** Demo mode stores the fixture rows once per process, then reads them locally. */
async function ensureFixtures(now = new Date()) {
  const stamp = now.toISOString().slice(0, 13);
  if (fixturesSeededFor === stamp) return;
  // SQLite does not support createMany({ skipDuplicates }), so upsert each row.
  for (const channel of FIXTURE_CHANNELS) {
    await prisma.youTubeChannel.upsert({
      where: { youtubeId: channel.youtubeId },
      create: { ...channel },
      update: { title: channel.title, topic: channel.topic },
    });
  }
  await upsertVideos(fixtureVideos(now));
  fixturesSeededFor = stamp;
}

type FeedScope = 'home' | 'subscriptions' | 'search' | 'channel' | 'shorts';

/** Surfaces where the same video turning up again is the actual complaint. */
const NO_REPEAT_SCOPES: ReadonlySet<FeedScope> = new Set<FeedScope>([
  'home', 'subscriptions', 'shorts',
]);

/**
 * Whether a candidate belongs in this scope at all.
 *
 * Shared by the demo and live paths **on purpose**. They used to carry separate
 * copies of this logic, and the copies drifted: the demo path filtered a channel
 * page down to that channel, the live path did not. The result was unrelated
 * videos — pulled in from the category charts — appearing on channel pages in
 * production only, which is exactly the kind of bug that is invisible in demo mode.
 */
function inScope(
  candidate: Candidate,
  scope: FeedScope,
  options: { channelYoutubeId?: string; topic?: string; duration?: DurationFilter },
  cutoffMs: number | null,
  watched: ReadonlySet<string> = new Set(),
): boolean {
  const { video } = candidate;

  /*
   * Already watched: keep it out of the feeds.
   *
   * It used to be a score penalty, so a watched video kept resurfacing lower
   * down — which is the repetition this is meant to stop. Search and a channel
   * page are deliberate lookups, so they still show everything; the window is
   * bounded upstream (the 120 most recent watches), so a video is rediscoverable
   * rather than gone for good.
   */
  if (NO_REPEAT_SCOPES.has(scope) && watched.has(video.youtubeId)) return false;
  if (scope === 'shorts' && !isShort(video)) return false;
  // Shorts live on the Shorts page; keep them out of the main feeds.
  if ((scope === 'home' || scope === 'subscriptions') && isShort(video)) return false;
  // A channel page shows that channel only.
  if (scope === 'channel' && video.channelYoutubeId !== options.channelYoutubeId) return false;
  if (options.topic && inferTopic(video) !== options.topic) return false;
  if (options.duration && !matchesDuration(video.durationSeconds, options.duration)) return false;
  if (cutoffMs !== null && new Date(video.publishedAt).getTime() < cutoffMs) return false;
  return true;
}

function candidateSourceFor(
  video: { channelYoutubeId: string; topic: string | null },
  subscribed: ReadonlySet<string>,
  interestTopics: ReadonlySet<string>,
): Candidate['source'] {
  if (subscribed.has(video.channelYoutubeId)) return 'subscription';
  if (video.topic && interestTopics.has(video.topic)) return 'interest';
  return 'exploration';
}

/** Builds the candidate pool for a feed scope, respecting quota and cache. */
export async function gatherCandidates(
  userId: string,
  ctx: Awaited<ReturnType<typeof buildUserContext>>,
  scope: FeedScope,
  options: {
    query?: string; channelYoutubeId?: string; topic?: string;
    withinDays?: number; duration?: DurationFilter;
    /** Channel scope only: how many of the channel's uploads to gather. */
    channelCount?: number;
  } = {},
): Promise<{ candidates: Candidate[]; notices: FeedNotice[] }> {
  const notices: FeedNotice[] = [];

  // ---------------------------------------------------------------- demo mode
  if (isDemoMode()) {
    await ensureFixtures(ctx.now);
    const all = await prisma.video.findMany({ where: { isFixture: true }, include: { channel: true } });
    const subscribed = new Set(ctx.subscribedChannelIds);
    const interestTopics = new Set(ctx.interests.map((i) => i.topic));
    const query = options.query?.toLowerCase() ?? '';
    const filtered = all.filter((v) => {
      if (scope === 'shorts') return isShort(v);
      // Shorts live on the Shorts page; keep them out of the main feeds.
      if ((scope === 'home' || scope === 'subscriptions') && isShort(v)) return false;
      if (scope === 'subscriptions') return subscribed.has(v.channel?.youtubeId ?? '');
      if (scope === 'channel') return v.channel?.youtubeId === options.channelYoutubeId;
      if (scope === 'search') {
        if (!query) return false;
        const hay = `${v.title} ${v.description} ${v.tags} ${v.topic ?? ''} ${v.categoryName ?? ''} ${v.channel?.title ?? ''}`.toLowerCase();
        return query.split(/\s+/).filter(Boolean).every((term) => hay.includes(term));
      }
      return true;
    });
    // These rows already carry their channel relation from ensureFixtures().
    const candidates: Candidate[] = filtered.map((v) => {
      const rankable = toRankable(v);
      return {
        video: rankable,
        source: scope === 'subscriptions' ? 'subscription' : candidateSourceFor(rankable, subscribed, interestTopics),
      };
    });
    notices.push({
      kind: 'demo',
      message: 'Demo mode: no YOUTUBE_API_KEY is set, so CalmCove is showing a local fixture dataset of real public video IDs.',
    });
    const cutoff = options.withinDays
      ? ctx.now.getTime() - options.withinDays * 86_400_000
      : null;
    const watched = new Set(ctx.recentlyWatchedVideoIds);
    const scoped = candidates.filter((c) => inScope(c, scope, options, cutoff, watched));
    return { candidates: scoped.slice(0, 60), notices };
  }

  // ---------------------------------------------------------------- live mode
  const wanted: string[] = [];
  const sourceById = new Map<string, Candidate['source']>();
  const subscribed = new Set(ctx.subscribedChannelIds);
  const interestTopics = new Set(ctx.interests.map((i) => i.topic));
  const watched = new Set(ctx.recentlyWatchedVideoIds);

  const addIds = (ids: readonly string[], source: Candidate['source']) => {
    for (const id of ids) {
      if (!sourceById.has(id)) {
        sourceById.set(id, source);
        wanted.push(id);
      }
    }
  };

  if (scope === 'search') {
    const q = options.query?.trim();
    if (q) {
      try {
        const ids = await searchVideoIds({
          query: q,
          maxResults: 25,
          safeSearch: 'moderate',
          ...(options.duration && options.duration !== 'any' ? { videoDuration: options.duration } : {}),
          ...(options.withinDays
            ? { publishedAfter: new Date(ctx.now.getTime() - options.withinDays * 86_400_000) }
            : {}),
        });
        addIds(ids, 'search');
      } catch (err) {
        notices.push({ kind: err instanceof QuotaExhaustedError ? 'quota' : 'error', message: describeError(err) });
      }
    }
  } else {
    // 1. Subscribed channels' uploads playlists (1 unit per channel, not 100).
    const homeLike = scope === 'home' || scope === 'shorts';

    if (scope === 'home' || scope === 'subscriptions' || scope === 'shorts') {
      const subs = await prisma.subscription.findMany({
        where: { userId },
        include: { channel: true },
        orderBy: { createdAt: 'desc' },
        take: MAX_SUBSCRIPTION_CHANNELS,
      });
      // Concurrently. Sequentially this was up to 8 channels x 2 round trips —
      // around 16 serial requests to Google before the feed could be built, which
      // is what made a cold load take several seconds.
      const perChannel = await Promise.all(subs.map(async (sub) => {
        try {
          const ids = await fetchChannelUploads(
            sub.channel.youtubeId,
            UPLOADS_PER_CHANNEL,
            sub.channel.uploadsId,
          );
          return { ids, err: null as unknown };
        } catch (err) {
          return { ids: [] as string[], err };
        }
      }));
      for (const result of perChannel) {
        if (result.err) {
          notices.push({
            kind: result.err instanceof QuotaExhaustedError ? 'quota' : 'error',
            message: describeError(result.err),
          });
          if (result.err instanceof QuotaExhaustedError) break;
        } else {
          addIds(result.ids, 'subscription');
        }
      }
    }

    // 2. A small number of interest searches (100 units each, cached 12h).
    if (homeLike) {
      const interests = await prisma.interest.findMany({
        where: { userId }, orderBy: { weight: 'desc' }, take: MAX_INTEREST_SEARCHES,
      });
      const perInterest = await Promise.all(interests.map(async (interest) => {
        try {
          const ids = await searchVideoIds({
            query: interest.topic,
            maxResults: 12,
            safeSearch: 'moderate',
            // The Shorts page only wants short uploads, so ask for them directly.
            videoDuration: scope === 'shorts' ? 'short' : 'medium',
          });
          return { ids, err: null as unknown };
        } catch (err) {
          return { ids: [] as string[], err };
        }
      }));
      for (const result of perInterest) {
        if (result.err) {
          notices.push({
            kind: result.err instanceof QuotaExhaustedError ? 'quota' : 'error',
            message: describeError(result.err),
          });
          if (result.err instanceof QuotaExhaustedError) break;
        } else {
          addIds(result.ids, 'interest');
        }
      }
    }

    // 3. Category charts: cheap (1 unit) and a good source of exploration.
    //    Not for a channel's own page — charts are the *site*'s popular videos,
    //    so they were mixing unrelated channels into the list.
    if (homeLike) {
      const perChart = await Promise.all(
        CHART_CATEGORY_IDS.slice(0, homeLike ? 2 : 1).map(async (categoryId) => {
          try {
            const ids = await fetchMostPopular({ videoCategoryId: categoryId, maxResults: 12 });
            return { ids, err: null as unknown };
          } catch (err) {
            return { ids: [] as string[], err };
          }
        }),
      );
      for (const result of perChart) {
        if (result.err) {
          notices.push({
            kind: result.err instanceof QuotaExhaustedError ? 'quota' : 'error',
            message: describeError(result.err),
          });
          if (result.err instanceof QuotaExhaustedError) break;
        } else {
          addIds(result.ids, 'chart');
        }
      }
    }

    // 4. Channel scope: that channel's uploads only.
    if (scope === 'channel' && options.channelYoutubeId) {
      try {
        // Walk the uploads playlist until we have enough videos for the pages
        // requested. 50 come back per quota unit, so a couple of calls covers
        // most channels.
        const need = Math.max(CHANNEL_PAGE_SIZE, options.channelCount ?? CHANNEL_PAGE_SIZE);
        const ids: string[] = [];
        let token: string | null = null;
        for (let call = 0; call < 8; call += 1) {
          const result = await fetchChannelUploadsPage(options.channelYoutubeId, {
            pageToken: token,
            maxResults: 50,
          });
          ids.push(...result.ids);
          token = result.nextPageToken;
          if (!token || ids.length >= need) break;
        }
        addIds(ids, 'interest');
      } catch (err) {
        notices.push({ kind: err instanceof QuotaExhaustedError ? 'quota' : 'error', message: describeError(err) });
      }
    }
  }

  /*
   * Shorts already in the local database — found by earlier searches, channel
   * reads and the user's own browsing. Paging through these costs no quota, and
   * without them the Shorts pool was only ever as large as one fresh API round
   * (about ten videos) even though hundreds were already known locally.
   *
   * This deliberately runs BEFORE the API results are consulted, and there is no
   * "nothing gathered, give up" early return any more. That return used to sit
   * above this block, so when every API source failed — quota exhausted, network
   * down — `/shorts` rendered its empty state while the database held hundreds of
   * known shorts. Demo mode never had that hole because it always had fixtures.
   */
  const localShorts: Candidate[] = [];
  if (scope === 'shorts') {
    const cachedShorts = await prisma.video.findMany({
      where: {
        durationSeconds: { lte: SHORT_MAX_SECONDS, gt: 0 },
        // Fixtures belong to demo mode. They share this table, so without this a
        // database that once ran without an API key leaks "Me at the zoo" and
        // "Keyboard Cat!" into production as ordinary shorts.
        isFixture: false,
      },
      orderBy: { publishedAt: 'desc' },
      take: 200,
      include: { channel: true },
    });
    for (const v of cachedShorts) {
      localShorts.push({ video: toRankable(v), source: 'exploration' });
    }
  }

  let rows: Awaited<ReturnType<typeof ensureVideos>> = [];
  if (wanted.length > 0) {
    try {
      rows = await ensureVideos(wanted, 6 * 60 * 60 * 1000);
    } catch (err) {
      notices.push({ kind: err instanceof QuotaExhaustedError ? 'quota' : 'error', message: describeError(err) });
      // Fall back to whatever is already cached locally.
      rows = await prisma.video.findMany({ where: { youtubeId: { in: wanted } }, include: { channel: true } });
    }
  }

  const candidates: Candidate[] = rows.map((v) => {
    const rankable = toRankable(v);
    const source = scope === 'subscriptions'
      ? 'subscription'
      : sourceById.get(v.youtubeId) ?? candidateSourceFor(rankable, subscribed, interestTopics);
    return { video: rankable, source };
  });

  const already = new Set(candidates.map((c) => c.video.youtubeId));
  for (const local of localShorts) {
    if (!already.has(local.video.youtubeId)) candidates.push(local);
  }

  const cutoff = options.withinDays ? ctx.now.getTime() - options.withinDays * 86_400_000 : null;
  const scoped = candidates.filter((c) => inScope(c, scope, options, cutoff, watched));
  return { candidates: scoped, notices };
}

async function quotaSnapshot() {
  if (isDemoMode()) return null;
  try {
    const q = await readQuota();
    return { used: q.used, limit: q.limit, remaining: q.remaining, resetsAt: q.resetsAt.toISOString() };
  } catch {
    return null;
  }
}

async function runFeed(
  userId: string,
  scope: FeedScope,
  page: number,
  options: {
    query?: string; channelYoutubeId?: string; topic?: string;
    withinDays?: number; duration?: DurationFilter;
  } = {},
): Promise<FeedResult> {
  const pageSize = scope === 'channel' ? CHANNEL_PAGE_SIZE : PAGE_SIZE;
  const baseCtx = await buildUserContext(userId, { page, pageSize });
  // Lifted for the channel scope: see CHANNEL_PAGE_SIZE.
  const ctx = scope === 'channel' ? withChannelCaps(baseCtx) : baseCtx;
  const { candidates, notices } = await gatherCandidates(userId, ctx, scope, options);
  const result = buildFeed({ candidates, context: ctx });
  return {
    page: result,
    notices,
    demoMode: isDemoMode(),
    quota: await quotaSnapshot(),
  };
}

export const buildHomeFeed = (userId: string, page = 0, topic?: string) =>
  runFeed(userId, 'home', page, { topic });

/**
 * Builds several pages from **one** gathering pass.
 *
 * Calling `runFeed` once per page re-ran every API read for each page, which
 * made `?pages=6` slow enough to time out. Gathering once and building each page
 * from the same scored pool is both faster and more consistent.
 */
async function runFeedPages(
  userId: string,
  scope: FeedScope,
  pageCount: number,
  options: { query?: string; channelYoutubeId?: string; topic?: string } = {},
): Promise<{ pages: FeedPage[]; notices: FeedNotice[]; demoMode: boolean; quota: FeedResult['quota'] }> {
  const ctx = await buildUserContext(userId, { page: 0, pageSize: PAGE_SIZE });
  const { candidates, notices } = await gatherCandidates(userId, ctx, scope, options);
  const pages: FeedPage[] = [];
  for (let p = 0; p < Math.max(1, pageCount); p += 1) {
    pages.push(buildFeed({ candidates, context: { ...ctx, page: p } }));
  }
  return { pages, notices, demoMode: isDemoMode(), quota: await quotaSnapshot() };
}

/** Home feed for pages 0..pageCount-1, gathered once. */
export const buildHomeFeedPages = (userId: string, pageCount: number, topic?: string) =>
  runFeedPages(userId, 'home', pageCount, { topic });

/**
 * A channel's uploads for pages 0..pageCount-1, gathered once.
 *
 * Gathering once matters here: the page used to call `buildChannelFeed` per page,
 * so "show more" re-ran the whole upload fetch every time.
 */
export async function buildChannelFeedPages(
  userId: string,
  channelYoutubeId: string,
  pageCount: number,
) {
  const pages = Math.max(1, pageCount);
  const baseCtx = await buildUserContext(userId, { page: 0, pageSize: CHANNEL_PAGE_SIZE });
  // Anti-rut caps lifted: this is the channel's own page.
  const ctx = withChannelCaps(baseCtx);

  const { candidates, notices } = await gatherCandidates(userId, ctx, 'channel', {
    channelYoutubeId,
    channelCount: pages * CHANNEL_PAGE_SIZE,
  });

  /*
   * Newest first, like a channel page should be.
   *
   * `buildFeed` orders by calm score, which is right for a mixed feed but wrong
   * here: paging through a channel is chronologically meaningful, and score order
   * made "show 5 more" jump around the timeline. One large request collects
   * everything that survives the hard filters (mutes, "not now"), then the list is
   * sorted by publication date and sliced.
   */
  const collected = buildFeed({ candidates, context: { ...ctx, page: 0, pageSize: 500 } });
  const byNewest = [...collected.items].sort((a, b) => {
    const delta = new Date(b.video.publishedAt).getTime() - new Date(a.video.publishedAt).getTime();
    // Stable tie-break so the order never wobbles between requests.
    return delta !== 0 ? delta : a.video.youtubeId.localeCompare(b.video.youtubeId);
  });

  const built: FeedPage[] = [];
  for (let p = 0; p < pages; p += 1) {
    const items = byNewest.slice(p * CHANNEL_PAGE_SIZE, (p + 1) * CHANNEL_PAGE_SIZE);
    built.push({
      items,
      exhausted: (p + 1) * CHANNEL_PAGE_SIZE >= byNewest.length,
      page: p,
      pageSize: CHANNEL_PAGE_SIZE,
      excluded: collected.excluded,
    });
  }
  return { pages: built, notices, demoMode: isDemoMode(), quota: await quotaSnapshot() };
}

/**
 * Shorts for pages 0..pageCount-1, gathered once, starting at `startBlock`.
 *
 * The Shorts view rotates its start position between visits so a refresh shows
 * different videos. The blocks wrap, so "Show more" keeps going rather than
 * dead-ending, and `totalBlocks` lets the caller say when everything has been
 * seen. Score order inside each block is untouched.
 */
export async function buildShortsFeedPages(userId: string, pageCount: number, startBlock = 0) {
  const ctx = await buildUserContext(userId, { page: 0, pageSize: PAGE_SIZE });
  const { candidates, notices } = await gatherCandidates(userId, ctx, 'shorts');
  const probe = buildFeed({ candidates, context: { ...ctx, page: 0 } });
  const totalBlocks = Math.max(1, Math.ceil(probe.rankedTotal / PAGE_SIZE));
  const start = ((startBlock % totalBlocks) + totalBlocks) % totalBlocks;

  /*
   * The whole served pool is assembled first, then rotated, then sliced.
   *
   * Rotating inside the scorer does not work: each page is re-sorted by score
   * after selection, so a rotated window still surfaces the same top item. And
   * rotating the *page index* runs into the per-page caps, which produced
   * shrinking pages (12, 10, 5, 4…). Assembling once and rotating the finished
   * list gives every visit a full page starting somewhere else.
   */
  const pool: ScoredVideo[] = [];
  for (let b = 0; b < totalBlocks; b += 1) {
    pool.push(...buildFeed({ candidates, context: { ...ctx, page: b } }).items);
  }

  const offset = pool.length > 0 ? (start * PAGE_SIZE) % pool.length : 0;
  const ordered = offset > 0 ? [...pool.slice(offset), ...pool.slice(0, offset)] : pool;

  const pages: FeedPage[] = [];
  for (let p = 0; p < Math.max(1, pageCount); p += 1) {
    const items = ordered.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE);
    pages.push({
      items,
      exhausted: (p + 1) * PAGE_SIZE >= ordered.length,
      page: p,
      pageSize: PAGE_SIZE,
      excluded: probe.excluded,
    });
  }
  return {
    pages,
    notices,
    totalBlocks,
    rankedTotal: probe.rankedTotal,
    startBlock: start,
    demoMode: isDemoMode(),
    quota: await quotaSnapshot(),
  };
}
export const buildSubscriptionsFeed = (userId: string, page = 0) => runFeed(userId, 'subscriptions', page);
export const buildSearchFeed = (
  userId: string, query: string, page = 0, filters: SearchFilters = {},
) => runFeed(userId, 'search', page, { query, ...filters });
export const buildChannelFeed = (userId: string, channelYoutubeId: string, page = 0) =>
  runFeed(userId, 'channel', page, { channelYoutubeId });
export const buildShortsFeed = (userId: string, page = 0) => runFeed(userId, 'shorts', page);

/** A calm-ranked up-next list for the watch page. */
export async function buildUpNext(userId: string, currentYoutubeId: string, limit = 10) {
  const ctx = await buildUserContext(userId, { page: 0, pageSize: limit + 1 });
  const { candidates } = await gatherCandidates(userId, ctx, 'home');
  const withoutCurrent = candidates.filter((c) => c.video.youtubeId !== currentYoutubeId);
  const result = buildFeed({ candidates: withoutCurrent, context: { ...ctx, pageSize: limit } });
  return result.items.slice(0, limit);
}

/** Resolves one video for the watch page, fetching or reusing the local cache. */
export async function getVideoForWatch(youtubeId: string) {
  const existing = await prisma.video.findUnique({
    where: { youtubeId }, include: { channel: true },
  });
  if (existing && Date.now() - existing.cachedAt.getTime() < 6 * 60 * 60 * 1000) return existing;

  if (isDemoMode()) {
    const fixtures = fixtureVideos(new Date());
    const match = fixtures.find((f) => f.youtubeId === youtubeId);
    if (match) {
      const rows = await upsertVideos([match]);
      return rows[0] ?? existing;
    }
    return existing;
  }

  try {
    const items = await fetchVideosByIds([youtubeId]);
    const normalized = items.map((i) => normalizeYtVideo(i)).filter((v): v is NormalizedVideo => v !== null);
    if (normalized.length > 0) {
      const rows = await upsertVideos(normalized);
      return rows[0] ?? existing;
    }
  } catch {
    // Fall through to the cached row so the page still renders.
  }
  return existing;
}
