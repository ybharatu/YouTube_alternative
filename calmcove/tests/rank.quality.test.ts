/**
 * Quality-signal tests.
 *
 * These pin the second axis of ranking: is the video any good, independent of
 * whether it is calm. Added after a user reported that a search for "facts about
 * goats" surfaced low-view videos from unfamiliar channels while established
 * natural-history channels were nowhere to be seen.
 *
 * Note on dislikes: the YouTube Data API does not return `dislikeCount`
 * (`videos.list` statistics are `viewCount, likeCount, favoriteCount,
 * commentCount`), so the like-to-view ratio is the engagement proxy.
 */
import { describe, expect, it } from 'vitest';
import {
  aiPenalty,
  authorityScore,
  buildFeed,
  computeQuality,
  engagementScore,
  popularityScore,
  type CalmSettings,
  type Candidate,
  type RankableVideo,
  type UserContext,
} from '../lib/rank';

const NOW = new Date('2026-12-05T12:00:00.000Z');

const SETTINGS: CalmSettings = {
  strictness: 'balanced',
  exploreShare: 0.18,
  perChannelCap: 2,
  perTopicCap: 4,
  newsAllowancePerDay: 2,
  explorationSeed: 20261205,
};

function vid(over: Partial<RankableVideo> & { youtubeId: string; title: string }): RankableVideo {
  return {
    description: '',
    tags: [],
    channelYoutubeId: 'chan-a',
    channelTitle: 'Channel A',
    topic: 'nature',
    categoryId: null,
    categoryName: null,
    publishedAt: NOW,
    durationSeconds: 600,
    viewCount: 100_000,
    likeCount: 3_000,
    channelSubscriberCount: 100_000,
    ...over,
  };
}

function ctx(over: Partial<UserContext> = {}): UserContext {
  return {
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
    settings: { ...SETTINGS },
    now: NOW,
    page: 0,
    pageSize: 12,
    ...over,
  };
}

const cand = (v: RankableVideo): Candidate => ({ video: v, source: 'search' });
const scoreOf = (v: RankableVideo) =>
  buildFeed({ candidates: [cand(v)], context: ctx() }).items[0];

describe('authority from channel size', () => {
  it('increases with subscriber count', () => {
    const small = authorityScore(1_000, 'Some Channel');
    const medium = authorityScore(100_000, 'Some Channel');
    const large = authorityScore(5_900_000, 'Some Channel');
    const huge = authorityScore(29_900_000, 'Some Channel');
    expect(small).toBeLessThan(medium);
    expect(medium).toBeLessThan(large);
    expect(large).toBeLessThan(huge);
    expect(huge).toBeLessThanOrEqual(1);
  });

  it('gives a small bonus to known educational and natural-history channels', () => {
    expect(authorityScore(500_000, 'National Geographic')).toBeGreaterThan(
      authorityScore(500_000, 'Random Facts Daily'),
    );
    expect(authorityScore(500_000, 'Zoo Atlanta')).toBeGreaterThan(
      authorityScore(500_000, 'Random Facts Daily'),
    );
    // A trusted name does not need a huge audience to score well.
    expect(authorityScore(50_000, 'BBC Earth')).toBeGreaterThan(
      authorityScore(50_000, 'Random Facts Daily'),
    );
  });

  it('treats a hidden subscriber count as unknown, not as zero-quality', () => {
    const hidden = authorityScore(null, 'Some Channel');
    expect(hidden).toBeGreaterThanOrEqual(0);
    expect(hidden).toBeLessThan(authorityScore(1_000_000, 'Some Channel'));
  });
});

describe('reach from view count', () => {
  it('increases with views and saturates', () => {
    expect(popularityScore(1_000)).toBeLessThan(popularityScore(100_000));
    expect(popularityScore(100_000)).toBeLessThan(popularityScore(10_000_000));
    expect(popularityScore(500_000_000)).toBeLessThanOrEqual(1);
  });

  it('is zero for missing or zero views', () => {
    expect(popularityScore(null)).toBe(0);
    expect(popularityScore(0)).toBe(0);
  });
});

describe('engagement from the like-to-view ratio', () => {
  it('saturates at a good ratio', () => {
    expect(engagementScore(40, 1_000).score).toBe(1);       // 4%
    expect(engagementScore(80, 1_000).score).toBe(1);       // 8%, capped
    expect(engagementScore(3, 1_000).score).toBeCloseTo(0.075, 3); // 0.3%
  });

  it('reports the ratio for the explanation panel', () => {
    expect(engagementScore(30, 1_000).likeRatio).toBeCloseTo(0.03, 6);
    expect(engagementScore(null, 1_000).likeRatio).toBeNull();
    expect(engagementScore(30, null).likeRatio).toBeNull();
  });
});

describe('auto-generated-content penalty', () => {
  it('penalises a declared AI video', () => {
    expect(aiPenalty('Goat facts (AI generated)').penalty).toBeGreaterThan(0);
    expect(aiPenalty('Amazing facts', 'This video was made with AI.').penalty).toBeGreaterThan(0);
  });

  it('penalises a keyword-stuffed title', () => {
    const { penalty, reasons } = aiPenalty('GOATS! | FUN FACTS | FOR KIDS | LEARNING | LOL');
    expect(penalty).toBeGreaterThan(0);
    expect(reasons.join(' ')).toContain('separators');
  });

  it('leaves an ordinary title alone', () => {
    expect(aiPenalty('The Science of Goats!').penalty).toBe(0);
  });

  it('never exceeds its cap', () => {
    expect(aiPenalty('AI generated AI voice | a | b | c', 'made with ai').penalty).toBeLessThanOrEqual(0.35);
  });
});

describe('combined quality', () => {
  it('ranks an established channel above a small low-view one', () => {
    const established = computeQuality({
      viewCount: 11_100_000, likeCount: 88_800, subscriberCount: 6_600_000,
      channelVideoCount: 500, channelTitle: 'Nat Geo Animals', title: 'Blue Whales 101',
    });
    const slop = computeQuality({
      viewCount: 1_800, likeCount: 13, subscriberCount: 8_100,
      channelVideoCount: 400, channelTitle: 'Global Facts Video', title: '100 Facts You Did Not Know',
    });
    expect(established.quality).toBeGreaterThan(slop.quality);
    expect(established.quality).toBeGreaterThan(0.8);
    expect(slop.quality).toBeLessThan(0.5);
  });

  it('stays within 0.05 and 1', () => {
    const worst = computeQuality({
      viewCount: 0, likeCount: 0, subscriberCount: 0, channelVideoCount: 0,
      channelTitle: '', title: 'AI generated | a | b | c | d',
    });
    const best = computeQuality({
      viewCount: 500_000_000, likeCount: 20_000_000, subscriberCount: 100_000_000,
      channelVideoCount: 1000, channelTitle: 'National Geographic', title: 'Whales',
    });
    expect(worst.quality).toBeGreaterThanOrEqual(0.05);
    expect(best.quality).toBeLessThanOrEqual(1);
  });

  it('does not collapse when engagement is hidden', () => {
    const hidden = computeQuality({
      viewCount: 5_000_000, likeCount: null, subscriberCount: 4_000_000,
      channelVideoCount: 200, channelTitle: 'Some Channel', title: 'A documentary',
    });
    expect(hidden.quality).toBeGreaterThan(0.6);
    expect(hidden.breakdown.likeRatio).toBeNull();
  });
});

describe('quality in the final score', () => {
  it('multiplies into the score and is reported', () => {
    const item = scoreOf(vid({ youtubeId: 'q1', title: 'A calm nature documentary' }));
    expect(item.quality).toBeGreaterThan(0);
    expect(item.score).toBeCloseTo(item.relevance * item.calm * item.freshness * item.quality, 4);
    expect(item.factors.some((f) => f.code === 'quality-channel')).toBe(true);
    expect(item.factors.some((f) => f.code === 'quality-reach')).toBe(true);
    expect(item.factors.some((f) => f.code === 'quality-engagement')).toBe(true);
  });

  it('puts a big established channel above a tiny low-view channel at equal calm', () => {
    const established = vid({
      youtubeId: 'established',
      title: 'The Science of Goats!',
      channelTitle: 'Be Smart',
      channelSubscriberCount: 5_900_000,
      viewCount: 1_000_000,
      likeCount: 21_000,
    });
    const obscure = vid({
      youtubeId: 'obscure',
      title: 'The Science of Goats!',
      channelTitle: 'Sleepy Science',
      channelSubscriberCount: 89_700,
      viewCount: 29_100,
      likeCount: 560,
    });
    const result = buildFeed({ candidates: [cand(obscure), cand(established)], context: ctx() });
    expect(result.items[0].video.youtubeId).toBe('established');
    expect(result.items[0].calm).toBeCloseTo(result.items[1].calm, 6);
  });

  it('demotes a keyword-stuffed low-view video below a plain one', () => {
    const plain = vid({
      youtubeId: 'plain', title: 'Raising goats: a beginner guide',
      channelTitle: 'Anne of All Trades', channelSubscriberCount: 741_000,
      viewCount: 230_400, likeCount: 6_000,
    });
    const stuffed = vid({
      youtubeId: 'stuffed', title: 'GOATS! | FUN FACTS | FOR KIDS | LEARNING | LOL',
      channelTitle: 'Facts For Kids', channelSubscriberCount: 11_600,
      viewCount: 44_900, likeCount: 148,
    });
    const result = buildFeed({ candidates: [cand(stuffed), cand(plain)], context: ctx() });
    expect(result.items[0].video.youtubeId).toBe('plain');
    expect(result.items[1].qualityBreakdown.aiPenalty).toBeGreaterThan(0);
  });
});
