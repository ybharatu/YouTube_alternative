/**
 * Ranking tests. These encode the product promises in docs/ranking-spec.md:
 * calm beats outrage, anti-rut caps hold, mutes are absolute, feedback changes
 * future ranking, and identical inputs always produce identical output.
 */
import { describe, expect, it } from 'vitest';
import {
  analyzeLanguage,
  buildFeed,
  inferTopic,
  mulberry32,
  type CalmSettings,
  type Candidate,
  type RankableVideo,
  type UserContext,
} from '../lib/rank';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const HOUR = 3_600_000;

const DEFAULT_SETTINGS: CalmSettings = {
  strictness: 'balanced',
  exploreShare: 0.18,
  perChannelCap: 2,
  perTopicCap: 4,
  newsAllowancePerDay: 2,
  explorationSeed: 20261205,
};

function makeVideo(over: Partial<RankableVideo> & { youtubeId: string; title: string }): RankableVideo {
  return {
    description: '',
    tags: [],
    channelYoutubeId: 'chan-a',
    channelTitle: 'Channel A',
    topic: null,
    categoryId: null,
    categoryName: null,
    publishedAt: new Date(NOW.getTime() - 2 * HOUR),
    durationSeconds: 600,
    viewCount: 1000,
    likeCount: 50,
    commentCount: 5,
    hasCaptions: true,
    defaultLanguage: 'en',
    ...over,
  };
}

function makeContext(over: Partial<UserContext> = {}): UserContext {
  return {
    interests: [{ topic: 'learning', weight: 1 }],
    subscribedChannelIds: ['chan-a'],
    calmingChannels: [],
    blockedChannels: [],
    mutedTopics: [],
    mutedKeywords: [],
    feedback: [],
    recentTopics: [],
    recentlyWatchedVideoIds: [],
    sensitiveShownToday: 0,
    settings: { ...DEFAULT_SETTINGS },
    now: NOW,
    page: 0,
    pageSize: 12,
    ...over,
  };
}

const cand = (video: RankableVideo, source: Candidate['source'] = 'subscription'): Candidate => ({ video, source });

describe('language signals', () => {
  it('detects caps shouting, clickbait and outrage phrasing', () => {
    const loud = analyzeLanguage(makeVideo({
      youtubeId: 'loud',
      title: "DESTROYED!! You Won't Believe This EXPOSED Truth!!!",
    }));
    expect(loud.capsRatio).toBeGreaterThan(0.25);
    expect(loud.exclamationCount).toBeGreaterThan(1);
    expect(loud.clickbaitHits.length).toBeGreaterThan(0);
    expect(loud.outrageHits.length).toBeGreaterThan(0);
  });

  it('scores a calm educational title as having positive signals and no penalties', () => {
    const calm = analyzeLanguage(makeVideo({
      youtubeId: 'calm',
      title: 'How to bake sourdough bread: a beginner tutorial',
      description: 'A gentle recipe walkthrough with a baking guide.',
    }));
    expect(calm.positiveHits.length).toBeGreaterThan(0);
    expect(calm.outrageHits).toHaveLength(0);
    expect(calm.fearHits).toHaveLength(0);
    expect(calm.capsRatio).toBeLessThan(0.25);
  });
});

describe('calm-first ordering', () => {
  it('ranks a calm educational video above outrage and clickbait at equal relevance', () => {
    const calm = makeVideo({
      youtubeId: 'calm-1',
      title: 'How to bake sourdough bread: a beginner tutorial',
      description: 'A gentle recipe walkthrough and baking guide.',
      topic: 'food',
    });
    const outrage = makeVideo({
      youtubeId: 'rage-1',
      title: "DESTROYED!! You Won't Believe This EXPOSED TRUTH — They Don't Want You To Know!!!",
      description: 'Total disaster, panic and chaos, shocking truth revealed.',
      topic: 'food',
    });

    const result = buildFeed({ candidates: [cand(outrage), cand(calm)], context: makeContext() });
    expect(result.items).toHaveLength(2);
    expect(result.items[0].video.youtubeId).toBe('calm-1');
    expect(result.items[0].calm).toBeGreaterThan(result.items[1].calm);
    // Same topic, channel and age, so relevance and freshness are equal.
    expect(result.items[0].relevance).toBeCloseTo(result.items[1].relevance, 5);
  });

  it('penalises a sensitive topic more under strict than under relaxed', () => {
    const news = makeVideo({
      youtubeId: 'news-1',
      title: 'Election report: parliament debate continues',
      topic: 'news',
      categoryId: '25',
      channelYoutubeId: 'chan-news',
    });
    const audioOnly = { youtubeId: 'news-1', title: 'Election report: parliament debate continues' };
    const relaxed = buildFeed({
      candidates: [cand(news)],
      context: makeContext({ settings: { ...DEFAULT_SETTINGS, strictness: 'relaxed', newsAllowancePerDay: 5 } }),
    });
    const strict = buildFeed({
      candidates: [cand(news)],
      context: makeContext({ settings: { ...DEFAULT_SETTINGS, strictness: 'strict', newsAllowancePerDay: 5 } }),
    });
    expect(inferTopic(audioOnly as never)).toBe('news');
    expect(strict.items[0].calm).toBeLessThan(relaxed.items[0].calm);
  });
});

describe('anti-rut rules', () => {
  it('caps how many videos from one channel appear on a page', () => {
    const videos = Array.from({ length: 6 }, (_, i) => makeVideo({
      youtubeId: `a-${i}`, title: `Gentle piano practice session ${i}`, topic: 'music',
      channelYoutubeId: 'chan-a',
    }));
    const result = buildFeed({
      candidates: videos.map((v) => cand(v)),
      context: makeContext({ pageSize: 6, settings: { ...DEFAULT_SETTINGS, perChannelCap: 2 } }),
    });
    const fromA = result.items.filter((i) => i.video.channelYoutubeId === 'chan-a');
    expect(fromA).toHaveLength(2);
  });

  it('caps how many videos on one topic appear on a page', () => {
    const videos = Array.from({ length: 6 }, (_, i) => makeVideo({
      youtubeId: `m-${i}`, title: `Relaxing guitar study ${i}`, topic: 'music',
      channelYoutubeId: `chan-${i}`,
    }));
    const result = buildFeed({
      candidates: videos.map((v) => cand(v)),
      context: makeContext({
        subscribedChannelIds: videos.map((v) => v.channelYoutubeId),
        pageSize: 6,
        settings: { ...DEFAULT_SETTINGS, perTopicCap: 2 },
      }),
    });
    expect(result.items.filter((i) => inferTopic(i.video) === 'music')).toHaveLength(2);
  });

  it('reserves the configured share of a page for exploration', () => {
    const familiar = Array.from({ length: 10 }, (_, i) => makeVideo({
      youtubeId: `fam-${i}`, title: `Woodworking basics lesson ${i}`, topic: 'learning',
      channelYoutubeId: `chan-fam-${i % 5}`,
    }));
    const outside = Array.from({ length: 6 }, (_, i) => makeVideo({
      youtubeId: `exp-${i}`, title: `Tide pool creatures of the pacific ${i}`, topic: 'nature',
      channelYoutubeId: `chan-new-${i}`,
    }));
    const result = buildFeed({
      candidates: [...familiar.map((v) => cand(v)), ...outside.map((v) => cand(v, 'exploration'))],
      context: makeContext({
        subscribedChannelIds: Array.from({ length: 5 }, (_, i) => `chan-fam-${i}`),
        interests: [{ topic: 'learning', weight: 1 }],
        pageSize: 12,
        // Raise the per-topic cap: every "familiar" video shares one topic, so
        // the default cap of 4 would legitimately shorten the page.
        settings: { ...DEFAULT_SETTINGS, exploreShare: 0.2, perTopicCap: 12 },
      }),
    });
    expect(result.items).toHaveLength(12);
    expect(result.items.filter((i) => i.isExploration)).toHaveLength(2);
  });

  it('never serves a muted topic', () => {
    const news = makeVideo({ youtubeId: 'n1', title: 'Breaking news report', topic: 'news' });
    const calm = makeVideo({ youtubeId: 'c1', title: 'How to bake bread, a beginner guide', topic: 'food' });
    const result = buildFeed({
      candidates: [cand(news), cand(calm)],
      context: makeContext({ mutedTopics: ['news'] }),
    });
    expect(result.items.map((i) => i.video.youtubeId)).not.toContain('n1');
    expect(result.excluded.some((e) => e.youtubeId === 'n1' && e.reason.includes('muted topic'))).toBe(true);
  });

  it('never serves a muted keyword', () => {
    const spoiler = makeVideo({
      youtubeId: 'k1', title: 'Calm cooking stream (spoilers for the finale)', topic: 'food',
    });
    const result = buildFeed({
      candidates: [cand(spoiler)],
      context: makeContext({ mutedKeywords: ['spoilers'] }),
    });
    expect(result.items).toHaveLength(0);
  });

  it('limits sensitive items by the daily "stay informed" allowance', () => {
    const newsItems = Array.from({ length: 3 }, (_, i) => makeVideo({
      youtubeId: `news-${i}`, title: `World news bulletin ${i}`, topic: 'news', categoryId: '25',
      channelYoutubeId: `chan-news-${i}`,
    }));
    const result = buildFeed({
      candidates: newsItems.map((v) => cand(v)),
      context: makeContext({
        subscribedChannelIds: newsItems.map((v) => v.channelYoutubeId),
        pageSize: 6,
        settings: { ...DEFAULT_SETTINGS, newsAllowancePerDay: 1 },
      }),
    });
    expect(result.items).toHaveLength(1);
  });

  it('drops the sensitive allowance to zero once the daily quota is used', () => {
    const news = makeVideo({ youtubeId: 'news-x', title: 'World news bulletin', topic: 'news', categoryId: '25' });
    const result = buildFeed({
      candidates: [cand(news)],
      context: makeContext({ sensitiveShownToday: 2 }),
    });
    expect(result.items).toHaveLength(0);
  });
});

describe('feedback changes future ranking', () => {
  it('lowers later items from a channel marked "too stressful"', () => {
    const video = makeVideo({
      youtubeId: 'b-1', title: 'Gentle piano practice session', topic: 'music', channelYoutubeId: 'chan-b',
    });
    const before = buildFeed({
      candidates: [cand(video)],
      context: makeContext({ subscribedChannelIds: ['chan-b'] }),
    });
    const after = buildFeed({
      candidates: [cand(video)],
      context: makeContext({
        subscribedChannelIds: ['chan-b'],
        feedback: [{ kind: 'stressful', channelYoutubeId: 'chan-b', videoId: 'other-video', topic: 'music' }],
      }),
    });
    expect(after.items[0].score).toBeLessThan(before.items[0].score);
    expect(after.items[0].calmBreakdown.stressedFeedback).toBeLessThan(0);
  });

  it('raises later items from a channel marked "felt calming"', () => {
    const video = makeVideo({
      youtubeId: 'c-9', title: 'Gentle piano practice session', topic: 'music', channelYoutubeId: 'chan-c',
    });
    const before = buildFeed({
      candidates: [cand(video)],
      context: makeContext({ subscribedChannelIds: ['chan-c'] }),
    });
    const after = buildFeed({
      candidates: [cand(video)],
      context: makeContext({
        subscribedChannelIds: ['chan-c'],
        calmingChannels: ['chan-c'],
        feedback: [{ kind: 'calming', channelYoutubeId: 'chan-c', topic: 'music' }],
      }),
    });
    expect(after.items[0].score).toBeGreaterThan(before.items[0].score);
  });

  it('hides a video the user marked "not now"', () => {
    const video = makeVideo({ youtubeId: 'nn-1', title: 'Gentle piano practice session', topic: 'music' });
    const result = buildFeed({
      candidates: [cand(video)],
      context: makeContext({ feedback: [{ kind: 'not_now', videoId: 'nn-1' }] }),
    });
    expect(result.items).toHaveLength(0);
    expect(result.excluded[0].reason).toContain('not now');
  });

  it('demotes topics the user has watched a lot recently', () => {
    const video = makeVideo({ youtubeId: 'd-1', title: 'Gentle piano practice session', topic: 'music' });
    const fresh = buildFeed({ candidates: [cand(video)], context: makeContext() });
    const decayed = buildFeed({
      candidates: [cand(video)],
      context: makeContext({ recentTopics: [{ topic: 'music', count: 4, lastWatchedAt: NOW }] }),
    });
    expect(decayed.items[0].score).toBeLessThan(fresh.items[0].score);
    expect(decayed.items[0].relevanceBreakdown.topicDecay).toBeGreaterThan(0);
  });

  it('demotes a video the user already watched', () => {
    const video = makeVideo({ youtubeId: 'w-1', title: 'Gentle piano practice session', topic: 'music' });
    const fresh = buildFeed({ candidates: [cand(video)], context: makeContext() });
    const seen = buildFeed({
      candidates: [cand(video)],
      context: makeContext({ recentlyWatchedVideoIds: ['w-1'] }),
    });
    expect(seen.items[0].score).toBeLessThan(fresh.items[0].score);
  });
});

describe('pagination and end state', () => {
  it('paginates without repeating items and reports when the feed is exhausted', () => {
    const videos = Array.from({ length: 30 }, (_, i) => makeVideo({
      youtubeId: `p-${i}`,
      title: `Woodworking basics lesson ${i}`,
      topic: 'learning',
      channelYoutubeId: `chan-${i}`,
      publishedAt: new Date(NOW.getTime() - i * HOUR),
    }));
    const base = makeContext({
      subscribedChannelIds: videos.map((v) => v.channelYoutubeId),
      pageSize: 12,
      settings: { ...DEFAULT_SETTINGS, perChannelCap: 5, perTopicCap: 30 },
    });
    const p0 = buildFeed({ candidates: videos.map((v) => cand(v)), context: { ...base, page: 0 } });
    const p1 = buildFeed({ candidates: videos.map((v) => cand(v)), context: { ...base, page: 1 } });
    const p2 = buildFeed({ candidates: videos.map((v) => cand(v)), context: { ...base, page: 2 } });
    const p3 = buildFeed({ candidates: videos.map((v) => cand(v)), context: { ...base, page: 3 } });

    expect(p0.items).toHaveLength(12);
    expect(p1.items).toHaveLength(12);
    expect(p2.items).toHaveLength(6);
    expect(p0.exhausted).toBe(false);
    expect(p2.exhausted).toBe(true);

    const ids0 = new Set(p0.items.map((i) => i.video.youtubeId));
    expect(p1.items.some((i) => ids0.has(i.video.youtubeId))).toBe(false);
    expect(p3.items).toHaveLength(0);
    expect(p3.exhausted).toBe(true);
  });
});

describe('determinism', () => {
  it('produces byte-identical output for identical inputs', () => {
    const videos = Array.from({ length: 24 }, (_, i) => makeVideo({
      youtubeId: `d-${i}`,
      title: i % 2 === 0 ? `Gentle piano practice ${i}` : `SHOCKING outrage compilation ${i} EXPOSED`,
      topic: i % 3 === 0 ? 'music' : 'learning',
      channelYoutubeId: `chan-${i % 7}`,
      publishedAt: new Date(NOW.getTime() - i * 2 * HOUR),
    }));
    const context = makeContext({
      subscribedChannelIds: Array.from({ length: 7 }, (_, i) => `chan-${i}`),
      interests: [{ topic: 'music', weight: 1 }, { topic: 'learning', weight: 0.8 }],
    });
    const a = buildFeed({ candidates: videos.map((v) => cand(v)), context });
    const b = buildFeed({ candidates: videos.map((v) => cand(v)), context });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('stays deterministic across a different seeded exploration order only when the seed changes', () => {
    const videos = Array.from({ length: 16 }, (_, i) => makeVideo({
      youtubeId: `e-${i}`, title: `Tide pool study ${i}`, topic: 'nature',
      channelYoutubeId: `chan-x-${i}`,
    }));
    const base = makeContext({
      subscribedChannelIds: [],
      interests: [],
      pageSize: 8,
      settings: { ...DEFAULT_SETTINGS, explorationSeed: 1 },
    });
    const one = buildFeed({ candidates: videos.map((v) => cand(v, 'exploration')), context: base });
    const again = buildFeed({ candidates: videos.map((v) => cand(v, 'exploration')), context: base });
    const two = buildFeed({
      candidates: videos.map((v) => cand(v, 'exploration')),
      context: { ...base, settings: { ...base.settings, explorationSeed: 99 } },
    });
    expect(JSON.stringify(one)).toBe(JSON.stringify(again));
    expect(JSON.stringify(one.items.map((i) => i.video.youtubeId)))
      .not.toBe(JSON.stringify(two.items.map((i) => i.video.youtubeId)));
  });

  it('mulberry32 is a reproducible PRNG', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    expect(seqA).toEqual(seqB);
  });
});

describe('explainability', () => {
  it('reports the score components needed by the "Why this video?" panel', () => {
    const video = makeVideo({
      youtubeId: 'why-1',
      title: "DESTROYED!! You Won't Believe This EXPOSED Truth",
      topic: 'learning',
    });
    const result = buildFeed({ candidates: [cand(video)], context: makeContext() });
    const item = result.items[0];
    expect(item.relevance).toBeGreaterThan(0);
    expect(item.calm).toBeGreaterThanOrEqual(0);
    expect(item.freshness).toBeGreaterThan(0);
    expect(item.score).toBeCloseTo(item.relevance * item.calm * item.freshness * item.quality, 4);
    expect(item.factors.length).toBeGreaterThan(0);
    expect(item.factors.map((f) => f.code)).toContain('clickbait');
    expect(item.calmBreakdown.clickbait).toBeLessThan(0);
  });
});
