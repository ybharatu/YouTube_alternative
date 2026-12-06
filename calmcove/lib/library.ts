import 'server-only';
import { prisma } from './db';

export interface LibraryFlags {
  /** youtubeId -> feedback kinds the user has recorded. */
  feedback: Map<string, string[]>;
  saved: Set<string>;
  liked: Set<string>;
}

/**
 * Loads the current user's library state once per page render, so cards do not
 * issue a query each. Every query is scoped by userId — ownership is enforced in
 * the database filter, never by trusting an id from the client.
 */
export async function getLibraryFlags(userId: string): Promise<LibraryFlags> {
  const [feedbackRows, savedRows, likeRows] = await Promise.all([
    prisma.feedback.findMany({
      where: { userId },
      include: { video: { select: { youtubeId: true } } },
    }),
    prisma.watchLaterItem.findMany({
      where: { userId },
      include: { video: { select: { youtubeId: true } } },
    }),
    prisma.like.findMany({
      where: { userId },
      include: { video: { select: { youtubeId: true } } },
    }),
  ]);

  const feedback = new Map<string, string[]>();
  for (const row of feedbackRows) {
    const id = row.video.youtubeId;
    const list = feedback.get(id) ?? [];
    list.push(row.kind);
    feedback.set(id, list);
  }

  return {
    feedback,
    saved: new Set(savedRows.map((r) => r.video.youtubeId)),
    liked: new Set(likeRows.map((r) => r.video.youtubeId)),
  };
}

/** History rows for the signed-in user, newest first. */
export async function getHistory(userId: string, take = 60) {
  return prisma.watchEvent.findMany({
    where: { userId },
    orderBy: { watchedAt: 'desc' },
    take,
    include: { video: { include: { channel: true } } },
  });
}

export async function getWatchLater(userId: string) {
  return prisma.watchLaterItem.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { video: { include: { channel: true } } },
  });
}

export async function getLiked(userId: string) {
  return prisma.like.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { video: { include: { channel: true } } },
  });
}

export async function getPlaylists(userId: string) {
  return prisma.playlist.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    include: {
      items: {
        orderBy: { position: 'asc' },
        include: { video: { include: { channel: true } } },
      },
    },
  });
}

export async function getPlaylist(userId: string, playlistId: string) {
  return prisma.playlist.findFirst({
    where: { id: playlistId, userId },
    include: {
      items: {
        orderBy: { position: 'asc' },
        include: { video: { include: { channel: true } } },
      },
    },
  });
}

export async function getSubscriptions(userId: string) {
  return prisma.subscription.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { channel: true },
  });
}

export async function getNotifications(userId: string, take = 50) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take,
    include: { video: { include: { channel: true } } },
  });
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

/**
 * Which page-block the Shorts view should start from.
 *
 * Shorts are a browsing surface, so the same first dozen every visit is a
 * feature nobody wants. The position advances by one block per visit and wraps,
 * so consecutive visits show different shorts while the ranking inside each
 * window is still strictly by score.
 */
export async function getShortsRotation(userId: string): Promise<number> {
  const row = await prisma.userSettings.findUnique({
    where: { userId },
    select: { shortsRotation: true },
  });
  return row?.shortsRotation ?? 0;
}

/** Stores the next start block for the Shorts view. */
export async function setShortsRotation(userId: string, value: number): Promise<void> {
  await prisma.userSettings.upsert({
    where: { userId },
    create: { userId, shortsRotation: value },
    update: { shortsRotation: value },
  });
}

export async function getSubscriptionState(userId: string, channelYoutubeId: string): Promise<boolean> {
  const sub = await prisma.subscription.findFirst({
    where: { userId, channel: { youtubeId: channelYoutubeId } },
  });
  return sub !== null;
}
