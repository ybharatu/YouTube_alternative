import 'server-only';
import { prisma } from './db';
import type { CalmSettings, FeedbackKind, UserContext } from './rank';
import { isSensitive } from './rank';

export type SettingsRow = {
  strictness: string;
  exploreShare: number;
  perChannelCap: number;
  perTopicCap: number;
  newsAllowancePerDay: number;
  hideViewCounts: boolean;
  hideLikeCounts: boolean;
  showComments: boolean;
  autoplay: boolean;
  dailyReminderMinutes: number | null;
  toxicityCheckEnabled: boolean;
  llmClassifierEnabled: boolean;
  explorationSeed: number;
};

/** Reads the user's calm controls, creating defaults on first use. */
export async function getSettings(userId: string): Promise<SettingsRow> {
  const existing = await prisma.userSettings.findUnique({ where: { userId } });
  if (existing) return existing;
  return prisma.userSettings.create({ data: { userId } });
}

export function toCalmSettings(row: SettingsRow): CalmSettings {
  const strictness = (['relaxed', 'balanced', 'strict'] as const).includes(row.strictness as never)
    ? (row.strictness as CalmSettings['strictness'])
    : 'balanced';
  return {
    strictness,
    exploreShare: row.exploreShare,
    perChannelCap: row.perChannelCap,
    perTopicCap: row.perTopicCap,
    newsAllowancePerDay: row.newsAllowancePerDay,
    explorationSeed: row.explorationSeed,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Builds the complete ranking context for a user from persisted data.
 *
 * This is the only place ranking inputs come from: the ranking module itself
 * stays pure and never touches the database.
 */
export async function buildUserContext(
  userId: string,
  opts: { page?: number; pageSize?: number; now?: Date } = {},
): Promise<UserContext & { settingsRow: SettingsRow }> {
  const now = opts.now ?? new Date();
  const settingsRow = await getSettings(userId);
  const since = new Date(now.getTime() - 3 * DAY_MS);

  const [
    interests, subscriptions, mutes, feedbackRows,
    recentEvents, recentWatchCount, todayWatched,
  ] = await Promise.all([
    prisma.interest.findMany({ where: { userId }, orderBy: { weight: 'desc' } }),
    prisma.subscription.findMany({ where: { userId }, include: { channel: true } }),
    prisma.mute.findMany({ where: { userId } }),
    prisma.feedback.findMany({
      where: { userId },
      include: { video: { select: { youtubeId: true, topic: true, channel: { select: { youtubeId: true } } } } },
    }),
    prisma.watchEvent.findMany({
      where: { userId },
      orderBy: { watchedAt: 'desc' },
      take: 120,
      include: { video: { select: { youtubeId: true, topic: true, categoryId: true, title: true, tags: true, description: true } } },
    }),
    prisma.watchEvent.findMany({
      where: { userId, watchedAt: { gte: since } },
      include: { video: { select: { topic: true } } },
    }),
    prisma.watchEvent.findMany({
      where: { userId, watchedAt: { gte: new Date(now.getTime() - (now.getTime() % DAY_MS)) } },
      include: { video: { select: { topic: true, categoryId: true, title: true, tags: true, description: true } } },
    }),
  ]);

  const feedback = feedbackRows.map((f) => ({
    kind: f.kind as FeedbackKind,
    videoId: f.video.youtubeId,
    channelYoutubeId: f.video.channel?.youtubeId ?? undefined,
    topic: f.topic ?? f.video.topic ?? null,
  }));

  // A channel counts as calming when it has calming feedback and no stressful one.
  const calming = new Set<string>();
  const stressful = new Set<string>();
  for (const f of feedback) {
    if (!f.channelYoutubeId) continue;
    if (f.kind === 'calming') calming.add(f.channelYoutubeId);
    if (f.kind === 'stressful') stressful.add(f.channelYoutubeId);
  }
  for (const ch of stressful) calming.delete(ch);

  const blockedChannels = new Set<string>();
  for (const f of feedback) {
    if (f.kind === 'block_channel' && f.channelYoutubeId) blockedChannels.add(f.channelYoutubeId);
  }

  const topicCounts = new Map<string, { count: number; lastWatchedAt: Date }>();
  for (const ev of recentWatchCount) {
    const topic = ev.video.topic ?? 'general';
    const prev = topicCounts.get(topic);
    if (prev) {
      prev.count += 1;
      if (ev.watchedAt > prev.lastWatchedAt) prev.lastWatchedAt = ev.watchedAt;
    } else {
      topicCounts.set(topic, { count: 1, lastWatchedAt: ev.watchedAt });
    }
  }

  const sensitiveShownToday = todayWatched.filter((ev) => isSensitive({
    topic: ev.video.topic,
    title: ev.video.title,
    description: ev.video.description,
    tags: JSON.parse(ev.video.tags || '[]') as string[],
    categoryId: ev.video.categoryId,
  })).length;

  const mutedTopics = mutes.filter((m) => m.kind === 'topic').map((m) => m.value);
  const mutedKeywords = mutes.filter((m) => m.kind === 'keyword').map((m) => m.value);
  for (const m of mutes.filter((x) => x.kind === 'channel')) blockedChannels.add(m.value);

  return {
    interests: interests.map((i) => ({ topic: i.topic, weight: i.weight })),
    subscribedChannelIds: subscriptions.map((s) => s.channel.youtubeId),
    calmingChannels: [...calming],
    blockedChannels: [...blockedChannels],
    mutedTopics,
    mutedKeywords,
    feedback,
    recentTopics: [...topicCounts.entries()].map(([topic, v]) => ({
      topic, count: v.count, lastWatchedAt: v.lastWatchedAt,
    })),
    recentlyWatchedVideoIds: recentEvents.map((e) => e.video.youtubeId),
    sensitiveShownToday,
    settings: toCalmSettings(settingsRow),
    now,
    page: opts.page ?? 0,
    pageSize: opts.pageSize ?? 12,
    settingsRow,
  };
}
