/**
 * Feed assembly: anti-rut caps, exploration reservation, deterministic ordering.
 *
 * Design notes (see docs/ranking-spec.md):
 * - The pool is consumed exactly once, in one deterministic pass, appending
 *   `pageSize` items per block. Caps ("max N per channel/topic per page") are
 *   reset at every block boundary, so they are per-page caps while pagination
 *   still never repeats an item.
 * - The one non-sorted behaviour is the exploration shuffle, driven by
 *   `settings.explorationSeed + blockIndex` through an explicit PRNG.
 */
import { inferTopic, scoreCandidate, excludeReason } from './calm';
import { SENSITIVE_CATEGORIES, SENSITIVE_TOPICS } from './lexicon';
import type {
  BuildFeedResult,
  Candidate,
  RankableVideo,
  ScoredVideo,
  SourceKind,
  UserContext,
} from './types';

/** Hard cap on how many pages we assemble in one call (bounds work). */
export const MAX_PAGES = 50;

/** Small, well-known seeded PRNG. Documented in docs/ranking-spec.md. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleDeterministic<T>(items: readonly T[], seed: number): T[] {
  const rnd = mulberry32(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

const SOURCE_PRIORITY: Record<SourceKind, number> = {
  subscription: 0,
  interest: 1,
  search: 2,
  chart: 3,
  exploration: 4,
};

type SensitiveProbe = Pick<RankableVideo, 'topic' | 'title' | 'description' | 'tags' | 'categoryId'>;

export function isSensitive(video: SensitiveProbe): boolean {
  const topic = inferTopic(video);
  if ((SENSITIVE_TOPICS[topic] ?? 0) > 0) return true;
  if (video.categoryId && (SENSITIVE_CATEGORIES[video.categoryId] ?? 0) > 0) return true;
  return false;
}

/** Stable ordering: score desc, then newest, then id — never input order. */
function compareScored(a: ScoredVideo, b: ScoredVideo): number {
  if (b.score !== a.score) return b.score - a.score;
  const at = new Date(a.video.publishedAt).getTime();
  const bt = new Date(b.video.publishedAt).getTime();
  if (bt !== at) return bt - at;
  return a.video.youtubeId.localeCompare(b.video.youtubeId);
}

/**
 * Places exploration items into reserved slots spread across the page.
 * Positions come from the same seeded PRNG, so ordering stays reproducible.
 */
export function interleaveDeterministic(
  main: ScoredVideo[],
  explore: ScoredVideo[],
  seed: number,
): ScoredVideo[] {
  if (explore.length === 0) return main.slice();
  if (main.length === 0) return explore.slice();

  const total = main.length + explore.length;
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const positions = new Set<number>();
  let guard = 0;
  while (positions.size < explore.length && guard < total * 20) {
    positions.add(Math.floor(rnd() * total));
    guard += 1;
  }
  let step = 0;
  while (positions.size < explore.length && step < total * 2) {
    positions.add(Math.min(total - 1, Math.floor(((step + 1) * total) / (explore.length + 1))));
    step += 1;
  }

  const slots = new Set([...positions].sort((a, b) => a - b));
  const out: ScoredVideo[] = [];
  let mi = 0;
  let ei = 0;
  for (let i = 0; i < total; i += 1) {
    if (slots.has(i) && ei < explore.length) out.push(explore[ei++]);
    else if (mi < main.length) out.push(main[mi++]);
    else if (ei < explore.length) out.push(explore[ei++]);
  }
  return out;
}

export interface BuildFeedInput {
  candidates: readonly Candidate[];
  context: UserContext;
}

/**
 * Scores every candidate, removes hard exclusions, applies per-page caps and
 * the exploration reservation, and returns the requested page.
 */
export function buildFeed(input: BuildFeedInput): BuildFeedResult {
  const { candidates, context: ctx } = input;
  const { page, pageSize, settings } = ctx;

  // 1. Deduplicate: the same video can arrive from several sources.
  const byId = new Map<string, Candidate>();
  for (const c of candidates) {
    const existing = byId.get(c.video.youtubeId);
    if (!existing || SOURCE_PRIORITY[c.source] < SOURCE_PRIORITY[existing.source]) {
      byId.set(c.video.youtubeId, c);
    }
  }

  // 2. Hard exclusions (mutes, "not now", blocked channels) — these never appear.
  const excluded: Array<{ youtubeId: string; reason: string }> = [];
  const kept: Candidate[] = [];
  for (const c of byId.values()) {
    const reason = excludeReason(c.video, ctx);
    if (reason) excluded.push({ youtubeId: c.video.youtubeId, reason });
    else kept.push(c);
  }

  // 3. Score, then order deterministically.
  const scored = kept
    .map((c) => scoreCandidate(c.video, c.source, c.sourceLabel, ctx))
    .sort(compareScored);

  // 4. Split exploration from the user's familiar topics.
  const main: ScoredVideo[] = [];
  const exploration: ScoredVideo[] = [];
  for (const s of scored) (s.isExploration ? exploration : main).push(s);

  const exploreShare = Math.max(0, Math.min(0.5, settings.exploreShare));
  const exploreTarget = Math.min(Math.max(0, pageSize - 1), Math.round(pageSize * exploreShare));
  const mainTarget = Math.max(0, pageSize - exploreTarget);
  const perChannelCap = Math.max(1, settings.perChannelCap);
  const perTopicCap = Math.max(1, settings.perTopicCap);
  const sensitiveBudget = Math.max(0, settings.newsAllowancePerDay - ctx.sensitiveShownToday);

  const used = new Set<ScoredVideo>();
  const blocks: ScoredVideo[][] = [];
  const maxPages = Math.min(MAX_PAGES, Math.max(1, Math.ceil(scored.length / pageSize) + 1));
  let produced = 0;

  // 5. One deterministic pass over the pool, emitting blocks of page size.
  for (let b = 0; b < maxPages && produced < scored.length; b += 1) {
    const channelCount = new Map<string, number>();
    const topicCount = new Map<string, number>();
    let sensitiveUsed = 0;

    const canTake = (s: ScoredVideo): boolean => {
      if (used.has(s)) return false;
      if ((channelCount.get(s.video.channelYoutubeId) ?? 0) >= perChannelCap) return false;
      const topic = inferTopic(s.video);
      if ((topicCount.get(topic) ?? 0) >= perTopicCap) return false;
      if (isSensitive(s.video) && sensitiveUsed >= sensitiveBudget) return false;
      return true;
    };
    const take = (s: ScoredVideo) => {
      const topic = inferTopic(s.video);
      channelCount.set(s.video.channelYoutubeId, (channelCount.get(s.video.channelYoutubeId) ?? 0) + 1);
      topicCount.set(topic, (topicCount.get(topic) ?? 0) + 1);
      if (isSensitive(s.video)) sensitiveUsed += 1;
      used.add(s);
    };

    const blockMain: ScoredVideo[] = [];
    const blockExplore: ScoredVideo[] = [];
    const shuffleSeed = settings.explorationSeed + b;

    for (const s of main) {
      if (blockMain.length >= mainTarget) break;
      if (!canTake(s)) continue;
      take(s);
      blockMain.push(s);
    }

    let shuffled = shuffleDeterministic(exploration, shuffleSeed);
    for (const s of shuffled) {
      if (blockExplore.length >= exploreTarget) break;
      if (!canTake(s)) continue;
      take(s);
      blockExplore.push(s);
    }

    // Backfill when either pool runs dry, so a page is not needlessly short.
    for (const s of main) {
      if (blockMain.length + blockExplore.length >= pageSize) break;
      if (!canTake(s)) continue;
      take(s);
      blockMain.push(s);
    }
    shuffled = shuffleDeterministic(exploration.filter((s) => !used.has(s)), shuffleSeed);
    for (const s of shuffled) {
      if (blockMain.length + blockExplore.length >= pageSize) break;
      if (!canTake(s)) continue;
      take(s);
      blockExplore.push(s);
    }

    const block = interleaveDeterministic(blockMain, blockExplore, shuffleSeed);
    if (block.length === 0) break;
    blocks.push(block);
    produced += block.length;
  }

  const pageItems = blocks[page] ?? [];
  const pageEnd = (page + 1) * pageSize;
  pageItems.forEach((s, i) => { s.position = page * pageSize + i + 1; });

  return {
    items: pageItems,
    exhausted: pageItems.length === 0 || produced <= pageEnd,
    page,
    pageSize,
    excluded,
    rankedTotal: scored.length,
  };
}
