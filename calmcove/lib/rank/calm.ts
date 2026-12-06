/**
 * Calm-first scoring primitives.
 *
 * Deterministic by construction: every function is pure and takes `now` as an
 * argument. The same inputs always produce the same numbers.
 *
 *   final score = relevance x calm x freshness
 *
 * See docs/ranking-spec.md for the full specification and rationale.
 */
import {
  CLICKBAIT_PATTERNS,
  FEAR_WORDS,
  OUTRAGE_WORDS,
  POSITIVE_WORDS,
  SENSITIVE_CATEGORIES,
  SENSITIVE_TOPICS,
  STRICTNESS_MULTIPLIER,
  TOPIC_RULES,
} from './lexicon';
import {
  CLICKBAIT_PATTERNS_HI, CLICKBAIT_PATTERNS_MR,
  FEAR_WORDS_HI, FEAR_WORDS_MR,
  OUTRAGE_WORDS_HI, OUTRAGE_WORDS_MR,
  POSITIVE_WORDS_HI, POSITIVE_WORDS_MR,
  TOPIC_KEYWORDS_HI_MR,
  detectScript, devanagariTokens, guessLanguage, matchEntries, mergeDevanagari,
} from './lexicon.devanagari';

/*
 * One merged list per signal. `matchEntries` picks the right matching rule per
 * entry from its script, so English and Devanagari can share a list safely.
 */
const ALL_OUTRAGE = mergeDevanagari(OUTRAGE_WORDS, OUTRAGE_WORDS_HI, OUTRAGE_WORDS_MR);
const ALL_FEAR = mergeDevanagari(FEAR_WORDS, FEAR_WORDS_HI, FEAR_WORDS_MR);
const ALL_CLICKBAIT = mergeDevanagari(CLICKBAIT_PATTERNS, CLICKBAIT_PATTERNS_HI, CLICKBAIT_PATTERNS_MR);
const ALL_POSITIVE = mergeDevanagari(POSITIVE_WORDS, POSITIVE_WORDS_HI, POSITIVE_WORDS_MR);

/** Topic rules with the Hindi/Marathi keywords merged in, computed once. */
const MERGED_TOPIC_RULES = TOPIC_RULES.map((rule) => ({
  topic: rule.topic,
  keywords: mergeDevanagari(rule.keywords, TOPIC_KEYWORDS_HI_MR[rule.topic] ?? []),
}));

import type {
  CalmBreakdown,
  CalmSettings,
  FeedbackRecord,
  LanguageSignals,
  MuteKind,
  RankableVideo,
  RelevanceBreakdown,
  ScoreFactor,
  SourceKind,
  UserContext,
} from './types';

const EMOJI_RE = /\p{Extended_Pictographic}/gu;
const WORD_RE = /[\p{L}\p{N}']+/gu;

export function words(text: string): string[] {
  return (text.toLowerCase().match(WORD_RE) ?? []).filter(Boolean);
}

/** Normalises curly apostrophes/quotes so phrase lists only need one spelling. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Metadata language signals. Public metadata only — never video/audio content.
 * English, Hindi and Marathi are all matched; see lexicon.devanagari.ts for why
 * Devanagari uses prefix-of-token matching.
 */
export function analyzeLanguage(video: RankableVideo): LanguageSignals {
  const title = video.title ?? '';
  const description = (video.description ?? '').slice(0, 1200);
  const tags = (video.tags ?? []).join(' ');
  const raw = `${title} ${description} ${tags}`;
  const haystack = normalize(raw);
  const tokens = devanagariTokens(haystack);

  const hit = (list: readonly string[]) => matchEntries(haystack, tokens, list);

  const titleWords = (title.match(WORD_RE) ?? []).filter((w) => w.length >= 3);
  const upperWords = titleWords.filter((w) => w === w.toUpperCase() && /\p{L}/u.test(w));
  const capsRatio = titleWords.length === 0 ? 0 : upperWords.length / titleWords.length;

  const emojiCount = (title.match(EMOJI_RE) ?? []).length;
  const exclamationCount = (title.match(/!/g) ?? []).length;
  const questionCount = (title.match(/\?/g) ?? []).length;

  return {
    outrageHits: hit(ALL_OUTRAGE),
    fearHits: hit(ALL_FEAR),
    clickbaitHits: hit(ALL_CLICKBAIT),
    positiveHits: hit(ALL_POSITIVE),
    capsRatio,
    exclamationCount,
    questionCount,
    emojiCount,
    wordCount: words(`${title} ${description}`).length,
    script: detectScript(raw),
    language: guessLanguage(raw),
  };
}

function strictness(settings: CalmSettings): number {
  return STRICTNESS_MULTIPLIER[settings.strictness] ?? 1;
}

/** Assigns an internal topic from title/description/tags when not already set. */
export function inferTopic(video: {
  topic?: string | null; title?: string; description?: string; tags?: readonly string[];
}): string {
  if (video.topic) return video.topic;
  const haystack = normalize(`${video.title ?? ''} ${(video.description ?? '').slice(0, 400)} ${(video.tags ?? []).join(' ')}`);
  const tokens = devanagariTokens(haystack);
  for (const rule of MERGED_TOPIC_RULES) {
    if (matchEntries(haystack, tokens, rule.keywords).length > 0) return rule.topic;
  }
  return 'general';
}

/**
 * Calm score in 0..1. Starts at 1 and applies signed adjustments.
 * Every adjustment is reported so the UI can explain a recommendation.
 */
export function computeCalm(
  video: RankableVideo,
  feedback: readonly FeedbackRecord[],
  calmingChannels: readonly string[],
  settings: CalmSettings,
  extras: { toxicity?: number; llm?: number } = {},
): { calm: number; breakdown: CalmBreakdown; factors: ScoreFactor[] } {
  const signals = analyzeLanguage(video);
  const k = strictness(settings);
  const factors: ScoreFactor[] = [];
  const g = (topic: string | null) => topic ?? inferTopic(video);
  const topic = g(video.topic);

  // Scale each raw penalty by how much signal there is, with a per-signal cap so
  // one repeated word cannot dominate.
  const outrage = -Math.min(0.3, signals.outrageHits.length * 0.055) * k;
  const fear = -Math.min(0.32, signals.fearHits.length * 0.06) * k;
  const clickbait = -Math.min(0.3, signals.clickbaitHits.length * 0.075) * k;

  const caps = signals.capsRatio > 0.25
    ? -Math.min(0.12, (signals.capsRatio - 0.25) * 0.6) * k
    : 0;

  const punctExcess = Math.max(0, signals.exclamationCount - 1) + Math.max(0, signals.questionCount - 2);
  const punctuation = -Math.min(0.1, punctExcess * 0.03) * k;

  const emoji = signals.emojiCount > 2 ? -Math.min(0.08, (signals.emojiCount - 2) * 0.02) * k : 0;

  const categoryPenalty = video.categoryId ? SENSITIVE_CATEGORIES[video.categoryId] ?? 0 : 0;
  const topicPenalty = SENSITIVE_TOPICS[topic] ?? 0;
  const sensitiveBase = Math.max(categoryPenalty, topicPenalty);
  const topicSensitivity = sensitiveBase > 0 ? -sensitiveBase * k : 0;

  const positives = Math.min(0.35, signals.positiveHits.length * 0.09) * (settings.strictness === 'strict' ? 1.15 : 1);

  const channelTrust = calmingChannels.includes(video.channelYoutubeId) ? 0.25 : 0;

  // Feedback generalises from one video to that channel and topic.
  let stressedFeedback = 0;
  for (const f of feedback) {
    if (f.kind !== 'stressful') continue;
    if (f.videoId && f.videoId === video.youtubeId) stressedFeedback -= 0.3;
    else if (f.channelYoutubeId && f.channelYoutubeId === video.channelYoutubeId) stressedFeedback -= 0.18;
    else if (f.topic && f.topic === topic) stressedFeedback -= 0.15;
  }
  if (stressedFeedback < -0.45) stressedFeedback = -0.45;

  const toxicity = extras.toxicity != null ? -Math.min(0.3, Math.max(0, extras.toxicity)) : 0;
  const llm = extras.llm != null ? -Math.min(0.3, Math.max(0, extras.llm)) : 0;

  const raw = 1 + outrage + fear + clickbait + caps + punctuation + emoji
    + topicSensitivity + positives + channelTrust + stressedFeedback + toxicity + llm;
  const calm = Math.max(0, Math.min(1, raw));

  const push = (code: string, label: string, delta: number, detail?: string) => {
    if (delta !== 0) factors.push({ code, label, delta: round(delta), detail });
  };
  push('outrage', 'Conflict / outrage wording', outrage, signals.outrageHits.join(', '));
  push('fear', 'Fear / doom wording', fear, signals.fearHits.join(', '));
  push('clickbait', 'Clickbait pattern', clickbait, signals.clickbaitHits.join(', '));
  push('caps', 'ALL-CAPS shouting', caps, `${Math.round(signals.capsRatio * 100)}% of words`);
  push('punctuation', 'Excessive punctuation', punctuation);
  push('emoji', 'Emoji spam', emoji, `${signals.emojiCount} emoji`);
  push('sensitivity', 'Sensitive topic or category', topicSensitivity, topic);
  push('positives', 'Calm / educational signal', positives, signals.positiveHits.join(', '));
  push('channel', 'Channel marked calming', channelTrust);
  push('feedback', 'Your past "too stressful" feedback', stressedFeedback);
  push('toxicity', 'Comment-sample toxicity', toxicity);
  push('llm', 'Optional AI classifier', llm);

  return {
    calm,
    breakdown: {
      outrage, fear, clickbait, caps, punctuation, emoji,
      category: categoryPenalty > 0 ? -categoryPenalty : 0,
      topicSensitivity, positives, channelTrust, stressedFeedback, toxicity, llm,
      language: signals,
      matchedPhrases: [
        ...signals.outrageHits, ...signals.fearHits, ...signals.clickbaitHits,
      ],
    },
    factors,
  };
}

/** Relevance in 0..1: how much this video matches the user's stated and revealed interests. */
export function computeRelevance(
  video: RankableVideo,
  source: SourceKind,
  ctx: UserContext,
): { relevance: number; breakdown: RelevanceBreakdown; factors: ScoreFactor[] } {
  const factors: ScoreFactor[] = [];
  const topic = inferTopic(video);
  const haystack = normalize(`${video.title} ${(video.description ?? '').slice(0, 600)} ${(video.tags ?? []).join(' ')}`);

  let interest = 0;
  for (const i of ctx.interests) {
    const w = Math.max(0, Math.min(2, i.weight));
    if (i.topic === topic) interest = Math.max(interest, 0.8 * Math.min(1, w / 1.5));
    else if (haystack.includes(normalize(i.topic))) interest = Math.max(interest, 0.5 * Math.min(1, w / 1.5));
  }

  const subscription = ctx.subscribedChannelIds.includes(video.channelYoutubeId) ? 0.35 : 0;

  const sourceWeight = ({
    subscription: 1,
    interest: 0.95,
    search: 0.9,
    chart: 0.7,
    exploration: 0.6,
  } as Record<SourceKind, number>)[source] ?? 0.7;

  let calmingFeedback = 0;
  for (const f of ctx.feedback) {
    if (f.kind !== 'calming') continue;
    if (f.channelYoutubeId && f.channelYoutubeId === video.channelYoutubeId) calmingFeedback += 0.15;
    else if (f.topic && f.topic === topic) calmingFeedback += 0.1;
  }
  calmingFeedback = Math.min(0.25, calmingFeedback);

  const watchedPenalty = ctx.recentlyWatchedVideoIds.includes(video.youtubeId) ? 0.7 : 0;

  // Topic decay: repeated watching of one topic lowers its relevance for a while.
  const decayRule = ctx.recentTopics.find((t) => t.topic === topic);
  const topicDecay = decayRule ? Math.min(0.4, Math.max(0, decayRule.count - 1) * 0.12) : 0;

  const base = 0.25 + interest * 0.5 + subscription;
  const raw = (base + calmingFeedback) * sourceWeight - watchedPenalty - topicDecay;
  const relevance = Math.max(0.01, Math.min(1, raw));

  if (interest > 0) factors.push({ code: 'interest', label: 'Matches an interest you picked', delta: round(interest * 0.5) });
  if (subscription > 0) factors.push({ code: 'subscription', label: 'From a channel you subscribe to', delta: 0.35 });
  factors.push({ code: 'source', label: `Source: ${source}`, delta: round(sourceWeight - 1) });
  if (calmingFeedback > 0) factors.push({ code: 'calming-feedback', label: 'You marked similar videos calming', delta: round(calmingFeedback) });
  if (watchedPenalty > 0) factors.push({ code: 'watched', label: 'You already watched this', delta: -watchedPenalty });
  if (topicDecay > 0) factors.push({ code: 'topic-decay', label: `You have watched a lot of ${topic} recently`, delta: -round(topicDecay) });

  return {
    relevance,
    breakdown: { interest, subscription, sourceWeight, calmingFeedback, watchedPenalty, topicDecay },
    factors,
  };
}

/** Exponential freshness decay with a per-source half-life, in 0..1. */
export function computeFreshness(
  video: RankableVideo,
  source: SourceKind,
  now: Date,
): { freshness: number; ageHours: number; halfLifeHours: number } {
  const halfLifeHours = ({
    subscription: 72,
    search: 336,
    interest: 336,
    chart: 48,
    exploration: 168,
  } as Record<SourceKind, number>)[source] ?? 168;
  const published = video.publishedAt instanceof Date ? video.publishedAt : new Date(video.publishedAt);
  const ageMs = Math.max(0, now.getTime() - published.getTime());
  const ageHours = ageMs / 3_600_000;
  const freshness = Math.pow(0.5, ageHours / halfLifeHours);
  return { freshness, ageHours, halfLifeHours };
}

/** Feedback, mutes and hard rules that remove a candidate before scoring. */
export function excludeReason(
  video: RankableVideo,
  ctx: UserContext,
): string | null {
  const topic = inferTopic(video);
  const haystack = normalize(`${video.title} ${(video.description ?? '').slice(0, 600)} ${(video.tags ?? []).join(' ')}`);

  if (ctx.blockedChannels.includes(video.channelYoutubeId)) return 'channel blocked';
  if (ctx.mutedTopics.some((t) => normalize(t) === normalize(topic))) return `muted topic: ${topic}`;
  for (const kw of ctx.mutedKeywords) {
    const needle = normalize(kw);
    if (needle && haystack.includes(needle)) return `muted keyword: ${kw}`;
  }
  for (const f of ctx.feedback) {
    if (f.kind === 'not_now' && f.videoId === video.youtubeId) return 'marked "not now"';
    if (f.kind === 'block_channel' && f.channelYoutubeId === video.channelYoutubeId) return 'channel muted by you';
    if (f.kind === 'block_topic' && f.topic && f.topic === topic) return `topic muted by you: ${topic}`;
  }
  return null;
}

/** True when the video sits outside the user's recent and declared interests. */
export function isExplorationCandidate(
  video: RankableVideo,
  ctx: UserContext,
): boolean {
  const topic = inferTopic(video);
  if (ctx.recentTopics.some((t) => t.topic === topic)) return false;
  if (ctx.interests.some((i) => i.topic === topic)) return false;
  if (ctx.subscribedChannelIds.includes(video.channelYoutubeId)) return false;
  return true;
}

export function round(n: number, places = 4): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

/** Scores one candidate. `final = relevance x calm x freshness`. */
export function scoreCandidate(
  video: RankableVideo,
  source: SourceKind,
  sourceLabel: string | undefined,
  ctx: UserContext,
  extras: { toxicity?: number; llm?: number } = {},
) {
  const { calm, breakdown: calmBreakdown, factors: calmFactors } = computeCalm(
    video, ctx.feedback, ctx.calmingChannels, ctx.settings, extras,
  );
  const { relevance, breakdown: relevanceBreakdown, factors: relFactors } = computeRelevance(video, source, ctx);
  const { freshness, ageHours, halfLifeHours } = computeFreshness(video, source, ctx.now);

  const score = relevance * calm * freshness;
  const factors: ScoreFactor[] = [
    ...calmFactors,
    ...relFactors,
    {
      code: 'freshness',
      label: `Freshness (${Math.round(ageHours)}h old, ${halfLifeHours}h half-life)`,
      delta: round(freshness - 1),
    },
  ];

  return {
    video,
    source,
    sourceLabel,
    score: round(score),
    relevance: round(relevance),
    calm: round(calm),
    freshness: round(freshness),
    factors,
    calmBreakdown,
    relevanceBreakdown,
    isExploration: isExplorationCandidate(video, ctx),
  };
}

/** Exported for tests and for the settings UI copy. */
export const MUTE_KINDS: readonly MuteKind[] = ['topic', 'keyword', 'channel'];
