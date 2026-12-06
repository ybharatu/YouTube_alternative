/**
 * Hindi and Marathi support in the calm ranker.
 *
 * These tests pin the behaviour that matters: outrage, fear and clickbait
 * phrasing in Devanagari is down-ranked the same way English is, calm and
 * educational phrasing is rewarded, topic inference understands Hindi/Marathi
 * news and nature words, and the Devanagari matcher does not fire on mid-word
 * fragments.
 */
import { describe, expect, it } from 'vitest';
import {
  analyzeLanguage,
  buildFeed,
  guessLanguage,
  detectScript,
  inferTopic,
  matchEntries,
  devanagariTokens,
  mergeDevanagari,
  OUTRAGE_WORDS_HI,
  FEAR_WORDS_HI,
  type CalmSettings,
  type Candidate,
  type RankableVideo,
  type UserContext,
} from '../lib/rank';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const HOUR = 3_600_000;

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
    publishedAt: new Date(NOW.getTime() - 2 * HOUR),
    durationSeconds: 600,
    viewCount: 1000,
    likeCount: 50,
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

const cand = (video: RankableVideo, source: Candidate['source'] = 'subscription'): Candidate => ({ video, source });

/* --------------------------------------------------------------- samples */

// Hindi
const HI_CALM = 'सीखें: घर पर ब्रेड बनाने की आसान विधि, पूरी रेसिपी और पकाने का तरीका';
const HI_OUTRAGE = 'बड़ा खुलासा! सरकार पर तीखा हमला, मंत्री ने की बहस, आरोपों से हड़कंप';
const HI_FEAR = 'खतरनाक! महामारी का संकट, चेतावनी जारी, भयानक तबाही की आशंका';

// Marathi
const MR_CALM = 'शिका: घरी पाव बनवण्याची सोपी पाककृती, संपूर्ण कृती आणि स्वयंपाकाची टिप्स';
const MR_OUTRAGE = 'मोठा खुलासा! मंत्र्यांवर तीव्र हल्ला, आरोपांचा गोंधळ आणि संताप';
const MR_FEAR = 'धोकादायक! महामारीचे संकट, चेतावणी जारी, भयंकर नाशाची भीती';

/* --------------------------------------------------------------- matching */

describe('Devanagari matching', () => {
  it('matches inflected words by token prefix', () => {
    // "खतरनाक" should match the entry "खतर"
    const signals = analyzeLanguage(vid({ youtubeId: 'x', title: 'खतरनाक रास्ता' }));
    expect(signals.fearHits).toContain('खतरनाक');
    expect(signals.script).toBe('devanagari');
  });

  it('does not fire on a mid-word fragment', () => {
    // "अंडरवाटर" contains the letters of "डर" but does not start with it.
    const tokens = devanagariTokens('अंडरवाटर ड्रोन फुटेज');
    expect(tokens).toContain('अंडरवाटर');
    expect(matchEntries('अंडरवाटर ड्रोन फुटेज', tokens, ['डर'])).toHaveLength(0);
    // ...while a real standalone "डर" does match.
    const real = devanagariTokens('बहुत डर लगता है');
    expect(matchEntries('बहुत डर लगता है', real, ['डर'])).toEqual(['डर']);
  });

  it('applies Hindi and Marathi lists together without double counting', () => {
    const merged = mergeDevanagari(OUTRAGE_WORDS_HI, FEAR_WORDS_HI, OUTRAGE_WORDS_HI);
    expect(new Set(merged).size).toBe(merged.length);
  });

  it('detects script correctly', () => {
    expect(detectScript('Hello world')).toBe('latin');
    expect(detectScript('नमस्ते दुनिया')).toBe('devanagari');
    expect(detectScript('CalmCove शांत वीडियो')).toBe('mixed');
    expect(detectScript('12345 !!!')).toBe('none');
  });

  it('guesses Hindi and Marathi apart on clear text', () => {
    expect(guessLanguage('यह एक बहुत अच्छा वीडियो है और मैं इसे पसंद करता हूँ')).toBe('hi');
    expect(guessLanguage('हा एक चांगला व्हिडिओ आहे आणि मला तो खूप आवडतो')).toBe('mr');
    expect(guessLanguage('Just an English title')).toBe('en');
    expect(guessLanguage('')).toBe('unknown');
  });
});

/* ------------------------------------------------------------- calm score */

describe('Hindi calm scoring', () => {
  it('ranks a calm Hindi video above an outrage/clickbait Hindi video', () => {
    const calm = vid({ youtubeId: 'hi-calm', title: HI_CALM, topic: 'food' });
    const rage = vid({ youtubeId: 'hi-rage', title: HI_OUTRAGE, topic: 'food' });

    const signalsCalm = analyzeLanguage(calm);
    const signalsRage = analyzeLanguage(rage);
    expect(signalsCalm.positiveHits.length).toBeGreaterThan(0);
    expect(signalsRage.outrageHits.length).toBeGreaterThan(0);
    expect(signalsRage.clickbaitHits.length).toBeGreaterThan(0);

    const result = buildFeed({ candidates: [cand(rage), cand(calm)], context: ctx() });
    expect(result.items[0].video.youtubeId).toBe('hi-calm');
    expect(result.items[0].calm).toBeGreaterThan(result.items[1].calm);
  });

  it('penalises fear and doom phrasing in Hindi', () => {
    const fear = vid({ youtubeId: 'hi-fear', title: HI_FEAR, topic: 'learning' });
    const neutral = vid({ youtubeId: 'hi-neutral', title: 'एक सामान्य वीडियो रिपोर्ट', topic: 'learning' });
    const fearScore = analyzeLanguage(fear);
    expect(fearScore.fearHits.length).toBeGreaterThan(0);
    const a = buildFeed({ candidates: [cand(fear)], context: ctx() });
    const b = buildFeed({ candidates: [cand(neutral)], context: ctx() });
    expect(a.items[0].calm).toBeLessThan(b.items[0].calm);
  });

  it('infers the news topic from Hindi news words', () => {
    expect(inferTopic({ title: 'आज की ताज़ा खबर: संसद में हंगामा' })).toBe('news');
    expect(inferTopic({ title: 'इस जंगल में पक्षी और फूल' })).toBe('nature');
    expect(inferTopic({ title: 'शास्त्रीय संगीत का राग' })).toBe('music');
  });
});

describe('Marathi calm scoring', () => {
  it('ranks a calm Marathi video above an outrage Marathi video', () => {
    const calm = vid({ youtubeId: 'mr-calm', title: MR_CALM, topic: 'food' });
    const rage = vid({ youtubeId: 'mr-rage', title: MR_OUTRAGE, topic: 'food' });

    expect(analyzeLanguage(calm).positiveHits.length).toBeGreaterThan(0);
    expect(analyzeLanguage(rage).outrageHits.length).toBeGreaterThan(0);

    const result = buildFeed({ candidates: [cand(rage), cand(calm)], context: ctx() });
    expect(result.items[0].video.youtubeId).toBe('mr-calm');
  });

  it('penalises fear phrasing in Marathi', () => {
    const fear = vid({ youtubeId: 'mr-fear', title: MR_FEAR, topic: 'learning' });
    expect(analyzeLanguage(fear).fearHits.length).toBeGreaterThan(0);
    const neutral = vid({ youtubeId: 'mr-neutral', title: 'एक साधा माहितीपट', topic: 'learning' });
    const a = buildFeed({ candidates: [cand(fear)], context: ctx() });
    const b = buildFeed({ candidates: [cand(neutral)], context: ctx() });
    expect(a.items[0].calm).toBeLessThan(b.items[0].calm);
  });

  it('infers topics from Marathi words', () => {
    expect(inferTopic({ title: 'आजची ताजी बातमी: विधानसभेत गोंधळ' })).toBe('news');
    expect(inferTopic({ title: 'निसर्ग आणि पक्षी यांचे दर्शन' })).toBe('nature');
    expect(inferTopic({ title: 'घरी पाककृती बनवा' })).toBe('food');
  });
});

/* ------------------------------------------------------- sensitive topics */

describe('sensitive content in Indic languages', () => {
  it('applies the daily "stay informed" allowance to Hindi news', () => {
    const news = Array.from({ length: 3 }, (_, i) => vid({
      youtubeId: `hi-news-${i}`,
      title: `ताज़ा खबर ${i}: संसद में हंगामा और बहस`,
      topic: 'news',
      channelYoutubeId: `chan-news-${i}`,
    }));
    const result = buildFeed({
      candidates: news.map((v) => cand(v)),
      context: ctx({
        subscribedChannelIds: news.map((v) => v.channelYoutubeId),
        pageSize: 6,
        settings: { ...SETTINGS, newsAllowancePerDay: 1 },
      }),
    });
    expect(result.items).toHaveLength(1);
  });

  it('penalises Hindi news more under strict than relaxed', () => {
    const news = vid({ youtubeId: 'hi-news', title: 'ताज़ा खबर: संसद में हंगामा', topic: 'news' });
    const relaxed = buildFeed({
      candidates: [cand(news)],
      context: ctx({ settings: { ...SETTINGS, strictness: 'relaxed', newsAllowancePerDay: 5 } }),
    });
    const strict = buildFeed({
      candidates: [cand(news)],
      context: ctx({ settings: { ...SETTINGS, strictness: 'strict', newsAllowancePerDay: 5 } }),
    });
    expect(strict.items[0].calm).toBeLessThan(relaxed.items[0].calm);
  });
});

/* ---------------------------------------------------------- explanations */

describe('explanations carry the language signals', () => {
  it('reports script and language and names the Hindi phrases it matched', () => {
    const item = buildFeed({
      candidates: [cand(vid({ youtubeId: 'why-hi', title: HI_OUTRAGE }))],
      context: ctx(),
    }).items[0];
    expect(item.calmBreakdown.language.script).toBe('devanagari');
    expect(item.calmBreakdown.language.language).toBe('hi');
    expect(item.calmBreakdown.matchedPhrases.length).toBeGreaterThan(0);
    expect(item.calmBreakdown.clickbait).toBeLessThan(0);
    expect(item.calmBreakdown.outrage).toBeLessThan(0);
  });

  it('stays deterministic for Devanagari input', () => {
    const videos = [HI_CALM, HI_OUTRAGE, HI_FEAR, MR_CALM, MR_OUTRAGE, MR_FEAR].map((title, i) =>
      vid({ youtubeId: `d-${i}`, title, topic: 'learning', channelYoutubeId: `chan-${i}` }));
    const context = ctx({ subscribedChannelIds: videos.map((v) => v.channelYoutubeId) });
    const a = buildFeed({ candidates: videos.map((v) => cand(v)), context });
    const b = buildFeed({ candidates: videos.map((v) => cand(v)), context });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
