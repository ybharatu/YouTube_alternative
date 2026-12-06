/**
 * Quality-signal diagnostic.
 *
 * Runs a live search and prints the channel and engagement facts behind each
 * result, so "the results look like AI slop" can be judged against numbers
 * rather than impressions. Also reports exactly which statistics fields the
 * YouTube Data API returns, which is how the dislike-count question gets settled.
 *
 *   node --env-file=.env node_modules/.bin/tsx scripts/quality-diagnose.ts "facts about goats"
 */
const API = (process.env.YOUTUBE_API_BASE_URL?.trim() || 'https://www.googleapis.com/youtube/v3').replace(/\/+$/, '');
const KEY = process.env.YOUTUBE_API_KEY?.trim();
const query = process.argv[2] ?? 'facts about goats';

import { buildFeed, type Candidate, type UserContext } from '../lib/rank';

if (!KEY) {
  console.error('YOUTUBE_API_KEY is not set.');
  process.exit(1);
}

async function api<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('key', KEY!);
  const res = await fetch(url);
  const json = await res.json() as { error?: { message: string } };
  if (json.error) throw new Error(json.error.message);
  return json as T;
}

const compact = (n: number | null | undefined): string => {
  if (n === null || n === undefined) return '—';
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}K`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  return `${(n / 1_000_000_000).toFixed(1)}B`;
};

async function main() {
  console.log(`Query: ${query}\n`);

  const search = await api<{ items: Array<{ id: { videoId: string } }> }>('search', {
    part: 'snippet', q: query, type: 'video', maxResults: '20', safeSearch: 'moderate',
  });
  const ids = (search.items ?? []).map((i) => i.id.videoId).filter(Boolean);

  const videos = await api<{ items: Array<{
    id: string;
    snippet?: { title?: string; description?: string; channelId?: string; channelTitle?: string; publishedAt?: string };
    statistics?: Record<string, string>;
  }> }>('videos', {
    part: 'snippet,statistics', id: ids.join(','), maxResults: '50',
  });

  // Exactly which statistics fields exist — settles the dislike question.
  const sample = videos.items?.[0]?.statistics ?? {};
  console.log('Statistics fields returned by videos.list:', Object.keys(sample).join(', '));
  console.log('  dislikeCount present:', 'dislikeCount' in sample ? 'YES' : 'NO');
  console.log('  likeCount present   :', 'likeCount' in sample ? 'YES' : 'NO');
  console.log();

  const channelIds = [...new Set((videos.items ?? []).map((v) => v.snippet?.channelId).filter(Boolean))] as string[];
  const channels = await api<{ items: Array<{
    id: string;
    snippet?: { title?: string; customUrl?: string };
    statistics?: { subscriberCount?: string; videoCount?: string; viewCount?: string };
  }> }>('channels', {
    part: 'snippet,statistics', id: channelIds.slice(0, 50).join(','), maxResults: '50',
  });
  const channelById = new Map((channels.items ?? []).map((c) => [c.id, c]));

  console.log('Channel statistics fields:', Object.keys(channels.items?.[0]?.statistics ?? {}).join(', '));
  console.log();

  const rows = (videos.items ?? []).map((v) => {
    const views = v.statistics?.viewCount ? Number(v.statistics.viewCount) : null;
    const likes = v.statistics?.likeCount ? Number(v.statistics.likeCount) : null;
    const channel = channelById.get(v.snippet?.channelId ?? '');
    const subs = channel?.statistics?.subscriberCount ? Number(channel.statistics.subscriberCount) : null;
    return {
      title: v.snippet?.title ?? '',
      channel: v.snippet?.channelTitle ?? '',
      handle: channel?.snippet?.customUrl ?? '',
      subs,
      channelVideos: channel?.statistics?.videoCount ? Number(channel.statistics.videoCount) : null,
      views,
      likes,
      likeRatio: views && likes ? likes / views : null,
      viewsPerSub: subs && views ? views / subs : null,
      ageDays: v.snippet?.publishedAt
        ? Math.round((Date.now() - new Date(v.snippet.publishedAt).getTime()) / 86_400_000)
        : null,
    };
  });

  // Score with the real ranker so the effect of the quality signals is visible.
  const ctx: UserContext = {
    interests: [], subscribedChannelIds: [], calmingChannels: [], blockedChannels: [],
    mutedTopics: [], mutedKeywords: [], feedback: [], recentTopics: [], recentlyWatchedVideoIds: [],
    sensitiveShownToday: 0,
    settings: { strictness: 'balanced', exploreShare: 0.18, perChannelCap: 2, perTopicCap: 4, newsAllowancePerDay: 2, explorationSeed: 20261205 },
    now: new Date(), page: 0, pageSize: 12,
  };
  const candidates: Candidate[] = rows.map((r, i) => {
    const v = videos.items![i];
    const rankable = {
      youtubeId: v.id,
      title: r.title,
      description: v.snippet?.description ?? '',
      tags: [] as string[],
      channelYoutubeId: v.snippet?.channelId ?? '',
      channelTitle: r.channel,
      topic: null, categoryId: null, categoryName: null,
      publishedAt: v.snippet?.publishedAt ? new Date(v.snippet.publishedAt) : new Date(),
      durationSeconds: null,
      viewCount: r.views,
      likeCount: r.likes,
      channelSubscriberCount: r.subs,
      channelVideoCount: r.channelVideos,
    };
    return { video: rankable, source: 'search' as const };
  });
  // Through buildFeed, so caps and the exploration quota apply exactly as they do in the app.
  const page = buildFeed({ candidates, context: ctx });
  const scored = page.items.map((sc) => ({ row: rows[videos.items!.findIndex((v) => v.id === sc.video.youtubeId)], score: sc }));

  console.log('\nRanked by the real ranker — score = relevance × calm × freshness × quality\n');
  console.log('  #  score    calm  qual   views  like%     subs  channel / title');
  scored.forEach(({ row: r, score: sc }, i) => {
    const like = r.likeRatio === null ? '   — ' : `${(r.likeRatio * 100).toFixed(2)}%`;
    console.log(
      `${String(i + 1).padStart(3)}  ${sc.score.toFixed(4)}  ${String(Math.round(sc.calm * 100)).padStart(3)}%  `
      + `${String(Math.round(sc.quality * 100)).padStart(3)}%  ${compact(r.views).padStart(6)}  ${like.padStart(6)}  `
      + `${compact(r.subs).padStart(6)}  ${r.channel}`,
    );
    console.log(`      ${r.title.slice(0, 88)}`);
  });

  const lowQuality = scored.filter((s) => s.score.quality < 0.5);
  console.log(`\n${lowQuality.length} of ${scored.length} results scored quality < 50%:`);
  for (const { row: r, score: sc } of lowQuality) {
    console.log(`   qual ${String(Math.round(sc.quality * 100)).padStart(3)}%  calm ${String(Math.round(sc.calm * 100)).padStart(3)}%  `
      + `${compact(r.subs).padStart(6)} subs  ${compact(r.views).padStart(6)} views  ${r.channel}`);
  }

  rows.sort((a, b) => (b.views ?? 0) - (a.views ?? 0));

  console.log('Results sorted by view count (YouTube order is lost here on purpose):\n');
  console.log('     views   likes  like%    subs  chVids  v/sub  age  channel / title');
  for (const r of rows) {
    const like = r.likeRatio === null ? '   — ' : `${(r.likeRatio * 100).toFixed(2)}%`;
    console.log(
      `${compact(r.views).padStart(8)}  ${compact(r.likes).padStart(6)}  ${like.padStart(6)}  `
      + `${compact(r.subs).padStart(6)}  ${String(r.channelVideos ?? '—').padStart(6)}  `
      + `${(r.viewsPerSub ?? 0).toFixed(2).padStart(5)}  ${String(r.ageDays ?? '—').padStart(4)}  `
      + `${r.channel}${r.handle ? ` (${r.handle})` : ''}`,
    );
    console.log(`          ${r.title.slice(0, 96)}`);
  }

  const withRatios = rows.filter((r) => r.likeRatio !== null);
  if (withRatios.length > 0) {
    const sorted = [...withRatios].sort((a, b) => (a.likeRatio ?? 0) - (b.likeRatio ?? 0));
    console.log(`\nLike ratio range: ${((sorted[0].likeRatio ?? 0) * 100).toFixed(2)}% `
      + `… ${((sorted[sorted.length - 1].likeRatio ?? 0) * 100).toFixed(2)}%`);
  }
  const withSubs = rows.filter((r) => r.subs !== null);
  if (withSubs.length > 0) {
    const sorted = [...withSubs].sort((a, b) => (a.subs ?? 0) - (b.subs ?? 0));
    console.log(`Subscriber range: ${compact(sorted[0].subs)} … ${compact(sorted[sorted.length - 1].subs)}`);
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
