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
  excludeReason,
  inferTopic,
  isExplorationCandidate,
  normalize,
  round,
  scoreCandidate,
  words,
  MUTE_KINDS,
} from './calm';
export { buildFeed, interleaveDeterministic, isSensitive, mulberry32 } from './select';
export type { BuildFeedInput } from './select';
export { POSITIVE_WORDS, OUTRAGE_WORDS, FEAR_WORDS, CLICKBAIT_PATTERNS, SENSITIVE_TOPICS, SENSITIVE_CATEGORIES } from './lexicon';
