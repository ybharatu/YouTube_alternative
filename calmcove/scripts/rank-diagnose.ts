/**
 * Ranks a live YouTube search with the real calm ranker, so a complaint like
 * "searching whale facts surfaced Deep Sea Nightmares" can be reproduced and
 * diagnosed against actual API data rather than guessed at.
 *
 *   node --env-file=.env node_modules/.bin/tsx scripts/rank-diagnose.ts "whale facts"
 */
import { inferTopic, scoreCandidate, type UserContext } from '../lib/rank';

const API = (process.env.YOUTUBE_API_BASE_URL?.trim() || 'https://www.googleapis.com/youtube/v3').replace(/\/+$/, '');
const KEY = process.env.YOUTUBE_API_KEY?.trim();
const query = process.argv[2] ?? 'whale facts';

if (!KEY) {
  console.error('YOUTUBE_API_KEY is not set. Run with: node --env-file=.env node_modules/.bin/tsx scripts/rank-diagnose.ts "query"');
  process.exit(1);
}

async function api<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${API}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('key', KEY!);
  const res = await fetch(url);
  const json = await res.json() as { error?: { message: string }; items?: unknown[] };
  if (json.error) throw new Error(json.error.message);
  return json as T;
}

interface SearchItem { id: { videoId: string } }
interface VideoItem {
  id: string;
  snippet?: {
    title?: string; description?: string; channelId?: string; channelTitle?: string;
    publishedAt?: string; tags?: string[]; categoryId?: string;
  };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string };
}

async function main() {
  console.log(`Searching YouTube for: ${query}\n`);
  const search = await api<{ items: SearchItem[] }>('search', {
    part: 'snippet', q: query, type: 'video', maxResults: '20', safeSearch: 'moderate',
  });
  const ids = (search.items ?? []).map((i) => i.id.videoId).filter(Boolean);
  if (ids.length === 0) {
    console.log('No results.');
    process.exit(0);
  }

  const videos = await api<{ items: VideoItem[] }>('videos', {
    part: 'snippet,contentDetails,statistics', id: ids.join(','), maxResults: '50',
  });

  const now = new Date();
  const ctx: UserContext = {
    interests: [],
    subscribedChannelIds: [],
    calmingChannels: [],
    blockedChannels: [],
    mutedTopics: [],
    mutedKeywords: [],
    feedback: [],
    recentTopics: [],
    recentlyWatchedVideoIds: [],
    sensitiveShownToday: 0,
    settings: {
      strictness: 'balanced',
      exploreShare: 0.18,
      perChannelCap: 2,
      perTopicCap: 4,
      newsAllowancePerDay: 2,
      explorationSeed: 20261205,
    },
    now,
    page: 0,
    pageSize: 12,
  };

  const scored = (videos.items ?? []).map((v) => {
    const snippet = v.snippet ?? {};
    const rankable = {
      youtubeId: v.id,
      title: snippet.title ?? '',
      description: snippet.description ?? '',
      tags: snippet.tags ?? [],
      channelYoutubeId: snippet.channelId ?? '',
      channelTitle: snippet.channelTitle ?? '',
      topic: null,
      categoryId: snippet.categoryId ?? null,
      categoryName: null,
      publishedAt: snippet.publishedAt ? new Date(snippet.publishedAt) : now,
      durationSeconds: null,
      viewCount: v.statistics?.viewCount ? Number(v.statistics.viewCount) : null,
    };
    return { rankable, score: scoreCandidate(rankable, 'search', query, ctx) };
  }).sort((a, b) => b.score.score - a.score.score);

  console.log('Ranked by CalmCove (calm %), with the signals it found:\n');
  scored.slice(0, 12).forEach((row, i) => {
    const s = row.score;
    const sig = s.calmBreakdown.language;
    const flags: string[] = [];
    if (sig.fearHits.length) flags.push(`fear[${sig.fearHits.join(',')}]`);
    if (sig.outrageHits.length) flags.push(`outrage[${sig.outrageHits.join(',')}]`);
    if (sig.clickbaitHits.length) flags.push(`clickbait[${sig.clickbaitHits.join(',')}]`);
    if (sig.positiveHits.length) flags.push(`positive[${sig.positiveHits.join(',')}]`);
    console.log(`${String(i + 1).padStart(2)}. calm ${(s.calm * 100).toFixed(0).padStart(3)}%  score ${s.score.toFixed(4)}  topic=${inferTopic(row.rankable)}`);
    console.log(`    ${row.rankable.title.slice(0, 92)}`);
    console.log(`    ${flags.length ? flags.join('  ') : '(no lexicon hits)'}\n`);
  });

  console.log('\nWorst offenders — lowest calm that still made the top half:\n');
  [...scored].sort((a, b) => a.score.calm - b.score.calm).slice(0, 5).forEach((row) => {
    console.log(`calm ${(row.score.calm * 100).toFixed(0)}%  ${row.rankable.title.slice(0, 88)}`);
    console.log(`   matched: ${row.score.calmBreakdown.matchedPhrases.join(', ') || '(none)'}`);
  });
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
