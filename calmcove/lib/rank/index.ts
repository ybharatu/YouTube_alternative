/**
 * CalmCove ranking — public entry point.
 *
 * The module is pure: no database, no network, no clock reads. Callers pass a
 * `UserContext` including `now`, which is what makes recommendations
 * reproducible and testable.
 */
export * from './types';
export {
  analyzeLanguage,
  computeCalm,
  computeRelevance,
  computeFreshness,
  FRESHNESS_FLOOR,
  excludeReason,
  inferTopic,
  isExplorationCandidate,
  normalize,
  round,
  scoreCandidate,
  words,
  MUTE_KINDS,
} from './calm';
export { buildFeed, compareScored, isSensitive, mulberry32, seededTiebreak } from './select';
export {
  aiPenalty, authorityScore, computeQuality, engagementScore, popularityScore,
  GOOD_LIKE_RATIO, TRUSTED_CHANNEL_MARKERS,
} from './quality';
export type { QualityBreakdown, QualityInput } from './quality';
export type { BuildFeedInput } from './select';
export { POSITIVE_WORDS, OUTRAGE_WORDS, FEAR_WORDS, SEVERE_WORDS, CLICKBAIT_PATTERNS, SENSITIVE_TOPICS, SENSITIVE_CATEGORIES } from './lexicon';
export {
  CLICKBAIT_PATTERNS_HI, CLICKBAIT_PATTERNS_MR,
  FEAR_WORDS_HI, FEAR_WORDS_MR,
  OUTRAGE_WORDS_HI, OUTRAGE_WORDS_MR,
  POSITIVE_WORDS_HI, POSITIVE_WORDS_MR,
  SEVERE_WORDS_HI, SEVERE_WORDS_MR,
  TOPIC_KEYWORDS_HI_MR, DEVANAGARI_RE,
  collapseRedundant,
  detectScript, devanagariTokens, guessLanguage, matchEntries, mergeDevanagari, wordTokens,
} from './lexicon.devanagari';
export type { ContentLanguage, Script } from './lexicon.devanagari';
