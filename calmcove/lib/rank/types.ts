import type { ContentLanguage, Script } from './lexicon.devanagari';
import type { QualityBreakdown } from './quality';

/** Shared types for CalmCove's calm-first ranking. Pure data, no framework. */

export type Strictness = 'relaxed' | 'balanced' | 'strict';

export type FeedbackKind =
  | 'calming'
  | 'stressful'
  | 'not_now'
  | 'block_channel'
  | 'block_topic';

export type SourceKind = 'subscription' | 'interest' | 'search' | 'chart' | 'exploration';

export type MuteKind = 'topic' | 'keyword' | 'channel';

/** The metadata CalmCove ranks on. Everything here is public metadata. */
export interface RankableVideo {
  youtubeId: string;
  title: string;
  description: string;
  tags: string[];
  channelYoutubeId: string;
  channelTitle: string;
  /** Channel avatar from `channels.list`. Display only; never used for scoring. */
  channelThumbnailUrl?: string | null;
  topic: string | null;
  categoryId: string | null;
  categoryName: string | null;
  publishedAt: string | Date;
  durationSeconds: number | null;
  viewCount?: number | null;
  likeCount?: number | null;
  commentCount?: number | null;
  hasCaptions?: boolean;
  defaultLanguage?: string | null;
  /** Not used for scoring; carried through so cards can render a thumbnail. */
  thumbnailUrl?: string | null;
  /** Channel size, an authority signal for the quality score. */
  channelSubscriberCount?: number | null;
  channelVideoCount?: number | null;
}

export interface Candidate {
  video: RankableVideo;
  source: SourceKind;
  /** Human label for the source, e.g. a search query or chart name. */
  sourceLabel?: string;
}

export interface FeedbackRecord {
  videoId?: string;
  channelYoutubeId?: string;
  topic?: string | null;
  kind: FeedbackKind;
}

export interface RecentTopic {
  topic: string;
  count: number;
  lastWatchedAt: string | Date;
}

export interface CalmSettings {
  strictness: Strictness;
  /** 0..0.5 — share of the page reserved for exploration. */
  exploreShare: number;
  perChannelCap: number;
  perTopicCap: number;
  /** How many sensitive (news/politics/true-crime) items may surface per day. */
  newsAllowancePerDay: number;
  explorationSeed: number;
}

export interface UserContext {
  interests: ReadonlyArray<{ topic: string; weight: number }>;
  /** Channel ids the user follows (YouTube channel ids). */
  subscribedChannelIds: readonly string[];
  /** Channels the user marked as calming. */
  calmingChannels: readonly string[];
  blockedChannels: readonly string[];
  mutedTopics: readonly string[];
  mutedKeywords: readonly string[];
  feedback: readonly FeedbackRecord[];
  /** Topics watched in the recent window, used for topic decay. */
  recentTopics: readonly RecentTopic[];
  recentlyWatchedVideoIds: readonly string[];
  /** How many sensitive items this user has already seen today. */
  sensitiveShownToday: number;
  settings: CalmSettings;
  /** Fixed clock — ranking is deterministic for identical inputs. */
  now: Date;
  page: number;
  pageSize: number;
}

/** One explainable contribution to the score. */
export interface ScoreFactor {
  code: string;
  label: string;
  /** Signed contribution: negative lowers calm/relevance, positive raises it. */
  delta: number;
  detail?: string;
}

export interface LanguageSignals {
  outrageHits: string[];
  fearHits: string[];
  /** The most distressing terms, scored as a heavier tier. */
  severeHits: string[];
  clickbaitHits: string[];
  positiveHits: string[];
  capsRatio: number;
  exclamationCount: number;
  questionCount: number;
  emojiCount: number;
  wordCount: number;
  /** Which script(s) the metadata is written in. */
  script: Script;
  /** Best-effort language guess: en | hi | mr | unknown. */
  language: ContentLanguage;
}

export interface CalmBreakdown {
  /** Penalties are negative, bonuses positive; base starts at 1. */
  outrage: number;
  fear: number;
  severe: number;
  clickbait: number;
  caps: number;
  punctuation: number;
  emoji: number;
  category: number;
  topicSensitivity: number;
  positives: number;
  channelTrust: number;
  stressedFeedback: number;
  toxicity: number;
  llm: number;
  language: LanguageSignals;
  matchedPhrases: string[];
}

export interface RelevanceBreakdown {
  interest: number;
  subscription: number;
  sourceWeight: number;
  calmingFeedback: number;
  watchedPenalty: number;
  topicDecay: number;
}

export interface ScoredVideo {
  video: RankableVideo;
  source: SourceKind;
  sourceLabel?: string;
  /** relevance × calm × freshness × quality, all in 0..1. */
  score: number;
  relevance: number;
  calm: number;
  freshness: number;
  /** Is this worth watching, separate from whether it is calm? */
  quality: number;
  factors: ScoreFactor[];
  calmBreakdown: CalmBreakdown;
  relevanceBreakdown: RelevanceBreakdown;
  qualityBreakdown: QualityBreakdown;
  /** True when this candidate sits outside the user's recent/declared interests. */
  isExploration: boolean;
  /** Rank position within the returned page, 1-based. */
  position?: number;
}

export interface FeedPage {
  items: ScoredVideo[];
  /** True when no further candidates remain — drives the "all caught up" state. */
  exhausted: boolean;
  page: number;
  pageSize: number;
  /** Candidates removed before scoring, with the reason, for auditing. */
  excluded: Array<{ youtubeId: string; reason: string }>;
}

export interface BuildFeedResult extends FeedPage {
  /** Everything scored before anti-rut selection and paging (for diagnostics). */
  rankedTotal: number;
}
