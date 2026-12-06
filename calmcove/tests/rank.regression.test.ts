/**
 * Regression tests for the "whale facts" report.
 *
 * A user searched for whale facts and got "Deep Sea Nightmares" and a bloody
 * whale thumbnail at the top. Reproducing it against the live API showed the
 * ranker was not merely lenient — it was working backwards:
 *
 *   1. Latin entries matched as substrings, so "warm" matched "war", "families"
 *      matched "lie", "familiar" matched "liar" and "deadline" matched "dead".
 *      A David Attenborough whale documentary was therefore tagged as *conflict*
 *      content and took the full sensitive-topic penalty.
 *   2. Genuinely distressing titles were barely penalised, because a single fear
 *      word cost only 0.06 and a few calm words in the description cancelled it.
 *   3. Calm words could outweigh distress outright.
 *
 * Each of those is pinned below so it cannot come back.
 */
import { describe, expect, it } from 'vitest';
import {
  analyzeLanguage,
  buildFeed,
  inferTopic,
  wordTokens,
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
    topic: null,
    categoryId: null,
    categoryName: null,
    publishedAt: NOW,
    durationSeconds: 600,
    viewCount: 1000,
    ...over,
  };
}

function ctx(over: Partial<UserContext> = {}): UserContext {
  return {
    interests: [],
    subscribedChannelIds: ['chan-a'],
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
const calmOf = (v: RankableVideo, context = ctx()) =>
  buildFeed({ candidates: [cand(v)], context }).items[0].calm;

describe('Latin entries match whole words, not fragments', () => {
  const cases: Array<[string, string]> = [
    ['warm', 'Whales live in warm waters'],
    ['families', 'Fun for families and kids'],
    ['familiar', 'A familiar ocean sound'],
    ['deadline', 'The deadline for the project'],
    ['research', 'Marine research programme'],
    ['debate', 'A gentle debate about conservation'],
  ];

  it.each(cases)('does not flag "%s" as outrage or fear', (label, description) => {
    const signals = analyzeLanguage(vid({ youtubeId: label, title: 'Blue whale facts', description }));
    expect(signals.outrageHits).toHaveLength(0);
    expect(signals.fearHits).toHaveLength(0);
  });

  it('still matches the words themselves', () => {
    expect(analyzeLanguage(vid({ youtubeId: 'war', title: 'A war over fishing rights' })).outrageHits).toContain('war');
    expect(analyzeLanguage(vid({ youtubeId: 'lie', title: 'The big lie about whales' })).outrageHits).toContain('lie');
    expect(analyzeLanguage(vid({ youtubeId: 'dead', title: 'Dead whale found on beach' })).fearHits).toContain('dead');
  });

  it('still matches plurals of listed words', () => {
    const s = analyzeLanguage(vid({ youtubeId: 'pl', title: 'Nightmares of the deep' }));
    expect(s.fearHits).toContain('nightmare');
    expect(s.severeHits).toContain('nightmare');
  });
});

describe('a calm documentary is not treated as conflict content', () => {
  it('infers a nature/learning topic, not conflict, for a whale documentary', () => {
    const topic = inferTopic({
      title: 'Are Whales Smarter Than We Think? | Narrated by David Attenborough | 4K Nature Documentary',
      description: 'A warm look at marine research. Perfect for families.',
    });
    expect(topic).not.toBe('conflict');
    expect(['nature', 'learning', 'general']).toContain(topic);
  });

  it('scores it as calm', () => {
    const documentary = vid({
      youtubeId: 'doc',
      title: 'Are Whales Smarter Than We Think? | Narrated by David Attenborough | 4K Nature Documentary',
      description: 'A warm look at marine research. Perfect for families.',
      topic: 'nature',
    });
    expect(calmOf(documentary)).toBeGreaterThan(0.9);
  });
});

describe('distressing language is actually penalised', () => {
  it('caps calm at 0.6 for a severe title at balanced strictness', () => {
    const nightmare = vid({ youtubeId: 'nm', title: 'Deep Sea Nightmares', topic: 'nature' });
    const calm = calmOf(nightmare);
    expect(calm).toBeLessThanOrEqual(0.6);
    expect(calm).toBeGreaterThan(0);
  });

  it('caps harder under strict and softer under relaxed', () => {
    const nightmare = vid({ youtubeId: 'nm', title: 'Deep Sea Nightmares', topic: 'nature' });
    const relaxed = calmOf(nightmare, ctx({ settings: { ...SETTINGS, strictness: 'relaxed' } }));
    const strict = calmOf(nightmare, ctx({ settings: { ...SETTINGS, strictness: 'strict' } }));
    expect(strict).toBeLessThan(relaxed);
    expect(relaxed).toBeLessThanOrEqual(0.72);
    expect(strict).toBeLessThanOrEqual(0.5);
  });

  it('does not let calm words in the description cancel distress', () => {
    const padded = vid({
      youtubeId: 'padded',
      title: 'Bloody whale slaughter',
      description: 'ocean sea nature wildlife documentary learn explained music sleep calm garden birds',
      topic: 'nature',
    });
    expect(calmOf(padded)).toBeLessThanOrEqual(0.6);
  });

  it('ranks a calm whale documentary above a fear-framed one', () => {
    const documentary = vid({
      youtubeId: 'good',
      title: 'Blue Whales 101 | Nat Geo Wild',
      description: 'Learn about blue whales in this nature documentary.',
      topic: 'nature',
    });
    const fearFramed = vid({
      youtubeId: 'bad',
      title: 'Why The Entire Ocean Is Terrified of Blue Whales',
      description: 'A terrifying look at the ocean.',
      topic: 'nature',
    });
    const result = buildFeed({ candidates: [cand(fearFramed), cand(documentary)], context: ctx() });
    expect(result.items[0].video.youtubeId).toBe('good');
    expect(result.items[0].calm).toBeGreaterThan(result.items[1].calm);
  });

  it('keeps a severe hit visible in the explanation', () => {
    const item = buildFeed({
      candidates: [cand(vid({ youtubeId: 'why', title: 'Deep Sea Nightmares' }))],
      context: ctx(),
    }).items[0];
    expect(item.calmBreakdown.severe).toBeLessThan(0);
    expect(item.calmBreakdown.language.severeHits).toContain('nightmare');
    expect(item.factors.some((f) => f.code === 'severe')).toBe(true);
  });
});

describe('domain terms that look alarming are neutralised', () => {
  it('does not treat "killer whale" as distress', () => {
    const doc = vid({
      youtubeId: 'orca',
      title: 'Orca documentary: the killer whale',
      description: 'Killer whales are warm blooded marine mammals.',
      topic: 'nature',
    });
    expect(analyzeLanguage(doc).severeHits).toHaveLength(0);
    expect(calmOf(doc)).toBeGreaterThan(0.9);
  });

  it('does not treat "cold-blooded" or "blood pressure" as distress', () => {
    const reptile = vid({ youtubeId: 'reptile', title: 'Reptiles are cold-blooded', topic: 'nature' });
    const health = vid({ youtubeId: 'health', title: 'How to lower blood pressure gently', topic: 'learning' });
    expect(analyzeLanguage(reptile).severeHits).toHaveLength(0);
    expect(analyzeLanguage(health).severeHits).toHaveLength(0);
  });

  it('still penalises the alarming word when it is used plainly', () => {
    const violent = vid({ youtubeId: 'violent', title: 'Killer caught after attack', topic: 'true-crime' });
    expect(analyzeLanguage(violent).severeHits.length).toBeGreaterThan(0);
    expect(calmOf(violent)).toBeLessThanOrEqual(0.6);
  });

  it('keeps a calm documentary above a fear-framed one on the same subject', () => {
    const documentary = vid({
      youtubeId: 'orca-doc',
      title: 'Orca: the killer whale, explained',
      description: 'Killer whales are warm blooded marine mammals. A nature documentary.',
      topic: 'nature',
    });
    const scary = vid({
      youtubeId: 'orca-scary',
      title: 'Killer whales: the ocean\u2019s deadliest nightmare',
      description: 'A terrifying look at deadly attacks.',
      topic: 'nature',
    });
    const result = buildFeed({ candidates: [cand(scary), cand(documentary)], context: ctx() });
    expect(result.items[0].video.youtubeId).toBe('orca-doc');
  });
});

describe('freshness does not bury calm evergreen content', () => {
  it('keeps freshness above a floor for very old videos', () => {
    const ancient = vid({ youtubeId: 'ancient', title: 'Blue Whales 101', publishedAt: new Date('2015-01-01') });
    const fresh = vid({ youtubeId: 'fresh', title: 'Blue Whales 101', publishedAt: NOW });
    const old = calmOf(ancient);
    expect(old).toBeGreaterThan(0);
    // Freshness still matters, but it cannot drive a calm video to zero.
    const scored = buildFeed({ candidates: [cand(ancient), cand(fresh)], context: ctx() });
    const byId = new Map(scored.items.map((i) => [i.video.youtubeId, i]));
    expect(byId.get('fresh')!.freshness).toBeGreaterThan(byId.get('ancient')!.freshness);
    expect(byId.get('ancient')!.freshness).toBeGreaterThanOrEqual(0.45);
  });

  it('ranks an old calm documentary above a fresh fear-framed video', () => {
    const oldCalm = vid({
      youtubeId: 'old-calm',
      title: 'Blue Whales 101 | Nat Geo Wild',
      description: 'Learn about blue whales in this nature documentary.',
      topic: 'nature',
      publishedAt: new Date('2015-06-01'),
    });
    const freshScary = vid({
      youtubeId: 'fresh-scary',
      title: 'The Entire Ocean Is Terrified of Blue Whales',
      description: 'A terrifying look at deadly attacks.',
      topic: 'nature',
      publishedAt: NOW,
    });
    const result = buildFeed({ candidates: [cand(freshScary), cand(oldCalm)], context: ctx() });
    expect(result.items[0].video.youtubeId).toBe('old-calm');
  });
});

describe('mutes see the YouTube category, not just the title', () => {
  it('infers a topic from the category when the text says nothing', () => {
    // A music video titled with just a song name has none of the music keywords,
    // so it used to infer as "general" and slip past a "music" mute.
    expect(inferTopic({ title: 'Despacito', categoryId: '10' })).toBe('music');
    expect(inferTopic({ title: 'Despacito' })).toBe('general');
  });

  it('still prefers what the text says over the category', () => {
    // Uploaders mislabel categories constantly; the text wins when it is clear.
    expect(inferTopic({ title: 'How to bake sourdough bread', categoryId: '10' })).toBe('food');
    expect(inferTopic({ title: 'A calm nature documentary', categoryId: '24' })).toBe('nature');
  });

  it('lets a "music" mute exclude a category-10 video with an opaque title', () => {
    const track = vid({
      youtubeId: 'song',
      title: 'Despacito',
      categoryId: '10',
      channelYoutubeId: 'chan-music',
    });
    const wanted = buildFeed({ candidates: [cand(track)], context: ctx() });
    expect(wanted.items).toHaveLength(1);

    const muted = buildFeed({
      candidates: [cand(track)],
      context: ctx({ mutedTopics: ['music'] }),
    });
    expect(muted.items).toHaveLength(0);
    expect(muted.excluded[0]?.reason).toContain('muted topic');
  });

  it('counts category-inferred topics toward the per-topic cap', () => {
    const tracks = Array.from({ length: 6 }, (_, i) => vid({
      youtubeId: `t-${i}`,
      title: `Track ${i}`,
      categoryId: '10',
      channelYoutubeId: `chan-${i}`,
    }));
    const result = buildFeed({
      candidates: tracks.map((t) => cand(t)),
      context: ctx({
        subscribedChannelIds: tracks.map((t) => t.channelYoutubeId),
        pageSize: 6,
        settings: { ...SETTINGS, perTopicCap: 2 },
      }),
    });
    expect(result.items).toHaveLength(2);
  });
});

describe('tokenisation handles scripts with combining marks', () => {
  it('does not split Devanagari words at their vowel signs', () => {
    // Without \p{M} this tokenises as ["श","क"] and no word can ever match.
    expect(wordTokens('शिका घरी पाककृती')).toEqual(['शिका', 'घरी', 'पाककृती']);
  });

  it('still tokenises Latin and mixed text', () => {
    expect(wordTokens('Blue whale facts')).toEqual(['blue', 'whale', 'facts']);
    expect(wordTokens('Whale व्हिडिओ facts')).toEqual(['whale', 'व्हिडिओ', 'facts']);
  });
});
